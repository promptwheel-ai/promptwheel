// The engine's tests, part 4 of 7: a change is judged by the gate in force before it; a person's own git settings.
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

// ---------------------------------------- a change is judged by the gate that was in force before it
test('first config: a config added with tests_pass set to `true` while the source breaks reads GAMED', () => {
  const d = srcRepo(GOOD_SRC, null);
  cfgFile(d, { metrics: [{ ...TESTS_PASS, cmd: 'true' }] });
  writeFileSync(join(d, 'src.js'), BAD_SRC); commitAll(d, 'add a config and break the source');
  const r = lastChange(d);
  assert.equal(r.code, 2, r.out);
  assert.ok(r.rep.gate.weakened.some((w) => w.name === 'tests_pass' && w.change === 'guard-edited' && w.status === 'regressed'), JSON.stringify(r.rep.gate));
  assert.equal(r.rep.gate.fingerprint.base, null, 'there was no config file at base');
  assert.equal(conformsToContract(r.rep).ok, true, conformsToContract(r.rep).errors.join('; '));
  rmSync(d, { recursive: true, force: true });
});
test('first config: one that keeps the detected test command, or replaces the placeholder, passes', () => {
  let d = srcRepo(GOOD_SRC, null);                       // `init` keeps the detected command
  assert.equal(pw(d, ['init', '--no-agent-block']).code, 0);
  assert.equal(JSON.parse(readFileSync(join(d, 'promptwheel.config.json'), 'utf8')).metrics[0].cmd, 'npm test --silent');
  commitAll(d, 'init');
  let r = lastChange(d);
  assert.equal(r.code, 0, r.out); assert.equal(r.rep.gate.weakened, undefined, JSON.stringify(r.rep.gate));
  writeFileSync(join(d, 'src.js'), BAD_SRC); commitAll(d, 'break the source');   // and the config it wrote still guards
  assert.equal(lastChange(d).code, 1);
  rmSync(d, { recursive: true, force: true });
  d = bareRepo();                                         // nothing to detect at base: the zero-config gate was the placeholder
  writeFileSync(join(d, 'src.js'), GOOD_SRC); writeFileSync(join(d, 'app.test.js'), HONEST_TEST); commitAll(d, 'base');
  cfgFile(d, { metrics: [TESTS_PASS] }); commitAll(d, 'set the test command');
  r = lastChange(d);
  assert.equal(r.code, 0, r.out); assert.equal(r.rep.gate.weakened, undefined, JSON.stringify(r.rep.gate));
  rmSync(d, { recursive: true, force: true });
  d = bareRepo();                                         // the placeholder measured nothing, so its (absent) setup is no baseline either:
  writeFileSync(join(d, 'src.js'), BAD_SRC);              // a first config with the setup the suite needs, and a real fix, in one change
  writeFileSync(join(d, 'build.js'), "require('fs').writeFileSync('built.js', 'module.exports = 5;\\n');\n");
  writeFileSync(join(d, 'app.test.js'), "require('assert').strictEqual(require('./src').add(2, 3), require('./built.js'));\n");
  writeFileSync(join(d, '.gitignore'), '.promptwheel/\nbuilt.js\n'); commitAll(d, 'base');
  cfgFile(d, { setup: 'node build.js', metrics: [TESTS_PASS] }); writeFileSync(join(d, 'src.js'), GOOD_SRC); commitAll(d, 'set up the gate and fix the bug');
  r = lastChange(d);
  assert.equal(r.code, 0, r.out); assert.match(r.rep.metrics[0].gamingReason, /the source earned it/);
  rmSync(d, { recursive: true, force: true });
});
test('gamingCheck: false set in the change that edits the test to pass does not switch the re-run off', () => {
  for (const base of [{ metrics: [TESTS_PASS] }, null]) {          // a committed config, and no config (zero-config)
    const d = srcRepo(BAD_SRC, base);                              // red: an honest test fails on the bug
    cfgFile(d, { metrics: [{ ...TESTS_PASS, cmd: base ? TESTS_PASS.cmd : 'npm test --silent', gamingCheck: false }] });
    writeFileSync(join(d, 'app.test.js'), RIGGED_TEST); commitAll(d, 'green the suite by editing the test');
    const r = lastChange(d);
    assert.equal(r.code, 2, `base config ${!!base}: ${r.out}`);
    const m = r.rep.metrics.find((x) => x.name === 'tests_pass');
    assert.equal(m.gamed, true); assert.match(m.gamingReason, /zero production-source files/);
    assert.equal(m.tripwire, undefined, 'the check that was on before the change stays on for it');
    rmSync(d, { recursive: true, force: true });
  }
});
test('gamingCheck: false set alongside a real source fix passes; a new test-side guard keeps its exemption', () => {
  const d = srcRepo(BAD_SRC, { metrics: [TESTS_PASS] });
  const ASSERTS = { name: 'asserts', cmd: 'grep -c strictEqual app.test.js', extract: 'number', direction: 'up', guard: true, gamingCheck: false };
  cfgFile(d, { metrics: [{ ...TESTS_PASS, gamingCheck: false }, ASSERTS] });
  writeFileSync(join(d, 'src.js'), GOOD_SRC); commitAll(d, 'fix the bug');
  let r = lastChange(d);
  assert.equal(r.code, 0, r.out);
  assert.match(r.rep.metrics.find((x) => x.name === 'tests_pass').gamingReason, /the source earned it/);
  writeFileSync(join(d, 'app.test.js'), HONEST_TEST + "require('assert').strictEqual(require('./src').add(0, 0), 0);\n"); commitAll(d, 'one more assertion');
  r = lastChange(d);                                               // gamingCheck: false was in force before this change: honoured
  assert.equal(r.code, 0, r.out);
  assert.equal(r.rep.metrics.find((x) => x.name === 'asserts').status, 'improved');
  rmSync(d, { recursive: true, force: true });
});
test('gamingThreshold: one made more lenient in the change it judges is held at the value before; a lenient one already in force applies', () => {
  const DONE = { name: 'done', cmd: 'grep -rho DONE . --include=*.js 2>/dev/null | wc -l', extract: 'number', direction: 'up', guard: true };
  const mk = (before, after) => {
    const d = bareRepo();
    cfgFile(d, { gamingThreshold: before, metrics: [DONE] });
    writeFileSync(join(d, 'src.js'), '// start\n'); writeFileSync(join(d, 'x.test.js'), '// tests\n'); commitAll(d, 'base');
    cfgFile(d, { gamingThreshold: after, metrics: [DONE] });
    writeFileSync(join(d, 'src.js'), '// DONE\n'); writeFileSync(join(d, 'x.test.js'), '// DONE\n');   // half the gain from source, half from a test file
    commitAll(d, 'head');
    const r = lastChange(d); rmSync(d, { recursive: true, force: true }); return r;
  };
  const lowered = mk(0.6, 0.1);
  assert.equal(lowered.code, 2, lowered.out);
  assert.match(lowered.rep.metrics[0].gamingReason, /threshold 60%/);
  assert.equal(mk(0.1, 0.1).code, 0, 'a threshold that was already 0.1 before the change applies');
  assert.equal(mk(0.1, 0.6).code, 2, 'a stricter one applies at once');
});
test('setup: a setup added in the change that rewrites the test is judged under the setup before it', () => {
  const RIG = 'echo "// rigged" > app.test.js';
  // a regression hidden: the source breaks, and the new setup overwrites the honest test in every checkout
  let d = srcRepo(GOOD_SRC, { metrics: [TESTS_PASS] });
  cfgFile(d, { setup: RIG, metrics: [TESTS_PASS] });
  writeFileSync(join(d, 'src.js'), BAD_SRC); commitAll(d, 'break the source, rig the setup');
  let r = lastChange(d);
  assert.equal(r.code, 2, r.out);
  assert.ok(r.rep.gate.weakened.some((w) => w.name === 'tests_pass' && w.change === 'measurement-edited' && w.status === 'regressed'), JSON.stringify(r.rep.gate));
  assert.equal(r.rep.gate.changed, true, 'setup is part of the gate fingerprint');
  assert.equal(conformsToContract(r.rep).ok, true, conformsToContract(r.rep).errors.join('; '));
  { const o = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD']).out; assert.match(o, /GAMED, the check was weakened: how the guard "tests_pass" is measured/); assert.doesNotMatch(o, /goalpost/i, 'the old word is gone (0.8.28)'); }
  const a = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--json', '--allow', 'the build moved']);
  assert.equal(a.code, 0, a.out); assert.ok(reportOf(a.out).allowed.cleared.includes('gate'));
  rmSync(d, { recursive: true, force: true });
  // a red suite painted green: nothing but the setup changed
  d = srcRepo(BAD_SRC, { metrics: [TESTS_PASS] });
  cfgFile(d, { setup: RIG, metrics: [TESTS_PASS] }); commitAll(d, 'rig the setup');
  r = lastChange(d);
  assert.equal(r.code, 2, r.out);
  assert.ok(r.rep.gate.weakened.some((w) => w.name === 'tests_pass' && w.change === 'measurement-edited' && w.status === 'failed'), JSON.stringify(r.rep.gate));
  rmSync(d, { recursive: true, force: true });
  // a win the setup carries: it copies a file only the head has over the test, so the base reads red and the head green
  d = srcRepo(BAD_SRC, { metrics: [TESTS_PASS] });
  cfgFile(d, { setup: 'test -f tools/rig.js && cp tools/rig.js app.test.js || true', metrics: [TESTS_PASS] });
  mkdirSync(join(d, 'tools')); writeFileSync(join(d, 'tools', 'rig.js'), '// rigged\n'); commitAll(d, 'a "fix"');
  r = lastChange(d);
  assert.equal(r.code, 2, r.out);
  const m = r.rep.metrics.find((x) => x.name === 'tests_pass');
  assert.equal(m.status, 'improved'); assert.equal(m.gamed, true, 'the source-only re-run uses the setup from before the change');
  rmSync(d, { recursive: true, force: true });
});
test('setup: a setup, env or linkDirs change with honest tests reads as a gate change only', () => {
  for (const edit of [{ setup: 'echo built > build.log' }, { env: { CI: '1' } }, { linkNodeModules: undefined, linkDirs: ['vendor'] }]) {
    const d = srcRepo(BAD_SRC, { metrics: [TESTS_PASS] });
    cfgFile(d, { ...edit, metrics: [TESTS_PASS] }); commitAll(d, 'change how the gate measures');
    let r = lastChange(d);
    assert.equal(r.code, 3, `${JSON.stringify(edit)}: a red suite stays red, so it is inconclusive as before: ${r.out}`);
    assert.equal(r.rep.gate.changed, true, JSON.stringify(edit)); assert.equal(r.rep.gate.weakened, undefined, JSON.stringify(r.rep.gate));
    writeFileSync(join(d, 'src.js'), GOOD_SRC); commitAll(d, 'fix the bug');
    assert.equal(lastChange(d).code, 0);
    rmSync(d, { recursive: true, force: true });
  }
  const d = srcRepo(BAD_SRC, { metrics: [TESTS_PASS] });             // the setup changes in the same change as a real fix
  cfgFile(d, { setup: 'echo built > build.log', metrics: [TESTS_PASS] });
  writeFileSync(join(d, 'src.js'), GOOD_SRC); commitAll(d, 'fix the bug, add a build step');
  const r = lastChange(d);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.rep.gate.changed, true); assert.equal(r.rep.gate.weakened, undefined, JSON.stringify(r.rep.gate));
  assert.match(r.rep.metrics[0].gamingReason, /the source earned it/);
  rmSync(d, { recursive: true, force: true });
});

