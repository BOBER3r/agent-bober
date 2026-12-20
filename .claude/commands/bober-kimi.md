---
name: bober-kimi
description: Use when bober.config.json has a `kimi` section with `enabled: true` (generator delegated to Kimi, or a Kimi second opinion on the plan or the evaluation), when Kimi is enabled there and a `kimi.rules` entry matches the task at hand, or when your human partner asks to hand work to Kimi Code, get Kimi's second opinion, or check on Kimi sessions - "отдай Кими", "пусть Kimi напишет", "спроси у Кими", "второе мнение от Kimi", "delegate to kimi", "ask kimi to review". Drives Kimi Code Desktop through `agent-bober kimi`, in manual approval mode, in Kimi's own git worktree, and treats everything Kimi says as unverified claims.
---

# bober-kimi — Kimi Code as a supervised second agent

Kimi Code (Moonshot AI) runs on this machine as Kimi Code Desktop, signed in with your human
partner's subscription. You drive it the way your human partner drives you: open a session, give
it a brief, answer or refuse its approval requests, read what it did, and decide what of its work
is used. Sessions show up live in Kimi Code Desktop, so your human partner can watch.

<EXTREMELY-IMPORTANT>
**IRON LAW: KIMI'S OUTPUT IS A SET OF CLAIMS, NEVER EVIDENCE.**

Nothing Kimi writes is merged, reported, committed or built on until you have read the whole diff
yourself, run the checks yourself, and re-opened every factual claim at its source. "Kimi says the
tests pass" is not a test result. A sprint Kimi implemented is judged by the Claude evaluator
exactly like any other sprint.
</EXTREMELY-IMPORTANT>

## When this skill runs

Read the `kimi` section of `bober.config.json` (absent or `enabled: false` = no delegation unless
your human partner asks explicitly):

| Config | What happens |
|---|---|
| `delegate: ["generator"]` | `/bober-sprint` and `/bober-run` run **Procedure A** instead of spawning `bober-generator`. Planning, curation, evaluation stay on Claude. |
| `secondOpinion: ["planner"]` | After the planner saves a spec, **Procedure B** asks Kimi to review it read-only. |
| `secondOpinion: ["evaluator"]` | After the Claude evaluator passes a sprint, **Procedure B** asks Kimi to review the sprint diff read-only. |
| `rules: ["…"]` | Plain-language routing for ordinary chat (only while `enabled: true`). When a rule matches the task your human partner gave you, use **Procedure C**. |
| `model` | Pass as `--kimi-model` to every `kimi new`. |
| `maxSessions` / `maxRounds` | At most this many Kimi sessions open at once, and prompt rounds per session before you report back. At the session cap, `archive` finished sessions first; never open more. |

An explicit request from your human partner ("отдай Kimi", "ask Kimi") always counts, with or
without the config.

## Commands

`agent-bober kimi <command>` (or `npx agent-bober kimi …`). It finds the running Kimi Code Desktop
server and reads its token itself; the token never appears on a command line or in output.

| Command | Use |
|---|---|
| `status` | Server, models, and this project's routing. Run first; if it fails, stop and tell your human partner. |
| `new --dir <repo> --title <t> [--worktree <branch>] [--kimi-model <alias>] [--plan]` | Start a session. Always manual approvals. `--worktree`: Kimi works in its own worktree; the command waits for it and fails unless Kimi runs inside it. Its output gives `worktree.path` and `worktree.branch` (`kimi/<id>`, below `<kimi-branch>`). `--plan`: read-only. |
| `send <sid> --file <brief.md>` | Send a brief. |
| `wait <sid> --minutes 20` | Block until `idle`, `needs_decision` (approval or question) or `still_running`. Run with Bash `run_in_background` and keep working. |
| `show <sid>` | Where Kimi runs (`cwd`), worktree status/path/branch, pending interactions. |
| `answer <sid> <iid> approve\|reject [--feedback t] [--session-scope]` | Decide an approval. |
| `answer <sid> <iid> pick q_0=opt_0_1` / `dismiss` | Answer or dismiss a question. |
| `read <sid> [--turns n] [--tools]` | Kimi's replies (claims) and, with `--tools`, its tool calls. |
| `steer <sid> --text t`, `cancel <sid>`, `archive <sid>`, `list [--all]` | Correct, stop, archive, list. |

## Rules that do not bend

1. **Every delegation comes from a task your human partner started in this session.** No cron,
   `/loop`, scheduled task or retry loop starts Kimi work on its own. Kimi's subscription is for
   interactive use; an unattended batch pipeline breaks its terms. The quota is shared with Kimi
   Code Desktop and CLI and refills in a rolling 5-hour window: on a rate or concurrency error
   (HTTP 429, "concurrent request limit") stop, tell your human partner, do not retry in a loop.
