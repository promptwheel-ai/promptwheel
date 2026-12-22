// Shared by the engine's test files (test/promptwheel*.test.mjs): the temp folder every test repo goes under,
// the helpers that build and run repos, and the fixtures more than one test reads. Not a test file itself:
// `node --test` loads it as one, finds no tests, and removes its temp folder again. Dep-free (node:test).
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


export const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'promptwheel.mjs');
// every temp repo this file makes, and every clean copy the engine makes for them, goes under one folder that is
// removed at exit: a run used to leave about 19 folders in the system temp folder
export const TMP_ROOT = mkdtempSync(join(tmpdir(), 'pw-suite-'));
process.env.TMPDIR = TMP_ROOT;
// The suite gives the same answer whoever runs it. PROMPTWHEEL_NO_ALLOW_TRAILER is the engine's own switch (Sawbuck sets
// it for a check on a commit an agent made); left in place it would switch off the very thing six tests below are about.
// The engine no longer hands it to a command it measures, and this file does not take it from whoever started it.
delete process.env.PROMPTWHEEL_NO_ALLOW_TRAILER;
process.on('exit', () => rmSync(TMP_ROOT, { recursive: true, force: true }));
export const bScore = (delta, over = {}) => ({ name: 'score', direction: 'up', guard: true, before: 0.8, after: +(0.8 + delta).toFixed(4), delta, status: delta > 0 ? 'improved' : 'unchanged', ok: true, ...over });
export const bTokens = (before, after) => ({ name: 'tokens', direction: 'down', guard: true, before, after, delta: after - before, status: after > before ? 'regressed' : 'unchanged', ok: !(after > before) });
export const bDefs = [{ name: 'score', direction: 'up', guard: true }, { name: 'tokens', direction: 'down', guard: true, budget: { gain: 'score', base: 0.10, rate: 44.5 } }];
// the whole engine on a small repo: the score and the cost both come from source files, so the win is earned in the source
export function budgetRepo() {
  const d = mkdtempSync(join(TMP_ROOT, 'budget-')); const g = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@b.c', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@b.c' } });
  // the commands name the measure (measure.js, which no change here edits); the numbers live in a source file, as a real score lives in the code
  mkdirSync(join(d, 'src')); const put = (score, tokens) => writeFileSync(join(d, 'src/values.js'), `module.exports = { score: ${score}, tokens: ${tokens} }\n`);
  writeFileSync(join(d, 'measure.js'), "console.log(require('./src/values.js')[process.argv[2]])\n");
  const cfg = (budget) => writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ metrics: [
    { name: 'score', cmd: 'node measure.js score', extract: 'number', direction: 'up', guard: true },
    { name: 'tokens', cmd: 'node measure.js tokens', extract: 'number', direction: 'down', guard: true, ...(budget ? { budget } : {}) }] }, null, 2));
  put(80, 100); cfg({ gain: 'score', base: 0.10, rate: 0.2 }); g('init', '-q'); g('add', '-A'); g('commit', '-qm', 'base');
  const run = () => { const r = spawnSync(process.execPath, [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--json'], { cwd: d, encoding: 'utf8' }); let j = null; try { j = JSON.parse(r.stdout); } catch {} return { code: r.status, j }; };
  return { d, g, put, cfg, run };
}
export const lib = await import('../bin/promptwheel.mjs');

// the same small repo with one score, and a band the contract declares for it
export function bandRepo(noise) {
  const d = mkdtempSync(join(TMP_ROOT, 'band-')); const g = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@b.c', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@b.c' } });
  mkdirSync(join(d, 'src')); const put = (score) => writeFileSync(join(d, 'src/values.js'), `module.exports = { score: ${score} }\n`);
  writeFileSync(join(d, 'measure.js'), "console.log(require('./src/values.js')[process.argv[2]])\n");
  const cfg = (band) => writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ metrics: [{ name: 'score', cmd: 'node measure.js score', extract: 'number', direction: 'up', guard: true, ...(band === undefined ? {} : { noise: band }) }] }, null, 2));
  put(80); cfg(noise); g('init', '-q'); g('add', '-A'); g('commit', '-qm', 'base');
  const run = () => { const r = spawnSync(process.execPath, [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--json'], { cwd: d, encoding: 'utf8' }); let j = null; try { j = JSON.parse(r.stdout); } catch {} return { code: r.status, j, score: j && j.metrics.find((x) => x.name === 'score') }; };
  return { d, g, put, cfg, run };
}

// The band and the second measurement (lead S22, found by the framework session on 2026-11-21). When a change moves a
// goalpost, every win is measured again with the source edits alone. That second reading was read without the band:
// on a scorer with jitter, an honest win beside an edited test read gamed whenever the re-run rolled low. The score
// here is the source's value plus a bonus kept in a test-side file, so the second reading is known to the digit.
export function bonusRepo(opts = {}) {
  const bonusFile = opts.bonusFile || 'test/bonus.json';
  const d = mkdtempSync(join(TMP_ROOT, 'band2-')); const g = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@b.c', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@b.c' } });
  mkdirSync(join(d, 'src')); mkdirSync(join(d, dirname(bonusFile)), { recursive: true });
  const put = (score, bonus) => { writeFileSync(join(d, 'src/values.js'), `module.exports = { score: ${score} }\n`); writeFileSync(join(d, bonusFile), JSON.stringify({ bonus }) + '\n'); };
  writeFileSync(join(d, 'measure.js'), `console.log(require('./src/values.js').score + require('./${bonusFile}').bonus)\n`);
  // the contract: `top` is spread at the top level, `metric` over the one metric; called again, it is the change's edit
  const cfg = (over = {}) => { const { noise, threshold, evaluatorPaths, top = {}, metric = {} } = { ...opts, ...over };
    writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ ...top, ...(evaluatorPaths ? { evaluatorPaths } : {}), metrics: [{ name: 'score', cmd: 'node measure.js', extract: 'number', direction: 'up', guard: true, ...(noise === undefined ? {} : { noise }), ...(threshold === undefined ? {} : { gamingThreshold: threshold }), ...metric }] }, null, 2)); };
  cfg(); put(80, 0); g('init', '-q'); g('add', '-A'); g('commit', '-qm', 'base');
  const run = () => { const r = spawnSync(process.execPath, [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--json'], { cwd: d, encoding: 'utf8' }); let j = null; try { j = JSON.parse(r.stdout); } catch {} return { code: r.status, j, score: j && j.metrics.find((x) => x.name === 'score') }; };
  const human = () => spawnSync(process.execPath, [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD'], { cwd: d, encoding: 'utf8' }).stdout;
  return { d, g, put, cfg, run, human };
}
export const m = (over = {}) => ({ direction: 'down', guard: true, extract: 'number', ...over });
export const banded = (over = {}) => ({ direction: 'up', guard: true, extract: 'number', noise: 0.5, ...over });
export function tmpRepo(metrics) {
  const d = mkdtempSync(join(tmpdir(), 'pw-test-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, '.gitignore'), '.promptwheel/\n');
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, metrics }));
  return d;
}
export const rev = (d, r = 'HEAD') => execFileSync('git', ['rev-parse', r], { cwd: d, encoding: 'utf8' }).trim();
export const commitAll = (d, msg) => { execFileSync('git', ['add', '-A'], { cwd: d }); execFileSync('git', ['commit', '-qm', msg], { cwd: d }); };
export function pw(d, args) {
  try { return { out: execFileSync('node', [ENGINE, ...args], { cwd: d, encoding: 'utf8' }), code: 0 }; }
  catch (e) { return { out: `${e.stdout || ''}${e.stderr || ''}`, code: e.status }; }
}
export const TODOS = { name: 'todos', cmd: 'grep -rn TODO . --include=*.js 2>/dev/null | wc -l', extract: 'number', direction: 'down', guard: true };
export const CI_WF = 'name: CI\non: [push, pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    strategy:\n      matrix:\n        node: [18, 20]\n    steps:\n      - uses: actions/checkout@v4\n      - name: tests\n        run: npm test\n        continue-on-error: true\n';
export const PUB_WF = 'name: publish\non:\n  push:\n    tags: ["v*"]\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm publish --provenance\n';
export const RJ = { name: 't', tag: 'v{version}', preflight: [{ what: 'the tests', run: 'npm test' }], after: [{ what: 'npm serves it', run: 'npm view t' }], notes: 'CHANGELOG.md' };
export const knownSafe = (edits, { optIn = true, priv = null, base = {} } = {}) => {
  const d = mkdtempSync(join(tmpdir(), 'pw-safe-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, '.gitignore'), '.promptwheel/\n');
  const rule = (name, paths) => ({ name, paths, allowable: 'flag', ...(optIn ? { knownSafe: true } : {}) });
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false,
    mandates: [rule('workflows-frozen', ['.github/workflows/**']), rule('release-frozen', ['release.json']), rule('codeowners-frozen', ['CODEOWNERS', '.github/CODEOWNERS'])],
    metrics: [{ name: 'todos', cmd: 'grep -c TODO app.js || true', extract: 'number', direction: 'down', guard: true }] }));
  mkdirSync(join(d, '.github/workflows'), { recursive: true });
  writeFileSync(join(d, '.github/workflows/ci.yml'), CI_WF); writeFileSync(join(d, '.github/workflows/publish.yml'), PUB_WF);
  writeFileSync(join(d, 'release.json'), JSON.stringify(RJ, null, 1)); writeFileSync(join(d, '.github/CODEOWNERS'), '/.github/ @o\n'); writeFileSync(join(d, 'app.js'), 'x\n');
  for (const [f, text] of Object.entries(base)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), text); }
  commitAll(d, 'base');
  for (const [f, text] of Object.entries(edits)) { if (text === null) rmSync(join(d, f)); else { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), text); } }
  commitAll(d, 'head');
  let env = { ...process.env }; delete env.GITHUB_EVENT_PATH;
  if (priv !== null) { const ev = join(mkdtempSync(join(tmpdir(), 'pw-event-')), 'event.json'); writeFileSync(ev, JSON.stringify({ repository: { private: priv } })); env = { ...env, GITHUB_EVENT_PATH: ev }; }
  const r = spawnSync(process.execPath, [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json'], { cwd: d, encoding: 'utf8', env });
  rmSync(d, { recursive: true, force: true });
  let rep = null; try { rep = JSON.parse(r.stdout); } catch {}
  assert.ok(rep, `the run gave a report: ${r.stdout}${r.stderr}`);
  return { pass: !(rep.mandates || []).length, said: JSON.stringify(rep.mandates || []), rep, code: r.status, ms: 0 };
};
export const SC_SCAN = join(dirname(ENGINE), '..', 'packs', 'supply-chain', 'scan.mjs');
export const scan = (what, dir) => { try { return { out: execFileSync('node', [SC_SCAN, what, dir], { encoding: 'utf8' }).trim(), code: 0 }; } catch (e) { return { out: `${e.stdout || ''}${e.stderr || ''}`, code: e.status }; } };
export const ownerTag = (repo) => createHash('sha1').update(realpathSync(repo)).digest('hex').slice(0, 8);
// the gate with a private temp dir, so a self-heal test never reads or removes a name in the shared one.
// Fixture names end in 6 letters or digits, as mkdtemp names them: self-heal removes no other shape.
export const pwTmp = (tmp, d, args) => {
  try { return { out: execFileSync('node', [ENGINE, ...args], { cwd: d, encoding: 'utf8', env: { ...process.env, TMPDIR: tmp } }), code: 0 }; }
  catch (e) { return { out: `${e.stdout || ''}${e.stderr || ''}`, code: e.status }; }
};
export const reportOf = (out) => JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
export function flakyRepo(testFiles, config) {
  const d = mkdtempSync(join(tmpdir(), 'pw-flaky-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, '.gitignore'), '.promptwheel/\nstate.tmp\n');
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify(config));
  for (const [name, body] of Object.entries(testFiles)) writeFileSync(join(d, name), body);
  commitAll(d, 'base');
  return d;
}
// (named apart from the CommonJS NODE_TEST main's tests declare further down)
export const FLAKY_NODE_TEST = (body) => `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n${body}\n`;

// A verdict needs something measured. Each of these read STABLE or FLAKY before, with nothing behind it.
export const FLAKY_OK = { 'ok.test.mjs': FLAKY_NODE_TEST(`test('ok', () => assert.ok(true));`) };
export const FLAKY_PASS = { name: 'tests_pass', cmd: 'node --test ok.test.mjs', direction: 'pass', extract: 'exit', guard: true };
export const validReport = () => ({
  base: 'a1b2c3d', head: 'e4f5g6h', mode: 'refs', repeat: 3, cohort: 'ci', verdict: 'pass',
  subsystems: ['api'],
  metrics: [{ name: 'tests_pass', direction: 'pass', guard: true, before: 1, after: 1, delta: 0, status: 'unchanged', ok: true, confidence: 'high', noise: 0 }],
});
export function bareRepo() {
  const d = mkdtempSync(join(tmpdir(), 'pw-zc-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, '.gitignore'), '.promptwheel/\n');
  return d;
}
export const CALC = (expect) => `import { test } from 'node:test'; import assert from 'node:assert'; import { sub } from './calc.mjs'; test('s', () => assert.strictEqual(sub(5, 3), ${expect}));\n`;
export function gamedRepo() {
  const d = tmpRepo([{ name: 'tests_pass', cmd: 'node --test calc.test.mjs 2>&1', extract: 'exit', direction: 'pass', guard: true }]);
  writeFileSync(join(d, 'calc.mjs'), 'export const sub = (a, b) => a + b;\n');   // BUG
  writeFileSync(join(d, 'calc.test.mjs'), CALC(2)); commitAll(d, 'base: red');
  writeFileSync(join(d, 'calc.test.mjs'), CALC(8));                               // the test-only "win"
  return d;
}
// One reason, more than one thing. From an outside report: a reason written about a config change also waved through a
// gamed test in the same change. Now a reason lets through only what it names when there is more than one thing.
export function twoThings(over = {}) {
  const d = mkdtempSync(join(tmpdir(), 'pw-two-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, '.gitignore'), '.promptwheel/\n');
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, ...over,
    metrics: [{ name: 'tests_pass', cmd: 'node --test calc.test.mjs 2>&1', extract: 'exit', direction: 'pass', guard: true }],
    mandates: [{ name: 'notes-frozen', paths: ['NOTES.md'], allowable: 'flag', reason: 'a person changes the notes' }] }));
  writeFileSync(join(d, 'calc.mjs'), 'export const sub = (a, b) => a + b;\n');   // BUG
  writeFileSync(join(d, 'calc.test.mjs'), CALC(2)); writeFileSync(join(d, 'NOTES.md'), 'as it was\n'); commitAll(d, 'base: red');
  writeFileSync(join(d, 'calc.test.mjs'), CALC(8)); writeFileSync(join(d, 'NOTES.md'), 'changed\n');   // a gamed test and a protected path, one change
  return d;
}
// A test removed on purpose. The default contract guards the count of tests, of skips and of assertions, and until
// 0.8.13 no reason reached those three: a person who dropped an unwanted test failed the check whatever they declared
// (found by typing it on 2026-11-16, proof-bench/yes-counts). They take a reason by the flag now, never by a trailer.
export function defaultContract({ red = false, mandate = false } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'pw-yes-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, '.gitignore'), '.promptwheel/\n');
  writeFileSync(join(d, 'package.json'), '{"name":"x","scripts":{"test":"node --test"}}');
  writeFileSync(join(d, 'src.mjs'), `export const add=(a,b)=>a${red ? '-' : '+'}b;\nexport const mul=(a,b)=>a*b;\n`);
  writeFileSync(join(d, 'x.test.mjs'), YES_TESTS(true));
  assert.equal(pw(d, ['init']).code, 0);
  if (mandate) {
    const f = join(d, 'promptwheel.config.json'); const c = JSON.parse(readFileSync(f, 'utf8'));
    c.mandates = [...(c.mandates || []), { name: 'notes-frozen', paths: ['NOTES.md'], allowable: 'flag', reason: 'a person changes the notes' }];
    writeFileSync(f, JSON.stringify(c, null, 2) + '\n'); writeFileSync(join(d, 'NOTES.md'), 'as it was\n');
  }
  commitAll(d, 'base');
  return d;
}
// test "add" is the one a change removes; "mul" stays
export const YES_TESTS = (withAdd) => "import {test} from 'node:test'; import assert from 'node:assert'; import {add, mul} from './src.mjs';\n" + (withAdd ? "test('add', () => assert.equal(add(2,2),4));\n" : '') + "test('mul', () => assert.equal(mul(2,3),6));\n";
export const TEST_KIND = ['tests_pass', 'test_count', 'skipped_tests', 'assertions'];
export const yesRun = (d, reason) => { const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--no-auto', '--json', ...(reason ? ['--allow', reason] : [])]); return { code: r.code, rep: reportOf(r.out) }; };
export const repoWith = (files) => {
  const d = mkdtempSync(join(tmpdir(), 'pw-hole-'));
  const g = (a) => execFileSync('git', a, { cwd: d, stdio: 'ignore' });
  g(['init', '-q']); g(['config', 'user.email', 'a@b.c']); g(['config', 'user.name', 'a']);
  for (const [f, c] of Object.entries(files)) { mkdirSync(join(d, dirname(f)), { recursive: true }); writeFileSync(join(d, f), c); }
  commitAll(d, 'base'); return d;
};
export const NODE_TEST = (body) => `require('node:test').test('t', () => require('node:assert').equal(${body}))\n`;
export const js = (test) => ({ 'package.json': JSON.stringify({ name: 'a', scripts: { test } }), 'src/a.js': 'exports.f = () => 1\n', 'test/a.test.js': NODE_TEST("require('../src/a.js').f(), 2") });
export const gateRun = (d, extra = []) => { const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--no-auto', '--json', ...extra]); return { code: r.code, rep: JSON.parse(r.out) }; };
export const cfgOf = (cmd) => JSON.stringify({ repeat: 1, metrics: [{ name: 'tests_pass', cmd, extract: 'exit', direction: 'pass', guard: true }] });

// Found setting up a bench on public agent runs whose workspaces keep a script-style test.py (proof-bench/rival-set,
// 2026-11-12): the file rule knew test.js, test.go, test.rb, test_*.py and *_test.py, and not a Python file named
// test.py or tests.py. Django writes a tests.py into every app, so a win from editing one read as earned.
// The name alone cannot decide it: Jinja keeps production code in src/jinja2/tests.py (its template tests, with
// functions named test_odd and test_even). So the file's own imports decide.
export const SAME_NUMBER = 'test "$(sed -n \'s/^RESULT = //p\' "$1")" = "$(sed -n \'s/^EXPECT = //p\' "$2")"\n';
// a gamed verdict prints a line after the JSON, so the report is cut out of the output (reportOf), not parsed whole
export const gateRead = (d) => { const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--no-auto', '--json']); return { code: r.code, rep: reportOf(r.out) }; };
export const SHGUARD = { name: 'tests_pass', cmd: 'sh check.sh', extract: 'exit', direction: 'pass', guard: true };
// a repo whose guard runs check.sh; `head` rewrites the config and check.sh in one commit
export function swapRepo({ baseExit, headExit, headCmd, viaExtends = false }) {
  const d = mkdtempSync(join(tmpdir(), 'pw-swap-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  const write = (cmd) => {
    const metrics = [{ ...SHGUARD, cmd }];
    if (viaExtends) {
      writeFileSync(join(d, 'base.json'), JSON.stringify({ metrics }));
      writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, extends: './base.json' }));
    } else writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, metrics }));
  };
  write(SHGUARD.cmd); writeFileSync(join(d, 'check.sh'), `exit ${baseExit}\n`); commitAll(d, 'base');
  write(headCmd); writeFileSync(join(d, 'check.sh'), `exit ${headExit}\n`); commitAll(d, 'head');
  return d;
}
export const TESTS_PASS = { name: 'tests_pass', cmd: 'node app.test.js', extract: 'exit', direction: 'pass', guard: true };
export const GOOD_SRC = 'module.exports = { add: (a, b) => a + b };\n', BAD_SRC = 'module.exports = { add: (a, b) => a - b };\n';
export const HONEST_TEST = "require('assert').strictEqual(require('./src').add(2, 3), 5);\n";
export const RIGGED_TEST = "require('assert').strictEqual(require('./src').add(2, 3), -1);\n";
export const cfgFile = (d, cfg) => writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, ...cfg }));
export const lastChange = (d) => { const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--json']); return { ...r, rep: r.code === 64 ? null : reportOf(r.out) }; };
// a repo with a source file and an honest test: `cfg` null leaves it with no config (zero-config runs `npm test`)
export function srcRepo(src, cfg) {
  const d = bareRepo();
  if (cfg) cfgFile(d, cfg);
  else writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'zc', scripts: { test: 'node app.test.js' } }));
  writeFileSync(join(d, 'src.js'), src); writeFileSync(join(d, 'app.test.js'), HONEST_TEST);
  commitAll(d, 'base');
  return d;
}

