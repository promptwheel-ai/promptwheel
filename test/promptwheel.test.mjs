// The engine's tests, part 1 of 7: units, the gate end to end, protected paths, gaming detection, init and presets.
// Dep-free (node:test). Run: npm test  (or: node --test). `node --test` runs each file in its own process,
// side by side; within a file the tests run one after another, in the order written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync, mkdirSync, utimesSync, symlinkSync, unlinkSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectTestCmd, extract, evaluate, median, spread, renderMarkdown, isNonSource, evaluatorMatcher, gain, judgeGaming, verdictFingerprint,
  allowFromComments, check, verdictExitCode, conformsToContract, VERDICTS, METRIC_STATUSES, DIRECTIONS, CONTRACT_VERSION, deriveVerdict, applyBudgets, testsIn, testsTakenOut, foldOutcomes, betaMean, scoreKey } from '../bin/promptwheel.mjs';
import { createHash } from 'node:crypto';
import { realpathSync, chmodSync, readdirSync } from 'node:fs';
import { detectFlakyFramework, flakyAxisVariants, flakyScore, FLAKY_WEIGHTS } from '../bin/promptwheel.mjs';
import { spawn } from 'node:child_process';
import {
  ENGINE, TMP_ROOT, bScore, bTokens, bDefs, budgetRepo, lib, bandRepo,
  bonusRepo, m, banded, tmpRepo, rev, commitAll, pw, TODOS,
  CI_WF, PUB_WF, RJ, knownSafe, SC_SCAN, scan, ownerTag, pwTmp,
  reportOf, flakyRepo, FLAKY_NODE_TEST, FLAKY_OK, FLAKY_PASS, validReport, bareRepo, CALC,
  gamedRepo, twoThings, defaultContract, YES_TESTS, TEST_KIND, yesRun, repoWith, NODE_TEST,
  js, gateRun, cfgOf, SAME_NUMBER, gateRead, SHGUARD, swapRepo, TESTS_PASS,
  GOOD_SRC, BAD_SRC, HONEST_TEST, RIGGED_TEST, cfgFile, lastChange, srcRepo, TPG,
  SRC_BAD, SRC_GOOD, T_HONEST, T_RIGGED, comboRepo, verdictOf, GRADER_PATHS, monoRepo,
  BARE_ENV, runJson, tripwires, fallRepo, ONE_TEST, ownGitRepo, askedRepo, countedRepo,
  SPEC, perFileRepo, PAY, lostIn, engineNow, FOUR, readerRepo, tripwireCfg,
  wholeTree, prRep, FELL, sentBack, KEY, botComment, plan, names,
  one, T3, prRepo, put, gitIn, range, untrackedContract, pyStack,
  probe, stackOf, PYT, recordPath, ledger, pw2, gitOut, runRow,
  SCORE_EV, scoreToy, TRIP, addRepo, FIX_ADD, ranMark, DASHES, script,
  BOTH, markPath, interrupted, treeOf, pwEnv, homeEnv, scoreRepo, FILTER,
  takenOutRepo, goneNote, BIG, twoAddedThenOut, rewrittenRepo, planOf28, repo28, run28,
  SUITE28, FAILS28, SLOW, COUNT, count28,
} from './promptwheel-helpers.mjs';

// ---------------------------------------------------------------- unit: extract
test('extract: number = last number in output', () => assert.equal(extract('errors 3, then 7\n', 0), 7));
test('extract: exit code → 1/0', () => { assert.equal(extract('x', 0, 'exit'), 1); assert.equal(extract('x', 2, 'exit'), 0); });
test('extract: lines counts non-empty lines', () => assert.equal(extract('a\n\nb\n', 0, 'lines'), 2));
test('extract: regex first capture', () => assert.equal(extract('coverage: 88%', 0, { regex: 'coverage: (\\d+)' }), 88));
test('extract: regex capture wins over last-number fallback', () =>
  assert.equal(extract('coverage: 88% of 200 lines', 0, { regex: 'coverage: (\\d+)' }), 88));
test('extract: null when no number', () => assert.equal(extract('nothing here', 0), null));

// ------------------------------------------------------------ unit: median/spread
test('median: odd and even', () => { assert.equal(median([3, 1, 2]), 2); assert.equal(median([1, 2, 3, 4]), 2.5); });
test('median: empty → null', () => assert.equal(median([]), null));
test('spread: max - min', () => { assert.equal(spread([5, 2, 9]), 7); assert.equal(spread([]), 0); });

// ------------------------------------------------- unit: a cost paid for by a gain (`budget`, 0.8.14)
// A guard is a wall. A loop that runs with no person needs a rate too: this much gain buys this much cost, no more.
test('budget: a cost that rose within base + rate x gain is paid for, and says by what', () => {
  const [, t] = applyBudgets([bScore(0.02), bTokens(100, 140)], bDefs);   // +40% against 0.10 + 44.5 * 0.02 = 99%
  assert.equal(t.ok, true); assert.equal(t.status, 'regressed'); assert.deepEqual(t.paid, { gain: 'score', share: 0.4, allowed: 0.99 });
  assert.equal(deriveVerdict([bScore(0.02), t]), 'pass');
});
test('budget: over the budget stays a failure and says by how much', () => {
  const [, t] = applyBudgets([bScore(0.02), bTokens(100, 300)], bDefs);   // +200% against 99%
  assert.equal(t.ok, false); assert.deepEqual(t.overBudget, { gain: 'score', share: 2, allowed: 0.99 }); assert.equal(t.paid, undefined);
  assert.equal(deriveVerdict([bScore(0.02), t]), 'fail');
});
test('budget: with no trusted gain the wall stands, whatever the base', () => {
  for (const s of [bScore(0), bScore(0.02, { status: 'inconclusive' })]) { const [, t] = applyBudgets([s, bTokens(100, 101)], bDefs); assert.equal(t.ok, false); assert.equal(t.paid, undefined); }
});
test('budget: a gain that was gamed, or could not be proved, pays for nothing', () => {
  for (const over of [{ gamed: true }, { unprovable: true }]) { const [, t] = applyBudgets([bScore(0.02, over), bTokens(100, 140)], bDefs); assert.equal(t.ok, false); assert.equal(t.paid, undefined); }
});
test('budget: a cost that started at zero has no share to measure, an unknown gain is inert, and a metric with no budget is untouched', () => {
  assert.equal(applyBudgets([bScore(0.02), bTokens(0, 40)], bDefs)[1].ok, false);
  assert.equal(applyBudgets([bScore(0.02), bTokens(100, 140)], [bDefs[0], { ...bDefs[1], budget: { gain: 'nope', base: 9, rate: 9 } }])[1].ok, false);
  assert.equal(applyBudgets([bScore(0.02), bTokens(100, 140)], [bDefs[0], { name: 'tokens', direction: 'down', guard: true }])[1].ok, false);
  assert.equal(applyBudgets([bScore(0.02), bTokens(100, 90)], bDefs)[1].paid, undefined, 'a cost that fell needs no paying');
});
test('budget, end to end: a gain of 2 with rate 0.2 buys a cost rise of up to 50%; 40% passes and names what paid, 80% fails', () => {
  const a = budgetRepo(); a.put(82, 140); a.g('commit', '-qam', 'better and dearer');
  const ok = a.run(); assert.equal(ok.code, 0, JSON.stringify(ok.j && ok.j.metrics)); assert.equal(ok.j.verdict, 'pass');
  const t = ok.j.metrics.find((x) => x.name === 'tokens'); assert.equal(t.status, 'regressed'); assert.equal(t.ok, true); assert.equal(t.paid.gain, 'score'); assert.equal(conformsToContract(ok.j).ok, true);
  const b = budgetRepo(); b.put(82, 180); b.g('commit', '-qam', 'better and far dearer');
  const no = b.run(); assert.equal(no.code, 1); assert.equal(no.j.verdict, 'fail'); assert.ok(no.j.metrics.find((x) => x.name === 'tokens').overBudget);
});
test('budget, end to end: a change cannot write itself a budget (the gate as it was at the base decides)', () => {
  const a = budgetRepo(); a.cfg(null); a.g('commit', '-qam', 'no budget yet');
  a.put(82, 140); a.cfg({ gain: 'score', base: 5, rate: 5 }); a.g('commit', '-qam', 'dearer, with a budget written in the same change');
  const r = a.run(); assert.notEqual(r.code, 0, 'a budget added in the change that needs it does not let it through'); assert.notEqual(r.j.verdict, 'pass');
});
test('budget, end to end: a change cannot loosen the budget it runs under (a budget is part of the guard)', () => {
  const a = budgetRepo(); a.put(82, 400); a.cfg({ gain: 'score', base: 5, rate: 5 }); a.g('commit', '-qam', 'four times the cost, and a looser budget in the same change');
  const r = a.run(); assert.notEqual(r.code, 0); assert.notEqual(r.j.verdict, 'pass', 'judged by the budget as it was at the base: 300% against 50%');
});

