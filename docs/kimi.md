# Kimi Code delegation

agent-bober can hand the **generator** role to Kimi Code (Moonshot AI) and ask
Kimi for a **read-only second opinion** on the plan or the evaluation, while Claude keeps the
planning, the review gate and the evaluation. You decide once, in `bober.config.json`, which work
goes to Kimi; an explicit request in chat ("отдай Kimi", "ask Kimi") always works on top.

This is the skill engine only (`/bober-sprint`, `/bober-run`, `/bober-plan`, ordinary chat with
the `bober-kimi` skill). The standalone TypeScript pipeline (`agent-bober run`) does not use it.

## How it works

```
Claude session (Claude Code, desktop or phone via Remote Control)
  └─ bober-kimi skill
       └─ agent-bober kimi …          (src/cli/commands/kimi.ts, src/kimi/kap.ts)
            └─ Kimi Code Desktop's KAP server on 127.0.0.1
                 └─ Kimi session in its own git worktree, branch kimi/<id>
```

- Kimi Code Desktop runs a local REST server, the Kimi Agent Protocol (KAP). Its address is in
  `~/.kimi-code/server/instances/*.json`, its bearer token in `~/.kimi-code/server.token`
  (`KIMI_CODE_HOME` overrides the folder). `agent-bober kimi` reads both itself and sends the
  token only in the Authorization header, only to a loopback address.
- Every session is created in **manual** permission mode: shell commands that change something
  (tests, builds, `git commit`, installs) and every question Kimi asks wait for Claude's
  `kimi answer`. Reading files, editing files inside its worktree and read-only commands such as
  `git status` run without asking (observed with Kimi Code Desktop 1.7.0). Kimi Code's `yolo` mode is not offered: it approves everything
  except a short list of dangerous commands.
- Every session, read-only reviews too, runs in a worktree Kimi creates from the branch; `kimi new`
  waits for it and fails unless Kimi runs inside it. Code changes happen in that worktree
  (`~/.kimi-code/worktrees/…`, branch `kimi/<id>` of the same repository). Claude reads the diff,
  checks it against the sprint contract, runs the tests, and only then merges `kimi/<id>` into the
  feature branch. The Claude evaluator then judges the sprint as usual.
- Sessions appear live in Kimi Code Desktop, so you can watch or take over.

## Setup

1. Install Kimi Code Desktop and sign in with your Kimi subscription.
2. Check that agent-bober can reach it:

   ```bash
   npx agent-bober kimi status
   ```

   You get the server address, the models and this project's `routing`.
3. Add a `kimi` section to `bober.config.json`, for example build on Kimi, plan and evaluate on
   Claude, Kimi re-checks the plan and the evaluation:

   ```json
   "kimi": {
     "enabled": true,
     "delegate": ["generator"],
     "secondOpinion": ["planner", "evaluator"],
     "rules": ["Ask Kimi for a second opinion on every Solidity change"],
     "model": "k3.1-pro"
   }
   ```

| Field | Default | Meaning |
|---|---|---|
| `enabled` | `false` | Master switch. Off: Kimi is used only when you ask for it explicitly. |
| `delegate` | `[]` | Roles Kimi performs instead of the Claude subagent. Today: `"generator"`. |
| `secondOpinion` | `[]` | Roles Claude performs, followed by a read-only Kimi review: `"planner"`, `"evaluator"`. |
| `rules` | `[]` | Plain-language routing for ordinary chat outside the pipeline (while `enabled`). |
| `model` | Kimi's default | Kimi model alias, e.g. `k3.1-pro`; `agent-bober kimi status` lists them. |
| `maxSessions` | `3` (max 3) | Kimi sessions open at once. |
| `maxRounds` | `5` (max 10) | Prompt rounds per Kimi session before Claude reports back to you. |

## Commands

```bash
npx agent-bober kimi status
npx agent-bober kimi new --dir . --worktree bober/my-feature --title "bober sprint 1: …" [--kimi-model k3.1-pro] [--plan]
npx agent-bober kimi send <sid> --file brief.md
npx agent-bober kimi wait <sid> --minutes 20      # idle | needs_decision | still_running
npx agent-bober kimi answer <sid> <iid> approve|reject [--feedback "…"] [--session-scope]
npx agent-bober kimi answer <sid> <iid> pick q_0=opt_0_1   # or: dismiss
npx agent-bober kimi read <sid> [--turns 2] [--tools]
npx agent-bober kimi show|steer|cancel|archive <sid>
npx agent-bober kimi list [--all]
```

`kimi -S <sid>` (Kimi CLI) resumes a session in a terminal.

## Limits and terms

- Kimi's subscription is for **interactive use**; unattended automation breaks its terms. Every
  delegation must come from a task you started in a Claude session. Do not drive Kimi from cron,
  `/loop` or scheduled tasks.
- The quota is shared by Kimi Code Desktop, the Kimi CLI and this integration and refills in a
  rolling 5-hour window (plus a monthly limit). On a rate or concurrency error the skill stops and
  tells you instead of retrying.
- Long autopilot runs with `delegate: ["generator"]` spend Kimi quota on every sprint and retry.
  Where autopilot ends and "unattended automation" begins is not defined in Kimi's terms; keep
  such runs supervised.

## Not covered

- The standalone pipeline (`agent-bober run`, providers) has no Kimi provider; Moonshot's
  pay-as-you-go API is a separate product and is not used here.
- Kimi Code Desktop must be running on the same machine. Without it, `agent-bober kimi` tries to
  open it on macOS and otherwise fails with a clear message; the skill then asks you whether to
  use the Claude generator for that sprint.
