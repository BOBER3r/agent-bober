# Configuration, evaluator strategies and presets

## Configuration

All configuration lives in `bober.config.json` at your project root. The `init` command creates this file from a template, and you can customize it afterward.

### Full Configuration Reference

```jsonc
{
  // -- Project -----------------------------------------
  "project": {
    "name": "my-app",                     // Project name
    "mode": "greenfield",                 // "greenfield" | "brownfield"
    "preset": "nextjs",                   // Optional: "nextjs" | "react-vite" | "solidity" | "anchor" | "api-node" | "python-api"
    "description": "A task management app with real-time collaboration"
  },

  // -- Planner -----------------------------------------
  "planner": {
    "provider": "anthropic",              // "anthropic" | "openai" | "google" | "openai-compat"
    "model": "opus",                      // Any model string or shorthand
    "endpoint": null,                     // Custom base URL (for openai-compat)
    "providerConfig": {},                 // Provider-specific settings
    "maxClarifications": 5,               // Max clarifying questions (0 to skip)
    "contextFiles": [                     // Extra files the planner should read
      "docs/architecture.md"
    ]
  },

  // -- Curator (NEW in 0.11.0) -------------------------
  "curator": {
    "provider": "anthropic",              // "anthropic" | "openai" | "google" | "openai-compat"
    "model": "opus",                      // Default: opus (thorough codebase analysis)
    "endpoint": null,                     // Custom base URL (for openai-compat)
    "providerConfig": {},                 // Provider-specific settings
    "maxTurns": 25,                       // Max tool-use turns for curation
    "enabled": true                       // Set false to skip curation (generator explores on its own)
  },

  // -- Generator ---------------------------------------
  "generator": {
    "provider": "anthropic",              // "anthropic" | "openai" | "google" | "openai-compat"
    "model": "sonnet",                    // Any model string or shorthand
    "endpoint": null,                     // Custom base URL (for openai-compat)
    "providerConfig": {},                 // Provider-specific settings
    "maxTurnsPerSprint": 50,              // Max tool-use turns per sprint
    "autoCommit": true,                   // Auto-commit after each sprint
    "branchPattern": "bober/{feature-name}" // Git branch naming
  },

  // -- Evaluator ---------------------------------------
  "evaluator": {
    "provider": "anthropic",              // "anthropic" | "openai" | "google" | "openai-compat"
    "model": "sonnet",                    // Any model string or shorthand
    "endpoint": null,                     // Custom base URL (for openai-compat)
    "providerConfig": {},                 // Provider-specific settings
    "strategies": [                       // Evaluation strategies to run
      { "type": "typecheck", "required": true },
      { "type": "lint",      "required": true },
      { "type": "build",     "required": true },
      { "type": "unit-test", "required": true },
      { "type": "playwright","required": false }
    ],
    "maxIterations": 3,                   // Max rework cycles per sprint
    "plugins": [],                        // Custom evaluator plugin paths
    "panel": {                            // Multi-lens evaluation (opt-in, off by default)
      "enabled": false,                   // Run the evaluator across multiple lenses
      "lenses": [],                       // [] = built-ins: correctness, security, regression, quality, simplicity
      "maxConcurrent": 4                  // Max lenses evaluated in parallel
    }
  },

  // -- Documenter (per-sprint docs, on by default) -----
  "documenter": {
    "enabled": true,                      // Spawn a doc subagent after each sprint passes; set false to skip
    "model": "sonnet",                    // Model for the documentation pass
    "maxTurns": 20,                       // Max tool-use turns for the doc pass
    "timeoutMs": 300000,                  // Advisory: a documenter timeout never downgrades the passed sprint
    "provider": "anthropic",              // Optional provider override
    "endpoint": null,                     // Custom base URL (for openai-compat)
    "docsMode": "committed",              // 'committed' | 'local' | 'external' -- where the per-sprint record goes and whether it's committed
    "docsDir": null                       // Optional override; wins over docsMode's default in every mode. Relative -> project root, '~' -> home dir, absolute -> used as-is
  },

  // -- Kimi Code delegation (skill engine only, opt-in; see kimi.md) --
  "kimi": {
    "enabled": false,                     // Master switch; explicit "ask Kimi" requests work regardless
    "delegate": [],                       // ["generator"] -- Kimi writes sprint code in its own worktree; Claude reviews, merges, evaluates
    "secondOpinion": [],                  // ["planner", "evaluator"] -- read-only Kimi review after Claude's plan / passed evaluation
    "rules": [],                          // Plain-language routing for chat, e.g. "Ask Kimi to re-check every Solidity change"
    "model": "k3.1-pro",                  // Optional Kimi model alias; omit for Kimi Code's default
    "maxSessions": 3,                     // Kimi sessions open at once (max 3)
    "maxRounds": 5                        // Prompt rounds per Kimi session before Claude reports back
  },

  // Solo-vs-team docsMode recipes:
  //   "documenter": { "docsMode": "committed" }                                 // solo repo (default): docs/sprints/<id>.md, committed with the code
  //   "documenter": { "docsMode": "local", "docsDir": ".bober-docs/sprints" }   // team: on-disk, gitignored, never committed
  //   "documenter": { "docsMode": "external" }                                  // team: written outside the repo entirely, no git operation
  // Two things to know before choosing `local` with a `docsDir` outside the project root: git cannot
  // gitignore a path outside the repo, so out-of-repo output belongs to `external`, not `local`. And
  // explicitly setting `docsDir` resolves to an absolute, machine-specific path that gets interpolated
  // into the documenter prompt and persisted into the git-tracked `.bober/history.jsonl` -- an
  // explicit opt-in trade-off, not the default behavior.

  // -- Architect (lens panel, opt-in) ------------------
  "architect": {
    "panel": {
      "enabled": false,                   // Multi-lens architecture review (off by default)
      "lenses": [],                       // [] = built-ins: scalability, security, cost, operability, maintainability, reversibility, simplicity
      "maxConcurrent": 4
    }
  },

  // -- Security auditor (opt-in; whole section optional, default-off; agent-bober's own repo dogfoods it with { enabled: true, scanners: [] } — LLM-only) --
  "security": {                           // Optional. Omit entirely => byte-identical (no key, no defaults).
    "enabled": false,                     // Fail-closed pipeline gate runs ONLY when exactly true. NOT required by the standalone CLI.
    "failClosed": true,                   // Unparseable auditor output / timeout blocks. Default true.
    "timeoutMs": 300000,                  // Per-audit time-box (pipeline gate).
    "model": "opus",                      // Auditor model. Any model string or shorthand.
    "maxTurns": 20,                       // Max read-only tool-use turns for the audit.
    "standaloneBlockOn": "critical",      // CI threshold for `bober security-audit`: 'critical' | 'important'. Gate ignores this key.
    "scanners": [],                       // Opt-in deterministic pre-filter strategies (EvalStrategy[]). slither/semgrep JSON parsed into auditor priors; unknown scanners → raw-text excerpt. Nonzero exit ⇒ [] (use exit-0 commands). Empty ⇒ zero child processes.
    "hub": true                           // Emit critical (severity 5) / important (severity 3) findings into the priority hub after the verdict (gate + CLI). Best-effort; false ⇒ zero hub writes. Never affects the verdict/exit code.
  },

  // -- Sprint ------------------------------------------
  "sprint": {
    "maxSprints": 10,                     // Max sprints per plan
    "requireContracts": true,             // Require contract agreement before coding
    "sprintSize": "medium"                // "small" | "medium" | "large"
  },

  // -- Pipeline ----------------------------------------
  "pipeline": {
    // Orchestration engine. "pge" runs the graph engine and is an explicit opt-in that
    // never becomes the default; a topology that does not compile downgrades to "ts"
    // inside PgeEngine.run. See docs/pge-graph.md for what it does and does not yet cover.
    "engine": "ts",                       // "ts" (default) | "skill" | "workflow" | "medical-sop" | "pge"
    "researchPhase": true,                // Run two-phase research before planning (default: true)
    "architectPhase": false,              // Run solution architecture phase before planning (default: false)
    "maxIterations": 20,                  // Max total iterations across all sprints
    "requireApproval": false,             // Pause for user approval between sprints
    "contextReset": "always"              // "always" | "on-threshold" | "never"
  },

  // -- Commands ----------------------------------------
  "commands": {
    "install":   "npm install",
    "build":     "npm run build",
    "test":      "npm test",
    "lint":      "npm run lint",
    "dev":       "npm run dev",
    "typecheck": "npx tsc --noEmit"
  },

  // -- Teams (NEW: adding a team is data, not code) ----
  "defaultTeam": "programming",           // Optional. Active team when --team / chat <team> is omitted.
  "teams": {                              // Optional. Each entry is a team defined purely as DATA.
    "example": {
      "displayName": "Example research team",
      "memoryNamespace": "example",       // Lessons land in .bober/memory/example/
      "pipelineShape": "ts",              // Same enum as pipeline.engine (see above)
      "providers": { "chat": "openai" }   // Partial role->provider override; unset roles keep defaults
    }
  },

  // -- Medical team egress (Phase 6; all three axes default false) --
  "medical": {                            // Optional. Omit entirely => zero egress (all axes off).
    "egress": {                           // Three INDEPENDENT opt-in axes; code-enforced zero-egress default.
      "cloudInference": false,            // Permit cloud inference synthesis. Default false.
      "literatureRetrieval": false,       // Permit MedlinePlus literature retrieval. Default false.
      "deviceConnection": false           // Permit WHOOP device-connection egress. Default false.
    },
    "inference": {                        // Optional. Synthesis/critic model override. Omit => local Ollama default.
      "provider": "openai-compat",        // Default openai-compat. A CLOUD provider here needs egress.cloudInference=true.
      "endpoint": "http://localhost:11434/v1", // Default localhost (Ollama). Non-localhost => treated as cloud + gated.
      "model": "llama3"                   // Default llama3. Threaded into both synthesis and the grounding critic.
    },
    "vaultDir": ".bober/medical/vault"    // Optional. Vault dir for proactive-review Finding notes. Omit => <root>/.bober/medical/vault.
  },

  // -- Vault (on-device Obsidian MCP read/write adapter) --
  "vault": {                              // Optional. Omit entirely => no MCP adapter.
    "obsidian": {                         // Declares ONE on-device Obsidian MCP server.
      "name": "my_vault",                 // Alphanumeric/underscore. Used in errors — never secrets.
      "mcpCommand": "npx",                // Local executable to spawn (stdio). REMOTE schemes are refused.
      "mcpArgs": ["-y", "obsidian-mcp-server"],
      "mcpEnv": { "OBSIDIAN_API_KEY": "..." }, // OPAQUE secret — never logged or stringified.
      "enabled": true,                    // Default true.
      "toolNames": {                      // Optional. Override per-op tool names for a non-cyanheads server.
        "readNote": "obsidian_read_file",      // Default (cyanheads/obsidian-mcp-server).
        "writeNote": "obsidian_update_file",   // Default.
        "listNotes": "obsidian_list_files_in_dir" // Default.
      }
    }
  },

  // -- Task inbox Gmail egress (opt-in; isolated single axis, default false) --
  "taskInbox": {                          // Optional. Omit entirely => zero Gmail egress.
    "gmailEgress": false                  // Permit `agent-bober task from-gmail` to read a thread via the MCP connector. Default false.
  },

  // -- Calendar planner (Google Calendar egress, opt-in; default 'ics', zero-egress) --
  "calendar": {                           // Optional. Omit entirely => local .ics connector, zero cloud egress.
    "egress": {                           // Single opt-in axis; code-enforced fail-closed default.
      "cloudCalendar": false              // Permit Google Calendar (cloud) free/busy read + event write. Default false.
    },
    "connector": "ics",                   // 'ics' (local, default) | 'google' (cloud, needs egress.cloudCalendar=true + a 0600 token).
    "timezone": "America/New_York"        // Optional IANA tz, informational only (not used in epoch-ms slot math).
  },

  // -- Research scheduler online egress (opt-in; isolated single axis, default false) --
  "research": {                           // Optional. Omit entirely => research runs are fully offline.
    "egress": {                           // Single opt-in axis; code-enforced fail-closed default.
      "onlineResearch": false             // Permit `agent-bober research run` web/online retrieval. Default false.
    }
  }
}
```

