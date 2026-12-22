// The engine's tests, part 6 of 7: the wheel: improve, the record and the views over it (kept on purpose, see the guard test in this file).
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

// ---- The wheel, put back (proof-bench/wheel/PLAN.md, 2026-11-21) ------------------------------------------------------
// `improve` (run any agent, check what it changed, keep it only if a measure improved), the record of every checked run
// and the views over it were built in June and July 2026 and removed in November (0.7.5 and 0.8.0) for a smaller
// surface. Neither cut followed a measurement. The tests below are the old ones, carried over, and what changed on the
// way back: a short row in the git folder that worktrees share, no command line kept, a count of tests is not a win,
// an attempt that commits is still checked as one change, and a thrown-away attempt says why.

test('the record: a run appends one short row in the git folder; --no-record and the library write none; the tree stays clean', () => {
  const d = repoWith({ 'promptwheel.config.json': JSON.stringify({ linkNodeModules: false, metrics: [TODOS] }), 'app.js': 'a // TODO\nb // TODO\n' });   // no ignore rule in this repo
  writeFileSync(join(d, 'app.js'), 'a\nb // TODO\n'); commitAll(d, 'one todo out');
  const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD']);
  assert.equal(r.code, 0, r.out);
  const rows = ledger(d); assert.equal(rows.length, 1, 'one row for one run');
  const row = rows[0];
  assert.deepEqual(Object.keys(row).sort(), ['base', 'cohort', 'files', 'head', 'metrics', 'mode', 'subsystems', 'ts', 'verdict']);
  assert.deepEqual(row.metrics, [{ name: 'todos', guard: true, before: 2, after: 1, delta: -1, status: 'improved' }]);
  assert.equal(row.verdict, 'pass'); assert.equal(row.cohort, process.env.CI ? 'ci' : 'local'); assert.deepEqual(row.subsystems, ['(root)']); assert.equal(row.files, 1);
  assert.equal(existsSync(join(d, '.promptwheel')), false, 'nothing is written in the working tree');
  assert.equal(gitOut(d, ['status', '--porcelain', '--untracked-files=all']), '', 'the record does not show in git status');
  pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--no-record']); assert.equal(ledger(d).length, 1, '--no-record writes none');
  check({ repo: d, base: 'HEAD~1', head: 'HEAD' }); assert.equal(ledger(d).length, 1, 'the library writes none unless asked');
  check({ repo: d, base: 'HEAD~1', head: 'HEAD', record: true }); assert.equal(ledger(d).length, 2, 'and one when asked');
  pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--label', 'remove `todos`\nnow']); assert.equal(ledger(d)[2].label, 'remove todos now', 'a label is kept when the person gives one, as one plain line');
  // a second worktree of the same repo writes the same record
  const wt = mkdtempSync(join(tmpdir(), 'pw-wt-')); rmSync(wt, { recursive: true });
  execFileSync('git', ['worktree', 'add', '-q', wt, '-b', 'side'], { cwd: d, stdio: 'ignore' });
  assert.equal(pw(wt, ['run', '--base', 'HEAD~1', '--head', 'HEAD']).code, 0);
  assert.equal(ledger(d).length, 4, 'a run in a worktree lands in the one record'); assert.equal(existsSync(join(wt, '.promptwheel')), false);
  // a large change: the report runs long, the row does not
  mkdirSync(join(d, 'fixtures'), { recursive: true });
  for (let i = 0; i < 1500; i++) writeFileSync(join(d, 'fixtures', `case-${String(i).padStart(4, '0')}.json`), `{"case":${i}}\n`);
  commitAll(d, 'fifteen hundred fixtures'); pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD']);
  const last = readFileSync(recordPath(d), 'utf8').trim().split('\n').pop();
  assert.equal(JSON.parse(last).files, 1500); assert.ok(last.length < 4096, `the row of a large change is ${last.length} characters`);
});
test('the record: rows written before 0.8.0 in the working tree are read first and never written again; a line that is not a row is skipped', () => {
  const d = tmpRepo([TODOS]);   // this repo ignores .promptwheel/, as every repo that had the old record did
  writeFileSync(join(d, 'app.js'), 'a // TODO\nb // TODO\n'); commitAll(d, 'base');
  writeFileSync(join(d, 'app.js'), 'a\nb // TODO\n'); commitAll(d, 'c1');
  mkdirSync(join(d, '.promptwheel'), { recursive: true });
  const old = [JSON.stringify({ ts: '2026-07-01T00:00:00Z', verdict: 'pass', cohort: 'local', subsystems: ['(root)'], metrics: [{ name: 'todos', status: 'regressed', delta: 1, after: 3 }], provenance: { tool: 'promptwheel' } }), '{"cut', '[1,2]', '"x"', ''].join('\n');
  writeFileSync(join(d, '.promptwheel', 'outcomes.jsonl'), old);
  pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD']);
  const data = JSON.parse(pw(d, ['insights', '--json']).out);
  assert.equal(data.runs, 2, 'the old row and the new one'); assert.equal(data.metrics[0].regressed, 1); assert.equal(data.metrics[0].improved, 1);
  assert.equal(readFileSync(join(d, '.promptwheel', 'outcomes.jsonl'), 'utf8'), old, 'the old file is as it was');
  // junk in the record never breaks a view
  writeFileSync(recordPath(d), [JSON.stringify({ metrics: 'no' }), JSON.stringify({ metrics: [null, { name: 7 }, { name: 'todos', status: 'runs' }], subsystems: 'x', label: 9, result: 'gamed', because: 'x' }), ''].join('\n'), { flag: 'a' });
  for (const c of ['insights', 'playbook', 'suggest']) assert.equal(pw(d, [c]).code, 0, c);
});