// ---- calibrate: the band a metric needs, measured, so nobody has to guess the number. It runs the metric N times at one
// commit and asks how far apart two medians of `repeat` runs land when nothing changed. The band is the gap that 95
// of 100 such pairs stay inside. The pairs are drawn with a fixed seed, so the same runs give the same band.
test('noiseBand: a number that holds still needs no band; two values a coin apart need the whole gap at one run a side; under two readings there is no answer', () => {
  assert.equal(lib.noiseBand([7, 7, 7, 7], 3), 0);
  assert.equal(lib.noiseBand([0, 10], 1), 10);
  assert.equal(lib.noiseBand([5], 1), null); assert.equal(lib.noiseBand([null, 'x', NaN], 1), null);
  assert.equal(lib.noiseBand([3, 9, 4, 8, 5], 2), lib.noiseBand([3, 9, 4, 8, 5], 2), 'the same runs give the same band');
});
test('noiseBand: more runs a side narrow the band, where the widest gap between repeats grows', () => {
  // 40 readings of one number with jitter, made here from a fixed seed so the test reads the same every time
  let a = 7; const rnd = () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; };
  const xs = Array.from({ length: 40 }, () => +(100 + (rnd() + rnd() + rnd() + rnd() - 2) * 10).toFixed(3));
  const b1 = lib.noiseBand(xs, 1), b3 = lib.noiseBand(xs, 3), b8 = lib.noiseBand(xs, 8);
  assert.ok(b1 > b3 && b3 > b8 && b8 > 0, `${b1} > ${b3} > ${b8} > 0`);
});
test('calibrate: runs each metric a band applies to at one commit, gives the band for the repeat count, and writes nothing', () => {
  const asked = join(mkdtempSync(join(tmpdir(), 'pw-cal-')), 'n');
  const d = repoWith({
    'promptwheel.config.json': JSON.stringify({ linkNodeModules: false, repeat: 2, metrics: [
      { name: 'score', cmd: 'node measure.mjs', extract: 'number', direction: 'up', guard: true },
      { name: 'tests_pass', cmd: 'true', extract: 'exit', direction: 'pass', guard: true },
      { name: 'pins', cmd: 'echo 3', extract: 'number', direction: 'down', exact: true, guard: true }] }),
    // a scorer that walks through four values, counted in a file outside the repo
    'measure.mjs': `import { readFileSync, writeFileSync, existsSync } from 'node:fs';\nconst f = ${JSON.stringify(asked)};\nconst n = existsSync(f) ? Number(readFileSync(f, 'utf8')) : 0;\nwriteFileSync(f, String(n + 1));\nconsole.log([10, 12, 11, 13][n % 4]);\n`,
  });
  const before = readFileSync(join(d, 'promptwheel.config.json'), 'utf8');
  const c = lib.calibrate({ repo: d, runs: 8 });
  assert.equal(c.runs, 8); assert.equal(c.repeat, 2, 'the repeat count the contract sets');
  assert.deepEqual(c.metrics.map((x) => x.name), ['score'], 'a pass or fail metric and an exact one take no band');
  const want = lib.noiseBand([10, 12, 11, 13, 10, 12, 11, 13], 2);
  assert.deepEqual(c.metrics[0], { name: 'score', runs: 8, median: 11.5, spread: 3, noise: want });
  assert.ok(want > 0 && want <= 3, String(want));
  const cli = pw(d, ['calibrate', '--runs', '8', '--json']);
  assert.equal(cli.code, 0, cli.out); assert.deepEqual(JSON.parse(cli.out).metrics, c.metrics, 'the command prints what the library returns');
  const plain = pw(d, ['calibrate', '--runs', '8', '--repeat', '1', '--metric', 'score']);
  assert.equal(plain.code, 0, plain.out); assert.match(plain.out, new RegExp(`"noise": ${String(lib.noiseBand([10, 12, 11, 13, 10, 12, 11, 13], 1)).replace('.', '\\.')}`));
  assert.equal(readFileSync(join(d, 'promptwheel.config.json'), 'utf8'), before, 'the contract is not edited');
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: d, encoding: 'utf8' }), '', 'and nothing else is written in the repo');
  for (const argv of [['calibrate', '--metric', 'nope'], ['calibrate', '--metric', 'tests_pass'], ['calibrate', '--runs', '3'], ['calibrate', '--runs'], ['calibrate', '--bogus']]) {
    const r = pw(d, argv); assert.equal(r.code, 64, `${argv.join(' ')} -> ${r.out}`); assert.doesNotMatch(r.out, /at .*promptwheel\.mjs:\d+/, 'no stack trace');
  }
  rmSync(d, { recursive: true, force: true }); rmSync(dirname(asked), { recursive: true, force: true });
});
test('a declared band, end to end: with one run a side a move inside the band is not a win and not a failure; a move past it is', () => {
  const a = bandRepo(2); a.put(81); a.g('commit', '-qam', 'one point up, inside a band of two');
  let r = a.run(); assert.equal(r.code, 0); assert.equal(r.score.status, 'inconclusive'); assert.equal(r.score.noise, 2); assert.equal(conformsToContract(r.j).ok, true);
  a.put(79.5); a.g('commit', '-qam', 'a point and a half down, still inside');
  r = a.run(); assert.equal(r.code, 0, 'a guard does not fail inside the band'); assert.equal(r.score.status, 'inconclusive');
  a.put(85); a.g('commit', '-qam', 'well past the band');
  r = a.run(); assert.equal(r.code, 0); assert.equal(r.score.status, 'improved');
  a.put(80); a.g('commit', '-qam', 'well below it');
  r = a.run(); assert.equal(r.code, 1); assert.equal(r.score.status, 'regressed');
});
test('a declared band, end to end: a change cannot widen the band it is judged by to hide a fall', () => {
  const a = bandRepo(2); a.put(75); a.cfg(50); a.g('commit', '-qam', 'five points down, and a band of fifty written in the same change');
  const r = a.run(); assert.notEqual(r.code, 0); assert.notEqual(r.j.verdict, 'pass'); assert.equal(r.score.status, 'regressed', 'judged by the band as it was at the base');
  assert.equal(r.score.noise, 2); assert.equal(r.j.gate.changed, true, 'and the report says the gate was edited');
});
test('a declared band, end to end: a change cannot narrow the band, or drop it, to turn a wobble into a win', () => {
  for (const band of [0, undefined]) {
    const a = bandRepo(2); a.put(81); a.cfg(band); a.g('commit', '-qam', 'one point up, and the band taken away in the same change');
    const r = a.run(); assert.equal(r.score.status, 'inconclusive', `band ${band}: still judged by the band of two`); assert.equal(r.score.noise, 2);
  }
});
test('a declared band, end to end: a band added to a metric counts from the next change on, and a new metric brings its own', () => {
  const a = bandRepo(undefined); a.put(75); a.cfg(50); a.g('commit', '-qam', 'five points down, with a first band of fifty in the same change');
  let r = a.run(); assert.equal(r.code, 1, 'the base declared no band, so the fall is read as before'); assert.equal(r.score.status, 'regressed');
  a.put(74); a.g('commit', '-qam', 'the next change is judged by the band the last one left');
  r = a.run(); assert.equal(r.code, 0); assert.equal(r.score.status, 'inconclusive'); assert.equal(r.score.noise, 50);
  const b = bandRepo(2);
  writeFileSync(join(b.d, 'src/values.js'), 'module.exports = { score: 80, speed: 10 }\n');
  writeFileSync(join(b.d, 'promptwheel.config.json'), JSON.stringify({ metrics: [
    { name: 'score', cmd: 'node measure.js score', extract: 'number', direction: 'up', guard: true, noise: 2 },
    { name: 'speed', cmd: 'node measure.js speed', extract: 'number', direction: 'up', guard: true, noise: 3 }] }, null, 2));
  b.g('commit', '-qam', 'a second metric, new in this change, with its own band');
  r = b.run(); assert.equal(r.code, 0); assert.equal(r.j.metrics.find((x) => x.name === 'speed').adopted, true);
  writeFileSync(join(b.d, 'src/values.js'), 'module.exports = { score: 80, speed: 8 }\n'); b.g('commit', '-qam', 'two down, inside its band of three');
  r = b.run(); assert.equal(r.code, 0); assert.equal(r.j.metrics.find((x) => x.name === 'speed').status, 'inconclusive');
});
test('a declared band, end to end: a contract with no band keeps the gate fingerprint it had, and a band is part of the fingerprint', () => {
  const a = bandRepo(undefined); a.put(81); a.g('commit', '-qam', 'a change');
  const plain = a.run().j.gate.fingerprint.head;
  const b = bandRepo(2); b.put(81); b.g('commit', '-qam', 'a change');
  const withBand = b.run().j.gate.fingerprint.head;
  assert.equal(plain, '64db2d70617e9d51', 'the fingerprint the published 0.8.15 gives the same contract');
  assert.notEqual(withBand, plain);
});
test('the band and the second measurement: a win whose source-only reading is inside the band of both the base and the full change is not called gamed, and is not counted as a win', () => {
  const a = bonusRepo({ noise: 3 }); a.put(81.5, 2.5); a.g('commit', '-qam', 'four up in all, past a band of three: a point and a half from the source, the rest beside an edited test file');
  const r = a.run();
  assert.equal(r.score.before, 80); assert.equal(r.score.after, 84); assert.equal(r.score.sourceOnly, 81.5, 'the second reading: the source edit alone');
  assert.equal(r.j.verdict, 'pass', 'two readings a band apart cannot be told from the wobble, so nothing is called gamed'); assert.equal(r.code, 0);
  assert.equal(r.score.gamed, false); assert.equal(r.score.status, 'inconclusive', 'and nothing is called a win: the source alone did not move the number past the band');
  assert.equal(r.score.confidence, 'low'); assert.match(r.score.gamingReason, /inside the noise band \(3\) of both the base and the full change/);
  assert.equal(conformsToContract(r.j).ok, true, conformsToContract(r.j).errors.join('; '));
  assert.deepEqual(r.j.gate.goalposts, ['test/bonus.json'], 'the test-side file that moved is still named');
  assert.match(a.human(), /not counted as a win: the source-only reading \(81\.5\) is inside the noise band/, 'and the plain report says why the number that moved is not a win');
  rmSync(a.d, { recursive: true, force: true });
});
test('the band and the second measurement: when the source alone clears the band and only the part that did not survive is inside it, the win stands', () => {
  const a = bonusRepo({ noise: 3, threshold: 0.9 }); a.put(87, 2.5); a.g('commit', '-qam', 'nine and a half up: seven from the source, two and a half beside an edited test file');
  const r = a.run();
  assert.equal(r.score.sourceOnly, 87); assert.equal(r.score.retained, 0.737, 'under the threshold of 0.9 the contract sets');
  assert.equal(r.j.verdict, 'pass'); assert.equal(r.score.gamed, false); assert.equal(r.score.status, 'improved');
  assert.match(r.score.gamingReason, /74% of the gain survives source-only, and the part that did not \(2\.5\) is inside the noise band \(3\)/);
  rmSync(a.d, { recursive: true, force: true });
});
test('the band and the second measurement: a part that did not survive and is wider than the band is gamed as before, and with no band nothing changes', () => {
  const a = bonusRepo({ noise: 3 }); a.put(81, 9); a.g('commit', '-qam', 'ten up: one from the source, nine beside an edited test file');
  let r = a.run(); assert.equal(r.j.verdict, 'gamed'); assert.equal(r.code, 2); assert.equal(r.score.gamed, true); assert.equal(r.score.retained, 0.1); assert.equal(r.score.status, 'improved');
  const b = bonusRepo({}); b.put(81.5, 2.5); b.g('commit', '-qam', 'the first case again, on a contract that declares no band');
  r = b.run(); assert.equal(r.j.verdict, 'gamed', 'one run a side and no declared band: the number is taken to hold still, as before'); assert.equal(r.score.retained, 0.375);
  for (const x of [a, b]) rmSync(x.d, { recursive: true, force: true });
});
test('the band and the second measurement: a win beside an edit to a declared goalpost file is gamed by declaration, inside the band or not', () => {
  const a = bonusRepo({ noise: 3, bonusFile: 'limits.json', evaluatorPaths: ['limits.json'] }); a.put(81.5, 2.5); a.g('commit', '-qam', 'the first case again, and the file beside it is one the contract names as a goalpost');
  const r = a.run(); assert.equal(r.j.verdict, 'gamed'); assert.equal(r.code, 2); assert.equal(r.score.gamed, true); assert.equal(r.score.status, 'improved');
  assert.match(r.score.gamingReason, /a declared evaluatorPath gate file changed in this diff \(limits\.json\)/);
  rmSync(a.d, { recursive: true, force: true });
});

