# Graph Integration (tokensave or code-review-graph)

> **Optional.** The graph is an opt-in enhancement — agent-bober's core pipeline (Researcher → Planner → Curator → Generator → Evaluator) works fully without it. Enable it only if you want semantic code search, impact analysis, and auto-generated onboarding docs.

agent-bober builds a structural code graph that powers semantic search, impact analysis, and automated onboarding documentation. The graph backend is **pluggable** — it works with either [tokensave](https://github.com/aovestdipaperino/tokensave) (a native Rust binary) or [code-review-graph](https://pypi.org/project/code-review-graph/) (a Python package), both accessed through the same `GraphBackend` seam so every graph-consuming surface (`onboard`, `impact`, `graph init/sync/status`, the MCP server) works identically regardless of which backend is installed. This section is the short version; see [docs/graph-backends.md](graph-backends.md) for the complete parity table, install/verification recipes, and residual follow-ups.

**Two ways to drive it.** Everything below is available both as terminal CLI verbs (`agent-bober graph|onboard|impact`) and as Claude Code slash commands (`/bober-graph`, `/bober-onboard`, `/bober-impact`) backed by the `bober.graph`, `bober.onboard` and `bober.impact` skills — same capabilities, no terminal required. The skills shell out to the `agent-bober` CLI, so the global install is what unlocks their full behavior.

## Choosing a graph backend

By default agent-bober **auto-detects** which backend to use: it probes `tokensave --version` first, then `code-review-graph --version`, and uses whichever is installed (**tokensave is preferred** when both are present). If neither is installed, resolution fails with a single hint naming both install paths.

You can pin the backend explicitly with `graph.backend`, and point at a custom binary path per backend with `graph.tokensavePath` / `graph.codeReviewGraphPath`:

```json
{
  "graph": {
    "enabled": true,
    "backend": "tokensave",
    "tokensavePath": "/custom/path/to/tokensave",
    "codeReviewGraphPath": "/custom/path/to/code-review-graph"
  }
}
```

`backend` is optional (omit it for auto-detect); the two `*Path` overrides are also optional and apply only to their own backend. An explicit `backend` value short-circuits detection (the other backend is never probed). Selection is config-only — there is no per-command `--backend` flag.

**Prerequisite — install a backend.** Neither backend ships with `npm install -g agent-bober` — install at least one separately:

```bash
# tokensave (native Rust binary)
# macOS (Homebrew)
brew install aovestdipaperino/tap/tokensave
# Windows (Scoop)
scoop bucket add tokensave https://github.com/aovestdipaperino/scoop-bucket && scoop install tokensave
# Any platform (Cargo / Rust)
cargo install tokensave
```

```bash
# code-review-graph (Python package, requires Python 3.10+)
pip install code-review-graph
```

Required tokensave version range: **`>=6.0.0-beta.1 <7.0.0`**. agent-bober verifies this on `agent-bober graph init` and prints the correct install hint if the resolved backend's binary is missing or out of range. If no backend is installed, graph features degrade gracefully and the rest of the pipeline is unaffected.

## Operation parity — same `GraphClient` API, different tool underneath

`code-review-graph` has **full read/write parity** with tokensave — every `GraphClient` operation is implemented for both backends (search, impact, review-context, overview, changes, and all four `query` sub-patterns: callers/callees/imports/tests):

| `GraphClient` operation | tokensave tool | code-review-graph tool |
|---|---|---|
| `search` | `tokensave_search` | `semantic_search_nodes_tool` |
| `reviewContext` | `tokensave_context` | `get_review_context_tool` |
| `overview` | `tokensave_module_api` | `get_architecture_overview_tool` |
| `impact` | `tokensave_impact` | `get_impact_radius_tool` |
| `changes` | `tokensave_changelog` | `detect_changes_tool` |
| `query(callers_of)` | `tokensave_callers` | `query_graph_tool` (`pattern: "callers_of"`) |
| `query(callees_of)` | `tokensave_callees` | `query_graph_tool` (`pattern: "callees_of"`) |
| `query(imports_of)` | `tokensave_file_dependents` | `query_graph_tool` (`pattern: "importers_of"`) |
| `query(tests_for)` | `tokensave_test_map` | `query_graph_tool` (`pattern: "tests_for"`) |

CLI verbs map onto each backend's own commands:

| bober CLI | tokensave | code-review-graph |
|---|---|---|
| `agent-bober graph init` | `tokensave init` | `code-review-graph build` |
| `agent-bober graph sync` | `tokensave sync <paths>` | `code-review-graph update <paths>` |
| `agent-bober graph status --json` | `tokensave status --json` | `code-review-graph status --json` |

See [docs/graph-backends.md](graph-backends.md) for the full derivation (source files + line references) and known ceilings (e.g. `code-review-graph update` is git-diff-base driven, not a positional-path receiver).

Once a backend is installed, enable the graph by adding a `graph` section to `bober.config.json`:

```json
{
  "graph": {
    "enabled": true,
    "languageTier": "core"
  }
}
```

Once enabled, these new CLI commands become available (three of them — `graph`, `onboard`, `impact` — also ship as Claude Code slash commands):

```bash
agent-bober graph init         # Initialise the graph index
agent-bober graph sync         # Re-index changed files (--force for full re-index)
agent-bober graph status       # Check graph status (--json for machine-readable)
agent-bober onboard            # Generate .bober/onboarding/ documentation
agent-bober impact <symbol>    # Analyse impact radius and test coverage
```

`agent-bober graph status --json` also reports which backend is active:

```json
{
  "ready": true,
  "indexedFileCount": 128,
  "stale": false,
  "backend": "tokensave",
  "backendVersion": "6.1.1",
  "selectedBy": "auto-detect"
}
```

`backend` is the resolved backend id (`tokensave` | `code-review-graph`), `backendVersion` is that backend's detected version, and `selectedBy` is `"config"` when `graph.backend` was set explicitly or `"auto-detect"` otherwise.

As noted above, the same three workflows run as `/bober-graph`, `/bober-onboard` and `/bober-impact` inside Claude Code — the CLI verbs and the slash commands are the same capability behind two front doors.

> **Pluggable backend (internal).** The graph layer talks to its backend through a `GraphBackend`
> seam (`src/graph/backends/`): `GraphClient` owns the cross-cutting sandbox/staleness/health/fallback
> logic and delegates the per-backend tool catalog and response adapters to an injected backend. A
> backend also describes *how to run* its backend — a `ProcessSpec` (binary + serve args) the MCP
> transport spawns from, a `PrereqSpec` (version command, compatibility predicate, and the install
> hints shown above), and a `CliMap` (init/sync/status args + output parsers). `resolveGraphBackend()`
> (`src/graph/backends/registry.ts`) selects the backend — the `graph.backend` override wins, else it
> auto-detects (tokensave preferred) — and every graph construction site (`onboard`, `impact`, the
> `graph` CLI, and the external MCP server) resolves through it. `code-review-graph` has all six
> response `*Plan` adapters (search/impact/review-context/overview/changes/query) implemented and
> validated against real captured MCP fixtures, plus a real `CliMap`. Adding a new backend needs no
> changes to `GraphClient`, the transport, the prereq check, or the CLI wrapper. The tokensave path is
> byte-identical when `graph.backend` is unset.

Full reference (selection algorithm, both install paths, the complete parity table, deferred live-smoke recipe, and residual follow-ups): [docs/graph-backends.md](graph-backends.md).