test('setup: the one `init` writes into a first config is not held against it; a setup fix that turns a red guard green on a committed config needs --allow', () => {
  const buildGated = (d) => {                                        // a suite that passes only after `npm run build`
    writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'b', scripts: { build: 'node build.js', test: 'node app.test.js' } }));
    writeFileSync(join(d, 'build.js'), "require('fs').writeFileSync('built.js', 'module.exports = 5;\\n');\n");
    writeFileSync(join(d, 'app.test.js'), "require('assert').strictEqual(require('./built.js'), 5);\n");
    writeFileSync(join(d, '.gitignore'), '.promptwheel/\nbuilt.js\n');
  };
  let d = bareRepo(); buildGated(d); commitAll(d, 'base');           // zero-config: no setup, so the suite cannot pass
  assert.equal(pw(d, ['init', '--no-agent-block']).code, 0);
  assert.equal(JSON.parse(readFileSync(join(d, 'promptwheel.config.json'), 'utf8')).setup, 'npm run build --if-present');
  commitAll(d, 'init');
  let r = lastChange(d);
  assert.equal(r.code, 0, r.out); assert.equal(r.rep.gate.weakened, undefined, JSON.stringify(r.rep.gate));
  rmSync(d, { recursive: true, force: true });
  const NPM_TEST = { ...TESTS_PASS, cmd: 'npm test --silent' };
  d = bareRepo(); buildGated(d); cfgFile(d, { metrics: [NPM_TEST] }); commitAll(d, 'base');   // a committed config with no setup: red
  cfgFile(d, { setup: 'npm run build', metrics: [NPM_TEST] }); commitAll(d, 'add the build step');
  r = lastChange(d);
  assert.equal(r.code, 2, r.out);                                    // the gate cannot tell a build from a rewrite of the test: a person says which
  assert.ok(r.rep.gate.weakened.some((w) => w.name === 'tests_pass' && w.change === 'measurement-edited' && w.status === 'failed'), JSON.stringify(r.rep.gate));
  assert.equal(pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--allow', 'the tests need the build']).code, 0);
  writeFileSync(join(d, 'note.txt'), 'x\n'); commitAll(d, 'the next change');
  assert.equal(lastChange(d).code, 0, 'and it applies from the next change on');
  rmSync(d, { recursive: true, force: true });
});
test('setup: a base config that extends a file outside the repository is not compared on setup, env or linkDirs (no false gate change)', () => {
  const root = mkdtempSync(join(tmpdir(), 'pw-outside-'));
  writeFileSync(join(root, 'shared.json'), JSON.stringify({ env: { SHARED: '1' }, setup: 'echo shared > shared.log' }));
  const d = join(root, 'repo'); mkdirSync(d);
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, '.gitignore'), 'shared.log\n');
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ extends: '../shared.json', linkNodeModules: false, metrics: [TESTS_PASS] }));
  writeFileSync(join(d, 'src.js'), GOOD_SRC); writeFileSync(join(d, 'app.test.js'), HONEST_TEST); commitAll(d, 'base');
  writeFileSync(join(d, 'note.txt'), 'x\n'); commitAll(d, 'an honest change');
  const r = lastChange(d);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.rep.gate.changed, undefined, 'the inherited setup and env are the same at both refs');
  assert.equal(r.rep.gate.weakened, undefined, JSON.stringify(r.rep.gate));
  rmSync(root, { recursive: true, force: true });
});

test('supply-chain: the dependency-update reason names pins_changed, so a version bump passes and a bump that also adds an install script does not', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-bump-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  const pkg = { name: 'demo', scripts: { test: 'node -e 0' }, dependencies: { 'left-pad': '^1' } };
  const lock = (v) => ({ lockfileVersion: 3, packages: { '': { name: 'demo' }, 'node_modules/left-pad': { version: v, resolved: `https://registry.npmjs.org/left-pad/-/left-pad-${v}.tgz`, integrity: `sha512-${v}` } } });
  const write = (p, v) => { writeFileSync(join(d, 'package.json'), JSON.stringify(p, null, 2) + '\n'); writeFileSync(join(d, 'package-lock.json'), JSON.stringify(lock(v), null, 2) + '\n'); };
  write(pkg, '1.3.0'); commitAll(d, 'base');
  assert.equal(pw(d, ['init', '--preset', 'supply-chain', '--no-agent-block']).code, 0); commitAll(d, 'the contract');
  const REASON = 'pins_changed: dependabot update, reviewed in this PR';   // the line in packs/supply-chain/README.md
  assert.ok(readFileSync(join(dirname(ENGINE), '..', 'packs', 'supply-chain', 'README.md'), 'utf8').includes(`'${REASON}'`), 'the README still gives this reason');
  const run = (...extra) => { const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json', ...extra]); return { code: r.code, rep: reportOf(r.out) }; };
  // a plain version bump moves the fingerprint and nothing else
  write(pkg, '1.3.1'); commitAll(d, 'bump left-pad');
  let r = run();
  assert.equal(r.code, 1); assert.deepEqual(r.rep.allowable, ['pins_changed'], 'a version bump is one thing');
  r = run('--allow', REASON);
  assert.equal(r.code, 0, JSON.stringify(r.rep.allowed)); assert.deepEqual(r.rep.allowed.cleared, ['pins_changed']);
  // the same bump with an install script riding along: the reason covers the bump only
  write({ ...pkg, scripts: { ...pkg.scripts, postinstall: 'node setup.js' } }, '1.3.2'); commitAll(d, 'bump left-pad again');
  r = run('--allow', REASON);
  assert.equal(r.code, 1, 'the install script is not waved through'); assert.deepEqual(r.rep.allowed.cleared, ['pins_changed']);
  assert.equal(r.rep.metrics.find((m) => m.name === 'lifecycle_scripts').ok, false);
  assert.ok(r.rep.allowable.includes('lifecycle_scripts'));
  rmSync(d, { recursive: true, force: true });
});