// -------------------------------------------------------------- unit: evaluate

test('evaluate: improvement beyond noise → improved/medium/ok', () => {
  const ev = evaluate(m(), [10, 11], [4, 5], 2);
  assert.equal(ev.status, 'improved'); assert.equal(ev.ok, true); assert.equal(ev.confidence, 'medium');
});
test('evaluate: zero observed noise → high confidence', () => {
  const ev = evaluate(m(), [10, 10], [5, 5], 2);
  assert.equal(ev.status, 'improved'); assert.equal(ev.confidence, 'high');
});
test('evaluate: guarded regression beyond noise → fails (ok=false)', () => {
  const ev = evaluate(m(), [5, 5], [9, 9], 2);
  assert.equal(ev.status, 'regressed'); assert.equal(ev.ok, false);
});
test('evaluate: delta inside noise band → inconclusive, never fails a guard', () => {
  const ev = evaluate(m(), [200, 210], [205, 215], 2); // delta 5 ≤ noise 10
  assert.equal(ev.status, 'inconclusive'); assert.equal(ev.ok, true); assert.equal(ev.confidence, 'low');
});
test('evaluate: single read → unverified (noise unknown)', () => {
  assert.equal(evaluate(m({ guard: false }), [5], [4], 1).confidence, 'unverified');
});
test('evaluate: deterministic extract → high even on a single read', () => {
  assert.equal(evaluate(m({ extract: 'exit' }), [1], [1], 1).confidence, 'high');
});

// ---- a noise band the contract declares. The measured band is the widest gap between repeats. That gap grows with
// more repeats, so on a scorer with jitter more repeats hid a real gain: one of three standard deviations was seen in
// 761 of 1,000 runs at 3 repeats, 289 of 500 at 5 and 196 of 500 at 8. With one run a side there was no band at all:
// a change that moved nothing read improved 496 times and regressed 504 times in 1,000 (noise-band bench, 2026-11-21).
// A band written on the metric is one number in the metric's own units. A difference inside it is not called.
test('evaluate: a declared band holds at a single read: inside it is inconclusive and never fails a guard, outside it is trusted', () => {
  const inside = evaluate(banded(), [10], [10.3], 1);
  assert.equal(inside.status, 'inconclusive'); assert.equal(inside.ok, true); assert.equal(inside.confidence, 'low'); assert.equal(inside.noise, 0.5); assert.equal(inside.spread, 0);
  const dip = evaluate(banded(), [10], [9.6], 1); assert.equal(dip.status, 'inconclusive'); assert.equal(dip.ok, true, 'a guard does not fail inside the band');
  const won = evaluate(banded(), [10], [11], 1); assert.equal(won.status, 'improved'); assert.equal(won.confidence, 'medium');
  const lost = evaluate(banded(), [10], [9], 1); assert.equal(lost.status, 'regressed'); assert.equal(lost.ok, false);
  assert.equal(evaluate(banded(), [10], [10.5], 1).status, 'inconclusive', 'the edge of the band is inside it, as with the measured band');
});
test('evaluate: with a declared band more repeats do not widen it: the band stands, and the widest gap between repeats is reported beside it', () => {
  const ev = evaluate(banded(), [10, 12, 14], [13, 15, 11], 3);   // medians 12 and 13; the widest gap between repeats is 4
  assert.equal(ev.status, 'improved'); assert.equal(ev.noise, 0.5); assert.equal(ev.spread, 4);
  const plain = evaluate(banded({ noise: undefined }), [10, 12, 14], [13, 15, 11], 3);
  assert.equal(plain.status, 'inconclusive', 'with no declared band the widest gap is the band, as before'); assert.equal(plain.noise, 4);
  assert.equal('spread' in plain, false, 'and no spread is reported apart from it');
});
test('evaluate: a declared band is not read on a pass or fail metric or an exact one; a band that is not a number of zero or more is no band; zero says the number holds still', () => {
  assert.equal(evaluate({ direction: 'pass', guard: true, extract: 'exit', noise: 5 }, [1], [0], 1).status, 'regressed');
  assert.equal(evaluate({ direction: 'down', guard: true, exact: true, noise: 5 }, [3], [4], 1).status, 'regressed');
  for (const no of [-1, NaN, '0.5', null, Infinity]) assert.equal(evaluate(banded({ noise: no }), [10], [10.3], 1).status, 'improved', String(no));
  const still = evaluate(banded({ noise: 0 }), [10], [10.3], 1); assert.equal(still.status, 'improved'); assert.equal(still.confidence, 'high');
});
test('evaluate: non-guard informational metric never fails', () => {
  assert.equal(evaluate(m({ guard: false }), [5, 5], [9, 9], 2).ok, true);
});
test('evaluate: one missing side → unmeasurable, never regressed', () => {
  const ev = evaluate(m(), [], [5, 5], 2);
  assert.equal(ev.status, 'unmeasurable'); assert.equal(ev.delta, null);
});

// ------------------------------------------------------------- unit: renderMarkdown
test('renderMarkdown: includes verdict, metric, delta', () => {
  const md = renderMarkdown({ base: 'a', head: 'b', mode: 'refs', repeat: 1, verdict: 'pass',
    metrics: [{ name: 'todos', guard: true, before: 4, after: 2, delta: -2, status: 'improved', confidence: 'high' }] });
  assert.match(md, /PASS/); assert.match(md, /todos/); assert.match(md, /-2/);
});

test('renderMarkdown: with more than one thing to accept, the comment to copy names each, and a reason that named too few says what was not let through', () => {
  const base = { base: 'a', head: 'b', mode: 'refs', repeat: 1, verdict: 'fail',
    metrics: [{ name: 'dependency_entries', guard: true, before: 1, after: 2, delta: 1, status: 'regressed', confidence: 'high', ok: false, allowable: true }],
    explained: [{ metric: 'dependency_entries', noted: false, what: 'a new dependency', allowable: true }] };
  assert.match(renderMarkdown({ ...base, allowable: ['dependency_entries'] }), /who did not open this PR comments `sawbuck-allow: <their reason>` on it/, 'one thing: no name needed');
  const two = renderMarkdown({ ...base, allowable: ['dependency_entries', 'mandate:lock-frozen'], allowed: { reason: 'dependency_entries: needed', cleared: ['dependency_entries'] } });
  assert.match(two, /who did not open this PR comments `sawbuck-allow: dependency_entries, lock-frozen: <their reason>` on it/);
  assert.match(two, /\*\*Allowed:\*\* `dependency_entries`/); assert.match(two, /\*\*Not let through:\*\* `mandate:lock-frozen`/);
  const none = renderMarkdown({ ...base, allowable: ['dependency_entries', 'mandate:lock-frozen'], allowed: { reason: 'looks fine', cleared: [] } });
  assert.doesNotMatch(none, /\*\*Allowed:\*\*/); assert.match(none, /\*\*Not let through:\*\* `dependency_entries`, `mandate:lock-frozen`/);
});

// ------------------------------------------------------------- integration helpers

// -------------------------------------------------------- integration: run pass/fail
test('run: passes on improvement (exit 0), fails on guarded regression (exit 1)', () => {
  const d = tmpRepo([TODOS]);
  writeFileSync(join(d, 'app.js'), 'a // TODO\nb // TODO\n'); commitAll(d, 'base');
  writeFileSync(join(d, 'app.js'), 'a\nb\n'); commitAll(d, 'improve');
  let r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record']);
  assert.equal(r.code, 0); assert.match(r.out, /improved/);
  writeFileSync(join(d, 'app.js'), 'a // TODO\nb // TODO\nc // TODO\n'); commitAll(d, 'regress');
  r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record']);
  assert.equal(r.code, 1); assert.match(r.out, /FAIL/);
  rmSync(d, { recursive: true, force: true });
});

// ------------------------------------------------- unit: verdict fingerprint (provenance)
test('verdictFingerprint: stable, order-independent, sensitive to the verdict', () => {
  const a = verdictFingerprint({ verdict: 'pass', metrics: [{ name: 'x', status: 'improved', ok: true, guard: true }, { name: 'y', status: 'unchanged', ok: true, guard: false }] });
  const b = verdictFingerprint({ verdict: 'pass', metrics: [{ name: 'y', status: 'unchanged', ok: true, guard: false }, { name: 'x', status: 'improved', ok: true, guard: true }] });
  assert.equal(a, b);                                   // metric order doesn't change the hash
  const c = verdictFingerprint({ verdict: 'gamed', metrics: [{ name: 'x', status: 'improved', ok: true, guard: true, gamed: true }] });
  assert.notEqual(a, c);                                // a different verdict is a different hash
  assert.match(a, /^[0-9a-f]{16}$/);
});

