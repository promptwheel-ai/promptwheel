# PromptWheel - working notes for agents

**What this is now:** the engine behind Sawbuck and the **outcome gate for AI code** in CI - a tiny CLI that proves a change *moved a measurable metric without regressing another*. It is the signal a loop *consumes*, not the loop driver. It is NOT (anymore) an agent orchestrator. That product was retired in June 2026 because base tools (Claude Code Workflows/subagents/hooks/Routines, Cursor) commoditized orchestration. See `docs/history/VISION.md` for the full why.

> The "wheel" = the **improvement flywheel**: every turn only counts if it provably improved something. The outcome gate is the hub.

## The constitution (never violate one; if a task seems to need it, stop and tell me)

1. **Radically thin. Zero runtime deps. No build step.** The entire tool is `bin/promptwheel.mjs` (Node ESM). Never add a runtime dependency. If one seems needed, stop and tell me. Thinness is the strategy, not an accident - the research said this niche is only viable if we ride the platform instead of rebuilding it.
2. **Ride the platform; never reimplement it.** Use Claude Code Agent SDK / `/loop`, Beads (`bd`) for issue graphs, git for everything. We do NOT rebuild orchestration, scheduling, worktrees-as-a-service, or memory frameworks.
3. **Never trust noise.** A delta inside the measured jitter band is `inconclusive`, not a regression. Guards must never fail on noise. This is the credibility feature - protect it.
4. **Never touch the user's working tree.** All measurement happens in throwaway git worktrees.
5. **Outcome over orchestration.** Every feature must serve the question "did a real metric move, provably?" If it doesn't, it belongs in a different tool.
6. **Open-core.** The CLI + GitHub Action are OSS (Apache-2.0). The paid surface is *later*: hosted cross-repo intelligence + dashboards. Don't build billing/cloud into the core.
7. **The wheel turns.** (Decided 2026-11-21.) Keep-if-improved (`improve`), the record of every checked run, and the views over it are core, not extras. They were cut in November 2026 with no measurement behind the cut, and put back. This is still not a loop driver (rule 2 stands): `improve` is a door onto the one keeper, `examples/improve-loop/improve.mjs` (one keeper, owner's decision of 2026-11-21: never put a second keeper inside the engine), which wraps one attempt of any agent, or with `--turns` JUDGES a run of several (it holds the tree between turns, checks the whole change against the start, and keeps the best turn). It plans nothing, schedules nothing and runs nothing side by side. The record is one append-only file with views worked out on each read. A test (`the wheel is here on purpose`) fails and says so if the loop or its tests go missing: that is there to make a removal loud, not to forbid one. The claim that the loop gets better with use stays closed until `bench/compounding-ab.mjs` opens it.

## Layout

- `bin/promptwheel.mjs` - the whole engine (config load → worktree measure ×N → median + noise band → evaluate → verdict + the source-only re-run, evaluatorPaths auto-fail and gate integrity; commands run/init/lock/pr-allow/pr-comment, and the wheel: improve, insights, playbook, suggest, backfill). `bin/promptwheel.d.ts` is its hand-written type declaration (no build step; a test keeps it in step with the export list).
- `promptwheel.config.json` - example metrics config.
- `examples/improve-loop/` - the loop's one keeper (`improve.mjs`), a keep-or-put-back step built on the check, with its tests in `test/improve-loop.test.mjs`. **Kept on purpose (owner's decisions, 2026-11-21: the loop back, and one keeper; 2026-11-22: its home is this package and its path stays, because tools built on it run it from beside the engine).** The engine had it as `improve --attempt`, 0.8.0 removed it as unused, and the owner asked for it back. It is not the retired orchestrator: it only consumes the gate. It stays out of the engine (a separate program the engine's `improve` runs) and ships in the npm package for that reason.
- `docs/ARCHITECTURE.md` - how the engine works, schemas, the trust model.
- `docs/LEARNING.md` - the record, `improve` and the views over the record; what may be said about them and the test that would open the claim (`bench/compounding-ab.mjs`).
- `docs/history/` - the original pivot rationale (`VISION.md`) and the phased plan (`ROADMAP.md`); historical, not maintained.

## Run / verify

```bash
node bin/promptwheel.mjs run --base <ref> --head <ref> [--repeat N] [--json]
npm test          # dep-free node:test tests (unit + integration)
node bench/flaky-bench.mjs   # labeled flaky-fixture benchmark (6 classes)
```

Tests live in `test/promptwheel*.test.mjs` (the engine, in seven files that `node --test` runs side by side, with their shared helpers in `test/promptwheel-helpers.mjs`; a new test goes in the file of its area, and a file that grows slow gets split again) and `test/improve-loop.test.mjs` (the loop's one keeper) - keep them **dep-free** (`node:test`): import the pure helpers for unit tests, shell out to the CLI for integration. `bin/promptwheel.mjs` is the single source of behavior; **add/adjust a test with every behavior change**. The engine is importable (pure helpers exported; the CLI runs only when invoked directly) - don't break that, the tests rely on it.

## Don'ts

- Don't remove `examples/improve-loop` or thin its tests in a cleanup. It was removed once (0.8.0) and brought back (2026-11-21). Ask the owner first.
- Don't re-add orchestration, "spin", trajectories, or formulas - that lineage was retired in June 2026 and is not in this repo (it survives only in git history before the pivot).
- Never add a runtime dependency. If one seems needed, stop and tell me. Don't add a framework or a build pipeline.
- Don't let a guard fail on a within-noise delta.
- Don't bake cloud/billing into the OSS core.
