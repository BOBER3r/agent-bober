/**
 * `agent-bober kimi <subcommand>` — drive Kimi Code through the local KAP server of Kimi Code
 * Desktop, for the `bober-kimi` skill. `status`, `list`, `new`, `show`, `send` and `wait` print
 * JSON on stdout; `read` prints Kimi's text; `steer`, `answer`, `cancel` and `archive` print one
 * status line. Progress and errors go to stderr.
 *
 * The model option is `--kimi-model`, not `--model`: the root program owns `-m, --model`.
 *
 * Every session is created in `manual` permission mode: commands that change something and every
 * question wait for `kimi answer`. `wait` never answers on its own.
 *
 * Error handling: CLI handlers MUST NOT throw. They set process.exitCode=1 and return (Pattern C).
 */

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { URLSearchParams } from "node:url";
import type { Command } from "commander";

import { findProjectRoot } from "../../utils/fs.js";
import { KimiSectionSchema } from "../../config/schema.js";
import {
  KapClient,
  buildAnswerBody,
  createSession,
  formatTurns,
  interactionView,
  newPromptBody,
  redact,
  sessionPath,
  summarizeSession,
  waitForSession,
} from "../../kimi/kap.js";
import type { KapInteraction, KapSession, ModelItem, TurnItem } from "../../kimi/kap.js";

function print(value: unknown): void {
  process.stdout.write(`${typeof value === "string" ? value : JSON.stringify(value, null, 2)}\n`);
}

function stderr(line: string): void {
  process.stderr.write(`kimi: ${line}\n`);
}

function makeClient(): KapClient {
  return new KapClient({ log: stderr });
}

/** Run a handler; on any error print a redacted message and set exit code 1. */
function guarded<A extends unknown[]>(fn: (...args: A) => Promise<void>): (...args: A) => Promise<void> {
  return async (...args: A) => {
    try {
      await fn(...args);
    } catch (err) {
      stderr(redact(err instanceof Error ? err.message : String(err)));
      process.exitCode = 1;
    }
  };
}

/**
 * The project's `kimi` section, or undefined when there is no bober project here. Parsed on its
 * own (not through loadConfig, which logs role routing to stdout) so the output stays JSON.
 */
async function routing(): Promise<unknown> {
  const root = await findProjectRoot();
  return root ? readKimiRouting(root) : undefined;
}

export async function readKimiRouting(root: string): Promise<unknown> {
  for (const name of ["bober.config.json", join(".bober", "config.json")]) {
    let text: string;
    try {
      text = await readFile(join(root, name), "utf-8");
    } catch {
      continue;
    }
    try {
      const raw = JSON.parse(text) as { kimi?: unknown };
      return KimiSectionSchema.parse(raw.kimi ?? {});
    } catch (err) {
      return { error: `${name} kimi section: ${err instanceof Error ? err.message : String(err)}` };
    }
  }
  return undefined;
}

