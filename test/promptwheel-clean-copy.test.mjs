// The engine's tests, part 7 of 7: a guard that fails in the clean copy says why; a guard stopped at its time limit.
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
import { TIME_LIMIT, stoppedSaid } from '../bin/promptwheel.mjs';

// ---------------------------------------------------------------- 0.8.28: a guard that fails in the clean copy says why
// site-review's note of 2026-12-11 (32c6ce68): one repo's check read "ran and failed before and after this change" on
// every pull request for months while its suite passed. Finding out why took about ten CI rounds, because nothing in a
// run showed what the command had printed, which folders the clean copy lacked, or which contract had been read.

test('0.8.28: a guard that ran and failed at both refs shows the last 20 lines it printed: in the terminal, in --json (output) and in the step\'s log, and never in the comment or the summary', () => {
  const { d, put } = repo28({ linkNodeModules: false, metrics: [SUITE28] });
  put('suite.js', FAILS28); put('a.js', '1\n'); commitAll(d, 'base'); put('a.js', '2\n'); commitAll(d, 'head');
  const human = run28(d), json = run28(d, '--json'); rmSync(d, { recursive: true, force: true });
  assert.equal(human.code, 3, human.out);
  assert.match(human.out, /"tests_pass" ran and failed before and after this change/);
  assert.match(human.out, /"tests_pass", the last 20 lines it printed at the head ref:\n +\| line 13\n/);
  assert.match(human.out, /\n +\| AssertionError: the client is a mock\n/, 'the colour codes are taken out');
  assert.doesNotMatch(human.out, /\| line 12\n|\u001b\[31m/);
  const rep = JSON.parse(json.out), m = rep.metrics[0];
  assert.equal(m.output.at, 'head'); assert.equal(m.output.lines.length, 20);
  assert.equal(m.output.lines[0], 'line 13'); assert.equal(m.output.lines[19], 'AssertionError: the client is a mock');
  assert.ok(m.output.lines[18].length <= 300 && m.output.lines[18].endsWith('…'), 'a long line is cut');
  assert.equal(conformsToContract(rep).ok, true);
  assert.equal(conformsToContract({ ...rep, metrics: [{ ...m, output: { at: 'head', lines: 'line 13' } }] }).ok, false, 'output.lines is a list of lines');
  for (const inconclusive of [undefined, 'pass']) {
    const plan = planOf28({ report: rep, exit: 3, inconclusive });
    assert.match(plan.log, /"tests_pass", the last 20 lines it printed at the head ref:\n +\| line 13\n/, `inconclusive: ${inconclusive}`);
    assert.match(plan.log, /\| AssertionError: the client is a mock/);
    for (const part of ['body', 'summary']) assert.doesNotMatch(plan[part], /the client is a mock|line 13/, `${part}: what a command printed stays in the log, where the runner hides its secrets`);
  }
});

test('0.8.28: a guard that passed before and fails after shows the head\'s last lines too; a guard that passes, and a count whose command exits nonzero by design, carry none', () => {
  const { d, put } = repo28({ linkNodeModules: false, metrics: [SUITE28, { name: 'lint', cmd: 'echo 3; exit 1', extract: 'number', allowNonzero: true, direction: 'down' }] });
  put('suite.js', "console.log('ok');\n"); commitAll(d, 'base'); put('suite.js', "console.log('1 failing');\nprocess.exit(1);\n"); commitAll(d, 'head');
  const human = run28(d), rep = JSON.parse(run28(d, '--json').out);
  assert.equal(human.code, 1, human.out); assert.equal(rep.metrics[0].status, 'regressed');
  assert.deepEqual(rep.metrics[0].output, { at: 'head', lines: ['1 failing'] });
  assert.match(human.out, /"tests_pass", the last line it printed at the head ref:\n +\| 1 failing\n/);
  assert.equal(rep.metrics[1].output, undefined, 'a count that exits nonzero by design is not a failure');
  assert.equal(conformsToContract(rep).ok, true);
  put('suite.js', "console.log('ok');\n"); commitAll(d, 'the suite passes again'); put('a.js', '1\n'); commitAll(d, 'a change beside a passing suite');
  const ok = JSON.parse(run28(d, '--json').out); rmSync(d, { recursive: true, force: true });
  assert.equal(ok.verdict, 'pass'); assert.equal(ok.metrics[0].output, undefined); assert.equal(ok.notLinked, undefined);
});

test('0.8.28: a declared linkDirs that leaves out a workspace\'s own node_modules is named beside the guard that failed for want of it, and not once the guard passes', () => {
  const { d, put } = monoRepo();
  const contract = (linkDirs) => put('promptwheel.config.json', JSON.stringify({ linkDirs, metrics: [{ name: 'tests_pass', cmd: 'node --test', extract: 'exit', direction: 'pass', guard: true }] }));
  contract(['node_modules']); commitAll(d, 'a contract that names the root folder only');
  put('packages/util/index.js', 'exports.add=(a,b)=>a+b\n'); commitAll(d, 'fix add');
  const human = run28(d), rep = JSON.parse(run28(d, '--json').out);
  assert.equal(rep.verdict, 'inconclusive', human.out); assert.equal(rep.metrics[0].inert, true);
  assert.deepEqual(rep.notLinked, { byLinkDirs: ['apps/web/node_modules'] });
  const said = /linkDirs in promptwheel\.config\.json is set, so the clean copy gets only what it names\. Not linked, though it would be with no linkDirs: apps\/web\/node_modules/;
  assert.match(human.out, said); assert.match(planOf28({ report: rep, exit: 3 }).log, said);
  assert.equal(conformsToContract(rep).ok, true);
  assert.equal(conformsToContract({ ...rep, notLinked: { byLinkDirs: 'apps/web/node_modules' } }).ok, false, 'notLinked holds lists of paths');
  contract(['node_modules', 'apps/web/node_modules']); commitAll(d, 'name both'); put('apps/web/src/extra.js', '1\n'); commitAll(d, 'a change under the contract that names both');
  const ok = JSON.parse(run28(d, '--json').out); rmSync(d, { recursive: true, force: true });
  assert.equal(ok.verdict, 'pass'); assert.equal(ok.notLinked, undefined, 'nothing is said beside a guard that ran');
});

test('0.8.28: a tool\'s own folder inside node_modules (.prisma) is still not linked, and is named beside the guard that failed without it; a setup makes it in the copy and never writes into the real one', () => {
  const guard = { name: 'tests_pass', cmd: 'grep -q generated node_modules/.prisma/client/index.js', extract: 'exit', direction: 'pass', guard: true };
  const { d, put } = repo28({ metrics: [guard] });
  // laid out the way pnpm does it (the store under .pnpm, a package a link into it), with a generated client and a cache
  put('node_modules/.pnpm/dep@1.0.0/node_modules/dep/index.js', 'module.exports = 7\n');
  symlinkSync('.pnpm/dep@1.0.0/node_modules/dep', join(d, 'node_modules/dep'));
  put('node_modules/.modules.yaml', 'layoutVersion: 5\n'); put('node_modules/.prisma/client/index.js', '// generated here\n'); put('node_modules/.cache/y', 'y');
  put('a.txt', '1'); commitAll(d, 'a'); put('a.txt', '2'); commitAll(d, 'b');
  const human = run28(d), rep = JSON.parse(run28(d, '--json').out);
  assert.equal(rep.verdict, 'inconclusive', human.out); assert.equal(rep.metrics[0].ran, 'both');
  assert.deepEqual(rep.notLinked, { own: ['node_modules/.cache', 'node_modules/.prisma'] });
  assert.match(human.out, /Not linked into the clean copy, as a tool's own folder inside node_modules never is: node_modules\/\.cache, node_modules\/\.prisma\. If a guard needs one, make it there with setup/);
  assert.equal(conformsToContract(rep).ok, true);
  // linking it would be the wrong cure: the setup that makes it in the copy would then write into the real folder
  put('promptwheel.config.json', JSON.stringify({ setup: 'mkdir -p node_modules/.prisma/client && echo "// generated in the copy" > node_modules/.prisma/client/index.js', metrics: [guard] }));
  commitAll(d, 'a setup that makes the client'); put('a.txt', '3'); commitAll(d, 'c');
  const ok = JSON.parse(run28(d, '--json').out);
  assert.equal(ok.verdict, 'pass'); assert.equal(ok.notLinked, undefined);
  assert.equal(readFileSync(join(d, 'node_modules/.prisma/client/index.js'), 'utf8'), '// generated here\n', 'the real folder is as it was');
  rmSync(d, { recursive: true, force: true });
});

test('0.8.28: a run that reads a contract in this folder that is not the one at the head says so; a run where the two agree, and a run on uncommitted changes, say nothing', () => {
  const lines = { name: 'lines', cmd: 'wc -l < app.js', extract: 'number', direction: 'down' };
  const { d, put, g } = repo28({ linkNodeModules: false, metrics: [TODOS] });
  put('app.js', 'a // TODO\n'); commitAll(d, 'base');
  put('app.js', 'a\n'); put('promptwheel.config.json', JSON.stringify({ linkNodeModules: false, metrics: [TODOS, lines] })); commitAll(d, 'head: a second measure');
  const same = run28(d), sameRep = JSON.parse(run28(d, '--json').out);
  assert.doesNotMatch(same.out, /as it is in this folder/); assert.equal(sameRep.contract, undefined);
  g('checkout', '-q', 'HEAD~1', '--', 'promptwheel.config.json');   // the folder now holds the base's contract, as a checkout of the base branch does
  const human = run28(d), rep = JSON.parse(run28(d, '--json').out);
  assert.match(human.out, /measured with promptwheel\.config\.json as it is in this folder, which is not the one at [0-9a-f]{7,}/);
  assert.deepEqual(rep.contract, { from: 'folder', matchesHead: false });
  assert.deepEqual(rep.metrics.map((m) => m.name), ['todos'], 'and it is the folder\'s contract that was measured');
  assert.equal(conformsToContract(rep).ok, true);
  assert.equal(conformsToContract({ ...rep, contract: 'folder' }).ok, false);
  const working = spawnSync('node', [ENGINE, 'run', '--working', '--no-record', '--json'], { cwd: d, encoding: 'utf8', env: BARE_ENV });
  assert.equal(JSON.parse(working.stdout).contract, undefined, 'uncommitted changes are measured with the contract they hold');
  rmSync(d, { recursive: true, force: true });
});

test('0.8.28: the last old words are gone: a base cache inside the repository is refused without "goalpost", the example workflow\'s job is "check", and the plugin\'s skill is check, not gate', () => {
  const d = tmpRepo([TODOS]);
  writeFileSync(join(d, 'app.js'), 'a // TODO\n'); commitAll(d, 'base'); writeFileSync(join(d, 'app.js'), 'a\n'); commitAll(d, 'head');
  const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--base-cache', 'kept']); rmSync(d, { recursive: true, force: true });
  assert.match(r.out, /--base-cache needs a folder outside the repository/); assert.doesNotMatch(r.out, /goalpost/i);
  const root = join(dirname(ENGINE), '..'), text = (f) => readFileSync(join(root, f), 'utf8');
  assert.match(text('examples/github-action.yml'), /^  check:$/m); assert.doesNotMatch(text('examples/github-action.yml'), /outcome-gate/);
  assert.ok(existsSync(join(root, 'plugins/promptwheel/skills/check/SKILL.md')), 'the skill is promptwheel:check');
  assert.ok(!existsSync(join(root, 'plugins/promptwheel/skills/gate')), 'and no skill is named gate');
  for (const f of ['README.md', 'plugins/promptwheel/README.md', 'plugins/promptwheel/skills/setup/SKILL.md']) assert.doesNotMatch(text(f), /\/promptwheel:gate/, f);
  assert.doesNotMatch(text('README.md'), /goalpost/i);
});
test('a guard stopped at its time limit at both refs says so and names timeoutSec: in the terminal and in --json (cause, limitSec)', () => {
  const { d, put } = repo28({ linkNodeModules: false, metrics: [{ ...SLOW, timeoutSec: 1 }] });
  put('a.js', '1\n'); commitAll(d, 'base'); put('a.js', '2\n'); commitAll(d, 'head');
  const human = run28(d), json = run28(d, '--json'); rmSync(d, { recursive: true, force: true });
  assert.equal(human.code, 3, human.out);
  assert.match(human.out, /"tests_pass" was stopped at its time limit \(1 s\) before it finished, at both refs, so it measured nothing here\. If it needs longer, set "timeoutSec" \(seconds\) on this metric in promptwheel\.config\.json, then check again/);
  assert.doesNotMatch(human.out, /never ran|needs a build\/deps first|not your real test command/, 'the old hint sends a person to the wrong fix');
  const m = JSON.parse(json.out).metrics.find((x) => x.name === 'tests_pass');
  assert.equal(m.inert, true); assert.equal(m.cause, 'timed-out'); assert.equal(m.limitSec, 1); assert.equal(m.ran, undefined, 'a command stopped at its limit did not run to an answer');
});
test('the same command inside a longer limit is measured, and a command that fails by itself is still "failing"', () => {
  const ok = repo28({ linkNodeModules: false, metrics: [{ ...SLOW, timeoutSec: 30 }] });
  ok.put('a.js', '1\n'); commitAll(ok.d, 'base'); ok.put('a.js', '2\n'); commitAll(ok.d, 'head');
  const r = run28(ok.d, '--json'); rmSync(ok.d, { recursive: true, force: true });
  const m = JSON.parse(r.out).metrics.find((x) => x.name === 'tests_pass');
  assert.equal(r.code, 0, r.out); assert.equal(m.before, 1); assert.equal(m.after, 1); assert.equal(m.inert, undefined); assert.equal(m.cause, undefined);
  const red = repo28({ linkNodeModules: false, metrics: [{ ...SLOW, cmd: 'exit 1', timeoutSec: 30 }] });
  red.put('a.js', '1\n'); commitAll(red.d, 'base'); red.put('a.js', '2\n'); commitAll(red.d, 'head');
  const f = run28(red.d, '--json'), fh = run28(red.d); rmSync(red.d, { recursive: true, force: true });
  const fm = JSON.parse(f.out).metrics.find((x) => x.name === 'tests_pass');
  assert.equal(fm.cause, 'failing'); assert.equal(fm.limitSec, undefined); assert.doesNotMatch(fh.out, /time limit/);
});
test('stopped at its limit at one ref and failing at the other: the line names the ref that was stopped', () => {
  const mk = (baseSh, headSh) => {
    const { d, put } = repo28({ linkNodeModules: false, metrics: [{ ...SLOW, cmd: 'sh run.sh', timeoutSec: 1 }] });
    put('run.sh', baseSh); commitAll(d, 'base'); put('run.sh', headSh); commitAll(d, 'head');
    const human = run28(d), json = run28(d, '--json'); rmSync(d, { recursive: true, force: true });
    return { out: human.out, m: JSON.parse(json.out).metrics.find((x) => x.name === 'tests_pass') };
  };
  const a = mk('sleep 2\n', 'exit 1\n');   // the base is stopped, the head runs and fails
  assert.equal(a.m.inert, true, a.out); assert.equal(a.m.ran, 'head'); assert.equal(a.m.cause, 'timed-out'); assert.equal(a.m.limitSec, 1);
  assert.match(a.out, /"tests_pass" was stopped at its time limit \(1 s\) before it finished, at the base ref \(it ran and failed at the head ref\), so it measured nothing here/);
  const b = mk('exit 1\n', 'sleep 2\n');   // the head is stopped, the base ran and failed
  assert.equal(b.m.inert, true, b.out); assert.equal(b.m.ran, 'base'); assert.equal(b.m.cause, 'timed-out');
  assert.match(b.out, /"tests_pass" was stopped at its time limit \(1 s\) before it finished, at the head ref \(it ran and failed at the base ref\), so it measured nothing here/);
});

test('zero tests: an auto-detected Node test run that exits 0 with an empty suite proves nothing', () => {
  const d = repoWith({ 'package.json': JSON.stringify({ name: 'example', version: '1.0.0', scripts: { test: 'node --test' } }) });
  try {
    writeFileSync(join(d, 'a.js'), 'exports.a = 1;\n');
    const result = pw2(d, ['run', '--working', '--repeat', '2', '--no-record', '--json']);
    const r = JSON.parse(result.out);
    assert.equal(result.code, 3);
    assert.equal(r.verdict, 'inconclusive');
    assert.equal(r.metrics[0].emptyTests, true);
    assert.equal(r.metrics[0].after, 1, 'the command really did exit 0');
    assert.ok(conformsToContract(r).ok);
    assert.match(renderMarkdown(r), /zero tests/);
    assert.match(pw2(d, ['run', '--working', '--no-record']).out, /zero tests/);
    writeFileSync(join(d, 'a.test.js'), NODE_TEST("require('./a.js').a, 1"));
    const fixed = JSON.parse(pw2(d, ['run', '--working', '--no-record', '--json']).out);
    assert.equal(fixed.verdict, 'pass', 'an empty base does not taint a real test at the head');
    assert.equal(fixed.metrics[0].emptyTests, undefined);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('zero tests: recognize the complete Node TAP and spec summaries, not arbitrary counts or mixed logs', () => {
  const d = repoWith({ 'a.js': 'exports.a = 1;\n' });
  try {
    writeFileSync(join(d, 'a.js'), 'exports.a = 2;\n');
    const measure = (cmd, guard = true) => check({ repo: d, working: true, config: { metrics: [{ name: 'unit', cmd, extract: 'exit', direction: 'pass', guard }] } });
    for (const reporter of ['tap', 'spec']) {
      const cmd = 'node --test --test-reporter=' + reporter;
      const result = measure(cmd);
      assert.equal(result.verdict, 'inconclusive', reporter);
      assert.equal(result.metrics[0].emptyTests, true);
      assert.equal(measure(cmd, false).verdict, 'pass');
      assert.equal(measure('echo "other tests passed" && ' + cmd).verdict, 'pass');
    }
    assert.equal(measure('echo "# tests 0"').verdict, 'pass');
    const empty = { guard: true, ok: true, emptyTests: true };
    assert.equal(deriveVerdict([empty, { guard: true, ok: false }]), 'fail');
    assert.equal(deriveVerdict([empty, { gamed: true }]), 'gamed');
    assert.equal(deriveVerdict([empty], null, true), 'fail');
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('zero tests: cargo test where every block says zero proves nothing; one that ran or ignored a test is not empty', () => {
  // what cargo 1.100 prints on stdout: a block for each test program, then one for the doc tests (stderr has the rest)
  const block = (n, passed, ignored, filtered, line = '') => `\nrunning ${n} test${n === 1 ? '' : 's'}\n${line}\ntest result: ok. ${passed} passed; 0 failed; ${ignored} ignored; 0 measured; ${filtered} filtered out; finished in 0.00s\n\n`;
  const none = block(0, 0, 0, 0);
  const d = repoWith({ 'a.js': 'exports.a = 1;\n' });
  try {
    writeFileSync(join(d, 'a.js'), 'exports.a = 2;\n');
    const measure = (printed, guard = true) => check({ repo: d, working: true, config: { env: { PRINTED: printed }, metrics: [{ name: 'unit', cmd: 'printf %s "$PRINTED"', extract: 'exit', direction: 'pass', guard }] } });
    for (const [what, printed] of [
      ['no tests, no doc tests', none + none],
      ['a filter that matches no test', block(0, 0, 0, 7)],
      ['before Rust printed the time', none.replace('; finished in 0.00s', '')],
      ['Windows line ends', (none + none).replace(/\n/g, '\r\n')],
    ]) {
      const r = measure(printed);
      assert.equal(r.verdict, 'inconclusive', what);
      assert.equal(r.metrics[0].emptyTests, true, what);
      assert.match(renderMarkdown(r), /The test command reported \*\*zero tests\*\*/, what);
      assert.equal(measure(printed, false).verdict, 'pass', what + ', not a guard');
    }
    for (const [what, printed] of [
      ['one test, no doc tests', block(1, 1, 0, 0, 'test t ... ok\n') + none],
      ['only a doc test', none + block(1, 1, 0, 0, 'test src/lib.rs - b (line 2) ... ok\n')],
      ['only an ignored test', block(1, 0, 1, 0, 'test t ... ignored\n') + none],
      ['another program\'s output first', 'other tests passed\n' + none],
      ['another program\'s output between', none + 'other tests passed\n' + none],
      ['a block cut short', none + '\nrunning 0 tests\n'],
    ]) {
      const r = measure(printed);
      assert.equal(r.verdict, 'pass', what);
      assert.equal(r.metrics[0].emptyTests, undefined, what);
    }
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('zero tests: go test where every package says it has none proves nothing; a plain ok is not empty', () => {
  // what Go 1.27 prints on stdout, one line for each package
  const noFiles = '?   \tex.com/a\t[no test files]\n', noRun = 'ok  \tex.com/b\t0.001s [no tests to run]\n', ok = 'ok  \tex.com/c\t0.001s\n';
  const warned = 'testing: warning: no tests to run\nPASS\n';
  const d = repoWith({ 'a.js': 'exports.a = 1;\n' });
  try {
    writeFileSync(join(d, 'a.js'), 'exports.a = 2;\n');
    const measure = (printed, guard = true) => check({ repo: d, working: true, config: { env: { PRINTED: printed }, metrics: [{ name: 'unit', cmd: 'printf %s "$PRINTED"', extract: 'exit', direction: 'pass', guard }] } });
    for (const [what, printed] of [
      ['no test files in any package', noFiles + noFiles],
      ['a filter that matches no test, beside a package with no test files', noRun + noFiles],
      ['read from Go\'s cache', noRun.replace('0.001s', '(cached)')],
      ['-v', warned + noRun + noFiles],
      ['no package named', warned + ok],
      ['no package named, -cover', warned + 'coverage: 0.0% of statements\n' + ok],
      ['-cover', '\tex.com/a\t\tcoverage: 0.0% of statements\nok  \tex.com/b\t0.001s\tcoverage: 0.0% of statements [no tests to run]\n'],
      ['Windows line ends', (warned + ok).replace(/\n/g, '\r\n')],
    ]) {
      const r = measure(printed);
      assert.equal(r.verdict, 'inconclusive', what);
      assert.equal(r.metrics[0].emptyTests, true, what);
      assert.equal(measure(printed, false).verdict, 'pass', what + ', not a guard');
    }
    for (const [what, printed] of [
      ['one package has a test', ok + noFiles],
      ['the package with a test comes last', noFiles + noRun + ok],
      ['a test under -v', '=== RUN   TestAdd\n--- PASS: TestAdd (0.00s)\nPASS\n' + ok + noFiles],
      ['an empty package under -v, then one with its own TestMain', warned + noRun + ok],
      ['no package named, a test ran', 'PASS\n' + ok],
      ['another program\'s output first', 'other tests passed\n' + noFiles],
      ['another program\'s output after', noFiles + 'other tests passed\n'],
      ['PASS on its own', 'PASS\n'],
    ]) {
      const r = measure(printed);
      assert.equal(r.verdict, 'pass', what);
      assert.equal(r.metrics[0].emptyTests, undefined, what);
    }
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('zero tests: ten more runners whose whole report says zero prove nothing; a test that ran, was skipped or cannot be told is not empty', () => {
  // what each printed on 2026-12-31, as [stdout, stderr]: unittest and Bun report on stderr
  const line = '\n' + '-'.repeat(70) + '\n', phpunit = 'PHPUnit 12.5.52 by Sebastian Bergmann and contributors.\n\nRuntime:       PHP 8.3.37\nConfiguration: /w/phpunit.xml\n\n';
  const built = 'Compiling 1 file (.ex)\nGenerated app app\n', exunit = 'Running ExUnit with seed: 334748, max_cases: 4\n\n\nFinished in 0.00 seconds (0.00s async, 0.00s sync)\n', bun = 'bun test v1.5.0 (9749a871a)\n';
  const gradle = (test, p = '') => `> Task ${p}:compileJava\n> Task ${p}:processResources NO-SOURCE\n> Task ${p}:classes\n> Task ${p}:compileTestJava${test}\n> Task ${p}:testClasses UP-TO-DATE\n> Task ${p}:test${test}\n`, done = '\nBUILD SUCCESSFUL in 2s\n1 actionable task: 1 executed\n';
  const rspec = '\n\nFinished in 0.00011 seconds (files took 0.03048 seconds to load)\n0 examples, 0 failures\n\n';
  const grey = (s) => `\x1b[0m\x1b[38;5;245m${s}\x1b[0m`, deno = (n, end) => `${grey(`running ${n} from ./a_test.ts`)}\n\n\x1b[0m\x1b[32mok\x1b[0m | ${end} ${grey('(7ms)')}\n\n`;
  const empty = {
    unittest: ['', line + 'Ran 0 tests in 0.000s\n\nOK\n'],
    'Bun, two files': [bun, '\na.test.ts:\n\nb.test.ts:\n\n 0 pass\n 0 fail\nRan 0 tests across 2 files. [3.00ms]\n'],
    Deno: [deno('0 tests', '0 passed | 0 failed'), '\x1b[0m\x1b[32mCheck\x1b[0m a_test.ts\n'],
    RSpec: ['No examples found.' + rspec], 'RSpec, a filter that matches none': ['Run options: include {:nope=>true}\n\nAll examples were filtered out' + rspec],
    'RSpec in random order': ['No examples found.\n\nRandomized with seed 61524' + rspec + 'Randomized with seed 61524\n\n'],
    minitest: ['Run options: --seed 47843\n\n# Running:\n\n\n\nFinished in 0.000483s, 0.0000 runs/s, 0.0000 assertions/s.\n\n0 runs, 0 assertions, 0 failures, 0 errors, 0 skips\n'],
    'ExUnit, no test file': [built + 'There are no tests to run\n'], 'ExUnit 1.17, an empty file': [built + exunit + '0 failures\n'], 'ExUnit 1.19, an empty file': [exunit + '0 tests, 0 failures\n'],
    'PHPUnit 9': ['PHPUnit 9.6.39 by Sebastian Bergmann and contributors.\n\nNo tests executed!\n'], PHPUnit: [phpunit + 'No tests executed!\n'],
    Pest: ['\n   INFO  No tests found.\n\n'],
    Mocha: ['\n\n  0 passing (0ms)\n\n'], 'Mocha under npm test': ['\n> a@1.0.0 test\n> mocha\n\n\n\n  0 passing (0ms)\n\n'],
    Gradle: ['Starting a Gradle Daemon (subsequent builds will be faster)\n' + gradle(' NO-SOURCE') + done], 'Gradle, two projects': [gradle(' NO-SOURCE') + gradle(' NO-SOURCE', ':b') + done],
    'Windows line ends': [(phpunit + 'No tests executed!\n').replace(/\n/g, '\r\n')],
  };
  const notEmpty = {
    'unittest, a test': ['', '.' + line + 'Ran 1 test in 0.000s\n\nOK\n'], 'unittest, a whole class skipped': ['', 's' + line + 'Ran 0 tests in 0.000s\n\nOK (skipped=1)\n'],
    'unittest, beside another program': ['other tests passed\n', line + 'Ran 0 tests in 0.000s\n\nOK\n'],
    'Bun, a skipped test': [bun, '\na.test.ts:\n(skip) a\n\n 0 pass\n 1 skip\n 0 fail\nRan 1 test across 1 file. [2.00ms]\n'],
    'Deno, an ignored test': [deno('1 test', '0 passed | 0 failed | 1 ignored')],
    'RSpec, a test': ['.\n\nFinished in 0.00109 seconds (files took 0.03779 seconds to load)\n1 example, 0 failures\n\n'],
    'minitest, a skipped test': ['Run options: --seed 4967\n\n# Running:\n\nS\n\nFinished in 0.000987s, 1012.8603 runs/s, 0.0000 assertions/s.\n\n1 runs, 0 assertions, 0 failures, 0 errors, 1 skips\n'],
    'ExUnit, only a doctest': [built + exunit + '1 doctest, 0 failures\n'], 'PHPUnit, a test': [phpunit + '.   1 / 1 (100%)\n\nTime: 00:00, Memory: 28.33 MB\n\nOK (1 test, 1 assertion)\n'],
    'Mocha, a pending test': ['\n\n  - a\n\n  0 passing (0ms)\n  1 pending\n\n'], 'Mocha, after another program': ['other tests passed\n\n\n  0 passing (0ms)\n\n'],
    'Mocha, after one that reports on stderr': ['\n\n  0 passing (0ms)\n\n', '.' + line + 'Ran 1 test in 0.000s\n\nOK\n'],
    'Gradle, a test': [gradle('') + done], 'Gradle, one project of two has a test': [gradle('') + gradle(' NO-SOURCE', ':b') + done], 'Gradle, another task ran': ['> Task :smoke\n' + gradle(' NO-SOURCE') + done],
    'nothing printed (mvn -q)': [''],
  };
  const d = repoWith({ 'a.js': 'exports.a = 1;\n' });
  try {
    writeFileSync(join(d, 'a.js'), 'exports.a = 2;\n');
    const all = Object.entries({ ...empty, ...notEmpty }), env = Object.fromEntries(all.flatMap(([, [o, e = '']], i) => [['O' + i, o], ['E' + i, e]]));
    const measure = (guard, cmdEnd = '') => check({ repo: d, working: true, config: { env, metrics: all.map(([name], i) => ({ name, cmd: `printf %s "$O${i}"; printf %s "$E${i}" >&2${cmdEnd}`, extract: 'exit', direction: 'pass', guard })) } });
    const r = measure(true);
    assert.equal(r.verdict, 'inconclusive');
    for (const m of r.metrics) assert.equal(m.emptyTests, m.name in empty ? true : undefined, m.name);
    assert.equal(r.metrics.length, all.length);
    assert.equal(measure(false).verdict, 'pass', 'not a guard');
    assert.ok(measure(true, '; exit 5').metrics.every((m) => !m.emptyTests), 'a command that fails is read by its exit code');
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('a counting guard stopped at its time limit at both refs says so, names timeoutSec, and does not say it regressed', () => {
  const r = count28('sleep 2; echo 5\n', 'sleep 2; echo 6\n');
  assert.equal(r.code, 1, 'nothing was measured, so it still fails: ' + r.out);
  assert.equal(r.m.status, 'unmeasurable'); assert.equal(r.m.cause, 'timed-out'); assert.equal(r.m.limitSec, 1); assert.equal(r.m.ran, undefined);
  assert.match(r.out, /"tests_passing" was stopped at its time limit \(1 s\) before it finished, at both refs, so it measured nothing here\. If it needs longer, set "timeoutSec" \(seconds\) on this metric in promptwheel\.config\.json, then check again/);
  assert.match(r.out, /VERDICT: FAIL, a guard was stopped at its time limit and measured nothing/);
  assert.doesNotMatch(r.out, /regressed|loosen that guard/, 'a guard that measured nothing did not regress, and loosening it is the wrong fix');
});
test('a counting guard stopped at its time limit at one ref names that ref', () => {
  const a = count28('sleep 2; echo 5\n', 'echo 6\n');
  assert.equal(a.code, 1, a.out); assert.equal(a.m.status, 'unmeasurable'); assert.equal(a.m.cause, 'timed-out'); assert.equal(a.m.ran, 'head');
  assert.match(a.out, /"tests_passing" was stopped at its time limit \(1 s\) before it finished, at the base ref \(it measured at the head ref\), so it measured nothing here/);
  const b = count28('echo 5\n', 'sleep 2; echo 6\n');
  assert.equal(b.m.cause, 'timed-out'); assert.equal(b.m.ran, 'base');
  assert.match(b.out, /"tests_passing" was stopped at its time limit \(1 s\) before it finished, at the head ref \(it measured at the base ref\), so it measured nothing here/);
  assert.doesNotMatch(`${a.out}${b.out}`, /regressed|loosen that guard/);
});
test('a counting guard whose command fails by itself keeps its words: no time limit is named', () => {
  const r = count28('exit 1\n', 'echo failing; exit 1\n');
  assert.equal(r.code, 1, r.out); assert.equal(r.m.status, 'unmeasurable');
  assert.notEqual(r.m.cause, 'timed-out'); assert.doesNotMatch(r.out, /time limit/);
  assert.match(r.out, /VERDICT: FAIL, a guarded metric regressed \(beyond noise\)/);
});

// A guard with no timeoutSec, 2026-12-22: the limit was 300 s at both refs, and promptwheel's own suite outgrew it. Now
// the base ref is stopped only at a ceiling for a command that never ends, and the head ref may take three times what
// the base took (at least a floor). These run in process with the numbers made small, so none waits minutes.
const timed = (fn) => { const was = { ...TIME_LIMIT }; Object.assign(TIME_LIMIT, { floorSec: 1, hangSec: 30 }); try { return fn(); } finally { Object.assign(TIME_LIMIT, was); } };
const unset = () => { const m = { ...COUNT }; delete m.timeoutSec; return m; };
const checkCount = (baseSh, headSh, opts = {}) => {
  const { d, put } = repo28({ linkNodeModules: false, metrics: [unset()] });
  put('count.sh', baseSh); commitAll(d, 'base'); put('count.sh', headSh); commitAll(d, 'head');
  try {
    const report = check({ repo: d, base: 'HEAD~1', head: 'HEAD', ...opts });
    return { report, m: report.metrics.find((x) => x.name === 'tests_passing') };
  } finally { rmSync(d, { recursive: true, force: true }); }
};

test('no timeoutSec: a suite that grew is measured, under three times its time at the base and past the floor', () => timed(() => {
  // a fixed 1 s limit would stop the head here; three times the base's half second does not
  const { m } = checkCount('sleep 0.5; echo 5\n', 'sleep 1.2; echo 6\n');
  assert.equal(m.after, 6, JSON.stringify(m)); assert.equal(m.status, 'improved'); assert.equal(m.cause, undefined);
}));

test('no timeoutSec: a head that runs far longer than the base is stopped, and the line and the comment say the change may have done it', () => timed(() => {
  const { report, m } = checkCount('sleep 0.2; echo 5\n', 'sleep 3; echo 6\n');
  assert.equal(report.verdict, 'fail'); assert.equal(m.status, 'unmeasurable');
  assert.equal(m.cause, 'timed-out'); assert.equal(m.stoppedAt, 'head'); assert.equal(m.ran, 'base'); assert.equal(m.limitFrom, 'base');
  assert.ok(m.baseSec > 0 && m.baseSec < 2, String(m.baseSec)); assert.equal(m.limitSec, Math.max(1, Math.ceil(3 * m.baseSec)));
  assert.match(stoppedSaid(m), /^⚠ "tests_passing" was stopped at \d+ s before it finished, at the head ref \(it measured at the base ref\), so it measured nothing here\. It took [\d.]+ s at the base ref, and the head may take 3 times that and at least 1 s: this change may have made it hang or run much slower\. If it did not, set "timeoutSec" \(seconds\) on this metric in promptwheel\.config\.json, then check again$/);
  assert.match(renderMarkdown(report), /A 🛡️ guarded check ran far longer after this change than before it, was stopped, and measured nothing\. If the change did not make it slower, set its `timeoutSec` in promptwheel\.config\.json\./);
  assert.doesNotMatch(renderMarkdown(report), /regressed beyond the noise band/);
}));

test('no timeoutSec: a base that never ends is stopped at the ceiling, and the head is given the same', () => timed(() => {
  TIME_LIMIT.hangSec = 1;
  const { m } = checkCount('sleep 3; echo 5\n', 'echo 6\n');
  assert.equal(m.status, 'unmeasurable'); assert.equal(m.stoppedAt, 'base'); assert.equal(m.ran, 'head'); assert.equal(m.after, 6);
  assert.equal(m.limitFrom, 'hang'); assert.equal(m.limitSec, 1); assert.equal(m.baseSec, undefined);
  assert.match(stoppedSaid(m), /^⚠ "tests_passing" was stopped at 1 s, the limit for a command that never ends, before it finished, at the base ref \(it measured at the head ref\), so it measured nothing here\. If it really needs longer, set "timeoutSec"/);
}));

test('no timeoutSec: the base cache keeps the base\'s time, so a head checked against a kept base gets the same limit', () => timed(() => {
  const cache = mkdtempSync(join(tmpdir(), 'pw-cache-'));
  try {
    const { d, put } = repo28({ linkNodeModules: false, metrics: [unset()] });
    put('count.sh', 'sleep 0.2; echo 5\n'); commitAll(d, 'base'); put('count.sh', 'sleep 3; echo 6\n'); commitAll(d, 'head');
    const first = check({ repo: d, base: 'HEAD~1', head: 'HEAD', baseCache: cache }).metrics[0];
    const kept = JSON.parse(readFileSync(join(cache, readdirSync(cache)[0]), 'utf8'));
    assert.equal(kept.times.tests_passing.length, 1); assert.ok(kept.times.tests_passing[0] > 0, JSON.stringify(kept.times));
    const second = check({ repo: d, base: 'HEAD~1', head: 'HEAD', baseCache: cache }).metrics[0];
    rmSync(d, { recursive: true, force: true });
    for (const m of [first, second]) { assert.equal(m.limitFrom, 'base'); assert.equal(m.stoppedAt, 'head'); }
    assert.equal(second.baseSec, kept.times.tests_passing[0]);
  } finally { rmSync(cache, { recursive: true, force: true }); }
}));

test('base cache: remeasure incomplete or invalid timings before choosing a head limit', () => {
  const cache = mkdtempSync(join(tmpdir(), 'pw-time-cache-'));
  const { d, put } = repo28({ linkNodeModules: false, metrics: [unset()] });
  try {
    put('count.sh', 'echo 5\n'); commitAll(d, 'base');
    put('count.sh', 'echo 6\n'); commitAll(d, 'head');
    const read = () => check({ repo: d, base: 'HEAD~1', head: 'HEAD', baseCache: cache });
    assert.equal(read().baseMeasured, undefined);
    const file = join(cache, readdirSync(cache)[0]);
    const good = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(read().baseMeasured, good.at);
    for (const times of [undefined, {}, '0.2', [], [0, 1], [-1], [null], [1e20]]) {
      writeFileSync(file, JSON.stringify({ ...good, times: times === undefined ? undefined : { tests_passing: times } }));
      const report = read();
      assert.equal(report.baseMeasured, undefined, JSON.stringify(times));
      assert.equal(report.metrics[0].after, 6);
      const repaired = JSON.parse(readFileSync(file, 'utf8'));
      assert.equal(repaired.times.tests_passing.length, 1);
      assert.ok(Number.isFinite(repaired.times.tests_passing[0]) && repaired.times.tests_passing[0] >= 0);
      assert.equal(read().baseMeasured, repaired.at);
    }
  } finally { rmSync(cache, { recursive: true, force: true }); rmSync(d, { recursive: true, force: true }); }
});
