import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  KapClient,
  KapError,
  buildAnswerBody,
  loopbackHost,
  readInstances,
  redact,
  sessionPath,
  sortInstances,
  summarizeSession,
  waitForSession,
  formatTurns,
  createSession,
  resolveModel,
} from "./kap.js";

const TOKEN = "tok-secret-123";

let home: string;

async function writeInstance(name: string, inst: Record<string, unknown>) {
  await writeFile(join(home, "server", "instances", `${name}.json`), JSON.stringify(inst));
}

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "kimi-home-"));
  await mkdir(join(home, "server", "instances"), { recursive: true });
  await writeFile(join(home, "server.token"), `${TOKEN}\n`);
});

afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

type Init = Parameters<typeof fetch>[1];

interface Call {
  url: string;
  init?: Init;
}

function fakeFetch(handler: (url: string, init?: Init) => Response) {
  const calls: Call[] = [];
  const impl = (async (input: Parameters<typeof fetch>[0], init?: Init) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, init);
  }) as typeof fetch;
  return { impl, calls };
}

const ok = (data: unknown) => new Response(JSON.stringify({ code: 0, msg: "ok", data }), { status: 200 });
const healthy = () => ok({ ok: true });

function client(fetchImpl: typeof fetch) {
  return new KapClient({
    env: { KIMI_CODE_HOME: home, KIMI_KAP_NO_LAUNCH: "1" },
    fetchImpl,
    isAlive: () => true,
  });
}

describe("loopbackHost", () => {
  it("maps loopback and wildcard binds to a loopback URL host", () => {
    expect(loopbackHost(undefined)).toBe("127.0.0.1");
    expect(loopbackHost("0.0.0.0")).toBe("127.0.0.1");
    expect(loopbackHost("localhost")).toBe("127.0.0.1");
    expect(loopbackHost("::1")).toBe("[::1]");
  });

  it("refuses any other host", () => {
    expect(loopbackHost("192.168.1.5")).toBeNull();
    expect(loopbackHost("evil.example.com")).toBeNull();
  });
});

describe("instances", () => {
  it("puts the desktop first, then the newest", () => {
    const sorted = sortInstances([
      { port: 1, pid: 1, product: "kimi-cli", started_at: 30 },
      { port: 2, pid: 2, product: "kimi-code-desktop", started_at: 10 },
      { port: 3, pid: 3, product: "kimi-code-desktop", started_at: 20 },
    ]);
    expect(sorted.map((i) => i.port)).toEqual([3, 2, 1]);
  });

  it("skips dead processes, zero ports and broken files", async () => {
    await writeInstance("a", { port: 100, pid: 1 });
    await writeInstance("b", { port: 0, pid: 2 });
    await writeInstance("c", { port: 300, pid: 3 });
    await writeFile(join(home, "server", "instances", "d.json"), "{not json");
    const found = await readInstances(home, (pid) => pid !== 3);
    expect(found.map((i) => i.port)).toEqual([100]);
  });
});