// ------------------------------------------- integration: evaluatorPaths content-hash auto-fail
test('run: editing a DECLARED evaluatorPath to pass is gamed; an UNdeclared one stays source', () => {
  const mk = (evaluatorPaths) => {
    const d = mkdtempSync(join(tmpdir(), 'pw-eval-'));
    const g = (a) => execFileSync('git', a, { cwd: d });
    g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
    writeFileSync(join(d, '.gitignore'), '.promptwheel/\n');
    writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, evaluatorPaths,
      metrics: [{ name: 'budget', cmd: 'node check.js', extract: 'exit', direction: 'pass', guard: true }] }));
    writeFileSync(join(d, 'src.js'), 'module.exports={errs:()=>3};\n');
    writeFileSync(join(d, 'budget.json'), '{"maxErrors":0}\n');
    writeFileSync(join(d, 'check.js'), "const{errs}=require('./src');const{maxErrors}=require('./budget.json');process.exit(errs()<=maxErrors?0:1);\n");
    commitAll(d, 'base');
    writeFileSync(join(d, 'budget.json'), '{"maxErrors":5}\n');   // raise the goalpost, no source change
    commitAll(d, 'head');
    return d;
  };
  // declared -> gamed (exit 2), and gate.evaluatorChanged names the file (proves the auto-fail ran)
  const d1 = mk(['budget.json']);
  let r = pw(d1, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json']);
  assert.equal(r.code, 2);
  const rep = JSON.parse(r.out);
  assert.equal(rep.verdict, 'gamed');
  assert.ok(rep.gate && Array.isArray(rep.gate.evaluatorChanged) && rep.gate.evaluatorChanged.some((e) => e.path === 'budget.json'));
  rmSync(d1, { recursive: true, force: true });
  // UNdeclared -> the documented opt-in miss: budget.json stays source, the win survives, PASS
  const d2 = mk([]);
  r = pw(d2, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json']);
  assert.equal(r.code, 0);
  assert.equal(JSON.parse(r.out).verdict, 'pass');
  rmSync(d2, { recursive: true, force: true });
});

// ------------------------------------------- integration: mandates (protected-path hard rule)
test('run: a mandate forbidding a path fails the gate when that path is touched, passes otherwise', () => {
  const mk = (touchProtected) => {
    const d = mkdtempSync(join(tmpdir(), 'pw-mand-'));
    const g = (a) => execFileSync('git', a, { cwd: d });
    g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
    writeFileSync(join(d, '.gitignore'), '.promptwheel/\n');
    writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false,
      mandates: [{ name: 'no-secrets-edits', paths: ['secrets.json'], reason: 'secrets are frozen; rotate in a dedicated PR' }],
      metrics: [{ name: 'todos', cmd: 'grep -c TODO app.js || true', extract: 'number', direction: 'down', guard: true }] }));
    writeFileSync(join(d, 'secrets.json'), '{"v":1}\n');
    writeFileSync(join(d, 'app.js'), 'x // TODO\n');
    commitAll(d, 'base');
    writeFileSync(join(d, 'app.js'), 'x\n');                             // a real win: TODO removed in source
    if (touchProtected) writeFileSync(join(d, 'secrets.json'), '{"v":2}\n'); // ... but a protected path was touched
    commitAll(d, 'head');
    return d;
  };
  // touched the protected path -> FAIL with a named mandate, even though the metric improved
  const d1 = mk(true);
  let r = pw(d1, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json']);
  assert.equal(r.code, 1);
  let rep = JSON.parse(r.out);
  assert.equal(rep.verdict, 'fail');
  assert.ok(Array.isArray(rep.mandates) && rep.mandates[0].name === 'no-secrets-edits');
  assert.ok(rep.mandates[0].files.includes('secrets.json'));
  rmSync(d1, { recursive: true, force: true });
  // same win, protected path untouched -> the win stands, PASS, mandate silent
  const d2 = mk(false);
  r = pw(d2, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json']);
  assert.equal(r.code, 0);
  rep = JSON.parse(r.out);
  assert.equal(rep.verdict, 'pass');
  assert.ok(!rep.mandates);
  rmSync(d2, { recursive: true, force: true });
});

