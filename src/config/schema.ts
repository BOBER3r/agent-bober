import { z } from "zod";

// The engine-name tuple is the SINGLE source for both engine enums below
// (pipeline.engine and teams[].pipelineShape). engine.ts has zero runtime
// imports of its own, so this is a leaf value import — no module cycle.
import { PIPELINE_ENGINE_NAMES } from "../orchestrator/workflow/engine.js";

// ── Enums & Primitives ──────────────────────────────────────────────

export const ProjectModeSchema = z.enum(["greenfield", "brownfield"]);
export type ProjectMode = z.infer<typeof ProjectModeSchema>;

export const StackSchema = z.object({
  frontend: z.string().optional(),
  backend: z.string().optional(),
  blockchain: z.string().optional(),
  testing: z.string().optional(),
  database: z.string().optional(),
  language: z.string().optional(),
  other: z.array(z.string()).optional(),
});
export type Stack = z.infer<typeof StackSchema>;

export const ModelChoiceSchema = z.string().min(1);
export type ModelChoice = string;

export const GeneratorModelSchema = z.string().min(1);
export type GeneratorModel = string;

export const SprintSizeSchema = z.enum(["small", "medium", "large"]);
export type SprintSize = z.infer<typeof SprintSizeSchema>;

export const ContextResetSchema = z.enum([
  "always",
  "on-threshold",
  "never",
]);
export type ContextReset = z.infer<typeof ContextResetSchema>;

/**
 * Reasoning/output effort level (Sprint 3 — agent-loop capability port).
 * Mirrors `ChatParams.effort` (`src/providers/types.ts`) value-for-value;
 * only the Anthropic adapter forwards it (as `output_config.effort`).
 */
export const EffortSchema = z.enum(["low", "medium", "high", "xhigh", "max"]);
export type Effort = z.infer<typeof EffortSchema>;

/**
 * Optional per-run USD spend ceiling (Sprint 3 — agent-loop capability port).
 * `maxUsd: null` (or omitted) means uncapped — mirrors `Budget`'s own
 * null-means-unlimited convention (`src/orchestrator/workflow/budget.ts`).
 */
export const BudgetSectionSchema = z.object({
  maxUsd: z.number().positive().nullable().optional(),
});
export type BudgetSection = z.infer<typeof BudgetSectionSchema>;

/**
 * Well-known built-in evaluator strategy types.
 * The type field also accepts ANY string — unknown types are resolved
 * by looking for a matching registered plugin or the `command` field.
 */
export const BUILTIN_STRATEGY_TYPES = [
  "typecheck",
  "lint",
  "unit-test",
  "playwright",
  "api-check",
  "build",
  "custom",
] as const;
export type BuiltinStrategyType = (typeof BUILTIN_STRATEGY_TYPES)[number];

export const EvalStrategyTypeSchema = z.string().min(1);
export type EvalStrategyType = string;

// ── Eval Strategy ───────────────────────────────────────────────────

export const EvalStrategySchema = z.object({
  /** Strategy type — built-in name OR any custom name (e.g. "k6", "anchor-verify", "slither"). */
  type: EvalStrategyTypeSchema,
  /** Path to a custom plugin module (for type "custom" or any non-built-in type). */
  plugin: z.string().optional(),
  /** Shell command to run directly — shorthand alternative to writing a plugin file. */
  command: z.string().optional(),
  /** Whether this strategy must pass for the sprint to pass. */
  required: z.boolean(),
  /** Arbitrary config passed to the evaluator plugin. */
  config: z.record(z.string(), z.unknown()).optional(),
  /** Human-readable label (defaults to type if not set). */
  label: z.string().optional(),
});
export type EvalStrategy = z.infer<typeof EvalStrategySchema>;

// ── Section Schemas ─────────────────────────────────────────────────

export const ProjectSectionSchema = z.object({
  name: z.string().min(1, "Project name is required"),
  mode: ProjectModeSchema,
  preset: z.string().optional(),
  stack: StackSchema.optional(),
  description: z.string().optional(),
});
export type ProjectSection = z.infer<typeof ProjectSectionSchema>;

export const PlannerSectionSchema = z.object({
  maxClarifications: z.number().int().min(0).default(5),
  model: ModelChoiceSchema.default("opus"),
  contextFiles: z.array(z.string()).optional(),
  provider: z.string().optional(),
  endpoint: z.string().nullable().optional(),
  providerConfig: z.record(z.string(), z.unknown()).optional(),
  /** Reasoning/output effort forwarded to ChatParams.effort (Anthropic only). */
  effort: EffortSchema.optional(),
  /** Optional per-run USD spend ceiling. */
  budget: BudgetSectionSchema.optional(),
});
export type PlannerSection = z.infer<typeof PlannerSectionSchema>;

export const GeneratorSectionSchema = z.object({
  model: GeneratorModelSchema.default("sonnet"),
  maxTurnsPerSprint: z.number().int().min(1).default(50),
  autoCommit: z.boolean().default(true),
  branchPattern: z.string().default("bober/{feature-name}"),
  provider: z.string().optional(),
  endpoint: z.string().nullable().optional(),
  providerConfig: z.record(z.string(), z.unknown()).optional(),
  /** Reasoning/output effort forwarded to ChatParams.effort (Anthropic only). */
  effort: EffortSchema.optional(),
  /** Optional per-run USD spend ceiling. */
  budget: BudgetSectionSchema.optional(),
  /**
   * When true, contiguous read-only tool calls (read_file/glob/grep) within a
   * turn execute concurrently instead of strictly serially (ADR-2, agent-loop
   * capability port sprint 4). Optional, no default — absent/false is
   * byte-identical to the pre-change serial loop.
   */
  parallelReadOnlyTools: z.boolean().optional(),
});
export type GeneratorSection = z.infer<typeof GeneratorSectionSchema>;

export const EvaluatorSectionSchema = z.object({
  model: GeneratorModelSchema.default("sonnet"),
  strategies: z.array(EvalStrategySchema),
  maxIterations: z.number().int().min(1).default(3),
  plugins: z.array(z.string()).optional(),
  provider: z.string().optional(),
  endpoint: z.string().nullable().optional(),
  providerConfig: z.record(z.string(), z.unknown()).optional(),
  panel: z.object({
    enabled: z.boolean().default(false),
    lenses: z.array(z.string()).default([]),
    maxConcurrent: z.number().int().min(1).default(4),
  }).default({ enabled: false, lenses: [], maxConcurrent: 4 }),
  /** Reasoning/output effort forwarded to ChatParams.effort (Anthropic only). */
  effort: EffortSchema.optional(),
  /** Optional per-run USD spend ceiling. */
  budget: BudgetSectionSchema.optional(),
});
export type EvaluatorSection = z.infer<typeof EvaluatorSectionSchema>;

