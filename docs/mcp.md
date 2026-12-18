# MCP Server (Cursor, Windsurf, etc.)

agent-bober includes an MCP (Model Context Protocol) server that exposes **37 tools** across pipeline, run-management, careful-flow approvals, multi-project discovery, incident response, and graph in any MCP-compatible IDE.

## Setup for Cursor

Add to `.cursor/mcp.json`:
```json
{
  "mcpServers": {
    "bober": {
      "command": "npx",
      "args": ["agent-bober", "mcp"]
    }
  }
}
```

## Setup for Windsurf

Add to your Windsurf MCP configuration:
```json
{
  "mcpServers": {
    "bober": {
      "command": "npx",
      "args": ["agent-bober", "mcp"]
    }
  }
}
```

## Available MCP Tools

| Tool | Type | Description |
|------|------|-------------|
| `bober_init` | sync | Initialize project config and `.bober/` directory |
| `bober_plan` | sync | Plan a feature, create sprint contracts |
| `bober_sprint` | sync | Execute the next sprint (generator + evaluator loop). The prior-sprint history it hands the generator is every contract that **settled** — status `passed` **or** `completed` (`isSettledContractStatus`) — because the two engines write different words for the same outcome; filtering on `passed` alone silently returned an empty history against a contract corpus recorded with the other word |
| `bober_eval` | sync | Evaluate a sprint independently. Same settled-history rule as `bober_sprint` |
| `bober_architect` | sync | Solution architecture -- 5-checkpoint flow producing docs + ADRs |
| `bober_research` | sync | Two-phase codebase research -- fact-only analysis |
| `bober_run` | async | Full autonomous pipeline (returns immediately, poll with status) |
| `bober_brownfield` | async | Brownfield pipeline for existing codebases |
| `bober_react` | async | React web application pipeline (Vite or Next.js) |
| `bober_solidity` | async | EVM smart contract pipeline (Hardhat/Foundry) |
| `bober_anchor` | async | Solana program pipeline (Anchor) |
| `bober_playwright` | sync | Set up, run, or check Playwright E2E tests |
| `bober_status` | poll | Check pipeline progress or read current status |
| `bober_contracts` | read | List all sprint contracts or read a specific one |
| `bober_spec` | read | Read the current PlanSpec |
| `bober_principles` | read/write | Read or set project principles |
| `bober_config` | read/write | Read or update `bober.config.json` |
| `bober_list_pending_approvals` · `bober_approve_checkpoint` · `bober_reject_checkpoint` | careful-flow | List / approve / reject checkpoint approvals (careful mode) |
| `bober_list_active_runs` · `bober_get_run_status` · `bober_abort_run` · `bober_run_in_worktree` | run-mgmt | Manage concurrent and isolated-worktree runs. A run whose `PipelineResult` carries a non-empty `errors` array (a **refused** node) resolves to `status: "failed"` with `error` naming each refused node and its error class — even though `result.success` may still be `true`, so poll `status`, not `result.success` |
| `bober_subscribe_events` · `bober_unsubscribe_events` | events | Live run event stream |
| `bober_get_project_state` · `bober_list_projects` · `bober_list_specs` | discovery | Multi-project state + spec discovery |
| `bober_incident_start` · `bober_incident_status` · `bober_incident_list` · `bober_incident_abort` · `bober_rollback_start` · `bober_postmortem_get` · `bober_playbook_search` · `bober_playbook_list` | incident | Diagnose, roll back, postmortem, and search playbooks |

*(37 tools total — the rows above summarize the additional categories beyond the core pipeline tools.)*