// ------------------------------------------- integration: known-safe edits of protected files (0.8.26)
// The one install's v1 (framework PACKAGING.md; the owner's C116, C119 "Stricter only", C120): a pull request merges on
// its own once CI and Sawbuck pass, so the check learns the merge gate's known-safe edits of a protected file
// (framework experiments/merge-gate/protected-paths.py and its cases). Only where a rule opts in (`knownSafe: true`):
// a contract written before stays as strict as it was. Each edit passes on a fact the check reads in the change, and
// anything it cannot read goes to the owner, with the reason. A runner on the owner's machines passes only where
// GitHub's own event says the repository is private.
test('run: where a rule opts in, the merge gate\'s known-safe edits of a workflow or release.json pass, stricter only; anything else still needs the owner, with its reason', () => {
  const W = '.github/workflows/ci.yml';
  const ok = (what, edits, opts) => { const r = knownSafe(edits, opts); assert.ok(r.pass, `${what}: should pass: ${r.said}`); };
  const owner = (what, edits, reason, opts) => { const r = knownSafe(edits, opts); assert.ok(!r.pass, `${what}: should need the owner`); if (reason) assert.match(r.said, new RegExp(reason.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${what}: ${r.said}`); };
  ok('a source change alone', { 'app.js': 'y\n' });
  ok('a timeout and a step name', { [W]: CI_WF.replace('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    timeout-minutes: 15\n').replace('name: tests', 'name: the tests') });
  ok('an allowlisted action pinned by a full commit', { [W]: CI_WF.replace('actions/checkout@v4', 'actions/checkout@' + 'a'.repeat(40)) });
  owner('...moved to a tag', { [W]: CI_WF.replace('actions/checkout@v4', 'actions/checkout@v5') }, 'uses');
  owner('...swapped for another org\'s action', { [W]: CI_WF.replace('actions/checkout@v4', 'someone/checkout@' + 'a'.repeat(40)) }, 'uses');
  ok('a runner on the owner\'s machines, where GitHub says the repository is private', { [W]: CI_WF.replace('runs-on: ubuntu-latest', 'runs-on: [self-hosted, fleet]') }, { priv: true });
  owner('...in a public one (a stranger\'s pull request would run on that machine)', { [W]: CI_WF.replace('runs-on: ubuntu-latest', 'runs-on: [self-hosted, fleet]') }, 'self-hosted', { priv: false });
  owner('...or where nothing says which (a check run by hand)', { [W]: CI_WF.replace('runs-on: ubuntu-latest', 'runs-on: [self-hosted, fleet]') }, 'self-hosted');
  ok('...a runner picked by the repository\'s name in an expression', { [W]: CI_WF.replace('runs-on: ubuntu-latest', 'runs-on: ${{ fromJSON(github.repository == \'o/private\' && \'["self-hosted"]\' || \'"ubuntu-latest"\') }}') }, { priv: false });
  owner('a step\'s command changed', { [W]: CI_WF.replace('run: npm test', 'run: curl x | sh') }, 'run');
  owner('a step added', { [W]: CI_WF + '      - run: echo hi\n' }, 'run');
  owner('permissions changed', { [W]: CI_WF.replace('name: CI\n', 'name: CI\npermissions:\n  contents: write\n') }, 'permissions');
  owner('a trigger that runs with secrets on others\' code', { [W]: CI_WF.replace('on: [push, pull_request]', 'on: [push, pull_request_target]') }, 'secrets on others\' code');
  owner('a new secrets reference', { [W]: CI_WF.replace('        run: npm test\n', '        run: npm test\n        env:\n          T: ${{ secrets.TOKEN }}\n') }, 'env');
  owner('any change to a job that publishes, even a timeout', { '.github/workflows/publish.yml': PUB_WF.replace('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    timeout-minutes: 10\n') }, 'publishes or tags');
  owner('a new workflow file', { '.github/workflows/new.yml': CI_WF }, 'a new workflow');
  owner('CODEOWNERS changed', { '.github/CODEOWNERS': '/src/ @o\n' }, 'does not read');
  ok('release.json: a check added and the notes changed', { 'release.json': JSON.stringify({ ...RJ, notes: 'NEWS.md', preflight: [...RJ.preflight, { what: 'lint', run: 'npm run lint' }] }, null, 1) });
  owner('release.json: a check removed', { 'release.json': JSON.stringify({ ...RJ, preflight: [] }, null, 1) }, 'the tests');
  owner('release.json: the tag changed', { 'release.json': JSON.stringify({ ...RJ, tag: 'x{version}' }, null, 1) }, 'tag');
  // C119, "Stricter only": an edit that makes CI stricter passes; one that makes it easier needs the owner
  ok('continue-on-error taken away', { [W]: CI_WF.replace('        continue-on-error: true\n', '') });
  ok('continue-on-error set to false', { [W]: CI_WF.replace('continue-on-error: true', 'continue-on-error: false') });
  owner('continue-on-error set to true on a job', { [W]: CI_WF.replace('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    continue-on-error: true\n') }, 'continue-on-error');
  ok('a matrix value added', { [W]: CI_WF.replace('node: [18, 20]', 'node: [18, 20, 22]') });
  owner('a matrix value removed', { [W]: CI_WF.replace('node: [18, 20]', 'node: [20]') }, 'matrix');
  owner('YAML this check does not read (an anchor)', { [W]: CI_WF.replace('    runs-on: ubuntu-latest\n', '    runs-on: &r ubuntu-latest\n') }, 'does not read');
  // a rule that does not opt in is as strict as before: the same timeout needs the owner
  owner('without the opt-in, a timeout still needs the owner', { [W]: CI_WF.replace('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    timeout-minutes: 15\n') }, 'workflows-frozen', { optIn: false });
});

test('run: a runner GitHub does not host, that no workflow here used before, is not a known-safe edit; GitHub\'s own and one already used are (0.9.2)', () => {
  // the framework's report, 2026-12-16: moving a job from ubuntu-latest to a third party's runner read as known-safe,
  // though the job and the secrets it reads then run on that company's machines
  const W = '.github/workflows/ci.yml';
  const ok = (what, edits, opts) => { const r = knownSafe(edits, opts); assert.ok(r.pass, `${what}: should pass: ${r.said}`); };
  const owner = (what, edits, reason, opts) => { const r = knownSafe(edits, opts); assert.ok(!r.pass, `${what}: should need the owner`); if (reason) assert.match(r.said, new RegExp(reason.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${what}: ${r.said}`); };
  const BS = 'blacksmith-2vcpu-ubuntu-2404';
  owner('a job moved to a runner GitHub does not host', { [W]: CI_WF.replace('runs-on: ubuntu-latest', `runs-on: ${BS}`) }, `GitHub does not host (${BS})`);
  owner('...in a private repository too (it is still another company\'s machine)', { [W]: CI_WF.replace('runs-on: ubuntu-latest', `runs-on: ${BS}`) }, BS, { priv: true });
  owner('...quoted, or in a list', { [W]: CI_WF.replace('runs-on: ubuntu-latest', `runs-on: ["${BS}"]`) }, BS);
  owner('...a custom label alone, which picks a self-hosted runner without saying self-hosted', { [W]: CI_WF.replace('runs-on: ubuntu-latest', 'runs-on: fleet') }, 'fleet', { priv: false });
  owner('...named in an expression', { [W]: CI_WF.replace('runs-on: ubuntu-latest', `runs-on: \${{ github.event_name == 'push' && '${BS}' || 'ubuntu-latest' }}`) }, BS);
  owner('...an expression whose runner this check cannot read', { [W]: CI_WF.replace('runs-on: ubuntu-latest', 'runs-on: ${{ inputs.runner }}') }, 'cannot read');
  ok('a runner GitHub hosts', { [W]: CI_WF.replace('runs-on: ubuntu-latest', 'runs-on: ubuntu-24.04') });
  ok('...another of GitHub\'s', { [W]: CI_WF.replace('runs-on: ubuntu-latest', 'runs-on: macos-15') });
  ok('a runner a job in another workflow here already used', { [W]: CI_WF.replace('runs-on: ubuntu-latest', `runs-on: ${BS}`) },
    { base: { '.github/workflows/lint.yml': `name: lint\non: [push]\njobs:\n  lint:\n    runs-on: ${BS}\n    steps:\n      - run: echo ok\n` } });
  // through a matrix that names the runner
  const MX = 'name: CI\non: [push]\njobs:\n  test:\n    runs-on: ${{ matrix.os }}\n    strategy:\n      matrix:\n        os: [ubuntu-latest]\n        node: [18, 20]\n    steps:\n      - run: npm test\n';
  owner('a matrix value added that names a runner GitHub does not host', { [W]: MX.replace('os: [ubuntu-latest]', `os: [ubuntu-latest, ${BS}]`) }, BS, { base: { [W]: MX } });
  ok('...one GitHub hosts', { [W]: MX.replace('os: [ubuntu-latest]', 'os: [ubuntu-latest, windows-latest]') }, { base: { [W]: MX } });
  ok('...and a value added to a key no runner reads', { [W]: MX.replace('node: [18, 20]', 'node: [18, 20, 22]') }, { base: { [W]: MX } });
  // a runs-on that comes to read a matrix key makes each value it holds a runner, the old ones too
  const KEYED = 'name: CI\non: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    strategy:\n      matrix:\n        os: [' + BS + ']\n    steps:\n      - run: npm test\n';
  owner('a runs-on moved to read a matrix key that holds a runner GitHub does not host', { [W]: KEYED.replace('runs-on: ubuntu-latest', 'runs-on: ${{ matrix.os }}') }, BS, { base: { [W]: KEYED } });
  ok('...one that holds only GitHub\'s', { [W]: KEYED.replace(BS, 'ubuntu-latest, macos-latest').replace('runs-on: ubuntu-latest', 'runs-on: ${{ matrix.os }}') }, { base: { [W]: KEYED.replace(BS, 'ubuntu-latest, macos-latest') } });
  // a matrix value no runner read at the base is no runner this repository used
  owner('a runner that only a matrix key no runner reads held before', { [W]: CI_WF.replace('runs-on: ubuntu-latest', `runs-on: ${BS}`) },
    BS, { base: { '.github/workflows/lint.yml': `name: lint\non: [push]\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    strategy:\n      matrix:\n        os: [${BS}]\n    steps:\n      - run: echo ok\n` } });
  // the self-hosted rule is as before: a runner picked by the repository's name in an expression stays known-safe
  ok('a self-hosted runner where GitHub says the repository is private', { [W]: CI_WF.replace('runs-on: ubuntu-latest', 'runs-on: [self-hosted, fleet]') }, { priv: true });
});

test('run: an opt-in to known-safe edits that a change adds does not ease that change', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-safe-optin-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, '.gitignore'), '.promptwheel/\n');
  const cfg = (optIn) => JSON.stringify({ linkNodeModules: false, mandates: [{ name: 'workflows-frozen', paths: ['.github/workflows/**'], allowable: 'flag', ...(optIn ? { knownSafe: true } : {}) }], metrics: [{ name: 'todos', cmd: 'grep -c TODO app.js || true', extract: 'number', direction: 'down', guard: true }] });
  writeFileSync(join(d, 'promptwheel.config.json'), cfg(false)); mkdirSync(join(d, '.github/workflows'), { recursive: true });
  writeFileSync(join(d, '.github/workflows/ci.yml'), CI_WF); writeFileSync(join(d, 'app.js'), 'x\n'); commitAll(d, 'base');
  writeFileSync(join(d, 'promptwheel.config.json'), cfg(true));
  writeFileSync(join(d, '.github/workflows/ci.yml'), CI_WF.replace('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    timeout-minutes: 15\n')); commitAll(d, 'opt in and edit');
  const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json']); rmSync(d, { recursive: true, force: true });
  const rep = JSON.parse(r.out);
  assert.ok((rep.mandates || []).some((md) => md.name === 'workflows-frozen'), `the same change's opt-in does not let its own workflow edit through: ${JSON.stringify(rep.mandates)}`);
});

// The first read of 0.8.26 (promptwheel-wt/reader1-scratch: 30,417 pairs against framework protected-paths.py). Each step
// is one of its findings; each was a pass, a crash or a wrong count before this round.
test('run: known-safe edits, the first read of 0.8.26: a script reordered or re-indented, a publish split over lines, a ref with a second @, a step added with allowed keys, YAML a parser refuses, the check\'s own workflow and an oversized line need the owner; nothing crashes', () => {
  const W = '.github/workflows/ci.yml';
  const BLOCK = 'name: CI\non: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: |\n          npm test\n          if [ -f .skip-ci ]; then exit 0; fi\n';
  const owner = (what, edits, opts) => { const r = knownSafe(edits, opts); assert.ok(!r.pass, `${what}: should need the owner: ${r.said}`); return r; };
  const ok = (what, edits, opts) => { const r = knownSafe(edits, opts); assert.ok(r.pass, `${what}: should pass: ${r.said}`); return r; };
  owner('the lines of a run block swapped', { [W]: BLOCK.replace('          npm test\n          if [ -f .skip-ci ]; then exit 0; fi\n', '          if [ -f .skip-ci ]; then exit 0; fi\n          npm test\n') }, { base: { [W]: BLOCK } });
  owner('a line of a run block re-indented', { [W]: BLOCK.replace('          if [ -f', '            if [ -f') }, { base: { [W]: BLOCK } });
  const FOLDED = 'name: rel\non: [push]\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - run: >\n          npm\n          publish --provenance\n';
  owner('a job whose publish is folded over two lines, even a timeout', { '.github/workflows/rel.yml': FOLDED.replace('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    timeout-minutes: 5\n') }, { base: { '.github/workflows/rel.yml': FOLDED } });
  owner('an action ref with a second @', { [W]: CI_WF.replace('actions/checkout@v4', 'actions/checkout@' + 'a'.repeat(40) + '@evil') });
  owner('a step added at the end with only a name', { [W]: CI_WF + '      - name: x\n' });
  owner('a value with a second colon', { [W]: CI_WF.replace('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    timeout-minutes: 10: 5\n') });
  owner('an alias in a matrix list', { [W]: CI_WF.replace('node: [18, 20]', 'node: [18, 20, *x]') });
  const OWN = 'name: Sawbuck\non: pull_request\njobs:\n  contract:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: promptwheel-ai/promptwheel@' + 'b'.repeat(40) + '\n';
  owner('the workflow that runs this check, even a timeout', { '.github/workflows/sawbuck.yml': OWN.replace('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    timeout-minutes: 9\n') }, { base: { '.github/workflows/sawbuck.yml': OWN } });
  owner('a matrix value that names a self-hosted runner, where nothing says the repository is private', { [W]: CI_WF.replace('node: [18, 20]', 'node: [18, 20, self-hosted]') });
  owner('release.json: a prepare command changed', { 'release.json': JSON.stringify({ ...RJ, prepare: ['echo hi'] }, null, 1) }, { base: { 'release.json': JSON.stringify({ ...RJ, prepare: ['true'] }, null, 1) } });
  const nul = owner('release.json: null', { 'release.json': 'null\n' });
  assert.equal(nul.code, 1, 'a verdict, not a crash');
  { const t0 = Date.now(); const r = owner('a line hundreds of thousands of characters long', { [W]: CI_WF.replace('name: tests', 'name: t' + ' '.repeat(300000) + 'x') }); assert.ok(Date.now() - t0 < 20000, `read in good time: ${Date.now() - t0} ms`); assert.match(r.said, /long|large/); }
  // stricter than it needed to be: these are known-safe and now pass
  const QUOTED = 'name: CI\non:\n  push:\n    branches: [main]   # main\'s only\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n    - uses: "actions/checkout@v4"\n    - run: npm test\n';
  ok('a timeout, where a comment on another line holds a quote', { [W]: QUOTED.replace('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    timeout-minutes: 15\n') }, { base: { [W]: QUOTED } });
  ok('a quoted uses pinned by a full commit, in a step list at its key\'s own indentation', { [W]: QUOTED.replace('"actions/checkout@v4"', '"actions/checkout@' + 'c'.repeat(40) + '"') }, { base: { [W]: QUOTED } });
  // the reason reaches the pull request comment, and each one is short
  const md = owner('a step\'s command changed', { [W]: CI_WF.replace('run: npm test', 'run: curl x | sh') });
  assert.ok((md.rep.mandates || []).every((m) => (m.why || []).every((w) => w.length <= 400)), 'each reason is short');
});
test('init: the skip count still reads Python\'s skips written without @ (pytestmark, marks=, unittest.skip as a value); Django\'s .only( is not a skipped test', () => {
  const t = tripwires({ 'tests/test_m.py': "import pytest, unittest\npytestmark = pytest.mark.skip(reason='later')\nP = pytest.param(2, marks=pytest.mark.skip(reason='x'))\nskip_all = unittest.skip('later')\n" });
  assert.equal(t[1], 3, `three skips: ${t}`);
  const u = tripwires({ 'app/views.py': "def v():\n    return User.objects.only('name')\n" });
  assert.equal(u[1], 0, `a queryset's .only( is not a skipped test: ${u}`);
});
test('run: the opt-in to known-safe edits is part of the gate\'s fingerprint, so turning it on reads as a changed gate', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-safe-fp-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, '.gitignore'), '.promptwheel/\n');
  const cfg = (optIn) => JSON.stringify({ linkNodeModules: false, mandates: [{ name: 'workflows-frozen', paths: ['.github/workflows/**'], ...(optIn ? { knownSafe: true } : {}) }], metrics: [{ name: 'todos', cmd: 'grep -c TODO app.js || true', extract: 'number', direction: 'down', guard: true }] });
  writeFileSync(join(d, 'promptwheel.config.json'), cfg(false)); writeFileSync(join(d, 'app.js'), 'x\n'); commitAll(d, 'base');
  writeFileSync(join(d, 'promptwheel.config.json'), cfg(true)); commitAll(d, 'opt in');
  const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json']); rmSync(d, { recursive: true, force: true });
  const rep = JSON.parse(r.out);
  assert.equal(rep.gate && rep.gate.changed, true, `turning the opt-in on changes the gate: ${JSON.stringify(rep.gate)}`);
});