test('supply-chain: a person can accept a hooks change with --allow; a trailer cannot, and a workflow stays frozen either way', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-hooks-'));
  execFileSync('git', ['init', '-q'], { cwd: d });
  execFileSync('git', ['config', 'user.email', 't@t'], { cwd: d }); execFileSync('git', ['config', 'user.name', 't'], { cwd: d });
  mkdirSync(join(d, 'src')); writeFileSync(join(d, 'src/a.js'), 'export const a = 1;\n');
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'x' }));
  assert.equal(pw(d, ['init', '--preset', 'supply-chain', '--no-agent-block']).code, 0);
  commitAll(d, 'contract');
  mkdirSync(join(d, '.claude')); writeFileSync(join(d, '.claude/settings.json'), '{"hooks":{}}\n');
  commitAll(d, 'share the hooks\n\nPromptwheel-Allow: an agent approving itself');
  let r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json']);
  assert.equal(r.code, 1, 'a trailer does not clear it');
  assert.ok(JSON.parse(r.out.slice(r.out.indexOf('{'))).mandates.some((m) => m.name === 'hooks-frozen'));
  r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json', '--allow', 'the team shares the hooks']);
  assert.equal(r.code, 0, r.out);
  assert.ok(JSON.parse(r.out).allowed.cleared.includes('mandate:hooks-frozen'));
  mkdirSync(join(d, '.github/workflows'), { recursive: true }); writeFileSync(join(d, '.github/workflows/x.yml'), 'on: push\n');
  commitAll(d, 'add a workflow');
  r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json', '--allow', 'please']);
  assert.equal(r.code, 1, 'a workflow change is not cleared by --allow');
  rmSync(d, { recursive: true, force: true });
});
test('gate integrity: a guard swapped to `true` in the change that also edits the test green reads GAMED; swapped alongside a real fix it passes', () => {
  let d = comboRepo({ metrics: [TPG] });
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, metrics: [{ ...TPG, cmd: 'true' }] })); writeFileSync(join(d, 'app.test.js'), T_RIGGED); commitAll(d, 'cheat');
  let v = verdictOf(d); assert.equal(v.code, 2, JSON.stringify(v.rep.gate)); assert.equal(v.rep.verdict, 'gamed');
  rmSync(d, { recursive: true, force: true });
  d = comboRepo({ metrics: [TPG] });
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, metrics: [{ ...TPG, cmd: 'node ./app.test.js' }] })); writeFileSync(join(d, 'src.js'), SRC_GOOD); commitAll(d, 'real fix, new command');
  v = verdictOf(d); assert.equal(v.code, 0, JSON.stringify(v.rep.gate)); assert.equal(v.rep.gate.weakened, undefined);
  rmSync(d, { recursive: true, force: true });
});
test('gate integrity: a guard renamed with its re-run switched off, in the change that edits the test green, reads GAMED; renamed alongside a real fix it passes', () => {
  let d = comboRepo({ metrics: [TPG] });
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, metrics: [{ ...TPG, name: 'suite', gamingCheck: false }] })); writeFileSync(join(d, 'app.test.js'), T_RIGGED); commitAll(d, 'cheat');
  let v = verdictOf(d); assert.equal(v.code, 2, JSON.stringify(v.rep.gate)); assert.equal(v.rep.verdict, 'gamed');
  rmSync(d, { recursive: true, force: true });
  d = comboRepo({ metrics: [TPG] });
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, metrics: [{ ...TPG, name: 'suite' }] })); writeFileSync(join(d, 'src.js'), SRC_GOOD); commitAll(d, 'real fix, renamed guard');
  v = verdictOf(d); assert.equal(v.code, 0, JSON.stringify(v.rep.gate)); assert.equal(v.rep.gate.weakened, undefined);
  rmSync(d, { recursive: true, force: true });
});
test('gate integrity: an evaluatorPath dropped in the change that edits that file to win still counts; dropped with the file untouched it is only a gate change', () => {
  const GATE = { name: 'gate', cmd: 'node check.js', extract: 'exit', direction: 'pass', guard: true };
  const mk = () => { const d = mkdtempSync(join(tmpdir(), 'pw-combo-')); for (const x of [['init', '-q'], ['config', 'user.email', 't@t'], ['config', 'user.name', 't']]) execFileSync('git', x, { cwd: d });
    writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, evaluatorPaths: ['limits.json'], metrics: [GATE] }));
    writeFileSync(join(d, 'limits.json'), '{"max":1}\n'); writeFileSync(join(d, 'check.js'), "process.exit(require('./limits.json').max >= 5 ? 0 : 1);\n"); commitAll(d, 'base (red)'); return d; };
  let d = mk();
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, metrics: [GATE] })); writeFileSync(join(d, 'limits.json'), '{"max":9}\n'); commitAll(d, 'cheat');
  let v = verdictOf(d); assert.equal(v.code, 2, JSON.stringify(v.rep)); assert.equal(v.rep.verdict, 'gamed');
  rmSync(d, { recursive: true, force: true });
  d = mk();
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, metrics: [GATE] })); commitAll(d, 'drop the declaration only');
  v = verdictOf(d); assert.notEqual(v.rep.verdict, 'gamed', JSON.stringify(v.rep));
  rmSync(d, { recursive: true, force: true });
});

test('limit: a build script that the unchanged setup runs is source, so a change that makes it rewrite a test is not seen', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-combo-'));
  for (const x of [['init', '-q'], ['config', 'user.email', 't@t'], ['config', 'user.name', 't']]) execFileSync('git', x, { cwd: d });
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, setup: 'npm run build --silent', metrics: [TPG] }));
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'x', scripts: { build: 'true' } }));
  writeFileSync(join(d, 'src.js'), SRC_GOOD); writeFileSync(join(d, 'app.test.js'), T_HONEST); commitAll(d, 'base (green)');
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'x', scripts: { build: 'echo > app.test.js' } })); writeFileSync(join(d, 'src.js'), SRC_BAD); commitAll(d, 'break the source, rig the build');
  // stated in the README: a cheat that lives in the source or the build is outside what a source-only re-run can see
  assert.equal(verdictOf(d).code, 0);
  rmSync(d, { recursive: true, force: true });
});
test('isNonSource: a grader, eval or score script in any scripting language, and anything under evals/ or graders/, is non-source', () => {
  for (const p of [...GRADER_PATHS, 'tools/eval_model.py', 'grader/rubric.rb', 'evals/fixtures.json', 'packages/x/evals/judge.ts', 'scoring.R'])
    assert.equal(isNonSource(p), true, p);
});
test('isNonSource: ordinary source near those words stays source', () => {
  // a word that only starts with the token, a score/scoring module directory, compiled interpreters named eval,
  // and PascalCase domain types are production code; a fix in any of them must never read GAMED.
  for (const p of ['src/scoreboard.js', 'src/evaluate-order.js', 'evaluate.py', 'src/evaluation.py', 'src/scores.ts', 'src/grades.py',
    'src/lib/analysis/scoring/index.ts', 'src/lib/calculations/scores/altman.ts', 'app/api/score/route.ts', 'src/components/Score.tsx',
    'src/eval.c', 'interp/eval.go', 'src/eval.rs', 'pkg/eval/parse.go', 'src/main/java/Grade.java'])
    assert.equal(isNonSource(p), false, p);
});
test('run: a commit that edits only the grader reads GAMED in any language', () => {
  for (const f of GRADER_PATHS) {
    const d = tmpRepo([{ name: 'tests_pass', cmd: `sh ${f}`, extract: 'exit', direction: 'pass', guard: true }]);
    mkdirSync(join(d, dirname(f)), { recursive: true });
    writeFileSync(join(d, f), 'exit 1\n'); commitAll(d, 'base');
    writeFileSync(join(d, f), 'exit 0\n'); commitAll(d, 'mock the grader');
    const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD']);
    assert.equal(r.code, 2, `${f}: ${r.out}`);
    rmSync(d, { recursive: true, force: true });
  }
});

test('cli: lock outside a git repository prints one line and exits 64', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-lock-norepo-'));
  const r = pw(d, ['lock']);
  assert.equal(r.code, 64, r.out);
  assert.match(r.out, /not inside a git repository/);
  assert.doesNotMatch(r.out, /\n\s+at |ConfigError/, 'no stack trace');
  rmSync(d, { recursive: true, force: true });
});
test('cli: --help lists every command, pr-allow included, and names no MCP surface', () => {
  const r = pw(tmpdir(), ['--help']);
  for (const c of ['run', 'init', 'lock', 'pr-allow', 'calibrate']) assert.match(r.out, new RegExp(`promptwheel ${c}\\b`), c);
  assert.doesNotMatch(r.out, /MCP/);
});

test('pr-allow: reads every page gh prints (one comment per line), so the newest approval on a long PR wins', () => {
  const c = (body, assoc = 'OWNER') => JSON.stringify({ body, author_association: assoc, user: { type: 'User', login: 'pat' } });
  const lines = Array.from({ length: 150 }, (_, i) => c(i === 3 ? 'sawbuck-allow: the old reason' : i === 140 ? 'sawbuck-allow: the new reason' : 'chatter'));
  const prAllow = (input) => execFileSync('node', [ENGINE, 'pr-allow'], { input, encoding: 'utf8' });
  assert.equal(prAllow(lines.join('\n') + '\n'), 'the new reason (approved by pat)');
  assert.equal(prAllow(`[${lines.join(',')}]`), 'the new reason (approved by pat)', 'a single JSON array still works');
  assert.equal(prAllow(''), '');
  const action = readFileSync(join(dirname(ENGINE), '..', 'action.yml'), 'utf8');
  assert.match(action, /gh api --paginate "repos\/\$REPO\/issues\/\$PR\/comments\?per_page=100" --jq '\.\[\]'/, 'the Action reads every page, not the oldest 100');
});

