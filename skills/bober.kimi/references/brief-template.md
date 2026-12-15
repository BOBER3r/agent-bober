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