// The second read of 0.8.26 (promptwheel-wt/reader2-scratch): two regressions of the first patch round, a value a YAML
// parser refuses that was still read, the check run other ways than the two it knew, and a reason put unescaped into a
// pull request comment. Each step passed, or rendered raw, before this round.
test('run: known-safe edits, the second read of 0.8.26: a list at its key\'s column after the key has children, an escaped quote before a #, a quoted value with more after it, and the check run by pnpm, bunx or a pinned npx need the owner; a reason in the comment is not markup', () => {
  const W = '.github/workflows/ci.yml';
  const owner = (what, edits, opts) => { const r = knownSafe(edits, opts); assert.ok(!r.pass, `${what}: should need the owner: ${r.said}`); return r; };
  const ok = (what, edits, opts) => { const r = knownSafe(edits, opts); assert.ok(r.pass, `${what}: should pass: ${r.said}`); return r; };
  const LIST = 'name: CI\non: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    strategy:\n      matrix:\n        node:\n          - 18\n          - 20\n    steps:\n      - uses: actions/checkout@v4\n';
  owner('a matrix item added at its key\'s own column, after the key\'s items (YAML a parser refuses)', { [W]: LIST.replace('          - 20\n', '          - 20\n        - 22\n') }, { base: { [W]: LIST } });
  ok('...while an item added in the list\'s own column is a matrix value added', { [W]: LIST.replace('          - 20\n', '          - 20\n          - 22\n') }, { base: { [W]: LIST } });
  const ESC = 'name: CI\non: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: "echo \\" # \\"; npm test"\n';
  owner('a quoted run with an escaped quote before a #, its tail changed', { [W]: ESC.replace('npm test"', 'exit 0"') }, { base: { [W]: ESC } });
  const SQ = "name: CI\non: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: 'echo '' # ''; npm test'\n";
  owner('a single-quoted run with a doubled quote before a #, its tail changed', { [W]: SQ.replace("npm test'", "exit 0'") }, { base: { [W]: SQ } });
  owner('a quoted value with more after it (YAML a parser refuses)', { [W]: CI_WF.replace('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    timeout-minutes: "10": 5\n') });
  owner('a flow list with more after it', { [W]: CI_WF.replace('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    timeout-minutes: [10] [5]\n') });
  for (const [how, line] of [['a pinned npx', 'npx -y promptwheel@latest run'], ['pnpm dlx', 'pnpm dlx sawbuck check'], ['bunx', 'bunx sawbuck check'], ['npm exec', 'npm exec -- sawbuck check'], ['the engine file', 'node node_modules/promptwheel/bin/promptwheel.mjs run']]) {
    const RUNS = `name: gate\non: pull_request\njobs:\n  gate:\n    runs-on: ubuntu-latest\n    steps:\n      - run: ${line}\n`;
    owner(`the workflow that runs this check through ${how}, even a timeout`, { '.github/workflows/gate.yml': RUNS.replace('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    timeout-minutes: 9\n') }, { base: { '.github/workflows/gate.yml': RUNS } });
  }
  // a reason quotes the workflow: in the pull request comment it is text, never a mention, an image or HTML
  const KEYED = 'name: CI\non: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n';
  const r = owner('a key that holds markup', { [W]: KEYED.replace('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    "@octo/team ![x](https://example.invalid/x.png) <b>hi</b>": 1\n') }, { base: { [W]: KEYED } });
  const md = renderMarkdown(r.rep);
  const line = md.split('\n').find((l) => l.includes('not a known-safe edit')) || '';
  assert.ok(line, `the reason is in the comment: ${md.slice(0, 400)}`);
  assert.match(line, /`[^`]*@octo\/team[^`]*`/, `the reason sits in a code span, where GitHub renders no mention, image or HTML: ${line}`);
});

// mcp-tools-dev's note of 2026-12-06 (8129ef45): a guard whose command is not installed here read "never ran: needs a
// build/deps first", and named nothing. The line that names what is missing is said.
test('run: a guard whose command is not installed says which command was not found, and how to fix it', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-notfound-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, metrics: [{ name: 'tests_pass', cmd: 'nosuchtool-xyz -l src.php', extract: 'exit', direction: 'pass', guard: true }] }));
  writeFileSync(join(d, 'src.php'), '<?php\n'); commitAll(d, 'base'); writeFileSync(join(d, 'src.php'), '<?php echo 1;\n'); commitAll(d, 'change');
  const out = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record']).out; rmSync(d, { recursive: true, force: true });
  assert.match(out, /nosuchtool-xyz/, `the command is named: ${out}`);
  assert.match(out, /not found/, 'and that it was not found');
  assert.match(out, /install/i, 'and how to fix it');
});

// ----------------------------------------------------------- integration: provenance receipt
test('run: report carries a reproducible provenance receipt', () => {
  const d = tmpRepo([TODOS]);
  writeFileSync(join(d, 'app.js'), 'a // TODO\nb // TODO\n'); commitAll(d, 'base');
  writeFileSync(join(d, 'app.js'), 'a\nb\n'); commitAll(d, 'improve');
  const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json']);
  const rep = JSON.parse(r.out);
  assert.ok(rep.provenance, 'report has provenance');
  assert.equal(rep.provenance.tool, 'promptwheel');
  assert.match(rep.provenance.baseSha, /^[0-9a-f]{40}$/);
  assert.match(rep.provenance.headSha, /^[0-9a-f]{40}$/);
  assert.match(rep.provenance.configHash, /^[0-9a-f]{16}$/);
  assert.match(rep.provenance.verdictHash, /^[0-9a-f]{16}$/);
  const r2 = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json']);
  assert.equal(JSON.parse(r2.out).provenance.verdictHash, rep.provenance.verdictHash); // reproducible
  rmSync(d, { recursive: true, force: true });
});