export function registerKimiCommand(program: Command): void {
  const kimi = program
    .command("kimi")
    .description("Drive Kimi Code (Kimi Code Desktop's local KAP server) for the bober-kimi skill");

  kimi
    .command("status")
    .description("Server, product, models, and this project's kimi routing")
    .action(
      guarded(async () => {
        const client = makeClient();
        const meta = await client.api<{ product?: string; version?: string }>("GET", "/api/v1/meta");
        const models = await client.api<{ items: ModelItem[] }>("GET", "/api/v1/models");
        print({
          origin: await client.origin(),
          product: meta.product,
          version: meta.version,
          models: models.items.map((m) => m.model),
          routing: await routing(),
        });
      }),
    );

  kimi
    .command("list")
    .description("Recent Kimi sessions")
    .option("--query <text>", "filter by text")
    .option("--all", "include archived sessions")
    .action(
      guarded(async (opts: { query?: string; all?: boolean }) => {
        const q = new URLSearchParams({
          page_size: "20",
          archived: opts.all ? "all" : "false",
          sort: "updated_at_desc",
        });
        if (opts.query) q.set("query", opts.query);
        const data = await makeClient().api<{ items: (KapSession & { updated_at?: string })[] }>(
          "GET",
          `/api/v1/sessions?${q}`,
        );
        print(
          data.items.map((s) => ({
            id: s.id,
            title: s.title,
            activity: s.activity,
            outcome: s.last_turn_outcome,
            root: s.workspace_root,
            updated_at: s.updated_at,
          })),
        );
      }),
    );

  kimi
    .command("new")
    .description("Start a Kimi session (manual approvals), optionally in its own git worktree")
    .requiredOption("--dir <path>", "repository or scratch folder")
    .requiredOption("--title <title>", "session title shown in Kimi Code Desktop")
    .option("--worktree <branch>", "source branch: Kimi works in its own worktree on a kimi/<id> branch")
    .option("--kimi-model <alias>", "Kimi model, e.g. k3.1-pro")
    .option("--plan", "read-only planning session: Kimi plans and does not edit")
    .option("--thinking <level>", "thinking level, e.g. high")
    .action(
      guarded(
        async (opts: { dir: string; title: string; worktree?: string; kimiModel?: string; plan?: boolean; thinking?: string }) => {
          const { kimiModel, ...rest } = opts;
          print(await createSession(makeClient(), { ...rest, model: kimiModel }));
        },
      ),
    );

  kimi
    .command("show <sessionId>")
    .description("Session state, where Kimi runs, worktree, pending approvals or questions")
    .action(
      guarded(async (id: string) => {
        const client = makeClient();
        const s = await client.api<KapSession>("GET", `/api/v1/sessions/${sessionPath(id)}`);
        const pending =
          s.pending_interaction && s.pending_interaction !== "none"
            ? (
                await client.api<{ items: KapInteraction[] }>(
                  "GET",
                  `/api/v1/sessions/${sessionPath(id)}/interactions`,
                )
              ).items.map(interactionView)
            : [];
        print({ ...summarizeSession(s), pending });
      }),
    );

  kimi
    .command("send <sessionId>")
    .description("Send a prompt (a brief) to a session")
    .option("--text <text>", "prompt text")
    .option("--file <path>", "read the prompt from a file")
    .option("--id <promptId>", "prompt id (idempotent resend)")
    .action(
      guarded(async (id: string, opts: { text?: string; file?: string; id?: string }) => {
        const text = opts.file ? await readFile(opts.file, "utf-8") : opts.text;
        if (!text) throw new Error("send needs --text or --file");
        const body = newPromptBody(text, opts.id);
        const d = await makeClient().api<{ status?: string; prompt_id?: string }>(
          "POST",
          `/api/v1/sessions/${sessionPath(id)}/prompts`,
          body,
        );
        print({ status: d.status, prompt_id: d.prompt_id ?? body.prompt_id });
      }),
    );

  kimi
    .command("steer <sessionId>")
    .description("Correct a running turn")
    .requiredOption("--text <text>", "correction")
    .action(
      guarded(async (id: string, opts: { text: string }) => {
        await makeClient().api("POST", `/api/v1/sessions/${sessionPath(id)}/steer`, newPromptBody(opts.text));
        print("steer queued; run wait");
      }),
    );

  kimi
    .command("wait <sessionId>")
    .description("Block until idle or an approval/question is pending (never answers by itself)")
    .option("--minutes <n>", "time limit", "20")
    .action(
      guarded(async (id: string, opts: { minutes: string }) => {
        const minutes = Number(opts.minutes);
        if (!Number.isFinite(minutes) || minutes <= 0) throw new Error("--minutes must be a positive number");
        print(await waitForSession(makeClient(), id, minutes, stderr));
      }),
    );

  kimi
    .command("read <sessionId>")
    .description("Kimi's last replies (claims, not evidence)")
    .option("--turns <n>", "how many turns", "1")
    .option("--tools", "include tool calls")
    .action(
      guarded(async (id: string, opts: { turns: string; tools?: boolean }) => {
        const n = Math.max(1, Math.min(Number(opts.turns) || 1, 50));
        const d = await makeClient().api<{
          turns: { ordinal: number; status: string; outcome?: string; items: TurnItem[] }[];
        }>("GET", `/api/v1/sessions/${sessionPath(id)}/agents/main/turns?page_size=${n}`);
        print(formatTurns(d.turns.slice(-n), !!opts.tools));
      }),
    );

  kimi
    .command("answer <sessionId> <interactionId> <verdict> [picks]")
    .description(
      "approve | reject | cancel an approval; pick q_0=opt_0_1[,q_1=opt_1_0] or dismiss a question",
    )
    .option("--feedback <text>", "reason, shown to Kimi")
    .option("--session-scope", "approve this tool for the rest of the session (read-only tools and edits only)")
    .action(
      guarded(
        async (
          id: string,
          interactionId: string,
          verdict: string,
          picks: string | undefined,
          opts: { feedback?: string; sessionScope?: boolean },
        ) => {
          const body = buildAnswerBody(verdict, picks, opts);
          await makeClient().api(
            "POST",
            `/api/v1/sessions/${sessionPath(id)}/interactions/${sessionPath(interactionId)}`,
            body,
          );
          print(`${verdict}: sent; run wait`);
        },
      ),
    );

  kimi
    .command("cancel <sessionId>")
    .description("Stop the running turn")
    .action(
      guarded(async (id: string) => {
        await makeClient().api("POST", `/api/v1/sessions/${sessionPath(id)}:cancel`, { include_background: true });
        print("cancelled");
      }),
    );

  kimi
    .command("archive <sessionId>")
    .description("Archive a finished session")
    .action(
      guarded(async (id: string) => {
        await makeClient().api("POST", `/api/v1/sessions/${sessionPath(id)}:archive`, {});
        print("archived");
      }),
    );
}