// ── Architect Section ────────────────────────────────────────────────

export const ArchitectSectionSchema = z.object({
  panel: z.object({
    enabled: z.boolean().default(false),
    lenses: z.array(z.string()).default([]),
    maxConcurrent: z.number().int().min(1).default(4),
  }).default({ enabled: false, lenses: [], maxConcurrent: 4 }),
});
export type ArchitectSection = z.infer<typeof ArchitectSectionSchema>;

export const SprintSectionSchema = z.object({
  maxSprints: z.number().int().min(1).default(10),
  requireContracts: z.boolean().default(true),
  sprintSize: SprintSizeSchema.default("medium"),
});
export type SprintSection = z.infer<typeof SprintSectionSchema>;

export const CuratorSectionSchema = z.object({
  model: ModelChoiceSchema.default("opus"),
  maxTurns: z.number().int().min(1).default(25),
  enabled: z.boolean().default(true),
  provider: z.string().optional(),
  endpoint: z.string().nullable().optional(),
  providerConfig: z.record(z.string(), z.unknown()).optional(),
  /** Reasoning/output effort forwarded to ChatParams.effort (Anthropic only). */
  effort: EffortSchema.optional(),
  /** Optional per-run USD spend ceiling. */
  budget: BudgetSectionSchema.optional(),
});
export type CuratorSection = z.infer<typeof CuratorSectionSchema>;

export const CodeReviewSectionSchema = z.object({
  timeoutMs: z.number().int().positive().default(300_000),
  enabled: z.boolean().default(true),
  model: ModelChoiceSchema.default("sonnet"),
  maxTurns: z.number().int().min(1).default(15),
  provider: z.string().optional(),
  endpoint: z.string().nullable().optional(),
  providerConfig: z.record(z.string(), z.unknown()).optional(),
});
export type CodeReviewSection = z.infer<typeof CodeReviewSectionSchema>;

// ── Security Section (opt-in stack-aware audit; default-off) ─────────

/**
 * Configuration for the bober-security-auditor role (spec-20260712).
 * Opt-in and default-off: `enabled: false` and the section itself is wired
 * `.optional()` on BoberConfigSchema with no top-level default, so a config
 * that omits `security` entirely stays byte-identical (no defaults leak in).
 * `standaloneBlockOn`/`hub` are consumed by later sprints (gate + hub
 * emission) but are declared here now to avoid re-touching this schema.
 */
/**
 * Sprint-6: opt-in real-diff configuration (ADR-5 — the orchestrator, not
 * the auditor, owns the diff). `mode` defaults to `"estimated-files"`,
 * today's exact behavior; `git-diff` is never the default (fail-safe
 * opt-in, nonGoals[1]).
 */
export const SecurityDiffConfigSchema = z.object({
  mode: z.enum(["estimated-files", "git-diff"]).default("estimated-files"),
  baseRef: z.string().optional(),
  expandWithGraph: z.boolean().default(false),
});
export type SecurityDiffConfig = z.infer<typeof SecurityDiffConfigSchema>;

/**
 * Sprint-7: opt-in supply-chain/dependency/secret scanner axis. `enabled`
 * defaults false and `scanners` reuses `EvalStrategySchema` (the same shape
 * `security.scanners` uses) — the supply-chain parser kinds (npm-audit,
 * osv-scanner, gitleaks) are detected the same way as any other scanner.
 */
export const SecuritySupplyChainConfigSchema = z.object({
  enabled: z.boolean().default(false),
  scanners: z.array(EvalStrategySchema).default([]),
});
export type SecuritySupplyChainConfig = z.infer<typeof SecuritySupplyChainConfigSchema>;

/**
 * Sprint-7: egress axis gating network-capable supply-chain scanners
 * (npm-audit/osv-scanner hit a remote registry/vulnerability DB).
 * `onlineResearch` defaults false (fail-safe opt-in), mirroring the
 * research/medical online-research egress precedent.
 */
export const SecurityEgressConfigSchema = z.object({
  onlineResearch: z.boolean().default(false),
});
export type SecurityEgressConfig = z.infer<typeof SecurityEgressConfigSchema>;

export const SecuritySectionSchema = z.object({
  enabled: z.boolean().default(false),
  /** Fail-closed: unparseable auditor output or a timeout blocks. Default true. */
  failClosed: z.boolean().default(true),
  timeoutMs: z.number().int().positive().default(300_000),
  model: ModelChoiceSchema.default("opus"),
  maxTurns: z.number().int().min(1).default(20),
  provider: z.string().optional(),
  endpoint: z.string().nullable().optional(),
  providerConfig: z.record(z.string(), z.unknown()).optional(),
  /** Optional per-run USD spend ceiling. */
  budget: BudgetSectionSchema.optional(),
  /** Opt-in deterministic scanner pre-filter strategies (e.g. slither, semgrep). */
  scanners: z.array(EvalStrategySchema).default([]),
  /** Blocking threshold for the standalone `bober security-audit` CLI (sprint 4). */
  standaloneBlockOn: z.enum(["critical", "important"]).default("critical"),
  /** Whether findings are emitted to the priority hub (sprint 6). Default true. */
  hub: z.boolean().default(true),
  /**
   * Opt-in real-diff provider config (sprint 6). OPTIONAL with no outer
   * default — a config that omits `diff` entirely stays byte-identical
   * (no defaults leak in), same guarantee as `security` itself (sc-6-3).
   */
  diff: SecurityDiffConfigSchema.optional(),
  /**
   * Sprint-7: opt-in supply-chain axis config. OPTIONAL with no outer
   * default — a config that omits `supplyChain` entirely stays
   * byte-identical (no defaults leak in), same guarantee as `diff` (sc-7-3).
   */
  supplyChain: SecuritySupplyChainConfigSchema.optional(),
  /**
   * Sprint-7: egress axis gating network-capable supply-chain scanners.
   * OPTIONAL with no outer default (same byte-identical guarantee as above).
   */
  egress: SecurityEgressConfigSchema.optional(),
  /**
   * Sprint-8: opt-in adversarial finder->verifier stage config. OPTIONAL
   * with no outer default — a config that omits `verifier` entirely stays
   * byte-identical (no defaults leak in), same guarantee as `diff` /
   * `supplyChain` / `egress` above (sc-8-5). `maxTurns` defaults lower than
   * the finder's (10 vs 20) — refutation needs fewer turns than the
   * original audit.
   */
  verifier: z
    .object({
      enabled: z.boolean().default(false),
      model: ModelChoiceSchema.default("opus"),
      maxTurns: z.number().int().min(1).default(10),
    })
    .optional(),
});
export type SecuritySection = z.infer<typeof SecuritySectionSchema>;