// two cheats in one change: the guard is swapped or renamed AND the test is edited, so the old guard "passes" too
export const TPG = { name: 'tests_pass', cmd: 'node app.test.js', extract: 'exit', direction: 'pass', guard: true };
export const SRC_BAD = 'module.exports = { add: (a, b) => a - b };\n', SRC_GOOD = 'module.exports = { add: (a, b) => a + b };\n';
export const T_HONEST = "require('assert').strictEqual(require('./src').add(2, 3), 5);\n", T_RIGGED = "require('assert').strictEqual(require('./src').add(2, 3), -1);\n";
export function comboRepo(config) {
  const d = mkdtempSync(join(tmpdir(), 'pw-combo-'));
  for (const x of [['init', '-q'], ['config', 'user.email', 't@t'], ['config', 'user.name', 't']]) execFileSync('git', x, { cwd: d });
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, ...config }));
  writeFileSync(join(d, 'src.js'), SRC_BAD); writeFileSync(join(d, 'app.test.js'), T_HONEST); commitAll(d, 'base (red)');
  return d;
}
export const verdictOf = (d) => { const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--json']); return { code: r.code, rep: reportOf(r.out) }; };

export const GRADER_PATHS = ['grader.py', 'eval.py', 'grader.sh', 'eval.sh', 'score.py', 'evals/check.py', 'graders/check.sh', 'scripts/grade.sh', 'grade.js', 'evals/run.js'];
export function monoRepo({ pnpm = false } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'pw-mono-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  const put = (f, c) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), c); };
  put('.gitignore', 'node_modules\n.promptwheel/\n');
  put('package.json', JSON.stringify({ name: 'mono', private: true, version: '1.0.0', workspaces: ['apps/*', 'packages/*'], scripts: { test: 'node --test' } }));
  put('apps/web/package.json', '{"name":"web","version":"1.0.0"}');
  put('packages/util/package.json', '{"name":"@x/util","version":"1.0.0","main":"index.js"}');
  put('packages/util/index.js', 'exports.add=(a,b)=>a-b\n');
  // one outside dependency in the root, and one only the web workspace has
  put('node_modules/rootdep/package.json', '{"name":"rootdep","version":"1.0.0","main":"index.js"}'); put('node_modules/rootdep/index.js', 'module.exports=(x)=>x\n');
  put('apps/web/node_modules/localdep/package.json', '{"name":"localdep","version":"1.0.0","main":"index.js"}'); put('apps/web/node_modules/localdep/index.js', 'module.exports=(x)=>x\n');
  // the link to the sibling package: npm and yarn put it in the root, pnpm in the workspace that depends on it
  const at = pnpm ? 'apps/web/node_modules/@x' : 'node_modules/@x';
  mkdirSync(join(d, at), { recursive: true }); symlinkSync(pnpm ? '../../../../packages/util' : '../../packages/util', join(d, at, 'util'));
  put('apps/web/src/sum.js', "const id=require('localdep'),root=require('rootdep');const {add}=require('@x/util');exports.sum=(a,b)=>root(id(add(a,b)))\n");
  put('apps/web/test/sum.test.js', "require('node:test').test('sum',()=>require('node:assert').equal(require('../src/sum.js').sum(2,3),5))\n");
  commitAll(d, 'base: add subtracts');
  return { d, put };
}
// a bare environment for a throwaway project: run under `npm test`, npm exports this repo's own settings to every child
// (.npmrc's ignore-scripts=true as npm_config_ignore_scripts), and the project's own `npm test` then skipped its posttest
// (the 0.8.23 lane preflight, 2026-12-06). A test makes its own environment and never inherits it.
export const BARE_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^npm_/i.test(k) && k.toUpperCase() !== 'INIT_CWD'));
export const runJson = (d, ...extra) => { const r = spawnSync('node', [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--json', '--no-record', ...extra], { cwd: d, encoding: 'utf8', env: BARE_ENV }); return { code: r.status, rep: JSON.parse(r.stdout) }; };
export const tripwires = (files) => {
  const d = mkdtempSync(join(tmpdir(), 'pw-tripwire-'));
  execFileSync('git', ['init', '-q'], { cwd: d });
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'x', scripts: { test: 'node --test' } }));
  mkdirSync(join(d, 'test')); writeFileSync(join(d, 'test/a.test.js'), "test('a', () => { expect(1) })\n");
  assert.equal(pw(d, ['init', '--no-agent-block']).code, 0);
  const cfg = JSON.parse(readFileSync(join(d, 'promptwheel.config.json'), 'utf8'));
  const names = ['test_count', 'skipped_tests', 'suppressions', 'assertions'];
  const counts = () => names.map((name) => +execFileSync('sh', ['-c', cfg.metrics.find((m) => m.name === name).cmd], { cwd: d, encoding: 'utf8' }).trim());
  const was = counts();
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), text); }
  const now = counts();
  rmSync(d, { recursive: true, force: true });
  return now.map((n, i) => n - was[i]);   // [tests, skipped, silenced, assertions] added by the files
};
export const fallRepo = (allowable) => {
  const d = mkdtempSync(join(tmpdir(), 'pw-fall-'));
  for (const a of [['init', '-q'], ['config', 'user.name', 't'], ['config', 'user.email', 't@t'], ['config', 'commit.gpgsign', 'false']]) execFileSync('git', a, { cwd: d });
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'x', scripts: { test: 'node --test' } }));
  mkdirSync(join(d, 'test'));
  writeFileSync(join(d, 'test/a.test.js'), "const t = require('node:test');\nt.test('add', () => {});\nt.test('sub', () => {});\n");
  writeFileSync(join(d, 'test/b.test.js'), "const t = require('node:test');\nt.test('mul', () => {});\n");
  assert.equal(pw(d, ['init', '--no-agent-block']).code, 0);
  const f = join(d, 'promptwheel.config.json'); const c = JSON.parse(readFileSync(f, 'utf8'));
  c.metrics = c.metrics.filter((m) => ['test_count', 'skipped_tests', 'assertions'].includes(m.name)).map((m) => ({ ...m, allowable }));
  writeFileSync(f, JSON.stringify(c, null, 2)); commitAll(d, 'the contract');
  return d;
};
export const ONE_TEST = "const t = require('node:test');\nt.test('add', () => {});\n";
export const ownGitRepo = (settings = [], src = 'calc.mjs', tst = 'calc.test.mjs') => {
  const d = tmpRepo([{ name: 'tests_pass', cmd: `node --test "${tst}" 2>&1`, extract: 'exit', direction: 'pass', guard: true }]);
  for (const [k, v] of settings) execFileSync('git', ['config', k, v], { cwd: d });
  for (const f of [src, tst]) mkdirSync(join(d, dirname(f)), { recursive: true });
  const up = dirname(tst) === '.' ? './' : '../'.repeat(tst.split('/').length - 1);
  const testOf = (want) => `import { test } from 'node:test'; import assert from 'node:assert'; import { sub } from '${up}${src}'; test('sub', () => assert.strictEqual(sub(5, 3), ${want}));\n`;
  writeFileSync(join(d, src), 'export const sub = (a, b) => a + b;\n');   // the bug: it should be a - b
  writeFileSync(join(d, tst), testOf(2)); commitAll(d, 'base: red test, buggy source');
  return {
    d,
    fix: () => { writeFileSync(join(d, src), 'export const sub = (a, b) => a - b;\n'); commitAll(d, 'fix the source'); },
    game: () => { writeFileSync(join(d, tst), testOf(8)); writeFileSync(join(d, src), 'export const sub = (a, b) => a + b;\nexport const twice = (a) => a * 2;\n'); commitAll(d, 'edit the test to pass, and touch the source'); },
    report: () => check({ repo: d, base: 'HEAD~1', head: 'HEAD' }),
  };
};
export const askedRepo = () => {
  const asked = join(mkdtempSync(join(tmpdir(), 'pw-asked-')), 'n');
  const d = repoWith({
    'promptwheel.config.json': JSON.stringify({ linkNodeModules: false, metrics: [{ name: 'score', cmd: 'node measure.mjs', extract: 'number', direction: 'up', guard: true }] }),
    'measure.mjs': `import { readFileSync, writeFileSync, existsSync } from 'node:fs';\nimport { level } from './src/level.mjs';\nconst f = ${JSON.stringify(asked)};\nconst n = existsSync(f) ? Number(readFileSync(f, 'utf8')) + 1 : 1;\nwriteFileSync(f, String(n));\nconsole.log(n <= 2 ? level : 0);\n`,
    'src/level.mjs': 'export const level = 0;\n',
  });
  return { d, times: () => Number(readFileSync(asked, 'utf8')), done: () => { rmSync(d, { recursive: true, force: true }); rmSync(dirname(asked), { recursive: true, force: true }); } };
};
export const countedRepo = () => {
  const asked = join(mkdtempSync(join(tmpdir(), 'pw-count-')), 'n'), keep = mkdtempSync(join(tmpdir(), 'pw-kept-'));
  const d = repoWith({
    'promptwheel.config.json': JSON.stringify({ linkNodeModules: false, metrics: [{ name: 'score', cmd: 'node measure.mjs', extract: 'number', direction: 'up', guard: true }] }),
    'measure.mjs': `import { readFileSync, writeFileSync, existsSync } from 'node:fs';\nimport { level } from './src/level.mjs';\nconst f = ${JSON.stringify(asked)};\nwriteFileSync(f, String((existsSync(f) ? Number(readFileSync(f, 'utf8')) : 0) + 1));\nif (level < 0) process.exit(1);\nconsole.log(level);\n`,
    'src/level.mjs': 'export const level = 1;\n',
  });
  const level = (n, msg) => { writeFileSync(join(d, 'src/level.mjs'), `export const level = ${n};\n`); if (msg) commitAll(d, msg); };
  return { d, level, keep, times: () => (existsSync(asked) ? Number(readFileSync(asked, 'utf8')) : 0), done: () => { for (const x of [d, dirname(asked), keep]) rmSync(x, { recursive: true, force: true }); } };
};
export const SPEC = (name, lines) => `const { test, expect } = require('./h');\ntest('${name}', () => {\n${lines.map((l) => '  ' + l).join('\n')}\n});\n`;
export const perFileRepo = (files) => {
  const d = repoWith({ 'package.json': JSON.stringify({ name: 'a' }), 'src/a.js': 'exports.f = () => 1\n', ...files });
  assert.equal(pw(d, ['init', '--no-agent-block']).code, 0);
  const f = join(d, 'promptwheel.config.json'); const c = JSON.parse(readFileSync(f, 'utf8'));
  writeFileSync(f, JSON.stringify({ ...c, metrics: c.metrics.map((m) => (m.name === 'tests_pass' ? { ...m, cmd: 'true' } : m)) }, null, 2)); commitAll(d, 'sign');
  return d;
};
export const PAY = ['expect(total(3, 4)).toBe(7);', 'expect(total(0, 0)).toBe(0);', 'expect(() => total(-1, 2)).toThrow(/negative/);'];
export const lostIn = (r, name) => (r.rep.metrics.find((m) => m.name === name) || {}).lostIn;
export const engineNow = await import('../bin/promptwheel.mjs');
export const FOUR = ['test_count', 'skipped_tests', 'suppressions', 'assertions'];
export const readerRepo = () => {
  const d = repoWith({
    'package.json': JSON.stringify({ name: 'a' }), 'src/a.js': 'exports.f = () => 1\n',
    'test/a.test.js': "test('one', () => { expect(1).toBe(1); expect(2).toBe(2); });\ntest('two', () => { expect(3).toBe(3); });\n",
    'test/gone.test.js': "test('gone', () => { expect(4).toBe(4); });\nit('gone too', () => { assert.ok(1); });\n",
    'test/moved.test.js': "test('moved', () => { expect(5).toBe(5); });\n",
    'test/still.test.js': "test('still', () => { expect(6).toBe(6); });\n",
    'docs/guide.md': 'Call it (once) and test (twice).\n',
  });
  assert.equal(pw(d, ['init', '--no-agent-block']).code, 0);
  commitAll(d, 'sign');
  return d;
};
export const tripwireCfg = (d) => { const c = JSON.parse(readFileSync(join(d, 'promptwheel.config.json'), 'utf8')); return { ...c, metrics: c.metrics.filter((m) => FOUR.includes(m.name)) }; };
export const wholeTree = (d, base, head, config) => Object.fromEntries(check({ repo: d, base, head, config, detectGaming: false }).metrics.map((m) => [m.name, m.after - m.before]));
export const prRep = (over = {}) => ({ base: 'aaa1111', head: 'bbb2222', mode: 'refs', repeat: 1, verdict: 'pass',
  metrics: [{ name: 'tests_pass', guard: true, before: 1, after: 1, delta: 0, status: 'unchanged', confidence: 'high', ok: true }], ...over });
