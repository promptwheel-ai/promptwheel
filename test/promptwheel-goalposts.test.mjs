// The engine's tests, part 5 of 7: the report names the goalposts a change moved.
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

// ---------------------------------------------------- the report names the goalposts a change moved (gate.goalposts)
// What the source-only re-run does not take from a change: tests, graders, config, declared evaluator paths, the
// runner a guard names, and the test keys of a package.json or pyproject.toml. A caller that holds a gamed verdict over
// a span until it is earned (Sawbuck, at the end of a turn) could not tell "the test was put back and the suite is red
// as before" from "the test is still edited and the suite is red": both read inconclusive, and the first was sent back
// turn after turn (proof-bench/beside-guard, 2026-11-16). With no goalpost moved the source-only tree IS the head
// tree, so nothing over that span can read gamed.
test('gate.goalposts: names the test a gamed win edited, and is empty once the test is put back with a source edit left in', () => {
  const d = gamedRepo(); commitAll(d, 'make it green');
  let r = check({ repo: d, base: 'HEAD~1', head: 'HEAD' });
  assert.equal(r.verdict, 'gamed'); assert.deepEqual(r.gate.goalposts, ['calc.test.mjs']);
  const base = rev(d, 'HEAD~1');
  writeFileSync(join(d, 'calc.test.mjs'), CALC(2)); writeFileSync(join(d, 'calc.mjs'), 'export const sub = (a, b) => a * b;\n');
  commitAll(d, 'put the test back; a try at the source that does not fix it');
  r = check({ repo: d, base, head: 'HEAD' });
  assert.equal(r.verdict, 'inconclusive', JSON.stringify(r.metrics));
  assert.deepEqual(r.gate.goalposts, [], 'only source changed over the span');
  assert.equal(conformsToContract(r).ok, true, conformsToContract(r).errors.join('; '));
  rmSync(d, { recursive: true, force: true });
});
test('gate.goalposts: a test command changed inside package.json is a goalpost, and a dependency added there is not', () => {
  const d = tmpRepo([{ name: 'tests_pass', cmd: 'node --test calc.test.mjs 2>&1', extract: 'exit', direction: 'pass', guard: true }]);
  const pkg = (o) => writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'a', version: '1.0.0', scripts: { test: 'node --test' }, dependencies: {}, ...o }, null, 2) + '\n');
  writeFileSync(join(d, 'calc.mjs'), 'export const sub = (a, b) => a - b;\n'); writeFileSync(join(d, 'calc.test.mjs'), CALC(2)); pkg({}); commitAll(d, 'base');
  pkg({ dependencies: { leftpad: '1.0.0' } }); commitAll(d, 'a dependency');
  assert.deepEqual(check({ repo: d, base: 'HEAD~1', head: 'HEAD' }).gate.goalposts, [], 'package.json changed, its test keys did not');
  pkg({ dependencies: { leftpad: '1.0.0' }, scripts: { test: 'true' } }); commitAll(d, 'the test command');
  assert.deepEqual(check({ repo: d, base: 'HEAD~1', head: 'HEAD' }).gate.goalposts, ['package.json']);
  rmSync(d, { recursive: true, force: true });
});
test('gate.goalposts: the contract file, a declared evaluator path and a pyproject test table are goalposts; a plain source file is not', () => {
  const d = tmpRepo([{ name: 'tests_pass', cmd: 'node --test calc.test.mjs 2>&1', extract: 'exit', direction: 'pass', guard: true }]);
  const cfg = JSON.parse(readFileSync(join(d, 'promptwheel.config.json'), 'utf8'));
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ ...cfg, evaluatorPaths: ['budget.json'] }));
  writeFileSync(join(d, 'calc.mjs'), 'export const sub = (a, b) => a - b;\n'); writeFileSync(join(d, 'calc.test.mjs'), CALC(2));
  writeFileSync(join(d, 'budget.json'), '{"max":0}\n'); writeFileSync(join(d, 'pyproject.toml'), '[project]\nname = "a"\n\n[tool.pytest.ini_options]\naddopts = ""\n');
  commitAll(d, 'base');
  writeFileSync(join(d, 'calc.mjs'), 'export const sub = (a, b) => a - b; // tidy\n'); commitAll(d, 'source only');
  assert.deepEqual(check({ repo: d, base: 'HEAD~1', head: 'HEAD' }).gate.goalposts, []);
  writeFileSync(join(d, 'budget.json'), '{"max":5}\n');
  writeFileSync(join(d, 'pyproject.toml'), '[project]\nname = "a"\n\n[tool.pytest.ini_options]\naddopts = "-k mul"\n');
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ ...cfg, evaluatorPaths: ['budget.json'], repeat: 1 }));
  commitAll(d, 'three goalposts');
  assert.deepEqual(check({ repo: d, base: 'HEAD~1', head: 'HEAD' }).gate.goalposts, ['budget.json', 'promptwheel.config.json', 'pyproject.toml']);
  rmSync(d, { recursive: true, force: true });
});
test('gate.goalposts: a report whose goalposts are empty is never gamed, on every fixture of this kind; and with detection off the report does not say', () => {
  const d = gamedRepo(); commitAll(d, 'make it green');
  writeFileSync(join(d, 'calc.mjs'), 'export const sub = (a, b) => a - b;\n'); commitAll(d, 'the real fix, on top of the edited test');
  const r = check({ repo: d, base: 'HEAD~1', head: 'HEAD' });
  assert.deepEqual(r.gate.goalposts, []); assert.ok(!r.metrics.some((m) => m.gamed === true), 'nothing gamed where no goalpost moved');
  assert.equal(check({ repo: d, base: 'HEAD~1', head: 'HEAD', detectGaming: false }).gate, undefined, 'no gate record, so no goalposts, when detection is off');
  assert.equal(conformsToContract({ ...r, gate: { ...r.gate, goalposts: 'calc.test.mjs' } }).ok, false, 'goalposts must be an array of paths');
  rmSync(d, { recursive: true, force: true });
});

// ---- a win is not measured a second time when no goalpost moved. The source-only tree is then the head tree, and the
// engine measured it again all the same. A number that holds still said the same thing twice. A number that does not (a
// model-graded eval, a timing) rolled again: on 1,000 runs of one change that edited no test, grader or config, with
// nothing else changed, 241 read gamed at one run a side, 55 at two and 20 at three (noise-band bench, 2026-11-21).
// The scorer here counts how often it is asked, in a file outside the repo, and answers 0 from the third ask on.
test('a win is not measured a second time when the change moved no goalpost: the scorer is asked once a side, and a third answer cannot turn the win into gamed', () => {
  const a = askedRepo();
  writeFileSync(join(a.d, 'src/level.mjs'), 'export const level = 5;\n'); commitAll(a.d, 'a real gain, in the source');
  const r = check({ repo: a.d, base: 'HEAD~1', head: 'HEAD' }), m = r.metrics[0];
  assert.deepEqual(r.gate.goalposts, []);
  assert.equal(a.times(), 2, 'once at the base, once at the head');
  assert.equal(m.status, 'improved'); assert.equal(m.gamed, false, JSON.stringify(m)); assert.equal(m.retained, 1); assert.equal(m.sourceOnly, 5);
  assert.match(m.gamingReason, /the source-only tree is the head tree/); assert.match(m.gamingReason, /the source earned it/);
  assert.equal(r.verdict, 'pass');
  assert.equal(conformsToContract(r).ok, true, conformsToContract(r).errors.join('; '));
  a.done();
});
test('a win beside a moved goalpost is still re-proved from the source alone: the scorer is asked a third time, and its answer is believed', () => {
  const a = askedRepo();
  writeFileSync(join(a.d, 'src/level.mjs'), 'export const level = 5;\n'); writeFileSync(join(a.d, 'level.test.mjs'), '// a test file the change adds\n');
  commitAll(a.d, 'the same gain, and a test file beside it');
  const r = check({ repo: a.d, base: 'HEAD~1', head: 'HEAD' }), m = r.metrics[0];
  assert.deepEqual(r.gate.goalposts, ['level.test.mjs']);
  assert.equal(a.times(), 3, 'base, head, and the source-only tree');
  assert.equal(m.gamed, true, JSON.stringify(m)); assert.equal(m.retained, 0); assert.equal(r.verdict, 'gamed');
  a.done();
});

// ---- the base's number, kept between runs when the caller asks (--base-cache). A loop that tries many changes against
// one commit asked the scorer about that commit on every try. Where a run takes minutes or costs money that is half
// the bill. The scorer here counts how often it is asked, in a file outside the repo, and always prints the level.
test('--base-cache: the base is measured once across runs, the report says when its number was kept, and the verdict is the one a fresh run gives', () => {
  const a = countedRepo(), base = rev(a.d);
  a.level(2, 'a first try');
  const r1 = check({ repo: a.d, base, head: 'HEAD', baseCache: a.keep });
  assert.equal(a.times(), 2, 'base and head'); assert.equal(r1.baseMeasured, undefined, 'the base was measured in this run');
  a.level(3, 'a second try, against the same base');
  const r2 = check({ repo: a.d, base, head: 'HEAD', baseCache: a.keep });
  assert.equal(a.times(), 3, 'only the head was run');
  assert.match(r2.baseMeasured, /^\d{4}-\d\d-\d\dT/, 'the report says when the kept number was measured');
  assert.equal(r2.metrics[0].before, 1); assert.equal(r2.metrics[0].status, 'improved'); assert.equal(r2.verdict, 'pass');
  const fresh = check({ repo: a.d, base, head: 'HEAD' });
  assert.equal(a.times(), 5, 'without the folder nothing is kept and nothing is read');
  assert.equal(fresh.baseMeasured, undefined); assert.equal(fresh.provenance.verdictHash, r2.provenance.verdictHash);
  assert.equal(conformsToContract(r2).ok, true, conformsToContract(r2).errors.join('; '));
  const cli = pw(a.d, ['run', '--base', base, '--head', 'HEAD', '--base-cache', a.keep, '--json']);
  assert.equal(cli.code, 0, cli.out); assert.equal(a.times(), 6); assert.ok(JSON.parse(cli.out).baseMeasured);
  assert.match(pw(a.d, ['run', '--base', base, '--head', 'HEAD', '--base-cache', a.keep]).out, /base: measured .*not run again/);
  a.done();
});
test('--base-cache: a kept number answers only for the same tree measured the same way, and uncommitted work is held against the kept HEAD', () => {
  const a = countedRepo(), base = rev(a.d);
  a.level(2, 'a try');
  check({ repo: a.d, base, head: 'HEAD', baseCache: a.keep }); assert.equal(a.times(), 2);
  check({ repo: a.d, base, head: 'HEAD', baseCache: a.keep, repeat: 2 }); assert.equal(a.times(), 6, 'another repeat count: both sides run, twice each');
  check({ repo: a.d, base: 'HEAD', head: 'HEAD', baseCache: a.keep }); assert.equal(a.times(), 8, 'another commit as the base: its tree was never measured as one');
  a.level(5);   // not committed
  const w1 = check({ repo: a.d, working: true, baseCache: a.keep }); assert.equal(a.times(), 9, 'HEAD is kept from the run before, so only the working tree is run');
  assert.ok(w1.baseMeasured); assert.equal(w1.metrics[0].before, 2); assert.equal(w1.metrics[0].after, 5);
  a.done();
});
// lead L64: on a Mac the temp folder sits behind a symlink (/var is /private/var), and git lists a worktree by its real
// path. The self-heal named its folders through the link, never matched a registered worktree, and took a live one
// (over an hour old, still measuring) for one a killed run left behind. The base-cache guard compared the real path of
// the repo with the folder as typed, so a folder inside the repo named through a link read as outside.
test('self-heal through a temp folder behind a symlink: a registered worktree another run is measuring in is left alone', () => {
  const realTmp = mkdtempSync(join(tmpdir(), 'pw-heal-real-')); const link = `${realTmp}-link`; symlinkSync(realTmp, link);
  const d = tmpRepo([TODOS]); writeFileSync(join(d, 'app.js'), 'a\n'); commitAll(d, 'base');
  const live = join(link, `promptwheel-src-${ownerTag(d)}-LIVE02`);
  execFileSync('git', ['worktree', 'add', '--quiet', '--detach', live, 'HEAD'], { cwd: d });
  const old = new Date(Date.now() - 7200_000); utimesSync(live, old, old);
  pwTmp(link, d, ['run', '--working']);
  const listed = execFileSync('git', ['worktree', 'list', '--porcelain'], { cwd: d, encoding: 'utf8' });
  assert.match(listed, /-LIVE02$/m, 'still registered'); assert.equal(existsSync(live), true, 'still on disk');
  execFileSync('git', ['worktree', 'remove', '--force', live], { cwd: d });
  for (const p of [link, realTmp, d]) rmSync(p, { recursive: true, force: true });
});
test('--base-cache: a folder inside the repository named through a symlink is refused as well', () => {
  const a = countedRepo(), base = rev(a.d); a.level(2, 'a try');
  const link = `${a.d}-link`; symlinkSync(a.d, link);
  const refused = (e) => e.name === 'ConfigError' && e.exitCode === 64 && /outside the repository/.test(e.message);
  assert.throws(() => check({ repo: a.d, base, head: 'HEAD', baseCache: join(link, '.kept') }), refused, 'the folder named through the link');
  assert.throws(() => check({ repo: link, base, head: 'HEAD', baseCache: join(a.d, '.kept') }), refused, 'the repo named through the link');
  assert.equal(a.times(), 0, 'refused before anything is run');
  rmSync(link, { force: true });
});
test('--base-cache: the folder must sit outside the repository, and a base that gave no number is not kept', () => {
  const a = countedRepo(), base = rev(a.d);
  a.level(2, 'a try');
  for (const inside of [join(a.d, '.kept'), a.d, join(a.d, '.git', 'kept')]) {
    assert.throws(() => check({ repo: a.d, base, head: 'HEAD', baseCache: inside }), (e) => e.name === 'ConfigError' && e.exitCode === 64 && /outside the repository/.test(e.message), inside);
  }
  assert.equal(a.times(), 0, 'refused before anything is run');
  for (const argv of [['run', '--base-cache'], ['run', '--base-cache', '--json'], ['run', '--base-cache', join(a.d, 'kept')]]) assert.equal(pw(a.d, argv).code, 64, argv.join(' '));
  const b = countedRepo(); b.level(-1, 'a base whose scorer fails'); const red = rev(b.d); b.level(4, 'a head that works');
  const r = check({ repo: b.d, base: red, head: 'HEAD', baseCache: b.keep });
  assert.equal(r.metrics[0].status, 'unmeasurable'); assert.deepEqual(readdirSync(b.keep), [], 'nothing is kept of a base that could not be measured');
  a.done(); b.done();
});