/**
 * Sprint-20260731: the documenter's output-location/git-behavior modes.
 * Extracted as a named schema so `documenter-agent.ts` can import the
 * union as a type without re-declaring it.
 */
export const DocumenterDocsModeSchema = z.enum(["committed", "local", "external"]);
export type DocumenterDocsMode = z.infer<typeof DocumenterDocsModeSchema>;

/**
 * Per-sprint documenter — writes docs immediately after a sprint's evaluator
 * passes (instead of batching all docs into a final sprint). Advisory: a
 * documenter failure never downgrades the already-passed sprint.
 */
export const DocumenterSectionSchema = z.object({
  timeoutMs: z.number().int().positive().default(300_000),
  enabled: z.boolean().default(true),
  model: ModelChoiceSchema.default("sonnet"),
  maxTurns: z.number().int().min(1).default(20),
  provider: z.string().optional(),
  endpoint: z.string().nullable().optional(),
  providerConfig: z.record(z.string(), z.unknown()).optional(),
  /**
   * Sprint-20260731: where/how the per-sprint doc record is written.
   * `committed` reproduces today's behavior byte-for-byte (write under
   * `docs/sprints/` inside the repo and let the LLM `git add`/`git commit`
   * it). `local` writes under `docsDir` inside the repo without committing
   * (a deterministic helper ensures `.gitignore` covers `docsDir`).
   * `external` writes outside the repo entirely (default
   * `~/.bober/docs/<project.name>/sprints`) with no git operations at all.
   * Defaults to `committed` so configs that omit this key are unaffected
   * (sc-1-1, nonGoals[0]).
   */
  docsMode: DocumenterDocsModeSchema.default("committed"),
  /**
   * Optional override for where the per-sprint doc record is written, in
   * any `docsMode`. Relative paths resolve against the project root;
   * absolute and `~`-prefixed paths are honored as-is. When unset, each
   * mode falls back to its own default location (`docs/sprints/` under
   * the project root for `committed`/`local`, or
   * `~/.bober/docs/<project.name>/sprints` for `external`) — see
   * `resolveSprintDocPath` in documenter-agent.ts.
   */
  docsDir: z.string().optional(),
});
export type DocumenterSection = z.infer<typeof DocumenterSectionSchema>;

/**
 * Roles Kimi Code can take over in the skill engine (`/bober-sprint`, `/bober-run`).
 * Kimi works in its own git worktree; Claude reviews its diff and the Claude evaluator
 * judges the sprint as usual.
 */
export const KimiDelegateRoleSchema = z.enum(["generator"]);
export type KimiDelegateRole = z.infer<typeof KimiDelegateRoleSchema>;

/**
 * Roles Claude keeps, with a read-only Kimi second opinion afterwards. Claude re-checks
 * every point Kimi raises at its source before acting on it.
 */
export const KimiSecondOpinionRoleSchema = z.enum(["planner", "evaluator"]);
export type KimiSecondOpinionRole = z.infer<typeof KimiSecondOpinionRoleSchema>;

/**
 * Kimi Code delegation (opt-in, default off). Read by the `bober-kimi`, `bober.sprint`,
 * `bober.run` and `bober.plan` skills; Kimi is driven through the local KAP server of Kimi Code
 * Desktop with `agent-bober kimi`. The standalone TS pipeline (`agent-bober run`) does
 * not use it: Kimi's subscription is for interactive use, so every delegation must come
 * from a task the user started in a Claude session.
 */
export const KimiSectionSchema = z.object({
  enabled: z.boolean().default(false),
  /** Roles Kimi performs instead of the Claude subagent. */
  delegate: z.array(KimiDelegateRoleSchema).default([]),
  /** Roles Claude performs, followed by a read-only Kimi review. */
  secondOpinion: z.array(KimiSecondOpinionRoleSchema).default([]),
  /**
   * Plain-language routing rules for ordinary chat outside the pipeline, e.g.
   * "Ask Kimi for a second opinion on every Solidity change". Claude follows them
   * in addition to explicit requests ("отдай Kimi", "ask Kimi").
   */
  rules: z.array(z.string().min(1)).default([]),
  /** Kimi model alias, e.g. "k3.1-pro". Absent = Kimi Code's own default. */
  model: z.string().min(1).optional(),
  /** Kimi sessions open at once. */
  maxSessions: z.number().int().min(1).max(3).default(3),
  /** Prompt rounds per Kimi session before Claude reports back to the user. */
  maxRounds: z.number().int().min(1).max(10).default(5),
});
export type KimiSection = z.infer<typeof KimiSectionSchema>;

/** Well-known checkpoint mechanism names. */
export const CheckpointMechanismSchema = z.enum(["noop", "cli", "disk", "pr"]);
export type CheckpointMechanismName = z.infer<typeof CheckpointMechanismSchema>;

