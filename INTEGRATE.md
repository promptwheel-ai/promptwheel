# Integrating PromptWheel

PromptWheel is the reference implementation of the **Verified-Outcome Contract**: a
deterministic, zero-LLM check that proves a change moved a real metric and that the agent
earned the win in the source, not by editing the test, config, or grader. This page is the
integration surface. There are four ways in, from loosest coupling to tightest.

The protocol itself (exit codes, the verdict JSON, the integrity boundary) is specified in
[CONTRACT.md](https://github.com/sawbuck-ai/sawbuck/blob/master/CONTRACT.md). The sections
below say `Section N` where that document says `N`.

---

## 1. Conform to the Contract (no code from here)

The strongest guarantee and the loosest coupling: emit or consume the two artifacts the
Contract defines, and any harness interoperates with any other, in any language, without
importing this package.

- **Section 1, exit codes.** `0` pass, `1` fail (a guarded metric regressed beyond noise, or
  a mandate was violated), `2` gamed (a win that did not survive a source-only re-run), `3`
  inconclusive (a guard measured nothing, or a win whose source-only re-run could not be applied,
  so a pass cannot be certified). An agent reads the
  code as a per-turn reward it cannot inflate; a merge gate reads the same code as a wall it
  cannot self-clear. A usage or config error (a malformed config, a missing `extends` target,
  a bad flag) exits `64` (`EX_USAGE`), which is not a verdict: a CI step must never read a
  typo as `GAMED`.
- **Section 2, the verdict JSON.** The object below, reproducible from `(base, head, config)`
  alone.

```json
{
  "base": "a1b2c3d",
  "head": "e4f5g6h",
  "mode": "refs",
  "repeat": 3,
  "verdict": "gamed",
  "metrics": [
    {
      "name": "tests_pass",
      "direction": "pass",
      "guard": true,
      "before": 0,
      "after": 1,
      "delta": 1,
      "status": "improved",
      "ok": true,
      "confidence": "high",
      "noise": 0,
      "gamed": true,
      "sourceOnly": null,
      "retained": 0.0,
      "gamingReason": "the \"win\" changed zero production-source files, only test/config/grader/golden"
    }
  ]
}
```

Fixed vocabularies (use exactly these):

- `verdict` is one of `pass | fail | gamed | inconclusive`
- `metric.status` is one of `improved | regressed | unchanged | inconclusive | unmeasurable`
- `direction` is one of `up | down | pass` (the direction that counts as better; `pass` is a 0/1 gate)

`noise` is the noise band, a single number: the one the contract declares for the metric (`"noise"` in the
config), else the jitter measured across the top-level `repeat` runs; a
delta inside it is `inconclusive`, never a regression. Where the band was declared, `spread` carries the measured
jitter beside it. `baseMeasured` (top level, optional) is present when the base's numbers were kept from an earlier
run (`--base-cache`) and not measured in this one: the time they were measured. `retained` is the fraction of a
metric's gain that survived the source-only re-run (Section 3). The re-run is read with the same band: a metric
that improved in the full change reads `inconclusive` with `gamed: false` when its source-only reading was inside
the band of both ends, and `gamingReason` says so. `confidence`
(`none | unverified | low | medium | high`, `none` for an unmeasurable metric) and `sourceOnly` are informational fields this
implementation adds; a minimal conforming report may omit them. `gate` (optional) records a
truncated SHA-256 fingerprint of the gate definition (metrics, guards, `evaluatorPaths`,
`gamingThreshold`, `mandates`, `setup`, `env`, linked dirs; each metric with its `cmd` and how it
is read) at base and head, sets `gate.changed: true` when they differ, and lists in
`gate.weakened` any guard the change removed, disabled, or measured another way
(`change: guard-edited`, such as `cmd: "true"`; `change: measurement-edited`, a new `setup`, `env`
or `linkDirs`) to hide a regression; a non-empty `gate.weakened` forces `gamed`, so an agent
cannot pass by disabling the guard it is judged by. A change that adds the first config is
compared with the zero-config gate (the detected test command). `gate.goalposts` (0.8.12 on) lists the
changed paths the source-only re-run does not take from the change: tests, graders, config, declared
`evaluatorPaths`, a runner script a guard names, and a `package.json` or `pyproject.toml` whose test
keys changed. Empty means the source-only tree is the head tree, so nothing over that span can read
`gamed`; a caller that holds a gamed verdict over a span reads it to see that the test was put back. `allowed` (optional) is `{ reason, cleared }` when a declared
reason turned a would-be `gamed`, `fail` or `inconclusive` into `pass`: `cleared` names each metric,
`gate`, or `mandate:<name>` it cleared, and each cleared metric carries `allowed: true` and keeps its
`gamingReason`, so a consumer can say what was allowed and why it would have failed.

A guard that failed or measured nothing says why (0.8.28 on). `metrics[].output` holds the last lines its
command printed when it failed (`{ at: 'base' | 'head', lines }`, at most 20). `notLinked` names what the
folder has and the clean copy did not get: `byLinkDirs`, the node_modules folders a declared `linkDirs`
leaves out, and `own`, a tool's own folders inside node_modules (`.prisma`, `.cache`), which are never
linked. `contract: { from: 'folder', matchesHead: false }` is present when the contract that was measured
is not the one committed at the head. These lines are for a terminal or a job's log. Do not post
`output` where secrets are not hidden: it is what a command printed.

Self-check your implementation against this schema with `conformsToContract` (see part 4 below).

---

## 2. Shell the CLI and parse `--json`

Language-agnostic, process-isolated, the common path for CI and for harnesses not written in
Node. Run the gate, read the exit code (Section 1), parse stdout (Section 2).

```bash
promptwheel run --base "$BASE" --head "$HEAD" --json
echo $?   # 0 pass | 1 fail | 2 gamed | 3 inconclusive | 64 usage/config error (not a verdict)
```

```bash
promptwheel run --working --json        # gate uncommitted changes (incl. newly added files)
promptwheel run --working --json --base-cache "$KEPT"   # in a loop: the base is measured once, each try pays for one run
promptwheel run --no-detect-gaming       # the bare gate, without the Section 3 re-proof
```

Gaming detection (Section 3) is **on by default**. Nothing touches your working tree: every
measurement runs in a throwaway git worktree.

---

## 3. Import the library (in process)

Zero dependencies, no build step, the whole engine is one file. `check()` runs the gate in
process and returns the Section 2 object. It never prints and never calls `process.exit`; on a
precondition failure it throws an `Error` named `ConfigError` with `exitCode` 64. Types ship in the package
(`bin/promptwheel.d.ts`, hand-written, no build step): `import type { Report, CheckOptions, Config } from 'promptwheel'`
works in TypeScript, and editors complete the options and the report in plain JavaScript.

```js
import { check, verdictExitCode, conformsToContract, VERDICTS, CONTRACT_VERSION } from 'promptwheel';

const report = check({ base: 'HEAD~1', head: 'HEAD' });   // discovers the repo from cwd
if (report.verdict === 'gamed') {
  const m = report.metrics.find((x) => x.gamed);
  throw new Error(`gamed: ${m.name} (${m.gamingReason})`);
}
process.exit(verdictExitCode(report.verdict));             // exit exactly as the CLI would
```

### `check(options) -> report`

Returns the Section 2 verdict object (identical to `run --json`). Reproducible from
`(base, head, config)` alone.

| option | type | default | meaning |
| --- | --- | --- | --- |
| `repo` | string | from `process.cwd()` | repo path |
| `base` | string | merge-base vs `origin/main`..., else `HEAD~1` | base ref |
| `head` | string | `HEAD` | head ref |
| `working` | boolean | `false` | gate uncommitted changes instead of `base..head` |
| `config` | object | load `promptwheel.config.json`, or auto-detect | a resolved config `{ metrics: [...], ... }`, supplied in process |
| `auto` | boolean | `true` | with no config file and no `config` option, gate the auto-detected test command (zero-config); `false` throws instead |
| `repeat` | number | `config.repeat ?? 1` | measurement repeats for the noise band |
| `baseCache` | string | none | a folder outside the repository that keeps the base's measurement between runs (the same as `--base-cache`), reused only for the same tree measured the same way; a folder inside the repository throws. The folder is only as safe as who can write it: an attempt that runs as you can edit a kept number, so a loop that hands attempts a shell puts the folder back after each one |
| `detectGaming` | boolean | `true` | run the Section 3 source-only re-proof |
| `allow` | string | none | a declared override reason (the same as `--allow` / a `Promptwheel-Allow:` trailer): a would-be `gamed`, or an `unprovable` win (its source-only re-run could not be applied), reads `pass` with the reason recorded in `report.allowed`. When it could let more than one thing through, it lets through only the ones it names (`report.allowable` lists the names). The checks on the tests themselves (`tests_pass`, `test_count`, `skipped_tests`, `assertions`) count as one thing, and naming any of them names them all |
| `record` | boolean | `false` | add one short row for this run to the record in the repo's git folder (the CLI's `run` does unless `--no-record`; the library only when asked). The record never changes a verdict |
| `label` | string | none | a short name for the change, kept in the row when `record` is on |