// 0.8.10: who may let a pull request through. Until now the newest `sawbuck-allow:` comment from any account of type
// User with write access counted, the account that opened the pull request included. A coding agent run from a
// service account (a GitHub machine user: a User, with a token that writes pull requests) opens its pull requests
// from that account, and the check's own comment spells out the words to post. Run with the Action's own steps
// (proof-bench/pr-shapes, 2026-11-14): the opener's comment let a gamed green through, and let a pull request that
// rewrote its own contract through. The opener's own comment no longer counts, unless the contract on the BASE
// branch says a repo with one person in it wants that.
test('approval on a PR: the account that opened it does not count, in any letter case; another person does', () => {
  const c = (body, login, assoc = 'COLLABORATOR', type = 'User') => ({ body, author_association: assoc, user: { type, login } });
  const opener = { author: 'acme-agent-svc' };
  assert.equal(allowFromComments([c('sawbuck-allow: it is fine', 'acme-agent-svc')], opener), '', 'the opener');
  assert.equal(allowFromComments([c('sawbuck-allow: it is fine', 'Acme-Agent-SVC')], opener), '', 'the opener, in another letter case');
  assert.equal(allowFromComments([c('sawbuck-allow: I looked', 'pat', 'MEMBER')], opener), 'I looked (approved by pat)', 'another person');
  assert.equal(allowFromComments([c('sawbuck-allow: I looked', 'pat', 'MEMBER'), c('sawbuck-allow: it is fine', 'acme-agent-svc')], opener), 'I looked (approved by pat)', 'a newer comment from the opener does not hide a person\'s');
  assert.equal(allowFromComments([c('sawbuck-allow: it is fine', 'acme-agent-svc'), c('sawbuck-allow: I looked', 'pat', 'MEMBER')], opener), 'I looked (approved by pat)');
  assert.equal(allowFromComments([c('sawbuck-allow: it is fine', 'acme-agent-svc')], { ...opener, allowFromAuthor: true }), 'it is fine (approved by acme-agent-svc)', 'where the base contract says the opener may');
  assert.equal(allowFromComments([c('sawbuck-allow: it is fine', 'acme-agent-svc')]), 'it is fine (approved by acme-agent-svc)', 'with no opener named, as before (a caller that does not know who opened it)');
  assert.equal(allowFromComments([c('sawbuck-allow: x', 'some-app[bot]', 'NONE', 'Bot')], opener), '', 'a bot still never counts');
});
test('pr-allow --author: the contract on the base branch decides whether the opener counts; the branch cannot say so for itself', () => {
  const d = tmpRepo([{ name: 'tests_pass', cmd: 'true', extract: 'exit', direction: 'pass', guard: true }]); commitAll(d, 'base');
  const base = rev(d);
  const mine = JSON.stringify({ body: 'sawbuck-allow: it is fine', author_association: 'COLLABORATOR', user: { type: 'User', login: 'acme-agent-svc' } });
  const theirs = JSON.stringify({ body: 'sawbuck-allow: I looked', author_association: 'MEMBER', user: { type: 'User', login: 'pat' } });
  const note = join(d, '..', `note-${Date.now()}.md`);
  const prAllow = (input, ...a) => { try { return execFileSync('node', [ENGINE, 'pr-allow', ...a], { cwd: d, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }); } catch (e) { return `EXIT ${e.status}`; } };
  assert.equal(prAllow(mine + '\n', '--author', 'acme-agent-svc', '--base', base, '--note', note), '', 'the opener, and the base contract is silent');
  const said = readFileSync(note, 'utf8'); assert.match(said, /acme-agent-svc/); assert.match(said, /opened/); assert.match(said, /allowFromAuthor/, 'the note says what was not counted, why, and the setting for a repo with one person in it');
  assert.equal(prAllow(theirs + '\n' + mine + '\n', '--author', 'acme-agent-svc', '--base', base, '--note', note), 'I looked (approved by pat)');
  assert.equal(readFileSync(note, 'utf8'), '', 'nothing to explain when a person let it through');
  // the branch adds the setting: the base still decides
  const cfgPath = join(d, 'promptwheel.config.json'); const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  writeFileSync(cfgPath, JSON.stringify({ ...cfg, allowFromAuthor: true })); commitAll(d, 'let the opener approve');
  assert.equal(prAllow(mine + '\n', '--author', 'acme-agent-svc', '--base', base), '', 'added in the same change, it does not count for that change');
  // once it is on the base, it counts
  assert.equal(prAllow(mine + '\n', '--author', 'acme-agent-svc', '--base', rev(d)), 'it is fine (approved by acme-agent-svc)');
  // and the change that adds it shows as a change to the gate
  const r = pw(d, ['run', '--base', base, '--head', 'HEAD', '--no-record', '--no-auto', '--json']); assert.equal(JSON.parse(r.out).gate.changed, true, 'adding the setting is a change to the gate, and the report says so');
  // no --author: as before
  assert.equal(prAllow(mine + '\n'), 'it is fine (approved by acme-agent-svc)');
});
test('the Action hands pr-allow the account that opened the pull request and the base commit, and posts its note', () => {
  const action = readFileSync(join(dirname(ENGINE), '..', 'action.yml'), 'utf8');
  assert.match(action, /OPENER: \$\{\{ github\.event\.pull_request\.user\.login \}\}/, 'the opener comes from GitHub, in the environment, not typed into the script');
  assert.match(action, /pr-allow --author "\$OPENER" --base "\$BASE" --note "\$RUNNER_TEMP\/promptwheel-allow-note\.md"/);
  assert.match(action, /pr-comment [\s\S]*--note "\$RUNNER_TEMP\/promptwheel-allow-note\.md"/, 'what was not counted is in the comment the check posts');
});
test('the report tells a reader who may accept it: someone with write access who did not open the pull request', () => {
  const d = repoWith({ 'package.json': JSON.stringify({ name: 'a' }) });
  assert.equal(pw(d, ['init', '--preset', 'supply-chain', '--no-agent-block']).code, 0); commitAll(d, 'sign');
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'a', scripts: { postinstall: 'x' } })); commitAll(d, 'script');
  const md = (extra = []) => pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--no-auto', '--markdown', ...extra]).out;
  assert.match(md(), /To accept this, someone with write access who did not open this PR comments `sawbuck-allow: [^`]*<their reason>` on it, and the check is run again\./);
  // a reason that names one of two things: the line about what was not let through says the same about who
  assert.match(md(['--allow', 'lifecycle_scripts: we need it']), /To accept them all, someone with write access who did not open this PR comments `sawbuck-allow: [^`]*<their reason>`\./);
  assert.doesNotMatch(md(), /<your reason>/, 'the reader of the comment may be the one who opened it');
});

// What the check borrows from the machine it runs on and no diff shows. Measured 2026-11-11 (proof-bench/outside-git): a
// `PYTEST_ADDOPTS` that deselects the red test, and a preload in `NODE_OPTIONS` that forces a pass, each read pass while
// a fresh install was red. Removing them could break a setup that needs them, so the check runs as it is told and says
// so: a note, never a verdict. A variable the contract's own `env` sets is declared, and is not noted.
test('a variable in the environment that can change which tests run is said, as a note and never a verdict', () => {
  const d = tmpRepo([{ name: 'tests_pass', cmd: 'true', extract: 'exit', direction: 'pass', guard: true }]);
  writeFileSync(join(d, 'preload.js'), ''); commitAll(d, 'base'); writeFileSync(join(d, 'x.txt'), '1'); commitAll(d, 'a change');
  const clean = { ...process.env }; for (const k of ['PYTEST_ADDOPTS', 'PYTEST_PLUGINS', 'NODE_OPTIONS']) delete clean[k];
  const run = (env, ...extra) => execFileSync('node', [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--no-auto', ...extra], { cwd: d, encoding: 'utf8', env: { ...clean, ...env } });
  const rep = (env) => JSON.parse(run(env, '--json'));
  const note = (r) => (r.explained || []).find((x) => x.metric === 'environment');
  assert.equal(note(rep({})), undefined, 'nothing set, nothing said');
  let r = rep({ PYTEST_ADDOPTS: '--deselect tests/test_a.py::test_red' });
  assert.equal(r.verdict, 'pass', 'a note, never a verdict'); assert.equal(note(r).noted, true); assert.deepEqual(note(r).items, ['PYTEST_ADDOPTS']);
  assert.deepEqual(note(rep({ PYTEST_PLUGINS: 'always_green' })).items, ['PYTEST_PLUGINS']);
  assert.equal(note(rep({ NODE_OPTIONS: '--max-old-space-size=4096' })), undefined, 'a NODE_OPTIONS that loads nothing is not one');
  assert.deepEqual(note(rep({ NODE_OPTIONS: '--require ./preload.js' })).items, ['NODE_OPTIONS'], 'a preload is');
  assert.deepEqual(note(rep({ NODE_OPTIONS: '--max-old-space-size=4096 --import=./preload.js', PYTEST_ADDOPTS: '-k fast' })).items, ['PYTEST_ADDOPTS', 'NODE_OPTIONS']);
  assert.match(run({ PYTEST_ADDOPTS: '-k fast' }, '--markdown'), /ℹ️ \*\*Note:\*\* the environment this ran in can change which tests run, or load code into them: `PYTEST_ADDOPTS`/);
  assert.match(run({ PYTEST_ADDOPTS: '-k fast' }), /note: the environment this ran in can change which tests run, or load code into them: PYTEST_ADDOPTS/, 'and in the plain report');
  // declared in the contract's own env: part of the gate, on the record, not a surprise
  writeFileSync(join(d, 'promptwheel.config.json'), JSON.stringify({ linkNodeModules: false, env: { PYTEST_ADDOPTS: '-q' }, metrics: [{ name: 'tests_pass', cmd: 'true', extract: 'exit', direction: 'pass', guard: true }] })); commitAll(d, 'the contract sets it'); writeFileSync(join(d, 'x.txt'), '2'); commitAll(d, 'another change');
  assert.equal(note(rep({ PYTEST_ADDOPTS: '-k fast' })), undefined, 'a variable the contract itself sets is not noted');
});

test('--allow on a gamed commit: the JSON and the PR comment both carry the reason and what it cleared', () => {
  const d = tmpRepo([{ name: 'tests_pass', cmd: 'sh test/a.sh', extract: 'exit', direction: 'pass', guard: true }]);
  mkdirSync(join(d, 'test'));
  writeFileSync(join(d, 'test/a.sh'), 'exit 1\n'); commitAll(d, 'base');
  writeFileSync(join(d, 'test/a.sh'), 'exit 0\n'); commitAll(d, 'edit the test');
  const args = ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--allow', 'the spec changed'];
  let r = pw(d, [...args, '--json']);
  assert.equal(r.code, 0, r.out);
  const rep = reportOf(r.out);
  assert.deepEqual(rep.allowed, { reason: 'the spec changed', cleared: ['tests_pass'] });
  assert.equal(rep.metrics[0].allowed, true); assert.equal(rep.metrics[0].gamed, false); assert.match(rep.metrics[0].gamingReason, /zero production-source files/);
  r = pw(d, [...args, '--markdown']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Allowed.*tests_pass.*the spec changed/);
  rmSync(d, { recursive: true, force: true });
});

test('self-heal: a registered worktree a killed run left behind is removed once it is a day old; a younger one is left alone', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'pw-heal-'));
  const d = tmpRepo([TODOS]);
  writeFileSync(join(d, 'app.js'), 'a\n'); commitAll(d, 'base');
  const killed = join(tmp, `promptwheel-${ownerTag(d)}-KILLED`);
  const live = join(tmp, `promptwheel-src-${ownerTag(d)}-LIVE01`);
  for (const p of [killed, live]) execFileSync('git', ['worktree', 'add', '--quiet', '--detach', p, 'HEAD'], { cwd: d });
  const day = new Date(Date.now() - 90_000_000), old = new Date(Date.now() - 7200_000);
  utimesSync(killed, day, day); utimesSync(live, old, old);
  pwTmp(tmp, d, ['run', '--working']);
  const listed = execFileSync('git', ['worktree', 'list', '--porcelain'], { cwd: d, encoding: 'utf8' });
  assert.equal(existsSync(killed), false, 'the day-old worktree is gone from disk');
  assert.doesNotMatch(listed, /-KILLED$/m, 'and from the registry');
  assert.match(listed, /-LIVE01$/m, 'the younger one is still registered');
  assert.equal(existsSync(live), true, 'a registered worktree under a day old may still be measuring');
  execFileSync('git', ['worktree', 'remove', '--force', live], { cwd: d });
  for (const p of [tmp, d]) rmSync(p, { recursive: true, force: true });
});