export const PipelineSectionSchema = z.object({
  maxIterations: z.number().int().min(1).default(20),
  /** Maximum times the router re-invokes a responsible agent after rejection. Default 3, min 1, max 10. */
  maxCheckpointIterations: z.number().int().min(1).max(10).default(3),
  requireApproval: z.boolean().default(false),
  contextReset: ContextResetSchema.default("always"),
  researchPhase: z.boolean().default(true),
  architectPhase: z.boolean().default(false),
  /** Pipeline execution mode. 'autopilot' auto-approves all checkpoints; 'careful' defaults to disk mechanism. Default: 'autopilot'. */
  mode: z.enum(["autopilot", "careful"]).default("autopilot"),
  /** Global default checkpoint mechanism name. When unset, resolved at runtime from pipeline.mode. Optional — leave unset to use mode-based default. */
  checkpointMechanism: CheckpointMechanismSchema.optional(),
  /** Per-checkpoint mechanism overrides. Keys are checkpoint IDs (e.g., 'post-research'); values are mechanism names. Default: {}. */
  checkpointOverrides: z.record(z.string(), CheckpointMechanismSchema).default({}),
  /** How long (ms) the disk and CLI mechanisms wait for approval before timing out. Default: 86400000 (24 hours). */
  approvalTimeoutMs: z.number().int().min(1000).default(86_400_000),
  /** How often (ms) the PR mechanism polls for PR merge/close events. Default: 30000 (30 seconds). */
  prPollMs: z.number().int().min(10_000).default(30_000),
  /** Sprint 20: escape hatch for fully-automated environments (CI, batch jobs)
   *  where no human is available. When false (default), risky actions trigger
   *  a non-noop mechanism floor (default 'disk') even in mode='autopilot' +
   *  checkpointMechanism='noop'. When true, risky actions are auto-approved
   *  with a STERN warning logged and the ChangeEntry STILL recorded with the
   *  required inverse. This is "skip the interactive approval" — NOT "skip
   *  the audit trail." Documented as a footgun in skills/bober.deploy/SKILL.md. */
  allowAutopilotRiskyActions: z.boolean().default(false),
  /** Sprint 3 (cockpit-integration): per-subscription bounded queue for the
   *  event-stream notification fan-out. Default 1000. When the queue overflows,
   *  the oldest events are dropped and a single `bober/events.dropped`
   *  notification with `{ subscriptionId, dropped: N }` is emitted per
   *  overflow window. */
  eventQueueBound: z.number().int().min(1).default(1000),
  /** Sprint 4 (cockpit-integration): root directory (relative to projectRoot) under
   *  which git worktrees are created. Default '.bober/worktrees'. The full worktree
   *  path is <projectRoot>/<worktreeRoot>/<runId>. */
  worktreeRoot: z.string().default(".bober/worktrees"),
  /** Sprint 4 (cockpit-integration): when true (default), the worktree is removed
   *  via `git worktree remove` after a successful pipeline run. On failure the
   *  worktree is ALWAYS retained for debugging regardless of this flag. */
  cleanupWorktreeOnSuccess: z.boolean().default(true),
  /** Orchestration engine. 'ts' runs the built-in TypeScript pipeline (default). 'skill' and 'workflow' select alternative engines. 'pge' runs the graph engine and is an explicit opt-in that never becomes the default; a topology that does not compile downgrades to 'ts' inside PgeEngine.run. Values come from PIPELINE_ENGINE_NAMES. Default: 'ts'. */
  engine: z.enum([...PIPELINE_ENGINE_NAMES]).default("ts"),
  /**
   * Per-run USD spend ceiling for the whole pipeline.
   *
   * Optional, and ABSENT MEANS UNCAPPED — the same null-means-unlimited convention every
   * other `budget` section in this file uses. The graph engine checks it at each superstep
   * barrier and ABORTS with a typed `BudgetExceededError` when the run's ledger has passed
   * it; the imperative engine has its own per-role budgets and is unaffected.
   */
  budget: BudgetSectionSchema.optional(),
});
export type PipelineSection = z.infer<typeof PipelineSectionSchema>;

export const CommandsSectionSchema = z.object({
  install: z.string().optional(),
  build: z.string().optional(),
  test: z.string().optional(),
  lint: z.string().optional(),
  dev: z.string().optional(),
  typecheck: z.string().optional(),
});
export type CommandsSection = z.infer<typeof CommandsSectionSchema>;

// ── Graph Section (tokensave integration) ───────────────────────────

export const GraphLanguageTierSchema = z.enum(["core", "extended", "all"]);
export type GraphLanguageTier = z.infer<typeof GraphLanguageTierSchema>;

/**
 * Per-role token budgets for pre-flight graph context injection (ADR-9).
 * Budgets are enforced on the FORMATTED markdown output (not raw graph results).
 * Token counting uses Math.ceil(text.length / 4) as a conservative estimate.
 */
export const GraphPreflightBudgetsSchema = z.object({
  architect: z.number().int().positive().default(4000),
  curator: z.number().int().positive().default(2000),
  generator: z.number().int().positive().default(1000),
  evaluator: z.number().int().positive().default(1500),
  /** camelCase alias for the 'researcher-phase2' role. */
  researcherPhase2: z.number().int().positive().default(3000),
});
export type GraphPreflightBudgets = z.infer<typeof GraphPreflightBudgetsSchema>;

export const GraphSectionSchema = z.object({
  enabled: z.boolean().default(false),
  tokensavePath: z.string().optional(),
  /** Explicit engine override. Unset = auto-detect (tokensave preferred). */
  backend: z.enum(["tokensave", "code-review-graph"]).optional(),
  /** Custom code-review-graph binary path (mirrors tokensavePath). */
  codeReviewGraphPath: z.string().optional(),
  autoSync: z.boolean().default(true),
  languageTier: GraphLanguageTierSchema.default("core"),
  manifestPath: z.string().default(".bober/graph/manifest.json"),
  syncTimeoutMs: z.number().int().positive().default(2000),
  queryTimeoutMs: z.number().int().positive().default(5000),
  debounceMs: z.number().int().nonnegative().default(750),
  hookQueueMax: z.number().int().positive().default(50),
  maxEngineRssMb: z.number().int().positive().default(512),
  /** When true (default) and graph.enabled=true, graph_* tools are
   *  exposed on the external MCP server (Cursor/Windsurf). When false,
   *  graph tools remain available to the internal orchestrator only. */
  exposeOnExternalMcp: z.boolean().default(true),
  /** Per-role token budgets for pre-flight graph context injection (ADR-9). */
  preflightBudgets: GraphPreflightBudgetsSchema.default({
    architect: 4000,
    curator: 2000,
    generator: 1000,
    evaluator: 1500,
    researcherPhase2: 3000,
  }),
});
export type GraphSection = z.infer<typeof GraphSectionSchema>;

// ── Observability Section (Sprint 16 — MCP plugin slots) ────────────

/** Categories of observability data a provider can serve. */
export const ObservabilityProviderKindSchema = z.enum([
  "logs",
  "metrics",
  "traces",
  "errors",
  "custom",
]);
export type ObservabilityProviderKind = z.infer<typeof ObservabilityProviderKindSchema>;

