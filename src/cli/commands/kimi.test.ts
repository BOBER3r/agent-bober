import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Command } from "commander";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readKimiRouting, registerKimiCommand } from "./kimi.js";
import type * as Kap from "../../kimi/kap.js";

const createSession = vi.hoisted(() => vi.fn());
vi.mock("../../kimi/kap.js", async (importOriginal) => ({
  ...(await importOriginal<typeof Kap>()),
  createSession,
}));

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "kimi-routing-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("readKimiRouting", () => {
  it("returns undefined when there is no config file", async () => {
    expect(await readKimiRouting(root)).toBeUndefined();
  });

  it("reports delegation off when the config has no kimi section", async () => {
    await writeFile(join(root, "bober.config.json"), JSON.stringify({ project: { mode: "greenfield" } }));
    expect(await readKimiRouting(root)).toMatchObject({ enabled: false, delegate: [], secondOpinion: [] });
  });

  it("reads the routing from .bober/config.json too", async () => {
    await mkdir(join(root, ".bober"));
    await writeFile(
      join(root, ".bober", "config.json"),
      JSON.stringify({ kimi: { enabled: true, delegate: ["generator"], secondOpinion: ["planner"] } }),
    );
    expect(await readKimiRouting(root)).toMatchObject({
      enabled: true,
      delegate: ["generator"],
      secondOpinion: ["planner"],
    });
  });

  it("names the problem when the kimi section is invalid", async () => {
    await writeFile(join(root, "bober.config.json"), JSON.stringify({ kimi: { delegate: ["evaluator"] } }));
    const r = (await readKimiRouting(root)) as { error?: string };
    expect(r.error).toMatch(/^bober\.config\.json kimi section:/);
  });
});

describe("kimi new — commander wiring", () => {
  it("passes --kimi-model to the session even though the root program owns --model", async () => {
    createSession.mockResolvedValue({ id: "s1", resume_in_terminal: "kimi -S s1" });
    const write = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const program = new Command().option("-m, --model <model>", "root model override");
    registerKimiCommand(program);
    await program.parseAsync(
      ["kimi", "new", "--dir", ".", "--title", "t", "--worktree", "bober/x", "--kimi-model", "k3.1-pro", "--plan"],
      { from: "user" },
    );
    write.mockRestore();
    expect(createSession).toHaveBeenCalledTimes(1);
    expect(createSession.mock.calls[0][1]).toEqual({
      dir: ".",
      title: "t",
      worktree: "bober/x",
      plan: true,
      model: "k3.1-pro",
    });
  });
});
