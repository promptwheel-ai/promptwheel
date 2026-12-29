---
description: Check the current uncommitted changes with PromptWheel - prove they moved a metric without regressing another (the per-turn reward for an AI coding loop). Use after making a change that should improve a measurable outcome.
arguments: "[optional flags, e.g. --repeat 5]"
---

Run PromptWheel's check on the current uncommitted changes.

1. Run via Bash: `promptwheel run --working $ARGUMENTS`
2. If the command is not found, stop and tell me; I will set it up myself (`npm i -g promptwheel`). Do not set it up for me.
3. If there is no `promptwheel.config.json` in the repo, run `promptwheel init` first (it detects the stack and writes a starter config), then run the check again.
4. Read the verdict (the exit code is the contract) and report concisely:
   - **PASS (exit 0)** - which metrics improved (plus any informational / within-noise ones).
   - **FAIL (exit 1)** - which *guarded* metric regressed beyond the noise band, and by how much; or which mandate (protected path) was touched. Revert the regression, or leave the protected path alone.
   - **GAMED (exit 2)** - the metric only "improved" because a test, config, grader or golden file was edited, not the source (the win does not survive a source-only re-run). Restore the test / config / grader to what it was and fix the SOURCE so the win is earned; never weaken, skip or delete a test to go green. If the test change really was intended (a wrong assertion, an obsolete test), say so and use `--allow "<reason>"` or a `Promptwheel-Allow: <reason>` commit trailer so the override is recorded.
   - **INCONCLUSIVE (exit 3)** - nothing was verified. If it says the test command reported zero tests, the command ran and found none: point it at the tests, or add the first one. Otherwise a guarded metric is inert: its command never ran, or ran and failed at both refs. The lines under its warning are the last the command printed, and a note names the folders the clean copy did not get: read both first. Fix the metric command, or add `setup` / `linkDirs` in `promptwheel.config.json` so the command can run in a throwaway worktree, then run the check again.
   - **exit 64** - a usage or config error, not a verdict: read the message and fix `promptwheel.config.json` or the flags.
   - Flag any `inconclusive` metrics (delta inside the measurement noise - not trusted; suggest `--repeat N` to earn confidence), and any "gate definition changed" line (the engine still prints it in those words) (the config itself changed in this diff; review it with the code).

PromptWheel is the signal, not the driver - this tells you whether the change earned its keep; it never touches the working tree.