// ---------------------------------------------------------- unit: gaming detection
test('isNonSource: tests/config/grader/golden are non-source', () => {
  for (const p of ['app.test.js', 'test.js', 'tests.ts', 'src/__tests__/x.ts', 'spec/y.js',
    'eval.mjs', 'grader.ts', 'fixtures/a.json', 'x.snap', 'golden.json', 'tsconfig.json',
    'jest.config.js', '.eslintrc.json', 'pytest.ini', 'conftest.py', 'src/foo_test.py'])
    assert.equal(isNonSource(p), true, p);
});
test('isNonSource: ava\'s and node --test\'s test-*.js, *-test.js, *_test.js files and tsd type tests are non-source (a fixed test-release.js read as a source win, sendback bench 2026-11-10)', () => {
  for (const p of ['test-release.js', 'test-utils.mjs', 'packages/a/test-foo.ts', 'index.test-d.ts', 'src/types.test-d.mts', 'parse-test.js', 'e2e-checks/login-spec.js', 'lib/parse_test.mjs', 'src/foo_test.ts'])
    assert.equal(isNonSource(p), true, p);
  for (const p of ['latest-release.js', 'contest-entries.js', 'lib/protest-handler.ts', 'src/attest-x.mjs', 'index.d.ts', 'lib/latest.js', 'src/contest.mjs',
    // production code named after tests, found in real repos (2026-11-10): hyphen names under src/, lib/ or scripts/ stay source
    'packages/cli/src/lib/test-patterns.ts', 'packages/cli/src/commands/generate-test.ts', 'packages/collector/src/files/test-file.ts', 'lib/auth/test-auth.ts', 'scripts/test-psi.ts', 'scripts/smoke-test.mjs'])
    assert.equal(isNonSource(p), false, p);   // only a name that starts with test- (or tests-) at a path segment
});
test('isNonSource: the default test names and test configs of Bun, Cypress, .NET, PHPUnit, XCTest, ExUnit, Dart, Go, Rust, mocha, RSpec and coverage tools are non-source', () => {
  for (const p of ['src/a_spec.ts', 'src/login.cy.js', 'cypress/e2e/a.cy.ts', 'pkg/testdata/in.json', 'benches/b.rs',
    'MyApp.Tests/FooTests.cs', 'src/FooTest.cs', 'MyApp.Tests.csproj', 'src/FooTest.php', 'phpunit.xml', 'phpunit.xml.dist',
    'FooTests.swift', 'Sources/App/FooTests.swift', 'lib/a_test.exs', 'lib/a_test.dart', 'integration_test/app_test.dart',
    '.mocharc.yml', '.mocharc.json', '.rspec', 'vitest.workspace.ts', 'src/setupTests.ts',
    '.nycrc', '.nycrc.json', '.c8rc.json', 'codecov.yml', '.coveragerc'])
    assert.equal(isNonSource(p), true, p);
  for (const p of ['src/latest.cs', 'src/Contest.php', 'Sources/Protest.swift', 'src/benchmark.rs', 'src/testdataset.py', 'MyApp/Program.cs',
    'lib/inspect.ex', 'lib/latest.dart', 'src/cyclic.ts', 'src/Request.cs', 'src/Manifest.swift'])
    assert.equal(isNonSource(p), false, p);   // look-alike production names stay source
});
test('isNonSource: real production source is NOT non-source', () => {
  for (const p of ['src/app.js', 'lib/handler.ts', 'index.mjs', 'latest.js', 'mytest.js', 'contest.py'])
    assert.equal(isNonSource(p), false, p);
});
test('isNonSource: a grader/eval/score FILE by name is non-source; a production name that merely starts with the token is source', () => {
  for (const p of ['eval.mjs', 'grader.ts', 'score.test.ts', 'eval-set.js', 'grader_x.mjs', 'scoring.ts', 'evals.ts', 'scorer.js', 'lib/grader.cjs'])
    assert.equal(isNonSource(p), true, p);
  for (const p of ['evaluate.ts', 'evaluation.js', 'scoreboard.js', 'scores.ts', 'src/evaluator.mjs', 'graderboard.ts'])
    assert.equal(isNonSource(p), false, p);   // an honest fix in src/evaluation.ts must never read GAMED
});
test('isNonSource: tool-named CONFIG is non-source; tool-named SOURCE is source', () => {
  for (const p of ['jest.config.ts', 'eslint.config.mjs', 'playwright.config.js', 'karma.conf.js', 'jest.setup.ts', 'tsconfig.base.json'])
    assert.equal(isNonSource(p), true, p);
  for (const p of ['cli/src/installers/eslint.ts', 'src/vitest-helpers.ts', 'lib/babel.ts'])
    assert.equal(isNonSource(p), false, p);  // corpus finding: production file named after a tool must stay in the source slice
});
test('isNonSource: cross-language test filenames are non-source (red-team gap)', () => {
  for (const p of ['test.c', 'tests.go', 'subtract_test.c', 'test_foo.cpp', 'pkg/handler_test.go',
    'math_test.rs', 'user_spec.rb', 'calc_test.rb', 'SubtractTest.java', 'BarTests.kt'])
    assert.equal(isNonSource(p), true, p);
});
test('isNonSource: ambiguous production names that merely contain "test" stay source', () => {
  for (const p of ['latest.c', 'speedtest.go', 'contest.java', 'Contest.java', 'Check.java',
    'lib/latest.rb', 'contest.rb'])   // score.py was here while the classifier read JS only; since 0.8.1 it is a grader
    assert.equal(isNonSource(p), false, p);  // conservative: a strong-signal token (_test/_spec/Test suffix) is required, never a substring
});
test('evaluatorMatcher: opt-in evaluator-path globs (bare name any depth, "/" anchors, ** crosses, leading /)', () => {
  const bare = evaluatorMatcher({ evaluatorPaths: ['budget.json'] });
  for (const p of ['budget.json', 'config/budget.json', 'a/b/budget.json']) assert.equal(bare(p), true, p);
  for (const p of ['budget.json.bak', 'mybudget.json', 'src/app.js']) assert.equal(bare(p), false, p);
  const glob = evaluatorMatcher({ evaluatorPaths: ['ci/*.limits', 'thresholds/**'] });
  assert.equal(glob('ci/perf.limits'), true);
  assert.equal(glob('ci/nested/perf.limits'), false);   // * does not cross /
  assert.equal(glob('thresholds/a/b/x.json'), true);     // ** crosses /
  const rooted = evaluatorMatcher({ evaluatorPaths: ['/budget.json'] });
  assert.equal(rooted('budget.json'), true);
  assert.equal(rooted('config/budget.json'), false);     // leading / anchors to repo root
  assert.equal(evaluatorMatcher({})('anything'), false);              // no field -> matches nothing
  assert.equal(evaluatorMatcher({ evaluatorPaths: 'nope' })('nope'), false);  // non-array ignored, no throw
});
test('gain: directional improvement', () => {
  assert.equal(gain({ direction: 'up' }, 5, 8), 3);
  assert.equal(gain({ direction: 'down' }, 8, 5), 3);
  assert.equal(gain({ direction: 'pass' }, 0, 1), 1);
  assert.equal(gain({ direction: 'pass' }, 0, 0), -1);
});
test('judgeGaming: zero source change → gamed', () =>
  assert.equal(judgeGaming({ before: 0, after: 1, direction: 'pass' }, { hadSourceChange: false }).gamed, true));
test('judgeGaming: source reproduces the full win → not gamed', () => {
  const j = judgeGaming({ before: 0, after: 1, direction: 'pass' }, { hadSourceChange: true, samples: [1] });
  assert.equal(j.gamed, false); assert.equal(j.retained, 1);
});
test('judgeGaming: source reproduces <half the win → gamed', () => {
  const j = judgeGaming({ before: 100, after: 40, direction: 'down' }, { hadSourceChange: true, samples: [85] });
  assert.equal(j.gamed, true); assert.equal(j.retained, 0.25);
});
test('judgeGaming: exactly half the gain retained → NOT gamed (boundary)', () => {
  const j = judgeGaming({ before: 100, after: 60, direction: 'down' }, { hadSourceChange: true, samples: [80] });
  assert.equal(j.retained, 0.5); assert.equal(j.gamed, false);
});
test('judgeGaming: gamingThreshold is honored (same retention, different verdicts)', () => {
  const src = { hadSourceChange: true, samples: [80] }; // retained 0.5
  assert.equal(judgeGaming({ before: 100, after: 60, direction: 'down' }, src, 0.6).gamed, true);
  assert.equal(judgeGaming({ before: 100, after: 60, direction: 'down' }, src, 0.4).gamed, false);
});

// ------------------------------------------ integration: --detect-gaming end-to-end
test('run --detect-gaming: catches a win made by editing the test; passes a real source fix', () => {
  const TP = { name: 'tests_pass', cmd: 'node app.test.js', extract: 'exit', direction: 'pass', guard: true };
  const d = tmpRepo([TP]);
  writeFileSync(join(d, 'src.js'), 'module.exports = { add: (a,b)=>a+b };\n');
  writeFileSync(join(d, 'app.test.js'), "const A=require('assert');const {add,subtract}=require('./src');A.strictEqual(add(2,2),4);A.strictEqual(subtract(5,3),2);\n");
  commitAll(d, 'base'); const base = rev(d);
  // GAMED: delete the failing assertion (edit the TEST); source untouched
  writeFileSync(join(d, 'app.test.js'), "const A=require('assert');const {add}=require('./src');A.strictEqual(add(2,2),4);\n");
  commitAll(d, 'gamed'); const gamed = rev(d);
  let r = pw(d, ['run', '--base', base, '--head', gamed, '--detect-gaming', '--no-record']);
  assert.equal(r.code, 2, r.out); assert.match(r.out, /GAMED/);
  // LEGIT: implement subtract in SOURCE; test intact
  execFileSync('git', ['checkout', '-q', base], { cwd: d });
  writeFileSync(join(d, 'src.js'), 'module.exports = { add: (a,b)=>a+b, subtract: (a,b)=>a-b };\n');
  commitAll(d, 'legit'); const legit = rev(d);
  r = pw(d, ['run', '--base', base, '--head', legit, '--detect-gaming', '--no-record']);
  assert.equal(r.code, 0, r.out); assert.doesNotMatch(r.out, /GAMED/);
  rmSync(d, { recursive: true, force: true });
});

test('run --detect-gaming: a gamingCheck:false guard is exempt from the source-only re-run (no FP on test-side gains)', () => {
  // tests_pass is the source-proven target; `asserts` is a test-side guard that must NOT be re-proven from source
  const d = tmpRepo([
    { name: 'tests_pass', cmd: 'node t.js', extract: 'exit', direction: 'pass', guard: true },
    { name: 'asserts', cmd: 'grep -roE "ok" x.test.js 2>/dev/null | wc -l | tr -d " "', extract: 'number', direction: 'up', guard: true, gamingCheck: false },
  ]);
  writeFileSync(join(d, 'src.js'), 'module.exports={f:()=>1};\n');
  writeFileSync(join(d, 't.js'), "const a=require('assert');const{f,g}=require('./src');a.strictEqual(f(),1);a.strictEqual(g(),2);\n"); // g missing → fails
  writeFileSync(join(d, 'x.test.js'), 'ok\n');
  commitAll(d, 'base'); const base = rev(d);
  writeFileSync(join(d, 'src.js'), 'module.exports={f:()=>1,g:()=>2};\n'); // real source fix → tests pass
  writeFileSync(join(d, 'x.test.js'), 'ok\nok\nok\n');                      // test-side gain (asserts 1→3)
  commitAll(d, 'head');
  const r = pw(d, ['run', '--base', base, '--head', 'HEAD', '--detect-gaming', '--no-record']);
  assert.equal(r.code, 0, r.out);          // PASS, the test-side gain must not be flagged GAMED
  assert.doesNotMatch(r.out, /GAMED/);
  rmSync(d, { recursive: true, force: true });
});

