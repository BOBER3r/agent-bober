# agent-bober

A plan → build → verify pipeline for coding agents. You describe a feature; a **Planner** turns it into
sprint contracts with acceptance criteria, a **Generator** writes the code, and a separate
**Evaluator** has to pass each sprint (typecheck, lint, build, tests) before the next one starts.

```bash
npx agent-bober init
```

Or inside Claude Code: `/plugin marketplace add BOBER3r/agent-bober`, then `/plugin install bober@agent-bober`.

[agentbober.com](https://agentbober.com) · [npm](https://www.npmjs.com/package/agent-bober) · [Docs](docs/) · [Changelog](CHANGELOG.md)

```mermaid
flowchart LR
  I[Your idea] --> R[Researcher] --> P[Planner] --> C[Curator] --> G[Generator] --> E{Evaluator}
  E -- "fails a contract" --> G
  E -- "passes" --> N[Next sprint]
```

| Role | Does | Never does |
|---|---|---|
| Researcher | Answers questions about your codebase, facts only | Sees the feature request |
| Planner | Asks clarifying questions, writes sprint contracts | Writes code |
| Curator | Pulls the patterns and utils each sprint needs | Writes code |
| Generator | Implements one sprint against its contract | Grades its own work |
| Evaluator | Runs typecheck, lint, build, tests, Playwright | Edits code |

Runs on Claude, GPT, Gemini, DeepSeek or any OpenAI-compatible endpoint (Ollama, LM Studio).
Different roles can use different models.

Based on Anthropic's [harness design for long-running application development](https://www.anthropic.com/engineering/harness-design-long-running-apps).

## Installation

There are two ways to run agent-bober, and they are complementary:

- **Claude Code plugin** — the skills (`/bober-run`, `/bober-plan`, …) and subagents, running on your Claude Code subscription. No npm or API key required.
- **npm package** — the standalone CLI + MCP server (`agent-bober`), which calls LLM providers directly (anthropic / deepseek / claude-code) and powers headless, CI, and programmatic runs.

For the full feature set, install both.

### Claude Code Plugin

Install the plugin from its marketplace, then install `bober`:

```text
/plugin marketplace add BOBER3r/agent-bober
/plugin install bober@agent-bober
```

This installs 24 skills + 11 subagents. Update later with `/plugin update bober`. The plugin runs the Researcher → Planner → Curator → Generator → Evaluator pipeline as Claude Code subagents on your Claude subscription — provider selection (the [Capability Matrix](docs/provider-overview.md#capability-matrix)) does **not** apply in this mode.

### npm CLI / MCP Server

```bash
# Install globally
npm install -g agent-bober

# Or use directly with npx
npx agent-bober init
```

**Updating later:** upgrade the package, then refresh each project's installed commands/agents:

```bash
npm i -g agent-bober@latest      # upgrade the global CLI
agent-bober update               # in each project: refresh .claude/ commands + agents (config untouched)
```

`update` re-emits `.claude/commands/` and `.claude/agents/` from the new package version without touching your `bober.config.json` or `.bober/` state. Claude Code **plugin** users update separately with `/plugin update bober` (the plugin tracks the GitHub repo, not npm).

This is required to use the DeepSeek / claude-code providers, run bober headlessly or in CI, or expose the MCP server. A few plugin skills (`bober.plan`, `bober.sprint`, `bober.impact`, `bober.onboard`, `bober.graph`) also shell out to the `agent-bober` CLI, so installing it unlocks their full behavior. Graph features additionally require a separate [`tokensave` or `code-review-graph`](docs/graph.md#graph-integration-tokensave-or-code-review-graph) backend.

agent-bober works in multiple environments:

- **Claude Code** -- Plugin with 20+ slash commands (`/bober-plan`, `/bober-run`, etc.) — install via the marketplace above
- **Cursor / Windsurf** -- MCP server with 37 tools in the chat interface
- **Any MCP-compatible IDE** -- MCP server via stdio transport
- **Any terminal** -- CLI commands (`npx agent-bober run "feature"`)

## Quick Start

### Any Project
```bash
npx agent-bober init
```

Interactive setup -- pick your AI provider, choose a preset, describe what you want to build.

### With a Preset
```bash
npx agent-bober init nextjs         # Next.js full-stack app
npx agent-bober init react-vite     # React + Vite
npx agent-bober init solidity       # EVM smart contracts (Hardhat)
npx agent-bober init anchor         # Solana programs (Anchor)
npx agent-bober init api-node       # Node.js API
npx agent-bober init python-api     # Python API (FastAPI)
```

### Existing Codebase
```bash
cd your-existing-project
npx agent-bober init brownfield
```

Brownfield init **auto-discovers your codebase**: scans package.json scripts, CI configs, git history, file naming patterns, import conventions, test setup, and documentation. It auto-generates project principles and configures evaluator strategies with the correct commands -- no manual setup needed.

Then in Claude Code:
```
/bober-principles   # Define project standards (optional but recommended)
/bober-research     # Two-phase codebase research (facts only, no opinions)
/bober-architect    # Solution architecture design (optional, for complex features)
/bober-plan         # Describe your feature, get a structured plan
/bober-sprint       # Execute the next sprint
/bober-eval         # Evaluate the sprint output
/bober-run          # Full autonomous pipeline
```

Code graph (optional — needs a graph backend installed, see [Graph Integration](docs/graph.md#graph-integration-tokensave-or-code-review-graph)):
```
/bober-graph        # Init / sync / check the code graph index
/bober-onboard      # Generate onboarding docs from the graph
/bober-impact       # Impact radius + test coverage for a symbol or file
```

Specialized workflows:
```
/bober-react        # React web app workflow
/bober-solidity     # EVM smart contract workflow
/bober-anchor       # Solana program workflow
/bober-brownfield   # Existing codebase workflow
/bober-playwright   # Set up and generate E2E tests
```

## Commands

The ten you will use most inside Claude Code:

| Command | Description |
|---|---|
| `/bober-run` | Full autonomous pipeline (research + plan + sprint + eval loop) |
| `/bober-plan` | Plan any feature -- research, questions, design doc, outline, contracts |
| `/bober-sprint` | Execute the next sprint contract |
| `/bober-eval` | Evaluate current sprint output |
| `/bober-research` | Two-phase codebase research -- opinion-free facts for planning |
| `/bober-architect` | Solution architecture workflow -- 5-checkpoint discussion producing architecture docs + ADRs |
| `/bober-brownfield` | Existing codebase workflow |
| `/bober-code-review` | Advisory review of the sprint diff against the contract + anti-pattern catalog |
| `/bober-debug` | Systematic debugging -- reproduce, isolate, hypothesize, fix, verify |
| `/bober-incident` | Run the incident lifecycle -- diagnose, deploy, verify, postmortem |

From a terminal:

```bash
npx agent-bober init [preset]     # set up a project
npx agent-bober plan "feature"    # run the planner and write sprint contracts
npx agent-bober sprint            # execute the next sprint
npx agent-bober eval              # evaluate the current sprint
npx agent-bober run "feature"     # plan, build and evaluate until done
npx agent-bober mcp               # start the MCP server (Cursor, Windsurf)
```

All slash commands and the rest of the CLI are in [docs/commands.md](docs/commands.md); every flag is in [COMMANDS.md](COMMANDS.md).

## Documentation

| Guide | Covers |
|---|---|
| [Operating modes](docs/modes.md) | Autopilot, careful-flow, diagnose and postmortem. More in [VISION.md](VISION.md). |
| [Commands](docs/commands.md) | Every slash command, the CLI, chat steering and fully autonomous mode |
| [Configuration](docs/configuration.md) | The full `bober.config.json` reference, evaluator strategies and presets |
| [Providers](docs/provider-overview.md) | Supported providers, the capability matrix and a DeepSeek example. Full guide in [docs/providers.md](docs/providers.md). |
| [MCP server](docs/mcp.md) | Setup for Cursor and Windsurf, and the MCP tools |
| [Graph integration](docs/graph.md) | tokensave or code-review-graph as the code graph |
| [Brownfield auto-discovery](docs/brownfield.md) | What `init` scans in an existing codebase and what it produces |
| [Kimi Code delegation](docs/kimi.md) | Build on Kimi, plan and evaluate on Claude, Kimi second opinions: setup, the `kimi` config, limits |
| [Lens panels and teams](docs/lenses-and-teams.md) | Multi-perspective evaluation and team definitions |
| [Architecture](docs/architecture.md) | How the agents interact, state management, Playwright E2E and the shell scripts |


The `bober/medical-team` build turns agent-bober into a **local-first, multi-LLM personal
knowledge platform** — recurring research + fleet runs produce Findings and vault notes, the
priority hub ranks them, and a local Telegram bot is the read/act surface. Start with the umbrella
guide, then drill into a subsystem:

- **[docs/knowledge-platform.md](docs/knowledge-platform.md)** — umbrella guide: how the pieces
  connect, one-time setup, and end-to-end quick-starts. **Read this first.**
- [docs/fleet.md](docs/fleet.md) — multi-LLM fleet (heterogeneous children, difficulty tiers, blackboard, synthesis).
- [docs/research-scheduler.md](docs/research-scheduler.md) — recurring multi-model research jobs, vault notes, digests.
- [docs/telegram.md](docs/telegram.md) — the local long-polling Telegram frontend.
- [docs/providers.md](docs/providers.md) — provider/model selection and env-var setup.
- [docs/storage.md](docs/storage.md) — the local SQLite / JSON storage model and egress axes.
- [docs/graph-backends.md](docs/graph-backends.md) — pluggable code-graph backend (tokensave / code-review-graph): selection algorithm, install paths, the full operation parity table, and the deferred live-smoke follow-up.

## Contributing

See [AGENTS.md](AGENTS.md) for contributor discipline including the anti-slop pre-PR checklist.

Contributions are welcome. To set up the development environment:

```bash
git clone https://github.com/BOBER3r/agent-bober.git
cd agent-bober
npm install
npm run build
npm run typecheck
npm test
```

### Project Structure

```
agent-bober/
  src/
    cli/              CLI entry point (commander)
    config/           Config schema, loader, defaults
    contracts/        Sprint contract and eval result types
    discovery/        Brownfield auto-discovery (scanner, synthesizer, config generator)
      scanners/       Sub-scanners (package-scripts, ci-checks, git, code, tests, docs)
    evaluators/       Built-in evaluator plugins
    mcp/              MCP server and tool definitions
      tools/          10 MCP tools (init, plan, sprint, eval, run, status, etc.)
    orchestrator/     Agent runners, agentic loop, tool infrastructure
      tools/          Tool schemas, sandboxed handlers, role-based sets
    providers/        LLM provider adapters (Anthropic, OpenAI, Google, OpenAI-compat)
    state/            State management for .bober/ directory (research, design, outline artifacts)
    utils/            Shared utilities
  agents/             Agent system prompts (.md files, loaded at runtime)
  skills/             Claude Code slash command definitions
  templates/          Project templates and scaffolds
  hooks/              Claude Code hooks
  scripts/            Shell scripts for init, detect, eval
```

### Guidelines

- TypeScript strict mode, no `any`.
- ESM only (`"type": "module"`).
- All evaluator plugins implement the `EvaluatorPlugin` interface.
- Sprint contracts are validated against Zod schemas.
- Test with `vitest`. Run `npm test` before submitting.

## Acknowledgments

This project is inspired by and implements the patterns from Anthropic's [**"Harness design for long-running application development"**](https://www.anthropic.com/engineering/harness-design-long-running-apps) by Prithvi Rajasekaran. The paper demonstrated that separating generation from evaluation, using sprint contracts, and applying context resets between agents dramatically improves the quality of autonomously built software. agent-bober packages these patterns into a reusable tool.

## Links

- [agentbober.com](https://agentbober.com) -- Official website
- [npm](https://www.npmjs.com/package/agent-bober) -- Package registry
- [GitHub](https://github.com/BOBER3r/agent-bober) -- Source code
- [Anthropic Research](https://www.anthropic.com/engineering/harness-design-long-running-apps) -- The paper that inspired this project

## License

[MIT](LICENSE) -- Copyright (c) 2026 BOBER3r

---

Built by [@BOBER3r](https://github.com/BOBER3r). I set up agent pipelines like this one for teams in 5-day fixed-scope engagements.
