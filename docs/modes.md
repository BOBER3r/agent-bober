# Operating Modes

agent-bober operates in four modes — pick the one that matches your situation. See
[VISION.md](../VISION.md) for full documentation, worked examples, and configuration details.

| Mode | When to Use | Entry Point |
|------|-------------|-------------|
| **Autopilot** | Feature spikes, greenfield work, no production risk | `agent-bober run` |
| **Careful-Flow** | Production behavior changes, want checkpoint approval | `agent-bober run --mode careful` |
| **Diagnose** | Production system is broken right now | `agent-bober incident start` |
| **Postmortem** | After resolving an incident, generate a retrospective | `bober postmortem generate` |