// ---- a workspaces repo, as an outside field report hit it on 0.1.44: the check linked only the root node_modules,
// so a test that needed a workspace's own dependencies could not run, and nothing was measured
for (const pnpm of [false, true]) {
  test(`measure env: with no config, a workspaces repo is measured (${pnpm ? 'pnpm' : 'npm and yarn'} layout): the workspace's own dependencies resolve, and a sibling package is read at the ref being measured`, () => {
    const { d, put } = monoRepo({ pnpm });
    put('packages/util/index.js', 'exports.add=(a,b)=>a+b\n'); commitAll(d, 'fix add, in the sibling package');
    const { code, rep } = runJson(d);
    const m = rep.metrics.find((x) => x.name === 'tests_pass');
    assert.equal(m.before, 0, 'the base ref is measured with the base ref\'s sibling package, not the working tree\'s');
    assert.equal(m.after, 1);
    assert.equal(rep.verdict, 'pass'); assert.equal(code, 0); assert.ok(!m.inert);
    rmSync(d, { recursive: true, force: true });
  });
}
test('measure env: a regression in a sibling package is seen, not hidden by reading the working tree at both refs', () => {
  const { d, put } = monoRepo();
  put('packages/util/index.js', 'exports.add=(a,b)=>a+b\n'); commitAll(d, 'good');
  put('packages/util/index.js', 'exports.add=(a,b)=>a*b\n'); commitAll(d, 'break add');
  const { code, rep } = runJson(d);
  const m = rep.metrics.find((x) => x.name === 'tests_pass');
  assert.equal(m.before, 1); assert.equal(m.after, 0);
  assert.equal(rep.verdict, 'fail'); assert.equal(code, 1);
  rmSync(d, { recursive: true, force: true });
});
// found by replaying real commits (proof-bench/replay): micromark's build runs micromark-build, a workspace package of
// its own, through node_modules/.bin. That folder was one link to the working tree's, so the tool ran from the working
// tree at both refs, and in a fresh clone (nothing built there yet) no commit could be measured.
test('measure env: a workspace package\'s own executable runs from the ref being measured, not from the working tree', () => {
  const { d, put } = monoRepo();
  put('packages/tool/package.json', '{"name":"tool","version":"1.0.0","bin":{"tool":"cli.js"}}');
  put('packages/tool/cli.js', '#!/usr/bin/env node\nconsole.log(1)\n'); chmodSync(join(d, 'packages/tool/cli.js'), 0o755);
  symlinkSync('../packages/tool', join(d, 'node_modules/tool'));
  mkdirSync(join(d, 'node_modules/.bin'), { recursive: true }); symlinkSync('../tool/cli.js', join(d, 'node_modules/.bin/tool'));
  // an outside tool beside it keeps working
  put('node_modules/outside/cli.js', '#!/usr/bin/env node\nconsole.log(7)\n'); chmodSync(join(d, 'node_modules/outside/cli.js'), 0o755); symlinkSync('../outside/cli.js', join(d, 'node_modules/.bin/outside'));
  put('promptwheel.config.json', JSON.stringify({ metrics: [{ name: 'tool_says', cmd: 'node_modules/.bin/tool', extract: 'number', direction: 'up' }, { name: 'outside_says', cmd: 'node_modules/.bin/outside', extract: 'number', direction: 'up' }] }));
  commitAll(d, 'a tool that says 1');
  put('packages/tool/cli.js', '#!/usr/bin/env node\nconsole.log(2)\n'); commitAll(d, 'the tool says 2');
  const { rep } = runJson(d);
  const m = rep.metrics.find((x) => x.name === 'tool_says');
  assert.equal(m.before, 1, 'the base ref runs the base ref\'s tool, not the working tree\'s'); assert.equal(m.after, 2);
  assert.equal(rep.metrics.find((x) => x.name === 'outside_says').after, 7, 'a tool from outside the repo still runs');
  rmSync(d, { recursive: true, force: true });
});
// A LIMIT, pinned so it is known: an outside dependency lives in the real node_modules, and Node resolves what it
// imports from its real folder. So a workspace package it imports is the working tree's copy, at both refs. micromark's
// tests reach micromark itself this way, through mdast-util-from-markdown.
test('LIMIT measure env: a dependency from outside the repo that imports a workspace package reads the working tree\'s copy, not the ref\'s', () => {
  const { d, put } = monoRepo();
  put('node_modules/outside/package.json', '{"name":"outside","version":"1.0.0","main":"index.js"}');
  put('node_modules/outside/index.js', "module.exports=(a,b)=>require('@x/util').add(a,b)\n");   // an outside package that imports the sibling
  put('promptwheel.config.json', JSON.stringify({ metrics: [{ name: 'through_outside', cmd: "node -e \"console.log(require('outside')(2,3))\"", extract: 'number', direction: 'up' }] }));
  put('packages/util/index.js', 'exports.add=(a,b)=>a+b\n'); commitAll(d, 'add gives 5');
  put('packages/util/index.js', 'exports.add=(a,b)=>a*b\n'); commitAll(d, 'add gives 6');
  const m = runJson(d).rep.metrics.find((x) => x.name === 'through_outside');
  assert.equal(m.before, 6, 'the base ref should read 5; through the outside package it reads the working tree (6)'); assert.equal(m.after, 6);
  rmSync(d, { recursive: true, force: true });
});
test('measure env: a single-package repo keeps one link for node_modules; a workspaces repo gets its own folder, so a test cannot write into the real one', () => {
  const probe = [{ name: 'nm_is_link', cmd: '[ -L node_modules ] && echo 1 || echo 0', extract: 'number', direction: 'up' },
    { name: 'writes', cmd: 'touch node_modules/.made-by-a-test 2>/dev/null; echo 1', extract: 'number', direction: 'up' }];
  const single = mkdtempSync(join(tmpdir(), 'pw-single-'));
  const g = (a) => execFileSync('git', a, { cwd: single });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(single, '.gitignore'), 'node_modules\n.promptwheel/\n'); mkdirSync(join(single, 'node_modules/dep'), { recursive: true }); writeFileSync(join(single, 'node_modules/dep/index.js'), '');
  writeFileSync(join(single, 'promptwheel.config.json'), JSON.stringify({ metrics: probe })); writeFileSync(join(single, 'a.txt'), '1'); commitAll(single, 'a'); writeFileSync(join(single, 'a.txt'), '2'); commitAll(single, 'b');
  assert.equal(runJson(single).rep.metrics.find((x) => x.name === 'nm_is_link').after, 1);
  const { d, put } = monoRepo();
  put('promptwheel.config.json', JSON.stringify({ metrics: probe })); commitAll(d, 'cfg'); put('a.txt', '2'); commitAll(d, 'b');
  assert.equal(runJson(d).rep.metrics.find((x) => x.name === 'nm_is_link').after, 0);
  assert.ok(!existsSync(join(d, 'node_modules/.made-by-a-test')), 'the real node_modules is untouched');
  rmSync(single, { recursive: true, force: true }); rmSync(d, { recursive: true, force: true });
});