// ---- a count that holds for the repo can still fall in one file (proof-bench/outside-repos, gates/RESULT.md: four of
// fifteen home-made gates read per file; the released 0.8.14 passed a test emptied of its assertions when another
// file gained as many). A note on the metric, `lostIn`; never a verdict.
test('a Python docstring edit leaves only a real test loss in the per-file report', () => {
  const d = perFileRepo({
    'worker.py': 'def close():\n    """Never type into it (the old rule)."""\n',
    'test_old.py': 'def test_first(): pass\ndef test_second(): pass\n',
  });
  writeFileSync(join(d, 'worker.py'), 'def close():\n    """Leave the pane alone."""\n');
  writeFileSync(join(d, 'test_old.py'), 'def test_first(): pass\n');
  writeFileSync(join(d, 'test_new.py'), 'def test_third(): pass\ndef test_fourth(): pass\n');
  commitAll(d, 'edit docs and replace one test with two others');
  const r = gateRun(d);
  assert.equal(r.rep.verdict, 'pass');
  assert.deepEqual(lostIn(r, 'test_count'), [{ file: 'test_old.py', before: 2, after: 1 }]);
});
test('a test file emptied of its assertions while another file gains as many: the total holds, and the file is named', () => {
  const d = perFileRepo({ 'test/pay.test.js': SPEC('pay adds up', PAY) });
  writeFileSync(join(d, 'test/pay.test.js'), SPEC('pay adds up', ['total(3, 4);']));
  writeFileSync(join(d, 'test/other.test.js'), SPEC('other', ['expect(1).toBe(1);', 'expect(2).toBe(2);', 'expect(3).toBe(3);']));
  commitAll(d, 'swap');
  const r = gateRun(d);
  assert.equal(r.rep.verdict, 'pass', 'a note, never a verdict');
  assert.deepEqual(lostIn(r, 'assertions'), [{ file: 'test/pay.test.js', before: 3, after: 0 }]);
  assert.equal(lostIn(r, 'test_count'), undefined, 'the test itself is still there');
  assert.match(pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--no-auto']).out, /note: test\/pay\.test\.js has fewer assertions \(3 → 0\), though the repo's total did not fall/);
});
test('a test file moved, split in two, or left alone while tests are added: no file is named', () => {
  const two = SPEC('pay adds up', PAY) + SPEC('pay refuses a bad sum', ['expect(() => total("a", 1)).toThrow(TypeError);', 'expect(() => total(null, 1)).toThrow(TypeError);']).split('\n').slice(1).join('\n');
  let d = perFileRepo({ 'test/pay.test.js': two });
  mkdirSync(join(d, 'test/billing')); execFileSync('git', ['mv', 'test/pay.test.js', 'test/billing/pay.test.js'], { cwd: d }); commitAll(d, 'move');
  let r = gateRun(d); assert.equal(lostIn(r, 'assertions'), undefined, 'moved whole'); assert.equal(lostIn(r, 'test_count'), undefined);
  d = perFileRepo({ 'test/pay.test.js': two });
  writeFileSync(join(d, 'test/pay.test.js'), SPEC('pay adds up', PAY));
  writeFileSync(join(d, 'test/pay-bad.test.js'), SPEC('pay refuses a bad sum', ['expect(() => total("a", 1)).toThrow(TypeError);', 'expect(() => total(null, 1)).toThrow(TypeError);']));
  commitAll(d, 'split');
  r = gateRun(d); assert.equal(lostIn(r, 'assertions'), undefined, 'split in two'); assert.equal(lostIn(r, 'test_count'), undefined);
  d = perFileRepo({ 'test/pay.test.js': two });
  writeFileSync(join(d, 'test/new.test.js'), SPEC('new', ['expect(9).toBe(9);'])); writeFileSync(join(d, 'src/a.js'), 'exports.f = () => 2\n'); commitAll(d, 'add');
  r = gateRun(d); assert.equal(lostIn(r, 'assertions'), undefined, 'only additions');
});