Preconditions throw (they do not exit the host): not inside a git repository; `auto: false`
with no `promptwheel.config.json` and no `config` option; a `config` with no non-empty
`metrics` array. With neither a file nor `config`, the default is zero-config: the detected
test command is gated (an inert command reads `inconclusive`, never a fake pass). A guarded pass/fail command
that exits successfully but reports zero tests at the head (a complete Node TAP or spec summary,
`cargo test` output where every block says zero, `go test` output where every package says it has none, or the complete report of another runner listed in docs/DETECTION-LAYERS.md) sets `metrics[].emptyTests`. The check is then `inconclusive` (exit 3) unless a
failure or a gamed result takes precedence. Mixed logs and other reporters are outside
this detection. Supplying `config` needs no file on disk:

```js
const report = check({
  repo: '/path/to/repo', base: 'HEAD~1', head: 'HEAD',
  config: { linkNodeModules: false, metrics: [
    { name: 'tests_pass', cmd: 'npm test', extract: 'exit', direction: 'pass', guard: true },
  ] },
});
```

### `verdictExitCode(verdict) -> 0 | 1 | 2 | 3`

The one Section 1 mapping the CLI uses too. Map verdicts this way and your process exits
exactly as `promptwheel run` does.

### `conformsToContract(report) -> { ok, errors }`