> **The Obsidian MCP adapter is on-device only.** `VaultMcpAdapter` wraps the existing
> `ExternalMcpServer` and exposes `readNote` / `writeNote` / `listNotes` over the declared
> server. An `isOnDevice()` guard **refuses any non-local declaration before the server is
> spawned** — a `mcpCommand` with a remote URL scheme (`https?`/`wss?`/`ftp`/`tcp://`) or an
> `mcpArgs` element pointing at a non-loopback host throws (naming only `name`, never `mcpEnv`).
> `mcpEnv` is treated as opaque secrets and is never logged. Tool names default to
> cyanheads/obsidian-mcp-server and are overridable for other servers (e.g. the Obsidian Local
> REST API plugin's built-in MCP). The adapter is an independent read/write surface — it is **not**
> wired into `agent-bober vault reindex`, which reads notes from the local filesystem. See
> [docs/sprints/sprint-spec-20260628-obsidian-vault-store-4.md](sprints/sprint-spec-20260628-obsidian-vault-store-4.md).

> **Zero-egress is code-enforced for the medical team.** All three `medical.egress` axes
> default `false`, so a medical SOP turn makes **zero outbound calls** out of the box —
> a numeric question is answered from deterministic local compute and a literature
> question abstains, with no network module ever reached. The default is enforced two
> ways: the runtime `EgressGuard` (whose `assertAllowed` throws when an axis is off) and
> a scoped `no-restricted-imports` ESLint boundary over `src/medical/**/*.ts` that makes
> any network import a lint error (with **two** sanctioned exceptions — the
> literature-retrieval source `src/medical/retrieval/medline-source.ts` and the WHOOP
> client `src/medical/whoop/whoop-client.ts`). Opting `literatureRetrieval` **in** turns
> on a real MedlinePlus / NIH (no-auth) grounded retrieval + cited synthesis that
> **abstains unless a retrieved passage supports the claim**; it runs the synthesis on a
> **local** model (Ollama by default). Opting `deviceConnection` **in** turns on the
> authenticated WHOOP transport (OAuth2 refresh + paginated v2 fetch; credentials from
> `WHOOP_CLIENT_ID`/`WHOOP_CLIENT_SECRET` env vars + a `0600` refresh-token sidecar, no
> keychain) used by the on-demand `agent-bober medical whoop sync [--since <iso>]` command,
> which persists WHOOP recovery/sleep/cycle/workout into the medical health store
> (idempotent, fail-closed). The three axes are **independent** — enabling one never
> enables another. See
> [docs/teams.md](teams.md) ("EgressGuard + full SOP wiring", "MedlinePlus
> grounded retrieval + cited synthesis", and "WHOOP device-connection axis +
> authenticated transport").

> **The synthesis/critic model is configurable, and cloud is gated by `cloudInference`.**
> The optional `medical.inference` block `{ provider?, endpoint?, model? }` overrides the
> model used for grounded synthesis **and** the grounding critic. Omit it (the default) and
> the medical team uses the **local Ollama default** (`openai-compat`,
> `http://localhost:11434/v1`, `llama3`). A **cloud** provider here (anything that is not
> `openai-compat` against a `localhost` endpoint) is honoured **only** when
> `medical.egress.cloudInference` is `true`; with the axis off (the default) the resolver
> **fails closed to the local default** and **no cloud client is ever constructed** — so the
> out-of-the-box posture still makes zero cloud egress. The critic's outcome is recorded as
> the IDs/enums-only `criticVerdict` (`approve` / `reject-abstained` / `error-abstained`)
> field on the PHI-free `0600` medical audit log. See
> [docs/teams.md](teams.md) ("Configurable model + cloud-inference gating" and
> "Critic verdict in the audit").

> **Gmail capture is opt-in and default-off.** The isolated `taskInbox.gmailEgress` axis
> (default `false`, separate from the `medical.egress` axes) gates `agent-bober task from-gmail
> <thread>`. With the axis off — the default — the command **refuses with an opt-in message,
> sets `exitCode=1`, and constructs no MCP client / makes no network call**, so the
> out-of-the-box build performs **zero Gmail egress**. The gate fires fail-closed at two
> layers (the CLI returns before constructing the connector, and the `fromGmailTask` core
> throws before `mcp.start()`/`callTool()`), a missing/invalid config resolves to disabled,
> and any connector error is caught and **sanitized** (`KEY=VALUE` env assignments stripped to
> `[redacted]`, the same regex as `src/mcp/external-client.ts`) so tokens never leak. When
> enabled (plus an enabled `observability` provider named `gmail`), one thread is read on
> demand and captured through the same `captureTask` write path as `task add`. See
> [COMMANDS.md](../COMMANDS.md) (`agent-bober task from-gmail <thread>`) and
> [docs/sprints/sprint-spec-20260628-task-inbox-6.md](sprints/sprint-spec-20260628-task-inbox-6.md).

> **Google Calendar egress is opt-in and default-off.** The isolated `calendar.egress.cloudCalendar`
> axis (default `false`, separate from the `medical`/`taskInbox` axes) gates the Sprint 3 Google
> Calendar connector. With the axis off — the default — the calendar planner uses the local-first
> `.ics` connector and makes **zero cloud egress**; any Google read/write **refuses before constructing
> the MCP client**, naming `calendar.egress.cloudCalendar`. Enabling it also requires a provisioned
> `0600` OAuth token sidecar (`.bober/calendar/google-token.json`), and only a non-sensitive
> `calendarSafeTitle` (never the full finding title, evidence, or tags) ever leaves the device as the
> event summary; connector errors are sanitized (`KEY=VALUE` stripped, same regex as
> `src/mcp/external-client.ts`) so tokens never leak. Hosted OAuth is **unfit for unattended/cron runs**,
> so scheduled use should stay on the `.ics` fallback. See [docs/calendar.md](calendar.md) and
> [docs/sprints/sprint-spec-20260628-calendar-planner-3.md](sprints/sprint-spec-20260628-calendar-planner-3.md).

> **Online research egress is opt-in and default-off.** The isolated `research.egress.onlineResearch`
> axis (default `false`, **separate** from the `medical`/`taskInbox`/`calendar` axes) gates `bober
> research run` (and `agent-bober research tick`) web retrieval. With the axis off — the default — a research run uses only its injected
> provider clients and makes **zero outbound retrieval requests**; the `ResearchEgressGuard`
> (`src/research/egress.ts`, mirroring the medical `EgressGuard`) is fail-closed (`assertAllowed` throws
> `Egress axis 'online-research' not enabled` when off), and the runner's gated branch skips retrieval
> entirely so the retrieval client is **never constructed** and the note is byte-identical to the
> offline run. Opting in threads the retrieved source URLs into the note frontmatter `sources` list. See
> [COMMANDS.md](../COMMANDS.md) (Research Commands → "Online research egress") and
> [docs/sprints/sprint-spec-20260628-research-scheduler-3.md](sprints/sprint-spec-20260628-research-scheduler-3.md).

### Sprint Sizes

| Size | Generator Effort | Files Changed | Scope |
|---|---|---|---|
| `small` | 30-60 min | 1-2 files | Single concern |
| `medium` | 1-3 hours | 3-8 files | One cohesive feature slice |
| `large` | 3-5 hours | 5-15 files | Full feature vertical |

### Context Reset Modes

| Mode | Behavior |
|---|---|
| `always` | Fresh context for every sprint (recommended for long plans) |
| `on-threshold` | Reset when context usage exceeds 80% |
| `never` | Carry context across sprints (only for short plans) |

## Evaluator Strategies

### Built-in Strategies

| Strategy | What It Does |
|---|---|
| `typecheck` | Runs the configured typecheck command (e.g., `tsc --noEmit`) |
| `lint` | Runs the configured lint command (e.g., `eslint .`) |
| `build` | Runs the configured build command and checks for success |
| `unit-test` | Runs the configured test command |
| `playwright` | Runs Playwright E2E tests |
| `api-check` | Validates API endpoints respond correctly |

### Inline Command Evaluators

The strategy type is **open** -- you can use any name and provide a shell command directly. No plugin file needed:

```json
{
  "evaluator": {
    "strategies": [
      { "type": "typecheck", "required": true },
      { "type": "lint", "required": true },
      { "type": "k6", "command": "k6 run load-test.js", "required": false, "label": "Load Test" },
      { "type": "slither", "command": "slither .", "required": true, "label": "Security Audit" },
      { "type": "anchor-verify", "command": "anchor verify", "required": true },
      { "type": "cargo-test", "command": "cargo test", "required": true },
      { "type": "pytest", "command": "pytest --tb=short", "required": true },
      { "type": "mypy", "command": "mypy . --strict", "required": false }
    ]
  }
}
```

Any strategy with a `command` field runs that command and checks the exit code (0 = pass). Error output is parsed and included in the evaluator feedback. You can set a custom `timeout` in the config:

```json
{ "type": "k6", "command": "k6 run load.js", "required": false, "config": { "timeout": 300000 } }
```

### Custom Evaluator Plugins

For more complex evaluation logic, write a plugin that implements the `EvaluatorPlugin` interface:

```typescript
import type { EvaluatorPlugin, EvalContext, EvalResult } from "agent-bober";

const myPlugin: EvaluatorPlugin = {
  name: "My Custom Check",
  description: "Validates something specific to my project",

  async canRun(_projectRoot, _config) {
    return true;
  },

  async evaluate(context: EvalContext): Promise<EvalResult> {
    return {
      evaluator: "my-custom-check",
      passed: true,
      score: 100,
      details: [],
      summary: "All checks passed",
      feedback: "Everything looks good.",
      timestamp: new Date().toISOString(),
    };
  },
};

export default () => myPlugin;
```

Register plugins in `bober.config.json`:

```json
{
  "evaluator": {
    "strategies": [
      { "type": "custom", "plugin": "./my-evaluator.ts", "required": true }
    ]
  }
}
```

## Presets

### `nextjs`

Next.js full-stack (App Router, API routes, Prisma). Includes:

- Next.js with TypeScript, Tailwind CSS, ESLint
- API routes for backend logic
- Prisma ORM for database access
- Vitest for unit tests, Playwright for E2E

### `react-vite`

React + Vite + any backend. Includes:

- Vite dev server with React and TypeScript
- Vitest for unit tests, Playwright for E2E
- ESLint configured for TypeScript + React
- Flexible backend pairing (Express, Fastify, etc.)

### `solidity`

EVM smart contracts (Hardhat/Foundry). Includes:

- Hardhat or Foundry project setup
- OpenZeppelin Contracts integration
- Solhint for linting
- Hardhat tests or Forge tests
- Deployment and verification scripts

### `anchor`

Solana programs (Anchor/Rust). Includes:

- Anchor project setup with program scaffold
- TypeScript integration tests
- Cargo clippy for Rust linting
- IDL generation and client SDK
- Deployment scripts for devnet/mainnet

### `api-node`

Node.js API (Express/NestJS/Fastify). Includes:

- TypeScript API project structure
- Testing with Vitest or Jest
- ESLint and TypeScript strict mode
- Database integration (Prisma/Drizzle)

### `python-api`

Python API (FastAPI/Django). Includes:

- FastAPI or Django project structure
- pytest for testing
- Ruff/Black for linting and formatting
- SQLAlchemy or Django ORM for database access

### `brownfield`

Existing codebase with **intelligent auto-discovery**:

- Deep codebase scan: package scripts, CI configs, git history, code conventions, test setup
- Auto-generated project principles from discovered patterns
- Evaluator strategies auto-configured with real commands from your scripts and CI
- Conservative sprint sizes (`small`)
- Higher evaluator iteration limit (5 rework cycles)
- Emphasizes reading existing patterns before making changes

### `base`

Minimal config, planner decides everything. Just a `bober.config.json` with `build` as the only required evaluator strategy. Intended as a starting point for any tech stack not covered by other presets.