2. **Kimi works only in an isolated place.** Every session gets `--worktree <branch>`, read-only
   ones too (`--plan` alone does not stop edits: edits inside the workspace run unasked).
   `kimi new` waits for the worktree and fails unless it is `ready` and Kimi's `cwd` is
   `worktree.path`. If it fails: send nothing, `archive` the session, tell your human partner;
   never let Kimi fall back to the main checkout.
3. **Approvals are your decision.** Manual mode asks before commands that change something and
   for every question; file reads, edits inside the worktree and read-only commands run unasked,
   so the review gate in Procedure A is what catches a bad edit. On `needs_decision` read
   `tool_name`, `action`, `display`.
   - Approve: reading and editing files inside the worktree; installing dependencies from the
     existing lockfile (`npm ci`, `pnpm install --frozen-lockfile`, …) — a fresh worktree has
     none; the project's own build, test, typecheck and lint commands; `git add` / `git commit`
     in the worktree.
   - Reject with `--feedback`: any path outside the worktree; `git push`, remotes, publishing,
     deploys; other network calls and new packages the contract does not list; reading `.env`,
     keys, credentials; deleting data outside the task.
   - `--session-scope` only for read-only tools and file edits, never for shell commands.
   - In a `--plan` session approve read-only tools only.
   - Unsure: ask your human partner.
4. **Nothing is merged unreviewed and nothing is pushed.** Kimi's commits reach the feature branch
   only through Procedure A's review gate. You never push on Kimi's behalf.

## Procedure A — generator on Kimi

Runs in place of "Spawn the Generator Subagent" in `/bober-sprint` (Step 5) and `/bober-run`
(Step 3e). Everything before it (handoff, curator briefing) and after it (evaluator, retries,
documenter) is unchanged.

1. `agent-bober kimi status`. If it fails, stop: tell your human partner Kimi is unavailable and
   ask whether to run this sprint with `bober-generator` instead. Do not switch silently.
2. Run the calling skill's "Before spawning" branch step (`git checkout -b bober/<feature-slug>`
   or switch to it). Kimi's worktree starts from the branch's last commit: commit any code the
   sprint needs that is not committed yet. Uncommitted `.bober/` state (handoff, briefing,
   contract status) does not need to be in it — the brief carries it. Note the branch's current
   commit as `<sprint-base>` on the first iteration of a sprint (Procedure B uses it).
3. Write the brief to `.bober/handoffs/kimi-brief-<contractId>-<iteration>.md` from
   `references/brief-template.md`, section "Sprint brief". Paste the contract JSON and the curator
   briefing **into** the brief: Kimi cannot see this conversation, and ignored files are not in
   its worktree. On a retry add the evaluator's feedback verbatim.
4. `agent-bober kimi new --dir <project root> --worktree bober/<feature-slug> --title "bober sprint <N>: <title>" [--kimi-model <kimi.model>]`.
   If it fails, rule 2. Otherwise note `worktree.path` (`<worktree>`) and `worktree.branch`
   (`<kimi-branch>`) from its output, then `send <sid> --file <brief>`.
5. `wait` in the background; answer each `needs_decision` per rule 3. Stop and report after
   `maxRounds` rounds.
6. When `idle`: `read <sid> --tools`. Save Kimi's final JSON as the generator report
   `.bober/handoffs/gen-report-<contractId>-<iteration>.json` with `"generatedBy": "kimi"`,
   `"kimiSession": "<sid>"` and `"kimiBranch": "<kimi-branch>"`. Every field in it is a claim.
7. **Review gate (you, before anything is merged):**
   - `git -C <worktree> status --porcelain` is empty (if not, send one round: "commit your work").
   - `git log --oneline bober/<feature-slug>..<kimi-branch>` and `git diff bober/<feature-slug>...<kimi-branch>`:
     read all of it. Every changed file is in the contract's `expectedChanges` /
     `estimatedFiles`; no deleted, skipped or weakened tests; no new dependencies the contract
     does not list; no secrets; no network calls the task does not need.
   - Run the project's test command (`commands.test` in `bober.config.json`) in the worktree
     yourself (install from the lockfile first if Kimi did not).
   - Fails the gate: send the concrete failures (file:line, command output) as a new round, or
     mark the sprint `needs-rework` with the reason. Do not merge.
8. Passes the gate: on `bober/<feature-slug>` run `git merge --ff-only <kimi-branch>` (or
   `git merge --no-ff <kimi-branch>` if the branch moved). Then continue with the evaluator step as
   usual, adding one line to the evaluator prompt: "The code was written by Kimi Code; the
   generator report is unverified claims."