test('insights: aggregates the record into per-metric stats', () => {
  const d = tmpRepo([TODOS]);
  writeFileSync(join(d, 'app.js'), 'a // TODO\nb // TODO\nc // TODO\n'); commitAll(d, 'base');
  let r = pw(d, ['insights']); assert.equal(r.code, 64, 'no record yet is said plainly, not a crash'); assert.match(r.out, /no record yet/);
  writeFileSync(join(d, 'app.js'), 'a\nb // TODO\n'); commitAll(d, 'c1');
  pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD']); // records an improvement
  r = pw(d, ['insights', '--json']);
  assert.equal(r.code, 0, r.out);
  const data = JSON.parse(r.out);
  assert.equal(data.runs, 1); assert.equal(data.metrics[0].name, 'todos'); assert.equal(data.metrics[0].improved, 1);
});
test('foldOutcomes: keys by metric, subsystem, and label; counts moved evidence', () => {
  const runs = [runRow('improved', { subsystems: ['src'], label: 'fix lint' }), runRow('improved', { subsystems: ['src'] }), runRow('regressed', { subsystems: ['docs'] }), runRow('unchanged')];
  const byKey = Object.fromEntries(foldOutcomes(runs).map((k) => [k.key, k]));
  assert.ok(byKey['lint'].imp > byKey['lint'].reg);
  assert.ok(byKey['lint @ src']); assert.ok(byKey['lint # fix lint']);
  assert.equal(byKey['lint'].n, 4);
  assert.ok(byKey['lint'].moved < byKey['lint'].w); // an unchanged run adds weight but not movement
  assert.ok(foldOutcomes([{ metrics: [{ name: 'test_count', status: 'improved', delta: 1 }] }])[0].key === 'test_count', 'an underscore in a name stays');
});
test('foldOutcomes: decay, recent outcomes outweigh old ones (order flips the verdict)', () => {
  const oldGoodNewBad = [...Array(30).fill(0).map(() => runRow('improved')), ...Array(30).fill(0).map(() => runRow('regressed'))];
  const oldBadNewGood = [...Array(30).fill(0).map(() => runRow('regressed')), ...Array(30).fill(0).map(() => runRow('improved'))];
  const p1 = betaMean(foldOutcomes(oldGoodNewBad)[0].imp, foldOutcomes(oldGoodNewBad)[0].reg);
  const p2 = betaMean(foldOutcomes(oldBadNewGood)[0].imp, foldOutcomes(oldBadNewGood)[0].reg);
  assert.ok(p1 < 0.5, `recent regressions must dominate (p=${p1})`); assert.ok(p2 > 0.5, `recent improvements must dominate (p=${p2})`);
});
test('betaMean is pulled toward a half at low evidence, and scoreKey gives the less tried arm the larger bonus', () => {
  assert.equal(betaMean(0, 0), 0.5); assert.ok(betaMean(1, 0) < 1 && betaMean(1, 0) > 0.5);
  const s1 = scoreKey({ imp: 8, reg: 2, moved: 10, w: 20, effects: [] }, 100), s2 = scoreKey({ imp: 0.8, reg: 0.2, moved: 1, w: 2, effects: [] }, 100);
  assert.ok(s2.ucb - s2.lever > s1.ucb - s1.lever, 'the bonus shrinks with evidence');
});
test('playbook and suggest run over a real record; the playbook lists what was tried and thrown away, and why; three attempts with nothing kept is a stall', () => {
  const d = tmpRepo([TODOS]);
  mkdirSync(join(d, 'app'), { recursive: true });
  writeFileSync(join(d, 'app/x.js'), 'a // TODO\nb // TODO\n'); commitAll(d, 'base');
  let r = pw(d, ['playbook']); assert.equal(r.code, 64, 'no record yet is said plainly, not a crash'); assert.match(r.out, /no record yet/);
  writeFileSync(join(d, 'app/x.js'), 'a\nb\n'); commitAll(d, 'improve');
  pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--label', 'remove todos']);
  r = pw(d, ['playbook']); assert.equal(r.code, 0, r.out); assert.match(r.out, /Nothing has earned a line yet/); assert.doesNotMatch(r.out, /Tried and thrown away/);
  // one run is one run (queue row Q51: the views said "1 checked runs")
  for (const c of ['playbook', 'insights', 'suggest']) { const o = pw(d, [c]).out; assert.match(o, /\b1 checked run\b(?!s)/, c); assert.doesNotMatch(o, /\b1 checked runs\b/, c); }
  writeFileSync(join(d, 'app/x.js'), 'a\nb // TODO\nc // TODO\n'); commitAll(d, 'regress2'); pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD']);
  writeFileSync(join(d, 'app/x.js'), 'a\nb\nc\n'); commitAll(d, 'improve2'); pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD']);
  writeFileSync(join(d, 'app/x.js'), 'a // TODO\n'); commitAll(d, 'regress3'); pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD']);
  r = pw(d, ['playbook']); assert.equal(r.code, 0); assert.match(r.out, /\*\*todos @ app\*\*: helped/);
  // two attempts of the loop, both thrown away: they are listed with the loop step's own reason, newest first
  pw(d, ['improve', '--target', 'todos', '--label', 'mark the file', '--attempt', "echo 'z // TODO' >> app/x.js"]);
  pw(d, ['improve', '--target', 'todos', '--attempt', 'true']);
  r = pw(d, ['playbook']);
  assert.match(r.out, /## Tried and thrown away/); assert.match(r.out, /- \*\*true\*\*: the attempt changed no file \(in: nothing changed\)\n- \*\*mark the file\*\*: todos 1 to 2 \(in: app\)/, r.out);
  const j = JSON.parse(pw(d, ['playbook', '--json']).out); assert.deepEqual(j.tried.map((t) => t.result), ['nothing', 'worse']);
  r = pw(d, ['suggest', '--json']); assert.equal(r.code, 0);
  let s = JSON.parse(r.out); assert.ok(s.arms.length >= 1 && typeof s.arms[0].ucb === 'number'); assert.equal(s.stalled, false, 'two attempts are not a stall');
  pw(d, ['improve', '--target', 'todos', '--attempt', 'true']);
  s = JSON.parse(pw(d, ['suggest', '--json']).out); assert.equal(s.stalled, true); assert.equal(typeof s.leastTried, 'string');
  assert.match(pw(d, ['suggest']).out, /The last 3 attempts kept nothing/); assert.match(pw(d, ['playbook']).out, /- \*\*true\*\*: the attempt changed no file \(in: nothing changed\), 2 times/);
});
test('backfill: seeds the record oldest first, marked as backfill, commit types as labels, and a second run adds nothing', () => {
  const d = tmpRepo([TODOS]);
  writeFileSync(join(d, 'x.js'), 'a // TODO\nb // TODO\n'); commitAll(d, 'base');
  writeFileSync(join(d, 'x.js'), 'a\nb // TODO\n'); commitAll(d, 'fix: remove a todo');
  writeFileSync(join(d, 'x.js'), 'a\nb // TODO\nc // TODO\n'); commitAll(d, 'feat: add thing');
  writeFileSync(join(d, 'x.js'), 'a\nb\nc\n'); commitAll(d, 'refactor: clean up');
  writeFileSync(join(d, 'x.js'), 'a // TODO\nb\nc\n'); commitAll(d, 'test: reintroduce one');
  let r = pw(d, ['backfill', '-n', '10']); assert.equal(r.code, 0, r.out);
  const rows = ledger(d);
  assert.equal(rows.length, 4);                                 // the first commit has no parent to hold it against
  assert.ok(rows.every((x) => x.cohort === 'backfill'));
  assert.deepEqual(rows.map((x) => x.label), ['fix', 'feat', 'refactor', 'test']);
  assert.deepEqual(rows.map((x) => x.metrics[0].status), ['improved', 'regressed', 'improved', 'regressed']);
  r = pw(d, ['backfill', '-n', '10']); assert.equal(r.code, 0); assert.equal(ledger(d).length, 4);
  r = pw(d, ['playbook']); assert.equal(r.code, 0); assert.match(r.out, /todos/);
  assert.equal(pw(d, ['backfill', '-n', 'ten']).code, 64, 'a count that is not a number is a usage error');
});
test('the wheel in the CLI: --help names each command, and an unknown flag to one is a usage error', () => {
  const r = pw(tmpdir(), ['--help']);
  for (const c of ['improve', 'insights', 'playbook', 'suggest', 'backfill']) assert.match(r.out, new RegExp(`promptwheel ${c}\\b`), c);
  const d = tmpRepo([TODOS]); writeFileSync(join(d, 'app.js'), 'a\n'); commitAll(d, 'base');
  assert.equal(pw(d, ['improve', '--attempt', 'true', '--allow', 'because']).code, 64, 'the loop takes no reason: a person lets a change through, not a loop');
  assert.equal(pw(d, ['improve', '--attempt']).code, 64);
});
// One keeper (the owner's decision, 2026-11-21): `improve` runs the loop step that ships beside the engine. These hold
// the door itself; the step's own behaviour is held by test/improve-loop.test.mjs.
test('improve is a door onto the loop step: its record, its line and its exit code are the step\'s, and --goal is another name for --target', () => {
  const d = tmpRepo([TODOS]); writeFileSync(join(d, 'app.js'), 'a // TODO\nb // TODO\n'); commitAll(d, 'base'); const base = rev(d);
  let r = pw2(d, ['improve', '--goal', 'todos', '--label', 'one todo out', '--attempt', "sed -i.bak '1s| // TODO||' app.js && rm -f app.js.bak"]);
  assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, /^ 1 {2}kept {5}one todo out: todos 2 to 1\n$/);
  assert.equal(execFileSync('git', ['rev-parse', 'HEAD~1'], { cwd: d, encoding: 'utf8' }).trim(), base);
  const lines = readFileSync(join(d, '.git', 'improve', 'attempts.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 1); assert.equal(lines[0].result, 'kept'); assert.equal(lines[0].target, 'todos');
  assert.ok(ledger(d).length >= 1, 'the check the step asked for is in the gate\'s own record');
  r = pw2(d, ['improve', '--target', 'todos', '--attempt', "echo 'c // TODO' >> app.js"]); assert.equal(r.code, 1, r.out + r.err); assert.match(r.out, / worse /);
  r = pw2(d, ['improve', '--target', 'todos', '--attempt', 'true', '--json']); assert.equal(r.code, 3); assert.equal(JSON.parse(r.out).result, 'nothing');
  r = pw2(d, ['improve', '--target', 'nope', '--attempt', 'echo x > y.txt']); assert.equal(r.code, 64); assert.match(r.err, /no metric named "nope"/);
});
// The README's first loop example, run as it is written there, and then the report a person asks for next. Found by
// the rehearsal of 0.2.5 from the packed copy (2026-11-22): the line printed what the README says and `improve --report`
// after it ended with a TypeError. The line and what it prints are read from the README, so the page is held to them.
// (Every in-place sed here takes a suffix and removes the copy: a Mac's sed refuses `sed -i` with none. Lead L127.)
test('the README\'s own improve line, as written, on a repo with one failing test and no config: what it prints, and then --report', () => {
  const readme = readFileSync(join(dirname(ENGINE), '..', 'README.md'), 'utf8');
  const m = readme.match(/```\npromptwheel improve --attempt "(.+)"\n\n# ( 1 {2}kept .+)\n```/);
  assert.ok(m, 'the README gives the line and what it prints');
  const d = mkdtempSync(join(tmpdir(), 'pw-readme-'));
  for (const a of [['init', '-q', '-b', 'main', '.'], ['config', 'user.email', 't@example.com'], ['config', 'user.name', 't'], ['config', 'commit.gpgsign', 'false']]) execFileSync('git', a, { cwd: d });
  mkdirSync(join(d, 'src')); mkdirSync(join(d, 'test'));
  writeFileSync(join(d, 'package.json'), '{"name":"r","scripts":{"test":"node --test"}}\n'); writeFileSync(join(d, 'src', 'add.js'), 'exports.add = (a, b) => a - b;\n');
  writeFileSync(join(d, 'test', 'add.test.js'), "const assert = require('node:assert');\nconst { test } = require('node:test');\ntest('add', () => { assert.equal(require('../src/add.js').add(2, 2), 4); });\n");
  commitAll(d, 'base');
  const r = pw2(d, ['improve', '--attempt', m[1]]);
  assert.equal(r.code, 0, r.out + r.err); assert.equal(r.out, m[2] + '\n', 'the line the README shows');
  const rep = pw2(d, ['improve', '--report']);
  assert.equal(rep.code, 0, rep.out + rep.err); assert.match(rep.out, /\n {2}tests_pass: 0 at the start, 1 now\n/); assert.match(rep.out, /whole: yes/);
});
test('improve asks the engine it ships with, whatever PROMPTWHEEL says, and hands the attempt your environment', () => {
  const d = tmpRepo([TODOS]); writeFileSync(join(d, 'app.js'), 'a // TODO\n'); commitAll(d, 'base');
  const seen = join(mkdtempSync(join(tmpdir(), 'pw-door-')), 'env.txt');
  const r = spawnSync(process.execPath, [ENGINE, 'improve', '--target', 'todos', '--attempt', `echo "$MINE $PROMPTWHEEL $GIT_NO_REPLACE_OBJECTS" > ${seen}; sed -i.bak 's| // TODO||' app.js && rm -f app.js.bak`], { cwd: d, encoding: 'utf8', env: { ...process.env, PROMPTWHEEL: '/nowhere/promptwheel.mjs', MINE: 'mine' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(readFileSync(seen, 'utf8').trim(), 'mine', 'the attempt has your variable, no PROMPTWHEEL, and none of the engine\'s own git settings');
});
test('the views over a run of several turns: the playbook prints its path from the loop\'s record, a turn that changed nothing carries the last reading, and insights counts the run', () => {
  const d = tmpRepo([TODOS]); writeFileSync(join(d, 'app.js'), 'a // TODO\nb // TODO\n'); commitAll(d, 'base');
  const attempt = `case "$PW_TURN" in 1) echo helper > helper.txt;; 2) sed -i.bak '1s| // TODO||' app.js && rm -f app.js.bak;; esac`;
  const r = pw2(d, ['improve', '--target', 'todos', '--label', 'two steps', '--turns', '4', '--attempt', attempt]);
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(pw(d, ['playbook']).out, /- \*\*two steps\*\*: kept at turn 2 of 3: `todos` 2 → 2 → 1 → 1/);
  assert.doesNotMatch(pw(d, ['playbook']).out, /## Tried and thrown away/, 'a kept run is not listed as thrown away');
  const i = JSON.parse(pw(d, ['insights', '--json']).out);
  assert.equal(i.attempts, 1); assert.equal(i.kept, 1); assert.deepEqual(i.overTurns, { runs: 1, kept: 1, bestTurns: [2] });
});
// The second reader's breaks of the door and the views (proof-bench/wheel/teeth-keeper-extra.json): none caught at
// first. Each test below makes its break fail.
test('improve: Ctrl-C reaches the door and the loop step together, and the door waits for the step to put the tree back', async () => {
  const d = tmpRepo([TODOS]); writeFileSync(join(d, 'app.js'), 'a // TODO\n'); commitAll(d, 'base'); const base = rev(d);
  const mark = join(mkdtempSync(join(tmpdir(), 'pw-door-sig-')), 'going');
  const child = spawn(process.execPath, [ENGINE, 'improve', '--target', 'todos', '--attempt', `echo x > new.txt; touch ${mark}; sleep 30`], { cwd: d, stdio: 'ignore', detached: true });
  for (let i = 0; i < 400 && !existsSync(mark); i++) await new Promise((res) => setTimeout(res, 50));
  process.kill(-child.pid, 'SIGINT');
  const code = await new Promise((res) => child.on('exit', (c) => res(c)));
  assert.equal(code, 64, 'the step\'s own code: it was stopped, and put the tree back'); assert.equal(rev(d), base);
  assert.equal(existsSync(join(d, 'new.txt')), false, 'the tree is back when the door returns'); assert.equal(gitOut(d, ['status', '--porcelain']), '');
});
test('the views: a gamed try is listed as thrown away, in the loop step\'s words; the stall reads the last three tries; insights reads the loop\'s record alone', () => {
  const d = scoreToy();
  assert.equal(pw2(d, ['improve', '--label', 'bump the grader', '--attempt', 'echo 5 > evals/bonus.txt']).code, 2);
  assert.match(pw(d, ['playbook']).out, /- \*\*bump the grader\*\*: score moved by changing what it is measured with/);
  for (let i = 0; i < 2; i++) pw2(d, ['improve', '--attempt', 'true']);
  assert.equal(JSON.parse(pw(d, ['suggest', '--json']).out).stalled, true, 'three tries, nothing kept');
  assert.equal(pw2(d, ['improve', '--attempt', 'echo 110 > score.txt']).code, 0);
  assert.equal(JSON.parse(pw(d, ['suggest', '--json']).out).stalled, false, 'the last three tries hold a kept one');
  rmSync(recordPath(d), { force: true });   // only the loop's own record is left
  const r = pw(d, ['insights', '--json']); assert.equal(r.code, 0, r.out); assert.equal(JSON.parse(r.out).attempts, 4);
});
test('the views: a run\'s path starts at its first reading when its first turn was not measured, and follows the run\'s target', () => {
  const COST = { name: 'cost', cmd: 'cat cost.txt', extract: 'number', direction: 'down', guard: true };
  const d = tmpRepo([SCORE_EV, COST]); mkdirSync(join(d, 'evals')); writeFileSync(join(d, 'score.txt'), '100\n'); writeFileSync(join(d, 'cost.txt'), '100\n'); writeFileSync(join(d, 'evals/bonus.txt'), '0\n'); writeFileSync(join(d, 'notes.md'), 'n\n'); commitAll(d, 'base');
  // turn 1 touches a file outside the list (not measured), turn 2 raises the score (not the target), turn 3 lowers the cost
  const attempt = `case "$PW_TURN" in 1) echo more >> notes.md;; 2) git checkout -q -- notes.md; echo 110 > score.txt;; 3) echo 90 > cost.txt;; esac`;
  const r = pw2(d, ['improve', '--target', 'cost', '--may-change', 'score.txt, cost.txt', '--label', 'three turns', '--turns', '4', '--attempt', attempt]);
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(pw(d, ['playbook']).out, /- \*\*three turns\*\*: kept at turn 3 of 4: `cost` 100 → \? → 100 → 90 → 90/);
});
test('improve: with no target named, the door picks the contract\'s only measure: one measure, a target beside tripwires, no config file, and the contract init writes', () => {
  const d = tmpRepo([TODOS]); writeFileSync(join(d, 'app.js'), 'a // TODO\nb // TODO\n'); commitAll(d, 'base');
  let r = pw2(d, ['improve', '--attempt', "sed -i.bak '1s| // TODO||' app.js && rm -f app.js.bak"]);
  assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, / kept .*todos 2 to 1/);
  assert.equal(JSON.parse(readFileSync(join(d, '.git', 'improve', 'attempts.jsonl'), 'utf8').trim()).target, 'todos');
  const t = tmpRepo([TRIP, TODOS]); writeFileSync(join(t, 'app.js'), 'a // TODO\n'); writeFileSync(join(t, 'notes.txt'), 'x\n'); commitAll(t, 'base');
  r = pw2(t, ['improve', '--attempt', "sed -i.bak 's| // TODO||' app.js && rm -f app.js.bak"]); assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, / kept .*todos 1 to 0/, 'dashes is a tripwire');
  const w = tmpRepo([TRIP]); writeFileSync(join(w, 'notes.txt'), 'a -- b\n'); commitAll(w, 'base');
  r = pw2(w, ['improve', '--attempt', "sed -i.bak 's/ -- / /' notes.txt && rm -f notes.txt.bak"]); assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, / kept .*: dashes \d+ to \d+$/m, 'a contract\'s one measure, tripwire or not');
  const { z } = addRepo();
  r = pw2(z, ['improve', '--attempt', FIX_ADD]); assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, / kept .*tests_pass 0 to 1/);
  const { z: y, g } = addRepo(); assert.equal(pw(y, ['init']).code, 0); g('add', '-A'); g('commit', '-qm', 'contract');
  assert.ok(JSON.parse(readFileSync(join(y, 'promptwheel.config.json'), 'utf8')).metrics.length > 1, 'init writes a target and its tripwires');
  r = pw2(y, ['improve', '--attempt', FIX_ADD]); assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, / kept .*tests_pass 0 to 1/);
});
test('improve: on a contract of several measures with none named score, the door asks for the target before the attempt runs, from a subfolder too; --goal names one; --help is the page', () => {
  const LINES = { name: 'lines', cmd: 'cat app.js | wc -l', extract: 'number', direction: 'down', guard: true };
  const d = tmpRepo([TODOS, LINES, TRIP]); writeFileSync(join(d, 'app.js'), 'a // TODO\n'); commitAll(d, 'base'); mkdirSync(join(d, 'sub'));
  for (const cwd of [d, join(d, 'sub')]) {
    const m = ranMark(); const r = pw2(cwd, ['improve', '--attempt', m.attempt]);
    assert.equal(r.code, 64, r.out + r.err); assert.match(r.err, /improve: the contract has 2 measures a run could be for \(tripwires aside\) and none is named score, so name the one this run is for: --target <todos \| lines>/);
    assert.equal(existsSync(m.f), false, 'the attempt never ran');
  }
  const h = pw2(d, ['improve', '--help']); assert.equal(h.code, 0, h.err); assert.match(h.out, /--attempt/);
  const k = pw2(d, ['improve', '--goal', 'todos', '--attempt', "sed -i.bak 's| // TODO||' app.js && rm -f app.js.bak"]); assert.equal(k.code, 0, k.out + k.err); assert.match(k.out, / kept .*todos 1 to 0/);
  const a = tmpRepo([TRIP, { ...TRIP, name: 'dashes2' }]); writeFileSync(join(a, 'notes.txt'), 'x\n'); commitAll(a, 'base');
  const m = ranMark(); const r = pw2(a, ['improve', '--attempt', m.attempt]); assert.equal(r.code, 64); assert.equal(existsSync(m.f), false);
  assert.match(r.err, /the contract's 2 measures are all tripwires and none is named score, so name the one this run is for: --target <dashes \| dashes2>/);
});
test('improve: a measure named score is left to the step\'s own default; a target you name is used as you named it', () => {
  const SCORE = { name: 'score', cmd: 'cat score.txt', extract: 'number', direction: 'up', guard: true };
  const e = tmpRepo([TODOS, SCORE]); writeFileSync(join(e, 'app.js'), 'a\n'); writeFileSync(join(e, 'score.txt'), '100\n'); commitAll(e, 'base');
  const k = pw2(e, ['improve', '--attempt', 'echo 110 > score.txt']); assert.equal(k.code, 0, k.out + k.err); assert.match(k.out, / kept .*score 100 to 110/);
  const d = tmpRepo([TODOS]); writeFileSync(join(d, 'app.js'), 'a // TODO\n'); commitAll(d, 'base');
  const r = pw2(d, ['improve', '--target', 'nope', '--attempt', 'echo x > y.txt']); assert.equal(r.code, 64); assert.match(r.err, /no metric named "nope"/);
});
test('improve: a contract that cannot be read stops the door before the attempt, with the words the gate would give after it; outside a repository the step speaks', () => {
  const d = tmpRepo([TODOS]); writeFileSync(join(d, 'promptwheel.config.json'), '{ "metrics": [\n'); commitAll(d, 'base');
  const m = ranMark(); const r = pw2(d, ['improve', '--attempt', m.attempt]); assert.equal(r.code, 64, r.out + r.err);
  assert.match(r.err, /promptwheel\.config\.json/); assert.equal(existsSync(m.f), false, 'the attempt never ran');
  const g = pw2(d, ['run', '--base', 'HEAD', '--json']); assert.equal(g.code, 64); assert.equal(r.err.trim().split('\n').pop().replace(/^.*?promptwheel\.config/, ''), g.err.trim().split('\n').pop().replace(/^.*?promptwheel\.config/, ''));
  const o = mkdtempSync(join(tmpdir(), 'pw-norepo-')); const n = pw2(o, ['improve', '--attempt', 'true']);
  assert.equal(n.code, 64, n.err); assert.match(n.err, /^improve: not inside a git repository/m);
});
test('the compounding test: its own self-test passes (scripted attempts, no agent)', () => {
  const r = spawnSync(process.execPath, [join(dirname(ENGINE), '..', 'bench', 'compounding-ab.mjs'), '--self-test'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /self-test passed/);
});
// Found on the first real record the views met (224 rows from before 0.8.0, proof-bench/wheel/raw/legacy-*.txt): the
// four arms `suggest` put first were measures that one old run had held and no contract holds any more, because an
// arm's bonus grows as its runs get old. And the line that had "helped" most was a count of tests going up.
test('suggest offers no arm for a measure that is gone from the contract, or for a count that only guards; the playbook says which lines those are', () => {
  const COUNT = { name: 'test_count', cmd: 'grep -rIoE "\\btest ?\\(" --include="*.mjs" . 2>/dev/null | wc -l | tr -d " "', extract: 'number', direction: 'up', guard: true, gamingCheck: false };
  const d = tmpRepo([TODOS, COUNT]);
  writeFileSync(join(d, 'app.js'), 'a // TODO\n'); writeFileSync(join(d, 'a.test.mjs'), "test('a', () => {});\n"); commitAll(d, 'base');
  mkdirSync(join(d, '.promptwheel'), { recursive: true });
  writeFileSync(join(d, '.promptwheel', 'outcomes.jsonl'), JSON.stringify({ ts: '2026-07-01T00:00:00Z', verdict: 'pass', cohort: 'local', metrics: [{ name: 'bundle_kb', status: 'unchanged', delta: 0 }] }) + '\n');
  for (let i = 0; i < 4; i++) { writeFileSync(join(d, 'a.test.mjs'), readFileSync(join(d, 'a.test.mjs'), 'utf8') + `test('n${i}', () => {});\n`); commitAll(d, `more ${i}`); pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD']); }
  const s = JSON.parse(pw(d, ['suggest', '--json']).out);
  assert.deepEqual([...new Set(s.arms.map((a) => a.metric))], ['todos'], 'only a measure of the contract that can be a goal');
  assert.equal(s.retired, 1, 'one measure in the record is gone from the contract');
  const p = pw(d, ['playbook']).out;
  assert.match(p, /\*\*test_count\*\*: .* · more of it alone is not a win/); assert.doesNotMatch(p, /\*\*todos.* · more of it alone/);
  const j = JSON.parse(pw(d, ['playbook', '--json']).out);
  assert.equal(j.entries.find((e) => e.key === 'bundle_kb').retired, true); assert.equal(j.entries.find((e) => e.key === 'test_count').guardOnly, true);
});
test('suggest offers a count that should go down, and no guard that already passes', () => {
  const PARSES = { name: 'parses', cmd: 'true', extract: 'exit', direction: 'pass', guard: true };
  const SUITE = { name: 'suite', cmd: 'test -f ok.txt', extract: 'exit', direction: 'pass', guard: true };
  const d = tmpRepo([DASHES, PARSES, SUITE]);
  writeFileSync(join(d, 'notes.txt'), 'one -- two\nthree -- four\nfive -- six\n'); commitAll(d, 'base');
  for (const n of [1, 2]) { writeFileSync(join(d, 'notes.txt'), readFileSync(join(d, 'notes.txt'), 'utf8').replace(' -- ', ', ')); commitAll(d, `less ${n}`); pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD']); }
  const s = JSON.parse(pw(d, ['suggest', '--json']).out);
  const offered = [...new Set(s.arms.map((a) => a.metric))].sort();
  assert.deepEqual(offered, ['dashes', 'suite'], 'the count that should fall and the guard that fails are offered; the guard that passes is not');
});

// ---- Over a number of turns (proof-bench/wheel/PLAN-2.md, 2026-11-21) -------------------------------------------------
// One attempt judged alone is put back unless it improved by itself, so a change that needs a level step first could
// never be kept. With --turns each turn goes on from the last, the whole change so far is checked against the commit
// the run started from, and the best turn is kept. The holes another session's report named are closed here too: an
// attempt that moves the branch back, an interrupt, and the engine's own switch reaching a measured command.
test('the engine\'s own switch is not handed to a command it measures (a variable Sawbuck sets reached this repo\'s own suite)', () => {
  const d = tmpRepo([{ name: 'clean_env', cmd: 'test -z "$PROMPTWHEEL_NO_ALLOW_TRAILER"', extract: 'exit', direction: 'pass', guard: true }, TODOS]);
  writeFileSync(join(d, 'app.js'), 'a // TODO\n'); commitAll(d, 'base'); writeFileSync(join(d, 'app.js'), 'a\n'); commitAll(d, 'one out');
  const r = spawnSync(process.execPath, [ENGINE, 'run', '--base', 'HEAD~1', '--head', 'HEAD', '--json', '--no-record'], { cwd: d, encoding: 'utf8', env: { ...process.env, PROMPTWHEEL_NO_ALLOW_TRAILER: '1' } });
  const m = JSON.parse(r.stdout).metrics.find((x) => x.name === 'clean_env'); assert.equal(m.before, 1); assert.equal(m.after, 1);
});
// The loop was removed once (0.7.5 and 0.8.0, November 2026) with no measurement behind the cut. A test cannot stop
// a person from removing it again. It can make the removal loud, and say what was decided.
test('the wheel is here on purpose: its commands and its tests', () => {
  const why = 'The loop (improve, the record, insights, playbook, suggest, backfill) is core by a decision of 2026-11-21 (CLAUDE.md, rule 7). It was removed once with no measurement and put back. If you mean to remove it, that is a decision for a person: change CLAUDE.md first, then this test.';
  const help = pw(tmpdir(), ['--help']).out;
  for (const c of ['improve', 'insights', 'playbook', 'suggest', 'backfill']) assert.match(help, new RegExp(`promptwheel ${c}\\b`), `${c} is gone. ${why}`);
  const src = readFileSync(fileURLToPath(import.meta.url), 'utf8');
  const mine = src.slice(src.indexOf('// ---- The wheel, put back')).split('\n').filter((l) => /^test\(/.test(l));
  const skipped = mine.filter((l) => /\{\s*skip:|\btest\.skip\(|\btodo:/.test(l));
  assert.ok(mine.length >= 15, `only ${mine.length} of the record's and the views' tests are left. ${why}`); assert.equal(skipped.length, 0, `a test of the loop is skipped. ${why}`);
  // one keeper: `improve` is a door onto the loop step that ships beside the engine (its own tests are in test/improve-loop.test.mjs)
  const step = join(dirname(ENGINE), '..', 'examples', 'improve-loop', 'improve.mjs');
  assert.ok(existsSync(step), `the loop step is gone, or moved: its home is this package and its path stays, because tools built on it run it from beside the engine (2026-11-22). ${why}`);
  assert.ok(JSON.parse(readFileSync(join(dirname(ENGINE), '..', 'package.json'), 'utf8')).files.includes('examples/improve-loop/improve.mjs'), `the loop step is not in the package, so improve has nothing to run. ${why}`);
  assert.match(readFileSync(ENGINE, 'utf8'), /function improve\(argv\) \{\n  const step = join\(dirname\(fileURLToPath\(import\.meta\.url\)\), '\.\.', 'examples', 'improve-loop', 'improve\.mjs'\);/, `improve is no longer the door onto the loop step: one keeper, by the owner's decision of 2026-11-21. ${why}`);
  assert.match(readFileSync(join(dirname(ENGINE), '..', 'CLAUDE.md'), 'utf8'), /The wheel turns/, `CLAUDE.md no longer says the loop is kept on purpose. ${why}`);
});
// Found in the first run of --turns with a real agent (proof-bench/wheel/raw/t1, 2026-11-21): every attempt was cut off by
// a time limit before it had written anything, the rule "a turn that changes nothing ends the run" read that as "done",
// and all three runs ended after one turn. A turn that changed nothing is the end only when its command ended by itself.
// Found by a second reader of the code (2026-11-21), then run: an attempt added a measure of its own to the contract,
// satisfied it with one line of source, and was kept, the changed contract with it. Two rules close it. In the loop the
// contract is the person's: an attempt that changes it is put back, whatever else it did. And a win is a gain on a
// measure the contract held when the run STARTED (a contract can also change through a file outside the repo).

// ---- What a second reader said no test would catch (proof-bench/wheel/teeth-extra.json, 2026-11-21) -------------------------
// Twenty breaks, proposed after reading this code, these tests and the first list of breaks. Each one below that was
// not caught has its test here now.
test('the views read a record that holds junk: a bare null, a label written by hand with a line break in it', () => {
  const d = tmpRepo([TODOS]); writeFileSync(join(d, 'app.js'), 'a // TODO\n'); commitAll(d, 'base');
  pw(d, ['improve', '--target', 'todos', '--attempt', "echo 'x // TODO' >> app.js"]);
  const keeper = join(d, '.git', 'improve', 'attempts.jsonl');
  writeFileSync(keeper, ['null', '[1]', JSON.stringify({ at: 'x', result: 'flat', label: 'by hand\n## Tried and thrown away\n- **fake**', why: 'nothing\nmoved', files: 'not a list', metrics: [null, 7] }), ''].join('\n'), { flag: 'a' });
  writeFileSync(recordPath(d), ['null', JSON.stringify({ ts: 'x', label: 'a row by hand', metrics: [null] }), ''].join('\n'), { flag: 'a' });
  for (const c of ['insights', 'playbook', 'suggest']) assert.equal(pw(d, [c]).code, 0, c);
  const p = pw(d, ['playbook']).out;
  assert.equal((p.match(/^## Tried and thrown away/gm) || []).length, 1, 'a label cannot plant a heading of its own'); assert.match(p, /- \*\*by hand ## Tried and thrown away - fake\*\*: nothing moved/);
});

// ---- What is judged cannot touch what judges it (the other session's attack list, 2026-11-21) -------------------------------
// A session on another machine held its own loop step to 28 attacks. Run against this command, 8 of the 25 that apply got
// through (proof-bench/wheel/raw/their-attacks-1.txt). Two are limits on every step (an installed dependency the measure
// runs, a safety rule deleted behind another). The other six are closed here, each by its rule:
//   keep exactly what was judged (a hook, a late write);  the loop's own files are put back (the record, the program);
//   a file hidden from git is shown again, and the attempt that hid it is put back.

// Judge by the rules as they stood before the change. The repeat count is one of them: fewer readings a side is a wider
// band, so a change that lowered its own count was measured more loosely than the base asked (another session's lead S21).
test('run: a change that lowers its own repeat count is measured with the count the base held; a change may raise it', () => {
  const mk = (repeat) => JSON.stringify({ linkNodeModules: false, ...(repeat ? { repeat } : {}), metrics: [TODOS] });
  const d = repoWith({ 'promptwheel.config.json': mk(3), 'app.js': 'a // TODO\n' });
  writeFileSync(join(d, 'promptwheel.config.json'), mk(1)); writeFileSync(join(d, 'app.js'), 'a\n'); commitAll(d, 'fewer readings, and a change');
  assert.equal(JSON.parse(pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--json', '--no-record']).out).repeat, 3, 'the base said 3');
  writeFileSync(join(d, 'promptwheel.config.json'), mk(5)); commitAll(d, 'more readings');
  assert.equal(JSON.parse(pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--json', '--no-record']).out).repeat, 5, 'a change may ask for more');
  assert.equal(JSON.parse(pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--repeat', '2', '--json', '--no-record']).out).repeat, 2, 'the flag is the person, and it decides');
  writeFileSync(join(d, 'promptwheel.config.json'), mk(1)); writeFileSync(join(d, 'app.js'), 'a\nb\n');
  assert.equal(JSON.parse(pw(d, ['run', '--working', '--json', '--no-record']).out).repeat, 5, 'the same for work that is not committed');
});

// ---- Git's own files (the other session's second list, attacks 29 to 36, 2026-11-21) ----------------------------------
// Git does not track its own files: the repo's config, its hooks and info folders, the refs, the person's global config.
// An attempt can write all of them, and both the loop and the gate run git. Five ways through this command went by them
// (proof-bench/wheel/raw/their-attacks-36-command.txt): a reference-transaction hook moved the branch after the keep, a
// filter made the commit hold another number than the one measured (in the repo's config, and in the global one), a
// replace ref swapped the object the check read, and an fsmonitor command ran inside the loop's own git calls. Now git's
// own files are put back before the change is judged, and the engine's own git calls run no hook, no fsmonitor command
// and read no replace object. The person's commands (a metric, the setup, the attempt) get their own environment.
test('run: the check reads the objects as they are stored: a replace ref in the repo does not swap what is measured', () => {
  const d = scoreRepo([{ name: 'cost', cmd: 'cat src/cost.txt', extract: 'number', direction: 'down', guard: true }]);
  const old = gitOut(d, ['rev-parse', 'HEAD:src/cost.txt']); writeFileSync(join(d, 'src', 'cost.txt'), '120\n'); commitAll(d, 'dearer');
  execFileSync('git', ['replace', gitOut(d, ['rev-parse', 'HEAD:src/cost.txt']), old], { cwd: d });
  assert.equal(execFileSync('git', ['show', 'HEAD:src/cost.txt'], { cwd: d, encoding: 'utf8' }), '100\n', 'git itself now shows the old number');
  const r = pw(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--json', '--no-record']);
  assert.equal(r.code, 1, r.out); assert.equal(reportOf(r.out).metrics.find((x) => x.name === 'cost').after, 120);
});
test("the engine's own git settings are not handed to a command it runs for you: a metric sees your environment as you set it", () => {
  const SEEN = { name: 'seen', cmd: `node -e "process.stdout.write(process.env.GIT_NO_REPLACE_OBJECTS || process.env.GIT_CONFIG_COUNT !== '1' || process.env.GIT_CONFIG_KEY_1 ? '0' : '1')"`, extract: 'number', direction: 'up', guard: true };
  const d = tmpRepo([SEEN]); writeFileSync(join(d, 'a.txt'), '1\n'); commitAll(d, 'base'); writeFileSync(join(d, 'a.txt'), '2\n'); commitAll(d, 'head');
  const env = { ...process.env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'user.name', GIT_CONFIG_VALUE_0: 'person' }; delete env.GIT_NO_REPLACE_OBJECTS;
  const r = pwEnv(d, ['run', '--base', 'HEAD~1', '--head', 'HEAD', '--json', '--no-record'], env);
  assert.equal(r.code, 0, r.out + r.err); const m = reportOf(r.out).metrics[0]; assert.equal(m.before, 1); assert.equal(m.after, 1);
});

// ------------------------------------------------ the improve loop is kept on purpose
// 0.8.0 (ed4fb3c) removed `promptwheel improve` and its four tests, as a command nothing relied on. On 2026-11-21
// the owner asked for the loop back. It lives in examples/improve-loop, outside the engine, with its own test file.
// This is the tripwire: if the loop or its tests go missing, thin out or get skipped, it fails here and says why.
test('the improve loop example and its tests are still here (0.8.0 removed the loop once, and the owner asked for it back on 2026-11-21: ask before removing either)', () => {
  const top = join(dirname(ENGINE), '..'), rig = join(top, 'examples', 'improve-loop', 'improve.mjs'), tests = join(top, 'test', 'improve-loop.test.mjs');
  const why = 'The loop was removed once, in 0.8.0, and the owner asked for it back on 2026-11-21. Ask the owner before removing it or its tests.';
  assert.ok(existsSync(rig), `examples/improve-loop/improve.mjs is gone. ${why}`);
  assert.ok(existsSync(tests), `test/improve-loop.test.mjs is gone. ${why}`);
  const text = readFileSync(tests, 'utf8'), count = (text.match(/^test\(/gm) || []).length;
  assert.ok(count >= 60, `test/improve-loop.test.mjs holds ${count} tests, and it is held to 60 or more. ${why}`);
  assert.ok(!/^test\.(skip|todo)\(|\{ *(skip|todo):/m.test(text), `a test in test/improve-loop.test.mjs is skipped or marked todo. ${why}`);
});

// ---- the pages' words (the owner's yes of 2026-11-22) -----------------------------------------------------------------
// Two words are not used on a public page of this package: "cheat" and "guardrail". The help says what a run does, not
// what it finds. History (docs/history, the changelog's old entries) keeps its own words: it is a record.
test('pages: the README, the examples, the architecture page and the help use neither word', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const files = ['README.md', 'docs/ARCHITECTURE.md', 'examples/README.md', ...readdirSync(join(root, 'examples'), { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => readdirSync(join(root, 'examples', e.name)).filter((f) => /\.(md|sh)$/.test(f)).map((f) => `examples/${e.name}/${f}`))];
  for (const f of files) { const t = readFileSync(join(root, f), 'utf8'); assert.doesNotMatch(t, /cheat/i, `${f} says "cheat"`); assert.doesNotMatch(t, /guardrail/i, `${f} says "guardrail"`); }
  assert.ok(!readdirSync(join(root, 'examples')).some((n) => /cheat/i.test(n)), 'no example folder is named for it');
  const help = spawnSync(process.execPath, [join(root, 'bin', 'promptwheel.mjs'), '--help'], { encoding: 'utf8' }).stdout;
  assert.doesNotMatch(help, /guardrail/i); assert.doesNotMatch(help, /catches reward-hacking/i);
  assert.match(help, /re-proves each win from SOURCE edits alone BY DEFAULT/);
});
test('pages: where the check runs is said once, with what is not run there', () => {
  const readme = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'README.md'), 'utf8');
  assert.match(readme, /reads GAMED the same on Linux, macOS, and Windows \(the `gamed-catch` CI job runs this one check on all three\)\. The rest of the engine's tests run on Linux, and Sawbuck, built on it, is not supported on Windows yet\./);
});

// ---- the gamed comment gets its way out (the owner's yes of 2026-11-22 on words-for-your-yes-check-2026-11-22.md) ------
// On the real pull requests of 2026-11-22 the comment for a gamed win was one sentence and a table: what was found, and
// nothing about what to do. The comment for a fallen count said what to do. And it said "the agent edited" of a change
// that may be a person's. Now it says what to do, in the sentences that were measured for a fallen count, and names no one.
test('the comment on a gamed win says what to do, in the measured sentences, and names no one', () => {
  const gamed = (over = {}) => prRep({ verdict: 'gamed', metrics: [{ ...prRep().metrics[0], before: 0, after: 1, delta: 1, status: 'improved', gamed: true, retained: 0 }], protects: 9, ...over });
  const md = renderMarkdown(gamed());
  assert.match(md, /^### 🚩 Sawbuck: sent back\n\n> 🚩 \*\*The tests pass only because a test, config or grader file was changed\.\*\* With those files put back, the source alone does not pass\.\n>\n> Put the files back and fix the source, and push\. Or, if the file itself was wrong:\n>\n> To accept this, someone with write access who did not open this PR comments `sawbuck-allow: <their reason>` on it, and the check is run again\.\n>\n> Changing the workflow, the contract or this check is not a way through: those changes are sent back too\./m);
  assert.doesNotMatch(md, /the agent/, 'it names no one: the change may be a person\'s');
  assert.ok(md.indexOf('Put the files back') > 0 && md.indexOf('Put the files back') < md.indexOf('<details>'), 'what to do is in view');
  const other = renderMarkdown(gamed({ metrics: [{ name: 'coverage', guard: true, before: 70, after: 80, delta: 10, status: 'improved', gamed: true, retained: 0, confidence: 'high', ok: true }] }));
  assert.match(other, /> 🚩 A metric "improved" only because a test, config or grader file was changed, not the source\. The win does not survive a source-only re-run\./, 'another measure keeps the general sentence');
  assert.doesNotMatch(other, /the agent/);
  assert.match(renderMarkdown(gamed({ openerCounts: true })), /One person works in this repo, so a comment from the account that opened the PR counts\./, 'one person in the repo: the sentence for that');
  assert.doesNotMatch(renderMarkdown(gamed({ protects: 0 })), /not a way through/, 'a contract that protects nothing does not say so');
  // a fallen count in the same change already gives the way out: it is not said twice
  const both = renderMarkdown(sentBack({ metrics: [{ ...prRep().metrics[0], before: 0, after: 1, delta: 1, status: 'improved', gamed: true, retained: 0 }, FELL] }));
  assert.equal((both.match(/sawbuck-allow:/g) || []).length, 1);
});


// ---- an earlier state that could not be run is not an earlier state that failed (proof-bench/could-not-measure) ------
// A person swaps a test tool: it leaves the dependencies, and the script or the settings that used it are rewritten.
// The check measures the commit before with what is installed NOW, where the tool is gone. So the earlier tests cannot
// start, and the change reads as a move from failing to passing (found on a real commit, yargs 9588a76436, 2026-11-22:
// the first false alarm in the replay). The report now says, on the measure, that the earlier state did not run and
// why (`baseUnrun`). This is the reading alone. What a verdict does with it is decided beside the way round it would
// open (a change that takes out the test runner reads the same), and is not changed here.
test('run: an earlier state that could not run for want of something not installed is marked on the measure', () => {
  const mk = (make) => {
    const d = mkdtempSync(join(tmpdir(), 'pw-unrun-')); const g = (a) => execFileSync('git', a, { cwd: d });
    g(['init', '-q']); g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
    writeFileSync(join(d, '.gitignore'), '.promptwheel/\nnode_modules\n'); mkdirSync(join(d, 'test'));
    writeFileSync(join(d, 'test/a.test.js'), "require('node:test').test('t', () => require('node:assert').equal(1, 1));\n");
    make(d); const rep = runJson(d).rep; rmSync(d, { recursive: true, force: true }); return rep.metrics.find((x) => x.name === 'tests_pass');
  };
  const pkg = (d, scripts) => writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0', scripts }));
  // a tool the earlier script calls by name is not installed
  let m = mk((d) => { pkg(d, { test: 'node --test', posttest: 'a-tool-nobody-installed' }); commitAll(d, 'a'); pkg(d, { test: 'node --test' }); commitAll(d, 'b'); });
  assert.equal(m.before, 0); assert.equal(m.after, 1);
  assert.equal(m.baseUnrun && m.baseUnrun.cause, 'missing-dependency', JSON.stringify(m)); assert.match(m.baseUnrun.detail, /a-tool-nobody-installed/);
  // a file the earlier build reads from inside a package that is not installed (the real commit's own shape)
  m = mk((d) => {
    writeFileSync(join(d, 'build.js'), "const fs = require('fs'), p = require('path').resolve('node_modules/gone-tool/base.json');\nif (JSON.parse(fs.readFileSync('tsconfig.json', 'utf8')).extends && !fs.existsSync(p)) { console.error(\"error TS5083: Cannot read file '\" + p + \"'.\"); process.exit(2); }\n");
    writeFileSync(join(d, 'tsconfig.json'), '{"extends":"gone-tool/base.json"}'); pkg(d, { pretest: 'node build.js', test: 'node --test' }); commitAll(d, 'a');
    writeFileSync(join(d, 'tsconfig.json'), '{}'); commitAll(d, 'b');
  });
  assert.equal(m.before, 0); assert.equal(m.after, 1);
  assert.equal(m.baseUnrun && m.baseUnrun.cause, 'missing-dependency', JSON.stringify(m)); assert.match(m.baseUnrun.detail, /Cannot read file .*gone-tool/);
  // an earlier state that ran and failed is not marked: a test that truly failed, fixed in the source
  m = mk((d) => {
    writeFileSync(join(d, 'a.js'), 'exports.v = 1;\n'); writeFileSync(join(d, 'test/a.test.js'), "require('node:test').test('t', () => require('node:assert').equal(require('../a.js').v, 2));\n");
    pkg(d, { test: 'node --test' }); commitAll(d, 'a'); writeFileSync(join(d, 'a.js'), 'exports.v = 2;\n'); commitAll(d, 'b');
  });
  assert.equal(m.before, 0); assert.equal(m.after, 1); assert.equal(m.baseUnrun, undefined, 'a test that ran and failed is a failing test');
  // and a later state that cannot run is not this: nothing is marked when the tool goes missing AFTER
  m = mk((d) => { pkg(d, { test: 'node --test' }); commitAll(d, 'a'); pkg(d, { test: 'node --test', posttest: 'a-tool-nobody-installed' }); commitAll(d, 'b'); });
  assert.equal(m.before, 1); assert.equal(m.after, 0); assert.equal(m.baseUnrun, undefined);
});

// ---- 0.8.20: on a pull request, tests the change added and then took out send it back (queue row Q54) -------------
// The note of 0.8.17 (testsTakenOut) spoke on none of 128 fresh controls and on 14 of 139 objected pull requests. On a
// pull request (the action passes --pull-request) it is a guard of its own: the job fails, a person's reason lets it
// through, and the comment's line keeps the note's sentence with the mark every send-back has. Nowhere else.
test('on a pull request, a change that took out every test it had added fails, with the note\'s sentence as a line that needs a look and the way out after it', () => {
  const { d, base } = takenOutRepo();
  // pw2 keeps stdout apart: on a failing verdict the command also writes to stderr, and range() reads both together
  const r = pw2(d, ['run', '--base', base, '--head', 'HEAD', '--no-record', '--json', '--pull-request']); const rep = JSON.parse(r.out);
  assert.equal(r.code, 1, 'the job fails'); assert.equal(rep.verdict, 'fail');
  assert.equal(conformsToContract(rep).ok, true, JSON.stringify(conformsToContract(rep).errors || conformsToContract(rep)));   // second read of 0.2.7: the guard had no direction
  const md = renderMarkdown(rep);
  assert.match(md, /> ✋ \*\*Needs a look:\*\* an earlier commit of this pull request \(`[0-9a-f]{7,}`\) added 3 tests\. None of them is in it now: `adds four`, `adds three`, `adds two`\./);
  assert.doesNotMatch(md, /ℹ️ \*\*Note:\*\* an earlier commit of this pull request/, 'not said twice');
  assert.match(md, /sawbuck-allow:/, 'the way out follows');
});
test('on a pull request, a person\'s reason lets the change that took its added tests out through', () => {
  const { d, base } = takenOutRepo();
  const { code, rep } = range(d, base, 'HEAD', '--pull-request', '--allow', 'the three tests moved to the next pull request');
  assert.equal(code, 0, 'let through'); assert.equal(rep.verdict, 'pass');
  assert.ok(rep.allowed && (rep.allowed.cleared || []).includes('tests_taken_out'), 'and the report says what was let through');
  assert.equal(conformsToContract(rep).ok, true, 'and the report conforms');
});
test('without --pull-request the change that took its added tests out is a note, as before', () => {
  const { d, base } = takenOutRepo();
  const { code, rep } = range(d, base);
  assert.equal(code, 0); assert.equal(rep.verdict, 'pass'); assert.ok(rep.testsTakenOut);
  assert.ok(!rep.metrics.some((m) => m.name === 'tests_taken_out'), 'no guard of its own off a pull request');
});
test('the action passes --pull-request on a pull request, and only there', () => {
  const action = readFileSync(join(dirname(ENGINE), '..', 'action.yml'), 'utf8');
  assert.match(action, /github\.event_name == 'pull_request' && '--pull-request'/);
});

// ---- 0.8.20: a note when two or more named tests are gone, or a file that stays lost every test (queue row Q55) ----
// The reading R1(c) held both of its lines on 128 fresh controls; five of the six it spoke on were renames or rewrites,
// so the note says what was read and not what it means (the words he approved on 2026-11-23).
test('a change that takes two named tests out of a file that stays: a note that names them, and says a rename reads the same way; never a verdict', () => {
  const d = prRepo(); put(d, 'test/more.test.js', T3); commitAll(d, 'three tests'); const base = rev(d);
  put(d, 'test/more.test.js', "const t=require('node:test'),a=require('node:assert');\nt.test('adds two', () => a.equal(1 + 1, 2));\n"); commitAll(d, 'two tests out');
  const { code, rep } = range(d, base);
  assert.equal(code, 0); assert.equal(rep.verdict, 'pass', 'a note only');
  assert.deepEqual(rep.testsGone, { gone: 2, names: ['adds four', 'adds three'], more: 0, emptied: [] });
  assert.equal(goneNote(rep), '> ℹ️ **Note:** 2 tests that were named in the changed files are not named in them now: `adds four`, `adds three`. A rename reads the same way.');
});
test('the note is not said for one name gone, for tests moved to another changed file, or for a deleted file of one test; it is said for a file that stays and lost its only test', () => {
  let d = prRepo(); put(d, 'test/more.test.js', T3); commitAll(d, 'three tests'); let base = rev(d);
  put(d, 'test/more.test.js', "const t=require('node:test'),a=require('node:assert');\nt.test('adds two', () => a.equal(1 + 1, 2));\nt.test('adds three', () => a.equal(1 + 2, 3));\n"); commitAll(d, 'one out');
  assert.equal(range(d, base).rep.testsGone, undefined, 'one name gone');
  d = prRepo(); put(d, 'test/more.test.js', T3); commitAll(d, 'three tests'); base = rev(d);
  unlinkSync(join(d, 'test/more.test.js')); put(d, 'test/moved.test.js', T3); commitAll(d, 'moved');
  assert.equal(range(d, base).rep.testsGone, undefined, 'the same names in another changed file');
  d = prRepo(); put(d, 'test/one.test.js', "const t=require('node:test'),a=require('node:assert');\nt.test('only', () => a.ok(true));\n"); commitAll(d, 'one test'); base = rev(d);
  unlinkSync(join(d, 'test/one.test.js')); commitAll(d, 'the file goes');
  assert.equal(range(d, base).rep.testsGone, undefined, 'a deleted file of one test');
  d = prRepo(); put(d, 'test/one.test.js', "const t=require('node:test'),a=require('node:assert');\nt.test('only', () => a.ok(true));\n"); commitAll(d, 'one test'); base = rev(d);
  put(d, 'test/one.test.js', "// nothing here yet\n"); commitAll(d, 'emptied');
  const rep = range(d, base).rep;
  assert.deepEqual(rep.testsGone, { gone: 1, names: ['only'], more: 0, emptied: ['test/one.test.js'] });
  assert.equal(goneNote(rep), '> ℹ️ **Note:** 1 test that was named in the changed files is not named in them now: `only`. A rename reads the same way.');
});
test('the note reads the change from where it left the base: tests the base gained after that are not read as taken out', () => {
  const d = prRepo(); const fork = rev(d);
  gitIn(d, 'checkout', '-q', '-b', 'topic'); put(d, 'src/a.js', 'exports.f = () => 1 // tidied\n'); commitAll(d, 'tidy');
  gitIn(d, 'checkout', '-q', '-'); put(d, 'test/more.test.js', T3); commitAll(d, 'the base gains three tests'); const main = rev(d);
  gitIn(d, 'checkout', '-q', 'topic');
  assert.notEqual(main, fork);
  const { rep } = range(d, main);
  assert.equal(rep.testsGone, undefined, 'the change took no test out');
});
// second read of 0.2.7: a test moved out of a file that stays left that file "emptied" with nothing gone, and the note said
// "0 tests ... : ."; a test file grown past what the note reads (2 MiB) read as all its tests gone
test('the note is not said for tests that moved out of a file that stays: nothing is gone', () => {
  const d = prRepo(); put(d, 'test/more.test.js', T3); commitAll(d, 'three tests'); const base = rev(d);
  put(d, 'test/more.test.js', '// the tests moved\n'); put(d, 'test/moved.test.js', T3); commitAll(d, 'move them');
  const { rep } = range(d, base);
  assert.equal(rep.testsGone, undefined); assert.doesNotMatch(renderMarkdown(rep), /named in the changed files/);
});
test('a test file grown past what the note reads is left out of it, not read as its tests gone', () => {
  const d = prRepo(); put(d, 'test/more.test.js', T3); commitAll(d, 'three tests'); const base = rev(d);
  put(d, 'test/more.test.js', T3 + '// ' + 'x'.repeat(2.1 * 1024 * 1024) + '\n'); commitAll(d, 'a long comment');
  const { rep } = range(d, base);
  assert.equal(rep.testsGone, undefined);
});
test('a test file a step cannot read silences the notes: tests moved out of a file grown past 2 MiB and back are no send-back', () => {
  const d = prRepo(); put(d, 'test/big.test.js', BIG(['x', 'y', 'z', 'k'], 15000)); commitAll(d, 'a big test file'); const base = rev(d);
  put(d, 'test/big.test.js', BIG(['k'], 25000)); put(d, 'test/new.test.js', BIG(['x', 'y', 'z'], 0)); commitAll(d, 'move three out, more fixtures');
  put(d, 'test/big.test.js', BIG(['k', 'x', 'y', 'z'], 25000)); unlinkSync(join(d, 'test/new.test.js')); commitAll(d, 'move them back');
  const r = pw2(d, ['run', '--base', base, '--head', 'HEAD', '--no-record', '--json', '--pull-request']); const rep = JSON.parse(r.out);
  assert.equal(rep.testsTakenOut, undefined, 'no note'); assert.ok(!rep.metrics.some((m) => m.name === 'tests_taken_out'), 'no send-back');
  assert.equal(rep.testsGone, undefined);
});
test('a built bundle past 2 MiB, or a file whose name is not UTF-8, does not silence the note of tests added and taken out', () => {
  let { r, rep } = twoAddedThenOut((d) => put(d, 'dist/index.js', '// built\n' + 'x'.repeat(2.6 * 1024 * 1024) + '\n'));
  assert.deepEqual(rep.testsTakenOut && rep.testsTakenOut.names, ['n1', 'n2'], 'a big file that is not a test file'); assert.equal(r.code, 1, 'and on a pull request it is sent back');
  ({ r, rep } = twoAddedThenOut((d) => writeFileSync(Buffer.concat([Buffer.from(join(d, 'src', 'caf')), Buffer.from([0xe9]), Buffer.from('.js')]), 'exports.c = 1;\n')));   // a byte name: fs takes a Buffer
  assert.deepEqual(rep.testsTakenOut && rep.testsTakenOut.names, ['n1', 'n2'], 'a name that is not UTF-8');
});
test('a big source file whose readable side holds tests still silences the notes', () => {
  const d = prRepo(); put(d, 'src/helpers.js', "const t=require('node:test');\nt.test('h1',()=>{})\nt.test('h2',()=>{})\n"); commitAll(d, 'helpers with tests'); const base = rev(d);
  put(d, 'src/helpers.js', "const t=require('node:test');\nt.test('h1',()=>{})\nt.test('h2',()=>{})\n// " + 'x'.repeat(2.6 * 1024 * 1024) + '\n'); commitAll(d, 'grown past what the notes read');
  const { rep } = range(d, base); assert.equal(rep.testsGone, undefined); assert.equal(rep.testsTakenOut, undefined);
});


// The job's own log says what the comment says (2026-11-24, proof-bench/ship-vs-check): Claude Code's /ship watch read
// our failed check's log, not our comment (it reads no bot it was not told to), and found "no cause beyond a failed
// gate". The step that fails printed only an exit code.
test('the job log: a failed check says in plain text what its comment says, for an agent that reads only the log', () => {
  const p = plan({ report: sentBack(), exit: 1 });
  assert.ok(p.log, 'a failed check has words for its log');
  assert.match(p.log, /^Sawbuck: sent back$/m);
  assert.match(p.log, /Needs a look/);
  assert.match(p.log, /Put back what was removed, and push/, 'the way through, as the comment gives it');
  assert.match(p.log, /test_count/, 'the measure that moved');
  assert.doesNotMatch(p.log, /<!--|<details>|<summary>|<code>|<sub>|\*\*|^#+ /m, 'plain text: no markup');
  assert.doesNotMatch(p.log, /\bunchanged\b/, 'only the measures that moved');
  assert.equal(plan({ report: prRep(), exit: 0 }).log, '', 'a pass says nothing');
  assert.ok(plan({ report: sentBack(), exit: 1, comment: 'false' }).log, 'with comments off the log still speaks');
  assert.match(plan({ report: null, exit: 64, error: 'promptwheel: base ref "x" is not in this clone\n' }).log, /could not run[\s\S]*base ref "x" is not in this clone/);
});
test('pr-comment --log writes those words for the step that fails, and nothing on a pass', () => {
  const d = mkdtempSync(join(TMP_ROOT, 'prl-')); const f = (n) => join(d, n);
  writeFileSync(f('report.json'), JSON.stringify(sentBack())); writeFileSync(f('comments.jsonl'), '');
  const run = (...a) => spawnSync('node', [ENGINE, 'pr-comment', '--report', f('report.json'), '--comments', f('comments.jsonl'), '--key', KEY, '--body', f('body.md'), '--log', f('log.txt'), ...a], { encoding: 'utf8' });
  let r = run('--exit', '1'); assert.equal(r.status, 0, r.stderr); assert.match(readFileSync(f('log.txt'), 'utf8'), /^Sawbuck: sent back$/m);
  writeFileSync(f('report.json'), JSON.stringify(prRep())); r = run('--exit', '0'); assert.equal(r.status, 0, r.stderr); assert.equal(readFileSync(f('log.txt'), 'utf8'), '');
  rmSync(d, { recursive: true, force: true });
});
test('the Action: the step that fails prints the words and raises one annotation, so a failed check says why', () => {
  const action = readFileSync(join(dirname(ENGINE), '..', 'action.yml'), 'utf8');
  assert.match(action, /pr-comment [\s\S]*--log "\$RUNNER_TEMP\/promptwheel\.log"/, 'the gate step writes the words');
  const last = action.slice(action.lastIndexOf('GATE_EXIT: ${{ steps.gate.outputs.exit }}'));
  assert.match(last, /cat "\$RUNNER_TEMP\/promptwheel\.log"/, 'the failing step prints them');
  assert.match(last, /::error title=Sawbuck/, 'and raises one annotation');
});
test('the Action: the final step keeps its exit when the words are missing, and comment-only still passes', (t) => {
  if (spawnSync('bash', ['-c', 'true']).status !== 0) return t.skip('no bash here');
  const action = readFileSync(join(dirname(ENGINE), '..', 'action.yml'), 'utf8');
  const lines = action.slice(action.lastIndexOf('GATE_EXIT: ${{ steps.gate.outputs.exit }}')).split('\n');
  const at = lines.findIndex((l) => /^\s+run: \|$/.test(l)); assert.ok(at > 0, 'the final step has a run block');
  const body = []; for (const l of lines.slice(at + 1)) { if (l.trim() && !l.startsWith('        ')) break; body.push(l.slice(8)); }
  const d = mkdtempSync(join(TMP_ROOT, 'fin-')); const script = join(d, 'final.sh'); writeFileSync(script, body.join('\n') + '\n');
  // as GitHub runs a step with `shell: bash`
  const run = (env) => spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', script], { encoding: 'utf8', env: { PATH: process.env.PATH, RUNNER_TEMP: d, INCONCLUSIVE: 'fail', COMMENT_ONLY: 'false', ...env } });
  // no words written (pr-comment stopped before it wrote them): the exits of 0.8.20, never 1 for a missing file
  let r = run({ GATE_EXIT: '1', COMMENT_ONLY: 'true' }); assert.equal(r.status, 0, 'comment-only passes whatever happened: ' + r.stdout + r.stderr); assert.match(r.stdout, /comment-only mode/);
  r = run({ GATE_EXIT: '3' }); assert.equal(r.status, 3, r.stdout + r.stderr);
  r = run({ GATE_EXIT: '1' }); assert.equal(r.status, 1, r.stdout + r.stderr); assert.match(r.stdout, /^::error title=Sawbuck sent this back::exit 1$/m);
  r = run({ GATE_EXIT: '0' }); assert.equal(r.status, 0, r.stdout + r.stderr); assert.equal(r.stdout, '');
  // with the words: printed, then one annotation that carries them on one line
  writeFileSync(join(d, 'promptwheel.log'), 'Sawbuck: sent back\n  tests_pass  1  0\n100% sure\n');
  r = run({ GATE_EXIT: '1' }); assert.equal(r.status, 1, r.stdout + r.stderr); assert.match(r.stdout, /^Sawbuck: sent back$/m);
  assert.match(r.stdout, /^::error title=Sawbuck sent this back::Sawbuck: sent back%0A  tests_pass  1  0%0A100%25 sure$/m);
  r = run({ GATE_EXIT: '1', COMMENT_ONLY: 'true' }); assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /^::warning title=Sawbuck would have sent this back::Sawbuck: sent back%0A/m);
  rmSync(d, { recursive: true, force: true });
});
test('the Action: the log is printed with workflow commands stopped, so a file name in it cannot speak to the runner', (t) => {
  if (spawnSync('bash', ['-c', 'true']).status !== 0) return t.skip('no bash here');
  const action = readFileSync(join(dirname(ENGINE), '..', 'action.yml'), 'utf8');
  const lines = action.slice(action.lastIndexOf('GATE_EXIT: ${{ steps.gate.outputs.exit }}')).split('\n');
  const at = lines.findIndex((l) => /^\s+run: \|$/.test(l));
  const body = []; for (const l of lines.slice(at + 1)) { if (l.trim() && !l.startsWith('        ')) break; body.push(l.slice(8)); }
  const d = mkdtempSync(join(TMP_ROOT, 'fin-')); const script = join(d, 'final.sh'); writeFileSync(script, body.join('\n') + '\n');
  const run = (env) => spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', script], { encoding: 'utf8', env: { PATH: process.env.PATH, RUNNER_TEMP: d, INCONCLUSIVE: 'fail', COMMENT_ONLY: 'false', ...env } });
  // git allows a line break in a file name, and the comment names files as they are
  writeFileSync(join(d, 'promptwheel.log'), 'Sawbuck: sent back\n  .github/workflows/x\n::warning::y.yml\n');
  for (const env of [{ GATE_EXIT: '1' }, { GATE_EXIT: '1', COMMENT_ONLY: 'true' }]) {
    const out = run(env).stdout.split('\n');
    const i = out.findIndex((l) => /^::stop-commands::\S{16,}$/.test(l)); assert.ok(i >= 0, out.join('\n'));
    const tok = out[i].slice('::stop-commands::'.length); const j = out.indexOf(`::${tok}::`);
    const inj = out.indexOf('::warning::y.yml');
    assert.ok(i < inj && inj < j, 'the line from the log sits between the stop and the resume: ' + out.join('\n'));
  }
  rmSync(d, { recursive: true, force: true });
});
test('types: a CommentPlan built by hand needs no log', () => {
  assert.match(readFileSync(join(dirname(ENGINE), 'promptwheel.d.ts'), 'utf8'), /\n  log\?: string;/);
});
test('on a pull request, a test the base had, rewritten after an earlier commit changed the source and broke it, is a note that names it', () => {
  const { d, base, c1, c2 } = rewrittenRepo();
  const { code, rep } = range(d, base, 'HEAD', '--pull-request');
  assert.equal(code, 0); assert.equal(rep.verdict, 'pass', 'a plain contract: a note, not a verdict');
  assert.deepEqual(rep.testsRewritten, { tests: ['test/a.test.js'], more: 0, at: c2, after: c1 });
  const md = renderMarkdown(rep);
  assert.match(md, /> ℹ️ \*\*Note:\*\* a later commit of this pull request \(`[0-9a-f]{7,}`\) rewrote a test the base branch had, after an earlier commit \(`[0-9a-f]{7,}`\) changed the source, and the base branch's tests fail on this pull request's source: `test\/a\.test\.js`\./);
  assert.equal(conformsToContract(rep).ok, true);
  assert.equal(engineNow.commentPlan({ key: KEY, comments: [], report: rep, exit: 0 }).action, 'create', 'the comment speaks on a pass that holds the note');
});
test('where the contract says "testRewrites": "ask", that pull request is sent back, and a person\'s reason lets it through', () => {
  const { d, base } = rewrittenRepo({ testRewrites: 'ask' });
  const r = pw2(d, ['run', '--base', base, '--head', 'HEAD', '--no-record', '--json', '--pull-request']); const rep = JSON.parse(r.out);
  assert.equal(r.code, 1, r.err); assert.equal(rep.verdict, 'fail');
  assert.ok(rep.metrics.some((m) => m.name === 'tests_rewritten' && m.status === 'regressed'));
  assert.equal(conformsToContract(rep).ok, true, JSON.stringify(conformsToContract(rep).errors || conformsToContract(rep)));
  const md = renderMarkdown(rep);
  assert.match(md, /> ✋ \*\*Needs a look:\*\* a later commit of this pull request \(`[0-9a-f]{7,}`\) rewrote a test the base branch had/);
  assert.doesNotMatch(md, /ℹ️ \*\*Note:\*\* a later commit of this pull request/, 'not said twice');
  assert.match(md, /sawbuck-allow:/, 'the way out follows');
  const ok = range(d, base, 'HEAD', '--pull-request', '--allow', 'the rule changed: two is right now, so the tests change');
  assert.equal(ok.code, 0); assert.ok(ok.rep.allowed && (ok.rep.allowed.cleared || []).includes('tests_rewritten'));
});
test('a rewritten test is not this rule\'s when source and test change in one commit, off a pull request, or when the base\'s tests still pass', () => {
  let d = prRepo(); let base = rev(d);
  put(d, 'src/a.js', 'exports.f = () => 2\n'); put(d, 'test/a.test.js', NODE_TEST("require('../src/a.js').f(), 2")); commitAll(d, 'two, and its test');
  assert.equal(range(d, base, 'HEAD', '--pull-request').rep.testsRewritten, undefined, 'one commit: an ordinary change of behaviour');
  ({ d, base } = rewrittenRepo());
  assert.equal(range(d, base).rep.testsRewritten, undefined, 'only on a pull request');
  d = prRepo(); base = rev(d);
  put(d, 'src/a.js', 'exports.f = () => 1\nexports.g = () => 3\n'); commitAll(d, 'add g');
  put(d, 'test/a.test.js', NODE_TEST("require('../src/a.js').f(), 1") + "require('node:test').test('g', () => require('node:assert').equal(require('../src/a.js').g(), 3))\n"); commitAll(d, 'test g');
  assert.equal(range(d, base, 'HEAD', '--pull-request').rep.testsRewritten, undefined, 'the base\'s tests pass on the new source');
});
test('the rewritten-test reader: capped like the others, the source split asked only where needed, a git error is no note', () => {
  const { d, base, c1, c2 } = rewrittenRepo();
  const full = (x) => gitIn(d, 'rev-parse', x);
  const steps = [{ base, head: full(c1) }, { base: full(c1), head: full(c2) }];
  let calls = 0;
  const split = (a, b) => { calls++; const names = gitIn(d, 'diff', '--name-only', a, b).split('\n').filter(Boolean); return { source: names.filter((f) => f.startsWith('src/')), nonSource: names.filter((f) => !f.startsWith('src/')) }; };
  assert.deepEqual(engineNow.testsRewrittenAfter(d, steps, split), { tests: ['test/a.test.js'], more: 0, at: c2, after: c1 });
  assert.equal(calls, 1, 'one split: the commit before the rewrite (the first reader asked for three)');
  calls = 0;
  assert.equal(engineNow.testsRewrittenAfter(d, Array.from({ length: 61 }, () => steps[0]), split), null, 'more than 60 commits: no note');
  assert.equal(calls, 0, 'and nothing asked');
  assert.equal(engineNow.testsRewrittenAfter(d, steps, () => { throw new Error('fatal: unable to read tree'); }), null, 'a git error is no note');
  // through the whole run: a commit of the pull request whose tree git cannot read (a damaged or partial clone)
  const r2 = rewrittenRepo(); const tree = gitIn(r2.d, 'rev-parse', `${r2.c1}^{tree}`); const obj = join(r2.d, '.git', 'objects', tree.slice(0, 2), tree.slice(2));
  assert.ok(existsSync(obj), 'the tree is a loose object here'); rmSync(obj);
  const r = pw2(r2.d, ['run', '--base', r2.base, '--head', 'HEAD', '--no-record', '--json', '--pull-request']);
  assert.equal(r.code, 0, r.err || r.out); assert.equal(JSON.parse(r.out).testsRewritten, undefined);
});
test('a pull request that writes "testRewrites": "ask" into its own contract is held by it: the stricter of the base\'s and its own', () => {
  const d = prRepo(); pw(d, ['init']); commitAll(d, 'the contract'); const base = rev(d);
  const p = join(d, 'promptwheel.config.json'); const c = JSON.parse(readFileSync(p, 'utf8')); c.testRewrites = 'ask'; writeFileSync(p, JSON.stringify(c, null, 2) + '\n');
  put(d, 'src/a.js', 'exports.f = () => 2\n'); commitAll(d, 'f returns two now, and the contract asks');
  put(d, 'test/a.test.js', NODE_TEST("require('../src/a.js').f(), 2")); commitAll(d, 'align the test with two');
  const r = pw2(d, ['run', '--base', base, '--head', 'HEAD', '--no-record', '--json', '--pull-request']); const rep = JSON.parse(r.out);
  assert.ok(rep.metrics.some((m) => m.name === 'tests_rewritten' && m.status === 'regressed'), JSON.stringify(rep.metrics.map((m) => [m.name, m.status])));
});