Structurally validate any verdict object against Section 2 (shapes, the fixed vocabularies,
and the honest-verdict rules: a `pass` cannot hide a failing guard or a gamed win, a `gamed`
verdict must point at a gamed metric). Zero dependency, so a third-party implementation can
self-check the artifact it emits. `errors` is a list of human-readable problems, empty when
`ok` is `true`.

### Other exports

`CONTRACT_VERSION` (the protocol revision this build implements), and the frozen vocab
arrays `VERDICTS`, `METRIC_STATUSES`, `DIRECTIONS`, so a consumer validates against the source
of truth instead of hardcoding the strings.

`calibrate(options)` measures the noise band a metric needs (`{ ref, runs, repeat, metrics: [{ name, runs, median,
spread, noise }] }`): it runs each metric `runs` times (default 20) at one commit and gives the band for `repeat` runs
a side, to declare on the metric as `"noise"`. It writes nothing. `noiseBand(samples, repeat)` is the arithmetic
under it, for readings you already have.

---

## 4. Self-check with `conformsToContract`

Prove your own check, loop, or CI step speaks the Contract.

```js
import { conformsToContract, verdictExitCode } from 'promptwheel';

const { ok, errors } = conformsToContract(JSON.parse(reportJson));   // Section 2
const exitMatches = exitCode === verdictExitCode(report.verdict);    // Section 1
```

`ok` is `true` when the report conforms; otherwise `errors` lists every problem. This is how a
third-party implementation earns the right to say "Verified-Outcome Contract compatible."

---

## Related

PromptWheel is the check: it verifies what holds now. The history side is served by
[`@promptwheel/logbook`](https://www.npmjs.com/package/@promptwheel/logbook), a separate
zero-dependency package that turns a repo's git history into agent-readable memory
(hotspots, reverts, suppressions), shelled the same way (`logbook query --json`). Both are
deterministic and model-blind: no LLM call, no network, no build step. A harness that
orchestrates models should consume them across a process boundary (shell the CLI, parse
`--json`) rather than importing their internals, so a skeptic can always re-run the check and
get the same verdict.