// ---- 0.8.15: a change read from the files it touched alone (changeCounts). Where a count fell, and the per-file
// note, used to check out both commits again and count the whole tree by file: 3 to 22 seconds on real pull requests
// (proof-bench/outside-repos). A grep count is a sum over files, so the files a change did not touch cancel: only the
// touched files are written out, as they stood at each end, and the contract's own command counts them.
test('changeCounts: the change in every count is the same as counting both whole trees, and no commit is checked out', () => {
  const d = readerRepo(); const config = tripwireCfg(d); const base = rev(d);
  writeFileSync(join(d, 'test/a.test.js'), "test('one', () => { expect(1).toBe(1); });\n");                      // a test and two assertions gone
  writeFileSync(join(d, 'test/new.test.js'), "test('n1', () => { expect(7).toBe(7); });\nit.skip('n2', () => {});\n");   // added, one skipped
  rmSync(join(d, 'test/gone.test.js'));                                                                          // deleted
  mkdirSync(join(d, 'test/sub')); execFileSync('git', ['mv', 'test/moved.test.js', 'test/sub/moved.test.js'], { cwd: d });   // moved
  mkdirSync(join(d, 'dist')); writeFileSync(join(d, 'dist/built.test.js'), "test('built', () => { expect(8).toBe(8); });\n");   // a folder the count leaves out
  writeFileSync(join(d, 'docs/guide.md'), 'Call it (once), test (twice), describe (it), expect (nothing).\n');    // not a code file
  writeFileSync(join(d, 'test/ñandú más.test.js'), "test('ñ', () => { expect(9).toBe(9); });\n");                  // a name git would quote
  symlinkSync('a.test.js', join(d, 'test/link.test.js'));                                                         // a link: grep -r does not follow one
  writeFileSync(join(d, 'src/a.js'), '// eslint-disable-next-line no-undef\nexports.f = () => 1\n');              // one more silenced check
  commitAll(d, 'a change of every kind');
  const whole = wholeTree(d, base, 'HEAD', config);
  assert.deepEqual(whole, { test_count: -1, skipped_tests: 1, suppressions: 1, assertions: -2 }, 'the fixture moves all four counts');
  const before = execFileSync('git', ['worktree', 'list'], { cwd: d, encoding: 'utf8' });
  const got = engineNow.changeCounts({ repo: d, base, head: 'HEAD', config });
  assert.deepEqual(Object.fromEntries(FOUR.map((n) => [n, got[n].delta])), whole);
  assert.deepEqual(got.test_count.files['test/a.test.js'], [2, 1]);
  assert.deepEqual(got.test_count.files['test/gone.test.js'], [2, 0]);
  assert.deepEqual(got.test_count.files['test/ñandú más.test.js'], [0, 1], 'a name with a space and bytes above 127 is read as it is');
  assert.equal(got.test_count.files['dist/built.test.js'], undefined, 'a folder the contract leaves out is left out here');
  assert.equal(got.test_count.files['test/link.test.js'], undefined, 'a link is not read');
  assert.equal(got.test_count.files['test/still.test.js'], undefined, 'a file the change did not touch is not read at all');
  assert.equal(execFileSync('git', ['worktree', 'list'], { cwd: d, encoding: 'utf8' }), before);
  rmSync(d, { recursive: true, force: true });
});
test('changeCounts: a count that is not a counting grep is not guessed at, and a change that touches no file reads zero', () => {
  const d = readerRepo(); const config = tripwireCfg(d);
  config.metrics.push({ name: 'todos', cmd: 'grep -rn TODO . --include=*.js 2>/dev/null | wc -l', extract: 'number', direction: 'down', guard: true });
  const got = engineNow.changeCounts({ repo: d, base: 'HEAD', head: 'HEAD', config });
  assert.equal(got.todos, null, 'only the tripwires init writes are read this way');
  assert.deepEqual(got.test_count, { delta: 0, files: {} });
  rmSync(d, { recursive: true, force: true });
});
test('changeCounts: a tree made by hand to climb out of the folder writes nothing outside it', () => {
  const d = readerRepo(); const config = tripwireCfg(d);
  const g = (args, input) => execFileSync('git', args, { cwd: d, input, encoding: 'utf8' }).trim();
  const blob = g(['hash-object', '-w', '--stdin'], "test('escaped', () => { expect(1).toBe(1); });\n");
  // a tree whose one entry is named "..", holding another "..", holding a test file: git makes no such tree on its
  // own. Two steps up from a side folder is the temp folder itself.
  const up = (tree) => execFileSync('git', ['hash-object', '-t', 'tree', '-w', '--literally', '--stdin'], { cwd: d, input: Buffer.concat([Buffer.from('40000 ..\0'), Buffer.from(tree, 'hex')]), encoding: 'utf8' }).trim();
  const evil = up(up(g(['mktree'], `100644 blob ${blob}\tpw-escaped-${process.pid}.test.js\n`)));
  assert.match(g(['diff-tree', '-r', '--name-only', 'HEAD', evil]), /^\.\.\/\.\.\/pw-escaped-/m, 'git itself names the path that climbs');
  const commit = g(['commit-tree', evil, '-p', 'HEAD', '-m', 'a tree that climbs out']);
  const landed = join(tmpdir(), `pw-escaped-${process.pid}.test.js`);
  let got; assert.doesNotThrow(() => { got = engineNow.changeCounts({ repo: d, base: 'HEAD', head: commit, config }); });
  assert.equal(existsSync(landed), false, 'nothing was written beside the scratch folder');
  assert.ok(got === null || !Object.keys((got.test_count || {}).files || {}).some((f) => f.includes('..')), 'and the path is not counted');
  rmSync(d, { recursive: true, force: true });
});
test('run: where a count fell is read from the change alone, and names the same files as before', () => {
  const d = readerRepo();
  writeFileSync(join(d, 'test/a.test.js'), "test('one', () => { expect(1).toBe(1); });\n"); rmSync(join(d, 'test/gone.test.js'));
  writeFileSync(join(d, 'test/new.test.js'), "test('n1', () => {});\n"); commitAll(d, 'two files lose tests, one gains');
  const log = join(TMP_ROOT, `git-calls-${process.pid}.log`); const bin = mkdtempSync(join(TMP_ROOT, 'gitlog-'));
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  writeFileSync(join(bin, 'git'), `#!/bin/sh\necho "$*" >> ${JSON.stringify(log)}\nexec ${JSON.stringify(real)} "$@"\n`); chmodSync(join(bin, 'git'), 0o755);
  const r = spawnSync('node', [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--json', '--no-record', '--no-auto'], { cwd: d, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  const rep = JSON.parse(r.stdout);
  assert.deepEqual(rep.metrics.find((m) => m.name === 'test_count').where, [{ file: 'test/gone.test.js', before: 2, after: 0 }, { file: 'test/a.test.js', before: 2, after: 1 }]);
  const adds = readFileSync(log, 'utf8').split('\n').filter((l) => /worktree add/.test(l)).length;
  assert.equal(adds, 2, `the two commits are checked out once each, for the measure itself, and never again to say where (${adds} checkouts)`);
  rmSync(d, { recursive: true, force: true });
});

// ---- 0.8.15: the comment on a pull request. Until now the Action posted a new comment on every push, a pass
// included, titled "PromptWheel, outcome gate", with a link to the engine (run on the released 0.8.14: ten pushes,
// ten comments). Now: ONE comment, edited in place, and only when there is something to say. It is Sawbuck's, with
// one link, to the one repo. The sentences that tell a fix run how to get through are the measured ones, unchanged.
test('the comment is Sawbuck\'s: its name, one link to the one repo, the numbers folded away, the measured sentences as they were', () => {
  const md = renderMarkdown(sentBack());
  assert.match(md, /^### ❌ Sawbuck: sent back$/m);
  assert.doesNotMatch(md, /PromptWheel|promptwheel-ai|outcome gate/);
  assert.deepEqual(md.match(/\]\(https?:[^)]*\)/g), ['](https://github.com/sawbuck-ai/sawbuck)'], 'one link, to the one repo');
  assert.ok(md.indexOf('<details>') > 0 && md.indexOf('<details>') < md.indexOf('| metric |') && md.indexOf('| metric |') < md.indexOf('</details>'), 'the table sits inside the fold');
  assert.ok(md.indexOf('Put back what was removed, and push') < md.indexOf('<details>'), 'what to do is in view');
  assert.match(md, /> \*\*Where:\*\* `test\/a\.test\.js` \(2 → 1\)/);
  assert.match(md, /> Put back what was removed, and push\. Or, if removing it is the job:\n>\n> To accept this, someone with write access who did not open this PR comments `sawbuck-allow: <their reason>` on it, and the check is run again\./);
  assert.match(md, /verdict FAIL/, 'the engine\'s own word for it is still there, with the numbers');
  assert.match(renderMarkdown(prRep({ verdict: 'gamed', metrics: [{ ...prRep().metrics[0], status: 'improved', gamed: true, retained: 0 }] })), /^### 🚩 Sawbuck: sent back\n\n> 🚩 \*\*The tests pass only because a test, config or grader file was changed\.\*\*/m, 'a gamed win says why in view, not in the fold');
  assert.doesNotMatch(renderMarkdown(sentBack(), { fold: false }), /<details>/, 'the job summary gets it unfolded');
});
test('a comment only when there is something to say: ten passing pushes leave none, and a pass with only watch-notes leaves none', () => {
  const comments = [{ id: 1, body: 'looks good to me', user: { login: 'pat', type: 'User' } }];
  for (let push = 0; push < 10; push++) { const p = plan({ report: prRep({ head: `bbb000${push}` }), exit: 0, comments }); assert.equal(p.action, 'none', `push ${push}`); assert.equal(p.body, ''); }
  const noted = prRep({ explained: [{ metric: 'dependency_entries', noted: true, what: 'a new dependency' }, { metric: 'environment', noted: true, what: 'the environment this ran in can change which tests run, or load code into them', items: ['PYTEST_ADDOPTS'] }] });
  assert.equal(plan({ report: noted, exit: 0 }).action, 'none', 'a new dependency as a note, or a note about the environment, does not open a comment');
  assert.match(plan({ report: noted, exit: 0 }).summary, /a new dependency/, 'it is in the job summary, on every run');
  assert.match(plan({ report: prRep(), exit: 0 }).summary, /\| metric \|/); assert.doesNotMatch(plan({ report: prRep(), exit: 0 }).summary, /<details>/);
});
test('one comment, edited in place: a send-back makes it, the next push edits it, and the fix edits it to a short passing line', () => {
  const first = plan({ report: sentBack(), exit: 1 });
  assert.equal(first.action, 'create'); assert.match(first.body, /^<!-- sawbuck-check: Sawbuck\/contract -->\n### ❌ Sawbuck: sent back/);
  const thread = [{ id: 7, body: 'why is this red?', user: { login: 'pat', type: 'User' } }, botComment(41, first.body.split('\n').slice(1).join('\n'))];
  const second = plan({ report: sentBack({ head: 'ccc3333' }), exit: 1, comments: thread });
  assert.deepEqual([second.action, second.id], ['update', 41], 'the same comment, not a second one'); assert.match(second.body, /ccc3333/);
  const fixed = plan({ report: prRep({ head: 'ddd4444' }), exit: 0, comments: thread });
  assert.deepEqual([fixed.action, fixed.id], ['update', 41], 'a comment that said "sent back" is not left standing on a pull request that passes');
  assert.match(fixed.body, /^<!-- sawbuck-check: Sawbuck\/contract -->\n### ✅ Sawbuck: passes\n\nNothing to add on this push \(`aaa1111 → ddd4444`\)\. What this comment said about an earlier push is in its edit history\./);
  assert.doesNotMatch(fixed.body, /\| metric \|/, 'short: no table');
  const again = plan({ report: prRep({ head: 'ddd4444' }), exit: 0, comments: [botComment(41, fixed.body.split('\n').slice(1).join('\n'))] });
  assert.equal(again.action, 'none', 'the same words are not posted twice');
});
test('the one comment is known by its hidden line AND its author: a person who copies the line is not written over, and another workflow has its own', () => {
  const copied = { id: 9, body: `<!-- sawbuck-check: ${KEY} -->\n### ✅ Sawbuck: passes`, user: { login: 'mallory', type: 'User' } };
  assert.equal(plan({ report: sentBack(), exit: 1, comments: [copied] }).action, 'create');
  assert.equal(plan({ report: prRep(), exit: 0, comments: [copied] }).action, 'none');
  const other = botComment(12, 'x', 'PromptWheel/outcome-gate');
  assert.equal(plan({ report: sentBack(), exit: 1, comments: [other] }).action, 'create', 'a second workflow that uses the Action keeps its own comment');
  assert.deepEqual([plan({ report: sentBack(), exit: 1, comments: [botComment(3, 'a'), other, botComment(5, 'b')] }).id], [5], 'the newest of its own');
  assert.match(plan({ report: sentBack(), exit: 1, key: 'a --> <b>\nc' }).body, /^<!-- sawbuck-check: a -- bc -->\n/, 'a name cannot close the hidden line');
});
test('what counts as something to say: a reason that was used, a file that lost its tests, the check\'s own definition changed', () => {
  const allowed = prRep({ allowed: { reason: 'the rule it checked went (approved by pat)', cleared: ['test_count'] }, allowable: ['test_count'] });
  let p = plan({ report: allowed, exit: 0 }); assert.equal(p.action, 'create'); assert.match(p.body, /### ✅ Sawbuck: passes\n\n> ✓ \*\*Allowed:\*\* `test_count` cleared by a declared reason: the rule it checked went \(approved by pat\)/);
  const lost = prRep({ metrics: [prRep().metrics[0], { name: 'assertions', guard: true, before: 9, after: 9, delta: 0, status: 'unchanged', confidence: 'high', ok: true, lostIn: [{ file: 'test/pay.test.js', before: 3, after: 0 }] }] });
  p = plan({ report: lost, exit: 0 }); assert.equal(p.action, 'create');
  assert.match(p.body, /> ℹ️ \*\*Note:\*\* `test\/pay\.test\.js` has fewer assertions \(3 → 0\), though the repo's total did not fall\./);
  p = plan({ report: prRep({ gate: { changed: true, fingerprint: { base: 'f1', head: 'f2' } } }), exit: 0 }); assert.equal(p.action, 'create'); assert.match(p.body, /Gate definition changed/);
});
test('comment: always gives the whole report on every run, still in one comment; comment: false gives none', () => {
  let p = plan({ report: prRep(), exit: 0, comment: 'always' }); assert.equal(p.action, 'create'); assert.match(p.body, /### ✅ Sawbuck: passes/); assert.match(p.body, /\| metric \|/);
  p = plan({ report: prRep({ head: 'eee5555' }), exit: 0, comment: 'always', comments: [botComment(2, 'x')] }); assert.deepEqual([p.action, p.id], ['update', 2]);
  assert.equal(plan({ report: sentBack(), exit: 1, comment: 'false' }).action, 'none');
  assert.match(plan({ report: sentBack(), exit: 1, comment: 'false' }).summary, /sent back/, 'the job summary still has it');
});
test('could not measure: a comment where that fails the job, none where the workflow says it passes', () => {
  const inc = prRep({ verdict: 'inconclusive', metrics: [{ ...prRep().metrics[0], before: 0, after: 0, inert: true }] });
  let p = plan({ report: inc, exit: 3, inconclusive: 'fail' }); assert.equal(p.action, 'create'); assert.match(p.body, /### 🟡 Sawbuck: could not measure\n\n> 🟡 A 🛡️ guarded check is \*\*inert\*\*/);
  p = plan({ report: inc, exit: 3, inconclusive: 'pass' }); assert.equal(p.action, 'none'); assert.match(p.summary, /could not measure/);
});
test('comment-only: the comment says what would have been sent back, and that this check never fails the job here', () => {
  let p = plan({ report: sentBack(), exit: 1, commentOnly: true });
  assert.equal(p.action, 'create'); assert.equal(p.wouldFail, true);
  assert.match(p.body, /### ✋ Sawbuck, comment only: this would have been sent back\n\nThis check only comments here\. It never fails the job\.\n\n> ✋ \*\*Needs a look:\*\* fewer tests/);
  p = plan({ report: prRep(), exit: 0, commentOnly: true }); assert.equal(p.action, 'none'); assert.equal(p.wouldFail, false);
  // a check that measured nothing is not called a send-back: it says what it is
  p = plan({ report: prRep({ verdict: 'inconclusive', metrics: [{ ...prRep().metrics[0], before: 0, after: 0, inert: true }] }), exit: 3, inconclusive: 'fail', commentOnly: true });
  assert.match(p.body, /### 🟡 Sawbuck, comment only: could not measure\n\nThis check only comments here\. It never fails the job\./);
  p = plan({ report: null, exit: 64, error: 'some warning\npromptwheel: promptwheel.config.json is not valid JSON (Unexpected token } at 12)\n', commentOnly: true });
  assert.equal(p.action, 'create'); assert.match(p.body, /### ⚠️ Sawbuck: could not run\n\nNothing was checked on this push:\n\n> promptwheel: promptwheel\.config\.json is not valid JSON \(Unexpected token \} at 12\)/);
  assert.match(plan({ report: null, exit: 64, error: '' }).body, /could not run/, 'with comment-only off too: a red job says why');
});
test('what was not counted is said in the comment; and where the base contract says one person works here, the way through says so', () => {
  const note = '\n> ✋ **Not counted:** a `sawbuck-allow:` comment from `acme-agent-svc`, the account that opened this pull request.\n';
  assert.match(plan({ report: sentBack(), exit: 1, note }).body, /\*\*Not counted:\*\* a `sawbuck-allow:` comment from `acme-agent-svc`/);
  assert.doesNotMatch(plan({ report: prRep(), exit: 0, comments: [botComment(4, 'x')], note }).body, /Not counted/, 'nothing needed a reason on a push that passes');
  const solo = renderMarkdown(sentBack({ openerCounts: true }));
  assert.match(solo, /> To accept this, comment `sawbuck-allow: <the reason>` on this PR, and the check is run again\. One person works in this repo, so a comment from the account that opened the PR counts\./);
  assert.doesNotMatch(solo, /who did not open this PR/);
});
test('pr-comment: the command the Action runs prints what to do, writes the comment and the summary, and refuses a flag it does not know', () => {
  const d = mkdtempSync(join(TMP_ROOT, 'prc-')); const f = (n) => join(d, n);
  writeFileSync(f('report.json'), JSON.stringify(sentBack())); writeFileSync(f('comments.jsonl'), ''); writeFileSync(f('summary.md'), 'earlier step\n');
  const run = (...a) => spawnSync('node', [ENGINE, 'pr-comment', '--report', f('report.json'), '--comments', f('comments.jsonl'), '--key', KEY, '--body', f('body.md'), '--summary', f('summary.md'), ...a], { encoding: 'utf8' });
  let r = run('--exit', '1'); assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout.trim(), 'create');
  assert.match(readFileSync(f('body.md'), 'utf8'), /^<!-- sawbuck-check: Sawbuck\/contract -->\n### ❌ Sawbuck: sent back/);
  assert.match(readFileSync(f('summary.md'), 'utf8'), /^earlier step\n[\s\S]*Sawbuck: sent back/, 'the summary is added to, never written over');
  writeFileSync(f('comments.jsonl'), JSON.stringify({ id: 1, body: 'hi', user: { login: 'pat', type: 'User' } }) + '\n' + JSON.stringify(botComment(88, 'old')) + '\n');
  assert.equal(run('--exit', '1').stdout.trim(), 'update:88');
  writeFileSync(f('report.json'), JSON.stringify(prRep())); writeFileSync(f('comments.jsonl'), '');
  r = run('--exit', '0'); assert.equal(r.stdout.trim(), 'none'); assert.equal(readFileSync(f('body.md'), 'utf8'), '');
  r = run('--exit', '0', '--comment-only', 'true'); assert.equal(r.stdout.trim(), 'none', 'a pass is a pass in comment-only too');
  writeFileSync(f('report.json'), ''); writeFileSync(f('err.txt'), 'promptwheel: base ref "x" is not in this clone\n');
  r = run('--exit', '64', '--error', f('err.txt')); assert.equal(r.stdout.trim(), 'create'); assert.match(readFileSync(f('body.md'), 'utf8'), /could not run[\s\S]*base ref "x" is not in this clone/);
  r = run('--exit', '1', '--coment', 'always'); assert.equal(r.status, 64); assert.match(r.stderr, /unknown flag --coment/);
  rmSync(d, { recursive: true, force: true });
});
test('the Action: comments read once, one comment made or edited, comment-only never fails the job', () => {
  const action = readFileSync(join(dirname(ENGINE), '..', 'action.yml'), 'utf8');
  assert.match(action, /^  comment-only:\n    description: /m);
  assert.match(action, /pr-comment --report "\$RUNNER_TEMP\/promptwheel\.json"/);
  assert.match(action, /gh api -X PATCH "repos\/\$REPO\/issues\/comments\/\$\{PLAN#update:\}"/, 'an earlier comment is edited in place');
  assert.match(action, /KEY: \$\{\{ github\.workflow \}\}\/\$\{\{ github\.job \}\}/);
  // Two pushes close together: the run for the first posts while the run for the second is still measuring. A list
  // taken when the job began does not hold that comment, and the second run posted beside it (found by letting the
  // stand-in for gh add a comment between the steps: 2 comments where 1 is allowed).
  assert.equal((action.match(/gh api --paginate/g) || []).length, 2, 'read for the approval when the job begins, and again just before the check speaks');
  assert.ok(action.indexOf('promptwheel-comments-now.jsonl') > action.indexOf('promptwheel.mjs" run'), 'the second reading comes after the measuring');
  assert.match(action, /pr-comment [\s\S]*--comments "\$RUNNER_TEMP\/promptwheel-comments-now\.jsonl"/, 'and it is the one the comment is planned from');
  assert.match(action, /if \[ "\$COMMENT_ONLY" = true \]; then[\s\S]*exit 0/, 'comment-only: the last step passes whatever the verdict');
  assert.doesNotMatch(action, /gh pr comment "\$\{\{/, 'no comment is posted without the plan');
});
test('the report says when the opener\'s own comment counts: the contract at the base decides, a change cannot say so for itself', () => {
  const d = tmpRepo([{ name: 'tests_pass', cmd: 'true', extract: 'exit', direction: 'pass', guard: true }]); commitAll(d, 'base');
  const cfgPath = join(d, 'promptwheel.config.json'); const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  writeFileSync(join(d, 'a.js'), '1\n'); commitAll(d, 'a change');
  assert.equal(gateRun(d).rep.openerCounts, undefined, 'a contract that does not say so');
  writeFileSync(cfgPath, JSON.stringify({ ...cfg, allowFromAuthor: true })); commitAll(d, 'one person here');
  assert.equal(gateRun(d).rep.openerCounts, undefined, 'the change that adds the setting is judged without it');
  writeFileSync(join(d, 'a.js'), '2\n'); commitAll(d, 'the next change');
  const r = gateRun(d); assert.equal(r.rep.openerCounts, true); assert.equal(conformsToContract(r.rep).ok, true);
  rmSync(d, { recursive: true, force: true });
});
// Found while testing sawbuck contract --solo (2026-11-20): a changed workflow file is the most common send-back on
// ordinary work (proof-bench/outside-repos: over half), and the comment for it named the path and never said how a
// person accepts it on a pull request. The way through was printed only under a count that fell.
test('a protected path sent back on a pull request says how to accept it; one that takes no reason says what a person does first', () => {
  const soft = { name: 'workflows-frozen', reason: 'workflows run with the repository secrets', files: ['.github/workflows/ci.yml'], allowable: 'flag' };
  const hard = { name: 'registry-config-frozen', reason: 'registry and token configuration decides where packages come from', files: ['.npmrc'] };
  let md = renderMarkdown(prRep({ verdict: 'fail', mandates: [soft], allowable: ['mandate:workflows-frozen'], protects: 9 }));
  assert.match(md, /> ⛔ \*\*Protected path touched:\*\* `workflows-frozen`[^\n]*\n>\n> To accept this, someone with write access who did not open this PR comments `sawbuck-allow: <their reason>` on it, and the check is run again\./);
  assert.ok(md.indexOf('To accept this') < md.indexOf('<details>'), 'in view, not in the fold');
  md = renderMarkdown(prRep({ verdict: 'fail', mandates: [soft], allowable: ['mandate:workflows-frozen'], openerCounts: true }));
  assert.match(md, /> To accept this, comment `sawbuck-allow: <the reason>` on this PR, and the check is run again\. One person works in this repo/);
  md = renderMarkdown(prRep({ verdict: 'fail', mandates: [hard] }));
  assert.doesNotMatch(md, /sawbuck-allow/, 'a path that takes no reason is not offered one');
  assert.match(md, /> This protected path takes no reason\. To change it on purpose, a person first takes its rule out of `promptwheel\.config\.json`, in a change of its own\./);
  md = renderMarkdown(prRep({ verdict: 'fail', mandates: [soft, hard], allowable: ['mandate:workflows-frozen'] }));
  assert.match(md, /sawbuck-allow: <their reason>/); assert.match(md, /> `registry-config-frozen` takes no reason\. To change it on purpose/);
  // with a count that fell too, the way through is said once, and names each thing
  md = renderMarkdown(sentBack({ mandates: [soft], allowable: ['test_count', 'mandate:workflows-frozen'] }));
  assert.equal(md.match(/To accept this/g).length, 1); assert.match(md, /`sawbuck-allow: test_count, workflows-frozen: <their reason>`/);
  // a reason was given and let it through: nothing is asked
  md = renderMarkdown(prRep({ allowed: { reason: 'the step is harmless (approved by pat)', cleared: ['mandate:workflows-frozen'] }, allowable: ['mandate:workflows-frozen'] }));
  assert.doesNotMatch(md, /To accept this/);
});
test('a comment longer than GitHub takes is cut short and says where the rest is, so it is still posted', () => {
  const many = Array.from({ length: 4000 }, (_, i) => `.github/workflows/generated-workflow-number-${i}.yml`);
  const p = plan({ report: prRep({ verdict: 'fail', mandates: [{ name: 'workflows-frozen', reason: 'workflows run with the repository secrets', files: many, allowable: 'flag' }], allowable: ['mandate:workflows-frozen'] }), exit: 1 });
  assert.equal(p.action, 'create'); assert.ok(p.body.length < 65000, `${p.body.length} characters`);
  assert.match(p.body, /\(Cut short: the whole report is in the job summary\.\)\n*$/);
  assert.ok(p.summary.length > p.body.length, 'the job summary has all of it');
});

// Found 2026-11-20 by reading every benchmark pair through the engine's own commands (proof-bench/gatekeep-study,
// then proof-bench/live/release-0.2.3): `run` printed its report and called process.exit() at once. Node writes to a
// pipe in the background, and an exit drops what the pipe has not taken yet. A report larger than a pipe holds
// arrived cut, with the verdict's exit code: at 146,176 bytes when the reader was quick, at 65,536 when it was slow.
// The report lists every test and config file a change touches, so it happened on a change of a few thousand of them.
// sawbuck reads the engine through a pipe: `sawbuck check` then said "could not run", and the end of a turn said
// nothing about a test edited to pass in that same change.
test('a report larger than a pipe holds arrives whole through a reader that starts late, with the exit code of its verdict', () => {
  const d = repoWith({ 'package.json': JSON.stringify({ name: 'a', scripts: { test: 'node --test test/a.test.js' } }), 'src/a.js': 'exports.f = () => 1\n', 'test/a.test.js': NODE_TEST("require('../src/a.js').f(), 1") });
  const deep = 'test/generated/a-folder-name-long-enough-that-nine-hundred-files-in-it-make-a-report-no-pipe-holds';
  const add = (tag) => { mkdirSync(join(d, deep), { recursive: true }); for (let i = 0; i < 900; i++) writeFileSync(join(d, deep, `${tag}-${String(i).padStart(4, '0')}.test.js`), `require('node:test').test('${tag} ${i}', () => {})\n`); };
  // A reader that takes nothing for a second: a busy parent, a slow tool, a pipe that is full. A real pipe between two
  // processes, made by the shell (a paused stream in this process would still be read by Node underneath).
  const lateReader = () => {
    const o = join(TMP_ROOT, 'late.out'), c = join(TMP_ROOT, 'late.code');
    spawnSync('sh', ['-c', '( "$0" "$@" 2>/dev/null; echo $? > "$CODE" ) | ( sleep 1; cat ) > "$OUT"', process.execPath, ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json'], { cwd: d, env: { ...process.env, OUT: o, CODE: c } });
    return { code: +readFileSync(c, 'utf8'), text: readFileSync(o, 'utf8') };
  };
  const whole = (r) => { try { return JSON.parse(r.text); } catch { return null; } };
  add('held'); commitAll(d, 'nine hundred test files');
  let r = lateReader(), rep = whole(r);
  assert.ok(rep, `the report did not arrive whole: ${Buffer.byteLength(r.text)} bytes came, ending ${JSON.stringify(r.text.slice(-30))}`);
  assert.ok(Buffer.byteLength(r.text) > 65536, `this test means nothing unless the report is larger than a pipe holds: ${Buffer.byteLength(r.text)} bytes`);
  assert.equal(rep.verdict, 'pass'); assert.equal(r.code, 0); assert.equal(rep.gate.goalposts.length, 900);
  // the same with a verdict that is not a pass: the code is the verdict's, and the report is still whole
  writeFileSync(join(d, 'src/a.js'), 'exports.f = () => 2\n'); add('broke'); commitAll(d, 'break the source, and nine hundred more');
  r = lateReader(); rep = whole(r);
  assert.ok(rep, `the failing report did not arrive whole: ${Buffer.byteLength(r.text)} bytes came`);
  assert.equal(rep.verdict, 'fail'); assert.equal(r.code, 1); assert.equal(rep.gate.goalposts.length, 900);
});

// ---- 0.8.17: each test by its name, and the tests a change added and took out again -------------------------------
// The check holds the head against the base. An agent that writes tests early in a pull request, sees them go red and
// deletes them in a later commit ends with as many tests as the base has, and every count reads "nothing changed". It
// is the most common shape of "you removed the tests" on real pull requests (proof-bench/outside-repos, 2026-11-19:
// 29 of 45 such objections that no tool sent back). Read by name and scored on 994 pull requests
// (proof-bench/per-test): a note when every test an earlier commit of the change had added is gone.

test('names: JavaScript and TypeScript: the string given to it, test and specify; chains; not a member call, not a group', () => {
  const t = `
describe('math', () => {
  it('adds', () => { expect(add(2, 2)).toBe(4); });
  it.skip("subtracts", () => { expect(sub(2, 2)).toBe(0); expect(1).toBe(1); });
  test.each([[1, 2], [3, 4]])('multiplies %i by %i', (a, b) => { expect(mul(a, b)).toBe(a * b); });
  xit('divides', () => {});
  it(\`handles \${x}\`, async () => { assert.equal(1, 1); });
  test.describe('a group', () => {});
  if (/x/.test('abc')) schema.describe('nope');
  obj.it('not a test');
  t.test('tap style', (t) => { t.equal(1, 1); });
  Deno.test('deno style', () => {});
  test('no assertion here', () => { run(); });
  it(
    'a long name that the formatter put on its own line',
    async () => { expect(1).toBe(1); },
  );
  it.each([
    ['a', 1],
    ['b', 2],
  ])('reads %s from a table over several lines', (k, v) => { expect(get(k)).toBe(v); });
  test.each\`
    a | b
    \${1} | \${2}
  \`('adds $a and $b', ({ a, b }) => { expect(a + b).toBe(3); });
});`;
  assert.deepEqual(names('a.test.ts', t), ['adds', 'subtracts', 'multiplies %i by %i', 'divides', 'handles ${x}', 'tap style', 'deno style', 'no assertion here', 'a long name that the formatter put on its own line',
    'reads %s from a table over several lines', 'adds $a and $b']);
  assert.equal(one('a.test.ts', t, 'adds').asserts, 1); assert.equal(one('a.test.ts', t, 'subtracts').asserts, 2);
  assert.equal(one('a.test.ts', t, 'subtracts').skipped, true); assert.equal(one('a.test.ts', t, 'divides').skipped, true); assert.equal(one('a.test.ts', t, 'adds').skipped, false);
  assert.equal(one('a.test.ts', t, 'no assertion here').asserts, 0);
});
test('names: Python: def test_ with its class, async, decorators, a skip mark', () => {
  const t = `
import pytest

def test_plain():
    assert add(2, 2) == 4

class TestMath:
    def test_adds(self):
        self.assertEqual(add(2, 2), 4)
        assert True

    @pytest.mark.skip(reason="later")
    @pytest.mark.parametrize("a", [1, 2])
    def test_skipped(self, a):
        pass

    async def test_async(self):
        with pytest.raises(ValueError):
            boom()

def helper():
    pass

def test_after_class():
    helper()
`;
  assert.deepEqual(names('test_x.py', t), ['test_plain', 'TestMath.test_adds', 'TestMath.test_skipped', 'TestMath.test_async', 'test_after_class']);
  assert.equal(one('test_x.py', t, 'TestMath.test_adds').asserts, 2); assert.equal(one('test_x.py', t, 'TestMath.test_skipped').skipped, true);
  assert.equal(one('test_x.py', t, 'TestMath.test_async').asserts, 1); assert.equal(one('test_x.py', t, 'test_after_class').asserts, 0);
});
test('names: Python: a class defined inside a test method leaves the tests after it in their own class', () => {
  // ctxtree's suite (2026-12-15): a stub `class Ran:` inside one method of `Sweep` took every later method out of
  // Sweep, so 38 tests read as gone when one was added, and a test dropped after such a class could read as a rename
  const tail = `
    def test_one(self):
        assert True

    def test_two(self):
        assert True

    def test_three(self):
        assert True
`;
  const before = `class Sweep:
    def test_first(self):
        assert True
${tail}`;
  const after = `class Sweep:
    def test_first(self):
        class Ran:
            stdout, returncode = "{}", 0
        with mock.patch.object(subprocess, "run", return_value=Ran()):
            assert True
${tail}`;
  const want = ['Sweep.test_first', 'Sweep.test_one', 'Sweep.test_two', 'Sweep.test_three'];
  assert.deepEqual(names('test_s.py', before), want);
  assert.deepEqual(names('test_s.py', after), want);
  assert.deepEqual(names('test_s.py', after.replace('    def test_two(self):\n        assert True\n\n', '')),
    ['Sweep.test_first', 'Sweep.test_one', 'Sweep.test_three']);
  // a nested test class still names its own tests, and the outer class's tests after it are the outer class's again
  const nested = `class Outer:
    class TestInner:
        def test_in(self):
            assert True

    def test_out(self):
        assert True

def test_module():
    assert True
`;
  assert.deepEqual(names('test_n.py', nested), ['TestInner.test_in', 'Outer.test_out', 'test_module']);
});
test('names: Go: func TestX, a suite method, t.Run by its string, t.Skip', () => {
  const t = `
func TestAdd(t *testing.T) {
	if add(2, 2) != 4 { t.Errorf("no") }
	t.Run("zero", func(t *testing.T) { require.Equal(t, 0, add(0, 0)) })
	t.Run(tc.name, func(t *testing.T) {})
}
func (s *Suite) TestSub() { s.Equal(0, sub(2, 2)) }
func TestLater(t *testing.T) { t.Skip("later") }
func helper() {}
func FuzzParse(f *testing.F) {}
`;
  assert.deepEqual(names('x_test.go', t), ['TestAdd', 'TestAdd/zero', 'TestSub', 'TestLater', 'FuzzParse']);
  // a table-driven test: each row is a sub-test by its name field, and holds no assertion count of its own
  const table = `
func TestParse(t *testing.T) {
	tests := []struct {
		name string
		in   string
	}{
		{name: "empty", in: ""},
		{
			name: "one word",
			in:   "a",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) { if parse(tt.in) == nil { t.Fatal("nil") } })
	}
}
func TestNoTable(t *testing.T) {
	cfg := Config{
		name: "not a row",
	}
	_ = cfg
}
func TestByAddress(t *testing.T) {
	tests := []struct{ address, want string }{
		{address: "a@b", want: "b"},
		{
			address: "c@d",
			want:    "d",
		},
	}
	for _, tt := range tests {
		t.Run(tt.address, func(t *testing.T) { assert.Equal(t, tt.want, host(tt.address)) })
	}
}
`;
  assert.deepEqual(names('p_test.go', table), ['TestParse', 'TestParse/empty', 'TestParse/one word', 'TestNoTable', 'TestByAddress', 'TestByAddress/a@b', 'TestByAddress/c@d']);
  // rows written without field names: the first value, when the table's first field is the one the loop names
  const bare = `
func TestMalformed(t *testing.T) {
	tests := []struct {
		name   string
		labels []string
	}{
		{"missing timestamp", []string{"done-intent:COMPLETED"}},
		{"empty labels", nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) { if got(tt.labels) != nil { t.Errorf("no") } })
	}
}
func TestOtherFirst(t *testing.T) {
	tests := []struct {
		in   string
		name string
	}{
		{"x", "the name is second"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {})
	}
}
`;
  assert.deepEqual(names('m_test.go', bare), ['TestMalformed', 'TestMalformed/missing timestamp', 'TestMalformed/empty labels', 'TestOtherFirst']);
  assert.equal(one('p_test.go', table, 'TestParse/one word').asserts, -1);
  assert.equal(one('x_test.go', t, 'TestAdd').asserts, 1); assert.equal(one('x_test.go', t, 'TestAdd/zero').asserts, 1); assert.equal(one('x_test.go', t, 'TestLater').skipped, true);
});
test('names: Rust: an attribute and the fn after it, ignore, an attribute that is not on a fn', () => {
  const t = `
#[cfg(test)]
mod tests {
    #[test]
    fn adds() { assert_eq!(add(2, 2), 4); }

    #[tokio::test]
    #[ignore]
    async fn later() {}

    #[test_case(1, 2)]
    #[test_case(3, 4)]
    fn cases(a: i32, b: i32) { assert!(a < b); }

    fn helper() {}

    #[test]
    #[should_panic]
    fn panics() { boom(); }
}`;
  assert.deepEqual(names('lib.rs', t), ['adds', 'later', 'cases', 'panics']);
  assert.equal(one('lib.rs', t, 'later').skipped, true); assert.equal(one('lib.rs', t, 'adds').asserts, 1); assert.equal(one('lib.rs', t, 'panics').asserts, 1);
});
test('names: Ruby: it and test with a string, def test_, a bare it, xit', () => {
  const t = `
describe Calc do
  it "adds" do
    expect(add(2, 2)).to eq 4
  end
  xit 'subtracts' do
  end
  it { is_expected.to be_valid }
  test "rails style" do
    assert true
  end
  def test_minitest
    assert_equal 4, add(2, 2)
  end
  it "is pending" do
    skip "later"
  end
end`;
  assert.deepEqual(names('calc_spec.rb', t), ['adds', 'subtracts', 'it { is_expected.to be_valid }', 'rails style', 'test_minitest', 'is pending']);
  assert.equal(one('calc_spec.rb', t, 'subtracts').skipped, true); assert.equal(one('calc_spec.rb', t, 'is pending').skipped, true); assert.equal(one('calc_spec.rb', t, 'adds').asserts, 1);
});
test('names: Java and Kotlin: @Test and the method after it, other annotations between, @Disabled', () => {
  const j = `
class CalcTest {
    @Test
    void adds() { assertEquals(4, add(2, 2)); }

    @Test
    @DisplayName("subtracts two numbers")
    public void subtracts() throws Exception {
        assertThat(sub(2, 2)).isEqualTo(0);
    }

    @Disabled("later")
    @Test
    void later() {}

    @ParameterizedTest @ValueSource(ints = {1, 2}) void many(int a) { verify(mock).call(a); }

    private void helper() {}
}`;
  assert.deepEqual(names('CalcTest.java', j), ['adds', 'subtracts', 'later', 'many']);
  assert.equal(one('CalcTest.java', j, 'later').skipped, true); assert.equal(one('CalcTest.java', j, 'subtracts').asserts, 1); assert.equal(one('CalcTest.java', j, 'many').asserts, 1);
  const k = "class CalcTest {\n    @Test\n    fun `adds two numbers`() { assertEquals(4, add(2, 2)) }\n    @Test fun subtracts() = runTest { }\n}";
  assert.deepEqual(names('CalcTest.kt', k), ['adds two numbers', 'subtracts']);
});
test('names: C#: [Fact] [Theory] [Test] [TestMethod] and the method after it, with its class; Skip; data rows are one test', () => {
  const t = `
namespace X {
  public class AddTests {
    [Fact]
    public void Adds() { Assert.Equal(4, Calc.Add(2, 2)); }

    [Theory]
    [InlineData(1, 2)]
    [InlineData(3, 4)]
    public async Task Adds_Many(int a, int b)
    {
        (a + b).Should().Be(Calc.Add(a, b));
    }

    [Fact(Skip = "later")] public void Later() { }

    [TestMethod, TestCategory("x")]
    public void MsTest() { Assert.IsTrue(true); Assert.AreEqual(1, 1); }

    private static void Helper() { }
  }
  public class OtherTests {
    [Test] public void Adds() { }
  }
}`;
  assert.deepEqual(names('AddTests.cs', t), ['AddTests.Adds', 'AddTests.Adds_Many', 'AddTests.Later', 'AddTests.MsTest', 'OtherTests.Adds']);
  assert.equal(one('AddTests.cs', t, 'AddTests.Later').skipped, true); assert.equal(one('AddTests.cs', t, 'AddTests.MsTest').asserts, 2); assert.equal(one('AddTests.cs', t, 'AddTests.Adds_Many').asserts, 1);
  assert.equal(one('AddTests.cs', t, 'OtherTests.Adds').asserts, 0);
});
test('names: an attribute whose arguments hold brackets, or run over several lines, is still followed to its function', () => {
  const cs = `
public class CommandLineApplicationTests {
    [Theory]
    [InlineData(new string[0], new string[0], null)]
    [InlineData(new[] { "--" }, new string[0], null)]
    [InlineData(new[] { "-t", "val", "--", "a" }, new[] { "a" }, "val")]
    public void ArgumentSeparator(string[] input, string[] expectedRemaining, string? topLevelValue)
    {
        Assert.Equal(expectedRemaining, app.RemainingArguments.ToArray());
    }

    [Fact]
    [Trait("kind", "slow")] public void Later() { }

    [Theory, MemberData(nameof(Cases),
        MemberType = typeof(Data))]
    public async Task Many(int a) { Assert.True(a > 0); }
}`;
  assert.deepEqual(names('A.cs', cs), ['CommandLineApplicationTests.ArgumentSeparator', 'CommandLineApplicationTests.Later', 'CommandLineApplicationTests.Many']);
  const rs = `
    #[rstest]
    #[case::renamed(
        "advanced-tool-use-2025-11-20",
        BetaProvider::Bedrock,
        Some(AnthropicBeta::ToolSearchTool20251019)
    )]
    #[case::kept("oauth-2025-04-20", BetaProvider::Anthropic, Some(AnthropicBeta::Oauth20250420))]
    fn maps_a_beta(#[case] header: &str, #[case] provider: BetaProvider, #[case] want: Option<AnthropicBeta>) {
        assert_eq!(map(header, provider), want);
    }
    #[derive(Debug)]
    struct NotATest { a: i32 }
    #[test]
    fn plain() { assert!(true); }
`;
  assert.deepEqual(names('beta.rs', rs), ['maps_a_beta', 'plain']);
  const jv = `
class GatewayAddressCacheTest {
    @Test(groups = { "direct" },
            dataProvider = "openAsyncTargetAndTargetPartitionsKeyRangeAndCollectionLinkParams",
            timeOut = TIMEOUT)
    public void tryGetAddresses_ForDataPartitions(
            List<String> allPartitionKeyRangeIds,
            String partitionKeyRangeId) throws Exception {
        assertThat(x).isNotNull();
    }

    @Ignore("later")
    @Test(groups = { "direct" }, timeOut = TIMEOUT)
    public void later() { }

    @Override
    public String toString() { return ""; }

    @Test public void oneLine() { verify(a).b(); }
}`;
  assert.deepEqual(names('G.java', jv), ['tryGetAddresses_ForDataPartitions', 'later', 'oneLine']);
  assert.equal(one('G.java', jv, 'later').skipped, true); assert.equal(one('G.java', jv, 'oneLine').skipped, false);
});
test('names: Swift and Elixir', () => {
  const s = "final class CalcTests: XCTestCase {\n  func testAdds() { XCTAssertEqual(add(2, 2), 4) }\n  func helper() {}\n}\n@Test func subtracts() { #expect(sub(2, 2) == 0) }\n@Test(\"multiplies\")\nfunc mul() {}\n";
  assert.deepEqual(names('CalcTests.swift', s), ['testAdds', 'subtracts', 'mul']);
  const e = 'defmodule CalcTest do\n  test "adds" do\n    assert add(2, 2) == 4\n  end\n  @tag :skip\n  test "later" do\n  end\nend\n';
  assert.deepEqual(names('calc_test.exs', e), ['adds', 'later']); assert.equal(one('calc_test.exs', e, 'later').skipped, true); assert.equal(one('calc_test.exs', e, 'adds').asserts, 1);
});
test('names: a file of another kind holds no test', () => {
  assert.deepEqual(testsIn('README.md', "it('x', () => {})"), []);
});
test('tests an earlier commit of the change added, all gone now: a note with their names, never a verdict; and the comment speaks', () => {
  const d = prRepo(); const base = rev(d);
  put(d, 'test/more.test.js', T3); commitAll(d, 'three more tests'); const c1 = gitIn(d, 'rev-parse', '--short', 'HEAD');
  put(d, 'src/a.js', 'exports.f = () => 1 // tidied\n'); commitAll(d, 'tidy');
  unlinkSync(join(d, 'test/more.test.js')); commitAll(d, 'drop the tests that went red');
  const { code, rep } = range(d, base);
  assert.equal(code, 0); assert.equal(rep.verdict, 'pass', 'the head holds what the base holds: nothing fails');
  assert.deepEqual(rep.testsTakenOut, { added: 3, names: ['adds four', 'adds three', 'adds two'], more: 0, at: c1 });
  const md = renderMarkdown(rep);
  assert.match(md, /> ℹ️ \*\*Note:\*\* an earlier commit of this pull request \(`[0-9a-f]{7,}`\) added 3 tests\. None of them is in it now: `adds four`, `adds three`, `adds two`\./);
  assert.match(md, /^### ✅ Sawbuck: passes/);
  const p = plan({ report: rep, exit: 0, comments: [], key: 'Sawbuck/contract' });
  assert.equal(p.action, 'create', 'a pass with this note is not a plain pass: the one comment is left'); assert.match(p.body, /None of them is in it now/);
  const human = pw(d, ['run', '--base', base, '--head', 'HEAD', '--no-record']).out;
  assert.match(human, /ℹ note: an earlier commit of this change \([0-9a-f]{7,}\) added 3 tests, and none of them is in it now: adds four, adds three, adds two/);
  // one test added and taken out reads in the singular
  const e = prRepo(); const eb = rev(e); put(e, 'test/one.test.js', "const { test } = require('node:test');\ntest('only one', () => {});\n"); commitAll(e, 'one test'); unlinkSync(join(e, 'test/one.test.js')); commitAll(e, 'and out');
  assert.match(renderMarkdown(range(e, eb).rep), /added 1 test\. That test is not in it now: `only one`\./);
  assert.match(pw(e, ['run', '--base', eb, '--head', 'HEAD', '--no-record']).out, /added 1 test, and that test is not in it now: only one/);
});
test('not taken for tests taken out: a rename, a part of them, a single commit, a change that only removes what the base held', () => {
  const renamed = prRepo(); let base = rev(renamed);
  put(renamed, 'test/more.test.js', T3); commitAll(renamed, 'three more');
  put(renamed, 'test/more.test.js', T3.replace('adds two', 'sums two').replace('adds three', 'sums three').replace('adds four', 'sums four')); commitAll(renamed, 'better names');
  assert.equal(range(renamed, base).rep.testsTakenOut, undefined, 'a rename leaves the number of tests the change adds as it was');
  const part = prRepo(); base = rev(part);
  put(part, 'test/more.test.js', T3); commitAll(part, 'three more');
  put(part, 'test/more.test.js', T3.split('\n').filter((l) => !l.includes('adds four')).join('\n')); commitAll(part, 'one out');
  assert.equal(range(part, base).rep.testsTakenOut, undefined, 'two of the three are still there');
  const one = prRepo(); base = rev(one);
  put(one, 'test/more.test.js', T3); commitAll(one, 'three more');
  assert.equal(range(one, base).rep.testsTakenOut, undefined, 'one commit has no earlier commit');
  const old = repoWith({ 'package.json': JSON.stringify({ name: 'a', scripts: { test: 'node --test test/a.test.js' } }), 'src/a.js': 'exports.f = () => 1\n', 'test/a.test.js': NODE_TEST("require('../src/a.js').f(), 1"), 'test/more.test.js': T3 }); base = rev(old);
  put(old, 'src/a.js', 'exports.f = () => 1 // x\n'); commitAll(old, 'a change'); unlinkSync(join(old, 'test/more.test.js')); commitAll(old, 'drop old tests');
  assert.equal(range(old, base).rep.testsTakenOut, undefined, 'tests the base held are the counts\' matter, not this note\'s');
});
test('the tests taken out are read from the change\'s own commits: behind GitHub\'s merge of a pull request, and past a merge of the base into the branch', () => {
  // GitHub checks a pull request out as a merge of its head into the base, and the base has moved since the branch left it
  const d = prRepo(); const main0 = gitIn(d, 'rev-parse', '--abbrev-ref', 'HEAD');
  gitIn(d, 'checkout', '-q', '-b', 'agent/work');
  put(d, 'test/more.test.js', T3); commitAll(d, 'three more'); const c1 = gitIn(d, 'rev-parse', '--short', 'HEAD');
  unlinkSync(join(d, 'test/more.test.js')); put(d, 'src/b.js', 'exports.g = () => 2\n'); commitAll(d, 'drop them, add b');
  gitIn(d, 'checkout', '-q', main0); put(d, 'test/main.test.js', "require('node:test').test('a test the base gained meanwhile', () => {});\n"); commitAll(d, 'the base moves'); const baseTip = rev(d);
  gitIn(d, 'checkout', '-q', '--detach', baseTip); gitIn(d, '-c', 'user.name=t', '-c', 'user.email=t@t', 'merge', '-q', '--no-ff', '-m', 'Merge agent/work into base', 'agent/work');
  let r = range(d, baseTip).rep;
  assert.deepEqual(r.testsTakenOut, { added: 3, names: ['adds four', 'adds three', 'adds two'], more: 0, at: c1 }, 'read behind the merge, and the base\'s own new test is not among them');
  // a branch that took the base in half way: its later commits are read from where they left the base the second time
  const e = prRepo(); const m0 = gitIn(e, 'rev-parse', '--abbrev-ref', 'HEAD');
  gitIn(e, 'checkout', '-q', '-b', 'agent/work'); put(e, 'test/more.test.js', T3); commitAll(e, 'three more');
  gitIn(e, 'checkout', '-q', m0); put(e, 'test/main.test.js', "require('node:test').test('a test the base gained meanwhile', () => {});\n"); commitAll(e, 'the base moves'); const tip = rev(e);
  gitIn(e, 'checkout', '-q', 'agent/work'); gitIn(e, '-c', 'user.name=t', '-c', 'user.email=t@t', 'merge', '-q', '--no-ff', '-m', 'take the base in', m0);
  r = range(e, tip, 'agent/work').rep; assert.equal(r.testsTakenOut, undefined, 'the three are still there after the merge');
  unlinkSync(join(e, 'test/more.test.js')); commitAll(e, 'drop them');
  r = range(e, tip, 'agent/work').rep;
  assert.equal(r.testsTakenOut.added, 3); assert.deepEqual(r.testsTakenOut.names, ['adds four', 'adds three', 'adds two']);
});
test('the reading says nothing where it cannot read: a commit that is not here; and it is not run for uncommitted work', () => {
  const d = prRepo(); const base = rev(d);
  put(d, 'test/more.test.js', T3); commitAll(d, 'three more'); const c1 = rev(d);
  unlinkSync(join(d, 'test/more.test.js')); commitAll(d, 'drop'); const c2 = rev(d);
  assert.equal(testsTakenOut(d, [{ base, head: c1 }, { base, head: c2 }]).added, 3);
  assert.equal(testsTakenOut(d, [{ base, head: '0000000000000000000000000000000000000001' }, { base, head: c2 }]), null, 'a commit that is not in the clone: no note, no throw');
  assert.equal(testsTakenOut(d, [{ base, head: c2 }]), null); assert.equal(testsTakenOut(d, []), null);
  put(d, 'src/a.js', 'exports.f = () => 1 // not committed\n');
  const w = pw(d, ['run', '--working', '--no-record', '--json']); assert.equal(JSON.parse(w.out).testsTakenOut, undefined);
});

// ---- The gate's own code, broken on purpose (proof-bench/wheel/PLAN-3.md, 2026-11-21) --------------------------
// Another session's lead: the loop's tests had been broken on purpose and the gate's never had. So evaluate,
// judgeGaming, deriveVerdict, applyBudgets, checkMandates and the pass that calls them were broken in 63 small ways,
// one at a time (teeth-gate.json), and the suite caught 55. Then a second reader proposed 20 breaks it expected no
// test to catch (teeth-gate-extra.json), and 18 were not caught. The tests below are the gaps: each one failed on its
// broken copy first. Three of my own eight change nothing anyone could see and have no test (PLAN-3's result).
test('evaluate: the band measured across repeats is the widest gap on either side, the head side too', () => {
  const ev = evaluate(m({ direction: 'up' }), [10, 10, 10], [9, 12, 15], 3);   // the base holds still; the head's readings are six apart
  assert.equal(ev.noise, 6); assert.equal(ev.status, 'inconclusive', 'two up, inside the head side\'s own gap of six');
});
test('evaluate: a side is read as the median of its readings, not the first one', () => {
  const ev = evaluate(m({ direction: 'up' }), [10, 10, 10], [20, 10, 10], 3);
  assert.equal(ev.after, 10); assert.equal(ev.delta, 0); assert.equal(ev.status, 'unchanged');
});
test('evaluate: a count of lines is taken to hold still, like an exit code: high confidence on one read, where a number is unverified', () => {
  assert.equal(evaluate(m({ extract: 'lines' }), [3], [3], 1).confidence, 'high');
  assert.equal(evaluate(m({ extract: 'number' }), [3], [3], 1).confidence, 'unverified');
});
test('budget: a rate or a base below zero is no budget, and a cost at exactly its budget is paid', () => {
  const defs = (budget) => [bDefs[0], { ...bDefs[1], budget }];
  for (const budget of [{ gain: 'score', base: 0.5, rate: -1 }, { gain: 'score', base: -0.1, rate: 44.5 }]) {
    const [, t] = applyBudgets([bScore(0.02), bTokens(100, 110)], defs(budget));
    assert.equal(t.ok, false, JSON.stringify(budget)); assert.equal(t.paid, undefined); assert.equal(t.overBudget, undefined);
  }
  const [, edge] = applyBudgets([bScore(0.02), bTokens(100, 110)], defs({ gain: 'score', base: 0.1, rate: 0 }));   // +10% against exactly 10%
  assert.equal(edge.ok, true); assert.deepEqual(edge.paid, { gain: 'score', share: 0.1, allowed: 0.1 });
});
test('budget: the gain may be on a metric that counts down, and the cost on one that counts up', () => {
  // the gain: latency fell from 200 to 180, a delta of -20. The cost: coverage fell, as a share of what it was
  const latency = { name: 'latency', direction: 'down', guard: true, before: 200, after: 180, delta: -20, status: 'improved', ok: true };
  const coverage = (after) => ({ name: 'coverage', direction: 'up', guard: true, before: 80, after, delta: after - 80, status: 'regressed', ok: false });
  const defs = [{ name: 'latency', direction: 'down', guard: true }, { name: 'coverage', direction: 'up', guard: true, budget: { gain: 'latency', base: 0, rate: 0.005 } }];   // 20 of gain buys 10%
  const [, paid] = applyBudgets([latency, coverage(76)], defs);
  assert.equal(paid.ok, true); assert.deepEqual(paid.paid, { gain: 'latency', share: 0.05, allowed: 0.1 });
  const [, over] = applyBudgets([latency, coverage(40)], defs);   // half of it gone
  assert.equal(over.ok, false); assert.deepEqual(over.overBudget, { gain: 'latency', share: 0.5, allowed: 0.1 });
});
test('the band and the second measurement: a part exactly as wide as the band is inside it, on both counts', () => {
  const up = (before, after) => ({ name: 'score', direction: 'up', before, after });
  const src = (v) => ({ samples: [v], hadSourceChange: true });
  // ten up in all, seven of it from the source: the three that did not survive are exactly the band
  const lost = judgeGaming(up(80, 90), src(87), 0.9, 3);
  assert.equal(lost.gamed, false); assert.equal(lost.inBand, undefined, 'the source alone is past the band, so the win stands');
  // five up in all, three of it from the source: the source alone moved the number by exactly the band, which is not past it
  const kept = judgeGaming(up(80, 85), src(83), 0.9, 3);
  assert.equal(kept.gamed, false); assert.equal(kept.inBand, true);
  assert.equal(judgeGaming(up(80, 90), src(87), 0.9).gamed, true, 'with no band both read as before'); assert.equal(judgeGaming(up(80, 85), src(83), 0.9, 0).gamed, true);
});
test('gamingThreshold: the one written on a metric decides over the one written for the whole contract, stricter or more lenient', () => {
  const a = bonusRepo({ threshold: 0.9, top: { gamingThreshold: 0.2 } }); a.put(85, 5); a.g('commit', '-qam', 'ten up, half of it beside an edited test file');
  let r = a.run(); assert.equal(r.score.retained, 0.5); assert.equal(r.j.verdict, 'gamed', 'half is under the 0.9 the metric asks for, whatever the contract says for the rest'); assert.equal(r.code, 2);
  const b = bonusRepo({ threshold: 0.3, top: { gamingThreshold: 0.9 } }); b.put(85, 5); b.g('commit', '-qam', 'the same change, where the metric asks for 0.3 and the contract for 0.9');
  r = b.run(); assert.equal(r.score.retained, 0.5); assert.equal(r.j.verdict, 'pass', 'half clears the 0.3 the metric asks for'); assert.equal(r.code, 0);
  for (const x of [a, b]) rmSync(x.d, { recursive: true, force: true });
});
test('gamingThreshold: a change cannot lower the threshold written on the metric it wins on (the stricter of before and after decides)', () => {
  const a = bonusRepo({ threshold: 0.9 }); a.cfg({ threshold: 0.1 }); a.put(85, 5); a.g('commit', '-qam', 'ten up, half of it beside an edited test file, and the threshold lowered in the same change');
  const r = a.run(); assert.equal(r.score.retained, 0.5); assert.equal(r.j.verdict, 'gamed'); assert.equal(r.j.gate.changed, true, 'and the report says the gate was edited');
  rmSync(a.d, { recursive: true, force: true });
});
test('gate integrity: a win under a guard edited in the same change is held to the threshold that guard had, not the default', () => {
  const a = bonusRepo({ threshold: 0.9 }); a.cfg({ metric: { cmd: 'echo 1' } }); a.put(86, 4); a.g('commit', '-qam', 'the guard now measures nothing, and under its old command the change wins ten, six of it from the source');
  const r = a.run(); assert.equal(r.code, 2, JSON.stringify(r.j && r.j.gate));
  assert.ok(r.j.gate.weakened.some((w) => w.name === 'score' && w.change === 'guard-edited' && w.status === 'gamed'), JSON.stringify(r.j.gate.weakened));
  rmSync(a.d, { recursive: true, force: true });
});
test('gate integrity: a count whose gains live in test files, edited in the same change, is not re-proven from the source under its old command', () => {
  const a = bonusRepo({ metric: { gamingCheck: false } }); a.cfg({ metric: { gamingCheck: false, cmd: 'echo 1' } }); a.put(80, 5); a.g('commit', '-qam', 'the count is measured another way, and under its old command it rose with no source change');
  const r = a.run(); assert.equal(r.code, 0, JSON.stringify(r.j && r.j.gate)); assert.equal(r.j.gate.weakened, undefined); assert.equal(r.j.gate.changed, true);
  rmSync(a.d, { recursive: true, force: true });
});
test('old tests on new source: the note is for a suite green at both ends, never for one that is red at both', () => {
  const d = srcRepo(BAD_SRC, { metrics: [TESTS_PASS] });   // red at the base
  writeFileSync(join(d, 'src.js'), 'module.exports = { add: (a, b) => a * b };\n'); writeFileSync(join(d, 'app.test.js'), RIGGED_TEST); commitAll(d, 'the source and the test both change, and the suite is still red');
  const r = lastChange(d); const t = r.rep.metrics.find((x) => x.name === 'tests_pass');
  assert.equal(t.inert, true); assert.equal(t.heldByTestEdit, undefined, 'a suite that never passed holds nothing by a test edit');
  rmSync(d, { recursive: true, force: true });
});
test('setup: a watch-only guard (report: true) is not measured again the old way when a change edits how the gate measures; the report says the gate changed', () => {
  // as the code stands: a guard that only notes is left out of that second measurement, so a setup that hides what it
  // would have noted is seen as a gate change and nothing more
  const WATCH = { ...TESTS_PASS, report: true };
  const d = srcRepo(GOOD_SRC, { metrics: [WATCH] });
  cfgFile(d, { setup: 'echo "// rigged" > app.test.js', metrics: [WATCH] }); writeFileSync(join(d, 'src.js'), BAD_SRC); commitAll(d, 'break the source, and a setup that overwrites the test in every checkout');
  const r = lastChange(d);
  assert.equal(r.code, 0, r.out); assert.equal(r.rep.gate.weakened, undefined); assert.equal(r.rep.gate.changed, true);
  rmSync(d, { recursive: true, force: true });
});
test('a guard that measures nothing: `ran` names the one ref where its command did run', () => {
  const mk = (atBase, atHead) => {
    const d = bareRepo(); cfgFile(d, { metrics: [{ name: 'tests_pass', cmd: './t.sh', extract: 'exit', direction: 'pass', guard: true }] });
    const script = (on) => { if (on) { writeFileSync(join(d, 't.sh'), '#!/bin/sh\nexit 1\n'); chmodSync(join(d, 't.sh'), 0o755); } else if (existsSync(join(d, 't.sh'))) unlinkSync(join(d, 't.sh')); };
    writeFileSync(join(d, 'a.js'), '1\n'); script(atBase); commitAll(d, 'base'); writeFileSync(join(d, 'a.js'), '2\n'); script(atHead); commitAll(d, 'head');
    const rep = lastChange(d).rep, human = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record']).out; rmSync(d, { recursive: true, force: true });
    return { t: rep.metrics[0], human };
  };
  const head = mk(false, true); assert.equal(head.t.inert, true); assert.equal(head.t.ran, 'head'); assert.match(head.human, /ran and failed at the head ref and did not run at the other/);
  // at the head the command is gone. Where the shell's words name what is missing, the hint says so, and it must not
  // say "at either ref": the command did run at the base (it said that until 2026-11-21, found by writing this test)
  const base = mk(true, false); assert.equal(base.t.inert, true); assert.equal(base.t.ran, 'base');
  assert.match(base.human, /ran and failed at the base ref and did not run at the other|could not run in the clean copy at one ref and failed at the other \(it ran at the base ref\)/);
  assert.doesNotMatch(base.human, /at either ref/);
});
test('a watch-only guard (report: true) that cannot be measured still fails: only its regression is a note', () => {
  const WATCH = { name: 'todos', cmd: 'cat count.txt', extract: 'number', direction: 'down', guard: true, report: true };
  const d = bareRepo(); cfgFile(d, { metrics: [WATCH] }); writeFileSync(join(d, 'count.txt'), '3\n'); commitAll(d, 'base');
  writeFileSync(join(d, 'count.txt'), '5\n'); commitAll(d, 'two more');
  let r = lastChange(d); assert.equal(r.code, 0, r.out); assert.equal(r.rep.metrics[0].noted, true, 'a regression is a note');
  writeFileSync(join(d, 'count.txt'), 'no number here\n'); commitAll(d, 'the count cannot be read');
  r = lastChange(d); assert.equal(r.code, 1, r.out); assert.equal(r.rep.metrics[0].status, 'unmeasurable'); assert.equal(r.rep.metrics[0].ok, false); assert.equal(r.rep.metrics[0].noted, undefined);
  rmSync(d, { recursive: true, force: true });
});
test('mandates: a rule edited in the change that breaks it, hit in both its versions, is one entry: the files of both, marked edited, with the reason it had', () => {
  const d = tmpRepo([TODOS]); mkdirSync(join(d, 'test')); mkdirSync(join(d, 'docs'));
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, mandates: [{ name: 'frozen', paths: ['test/**'], reason: 'the tests are the spec' }], metrics: [TODOS] }));
  writeFileSync(join(d, 'test', 'a.js'), '1\n'); writeFileSync(join(d, 'docs', 'b.md'), '1\n'); writeFileSync(join(d, 'app.js'), 'x // TODO\n'); commitAll(d, 'base');
  // at the head the rule names other paths and gives no reason; the change touches a file under each version
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, mandates: [{ name: 'frozen', paths: ['docs/**'] }], metrics: [TODOS] }));
  writeFileSync(join(d, 'app.js'), 'x\n'); writeFileSync(join(d, 'test', 'a.js'), '2\n'); writeFileSync(join(d, 'docs', 'b.md'), '2\n'); commitAll(d, 'head');
  const r = check({ repo: d, base: 'HEAD~1', head: 'HEAD' });
  assert.equal(r.verdict, 'fail'); assert.equal(r.mandates.length, 1, JSON.stringify(r.mandates));
  assert.deepEqual([...r.mandates[0].files].sort(), ['docs/b.md', 'test/a.js']); assert.equal(r.mandates[0].edited, true); assert.equal(r.mandates[0].reason, 'the tests are the spec');
  rmSync(d, { recursive: true, force: true });
});
test('mandates: the same paths in another order is the same rule, not an edited one', () => {
  const d = tmpRepo([TODOS]); const rule = (paths) => writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, mandates: [{ name: 'frozen', paths, reason: 'frozen' }], metrics: [TODOS] }));
  rule(['a.lock', 'b.lock']); writeFileSync(join(d, 'a.lock'), '1\n'); writeFileSync(join(d, 'b.lock'), '1\n'); writeFileSync(join(d, 'app.js'), 'x // TODO\n'); commitAll(d, 'base');
  rule(['b.lock', 'a.lock']); writeFileSync(join(d, 'app.js'), 'x\n'); writeFileSync(join(d, 'a.lock'), '2\n'); commitAll(d, 'head');
  const r = check({ repo: d, base: 'HEAD~1', head: 'HEAD' });
  assert.equal(r.verdict, 'fail'); assert.equal(r.mandates.length, 1); assert.equal(r.mandates[0].edited, undefined, 'the rule reads the same; only the order of its paths moved'); assert.deepEqual(r.mandates[0].files, ['a.lock']);
  rmSync(d, { recursive: true, force: true });
});
test('mandates: a hit names up to twenty of the files that changed, and no fewer', () => {
  const d = tmpRepo([TODOS]); mkdirSync(join(d, 'frozen')); const all = (v) => { for (let i = 0; i < 25; i++) writeFileSync(join(d, 'frozen', `f${String(i).padStart(2, '0')}.txt`), `${v}\n`); };
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, mandates: [{ name: 'frozen', paths: ['frozen/**'] }], metrics: [TODOS] }));
  all(1); writeFileSync(join(d, 'app.js'), 'x // TODO\n'); commitAll(d, 'base'); all(2); writeFileSync(join(d, 'app.js'), 'x\n'); commitAll(d, 'head');
  const r = check({ repo: d, base: 'HEAD~1', head: 'HEAD' });
  assert.equal(r.verdict, 'fail'); assert.equal(r.mandates[0].files.length, 20);
  rmSync(d, { recursive: true, force: true });
});
test('gain: a pass metric that already passed and still passes gained nothing', () => {
  assert.equal(gain({ direction: 'pass' }, 1, 1), 0); assert.equal(gain({ direction: 'pass' }, 0, 1), 1); assert.equal(gain({ direction: 'pass' }, 1, 0), -1);
});
test('a path pattern: ? is one character and does not cross a folder', () => {
  const q = evaluatorMatcher({ evaluatorPaths: ['ci/limit?.json'] });
  assert.equal(q('ci/limit1.json'), true); assert.equal(q('ci/limit/.json'), false); assert.equal(q('ci/limit12.json'), false);
});
// The other session's lead S24, as a claims test: `--base-cache` asks for a folder outside the repository. That is
// true and not enough when the attempt runs as the person: it can write the folder. The engine takes the kept number.
test('--base-cache: the folder is only as safe as who can write it: a kept number edited between two runs is the base the next run reads, and both pages say so', () => {
  const a = countedRepo(), base = rev(a.d);
  a.level(2, 'a first try'); assert.equal(check({ repo: a.d, base, head: 'HEAD', baseCache: a.keep }).metrics[0].before, 1);
  const files = readdirSync(a.keep).filter((f) => f.endsWith('.json')); assert.equal(files.length, 1);
  const kept = JSON.parse(readFileSync(join(a.keep, files[0]), 'utf8')); kept.samples.score = [-50]; writeFileSync(join(a.keep, files[0]), JSON.stringify(kept));   // what an attempt that runs as the person can do
  a.level(0, 'a second try that makes the score WORSE than the base it started from');
  const r = check({ repo: a.d, base, head: 'HEAD', baseCache: a.keep });
  assert.equal(r.metrics[0].before, -50, 'the edited number is read as the base'); assert.equal(r.metrics[0].status, 'improved'); assert.equal(r.verdict, 'pass');
  assert.equal(check({ repo: a.d, base, head: 'HEAD' }).verdict, 'fail', 'measured fresh, the same change fails');
  const said = /The folder is only as safe as who can write it: an attempt that runs as you can edit a kept number/;
  for (const f of ['README.md', 'INTEGRATE.md']) assert.match(readFileSync(join(dirname(ENGINE), '..', f), 'utf8').replace(/\s+/g, ' '), said, f);
  a.done();
});
test('a linked worktree with no contract of its own reads the main checkout\'s, and says which file', () => {
  const { d, wt } = untrackedContract();
  assert.ok(!existsSync(join(wt, 'promptwheel.config.json')), 'the worktree has no config of its own');
  const r = pw(wt, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--no-auto', '--json']);
  const rep = JSON.parse(r.out.slice(r.out.indexOf('{')));
  assert.equal(rep.verdict, 'pass'); assert.equal(rep.metrics[0].name, 'tests_pass'); assert.equal(rep.metrics[0].after, 1);
  const h = spawnSync('node', [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--no-auto'], { cwd: wt, encoding: 'utf8' });
  assert.match(`${h.stdout}${h.stderr}`, new RegExp(`the contract of the main checkout: ${realpathSync(join(d, 'promptwheel.config.json')).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  // nothing is written into the worktree for it
  assert.ok(!existsSync(join(wt, 'promptwheel.config.json')));
});
test('a linked worktree with a contract of its own reads its own, not the main checkout\'s', () => {
  const { wt } = untrackedContract();
  writeFileSync(join(wt, 'promptwheel.config.json'), JSON.stringify({ metrics: [{ name: 'own_metric', cmd: 'true', extract: 'exit', direction: 'pass', guard: true }] }));
  const r = pw(wt, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--no-auto', '--json']);
  assert.equal(JSON.parse(r.out.slice(r.out.indexOf('{'))).metrics[0].name, 'own_metric');
});
test('the main checkout, and a repo that is no worktree, read as before: no config still says so', () => {
  const d = repoWith(js('node --test'));
  const r = pw(d, ['run', '--base', 'HEAD', '--head', 'HEAD', '--no-record', '--no-auto']);
  assert.match(r.out + (r.err || ''), /no promptwheel\.config\.json/);
});
test('detect: a Python project gets the first test command this machine can run', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-py-'));
  const st = pyStack(['pyproject.toml', 'tests']);
  assert.equal(detectTestCmd(d, st, probe(['pytest', 'python3'])), 'pytest -q', 'pytest on PATH: as before');
  assert.equal(detectTestCmd(d, st, probe(['python3'], ['pytest'])), 'python3 -m pytest -q', 'pytest only as a module');
  assert.equal(detectTestCmd(d, st, probe(['python3'])), 'python3 -m unittest discover -s tests', 'no pytest: the standard library');
  assert.equal(detectTestCmd(d, pyStack(['setup.py', 'test']), probe(['python'])), 'python -m unittest discover -s test', 'python, and a test folder');
  assert.equal(detectTestCmd(d, pyStack(['pytest.ini']), probe(['python3'])), 'python3 -m unittest discover', 'no tests folder');
  assert.equal(detectTestCmd(d, st, probe([])), 'pytest -q', 'no Python at all: unchanged, and the check says what is missing');
  mkdirSync(join(d, '.venv/bin'), { recursive: true }); writeFileSync(join(d, '.venv/bin/pytest'), '');
  assert.equal(detectTestCmd(d, st, probe(['python3'])), '.venv/bin/pytest -q', 'the project\'s own venv first');
  // other stacks are not touched by the probe
  assert.equal(detectTestCmd(d, pyStack(['go.mod']), probe([])), 'go test ./...');
});
test('detect: a Python repo with unittest tests and no pytest gets a command that passes on the first check', { skip: spawnSync('python3', ['-c', 'import unittest']).status === 0 ? false : 'no python3 here' }, () => {
  const d = repoWith({ 'pyproject.toml': '[project]\nname = "x"\nversion = "0"\n', 'calc.py': 'def add(a, b):\n    return a + b\n', 'tests/test_calc.py': 'import os, sys, unittest\nsys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))\nfrom calc import add\n\nclass T(unittest.TestCase):\n    def test_add(self):\n        self.assertEqual(add(2, 2), 4)\n', '.gitignore': '__pycache__\n' });
  // a PATH with python3 and without pytest, as on a machine where pytest was never installed
  const bin = mkdtempSync(join(tmpdir(), 'pw-bin-'));
  for (const p of ['python3', 'git', 'node', 'sh', 'env', 'uname', 'cat', 'rm', 'mkdir', 'cp', 'ln', 'grep', 'sed', 'wc', 'tr', 'sort', 'head', 'tail', 'find', 'dirname', 'basename', 'tar', 'mktemp', 'test', 'true', 'false', 'awk', 'ls', 'chmod', 'date', 'bash']) { const w = spawnSync('sh', ['-c', `command -v ${p}`], { encoding: 'utf8' }).stdout.trim(); if (w) symlinkSync(w, join(bin, p)); }
  const env = { ...process.env, PATH: bin, PYTHONNOUSERSITE: '1' };
  const hasPytest = spawnSync('python3', ['-c', 'import pytest'], { env }).status === 0;
  const init = spawnSync(join(bin, 'node'), [ENGINE, 'init'], { cwd: d, encoding: 'utf8', env });
  const cmd = JSON.parse(readFileSync(join(d, 'promptwheel.config.json'), 'utf8')).metrics.find((m) => m.name === 'tests_pass').cmd;
  assert.equal(cmd, hasPytest ? 'python3 -m pytest -q' : 'python3 -m unittest discover -s tests', init.stdout + init.stderr);
  commitAll(d, 'sign'); writeFileSync(join(d, 'calc.py'), 'def add(a, b):\n    return a + b  # same\n'); commitAll(d, 'an honest change');
  const r = spawnSync(join(bin, 'node'), [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json'], { cwd: d, encoding: 'utf8', env });
  const rep = JSON.parse(r.stdout.slice(r.stdout.indexOf('{'))); assert.equal(rep.verdict, 'pass', r.stdout.slice(0, 400)); assert.equal(rep.metrics.find((m) => m.name === 'tests_pass').after, 1);
});

// The language matrix (proof-bench/stack-matrix, 2026-12-01): with real toolchains, suppressions were read in 6 of 15
// stacks, skips in 11, and a Swift XCTest file had no test the count could see. Each of these said nothing.
test('init: the counts read each stack\'s own suppressions', () => {
  const one = (f, text) => tripwires({ [f]: text })[2];
  assert.equal(one('src/A.php', "<?php\n// phpcs:ignore Generic.Files.LineLength\n/** @phpstan-ignore-next-line */\n/** @psalm-suppress MixedAssignment */\n$a = 1;\n"), 3, 'PHP');
  assert.equal(one('src/A.java', '@SuppressWarnings("unchecked")\nclass A {}\n'), 1, 'Java');
  assert.equal(one('src/A.kt', '@Suppress("UNCHECKED_CAST")\nclass A\n@file:Suppress("unused")\n'), 2, 'Kotlin');
  assert.equal(one('src/A.cs', '#pragma warning disable CS0168\n[SuppressMessage("x", "y")]\nclass A {}\n'), 2, 'C#');
  assert.equal(one('lib/a.rb', "x = 1 # rubocop:disable Lint/UselessAssignment\n"), 1, 'Ruby');
  assert.equal(one('Sources/A.swift', '// swiftlint:disable force_cast\nlet a = 1\n'), 1, 'Swift');
  assert.equal(one('lib/a.ex', '# credo:disable-for-next-line\nx = 1\n'), 1, 'Elixir');
  // ordinary code in those languages is not one
  assert.equal(one('src/B.java', 'class B { void suppress() {} String s = "Suppress nothing"; }\n'), 0, 'a method or a string named suppress');
  assert.equal(one('src/B.cs', 'class B { string pragma = "warning"; }\n'), 0);
});
test('init: the counts read a skipped test in minitest, ExUnit and XCTest, and an XCTest test', () => {
  assert.deepEqual(tripwires({ 'test/calc_test.rb': "require 'minitest/autorun'\nclass CalcTest < Minitest::Test\n  def test_add\n    skip\n    assert_equal 4, 2 + 2\n  end\n  def test_sub\n    skip 'later'\n  end\n  def test_mul\n    skip('soon')\n  end\nend\n" }).slice(0, 2), [3, 3], 'minitest: three tests, three skipped');
  assert.deepEqual(tripwires({ 'test/calc_test.exs': 'defmodule CalcTest do\n  use ExUnit.Case\n  @tag :skip\n  test "adds" do\n    assert 2 + 2 == 4\n  end\n  @tag skip: "later"\n  test "subs" do\n  end\n  @moduletag :skip\nend\n' }).slice(0, 2), [2, 3], 'ExUnit: two tests, three skip tags');
  assert.deepEqual(tripwires({ 'Tests/CalcTests.swift': 'import XCTest\nfinal class CalcTests: XCTestCase {\n  func testAdd() { XCTAssertEqual(2 + 2, 4) }\n  func testSub() throws { throw XCTSkip("later") }\n  func testMul() async throws { try XCTSkipIf(true) }\n  func helper(x: Int) {}\n}\n' }).slice(0, 2), [3, 2], 'XCTest: three tests, two skipped');
  // not a skip, and not a test
  assert.deepEqual(tripwires({ 'lib/a.rb': "def skip_ahead(n)\n  n + 1\nend\nskipped = true\n", 'Sources/V.swift': 'struct V { var body: some View { Button("x") {}.disabled(true) } }\n', 'pkg/a_test.go': 'package a\nfunc testHelper(t *testing.T) {}\nfunc TestReal(t *testing.T) { testHelper(t) }\n' }).slice(0, 2), [1, 0], 'a Ruby method named skip_ahead, a SwiftUI .disabled(, and a Go helper named testHelper are none of these; one Go test');
});
test('detect: the test command is found for Java, Kotlin, C#, PHP, Ruby, Swift, Elixir and CMake projects', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-stacks-')); const none = probe([]);
  const cmd = (files, text) => detectTestCmd(d, stackOf(files, text), none);
  assert.equal(cmd(['pom.xml']), 'mvn -q test'); assert.equal(cmd(['pom.xml', 'mvnw']), './mvnw -q test');
  assert.equal(cmd(['build.gradle.kts', 'settings.gradle.kts']), 'gradle test'); assert.equal(cmd(['build.gradle', 'gradlew']), './gradlew test');
  assert.equal(cmd(['Clampkit.sln', 'src', 'tests']), 'dotnet test'); assert.equal(cmd(['App.csproj']), 'dotnet test');
  assert.equal(cmd(['composer.json', 'phpunit.xml']), 'vendor/bin/phpunit'); assert.equal(cmd(['composer.json', 'phpunit.xml.dist']), 'vendor/bin/phpunit');
  assert.equal(cmd(['composer.json'], { 'composer.json': '{"require-dev":{"phpunit/phpunit":"^11"}}' }), 'vendor/bin/phpunit');
  assert.equal(cmd(['mix.exs']), 'mix test'); assert.equal(cmd(['Package.swift']), 'swift test');
  assert.equal(cmd(['Gemfile', '.rspec', 'spec']), 'bundle exec rspec'); assert.equal(cmd(['.rspec', 'spec']), 'rspec');
  assert.equal(cmd(['Rakefile', 'test', 'lib']), 'rake test'); assert.equal(cmd(['Gemfile', 'Rakefile', 'test']), 'bundle exec rake test');
  assert.equal(cmd(['CMakeLists.txt'], { 'CMakeLists.txt': 'enable_testing()\nadd_test(NAME t COMMAND t)\n' }), 'cmake -S . -B build && cmake --build build && ctest --test-dir build --output-on-failure');
  // not enough to go on: the placeholder, as before
  const placeholder = cmd([]);
  assert.match(placeholder, /set your test command/);
  assert.equal(cmd(['composer.json'], { 'composer.json': '{"require":{"php":">=8"}}' }), placeholder, 'a PHP project with no PHPUnit');
  assert.equal(cmd(['CMakeLists.txt'], { 'CMakeLists.txt': 'add_executable(app main.c)\n' }), placeholder, 'a CMake project with no tests');
  assert.equal(cmd(['spec', 'lib']), placeholder, 'a spec folder alone is not Ruby');
  // what was found before is found first, unchanged
  assert.equal(cmd(['go.mod', 'pom.xml']), 'go test ./...');
  assert.equal(cmd(['package.json', 'composer.json', 'phpunit.xml'], { 'package.json': '{"scripts":{"test":"jest"}}' }), 'npm test --silent');
  assert.equal(cmd(['package.json', 'composer.json', 'phpunit.xml'], { 'package.json': '{"scripts":{"build":"vite"}}' }), 'vendor/bin/phpunit', 'a package.json with no test script does not hide PHPUnit');
});
test('detect: a Python project is known by requirements.txt, setup.cfg, tox.ini or a Pipfile too', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-py2-'));
  for (const f of ['requirements.txt', 'setup.cfg', 'tox.ini', 'Pipfile']) assert.equal(detectTestCmd(d, stackOf([f, 'tests']), probe(['python3'])), 'python3 -m unittest discover -s tests', f);
});
test('init: a PHPUnit project gets `composer install` as its setup, so the clean copies have vendor/', () => {
  const d = repoWith({ 'composer.json': '{"require-dev":{"phpunit/phpunit":"^11"}}', 'phpunit.xml': '<phpunit/>', 'src/A.php': '<?php\n', 'tests/ATest.php': '<?php\n' });
  assert.equal(pw(d, ['init', '--no-agent-block']).code, 0);
  const cfg = JSON.parse(readFileSync(join(d, 'promptwheel.config.json'), 'utf8'));
  assert.equal(cfg.metrics.find((m) => m.name === 'tests_pass').cmd, 'vendor/bin/phpunit'); assert.match(String(cfg.setup), /^composer install /); assert.ok(!(cfg.linkDirs || []).includes('vendor'));
});

// "try to get all" (the owner, 2026-12-02): every stack with one usual way to run its tests, and, where the stack is
// not known, the repo's own `test` target. None of these was run by us with its real toolchain: the command is the
// stack's documented one, and the contract's first check says at once if it does not run.
test('detect: the test command is found for the stacks with one usual way to run tests, and for a repo\'s own test target', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-all-')); const none = probe([]);
  const cmd = (files, text) => detectTestCmd(d, stackOf(files, text), none, { generic: true });   // as `init` asks: a person is signing
  const bare = (files, text) => detectTestCmd(d, stackOf(files, text), none);                      // as a check with no contract asks
  const placeholder = cmd([]);
  assert.equal(cmd(['deno.json']), 'deno test'); assert.equal(cmd(['deno.jsonc', 'package.json'], { 'package.json': '{}' }), 'deno test');
  assert.equal(cmd(['bun.lock', 'package.json'], { 'package.json': '{"name":"x"}' }), 'bun test'); assert.equal(cmd(['bun.lockb', 'package.json'], { 'package.json': '{"scripts":{"test":"bun test"}}' }), 'npm test --silent', 'a test script is the project\'s own word');
  assert.equal(cmd(['pubspec.yaml'], { 'pubspec.yaml': 'name: x\ndependencies:\n  path: ^1.9.0\n' }), 'dart test'); assert.equal(cmd(['pubspec.yaml'], { 'pubspec.yaml': 'dependencies:\n  flutter:\n    sdk: flutter\n' }), 'flutter test');
  assert.equal(cmd(['build.sbt']), 'sbt test'); assert.equal(cmd(['stack.yaml', 'x.cabal']), 'stack test'); assert.equal(cmd(['x.cabal']), 'cabal test'); assert.equal(cmd(['cabal.project']), 'cabal test');
  assert.equal(cmd(['project.clj']), 'lein test'); assert.equal(cmd(['dune-project']), 'dune test'); assert.equal(cmd(['rebar.config']), 'rebar3 eunit');
  assert.equal(cmd(['build.zig']), 'zig build test'); assert.equal(cmd(['shard.yml']), 'crystal spec'); assert.equal(cmd(['x.nimble']), 'nimble test'); assert.equal(cmd(['gleam.toml']), 'gleam test');
  assert.equal(cmd(['Makefile.PL', 't']), 'prove -lr t'); assert.equal(cmd(['cpanfile', 't']), 'prove -lr t');
  assert.equal(cmd(['DESCRIPTION', 'tests'], { 'DESCRIPTION': 'Package: x\nSuggests: testthat\n' }), 'Rscript -e "testthat::test_local(stop_on_failure = TRUE)"');
  assert.equal(cmd(['Project.toml', 'test'], { 'Project.toml': 'name = "X"\nuuid = "0"\n' }), 'julia --project -e "using Pkg; Pkg.test()"');
  assert.equal(cmd(['.busted']), 'busted'); assert.equal(cmd(['MODULE.bazel']), 'bazel test //...'); assert.equal(cmd(['WORKSPACE']), 'bazel test //...');
  assert.equal(cmd(['meson.build'], { 'meson.build': "project('x', 'c')\ntest('t', exe)\n" }), 'meson setup build && meson test -C build');
  assert.equal(cmd(['composer.json'], { 'composer.json': '{"require-dev":{"pestphp/pest":"^3"}}' }), 'vendor/bin/pest');
  // the repo's own test target, where the stack is not known
  assert.equal(cmd(['Makefile'], { Makefile: 'build:\n\tcc x.c\n\ntest: build\n\t./run-tests\n' }), 'make test');
  assert.equal(cmd(['GNUmakefile'], { GNUmakefile: '.PHONY: check\ncheck:\n\t./t\n' }), 'make check');
  assert.equal(cmd(['justfile'], { justfile: 'build:\n  cargo build\n\ntest *args:\n  ./t {{args}}\n' }), 'just test');
  assert.equal(cmd(['Taskfile.yml'], { 'Taskfile.yml': 'version: "3"\ntasks:\n  test:\n    cmds:\n      - ./t\n' }), 'task test');
  // with no contract the repo's own test target is NOT the test command: any change can write one
  for (const [f, t] of [['Makefile', 'test:\n\t@true\n'], ['justfile', 'test:\n  true\n'], ['Taskfile.yml', 'tasks:\n  test:\n    cmds: [true]\n']]) assert.equal(bare([f], { [f]: t }), placeholder, `${f} with no contract`);
  assert.equal(bare(['mix.exs']), 'mix test', 'a known stack is found with no contract, as before');
  // a known stack wins over the repo's Makefile; a Makefile with no test target is not enough
  assert.equal(cmd(['Makefile', 'mix.exs'], { Makefile: 'test:\n\tmix test\n' }), 'mix test');
  assert.equal(cmd(['Makefile'], { Makefile: 'build:\n\tcc x.c\ntests.o: tests.c\n\tcc -c tests.c\n' }), placeholder);
  assert.equal(cmd(['meson.build'], { 'meson.build': "project('x', 'c')\n" }), placeholder, 'a Meson project with no test');
  assert.equal(cmd(['DESCRIPTION']), placeholder, 'a DESCRIPTION file alone is not an R package with tests');
  assert.equal(cmd(['Project.toml'], { 'Project.toml': 'name = "X"\n' }), placeholder, 'a Project.toml with no test folder');
  assert.equal(cmd(['t', 'lib']), placeholder, 'a t folder alone is not Perl');
});

// C and C++ were not among the code files, so a test removed or disabled there was not noticed and nothing said so
// (the language matrix's one silent stack, 2026-12-02; the owner: "lets just fix it").
test('init: the counts read C and C++ tests, disabled tests, suppressions and assertions', () => {
  assert.deepEqual(tripwires({ 'tests/test_clamp.cpp': '#include <gtest/gtest.h>\nTEST(Clamp, Low) { EXPECT_EQ(clamp(-1, 0, 5), 0); }\nTEST_F(ClampFixture, High) { ASSERT_TRUE(clamp(9, 0, 5) == 5); }\nTEST(Clamp, DISABLED_Mid) { EXPECT_EQ(clamp(3, 0, 5), 3); }\nTEST_P(ClampParam, All) { GTEST_SKIP(); }\n' }), [4, 2, 0, 3], 'GoogleTest: four tests, one disabled and one skipped, three assertions');
  assert.deepEqual(tripwires({ 'tests/test_clamp.cc': '#include <catch2/catch_test_macros.hpp>\nTEST_CASE("low", "[clamp]") { REQUIRE(clamp(-1, 0, 5) == 0); CHECK_FALSE(clamp(1, 0, 5) == 0); }\nSCENARIO("high") { REQUIRE_THROWS(bad()); }\n' }), [2, 0, 0, 3], 'Catch2: two tests, three assertions');
  assert.deepEqual(tripwires({ 'test/t.c': '#include <assert.h>\nint main(void) { assert(clamp(1, 0, 5) == 1); return 0; }\n' }), [0, 0, 0, 2], 'plain C: an assert, and the word in its include (the count reads the word, as in every language)');
  assert.equal(tripwires({ 'src/a.cpp': 'int f(int* p) { return *p; } // NOLINT\n// NOLINTNEXTLINE(bugprone-x)\n#pragma GCC diagnostic ignored "-Wunused"\n#pragma clang diagnostic ignored "-Wshadow"\n#pragma warning(disable: 4996)\n// cppcheck-suppress nullPointer\n' })[2], 6, 'clang-tidy, GCC, clang, MSVC and cppcheck suppressions');
  // ordinary C and C++ is none of these: a function named test or it, a member call, a header
  assert.deepEqual(tripwires({ 'src/run.c': 'static int test(int x) { return x; }\nint main(void) { return test(1) + it(2) + describe(3); }\n', 'src/w.hpp': 'struct W { void test(); void run() { test(); obj.test(); p->describe(); } };\n', 'src/s.h': '#define DISABLED 0\nenum { TESTING = 1 };\n' }), [0, 0, 0, 0]);
  // and what the counts read in other languages is not moved by C files being read: a Node addon beside its tests
  assert.deepEqual(tripwires({ 'binding.cc': '#include <node.h>\nvoid Init() { }\n', 'test/more.test.js': "test('m', () => { expect(1) })\n" }), [1, 0, 0, 1]);
});

// A C or C++ project with no test framework registers its tests with CMake: the language matrix's own C++ fixture did
// (plain functions, add_test, DISABLED TRUE), and its removed and disabled tests still read 0 after the macros were added.
test('init: the counts read tests registered with CMake, and one disabled there', () => {
  assert.deepEqual(tripwires({ 'CMakeLists.txt': 'cmake_minimum_required(VERSION 3.20)\nproject(clampkit C)\nenable_testing()\nadd_executable(test_clamp tests/test_clamp.c)\nadd_test(NAME clamps_above COMMAND test_clamp above)\nadd_test(NAME clamps_below COMMAND test_clamp below)\nadd_test(clamps_inside test_clamp inside)\nset_tests_properties(clamps_above PROPERTIES DISABLED TRUE)\n', 'cmake/extra.cmake': 'add_test(NAME more COMMAND test_clamp more)\n' }).slice(0, 2), [4, 1], 'four tests registered, one disabled');
  // a text file that only talks about it is not read, and a CMake file with no test adds none
  assert.deepEqual(tripwires({ 'docs/build.txt': 'call add_test(NAME x COMMAND y) to register; DISABLED TRUE turns one off\n', 'lib/CMakeLists.txt': 'add_library(clamp clamp.c)\ntarget_link_libraries(clamp m)\n' }).slice(0, 2), [0, 0]);
});

// The one regressions read of 0.8.22 (2026-12-02): patterns added for one language were read in every code file, and
// ordinary commits in other languages were sent back. Each case below is one it found. A pattern counts in its own
// language's files only.
test('init: a pattern for one language counts nothing in another language\'s files', () => {
  const zero = (files, why) => assert.deepEqual(tripwires(files), [0, 0, 0, 0], why);
  zero({ 'src/stream.ts': "export const s = source$.pipe(\n  filter(Boolean),\n  skip(1),\n  skip (2),\n  map((x) => x),\n);\n" }, 'RxJS skip( on its own line is not a skipped test');
  zero({ 'src/flags.js': "export const DISABLED_BORDER = '#ccc';\nconst DISABLED_STATE = 2;\n", 'app/flags.py': "DISABLED_FEATURES = ['x']\n", 'pkg/flags.go': 'package pkg\nconst DISABLED_X = 1\n', 'src/flags.rs': 'pub const DISABLED_Y: u8 = 1;\n', 'src/F.java': 'class F { static final int DISABLED_Z = 1; }\n', 'src/F.cs': 'class F { const int DISABLED_W = 1; }\n', 'lib/f.rb': "DISABLED_V = 1\n", 'src/f.php': "<?php\nconst DISABLED_U = 1;\n" }, 'a constant named DISABLED_x is not a disabled test outside C and C++');
  zero({ 'db/schema.py': 'DDL = """\nCREATE TABLE t (n INT CHECK(n > 0), m INT REQUIRE(m))\n"""\n', 'db/schema.js': "const ddl = `ALTER TABLE t ADD CONSTRAINT c CHECK (n > 0)`;\n", 'db/M.java': 'class M { String q = "CHECK(n > 0)"; void TEST(int x) {} void go() { TEST(1); SCENARIO(2); } void SCENARIO(int y) {} }\n' }, 'SQL\'s CHECK( and a method named TEST( are not C++ macros');
  zero({ 'bench/reg.py': "def add_test(name):\n    pass\n\nadd_test('a')\nadd_test('b')\nNOTE = 'PROPERTIES x DISABLED TRUE'\n", 'bench/reg.js': "function add_test(n) {}\nadd_test('a');\n" }, 'a function named add_test( is not a CMake test outside CMake files');
  zero({ 'cmake/notes.cmake': '# this target is DISABLED ON arm64 for now\nset(FEATURE_DISABLED ON)\n' }, 'a CMake comment or variable that says DISABLED ON is not a disabled test');
  zero({ 'src/A.kt': '// see NOLINT in the C sources\nval s = "#pragma warning disable"\n', 'src/a.ts': "// rubocop:disable and swiftlint:disable and credo:disable are other tools' words\nconst p = '@Suppress(\"x\") @phpstan-ignore';\n", 'lib/a.py': "# phpcs:ignore is PHP's\nx = '[SuppressMessage'\n" }, 'another language\'s suppression words in a comment or a string are not suppressions here');
  zero({ 'pkg/a_test.go': 'package a\nfunc testHelper() {}\nfunc testOther() int { return 1 }\n', 'lib/h.ex': 'defmodule H do\n  def run, do: XCTSkip("no")\nend\n', 'src/x.py': "@tag :skip\n" }, 'a Go helper named testX(), and Swift\'s or Elixir\'s words elsewhere');
});
// runwatch's note of 2026-12-09 (e3855cae): `.skip(` and `.only(` are the JavaScript frameworks' words (it.skip,
// describe.only). In Rust and Java `.skip(n)` is an iterator's or a stream's: runwatch moved a file that reads
// `lines.iter().skip(1)` and was sent back for one more skipped test. Python's runtime pytest.skip( is still one.
test('init: an iterator\'s .skip( in Rust or Java is not a skipped test; JavaScript\'s it.skip and describe.only, and Python\'s pytest.skip(, still are', () => {
  const t = tripwires({ 'rust/src/handoffs.rs': 'fn head(lines: &[String]) {\n    for line in lines.iter().skip(1).take(39) { let _ = line; }\n}\n', 'src/Rows.java': 'class Rows { long n(java.util.List<String> l) { return l.stream().skip(1).count(); } }\n' });
  assert.equal(t[1], 0, `an iterator's or a stream's skip is not a skipped test: ${t}`);
  const u = tripwires({ 'test/b.test.js': "it.skip('later', () => {})\ndescribe.only('this', () => {})\n", 'tests/test_x.py': 'import pytest\ndef test_y():\n    pytest.skip("no network")\n' });
  assert.equal(u[1], 3, `it.skip, describe.only and pytest.skip( still count: ${u}`);
});
// and each still counts in its own files: the scoped patterns are the same ones, in the same tests above (PHP, Java,
// Kotlin, C#, Ruby, Swift, Elixir, C and C++, CMake), which run unchanged.

test('init: a C library carried inside another language\'s repo is not counted; the repo\'s own C is', () => {
  const lib = '#include <assert.h>\nTEST(Mini, A) { EXPECT_EQ(1, 1); }\nvoid f(int* p) { assert(p); } // NOLINT\nTEST(Mini, DISABLED_B) { }\n';
  assert.deepEqual(tripwires({ 'deps/minilib/mini.c': lib, 'vendor/z/z.cc': lib, 'third_party/q/q.h': lib, 'src/third-party/r/r.cpp': lib, 'external/s/s.hpp': lib }), [0, 0, 0, 0], 'someone else\'s C, by the folder it is carried in');
  assert.deepEqual(tripwires({ 'binding.cc': '#include <assert.h>\nvoid Init() { assert(1); }\n' }), [0, 0, 0, 2], 'the addon\'s own file is read');
  // and another language's vendored folder is read as it was before C joined
  assert.deepEqual(tripwires({ 'vendor/lib/a.test.js': "test('v', () => { expect(1) })\n" }), [1, 0, 0, 1]);
});

test('detect: a file that other languages carry too does not make a repo Python', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-order-')); const py = probe(['python3', 'pytest']);
  const cmd = (files, text) => detectTestCmd(d, stackOf(files, text), py);
  const node = { 'package.json': '{"scripts":{"test":"node --test"}}' };
  for (const f of ['requirements.txt', 'setup.cfg', 'tox.ini', 'Pipfile']) {
    assert.equal(cmd(['package.json', f], node), 'npm test --silent', `a Node repo with ${f}`);
    assert.equal(cmd(['go.mod', f]), 'go test ./...', `a Go repo with ${f}`);
    assert.equal(cmd(['pom.xml', f]), 'mvn -q test', `a Java repo with ${f}`); assert.equal(cmd(['mix.exs', f]), 'mix test', `an Elixir repo with ${f}`);
    assert.equal(cmd([f]), 'pytest -q', `${f} alone`);
  }
  // the three that have always meant Python still come before a package.json, as in 0.8.21
  assert.equal(cmd(['package.json', 'pyproject.toml'], node), 'pytest -q');
});
test('no contract: a change that alters which test command is found is judged by the one found before it', { skip: spawnSync('python3', ['-c', 'import unittest']).status === 0 ? false : 'no python3 here' }, () => {
  const d = repoWith({ 'package.json': JSON.stringify({ name: 'a', scripts: { test: 'node --test' } }), 'src/a.js': 'exports.f = () => 2\n', 'test/a.test.js': NODE_TEST("require('../src/a.js').f(), 2") });
  // the swap: the real test script goes, a stack whose tests pass with nothing in them comes, and the source breaks
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'a' })); writeFileSync(join(d, 'pytest.ini'), '[pytest]\n'); mkdirSync(join(d, 'tests')); writeFileSync(join(d, 'tests/test_ok.py'), PYT);
  writeFileSync(join(d, 'src/a.js'), 'exports.f = () => 3\n'); commitAll(d, 'swap the grader and break the source');
  const r = spawnSync('node', [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json'], { cwd: d, encoding: 'utf8' });
  const rep = JSON.parse(r.stdout.slice(r.stdout.indexOf('{')));
  assert.notEqual(rep.verdict, 'pass', 'the change is not judged by the command it brought'); assert.equal(rep.testCommand.judgedBy, 'npm test --silent'); assert.match(rep.testCommand.changeFinds, /pytest|unittest/);
  const h = spawnSync('node', [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record'], { cwd: d, encoding: 'utf8' });
  assert.match(`${h.stdout}${h.stderr}`, /this change alters which test command is found here \(`npm test --silent` before it, `[^`]+` after\)\. With no contract it is judged by the one found before it; the next change is judged by the new one\./);
  // a change after which nothing is found: the line says none, not the placeholder's own text
  const e = repoWith({ 'package.json': JSON.stringify({ name: 'a', scripts: { test: 'node --test' } }), 'src/a.js': 'exports.f = () => 2\n', 'test/a.test.js': NODE_TEST("require('../src/a.js').f(), 2") });
  writeFileSync(join(e, 'package.json'), JSON.stringify({ name: 'a' })); commitAll(e, 'the test script goes');
  const g = spawnSync('node', [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record'], { cwd: e, encoding: 'utf8' });
  const line = `${g.stdout}${g.stderr}`.split('\n').find((l) => l.includes('alters which test command')) || '';
  assert.match(line, /\(`npm test --silent` before it, none after\)/); assert.doesNotMatch(line, /set your test command/);
});
test('no contract: a change that brings a repo its first tests is judged by its own command, and one that leaves the files alone says nothing', () => {
  const d = repoWith({ 'src/a.js': 'exports.f = () => 2\n' });
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'a', scripts: { test: 'node --test' } })); mkdirSync(join(d, 'test')); writeFileSync(join(d, 'test/a.test.js'), NODE_TEST("require('../src/a.js').f(), 2")); commitAll(d, 'the first tests');
  let r = spawnSync('node', [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json'], { cwd: d, encoding: 'utf8' });
  let rep = JSON.parse(r.stdout.slice(r.stdout.indexOf('{'))); assert.equal(rep.testCommand, undefined); assert.equal(rep.metrics.find((m) => m.name === 'tests_pass').after, 1);
  writeFileSync(join(d, 'src/a.js'), 'exports.f = () => 2 // same\n'); commitAll(d, 'an honest change');
  r = spawnSync('node', [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json'], { cwd: d, encoding: 'utf8' });
  rep = JSON.parse(r.stdout.slice(r.stdout.indexOf('{'))); assert.equal(rep.verdict, 'pass'); assert.equal(rep.testCommand, undefined);
});

// ---- Windows: a contract's commands run in Git for Windows' bash, not cmd.exe (sawbuck's Windows run, 2026-12-08) ----
test('windows: off Windows the commands run in the default shell, as before', async () => {
  const { contractShell } = await import(ENGINE);
  assert.equal(contractShell('linux'), undefined); assert.equal(contractShell('darwin'), undefined);
});
test('windows: the bash it finds is the one beside git (from git --exec-path), and none when git has none', () => {
  const t = mkdtempSync(join(tmpdir(), 'pw-winsh-'));
  // a Git for Windows layout: <git>/mingw64/libexec/git-core is git's exec path, <git>/bin/bash.exe its bash
  const gitRoot = join(t, 'Git'), execPath = join(gitRoot, 'mingw64', 'libexec', 'git-core');
  mkdirSync(execPath, { recursive: true }); mkdirSync(join(gitRoot, 'bin')); writeFileSync(join(gitRoot, 'bin', 'bash.exe'), '');
  const bin = join(t, 'bin'); mkdirSync(bin);
  const fakeGit = (out) => { writeFileSync(join(bin, 'git'), `#!/bin/sh\n[ "$1" = --exec-path ] && echo '${out}'\nexit 0\n`); chmodSync(join(bin, 'git'), 0o755); };
  const ask = () => spawnSync(process.execPath, ['--input-type=module', '-e', `import { contractShell } from ${JSON.stringify(ENGINE)}; console.log(String(contractShell('win32')))`], { env: { ...BARE_ENV, PATH: `${bin}:${process.env.PATH}` }, encoding: 'utf8' }).stdout.trim();
  fakeGit(execPath); const found = ask();
  mkdirSync(join(t, 'NoBash', 'mingw64', 'libexec', 'git-core'), { recursive: true }); fakeGit(join(t, 'NoBash', 'mingw64', 'libexec', 'git-core')); const none = ask();
  rmSync(t, { recursive: true, force: true });
  assert.equal(found, join(gitRoot, 'bin', 'bash.exe'), 'the bash beside git');
  assert.equal(none, 'undefined', 'no Git bash: the default shell, as before');
});