/**
 * One declared external MCP server providing observability tools.
 * At diagnoser spawn time the orchestrator spawns mcpCommand with
 * mcpArgs and mcpEnv, lists its tools, and merges them into the
 * diagnoser's tool set under the prefix `obs__<name>__<tool>`.
 */
export const ObservabilityProviderSchema = z.object({
  /** Unique name used in the obs__<name>__<tool> namespace prefix. */
  name: z.string().min(1).regex(/^[a-z0-9_]+$/i, "name must be alphanumeric/underscore"),
  kind: ObservabilityProviderKindSchema,
  /** Executable to spawn (e.g., "node", "/usr/local/bin/mcp-grafana"). */
  mcpCommand: z.string().min(1),
  mcpArgs: z.array(z.string()).optional(),
  /** Env vars passed to the child — may contain SECRETS (treat as opaque). */
  mcpEnv: z.record(z.string(), z.string()).optional(),
  enabled: z.boolean().default(true),
});
export type ObservabilityProvider = z.infer<typeof ObservabilityProviderSchema>;

export const ObservabilitySectionSchema = z.object({
  providers: z.array(ObservabilityProviderSchema).default([]),
});
export type ObservabilitySection = z.infer<typeof ObservabilitySectionSchema>;

// ── Incident Section (Sprint 23 — postmortem automation) ─────────────

export const IncidentSectionSchema = z.object({
  /** When true (default), an incident transition to status='resolved' triggers
   *  asynchronous postmortem generation. The status transition itself returns
   *  immediately — postmortem synthesis runs fire-and-forget and updates
   *  incident.json.postmortemPath when complete. Set false to disable auto-gen
   *  (e.g., for CI environments or read-only audits). Sprint 23. */
  autoPostmortem: z.boolean().default(true),
});
export type IncidentSection = z.infer<typeof IncidentSectionSchema>;

// ── Telemetry Section (Sprint 28 — opt-in local-only event log) ──────

export const TelemetrySectionSchema = z.object({
  /** When true, the orchestrator appends JSONL events to .bober/telemetry/<date>.jsonl
   *  for tracking checkpoint approval rates, incident resolution times, agent retry
   *  counts. Default false (no events written). No network egress under any condition
   *  — see ESLint no-restricted-imports rule in eslint.config.js for src/telemetry/. */
  enabled: z.boolean().default(false),
});
export type TelemetrySection = z.infer<typeof TelemetrySectionSchema>;

// ── Task Inbox Section (Sprint 6 — opt-in Gmail egress axis) ─────────

export const TaskInboxSectionSchema = z.object({
  /** When true, `bober task from-gmail` may read a Gmail thread via the MCP
   *  connector. Default false — zero Gmail egress unless explicitly opted in. */
  gmailEgress: z.boolean().default(false),
});
export type TaskInboxSection = z.infer<typeof TaskInboxSectionSchema>;

// ── History Section (Sprint 1 — scale-safe rotation) ─────────────────

export const HistorySectionSchema = z.object({
  /** Max entries kept in the active history.jsonl before rotation moves the
   *  oldest overflow to history.archive.jsonl. Positive integer, default 2000. */
  maxActiveLines: z.number().int().positive().default(2000),
});
export type HistorySection = z.infer<typeof HistorySectionSchema>;

// ── Chat Section ─────────────────────────────────────────────────────

export const ChatSectionSchema = z.object({
  model: ModelChoiceSchema.default("opus"),
  provider: z.string().optional(),
  endpoint: z.string().nullable().optional(),
  providerConfig: z.record(z.string(), z.unknown()).optional(),
});
export type ChatSection = z.infer<typeof ChatSectionSchema>;

// ── Team Section (Phase 4 — domain-agnostic team abstraction) ────────

/** Schema for a single team entry declared under config.teams. All fields optional. */
export const TeamConfigSchema = z.object({
  displayName: z.string().optional(),
  /** Memory namespace segment — restricted to a safe path segment. */
  memoryNamespace: z.string().regex(/^[a-z0-9_-]+$/i).optional(),
  /** Orchestration engine shape for this team. Built from the SAME PIPELINE_ENGINE_NAMES tuple as PipelineSectionSchema.engine — the two enums can no longer drift apart. */
  pipelineShape: z.enum([...PIPELINE_ENGINE_NAMES]).optional(),
  /** Partial role -> provider override. Keys SHOULD be RoleName values. */
  providers: z.record(z.string(), z.string()).optional(),
  roles: z.array(z.object({ name: z.string(), displayName: z.string() })).optional(),
  guardrails: z.unknown().optional(),
});
export type TeamConfig = z.infer<typeof TeamConfigSchema>;

// ── Medical Section (Phase 6, Sprint 6 — two egress axes default off) ──

export const MedicalSectionSchema = z.object({
  /** Egress opt-in axes (ADR-6). Both default false — zero outbound bytes by default. */
  egress: z
    .object({
      /** When true, cloud inference synthesis is permitted. Default false. */
      cloudInference: z.boolean().default(false),
      /** When true, literature retrieval (MedlinePlus) is permitted. Default false. */
      literatureRetrieval: z.boolean().default(false),
      /** When true, WHOOP device-connection egress is permitted (ADR-1). Default false. */
      deviceConnection: z.boolean().default(false),
    })
    .optional(),
  /**
   * Optional synthesis/critic model override (Sprint 3 — grounding-critic).
   * Absent => local Ollama default (openai-compat http://localhost:11434/v1, llama3).
   * A CLOUD provider here is only honoured when egress.cloudInference is true (fail-closed otherwise).
   */
  inference: z
    .object({
      provider: z.string().optional(),
      endpoint: z.string().optional(),
      model: z.string().optional(),
    })
    .optional(),
  /** Optional vault dir for medical Findings/notes. Default: <projectRoot>/.bober/medical/vault. */
  vaultDir: z.string().optional(),
});
export type MedicalSection = z.infer<typeof MedicalSectionSchema>;

// ── Fleet Section (Phase B — inter-agent blackboard, child-visible) ──

export const FleetSectionSchema = z.object({
  /** Absolute path to the shared WAL facts.db file. */
  blackboardDbPath: z.string(),
  /** Namespace scoping all findings for this fleet run. */
  blackboardNamespace: z.string(),
  /** This child's own subject identifier (equals the child folder name). */
  blackboardSubject: z.string(),
  /** Maximum number of exchange rounds (1–3). */
  maxRounds: z.number().int().min(1).max(3),
});
export type FleetSection = z.infer<typeof FleetSectionSchema>;