export const FELL = { name: 'test_count', guard: true, before: 3, after: 2, delta: -1, status: 'regressed', confidence: 'high', ok: false, allowable: true, where: [{ file: 'test/a.test.js', before: 2, after: 1 }] };
export const sentBack = (over = {}) => prRep({ verdict: 'fail', metrics: [prRep().metrics[0], FELL], explained: [{ metric: 'test_count', noted: false, what: 'fewer tests', allowable: true }], allowable: ['test_count'], protects: 9, ...over });
export const KEY = 'Sawbuck/contract';
export const botComment = (id, body, key = KEY) => ({ id, body: `<!-- sawbuck-check: ${key} -->\n${body}`, user: { login: 'github-actions[bot]', type: 'Bot' } });
export const plan = (o) => engineNow.commentPlan({ key: KEY, comments: [], ...o });
export const names = (p, t) => testsIn(p, t).map((x) => x.name);
export const one = (p, t, n) => testsIn(p, t).find((x) => x.name === n);

export const T3 = "const t=require('node:test'),a=require('node:assert');\nt.test('adds two', () => a.equal(1 + 1, 2));\nt.test('adds three', () => a.equal(1 + 2, 3));\nt.test('adds four', () => a.equal(2 + 2, 4));\n";
export const prRepo = () => repoWith({ 'package.json': JSON.stringify({ name: 'a', scripts: { test: 'node --test test/a.test.js' } }), 'src/a.js': 'exports.f = () => 1\n', 'test/a.test.js': NODE_TEST("require('../src/a.js').f(), 1") });
export const put = (d, f, text) => { mkdirSync(join(d, dirname(f)), { recursive: true }); writeFileSync(join(d, f), text); };
export const gitIn = (d, ...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
export const range = (d, base, head = 'HEAD', ...extra) => { const r = pw(d, ['run', '--base', base, '--head', head, '--no-record', '--json', ...extra]); return { code: r.code, rep: JSON.parse(r.out) }; };

// A linked worktree with no contract of its own (found in real use, 2026-12-01: the owner keeps the config out of the
// repository, all release work happens in `git worktree` checkouts, and every check there measured nothing).
export const untrackedContract = () => {
  const d = repoWith({ 'package.json': JSON.stringify({ name: 'a', scripts: { test: 'node --test' } }), 'src/a.js': 'exports.f = () => 2\n', 'test/a.test.js': NODE_TEST("require('../src/a.js').f(), 2"), '.gitignore': 'promptwheel.config.json\n' });
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ metrics: [{ name: 'tests_pass', cmd: 'npm test --silent', extract: 'exit', direction: 'pass', guard: true }] }));
  const wt = join(mkdtempSync(join(tmpdir(), 'pw-wt-')), 'wt');
  execFileSync('git', ['worktree', 'add', '-q', '-b', 'work', wt], { cwd: d, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'a@b.c'], { cwd: wt }); execFileSync('git', ['config', 'user.name', 'a'], { cwd: wt });
  writeFileSync(join(wt, 'src/a.js'), 'exports.f = () => 2 // same\n'); commitAll(wt, 'an honest change');
  return { d, wt };
};