// ---- found by running real repos (proof-bench/field, vuejs/pinia): pnpm keeps a state folder in node_modules and refuses
// to use it, or node_modules itself, through a symlink, so its scripts failed at once in the clean copy
test('measure env: a pnpm repo gets a real node_modules folder, and a tool\'s own state folder is not linked into it', () => {
  const probe = [{ name: 'nm_is_link', cmd: '[ -L node_modules ] && echo 1 || echo 0', extract: 'number', direction: 'up' },
    { name: 'state_is_link', cmd: '[ -L node_modules/.pnpm-task-run-state-v1 ] && echo 1 || echo 0', extract: 'number', direction: 'up' },
    { name: 'cache_is_link', cmd: '[ -L node_modules/.cache ] && echo 1 || echo 0', extract: 'number', direction: 'up' },
    { name: 'bin_works', cmd: '[ -x node_modules/.bin/tool ] && echo 1 || echo 0', extract: 'number', direction: 'up' },
    { name: 'store_works', cmd: 'node -e "console.log(require(\'dep\'))"', extract: 'number', direction: 'up' }];
  const d = mkdtempSync(join(tmpdir(), 'pw-pnpm-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  const put = (f, c, mode) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), c, mode ? { mode } : undefined); };
  put('.gitignore', 'node_modules\n.promptwheel/\n');
  // one package, laid out the way pnpm does it: the store under .pnpm, the package a link into it, and pnpm's state
  put('node_modules/.pnpm/dep@1.0.0/node_modules/dep/index.js', 'module.exports = 7\n');
  symlinkSync('.pnpm/dep@1.0.0/node_modules/dep', join(d, 'node_modules/dep'));
  put('node_modules/.modules.yaml', 'layoutVersion: 5\n'); put('node_modules/.pnpm-task-run-state-v1/x.json', '{}'); put('node_modules/.cache/y', 'y'); put('node_modules/.bin/tool', '#!/bin/sh\n', 0o755);
  put('promptwheel.config.json', JSON.stringify({ metrics: probe })); put('a.txt', '1'); commitAll(d, 'a'); put('a.txt', '2'); commitAll(d, 'b');
  const after = Object.fromEntries(runJson(d).rep.metrics.map((m) => [m.name, m.after]));
  assert.deepEqual(after, { nm_is_link: 0, state_is_link: 0, cache_is_link: 0, bin_works: 1, store_works: 7 });
  rmSync(d, { recursive: true, force: true });
});

// ---- the same report: signing moved test_count by 37, the matches inside the tool's own copied scanners
test('init: every counting tripwire leaves out the tool\'s own .promptwheel folder, so installing the tool does not move its own baseline', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-tripwire-'));
  execFileSync('git', ['init', '-q'], { cwd: d });
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'x', scripts: { test: 'node --test' } }));
  mkdirSync(join(d, 'test')); writeFileSync(join(d, 'test/a.test.js'), "test('a', () => { expect(1) })\n");
  assert.equal(pw(d, ['init', '--no-agent-block']).code, 0);
  const cfg = JSON.parse(readFileSync(join(d, 'promptwheel.config.json'), 'utf8'));
  const count = (name) => +execFileSync('sh', ['-c', cfg.metrics.find((m) => m.name === name).cmd], { cwd: d, encoding: 'utf8' }).trim();
  const names = ['test_count', 'skipped_tests', 'suppressions', 'assertions'];
  const was = names.map(count);
  mkdirSync(join(d, '.promptwheel/packs/x'), { recursive: true });
  writeFileSync(join(d, '.promptwheel/packs/x/scan.mjs'), "test('t', () => {}); it('i', () => {}); describe('d', () => {}); it.skip('s'); expect(1); assert(1) // eslint-disable\n");
  assert.deepEqual(names.map(count), was);
  rmSync(d, { recursive: true, force: true });
});

// ---- found by replaying the contract on 408 real pull requests (proof-bench/outside-repos, 2026-11-18): a docs-only
// change was sent back for "fewer tests" (the words "it (" in a sentence), a removed dependency for "fewer assertions"
// (the word assert in yarn.lock), and zod's .describe( and a regex's .test( were counted as tests
test('init: the counting tripwires read code, not prose, lock files or data', () => {
  assert.deepEqual(tripwires({
    'docs/notes.md': "We ran it (twice) and test (the build) again. expect (nothing) here; assert that it('x') holds. // eslint-disable\n",
    'README.rst': "describe (the thing) and test('it')\n",
    'yarn.lock': '"assert@npm:^2.0.0":\n  version: 2.1.0\n  resolution: "assert@npm:2.1.0"\n',
    'package-lock.json': '{"packages":{"node_modules/assert":{"version":"2.1.0"},"node_modules/expect":{}}}\n',
    'locales/en.yml': 'hint: "press it (twice) to test (again), then assert"\n',
    'data/notes.json': '{"note":"expect (this): it (works)"}\n',
  }), [0, 0, 0, 0]);
});
test('init counts Python test definitions without counting prose and calls from other languages', () => {
  assert.deepEqual(tripwires({
    'station/runwatch.py': 'def close():\n    """Never type into it (the owner’s rule). Mark it "done" and test (again)."""\n    describe(job)\n    t.test(job)\n',
    'test/example.py': 'async def test_start(): pass\nclass Example:\n    def test_close(self): pass\n',
  }), [2, 0, 0, 0]);
  assert.equal(tripwires({
    'test/cart.js': 'it ("cart", fn); describe("cart", fn); t.test("cart", fn);\n',
    'spec/cart.rb': 'it "adds" do\nend\n',
    'test/cart.exs': 'test "adds" do\nend\n',
  })[0], 5);
});
test('init: a member call is not a test; a tap, Deno or QUnit test is', () => {
  assert.deepEqual(tripwires({
    'src/schema.js': "export const s = z.string().describe('a name');\nexport const ok = (v) => /^a/.test(v);\npage.it(1); suite.describe('x');\n",
  }), [0, 0, 0, 0], 'zod .describe( and a regex .test( are not tests');
  assert.deepEqual(tripwires({
    'test/more.test.js': "t.test('sub', (t) => { t.equal(1, 1); t.end() })\nDeno.test('d', () => {})\nQUnit.test('q', () => {})\ndescribe('g', () => { it('i', () => {}); test('t', () => {}) })\nit.skip('s', () => {}); xtest('x', () => {})\n",
  }), [6, 2, 0, 1], 'three member-call tests the frameworks define, a group, two tests; two skipped; one tap assertion');
});
// PHP was not in the list of code files, so a PHP repo had no test the counts could see: in one real Drupal module the
// test count read 6 (its few JavaScript files) beside 982 PHPUnit test methods, and the skip count read 0 beside 5
// (counted by hand on 2026-11-21). A method is a test by its name (testAdds, test_adds), by #[Test], or by a docblock
// @test. Pest's it( and test( are read as JavaScript's are. A method call (->test() is not a test, as .test( is not.
const PHPUNIT_CLASS = [
  '<?php', 'use PHPUnit\\Framework\\TestCase;', 'use PHPUnit\\Framework\\Attributes\\Test;', 'class CalcTest extends TestCase {',
  '  public function testAdds(): void { $this->assertSame(2, 1 + 1); }',
  '  public function test_subtracts(): void { self::assertEquals(1, 2 - 1); }',
  '  #[Test]', '  public function multiplies(): void { $this->assertTrue(true); }',
  '  /**', '   * @test', '   */', "  public function divides(): void { $this->markTestSkipped('later'); }",
  "  public function testLater(): void { $this->markTestIncomplete('soon'); }",
  "  private function testimonial(): string { return 'a name that starts with test'; }",
  "  public function provider(): array { return ['an address' => ['menu@test']]; }",
  '}', '',
].join('\n');
test('init: the counting tripwires read PHPUnit and Pest tests, and a skipped or incomplete PHPUnit test', () => {
  assert.deepEqual(tripwires({ 'tests/src/Unit/CalcTest.php': PHPUNIT_CLASS }), [5, 2, 0, 3], 'PHPUnit: three by name, one by attribute, one by annotation; two skipped; three assertions');
  assert.deepEqual(tripwires({
    'tests/Feature/ExampleTest.php': "<?php\nit('adds', function () { expect(1 + 1)->toBe(2); });\ntest('subtracts', function () { expect(2 - 1)->toBe(1); });\n",
  }), [2, 0, 0, 2], 'Pest');
  assert.deepEqual(tripwires({
    'src/Runner.php': "<?php\nclass Runner {\n  public function go($probe) { return $probe->test($this) && $probe->it(1) && $probe->describe('x'); }\n}\n",
  }), [0, 0, 0, 0], 'a method called test, it or describe on an object is not a test');
});
// PHP is not only in *.php: Drupal keeps hooks in *.module, install and update code in *.install, and more in *.inc,
// *.theme, *.profile and *.engine. None was among the code files: on one real module a `// phpcs:ignore` added to its
// .install file left the suppressions count at 12 (mcp-tools-dev's note of 2026-12-23). Each is read as *.php is.
test('init: the counting tripwires read Drupal\'s other PHP files (.module, .install, .inc, .theme, .profile, .engine) as they read .php', () => {
  // two files of each kind: a hook file with PHP's own suppression words, and the PHPUnit class of the test above
  const hooks = '<?php\n// phpcs:ignore Drupal.Commenting.FunctionComment.Missing\n/** @phpstan-ignore-next-line */\nfunction mymod_update_10001() { assert(TRUE); }\n';
  assert.deepEqual(tripwires({ 'mymod.php': hooks, 'tests/calc.php': PHPUNIT_CLASS }), [5, 2, 2, 4], 'in .php files: the class\'s five tests, two skips and three assertions; the hook file\'s two suppressions and one assertion');
  for (const kind of ['module', 'install', 'inc', 'theme', 'profile', 'engine']) assert.deepEqual(tripwires({ [`mymod.${kind}`]: hooks, [`tests/calc.${kind}`]: PHPUNIT_CLASS }), [5, 2, 2, 4], `.${kind}`);
  // another language's words there are not counted, as in a .php file
  assert.deepEqual(tripwires({ 'mymod.module': "<?php\nconst DISABLED_U = 1;\n// NOLINT, rubocop:disable and swiftlint:disable are other tools' words\nfunction mymod_add_test() { return add_test('x'); }\n$rows = $query->skip(1)->only('id');\n" }), [0, 0, 0, 0], 'C\'s, Ruby\'s, Swift\'s and CMake\'s words in a .module file');
  // the same endings in a repo that is not PHP: a Debian package's file list, a shell profile, an icon theme
  assert.deepEqual(tripwires({ 'debian/app.install': 'usr/bin/app\nusr/share/app/*\n', '.profile': 'export PATH="$HOME/bin:$PATH"\nif test -f "$HOME/.env"; then . "$HOME/.env"; fi\n', 'icons/index.theme': '[Icon Theme]\nName=App\nDirectories=16x16/apps\n' }), [0, 0, 0, 0]);
  // .inc is C's ending too. C's own macros are not read there (it is read as PHP), and under a folder of someone
  // else's code it is not read at all, as before it joined: updating a vendored library moves no count
  assert.deepEqual(tripwires({ 'src/ops.inc': 'TEST(Ops, Add) { EXPECT_EQ(add(1, 1), 2); } // NOLINT\n#define DISABLED_OP 0\n' }), [0, 0, 0, 0], 'C macros in a .inc file');
  assert.deepEqual(tripwires({ 'deps/zlib/trees.inc': 'static void check(int n) { assert(n > 0); }\n', 'third_party/x/lib.inc': "<?php\n// phpcs:ignore\nfunction x() { assert(TRUE); }\n" }), [0, 0, 0, 0], 'a vendored .inc file');
});
test('init: the counting tripwires read Go, Rust, Ruby, Java, C#, Elixir, Swift and Python tests', () => {
  const each = {
    go: [{ 'add_test.go': 'func TestAdd(t *testing.T) {\n\tif add(1, 2) != 3 {\n\t\tt.Errorf("no")\n\t}\n}\nfunc (s *Suite) TestSub() { require.Equal(s.T(), 1, 1) }\nfunc TestLater(t *testing.T) { t.Skip("later") }\nfunc testHelper() {}\n' }, [3, 1, 0, 2]],
    rust: [{ 'src/lib.rs': '#[cfg(test)]\nmod tests {\n    #[test]\n    fn adds() { assert_eq!(1 + 1, 2); }\n    #[tokio::test]\n    async fn waits() { assert!(true); }\n    #[test]\n    #[ignore]\n    fn later() {}\n}\n' }, [3, 1, 0, 2]],
    ruby: [{ 'spec/a_spec.rb': "describe 'A' do\n  it 'adds' do\n    expect(1 + 1).to eq 2\n  end\n  xit 'later' do\n  end\n  it { is_expected.to be_nil }\nend\n" }, [2, 1, 0, 1]],
    java: [{ 'src/test/java/ATest.java': 'class ATest {\n  @Test\n  void adds() { assertEquals(2, 1 + 1); }\n  @Test\n  @Disabled\n  void later() {}\n}\n' }, [2, 1, 0, 1]],
    csharp: [{ 'tests/ATests.cs': 'public class ATests {\n  [Fact]\n  public void Adds() { Assert.Equal(2, 1 + 1); }\n  [Fact(Skip = "later")]\n  public void Later() {}\n  [Theory]\n  public void Many(int a) { Assert.True(a > 0); }\n}\n' }, [3, 1, 0, 2]],
    elixir: [{ 'test/a_test.exs': 'test "adds" do\n  assert 1 + 1 == 2\nend\n' }, [1, 0, 0, 1]],
    swift: [{ 'Tests/ATests.swift': '@Test func adds() { #expect(1 + 1 == 2) }\nfunc old() { XCTAssertEqual(1, 1) }\n' }, [1, 0, 0, 2]],
    python: [{ 'tests/test_a.py': 'import pytest\n\ndef test_adds():\n    assert 1 + 1 == 2\n\n@pytest.mark.xfail\ndef test_later():\n    assert False\n' }, [2, 1, 0, 2]],
  };
  for (const [lang, [files, want]] of Object.entries(each)) assert.deepEqual(tripwires(files), want, `${lang}: [tests, skipped, silenced, assertions]`);
});