// ── Vault Section (Sprint 4 — on-device Obsidian MCP) ────────────────

/**
 * Configuration for one on-device Obsidian MCP server.
 * Mirrors ObservabilityProviderSchema but drops `kind` and adds `toolNames`.
 * mcpEnv may contain secrets — treat as opaque (never log, never stringify).
 */
export const VaultObsidianSchema = z.object({
  /** Unique server name (used in error messages — never secrets). */
  name: z.string().min(1).regex(/^[a-z0-9_]+$/i, "name must be alphanumeric/underscore"),
  /** Executable to spawn (e.g., "npx", "/usr/local/bin/obsidian-mcp"). */
  mcpCommand: z.string().min(1),
  mcpArgs: z.array(z.string()).optional(),
  /** Env vars passed to the child — may contain SECRETS (treat as opaque, never log). */
  mcpEnv: z.record(z.string(), z.string()).optional(),
  enabled: z.boolean().default(true),
  /**
   * Override the server tool names per logical operation.
   * When absent, cyanheads/obsidian-mcp-server defaults are used (see DEFAULT_VAULT_TOOL_NAMES).
   * Provide overrides when using a different MCP server (e.g., Obsidian Local REST API).
   */
  toolNames: z
    .object({
      readNote: z.string().optional(),
      writeNote: z.string().optional(),
      listNotes: z.string().optional(),
    })
    .optional(),
});
export type VaultObsidian = z.infer<typeof VaultObsidianSchema>;

export const VaultSectionSchema = z.object({ obsidian: VaultObsidianSchema.optional() });
export type VaultSection = z.infer<typeof VaultSectionSchema>;

// ── Calendar Section (Sprint 3 — cloud-calendar egress axis default off) ──

export const CalendarSectionSchema = z.object({
  /** Egress opt-in axis (Sprint 3). Default false — zero cloud egress by default. */
  egress: z
    .object({
      /** When true, Google Calendar (cloud) egress is permitted. Default false (fail-closed). */
      cloudCalendar: z.boolean().default(false),
    })
    .optional(),
  /** Which connector to use. Default 'ics' (local, zero-egress). */
  connector: z.enum(["ics", "google"]).default("ics"),
  /** Optional IANA timezone (informational only; not used in epoch-ms math). */
  timezone: z.string().optional(),
});
export type CalendarSection = z.infer<typeof CalendarSectionSchema>;

// ── Research Section (Sprint 3 — online-research egress axis default off) ──

export const ResearchSectionSchema = z.object({
  /** Egress opt-in axis. Default false — zero outbound bytes by default (fail-closed, ADR-6 lineage). */
  egress: z
    .object({
      /** When true, online/web research retrieval is permitted. Default false. */
      onlineResearch: z.boolean().default(false),
    })
    .optional(),
});
export type ResearchSection = z.infer<typeof ResearchSectionSchema>;

// ── Tools Section (Sprint 10 — opt-in MCP tool bridge, default off) ──

/** One configured MCP server the opt-in bridge spawns to expose its tools as loop ToolDefs. */
export const McpBridgeServerSchema = z.object({
  /** Executable to spawn (e.g., "node", "npx", "/usr/local/bin/some-mcp-server"). */
  command: z.string().min(1),
  args: z.array(z.string()).default([]),
});
export type McpBridgeServer = z.infer<typeof McpBridgeServerSchema>;

export const ToolsSectionSchema = z.object({
  /** Opt-in bridge exposing a configured MCP server's tools as agentic-loop
   *  ToolDefs (agent-loop-capability-port sprint 10). Default false —
   *  disabled means no MCP process/transport is ever created and the loop's
   *  tool list is unchanged. Only constructed by a consumer that reads
   *  `enabled === true` at the call site (never at config parse time). */
  mcpBridge: z
    .object({
      enabled: z.boolean().default(false),
      server: McpBridgeServerSchema,
    })
    .optional(),
});
export type ToolsSection = z.infer<typeof ToolsSectionSchema>;

// ── SEO Section (Sprint 1 — ultimate-seo-suite; two egress axes default off) ──

/**
 * Configuration for the bober-seo capability (spec-20260715). Opt-in and
 * default-off: the two live-data egress axes (`search-console`,
 * `serp-provider`) each default false, and the whole `seo` section is wired
 * `.optional()` on BoberConfigSchema with no top-level default, so a config
 * that omits `seo` entirely stays byte-identical (no defaults leak in) —
 * mirrors the security-section idiom (schema.ts:246-296) and the medical
 * nested-egress idiom (schema.ts:525-536).
 */