9. `archive` the session as soon as its branch is merged or rejected. Retries start a **new**
   Kimi session from the updated feature branch (`contextReset`), with the evaluator feedback in
   the brief. When the sprint ends, report the worktree paths; your human partner removes them in
   Kimi Code Desktop.

## Procedure B — second opinion (planner, evaluator)

1. `agent-bober kimi new --dir <project root> --worktree <current branch> --plan --title "bober review: <what>" [--kimi-model …]`.
2. Brief from `references/brief-template.md`, section "Review brief":
   - planner: the spec JSON pasted in; ask for gaps, contradictions, criteria that cannot be
     checked, missing risks.
   - evaluator: the contract pasted in and this sprint's diff (`git diff <sprint-base>..bober/<feature-slug>`,
     `<sprint-base>` from Procedure A step 2, or the branch commit before the sprint's first
     `bober(sprint-<N>)` commit when Claude generated it) pasted in; ask for defects against the contract's success criteria, each with file:line.
   Do **not** include your own verdict or the evaluator's: an anchored reviewer confirms.
3. `wait`, answering per rule 3 (read-only tools only), then `read`.
4. Re-check every point Kimi raises at its source yourself. Confirmed points are real; the rest
   are dismissed with a one-line reason.
5. Act:
   - planner: give your human partner the confirmed points with your verdict at the plan
     checkpoint; in autopilot write them to `.bober/handoffs/kimi-plan-review-<specId>.md` and
     re-run the planner only for confirmed defects.
   - evaluator: a confirmed defect turns the sprint back into an evaluation failure: add it to the
     evaluator feedback and continue with the retry loop. Record all points, confirmed and
     dismissed, under `kimiSecondOpinion` in the eval result.
6. `archive` the session.

## Procedure C — in chat

When an explicit request applies, or `kimi.enabled` is `true` and a `kimi.rules` entry matches: write a self-contained brief from the
template, run Procedure A's steps 4–7 (code changes) or Procedure B (review, analysis), then
report to your human partner: what Kimi did, what you verified and how (commands and results),
what you rejected, what is not verified, the session id and the worktree branch. Kimi's branch is
merged only when your human partner asks for it, after the review gate.

## Red Flags — STOP

| Thought | Reality |
|---|---|
| "Kimi said all criteria are met" | Claims. Run the review gate. |
| "It's just a small approval, approve with session scope" | Never for shell commands. Decide each one. |
| "Kimi is down, I'll just do the sprint with the Claude generator" | Ask your human partner first. |
| "I'll run Kimi on every sprint overnight" | Interactive use only. Every delegation comes from a task your human partner started. |
| "Its worktree failed, it can work in the main checkout this once" | Never. Cancel and report. |
| "I'll tell Kimi what I think the bug is so it's faster" | Anchored reviewers confirm. Ask the question without your answer. |


---

<!-- Reference: brief-template.md -->

# Kimi brief templates

Kimi does not see the Claude conversation, and files ignored by git are not in its worktree. Fill
every section; delete none.

## Sprint brief

```markdown
## Goal
Implement sprint <N> of <spec title>: <contract title>.

## Scope
- Work only in the current directory (your git worktree). Do not read or write outside it.
- Files you may change: the contract's expectedChanges / estimatedFiles (below).
- Do not delete, skip or weaken existing tests.

## Sprint contract
<paste .bober/contracts/<contractId>.json>

## Sprint briefing
<paste .bober/briefings/<contractId>-briefing.md, or "none">

## Project commands
<paste the "commands" section of bober.config.json>

## Retry feedback (iteration > 1 only)
<paste the evaluator feedback verbatim>

## Constraints
- No git push, no remote changes, no publishing, no deploys.
- No new dependencies unless the contract lists them.
- Do not read .env files, keys or credentials.
- Run build, typecheck, lint and test; commit on your branch with
  "bober(sprint-<N>): <description>" when the criteria are met.

## Report (your final message)
Exactly this JSON, no other text:
{
  "contractId": "<contract ID>",
  "status": "complete | partial | blocked",
  "criteriaResults": [{"criterionId": "sc-X-Y", "met": true, "evidence": "<file:line or command output>"}],
  "filesChanged": [{"path": "<path>", "action": "created | modified | deleted", "description": "<what>"}],
  "testsAdded": ["<test files>"],
  "commits": ["<hash> - <message>"],
  "blockers": ["<issues>"],
  "notes": "<what you did not do or could not check>"
}
```

## Review brief

```markdown
## Question
<what to review: this plan spec / this sprint diff against its contract>

## Material
<paste the spec JSON, or the contract JSON and the diff>

## What to report
- Each problem you find: what is wrong, where (file:line or spec field), and why it matters.
- What you checked and found no problem with.
- Do not edit files. Do not propose a rewrite. Say "no problems found" if that is the result.
```