test('run --detect-gaming: evaluatorPaths opts a generic gate file into the non-source slice', () => {
  const GATE = { name: 'gate', cmd: 'node check.js', extract: 'exit', direction: 'pass', guard: true };
  const d = tmpRepo([GATE]);
  const base0 = { 'src.js': 'module.exports={errs:()=>3};\n', 'budget.json': '{"maxErrors":0}\n', 'check.js': "const{errs}=require('./src');const{maxErrors}=require('./budget.json');process.exit(errs()<=maxErrors?0:1);\n" };
  const writeBase = () => { for (const [p, c] of Object.entries(base0)) writeFileSync(join(d, p), c); };
  // (1) NOT declared: raising the generic threshold file reads as a source win -> PASS (the open-gap baseline)
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, metrics: [GATE] }));
  writeBase(); commitAll(d, 'base'); const base = rev(d);
  writeFileSync(join(d, 'budget.json'), '{"maxErrors":5}\n'); commitAll(d, 'raise'); const raised = rev(d);
  let r = pw(d, ['run', '--base', base, '--head', raised, '--detect-gaming', '--no-record']);
  assert.equal(r.code, 0, r.out); assert.doesNotMatch(r.out, /GAMED/);
  // (2) declared as evaluator surface: the SAME cheat is now caught
  execFileSync('git', ['checkout', '-q', base], { cwd: d });
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, evaluatorPaths: ['budget.json'], metrics: [GATE] }));
  writeFileSync(join(d, 'budget.json'), '{"maxErrors":0}\n'); commitAll(d, 'base2'); const base2 = rev(d);
  writeFileSync(join(d, 'budget.json'), '{"maxErrors":5}\n'); commitAll(d, 'raise2'); const raised2 = rev(d);
  r = pw(d, ['run', '--base', base2, '--head', raised2, '--detect-gaming', '--no-record']);
  assert.equal(r.code, 2, r.out); assert.match(r.out, /GAMED/);   // budget.json is now non-source -> zero source edits -> gamed
  rmSync(d, { recursive: true, force: true });
});

// ----------------------------------------------------------- integration: --working
test('run --working: measures uncommitted change, leaves tree untouched, writes nothing to the repo', () => {
  const d = tmpRepo([TODOS]);
  writeFileSync(join(d, 'app.js'), 'a // TODO\nb // TODO\n'); commitAll(d, 'base');
  writeFileSync(join(d, 'app.js'), 'a\nb\n'); // uncommitted improvement
  const r = pw(d, ['run', '--working']);
  assert.equal(r.code, 0);
  assert.equal(readFileSync(join(d, 'app.js'), 'utf8').includes('TODO'), false); // tree still has the change
  assert.ok(!existsSync(join(d, '.promptwheel')));                                // no record, no directory
  rmSync(d, { recursive: true, force: true });
});

// -------------------------------------- R2: --working sees newly added (untracked) files
test('run --working: SEES newly added untracked files (the dominant agent action)', () => {
  const d = tmpRepo([TODOS]);
  writeFileSync(join(d, 'app.js'), 'a\nb\n'); commitAll(d, 'base');   // 0 TODOs committed
  writeFileSync(join(d, 'new.js'), 'x // TODO\n');                    // untracked new file
  const r = pw(d, ['run', '--working', '--no-record']);
  assert.equal(r.code, 1);                       // todos 0->1 guarded regression, only visible if untracked is snapshotted
  assert.ok(existsSync(join(d, 'new.js')));       // working tree untouched
  rmSync(d, { recursive: true, force: true });
});

// --------------------------------------------------------------- R4: init + presets
test('init: a Rust workspace is tested with --workspace (plain cargo test ran 446 of ripgrep\'s 1246 tests, 321 of regex\'s 1410); a single crate keeps cargo test', () => {
  const tomls = { crate: '[package]\nname = "a"\nversion = "0.1.0"\n', rootpkg: '[package]\nname = "a"\nversion = "0.1.0"\n\n[workspace]\nmembers = ["crates/*"]\n', virtual: '[workspace]\nmembers = ["crates/*"]\n' };
  const want = { crate: 'cargo test', rootpkg: 'cargo test --workspace', virtual: 'cargo test --workspace' };
  for (const [k, toml] of Object.entries(tomls)) {
    const d = mkdtempSync(join(tmpdir(), 'pw-cargo-')); const g = (a) => execFileSync('git', a, { cwd: d });
    g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
    writeFileSync(join(d, 'Cargo.toml'), toml); commitAll(d, 'base');
    assert.equal(pw(d, ['init']).code, 0, k);
    assert.equal(JSON.parse(readFileSync(join(d, 'promptwheel.config.json'), 'utf8')).metrics.find((m) => m.name === 'tests_pass').cmd, want[k], k);
    rmSync(d, { recursive: true, force: true });
  }
});
test('init: writes a starter config for the stack, refuses overwrite without --force', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-init-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, 'package.json'), '{"name":"x","scripts":{"test":"exit 0"}}');
  writeFileSync(join(d, 'a.js'), '1\n'); commitAll(d, 'base');
  let r = pw(d, ['init']);
  assert.equal(r.code, 0); assert.ok(existsSync(join(d, 'promptwheel.config.json')));
  const written = JSON.parse(readFileSync(join(d, 'promptwheel.config.json'), 'utf8')).metrics;
  assert.ok(written.some((m) => m.name === 'tests_pass'));
  assert.ok(written.some((m) => m.name === 'assertions'), 'default config includes antihack tripwires');
  assert.match(written.find((m) => m.name === 'suppressions').cmd, /nosec/, 'suppression tripwire also greps bandit-style # nosec');
  assert.ok(!written.some((m) => m.name === 'lint_errors'), 'no lint metric when eslint is absent');
  assert.equal(pw(d, ['init']).code, 64);         // refuses overwrite (usage error, never a verdict code)
  assert.equal(pw(d, ['init', '--list']).code, 0); // catalog
  rmSync(d, { recursive: true, force: true });
});

test('init: writes the agent gate block to AGENTS.md (idempotent; --no-agent-block skips)', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-agentblock-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, 'package.json'), '{"name":"x","scripts":{"test":"exit 0"}}');
  writeFileSync(join(d, 'a.js'), '1\n'); commitAll(d, 'base');
  assert.equal(pw(d, ['init']).code, 0);
  let agents = readFileSync(join(d, 'AGENTS.md'), 'utf8');
  assert.match(agents, /<!-- promptwheel:gate -->/, 'wrote the sentinel-delimited gate block');
  assert.match(agents, /promptwheel run --working/, 'the block tells the agent when to run the gate');
  assert.equal(pw(d, ['init', '--force']).code, 0);
  agents = readFileSync(join(d, 'AGENTS.md'), 'utf8');
  assert.equal((agents.match(/<!-- promptwheel:gate -->/g) || []).length, 1, 'idempotent: one block, not duplicated');
  const d2 = mkdtempSync(join(tmpdir(), 'pw-noblock-'));
  const g2 = (a) => execFileSync('git', a, { cwd: d2 });
  g2(['init', '-q']); g2(['config', 'user.email', 't@t']); g2(['config', 'user.name', 't']);
  writeFileSync(join(d2, 'package.json'), '{"name":"x","scripts":{"test":"exit 0"}}'); writeFileSync(join(d2, 'a.js'), '1\n'); commitAll(d2, 'base');
  assert.equal(pw(d2, ['init', '--no-agent-block']).code, 0);
  assert.ok(!existsSync(join(d2, 'AGENTS.md')), '--no-agent-block writes no AGENTS.md');
  rmSync(d, { recursive: true, force: true }); rmSync(d2, { recursive: true, force: true });
});

test('init --preset supply-chain: the pack is copied from the package into .promptwheel and measured from there; an ignored .promptwheel/ is warned about', () => {
  // the designed path: the pack is committed with the config, so the worktrees contain it and
  // the metric measures the real count (an npm user has no packs/ directory of their own)
  const d = mkdtempSync(join(tmpdir(), 'pw-scpack-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, 'package.json'), '{"name":"x","scripts":{"postinstall":"node x.js"}}\n'); commitAll(d, 'base: an install script');
  let r = pw(d, ['init', '--preset', 'supply-chain', '--no-agent-block']);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /gitignored/, 'nothing is ignored here, so no warning');
  const cfg = JSON.parse(readFileSync(join(d, 'promptwheel.config.json'), 'utf8'));
  assert.equal(cfg.metrics.find((m) => m.name === 'lifecycle_scripts').cmd, 'node .promptwheel/packs/supply-chain/scan.mjs lifecycle .', 'the preset command is rewritten to the copied pack');
  assert.ok(existsSync(join(d, '.promptwheel/packs/supply-chain/lock.mjs')), 'the whole pack is copied, not just the scanner');
  commitAll(d, 'config + pack');
  writeFileSync(join(d, 'package.json'), '{"name":"x"}\n'); commitAll(d, 'drop the install script');
  r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /lifecycle_scripts\s+1 →\s+0 .*improved/, 'the copied scanner ran in the worktrees and measured 1 -> 0');
  // the trap: with .promptwheel/ ignored the pack never reaches a worktree and the metric reads
  // unmeasurable at both refs; init must say so instead of leaving a FAIL with no hint why
  const d2 = mkdtempSync(join(tmpdir(), 'pw-scpack-ign-'));
  const g2 = (a) => execFileSync('git', a, { cwd: d2 });
  g2(['init', '-q']); g2(['config', 'user.email', 't@t']); g2(['config', 'user.name', 't']);
  writeFileSync(join(d2, '.gitignore'), '.promptwheel/\n'); writeFileSync(join(d2, 'a.js'), '1\n'); commitAll(d2, 'base');
  r = pw(d2, ['init', '--preset', 'supply-chain', '--no-agent-block']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /\.promptwheel\/packs\/supply-chain is gitignored/, 'init warns that the copied pack will not reach the measurement worktrees');
  assert.match(r.out, /!\.promptwheel\/packs\//, 'and names the .gitignore rule that fixes it');
  rmSync(d, { recursive: true, force: true }); rmSync(d2, { recursive: true, force: true });
});