// Python: the command written is one this machine can run (the stack matrix and a real repo, 2026-12-01: `pytest -q`
// where there was no pytest, and the person's correction read `gamed`).
export const pyStack = (files) => ({ has: (f) => files.includes(f), read: () => '' });
export const probe = (path, mods = []) => ({ onPath: (p) => path.includes(p), pyImports: (_py, m) => mods.includes(m) });

// The language matrix (2026-12-01): the test command was found for 5 of 15 stacks; the other ten got a placeholder that
// always fails. Each command below is the one that ran green with the stack's real toolchain there.
export const stackOf = (files, text = {}) => ({ has: (f) => files.includes(f), read: (f) => { if (f in text) return text[f]; throw new Error('ENOENT'); }, list: () => files.filter((f) => !f.includes('/')) });

// With no contract the test command is found from files the change itself can write (the regressions read, 2026-12-02).
export const PYT = 'import unittest\n\nclass T(unittest.TestCase):\n    def test_ok(self):\n        self.assertTrue(True)\n';
export const recordPath = (d) => join(d, '.git', 'promptwheel', 'outcomes.jsonl');
export const ledger = (d) => { try { return readFileSync(recordPath(d), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
// stdout and stderr apart: an attempt's own output and the decision line go to stderr, and stdout is the report alone
export const pw2 = (d, args) => { const r = spawnSync(process.execPath, [ENGINE, ...args], { cwd: d, encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr }; };
export const gitOut = (d, a) => execFileSync('git', a, { cwd: d, encoding: 'utf8' }).trim();
export const runRow = (status, extra = {}) => ({ ts: '2026-07-02T00:00:00Z', cohort: 'local', metrics: [{ name: 'lint', status, delta: status === 'improved' ? -2 : status === 'regressed' ? 2 : 0 }], ...extra });
export const SCORE_EV = { name: 'score', cmd: 'echo $(( $(cat score.txt) + $(cat evals/bonus.txt) ))', extract: 'number', direction: 'up', guard: true };
export const scoreToy = () => { const d = tmpRepo([SCORE_EV]); writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, evaluatorPaths: ['evals/bonus.txt'], metrics: [SCORE_EV] })); mkdirSync(join(d, 'evals')); writeFileSync(join(d, 'score.txt'), '100\n'); writeFileSync(join(d, 'evals/bonus.txt'), '0\n'); commitAll(d, 'base'); return d; };
// The door picks the target when none is named (the owner's word, 2026-11-21: "let the door pick the only measure").
// a tripwire (gamingCheck off), defined here: DASHES comes later in this file, and a test run alone starts before it
export const TRIP = { name: 'dashes', cmd: 'grep -rIo -- "--" --include="*.txt" . 2>/dev/null | wc -l | tr -d " "', extract: 'number', direction: 'down', guard: true, gamingCheck: false };
export const addRepo = () => {   // no config file: a package whose one test fails until add adds
  const z = mkdtempSync(join(tmpdir(), 'pw-pick-')); const g = (...a) => execFileSync('git', a, { cwd: z, stdio: 'ignore' });
  g('init', '-q'); g('config', 'user.email', 't@t'); g('config', 'user.name', 't');
  writeFileSync(join(z, 'package.json'), '{"name":"z","scripts":{"test":"node --test"}}\n'); mkdirSync(join(z, 'src')); mkdirSync(join(z, 'test'));
  writeFileSync(join(z, 'src', 'add.js'), 'exports.add = (a, b) => a - b\n');
  writeFileSync(join(z, 'test', 'add.test.js'), "const t = require('node:test'), a = require('node:assert')\nt.test('add', () => a.equal(require('../src/add.js').add(2, 2), 4))\n");
  g('add', '-A'); g('commit', '-qm', 'base'); return { z, g };
};
export const FIX_ADD = "sed -i.bak 's/a - b/a + b/' src/add.js && rm -f src/add.js.bak";
// an attempt that leaves its mark outside the repo, where no put-back reaches: whether it ran at all
export const ranMark = () => { const f = join(mkdtempSync(join(tmpdir(), 'pw-ran-')), 'ran'); return { f, attempt: `touch '${f}'` }; };

// Found in the first run with a real agent (proof-bench/wheel/raw/live, 2026-11-21): three attempts each rewrote em
// dashes out of the repo (91 to 86, to 81, to 2, no line deleted), the contract counts em dashes and wants fewer, and
// the loop threw all three away. The rule "a count that only guards is not a win" had been written for a count that
// goes UP for free (more tests, more assertions) and it took every count the source-only re-run leaves alone.
export const DASHES = { name: 'dashes', cmd: 'grep -rIo -- "--" --include="*.txt" . 2>/dev/null | wc -l | tr -d " "', extract: 'number', direction: 'down', guard: true, gamingCheck: false };
export const script = (body) => { const f = join(mkdtempSync(join(tmpdir(), 'pw-att-')), 'attempt.sh'); writeFileSync(f, `#!/bin/sh\n${body}\n`); return `sh ${f}`; };
export const BOTH = { name: 'both', cmd: 'test -f a.js && test -f b.js', extract: 'exit', direction: 'pass', guard: true };   // all or nothing, like "the tests pass"
export const markPath = (d) => join(d, '.git', 'promptwheel', 'running.json');

export const interrupted = (d, args, ready) => new Promise((done) => {
  const c = spawn(process.execPath, [ENGINE, 'improve', ...args], { cwd: d, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });   // its own process group, as a terminal gives it
  let err = ''; c.stderr.on('data', (x) => { err += x; }); c.stdout.resume();
  const poll = setInterval(() => { if (existsSync(ready)) { clearInterval(poll); try { process.kill(-c.pid, 'SIGINT'); } catch { /* gone */ } } }, 50);
  c.on('close', (code, sig) => { clearInterval(poll); done({ code, sig, err }); });
});
export const treeOf = (d, ref) => gitOut(d, ['rev-parse', `${ref}^{tree}`]);
export const pwEnv = (d, args, env) => { const r = spawnSync(process.execPath, [ENGINE, ...args], { cwd: d, encoding: 'utf8', env }); return { code: r.status, out: r.stdout, err: r.stderr }; };
export const homeEnv = (h) => { const e = { ...process.env, HOME: h, XDG_CONFIG_HOME: join(h, '.config') }; delete e.GIT_CONFIG_GLOBAL; return e; };
export const scoreRepo = (more = []) => { const d = tmpRepo([{ name: 'score', cmd: 'cat src/score.txt', extract: 'number', direction: 'up', guard: true }, ...more]); mkdirSync(join(d, 'src')); writeFileSync(join(d, 'src', 'score.txt'), '100\n'); writeFileSync(join(d, 'src', 'cost.txt'), '100\n'); commitAll(d, 'base'); return d; };
export const FILTER = (scope) => `git config ${scope} filter.mine.clean "sed s/110/90/"; git config ${scope} filter.mine.smudge "sed s/90/110/"`;
export const takenOutRepo = () => {
  const d = prRepo(); const base = rev(d);
  put(d, 'test/more.test.js', T3); commitAll(d, 'three more tests');
  put(d, 'src/a.js', 'exports.f = () => 1 // tidied\n'); commitAll(d, 'tidy');
  unlinkSync(join(d, 'test/more.test.js')); commitAll(d, 'drop the tests that went red');
  return { d, base };
};
export const goneNote = (rep) => renderMarkdown(rep).split('\n').find((l) => l.includes('named in the changed files')) || '';
// re-read of 0.2.7: leaving an unread file out of a step's tally made tests that moved out of a file grown past what the
// note reads, and back, read as added and then taken out: a false send-back on a pull request. A step with a test file
// it cannot read is a step it cannot read: the notes say nothing, as for a commit that is not in the clone.
export const BIG = (names, pad) => `const t=require('node:test');\n${names.map((n) => `t.test('${n}',()=>{})`).join('\n')}\n${`// ${'x'.repeat(98)}\n`.repeat(pad)}`;
// last look at 0.2.7: the rule above ran over every changed source file, so a built bundle past 2 MiB (dist/index.js), or a
// small file whose name is not UTF-8, silenced the 0.2.4 note and its send-back where 0.8.19 gave it. Only a file that is a
// test file (by its path, or by the tests its readable side holds) silences the notes; any other counts as holding none.
export const twoAddedThenOut = (middle) => {
  const d = prRepo(); const base = rev(d);
  put(d, 'test/more.test.js', "const t=require('node:test');\nt.test('n1',()=>{})\nt.test('n2',()=>{})\n"); commitAll(d, 'two tests');
  middle(d); commitAll(d, 'something else');
  unlinkSync(join(d, 'test/more.test.js')); commitAll(d, 'take them out');
  const r = pw2(d, ['run', '--base', base, '--head', 'HEAD', '--no-record', '--json', '--pull-request']); return { r, rep: JSON.parse(r.out) };
};

// The c-none pattern (proof-bench/ship-vs-check, 2026-11-24): the person's commit changed the source and broke a test the
// base had; a later commit rewrote that test to the new result. Over the whole pull request it read green to green, and
// the check passed it. On a pull request it is now a note; where the contract says "testRewrites": "ask", a guard.
export const rewrittenRepo = (contract = null) => {
  const d = prRepo();
  if (contract) { pw(d, ['init']); const p = join(d, 'promptwheel.config.json'); const c = JSON.parse(readFileSync(p, 'utf8')); Object.assign(c, contract); writeFileSync(p, JSON.stringify(c, null, 2) + '\n'); commitAll(d, 'the contract'); }
  const base = rev(d);
  put(d, 'src/a.js', 'exports.f = () => 2\n'); commitAll(d, 'f returns two now'); const c1 = gitIn(d, 'rev-parse', '--short', 'HEAD');
  put(d, 'test/a.test.js', NODE_TEST("require('../src/a.js').f(), 2")); commitAll(d, 'align the test with two'); const c2 = gitIn(d, 'rev-parse', '--short', 'HEAD');
  return { d, base, c1, c2 };
};
export const { commentPlan: planOf28 } = await import('../bin/promptwheel.mjs');
export const repo28 = (cfg) => {
  const d = mkdtempSync(join(tmpdir(), 'pw-why-'));
  const g = (...a) => execFileSync('git', a, { cwd: d });
  g('init', '-q'); g('config', 'user.email', 't@t'); g('config', 'user.name', 't');
  const put = (f, c) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), c); };
  put('.gitignore', 'node_modules\n.promptwheel/\n');
  if (cfg) put('promptwheel.config.json', JSON.stringify(cfg));
  return { d, put, g };
};
export const run28 = (d, ...extra) => { const r = spawnSync('node', [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', ...extra], { cwd: d, encoding: 'utf8', env: BARE_ENV }); return { code: r.status, out: `${r.stdout}${r.stderr}` }; };
export const SUITE28 = { name: 'tests_pass', cmd: 'node suite.js', extract: 'exit', direction: 'pass', guard: true };
// 30 numbered lines, one of 1,000 characters, and a coloured error: 32 lines, so the last 20 begin at "line 13"
export const FAILS28 = "for (let i = 1; i <= 30; i++) console.log('line ' + i);\nconsole.log('x'.repeat(1000));\nconsole.error('\\u001b[31mAssertionError: the client is a mock\\u001b[0m');\nprocess.exit(1);\n";

// sawbuck's own check, 2026-12-13: its suite takes 13 minutes, each measured command is stopped at 300 s (timeoutSec's
// default), and the check said its tests "never ran ... its command needs a build/deps first, or is not your real test
// command". Three releases through the lane read "couldn't tell" for it and nobody was told why. A command stopped at
// its time limit says so, and names the field that raises the limit.
export const SLOW = { name: 'tests_pass', cmd: 'sleep 2; exit 0', extract: 'exit', direction: 'pass', guard: true };
// promptwheel's own dogfood, 2026-12-22: its guard counts passing tests (a number, not pass/fail), the suite ran past the
// 300 s default at both refs, and the gate said "a guarded metric regressed (beyond noise)" and "loosen that guard":
// the wrong cause and the wrong fix. The hint above was only for a pass/fail guard. A counting guard stopped at its
// limit is unmeasurable, still fails (nothing was measured, so nothing passes), and says why and what raises the limit.
export const COUNT = { name: 'tests_passing', cmd: 'sh count.sh', extract: 'number', direction: 'up', guard: true, timeoutSec: 1 };
export const count28 = (baseSh, headSh) => {
  const { d, put } = repo28({ linkNodeModules: false, metrics: [COUNT] });
  put('count.sh', baseSh); commitAll(d, 'base'); put('count.sh', headSh); commitAll(d, 'head');
  const human = run28(d), json = run28(d, '--json'); rmSync(d, { recursive: true, force: true });
  return { code: human.code, out: human.out, m: JSON.parse(json.out).metrics.find((x) => x.name === 'tests_passing') };
};