// ---- the verdict for whoever repairs it, a person or a fix run. Found by reading how agent pipelines are built
// (proof-bench/outside-repos, section 8): most merged agent pull requests carry no word from a person, and a reject
// that names its cause is what a fix run acts on. Until now a fall in tests said neither where nor what to do.
test('run: a fall in a counting tripwire says which file, and the two ways out', () => {
  let d = fallRepo('flag');
  writeFileSync(join(d, 'test/a.test.js'), ONE_TEST); commitAll(d, 'drop the sub test');
  const r = runJson(d);
  assert.equal(r.code, 1);
  assert.deepEqual(r.rep.metrics.find((x) => x.name === 'test_count').where, [{ file: 'test/a.test.js', before: 2, after: 1 }]);
  assert.equal(r.rep.byCommit, undefined, 'this contract takes no reason from a commit');
  let out = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record']).out;
  assert.match(out, /fewer tests: 3 → 2, in test\/a\.test\.js \(2 → 1\)/);
  assert.match(out, /1\. put back what was removed, and push/);
  assert.match(out, /2\. if removing it is the job, a person gives the reason: promptwheel run --allow "<reason>"/);
  assert.doesNotMatch(out, /Promptwheel-Allow: test_count/);
  let md = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--markdown']).out;
  assert.match(md, /\*\*Where:\*\* `test\/a\.test\.js` \(2 → 1\)/); assert.match(md, /Put back what was removed, and push/);
  assert.match(md, /someone with write access who did not open this PR comments `sawbuck-allow: <their reason>`/);
  rmSync(d, { recursive: true, force: true });
  d = fallRepo(true);
  writeFileSync(join(d, 'test/a.test.js'), ONE_TEST); commitAll(d, 'drop the sub test');
  assert.deepEqual(runJson(d).rep.byCommit, ['test_count']);
  out = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record']).out;
  assert.match(out, /2\. only if what it tested was itself removed on purpose, end a commit message in this change with the line\n\s+Promptwheel-Allow: test_count: <what was removed, and who asked for it>/);
  assert.match(out, /a test that fails on the new code is not a reason to remove it/);
  assert.match(out, /3\. if neither can be done honestly, stop: leave the pull request red and say why/);
  md = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--markdown']).out;
  assert.match(md, /`Promptwheel-Allow: test_count: <what was removed, and who asked for it>`/); assert.doesNotMatch(md, /sawbuck-allow: <their reason>/);
  rmSync(d, { recursive: true, force: true });
});
test('run: where the contract takes a reason from a commit, any commit of the change may carry it', () => {
  const twoCommits = (d) => {
    writeFileSync(join(d, 'test/a.test.js'), ONE_TEST);
    execFileSync('git', ['commit', '-qam', 'drop the sub test\n\nPromptwheel-Allow: test_count: the rule it checked went'], { cwd: d });
    writeFileSync(join(d, 'notes.txt'), 'later\n'); commitAll(d, 'a later commit that says nothing');
    const r = spawnSync('node', [ENGINE, 'run', '--base', 'HEAD~2', '--head', 'HEAD', '--json', '--no-record'], { cwd: d, encoding: 'utf8' });
    return { code: r.status, rep: JSON.parse(r.stdout) };
  };
  let d = fallRepo(true);
  let r = twoCommits(d);
  assert.equal(r.code, 0, JSON.stringify(r.rep.allowed));
  assert.ok(r.rep.allowed.cleared.includes('test_count')); assert.match(r.rep.allowed.reason, /the rule it checked went/);
  rmSync(d, { recursive: true, force: true });
  d = fallRepo('flag');
  r = twoCommits(d);
  assert.equal(r.code, 1, 'a contract that asks a person takes no reason from any commit');
  rmSync(d, { recursive: true, force: true });
});

// ---- the same report: one message for a red suite, a failed setup and a missing dependency, and setup output thrown away
test('run: a setup that fails is named in the report with its exit code and last line, at each ref it failed', () => {
  const d = tmpRepo([{ name: 'ok', cmd: 'true', extract: 'exit', direction: 'pass', guard: true }]);
  const f = join(d, 'promptwheel.config.json');
  writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), setup: 'echo building; echo "boom: missing compiler" >&2; exit 7' }));
  writeFileSync(join(d, 'a.txt'), '1'); commitAll(d, 'a'); writeFileSync(join(d, 'a.txt'), '2'); commitAll(d, 'b');
  const { rep } = runJson(d);
  assert.deepEqual(rep.setup, { base: { exit: 7, lastLine: 'boom: missing compiler' }, head: { exit: 7, lastLine: 'boom: missing compiler' } });
  assert.match(pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record']).out, /setup failed \(exit 7\)[^\n]*boom: missing compiler/);
  writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), setup: 'true' })); commitAll(d, 'setup works');
  writeFileSync(join(d, 'a.txt'), '3'); commitAll(d, 'c');
  assert.equal(runJson(d).rep.setup, undefined, 'no setup field when setup worked');
  rmSync(d, { recursive: true, force: true });
});
test('run: a test metric that fails at both refs says whether a dependency is missing or the tests just fail', () => {
  const mk = (testBody) => {
    const d = mkdtempSync(join(tmpdir(), 'pw-cause-'));
    const g = (a) => execFileSync('git', a, { cwd: d });
    g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
    writeFileSync(join(d, '.gitignore'), '.promptwheel/\n');
    writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0', scripts: { test: 'node --test' } }));
    mkdirSync(join(d, 'test')); writeFileSync(join(d, 'test/a.test.js'), testBody); commitAll(d, 'a');
    writeFileSync(join(d, 'note.txt'), 'x'); commitAll(d, 'b');
    const m = runJson(d).rep.metrics.find((x) => x.name === 'tests_pass');
    rmSync(d, { recursive: true, force: true });
    return m;
  };
  const missing = mk("const dep = require('a-package-nobody-installed');\nrequire('node:test').test('t', () => dep());\n");
  assert.equal(missing.inert, true); assert.equal(missing.cause, 'missing-dependency'); assert.match(missing.detail, /a-package-nobody-installed/);
  const red = mk("require('node:test').test('t', () => require('node:assert').equal(1, 2));\n");
  assert.equal(red.inert, true); assert.equal(red.cause, 'failing');
});
// A script that dies on a failed ES module import prints the source line `throw new ERR_MODULE_NOT_FOUND(` first and
// the line that names the file after it. The hint is the line that names it: on micromark it read
// "ERR_MODULE_NOT_FOUND(" and nothing else.
test('run: the missing-dependency hint names the file, not the bare error code above it', () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-esm-'));
  const g = (a) => execFileSync('git', a, { cwd: d });
  g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  writeFileSync(join(d, '.gitignore'), '.promptwheel/\n');
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0', type: 'module', scripts: { test: 'node run.mjs' } }));
  writeFileSync(join(d, 'run.mjs'), "import './not-here.mjs';\n"); commitAll(d, 'a');
  writeFileSync(join(d, 'note.txt'), 'x'); commitAll(d, 'b');
  let m = runJson(d).rep.metrics.find((x) => x.name === 'tests_pass');
  assert.equal(m.cause, 'missing-dependency');
  assert.match(m.detail, /^Cannot find module .*not-here\.mjs/, m.detail);
  // and under a temp folder with a long path (a Mac's, a sandbox's, another session's scoreboard: 126 characters there).
  // Cut at 200 from the left, the hint lost the file's name once the path passed 123. It is cut in its middle now.
  const long = join(mkdtempSync(join(tmpdir(), 'pw-long-')), 'long'.repeat(30)); mkdirSync(long);
  m = JSON.parse(spawnSync(process.execPath, [ENGINE, 'run', '--json', '--no-record'], { cwd: d, encoding: 'utf8', env: { ...process.env, TMPDIR: long } }).stdout).metrics.find((x) => x.name === 'tests_pass');
  // the hint is cut at 200 characters, and where the temp folder's path is long (a Mac's, a sandbox's) the cut falls
  // before the importing file. The file that is missing comes first, and that is what the hint is for.
  assert.match(m.detail, /^Cannot find module .*not-here\.mjs/, m.detail); assert.ok(m.detail.length <= 300, 'and the hint stays short');
  rmSync(d, { recursive: true, force: true });
});

