/**
 * Client for the Kimi Agent Protocol (KAP) server that Kimi Code Desktop runs on loopback.
 *
 * Used by `agent-bober kimi …` so the `bober.kimi` skill can hand work to Kimi Code and
 * supervise it. Invariants:
 * - The bearer token is read from `$KIMI_CODE_HOME/server.token` and sent only in the
 *   Authorization header, only to a loopback address. It is never printed, logged, put on a
 *   command line or included in an error message.
 * - Approvals and questions from Kimi are never answered here on their own: `waitForSession`
 *   stops and reports them; the caller decides through `buildAnswerBody`.
 *
 * KAP reference: GET /api/v1/kap.md on the running server.
 */

import { readFile, readdir, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";

export class KapError extends Error {}

export interface KapInstance {
  host?: string;
  port: number;
  pid: number;
  product?: string;
  started_at?: number;
}

export interface KapEnv {
  KIMI_CODE_HOME?: string;
  KIMI_KAP_NO_LAUNCH?: string;
}

export type FetchLike = typeof fetch;

export function kimiHome(env: KapEnv = process.env): string {
  return env.KIMI_CODE_HOME || join(homedir(), ".kimi-code");
}

/** Loopback only: returns the URL host for a loopback bind address, or null for anything else. */
export function loopbackHost(host: string | undefined): string | null {
  if (!host || host === "0.0.0.0" || host === "127.0.0.1" || host === "localhost") return "127.0.0.1";
  if (host === "::" || host === "::1") return "[::1]";
  return null;
}

/** Desktop instances first, then the most recently started. */
export function sortInstances(list: KapInstance[]): KapInstance[] {
  const rank = (i: KapInstance) => (i.product === "kimi-code-desktop" ? 0 : 1);
  return [...list].sort((a, b) => rank(a) - rank(b) || (b.started_at ?? 0) - (a.started_at ?? 0));
}

/**
 * A process we may signal: it exists and belongs to this user. EPERM (another user's process,
 * e.g. a reused pid of a stale instance file) counts as dead.
 */
function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function readInstances(
  home: string,
  isAlive: (pid: number) => boolean = processAlive,
): Promise<KapInstance[]> {
  const dir = join(home, "server", "instances");
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const found: KapInstance[] = [];
  for (const name of names.filter((n) => n.endsWith(".json"))) {
    try {
      const inst = JSON.parse(await readFile(join(dir, name), "utf-8")) as KapInstance;
      if (inst.port > 0 && isAlive(inst.pid)) found.push(inst);
    } catch {
      // unreadable instance file: skip it
    }
  }
  return sortInstances(found);
}

export function redact(text: string): string {
  return text.replace(/Bearer\s+\S+/g, "Bearer ***");
}

export interface KapClientOptions {
  env?: KapEnv;
  fetchImpl?: FetchLike;
  isAlive?: (pid: number) => boolean;
  /** Called with progress lines (stderr in the CLI). */
  log?: (line: string) => void;
}

interface Envelope<T> {
  code: number;
  msg?: string;
  details?: unknown;
  data: T;
}

export class KapClient {
  private readonly home: string;
  private readonly env: KapEnv;
  private readonly fetchImpl: FetchLike;
  private readonly isAlive: (pid: number) => boolean;
  private readonly log: (line: string) => void;
  private originCache: string | undefined;
  private token: string | undefined;

  constructor(opts: KapClientOptions = {}) {
    this.env = opts.env ?? process.env;
    this.home = kimiHome(this.env);
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.isAlive = opts.isAlive ?? processAlive;
    this.log = opts.log ?? (() => {});
  }

  private async authHeader(): Promise<Record<string, string>> {
    if (!this.token) {
      try {
        this.token = (await readFile(join(this.home, "server.token"), "utf-8")).trim();
      } catch {
        throw new KapError(
          `no ${join(this.home, "server.token")}: start Kimi Code Desktop once and sign in`,
        );
      }
    }
    return { Authorization: `Bearer ${this.token}` };
  }

  /** Redact the bearer form and the literal token value. */
  private scrub(text: string): string {
    const out = redact(text);
    return this.token ? out.split(this.token).join("***") : out;
  }

  /** Unauthenticated health check: only a server that answers like KAP gets the token. */
  private async looksLikeKap(candidate: string): Promise<boolean> {
    try {
      const res = await this.fetchImpl(`${candidate}/api/v1/healthz`, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) return false;
      const body = (await res.json()) as { code?: number; data?: { ok?: boolean } };
      return body.code === 0 && body.data?.ok === true;
    } catch {
      return false;
    }
  }

  async origin(): Promise<string> {
    if (this.originCache) return this.originCache;
    for (let attempt = 0; attempt < 2; attempt++) {
      for (const inst of await readInstances(this.home, this.isAlive)) {
        const host = loopbackHost(inst.host);
        if (!host) continue;
        const candidate = `http://${host}:${inst.port}`;
        if (!(await this.looksLikeKap(candidate))) continue;
        try {
          const res = await this.fetchImpl(`${candidate}/api/v1/kap.md`, {
            headers: await this.authHeader(),
            signal: AbortSignal.timeout(3000),
          });
          if (res.ok) {
            this.originCache = candidate;
            return candidate;
          }
        } catch (err) {
          if (err instanceof KapError) throw err;
          // not answering: try the next instance
        }
      }
      if (attempt === 0 && process.platform === "darwin" && !this.env.KIMI_KAP_NO_LAUNCH) {
        this.log("no live Kimi server; opening Kimi Code Desktop in the background...");
        const opened = await new Promise<boolean>((resolve) =>
          execFile("open", ["-g", "-a", "Kimi Code"], (err) => resolve(!err)),
        );
        if (!opened) break;
        for (let s = 0; s < 30 && (await readInstances(this.home, this.isAlive)).length === 0; s++) {
          await sleep(1000);
        }
        await sleep(2000);
      }
    }
    throw new KapError(
      "no Kimi KAP server answered. Open Kimi Code Desktop (>= 1.4) and sign in, then retry.",
    );
  }

  async api<T>(method: string, path: string, body?: unknown, timeoutMs = 30000): Promise<T> {
    const origin = await this.origin();
    const res = await this.fetchImpl(origin + path, {
      method,
      headers: {
        ...(await this.authHeader()),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let env: Envelope<T> | undefined;
    try {
      env = JSON.parse(text) as Envelope<T>;
    } catch {
      env = undefined;
    }
    if (!res.ok || !env || env.code !== 0) {
      const detail = env
        ? `${env.code} ${env.msg ?? ""} ${env.details ? JSON.stringify(env.details) : ""}`
        : text.slice(0, 300);
      throw new KapError(this.scrub(`${method} ${path} -> HTTP ${res.status}: ${detail}`.trim()));
    }
    return env.data;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Session and interaction ids go into URL paths: allow only a safe character set. */
export function sessionPath(id: string | undefined): string {
  if (!id || !/^[\w.:-]+$/.test(id)) throw new KapError("missing or bad session/interaction id");
  return encodeURIComponent(id);
}

// ── Views ──────────────────────────────────────────────────────────────────

export interface KapSession {
  id: string;
  title?: string;
  activity?: string;
  last_turn_outcome?: string;
  pending_interaction?: string;
  workspace_root?: string;
  environment_cwd?: string;
  worktree?: {
    path?: string;
    branch?: string;
    base?: { ref?: string };
    setup?: { status?: string; failure?: unknown };
    held_prompt?: { failure?: unknown } | null;
  } | null;
}

export interface SessionSummary {
  id: string;
  title?: string;
  activity?: string;
  last_turn_outcome?: string;
  pending_interaction?: string;
  workspace_root?: string;
  /** Where Kimi actually runs (KAP guide, section 2). */
  cwd?: string;
  worktree?: {
    status?: string;
    path?: string;
    branch?: string;
    base?: string;
    failure?: unknown;
  };
  resume_in_terminal: string;
}

export function summarizeSession(s: KapSession): SessionSummary {
  return {
    id: s.id,
    title: s.title,
    activity: s.activity,
    last_turn_outcome: s.last_turn_outcome,
    pending_interaction: s.pending_interaction,
    workspace_root: s.workspace_root,
    cwd: s.environment_cwd || s.workspace_root,
    worktree: s.worktree
      ? {
          status: s.worktree.setup?.status,
          path: s.worktree.path,
          branch: s.worktree.branch,
          base: s.worktree.base?.ref,
          failure: s.worktree.setup?.failure,
        }
      : undefined,
    resume_in_terminal: `kimi -S ${s.id}`,
  };
}

export interface KapInteraction {
  interaction_id?: string;
  id?: string;
  kind?: string;
  tool_name?: string;
  action?: string;
  tool_input_display?: unknown;
  request?: {
    tool_name?: string;
    action?: string;
    tool_input_display?: unknown;
    questions?: unknown;
  };
}

export function interactionView(i: KapInteraction) {
  return {
    interaction_id: i.interaction_id ?? i.id,
    kind: i.kind,
    tool_name: i.request?.tool_name ?? i.tool_name,
    action: i.request?.action ?? i.action,
    display: i.request?.tool_input_display ?? i.tool_input_display,
    questions: i.request?.questions,
  };
}

// ── Answers ────────────────────────────────────────────────────────────────

export interface AnswerOptions {
  feedback?: string;
  sessionScope?: boolean;
}

/**
 * Body for POST /sessions/{id}/interactions/{iid}.
 * verdict: approve | reject | cancel (approvals), pick (questions, with picks
 * "q_0=opt_0_1,q_1=opt_1_0", several options for one question joined by "+"), dismiss.
 */
export function buildAnswerBody(
  verdict: string,
  picks?: string,
  opts: AnswerOptions = {},
): Record<string, unknown> {
  if (verdict === "dismiss") return { kind: "question", dismissed: true };
  if (verdict === "pick") {
    if (!picks) throw new KapError("pick needs answers like q_0=opt_0_0[,q_1=opt_1_2]");
    const answers: Record<string, unknown> = {};
    for (const pair of picks.split(",")) {
      const [q, v] = pair.split("=");
      if (!q || !v) throw new KapError(`bad pick "${pair}"`);
      const ids = v.split("+");
      answers[q] = ids.length > 1 ? { kind: "multi", option_ids: ids } : { kind: "single", option_id: ids[0] };
    }
    return { kind: "question", answers };
  }
  const decision = ({ approve: "approved", reject: "rejected", cancel: "cancelled" } as const)[
    verdict as "approve" | "reject" | "cancel"
  ];
  if (!decision) throw new KapError("verdict is approve, reject, cancel, pick or dismiss");
  return {
    kind: "approval",
    decision,
    ...(opts.sessionScope ? { scope: "session" } : {}),
    ...(opts.feedback ? { feedback: opts.feedback } : {}),
  };
}

// ── Operations ─────────────────────────────────────────────────────────────

export interface ModelItem {
  provider: string;
  model: string;
}

/**
 * Map a model name to the id `agent_config.model` takes. kap.md says `${provider}/${model}`, but
 * Kimi Code Desktop 1.7.0 rejects that for its managed models ("not configured in config.toml")
 * and accepts the `model` field itself (e.g. "kimi-code/k3.1-pro"), the key of `[models."…"]`.
 */
export async function resolveModel(client: KapClient, alias: string): Promise<string> {
  const { items } = await client.api<{ items: ModelItem[] }>("GET", "/api/v1/models");
  const hit = items.find(
    (m) => `${m.provider}/${m.model}` === alias || m.model === alias || m.model.endsWith(`/${alias}`),
  );
  if (!hit) throw new KapError(`unknown model "${alias}"; known: ${items.map((m) => m.model).join(", ")}`);
  return hit.model;
}

export interface NewSessionOptions {
  dir: string;
  title: string;
  /** Source branch: Kimi creates its own git worktree from it on a kimi/<id> branch. */
  worktree?: string;
  model?: string;
  /** Read-only planning session: Kimi plans and does not edit. */
  plan?: boolean;
  thinking?: string;
  /** How long to wait for Kimi's worktree setup (default 3 min). */
  worktreeTimeoutMs?: number;
  pollDelayMs?: number;
}

/**
 * Always `manual`: commands that change something and every question wait for an answer (file
 * reads, edits inside the workspace and read-only commands run unasked). `yolo` is not offered here — in
 * Kimi Code it approves everything except a short list of dangerous commands.
 */
export async function createSession(client: KapClient, o: NewSessionOptions): Promise<SessionSummary> {
  let dir = o.dir;
  try {
    dir = await realpath(o.dir);
  } catch {
    // keep as given; the server reports a bad root
  }
  const { items } = await client.api<{ items: { id: string; kind?: string; root: string }[] }>(
    "GET",
    "/api/v1/workspaces",
  );
  const roots = await Promise.all(items.map((w) => realpath(w.root).catch(() => w.root)));
  const ws = items
    .filter((_, idx) => roots[idx] === dir)
    .sort((a, b) => (a.kind === "managed" ? 0 : 1) - (b.kind === "managed" ? 0 : 1))[0];
  const body: Record<string, unknown> = {
    title: o.title,
    ...(ws ? { workspace_id: ws.id } : { workspace_root: dir }),
    agent_config: {
      permission_mode: "manual",
      plan_mode: !!o.plan,
      ...(o.model ? { model: await resolveModel(client, o.model) } : {}),
      ...(o.thinking ? { thinking: o.thinking } : {}),
    },
  };
  if (o.worktree) {
    body.worktree = { source_branch: o.worktree, include_local_changes: false, use_remote: false };
  }
  const created = await client.api<KapSession>("POST", "/api/v1/sessions", body);
  if (!o.worktree) return summarizeSession(created);
  return summarizeSession(await awaitWorktree(client, created, o.worktreeTimeoutMs ?? 180000, o.pollDelayMs ?? 2000));
}

/**
 * Before anything is sent: wait until Kimi's worktree is set up, and refuse unless Kimi will run
 * inside it. A worktree that fails or falls back to the main checkout must never get a prompt.
 */
async function awaitWorktree(
  client: KapClient,
  session: KapSession,
  timeoutMs: number,
  pollDelayMs: number,
): Promise<KapSession> {
  const until = Date.now() + timeoutMs;
  let s = session;
  while (s.worktree?.setup?.status === "running" && Date.now() < until) {
    await sleep(pollDelayMs);
    s = await client.api<KapSession>("GET", `/api/v1/sessions/${sessionPath(session.id)}`);
  }
  const wt = s.worktree;
  const status = wt?.setup?.status;
  if (status !== "ready" || !wt?.path || s.environment_cwd !== wt.path) {
    throw new KapError(
      `session ${s.id}: Kimi's worktree is not ready (status ${status ?? "none"}, cwd ${s.environment_cwd ?? "?"}); ` +
        `send nothing to it, run \`kimi archive ${s.id}\` and report`,
    );
  }
  return s;
}

export function newPromptBody(text: string, id?: string) {
  return { prompt_id: id ?? `p-${randomUUID().slice(0, 8)}`, content: [{ type: "text", text }] };
}

export type WaitResult =
  | ({ state: "needs_decision"; pending: ReturnType<typeof interactionView>[] } & SessionSummary)
  | ({ state: "idle" } & SessionSummary)
  | { state: "still_running"; note: string };

interface WaitResponse {
  session: KapSession;
  pending_interactions?: KapInteraction[];
}

/** Block until the session is idle or an approval/question is pending, or the time runs out. */
export async function waitForSession(
  client: KapClient,
  id: string,
  minutes: number,
  log: (line: string) => void = () => {},
  pollDelayMs = 3000,
): Promise<WaitResult> {
  const until = Date.now() + minutes * 60000;
  let last = "";
  while (Date.now() < until) {
    const started = Date.now();
    const w = await client.api<WaitResponse>(
      "POST",
      `/api/v1/sessions/${sessionPath(id)}:wait`,
      { timeout_ms: 30000 },
      45000,
    );
    const s = w.session;
    if (w.pending_interactions?.length) {
      return { state: "needs_decision", ...summarizeSession(s), pending: w.pending_interactions.map(interactionView) };
    }
    if (s.activity !== "turn") {
      // Worktree setup holds the prompt while activity is idle: keep waiting until setup ends.
      const setup = s.worktree?.setup?.status;
      const held = !!s.worktree?.held_prompt && !s.worktree.held_prompt.failure;
      if (setup === "running" || held) {
        await sleep(pollDelayMs);
        continue;
      }
      return { state: "idle", ...summarizeSession(s) };
    }
    const line = `${new Date().toISOString().slice(11, 19)} still working (${s.title ?? id})`;
    if (line !== last) {
      log(line);
      last = line;
    }
    // If the server answered at once instead of long-polling, do not spin.
    if (Date.now() - started < 1000) await sleep(pollDelayMs);
  }
  return {
    state: "still_running",
    note: "time limit reached; call wait again, read --tools to inspect, or steer/cancel",
  };
}

export interface TurnItem {
  type: string;
  text?: string;
  name?: string;
  error?: unknown;
  input?: unknown;
  display?: unknown;
}

export function formatTurns(
  turns: { ordinal: number; status: string; outcome?: string; items: TurnItem[] }[],
  withTools: boolean,
): string {
  const lines: string[] = [];
  for (const t of turns) {
    lines.push(`--- turn ${t.ordinal} ${t.status}${t.outcome ? ` ${t.outcome}` : ""}`);
    for (const it of t.items) {
      if (it.type === "assistant_message" && it.text) lines.push(it.text);
      else if (withTools && it.type === "tool_call") {
        const input = JSON.stringify(it.input ?? it.display ?? "").slice(0, 300);
        lines.push(`[tool] ${it.name ?? "?"}${it.error ? " ERROR" : ""} ${input}`);
      }
    }
  }
  return lines.join("\n");
}