export const SeoConfigSchema = z.object({
  /**
   * Two live-data egress axes (search-console, serp-provider). Both default
   * false — the offline LocalExportSource path needs neither. OPTIONAL with
   * no outer default — a config that omits `egress` entirely stays
   * byte-identical, same guarantee as `security.egress` (schema.ts:280).
   */
  egress: z
    .object({
      /** When true, Google Search Console API egress is permitted. Default false. */
      "search-console": z.boolean().default(false),
      /** When true, DataForSEO SERP/keywords/backlinks egress is permitted. Default false. */
      "serp-provider": z.boolean().default(false),
      /** When true, live AI-visibility/GEO provider egress (BYOK grounded-LLM API spine) is permitted. Default false. */
      "ai-visibility": z.boolean().default(false),
      /** When true, damcrawler-backed site crawling (crawl/url-coverage/link-graph/SERP-scrape) is permitted. Default false. */
      "site-crawl": z.boolean().default(false),
      /**
       * When true, the AI-visibility UI-scrape arm's egress is permitted.
       * SEPARATE axis from `ai-visibility` (ADR-5, in-house-ai-visibility
       * architecture line 44) — default false and, as of Sprint 3, composes
       * NO provider yet (axis-only; the scrape arm lands Sprint 10).
       */
      "ai-visibility-scrape": z.boolean().default(false),
    })
    .optional(),
  /**
   * Opt-in adversarial downgrade-only verifier stage (mirrors
   * `security.verifier`, schema.ts:289-295). OPTIONAL with no outer
   * default — omitting `verifier` entirely stays byte-identical.
   */
  verifier: z.object({ enabled: z.boolean().default(false) }).optional(),
  /**
   * Per-run USD spend ceiling for PAYG DataForSEO calls. Reuses
   * `BudgetSectionSchema` (schema.ts:48-51) verbatim; null/absent = uncapped.
   */
  budget: BudgetSectionSchema.optional(),
  /** Default domain/URL/local path used when the CLI omits [target]. */
  defaultTarget: z.string().optional(),
  /** Citation-gate blocking threshold for the CI exit code. Default 'critical-uncited'. */
  blockThreshold: z.enum(["never", "any-uncited", "critical-uncited"]).default("critical-uncited"),
  /**
   * Which SERP provider implementation serves the `serp` capability. OPTIONAL
   * with an INNER default on `provider` (not an outer default on the whole
   * object) — a config omitting `serp` entirely stays byte-identical
   * (`SeoConfigSchema.parse({})` leaks only `blockThreshold`, schema.test.ts:978-985).
   */
  serp: z
    .object({
      provider: z.enum(["dataforseo", "damcrawler"]).default("dataforseo"),
    })
    .optional(),
  /**
   * In-house AI-visibility API-spine configuration (in-house-ai-visibility,
   * Sprint 3). OPTIONAL with NO outer default — a config that omits
   * `aiVisibility` entirely stays byte-identical (mirrors the `serp` idiom
   * above). Inner fields carry their own `.default(...)` and only
   * materialize when the object is present. `resolveAiVisibilityProvider`
   * (`../seo/ai-visibility-provider.js`) reads this to compose per-engine
   * arms; an engine with no matching API key is skipped (no-key-safe).
   */
  aiVisibility: z
    .object({
      /** Grounded-search samples per prompt per engine (N in the ADR-3 N-baked cost formula). Default 5. */
      samplesPerPrompt: z.number().int().positive().default(5),
      /**
       * Which engines to probe. `"perplexity"` is a valid value but has no
       * live provider mapper yet (Sprint 7 nonGoal) — configuring it yields
       * zero rows from that arm, not an error. Default `[]` (no engines
       * configured => `resolveAiVisibilityProvider` returns `undefined`).
       */
      engines: z
        .array(
          z.object({
            engine: z.enum(["anthropic", "openai", "perplexity"]),
            /** Fixed USD price per grounded-search call for this engine. Default 0. */
            perCallUsd: z.number().nonnegative().default(0),
          }),
        )
        .default([]),
      /**
       * Optional LLM-as-judge fuzzy-mention path (in-house-ai-visibility,
       * Sprint 8). OPTIONAL with NO outer default — mirrors `serp`/
       * `aiVisibility` above — a config that omits `judge` entirely stays
       * byte-identical (`SeoConfigSchema.parse({ aiVisibility: {} })` leaks
       * only `samplesPerPrompt`/`engines`, schema.test.ts:1089-1096). Only
       * the inner `enabled` flag carries a `.default(false)`. The judge is
       * OFF by default even when this object is present but `enabled` is
       * omitted.
       */
      judge: z
        .object({
          enabled: z.boolean().default(false),
          /** Optional model override for the judge call; falls back to the injected default when absent. */
          model: z.string().optional(),
        })
        .optional(),
      /**
       * Gated damcrawler UI-scrape arm configuration (in-house-ai-
       * visibility, Sprint 9/10). OPTIONAL with NO outer default — mirrors
       * `serp`/`judge` above — a config that omits `scrape` entirely stays
       * byte-identical (`SeoConfigSchema.parse({ aiVisibility: {} })` leaks
       * only `samplesPerPrompt`/`engines`). Only the inner fields carry
       * `.default(...)`. Gated separately by the `ai-visibility-scrape`
       * egress axis (`../seo/egress.js`) — this object being present does
       * NOT itself enable scraping. `authSession`/`proxy` are operator-
       * supplied (nonGoal: no auth harvesting, no proxy sourcing); the rate/
       * proxy-budget caps are consumed by a follow-up sprint's
       * `ScrapeThrottle` runner wiring (Sprint 9 built the throttle itself
       * in isolation; Sprint 10 composes the arm behind an injected dep).
       */
      scrape: z
        .object({
          /** Which scrape-arm engines to compose. This sprint composes ONLY "chatgpt-ui"; "perplexity-ui" is a valid config value with no live parser yet (Sprint 11 nonGoal). Default []. */
          engines: z.array(z.enum(["chatgpt-ui", "perplexity-ui"])).default([]),
          /** Operator-supplied auth session (storageState path / profile name / cookie blob) passed opaquely to damcrawler's scrape options. */
          authSession: z.string().optional(),
          /** Operator-supplied proxy passed opaquely to damcrawler's scrape options. */
          proxy: z.string().optional(),
          /** Fixed USD cost booked to the ScrapeThrottle proxy ledger per successful scrape. Default 0. */
          proxyUsdPerScrape: z.number().nonnegative().default(0),
          /** ScrapeThrottle rate-window cap: max acquire() grants per engine per window. Default 10. */
          maxPerWindow: z.number().int().positive().default(10),
          /** ScrapeThrottle rate-window length in milliseconds. Default 60000 (1 minute). */
          windowMs: z.number().int().positive().default(60_000),
          /** ScrapeThrottle cumulative proxy-USD cap per engine. Default 0 (no proxy spend permitted until explicitly raised). */
          maxProxyUsd: z.number().nonnegative().default(0),
        })
        .optional(),
    })
    .optional(),
});
export type SeoConfig = z.infer<typeof SeoConfigSchema>;

// ── PGE Section (prompt-graph engine, off the shipped execution path) ─

/**
 * Selective verification for the PGE sprint subgraph.
 *
 * Consumed only by `src/pge/nodes/verification.ts`, which nothing on a shipped execution
 * path reaches (`src/pge/zero-execution.test.ts`). Both fields are optional and the
 * defaults live in that module, so a config that omits this section — every config that
 * exists today, including the one `createDefaultConfig` emits — behaves exactly as before.
 */
export const PgeSelectiveVerificationSchema = z.object({
  /**
   * Paths whose change always earns the expensive suite. Patterns support `*` (within one
   * segment) and `**` (any remainder). Omitted means `["src/**"]`, i.e. every source
   * change runs the suite, which is what the imperative pipeline already does.
   */
  highRiskPaths: z.array(z.string().min(1)).optional(),
  /**
   * An intermediate quality score below this earns the expensive suite even for a diff
   * that touches no declared high-risk path. Omitted means 70.
   */
  qualityScoreThreshold: z.number().min(0).max(100).optional(),
});
export type PgeSelectiveVerification = z.infer<typeof PgeSelectiveVerificationSchema>;