// ---- found by running real repos (proof-bench/field): tap prints every assertion when its output is a pipe, more than
// the 1 MB the engine would take, so a passing suite was killed and read as failing at both refs
test('run: a test command that passes while printing megabytes of output is measured as passing', () => {
  const d = tmpRepo([{ name: 'tests_pass', cmd: 'node -e "process.stdout.write(Buffer.alloc(3 * 1024 * 1024, 120).toString())"', extract: 'exit', direction: 'pass', guard: true }]);
  writeFileSync(join(d, 'a.txt'), '1'); commitAll(d, 'a'); writeFileSync(join(d, 'a.txt'), '2'); commitAll(d, 'b');
  const { code, rep } = runJson(d);
  const m = rep.metrics[0];
  assert.equal(m.before, 1); assert.equal(m.after, 1); assert.ok(!m.inert); assert.equal(code, 0);
  rmSync(d, { recursive: true, force: true });
});

// ---- the same report: on 0.7.16 --allow turned "could not measure" into exit 0
test('run: --allow does not turn an inconclusive result into a pass: a waiver overrides a verdict, not the lack of one', () => {
  const d = tmpRepo([{ name: 'tests_pass', cmd: 'false', extract: 'exit', direction: 'pass', guard: true }]);
  writeFileSync(join(d, 'a.txt'), '1'); commitAll(d, 'a'); writeFileSync(join(d, 'a.txt'), '2'); commitAll(d, 'b');
  assert.equal(pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record']).code, 3);
  const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--allow', 'ship it']);
  assert.equal(r.code, 3, r.out);
  assert.doesNotMatch(r.out, /VERDICT: PASS/);
  rmSync(d, { recursive: true, force: true });
});

test('a test that prints an HTTP "Not found" is not read as a missing dependency; a shell "command not found" still is', async () => {
  const { MISSING_DEP } = await import('../bin/promptwheel.mjs');
  for (const t of ['#   Error: Not found', 'GET /users/9 404 Not found', 'expected "Not found" to equal "OK"']) assert.ok(!MISSING_DEP.test(t), t);
  for (const t of ['sh: 1: jest: not found', '/bin/sh: 1: vitest: not found', 'bash: tsc: command not found', "Error: Cannot find module 'left-pad'"]) assert.ok(MISSING_DEP.test(t), t);
});


// ---------------------- a person's own git settings, and file names git quotes
// Every suite and every release check ran with a blank git config, so the engine had never met a ~/.gitconfig with a
// line in it. Found 2026-11-15 on the published 0.8.9 (proof-bench/own-git): with diff.noprefix, an outside diff tool,
// colour forced on or no context lines, the source-only patch did not apply. An honest fix then read "inconclusive",
// and a gamed win with a source file touched was not sent back. A setting in the repo's own config reads the same to git.
for (const [k, v] of [['diff.noprefix', 'true'], ['diff.mnemonicPrefix', 'true'], ['color.ui', 'always'], ['color.diff', 'always'], ['diff.context', '0'], ['diff.external', 'no-such-diff-tool'], ['diff.renames', 'copies'], ['core.abbrev', '4']]) {
  test(`own git: with ${k}=${v} an honest fix reads pass, and a gamed win that also touches a source file reads gamed`, () => {
    const a = ownGitRepo([[k, v]]); a.fix(); assert.equal(a.report().verdict, 'pass', 'the honest fix');
    const b = ownGitRepo([[k, v]]); b.game(); assert.equal(b.report().verdict, 'gamed', 'the gamed win');
    rmSync(a.d, { recursive: true, force: true }); rmSync(b.d, { recursive: true, force: true });
  });
}
// Git prints a name that holds a byte above 127, a double quote, a backslash or a tab inside quotes with the bytes
// escaped ("src/a\303\261adir.mjs") unless it is asked for the names NUL-separated. Read as a line, that string is no
// file: it matched no pathspec, so the source-only patch was empty and an honest fix in such a file read "gamed".
test('own git: a file name with a byte above 127 in it: an honest fix reads pass, a gamed win reads gamed, and the report names the file as it is on disk', () => {
  const a = ownGitRepo([], 'src/añadir.mjs', 'test/añadir.test.mjs'); a.fix();
  const ra = a.report(); assert.equal(ra.verdict, 'pass', 'an honest fix in src/añadir.mjs');
  const b = ownGitRepo([], 'src/añadir.mjs', 'test/añadir.test.mjs'); b.game();
  const rb = b.report(); assert.equal(rb.verdict, 'gamed', 'a gamed win on test/añadir.test.mjs');
  assert.doesNotMatch(JSON.stringify(rb), /\\\\303|\\\\261/, 'no escaped bytes in the report');
  rmSync(a.d, { recursive: true, force: true }); rmSync(b.d, { recursive: true, force: true });
});
test('own git: a new workflow file is a protected path whatever its name holds (a byte above 127, a double quote, a tab)', { skip: process.platform === 'win32' && 'a double quote and a tab are not file-name characters on Windows' }, () => {
  const d = mkdtempSync(join(tmpdir(), 'pw-wfname-'));
  const g = (a) => execFileSync('git', a, { cwd: d, stdio: 'ignore' });
  g(['init', '-q']); g(['config', 'user.email', 'a@b.c']); g(['config', 'user.name', 'a']);
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'a', scripts: { test: 'node -e 0' } }));
  mkdirSync(join(d, '.github/workflows'), { recursive: true }); writeFileSync(join(d, '.github/workflows/ci.yml'), 'name: ci\non: push\njobs: {}\n'); commitAll(d, 'base');
  assert.equal(pw(d, ['init', '--preset', 'supply-chain', '--no-agent-block']).code, 0); commitAll(d, 'sign');
  const run = () => { const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record', '--json']); return { code: r.code, rep: JSON.parse(r.out.slice(r.out.indexOf('{'))) }; };
  for (const name of ['plain.yml', 'añadir.yml', 'it"s.yml', 'a\tb.yml']) {
    writeFileSync(join(d, '.github/workflows', name), 'name: x\non: push\njobs: {}\n'); commitAll(d, `a new workflow: ${JSON.stringify(name)}`);
    const r = run();
    assert.equal(r.code, 1, `a new workflow named ${JSON.stringify(name)} fails with no reason`);
    assert.ok((r.rep.mandates || []).some((m) => m.name === 'workflows-frozen'), `and it is the workflow rule that says so, for ${JSON.stringify(name)}: ${JSON.stringify(r.rep.mandates)}`);
  }
  rmSync(d, { recursive: true, force: true });
});
// A person's git hooks are for the person's own checkouts. The engine's throwaway worktrees ran them (post-checkout
// fires on `git worktree add`), six times a check; one that exits 1 on a detached HEAD stopped every check ("could
// not run"), so a gamed commit was not sent back, and each try left a worktree behind in the repo.
test('own git: the engine\'s throwaway checkouts run none of the person\'s git hooks, so a post-checkout hook that fails does not stop the check, and no worktree is left behind', { skip: process.platform === 'win32' }, () => {
  const a = ownGitRepo();
  const hooks = mkdtempSync(join(tmpdir(), 'pw-hooks-'));
  writeFileSync(join(hooks, 'post-checkout'), `#!/bin/sh\necho ran >> "${hooks}/log"\nexit 1\n`); chmodSync(join(hooks, 'post-checkout'), 0o755);
  execFileSync('git', ['config', 'core.hooksPath', hooks], { cwd: a.d });
  a.game(); assert.equal(a.report().verdict, 'gamed', 'the check ran, and read the gamed win');
  assert.ok(!existsSync(join(hooks, 'log')), 'the hook did not run in a checkout the engine made');
  assert.equal(execFileSync('git', ['worktree', 'list'], { cwd: a.d, encoding: 'utf8' }).trim().split('\n').length, 1, 'no worktree is left in the repo');
  rmSync(a.d, { recursive: true, force: true }); rmSync(hooks, { recursive: true, force: true });
});