describe("KapClient", () => {
  it("never sends the token to a non-loopback instance", async () => {
    await writeInstance("remote", { host: "10.0.0.7", port: 4000, pid: 1, product: "kimi-code-desktop", started_at: 9 });
    await writeInstance("local", { host: "127.0.0.1", port: 5000, pid: 2, product: "kimi-code-desktop", started_at: 1 });
    const { impl, calls } = fakeFetch((url) => (url.endsWith("/healthz") ? healthy() : ok({})));
    await client(impl).origin();
    expect(calls.map((c) => c.url)).toEqual([
      "http://127.0.0.1:5000/api/v1/healthz",
      "http://127.0.0.1:5000/api/v1/kap.md",
    ]);
  });

  it("sends the token only to a server that answers the unauthenticated health check like KAP", async () => {
    await writeInstance("stale", { port: 4000, pid: 1, started_at: 9 });
    await writeInstance("desktop", { port: 5000, pid: 2, product: "kimi-code-desktop", started_at: 1 });
    const { impl, calls } = fakeFetch((url) => {
      if (url === "http://127.0.0.1:4000/api/v1/healthz") return new Response("hello", { status: 200 });
      return url.endsWith("/healthz") ? healthy() : ok({});
    });
    expect(await client(impl).origin()).toBe("http://127.0.0.1:5000");
    const withToken = calls.filter((c) => (c.init?.headers as Record<string, string> | undefined)?.Authorization);
    expect(withToken.map((c) => c.url)).toEqual(["http://127.0.0.1:5000/api/v1/kap.md"]);
    expect(calls.filter((c) => c.url.endsWith("/healthz")).every((c) => !c.init?.headers)).toBe(true);
  });

  it("fails clearly when no server answers", async () => {
    const { impl } = fakeFetch(() => ok({}));
    await expect(client(impl).origin()).rejects.toThrow(/no Kimi KAP server answered/);
  });

  it("keeps the token out of error messages", async () => {
    await writeInstance("local", { port: 5000, pid: 2 });
    const { impl } = fakeFetch((url) => {
      if (url.endsWith("/healthz")) return healthy();
      if (url.endsWith("/kap.md")) return ok({});
      return new Response(JSON.stringify({ code: 401, msg: `bad Bearer ${TOKEN}; token=${TOKEN}` }), { status: 401 });
    });
    const err = await client(impl).api("GET", "/api/v1/meta").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(KapError);
    expect(String((err as Error).message)).not.toContain(TOKEN);
    expect(String((err as Error).message)).toContain("Bearer ***");
    expect(String((err as Error).message)).toContain("token=***");
  });

  it("sends the token only in the Authorization header", async () => {
    await writeInstance("local", { port: 5000, pid: 2 });
    const { impl, calls } = fakeFetch((url) => (url.endsWith("/healthz") ? healthy() : ok({ product: "kimi-code-desktop" })));
    await client(impl).api("POST", "/api/v1/sessions", { title: "t" });
    for (const c of calls.filter((x) => !x.url.endsWith("/healthz"))) {
      expect(c.url).not.toContain(TOKEN);
      expect(String(c.init?.body ?? "")).not.toContain(TOKEN);
      expect((c.init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
    }
  });
});

describe("helpers", () => {
  it("redacts bearer tokens", () => {
    expect(redact("Authorization: Bearer abc.def")).toBe("Authorization: Bearer ***");
  });

  it("accepts only safe ids in URL paths", () => {
    expect(sessionPath("session_ab-12:x.y")).toBe("session_ab-12%3Ax.y");
    expect(() => sessionPath("../etc")).toThrow(KapError);
    expect(() => sessionPath(undefined)).toThrow(KapError);
  });

  it("reports where Kimi actually runs", () => {
    const s = summarizeSession({
      id: "s1",
      workspace_root: "/repo",
      environment_cwd: "/home/.kimi-code/worktrees/w/1",
      worktree: { path: "/home/.kimi-code/worktrees/w/1", branch: "kimi/1", base: { ref: "main" }, setup: { status: "ready" } },
    });
    expect(s.cwd).toBe("/home/.kimi-code/worktrees/w/1");
    expect(s.worktree).toMatchObject({ status: "ready", branch: "kimi/1", base: "main" });
    expect(s.resume_in_terminal).toBe("kimi -S s1");
  });

  it("formats replies and, on request, tool calls", () => {
    const turns = [
      { ordinal: 1, status: "completed", outcome: "success", items: [
        { type: "tool_call", name: "Bash", input: { command: "npm test" } },
        { type: "assistant_message", text: "done" },
      ] },
    ];
    expect(formatTurns(turns, false)).toBe("--- turn 1 completed success\ndone");
    expect(formatTurns(turns, true)).toContain('[tool] Bash {"command":"npm test"}');
  });
});

describe("buildAnswerBody", () => {
  it("builds approvals", () => {
    expect(buildAnswerBody("approve")).toEqual({ kind: "approval", decision: "approved" });
    expect(buildAnswerBody("reject", undefined, { feedback: "stay in the worktree" })).toEqual({
      kind: "approval",
      decision: "rejected",
      feedback: "stay in the worktree",
    });
    expect(buildAnswerBody("approve", undefined, { sessionScope: true })).toMatchObject({ scope: "session" });
  });

  it("builds question answers and dismissals", () => {
    expect(buildAnswerBody("pick", "q_0=opt_0_1,q_1=opt_1_0+opt_1_2")).toEqual({
      kind: "question",
      answers: {
        q_0: { kind: "single", option_id: "opt_0_1" },
        q_1: { kind: "multi", option_ids: ["opt_1_0", "opt_1_2"] },
      },
    });
    expect(buildAnswerBody("dismiss")).toEqual({ kind: "question", dismissed: true });
  });

  it("rejects unknown verdicts and malformed picks", () => {
    expect(() => buildAnswerBody("yes")).toThrow(KapError);
    expect(() => buildAnswerBody("pick")).toThrow(KapError);
    expect(() => buildAnswerBody("pick", "q_0")).toThrow(KapError);
  });
});

describe("waitForSession", () => {
  async function run(sessions: Array<Record<string, unknown>>) {
    await writeInstance("local", { port: 5000, pid: 2 });
    let n = 0;
    const { impl } = fakeFetch((url) => {
      if (url.endsWith("/healthz")) return healthy();
      if (url.endsWith("/kap.md")) return ok({});
      return ok(sessions[Math.min(n++, sessions.length - 1)]);
    });
    return waitForSession(client(impl), "s1", 1, () => {}, 0);
  }

  it("stops on a pending approval and shows it", async () => {
    const r = await run([
      { session: { id: "s1", activity: "turn" }, pending_interactions: [
        { interaction_id: "i1", kind: "approval", request: { tool_name: "Bash", action: "run", tool_input_display: "git push" } },
      ] },
    ]);
    expect(r.state).toBe("needs_decision");
    if (r.state === "needs_decision") {
      expect(r.pending[0]).toMatchObject({ interaction_id: "i1", tool_name: "Bash", display: "git push" });
    }
  });

  it("keeps waiting while the worktree is being set up", async () => {
    const r = await run([
      { session: { id: "s1", activity: "idle", worktree: { setup: { status: "running" } } } },
      { session: { id: "s1", activity: "idle", worktree: { setup: { status: "ready" }, held_prompt: {} } } },
      { session: { id: "s1", activity: "idle", worktree: { setup: { status: "ready" }, held_prompt: null } } },
    ]);
    expect(r.state).toBe("idle");
  });

  it("returns idle when the turn is over", async () => {
    const r = await run([
      { session: { id: "s1", activity: "turn" } },
      { session: { id: "s1", activity: "idle", last_turn_outcome: "success" } },
    ]);
    expect(r).toMatchObject({ state: "idle", last_turn_outcome: "success" });
  });
});

describe("createSession with a worktree", () => {
  async function start(states: Array<Record<string, unknown>>) {
    await writeInstance("local", { port: 5000, pid: 2 });
    const posted: unknown[] = [];
    let n = 0;
    const { impl } = fakeFetch((url, init) => {
      if (url.endsWith("/healthz")) return healthy();
      if (url.endsWith("/kap.md")) return ok({});
      if (url.endsWith("/api/v1/workspaces")) return ok({ items: [] });
      if (url.endsWith("/api/v1/sessions") && init?.method === "POST") {
        posted.push(JSON.parse(String(init.body)));
        return ok(states[n++]);
      }
      return ok(states[Math.min(n++, states.length - 1)]);
    });
    const res = createSession(client(impl), { dir: home, title: "t", worktree: "bober/x", pollDelayMs: 0 });
    return { res, posted };
  }

  const wt = (status: string, cwd: string) => ({
    id: "s1",
    environment_cwd: cwd,
    worktree: { path: "/wt/1", branch: "kimi/1", setup: { status } },
  });

  it("waits for setup and returns once Kimi runs inside its worktree, in manual mode", async () => {
    const { res, posted } = await start([wt("running", "/repo"), wt("running", "/repo"), wt("ready", "/wt/1")]);
    expect(await res).toMatchObject({ cwd: "/wt/1", worktree: { status: "ready", branch: "kimi/1" } });
    expect(posted[0]).toMatchObject({
      agent_config: { permission_mode: "manual" },
      worktree: { source_branch: "bober/x", include_local_changes: false },
    });
  });

  it("refuses a worktree that failed or fell back to the main checkout", async () => {
    await expect((await start([wt("running", "/repo"), wt("local", "/repo")])).res).rejects.toThrow(/not ready/);
    await expect((await start([wt("ready", "/repo")])).res).rejects.toThrow(/not ready/);
  });
});

describe("resolveModel", () => {
  it("returns the model alias Kimi Code accepts, from a short name or a full id", async () => {
    await writeInstance("local", { port: 5000, pid: 2 });
    const items = [
      { provider: "managed:kimi-code", model: "kimi-code/k3.1-pro" },
      { provider: "managed:kimi-code", model: "kimi-code/k3" },
    ];
    const { impl } = fakeFetch((url) => (url.endsWith("/healthz") ? healthy() : ok({ items })));
    const c = client(impl);
    expect(await resolveModel(c, "k3.1-pro")).toBe("kimi-code/k3.1-pro");
    expect(await resolveModel(c, "managed:kimi-code/kimi-code/k3")).toBe("kimi-code/k3");
    await expect(resolveModel(c, "gpt-9")).rejects.toThrow(/unknown model/);
  });
});