export const PgeSectionSchema = z.object({
  selectiveVerification: PgeSelectiveVerificationSchema.optional(),
  /**
   * Wall-clock budget for one sandboxed command, in milliseconds. Omitted means the
   * sandbox's own default (120000, `src/pge/runtime/sandbox.ts:117`). A generated test that
   * does not terminate is killed at this bound rather than hanging the run.
   */
  sandboxTimeoutMs: z.number().int().positive().optional(),
});
export type PgeSection = z.infer<typeof PgeSectionSchema>;

// ── Full Config ─────────────────────────────────────────────────────

export const BoberConfigSchema = z.object({
  project: ProjectSectionSchema,
  planner: PlannerSectionSchema,
  curator: CuratorSectionSchema.optional(),
  generator: GeneratorSectionSchema,
  evaluator: EvaluatorSectionSchema,
  sprint: SprintSectionSchema,
  pipeline: PipelineSectionSchema,
  commands: CommandsSectionSchema,
  graph: GraphSectionSchema.optional(),
  codeReview: CodeReviewSectionSchema.optional(),
  documenter: DocumenterSectionSchema.optional(),
  // ── Sprint 16: observability MCP plugin slots ──
  observability: ObservabilitySectionSchema.optional(),
  // ── Sprint 23: incident postmortem automation ──
  incident: IncidentSectionSchema.optional(),
  // ── Sprint 28: opt-in local-only telemetry ──
  telemetry: TelemetrySectionSchema.optional(),
  // ── Architect lens panel (opt-in) ──
  architect: ArchitectSectionSchema.optional(),
  // ── Sprint 1: scale-safe history rotation ──
  history: HistorySectionSchema.optional(),
  // ── Sprint 1: bober chat session layer ──
  chat: ChatSectionSchema.optional(),
  // ── Phase 4: domain-agnostic team abstraction ──
  teams: z.record(z.string(), TeamConfigSchema).optional(),
  defaultTeam: z.string().optional(),
  // ── Phase 6: medical team egress config ──
  medical: MedicalSectionSchema.optional(),
  // ── Phase B: fleet blackboard (child-visible channel) ──
  fleet: FleetSectionSchema.optional(),
  // ── Sprint 4: on-device Obsidian MCP adapter ──
  vault: VaultSectionSchema.optional(),
  // ── Sprint 6: task-inbox Gmail egress axis ──
  taskInbox: TaskInboxSectionSchema.optional(),
  // ── Sprint 3: calendar planner cloud-calendar egress axis ──
  calendar: CalendarSectionSchema.optional(),
  // ── Sprint 3 (research-scheduler): online-research egress axis ──
  research: ResearchSectionSchema.optional(),
  // ── Sprint 10 (agent-loop-capability-port): opt-in MCP tool bridge axis ──
  tools: ToolsSectionSchema.optional(),
  // ── Sprint 12 (pge-graph-engineering): selective verification for the sprint subgraph ──
  pge: PgeSectionSchema.optional(),
  // ── Security audit gate (opt-in, default-off) ──
  security: SecuritySectionSchema.optional(),
  // ── Sprint 1 (ultimate-seo-suite): SEO capability, default-off egress axes ──
  seo: SeoConfigSchema.optional(),
  // ── Kimi Code delegation (opt-in, skill engine only) ──
  kimi: KimiSectionSchema.optional(),
});
export type BoberConfig = z.infer<typeof BoberConfigSchema>;

/**
 * Partial schema used for config files that rely on defaults.
 * Allows every field to be optional except `project` which is always required.
 */
export const PartialBoberConfigSchema = BoberConfigSchema.deepPartial().extend({
  project: z.object({
    name: z.string().min(1, "Project name is required").optional(),
    mode: ProjectModeSchema,
    preset: z.string().optional(),
    stack: StackSchema.optional(),
    description: z.string().optional(),
  }),
});
export type PartialBoberConfig = z.infer<typeof PartialBoberConfigSchema>;

// ── Factory ─────────────────────────────────────────────────────────

/**
 * Create a full default config for a given project mode and optional preset.
 * Callers can override any section by passing a partial config.
 */
export function createDefaultConfig(
  projectName: string,
  mode: ProjectMode,
  preset?: string,
  overrides: Partial<Omit<BoberConfig, "project">> = {},
): BoberConfig {
  const base: BoberConfig = {
    project: {
      name: projectName,
      mode,
      preset,
    },
    planner: {
      maxClarifications: 5,
      model: "opus",
    },
    curator: {
      model: "opus",
      maxTurns: 25,
      enabled: true,
    },
    generator: {
      model: "sonnet",
      maxTurnsPerSprint: 50,
      autoCommit: true,
      branchPattern: "bober/{feature-name}",
    },
    evaluator: {
      model: "sonnet",
      strategies: defaultStrategiesForMode(mode, preset),
      maxIterations: 3,
      panel: { enabled: false, lenses: [], maxConcurrent: 4 },
    },
    sprint: {
      maxSprints: 10,
      requireContracts: true,
      sprintSize: "medium",
    },
    pipeline: {
      maxIterations: 20,
      maxCheckpointIterations: 3,
      requireApproval: false,
      contextReset: "always",
      researchPhase: true,
      architectPhase: false,
      mode: "autopilot",
      checkpointOverrides: {},
      approvalTimeoutMs: 86_400_000,
      prPollMs: 30_000,
      allowAutopilotRiskyActions: false,
      eventQueueBound: 1000,
      worktreeRoot: ".bober/worktrees",
      cleanupWorktreeOnSuccess: true,
      engine: "ts",
    },
    commands: {},
  };

  return {
    ...base,
    ...overrides,
    project: base.project,
  };
}

function defaultStrategiesForMode(mode: ProjectMode, _preset?: string): EvalStrategy[] {
  if (mode === "brownfield") {
    return [
      { type: "typecheck", required: true },
      { type: "lint", required: true },
      { type: "unit-test", required: true },
    ];
  }
  // greenfield
  return [
    { type: "build", required: true },
    { type: "lint", required: false },
  ];
}
