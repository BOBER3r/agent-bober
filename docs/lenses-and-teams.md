# Lens panels and teams

## Lens Panels (multi-perspective evaluation & architecture)

Both the **evaluator** and the **architect** can run as a *lens panel* -- fanning a single decision out across several independent perspectives, then reconciling them into one verdict. Panels are **opt-in and off by default**; when disabled, behavior is byte-identical to the single-pass path.

- **Evaluator panel** (`evaluator.panel`): runs each sprint evaluation through the built-in lenses **correctness**, **security**, **regression**, **quality**, and **simplicity**, with bounded fan-out and a reconcile step, recording per-lens verdicts as telemetry.
- **Architect panel** (`architect.panel`): gates the architecture approach-selection and review checkpoints through the built-in lenses **scalability**, **security**, **cost**, **operability**, **maintainability**, **reversibility**, and **simplicity**, with a fail-closed reconcile.

The **simplicity** lens is a complexity-only perspective (YAGNI): it hunts code that reinvents the standard library, dependencies doing what a native platform feature already does, single-implementation abstractions, dead flexibility, and logic that could be materially shorter — while being explicitly forbidden from ever recommending the removal of a test, a validation at a trust boundary, error handling, security, or accessibility. It pairs with a generator convention: deliberate simplifications with a known ceiling are marked with a `bober:` comment naming the ceiling **and** the upgrade path (e.g. `// bober: global lock, per-account locks if throughput matters`), so a shortcut reads as an auditable choice rather than an oversight — and the code-reviewer treats a marked shortcut as intent, an unmarked one with an obvious ceiling as a finding.

Enable a panel and (optionally) restrict or override the lenses:

```jsonc
{
  "evaluator": {
    "panel": { "enabled": true, "lenses": ["correctness", "security"], "maxConcurrent": 4 }
  },
  "architect": {
    "panel": { "enabled": true }   // empty "lenses" => all built-ins
  }
}
```

Leave `lenses` empty to use the full built-in set; `maxConcurrent` bounds how many lenses run in parallel (default 4). The same panels are available on the Claude Code plugin surface via the lens-aware evaluator/architect agents.

## Teams

agent-bober supports domain-agnostic **teams** — named configurations that route each run or chat session to a distinct set of providers, a separate memory namespace, and a chosen pipeline shape. **Adding a team is data, not code**: declare it in `bober.config.json`, no source changes required.

```jsonc
{
  "defaultTeam": "programming",   // Active team when --team / chat <team> is omitted
  "teams": {
    "example": {
      "displayName": "Example research team",
      "memoryNamespace": "example",   // Lessons land in .bober/memory/example/
      "pipelineShape": "ts",
      "providers": { "chat": "openai" }
    }
  }
}
```

```bash
npx agent-bober run "summarise research" --team example
npx agent-bober chat example
```

The built-in **programming** team is always available (no config entry needed) and uses
the default `.bober/memory/` path and the project's configured providers.

For full documentation on the three differentiation axes (provider routing / memory
namespace / pipeline shape), the built-in programming team, and the deferred
`.bober/teams/*.json` file registry, see [docs/teams.md](teams.md).
