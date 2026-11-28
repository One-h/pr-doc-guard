#!/usr/bin/env node
'use strict';

// Zero-dependency local test runner. Usage: node tests/run-tests.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const entry = path.join(root, 'index.js');
const adapter = path.join(root, 'scripts', 'fixture-from-api-shape.js');
const fixtures = path.join(root, 'fixtures');
const out = path.join(root, 'out');
fs.mkdirSync(out, { recursive: true });

let assertions = 0;
function check(condition, label) {
  assertions += 1;
  if (!condition) throw new Error(`ASSERT FAILED: ${label}`);
  console.log(`  ok  ${label}`);
}

function run(script, args, env) {
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: env || process.env,
  });
  if (r.error) throw r.error;
  return r;
}
const runEntry = (args, env) => run(entry, args, env);

console.log('=== pr-doc-guard local tests (no network, no gh, no git) ===\n');

// ---- Case 1: fixture that should pass ----
const passArgs = [
  '--input', path.join(fixtures, 'pass.json'),
  '--json-out', path.join(out, 'pass.result.json'),
  '--comment-out', path.join(out, 'pass.comment.md'),
  '--json',
];
console.log('$ node index.js --input fixtures/pass.json --json-out out/pass.result.json --comment-out out/pass.comment.md --json');
const passRun = runEntry(passArgs);
console.log(`exit code: ${passRun.status}`);
check(passRun.status === 0, 'pass fixture exits 0');
const passResult = JSON.parse(passRun.stdout);
console.log(`status: ${passResult.status} | findings: ${passResult.summary.total} | checks: ${passResult.checks.map((c) => `${c.id}=${c.status}`).join(' ')}`);
check(passResult.status === 'pass', 'pass fixture status is pass');
check(passResult.summary.total === 0, 'pass fixture has zero findings');
check(passResult.checks.every((c) => c.status === 'pass'), 'all three rules pass');
check(passResult.comment.includes('通过 ✅'), 'pass comment says 通过 ✅');
check(fs.existsSync(path.join(out, 'pass.result.json')) && fs.existsSync(path.join(out, 'pass.comment.md')), 'pass output files written');

// ---- Case 2: fixture that should fail ----
const failArgs = [
  '--input', path.join(fixtures, 'fail.json'),
  '--json-out', path.join(out, 'fail.result.json'),
  '--comment-out', path.join(out, 'fail.comment.md'),
  '--json',
];
console.log('\n$ node index.js --input fixtures/fail.json --json-out out/fail.result.json --comment-out out/fail.comment.md --json');
const failRun = runEntry(failArgs);
console.log(`exit code: ${failRun.status}`);
check(failRun.status === 1, 'fail fixture exits 1 with default --fail-on error');
const failResult = JSON.parse(failRun.stdout);
console.log(`status: ${failResult.status} | findings: ${failResult.summary.total} (${failResult.summary.errors} error / ${failResult.summary.warnings} warning) | checks: ${failResult.checks.map((c) => `${c.id}=${c.status}`).join(' ')}`);
check(failResult.status === 'fail', 'fail fixture status is fail');
check(failResult.summary.errors === 4 && failResult.summary.warnings === 0, 'fail fixture has four errors and no warnings');
check(failResult.checks.every((c) => c.status === 'fail'), 'all three rules report missing documentation');
check(new Set(failResult.findings.map((f) => f.rule)).size === 3, 'all three rules produced findings');
check(failResult.findings.every((f) => f.severity === 'error'), 'all fail-fixture findings are errors');
failResult.findings.forEach((f) => {
  console.log(`  ${f.id} [${f.severity}/${f.rule}] ${f.codeLocation.path}:${f.codeLocation.line} -> ${f.docLocation.path}:${f.docLocation.line}`);
  check(f.id.length > 0 && f.message.length > 0, `${f.id} has id and message`);
  check(typeof f.codeLocation.path === 'string' && f.codeLocation.line > 0, `${f.id} localizes changed file and line`);
  check(typeof f.docLocation.path === 'string' && f.docLocation.line > 0, `${f.id} localizes documentation file and line`);
  check(f.suggestion.length > 0, `${f.id} has a suggestion`);
});

const comment = fs.readFileSync(path.join(out, 'fail.comment.md'), 'utf8');
console.log('\n--- generated comment (first 12 lines) ---');
console.log(comment.split('\n').slice(0, 12).join('\n'));
check(comment.includes('未通过 ❌'), 'fail comment says 未通过 ❌');
check(['src/api/client.js:4', 'src/cli.js:9', 'docs/api.md:2', 'README.md:2', 'CHANGELOG.md:4'].every((s) => comment.includes(s)), 'comment contains file:line locations');
check(comment.includes('--redact') && comment.includes('`clean`'), 'comment names the missing CLI tokens');
check(comment.includes('- [ ]'), 'comment contains an actionable checklist');
check((comment.match(/- \[ \]/g) || []).length === failResult.summary.total, 'checklist item count matches findings');
check(comment.includes('| 规则 | 结果 | error | warning |'), 'comment table has severity columns');

// ---- Case 3: warning-only fixture ----
console.log('\n$ node index.js --input fixtures/warning.json --json-out out/warning.result.json --comment-out out/warning.comment.md --json');
const warningRun = runEntry([
  '--input', path.join(fixtures, 'warning.json'),
  '--json-out', path.join(out, 'warning.result.json'),
  '--comment-out', path.join(out, 'warning.comment.md'),
  '--json',
]);
console.log(`exit code: ${warningRun.status}`);
check(warningRun.status === 0, 'warning-only fixture exits 0 with default --fail-on error');
const warningResult = JSON.parse(warningRun.stdout);
console.log(`status: ${warningResult.status} | findings: ${warningResult.summary.total} (${warningResult.summary.errors} error / ${warningResult.summary.warnings} warning) | checks: ${warningResult.checks.map((c) => `${c.id}=${c.status}`).join(' ')}`);
warningResult.findings.forEach((f) => console.log(`  ${f.id} [${f.severity}/${f.rule}] ${f.codeLocation.path}:${f.codeLocation.line} -> ${f.docLocation.path}:${f.docLocation.line}`));
check(warningResult.status === 'warn', 'warning-only fixture status is warn');
check(warningResult.summary.errors === 0 && warningResult.summary.warnings === 2, 'warning fixture emits exactly two warnings');
check(warningResult.findings.every((f) => f.severity === 'warning'), 'warning fixture has only warning findings');
check(new Set(warningResult.findings.map((f) => f.rule)).size === 2, 'warning fixture covers API_DOCS and README_EXAMPLES');
check(warningResult.findings.some((f) => f.message.includes('已在') && f.message.includes('未更新')), 'warning message explains already-documented-but-not-updated');
check(warningResult.findings.every((f) => f.suggestion.includes('复核')), 'warning findings suggest a review, not a missing doc');
check(warningResult.checks.map((c) => c.status).join(',') === 'warn,warn,pass', 'warning fixture check statuses are warn,warn,pass');
const warningComment = fs.readFileSync(path.join(out, 'warning.comment.md'), 'utf8');
check(warningComment.includes('有提醒 ⚠️'), 'warning comment says 有提醒 ⚠️');
check(warningComment.includes('[warning / API_DOCS]'), 'warning comment marks severity');
check(fs.existsSync(path.join(out, 'warning.result.json')), 'warning output file written');

// ---- Case 4: mixed error + warning fixture ----
console.log('\n$ node index.js --input fixtures/mixed.json --json');
const mixedRun = runEntry(['--input', path.join(fixtures, 'mixed.json'), '--json']);
console.log(`exit code: ${mixedRun.status}`);
const mixedResult = JSON.parse(mixedRun.stdout);
console.log(`status: ${mixedResult.status} | findings: ${mixedResult.summary.total} (${mixedResult.summary.errors} error / ${mixedResult.summary.warnings} warning) | checks: ${mixedResult.checks.map((c) => `${c.id}=${c.status}`).join(' ')}`);
mixedResult.findings.forEach((f) => console.log(`  ${f.id} [${f.severity}/${f.rule}] ${f.codeLocation.path}:${f.codeLocation.line}`));
check(mixedRun.status === 1, 'mixed fixture exits 1 with default --fail-on error');
check(mixedResult.summary.errors === 1 && mixedResult.summary.warnings === 1, 'mixed fixture has one error and one warning');
check(mixedResult.checks.map((c) => c.status).join(',') === 'fail,warn,pass', 'mixed fixture check statuses are fail,warn,pass');
check(mixedResult.findings.find((f) => f.severity === 'error').rule === 'API_DOCS', 'mixed error comes from API_DOCS');
check(mixedResult.findings.find((f) => f.severity === 'warning').rule === 'README_EXAMPLES', 'mixed warning comes from README_EXAMPLES');

// ---- Case 5: all four --fail-on policies against all four fixtures ----
console.log('\n$ for fixture in pass fail warning mixed; do for mode in error warning any never; do node index.js --input fixtures/$fixture.json --fail-on $mode --quiet; done; done');
const expectedMatrix = {
  pass: { error: 0, warning: 0, any: 0, never: 0 },
  fail: { error: 1, warning: 1, any: 1, never: 0 },
  warning: { error: 0, warning: 1, any: 1, never: 0 },
  mixed: { error: 1, warning: 1, any: 1, never: 0 },
};
for (const fixture of Object.keys(expectedMatrix)) {
  const codes = [];
  for (const mode of Object.keys(expectedMatrix[fixture])) {
    const r = runEntry(['--input', path.join(fixtures, `${fixture}.json`), '--fail-on', mode, '--quiet']);
    codes.push(`${mode}=${r.status}`);
    check(r.status === expectedMatrix[fixture][mode], `${fixture} + --fail-on ${mode} exits ${expectedMatrix[fixture][mode]}`);
    check(r.stdout === '' && r.stderr === '', `${fixture} + --fail-on ${mode} --quiet is silent`);
  }
  console.log(`  ${fixture}: ${codes.join(' ')}`);
}
check(expectedMatrix.warning.error === 0 && expectedMatrix.warning.warning === 1, 'error and warning modes genuinely differ on warning-only fixture');

// ---- Case 6: GITHUB_OUTPUT action outputs ----
console.log('\n$ GITHUB_OUTPUT=out/github-output.txt node index.js --input fixtures/warning.json --quiet');
const ghOutputPath = path.join(out, 'github-output.txt');
const ghRun = runEntry(
  ['--input', path.join(fixtures, 'warning.json'), '--comment-out', path.join(out, 'warning.action.comment.md'), '--quiet'],
  { ...process.env, GITHUB_OUTPUT: ghOutputPath },
);
console.log(`exit code: ${ghRun.status}`);
const ghOutput = fs.readFileSync(ghOutputPath, 'utf8');
console.log(ghOutput.trim().split('\n').join('\n'));
check(ghRun.status === 0, 'warning fixture with GITHUB_OUTPUT exits 0 under default policy');
check(ghOutput.includes('status=warn') && ghOutput.includes('errors=0') && ghOutput.includes('warnings=2') && ghOutput.includes('findings=2'), 'GITHUB_OUTPUT exposes warn status and severity counts');
check(ghOutput.includes('comment-path='), 'GITHUB_OUTPUT exposes comment path');

// ---- Case 7: bad input handling ----
console.log('\n$ node index.js --input /nonexistent/fixture.json');
const badRun = runEntry(['--input', '/nonexistent/fixture.json']);
console.log(`exit code: ${badRun.status} | stderr: ${badRun.stderr.trim()}`);
check(badRun.status === 2, 'missing fixture exits 2');
check(badRun.stderr.includes('ENOENT'), 'missing fixture reports ENOENT');

console.log('\n$ node index.js --input fixtures/pass.json --fail-on bogus');
const badModeRun = runEntry(['--input', path.join(fixtures, 'pass.json'), '--fail-on', 'bogus']);
console.log(`exit code: ${badModeRun.status} | stderr: ${badModeRun.stderr.trim()}`);
check(badModeRun.status === 2, 'invalid --fail-on exits 2');
check(badModeRun.stderr.includes('error|warning|any|never'), 'invalid --fail-on lists all four modes');

// ---- Case 8: pure fake-API adapter + converted fixture consumed by index.js ----
console.log('\n$ node scripts/fixture-from-api-shape.js --input fixtures/api-shape.json --output out/from-api.fixture.json');
const adapterShape = JSON.parse(fs.readFileSync(path.join(fixtures, 'api-shape.json'), 'utf8'));
const shapeSnapshot = JSON.stringify(adapterShape);
const { toFixture } = require(adapter);
const libraryFixture = toFixture(adapterShape);
check(JSON.stringify(adapterShape) === shapeSnapshot, 'toFixture does not mutate its input');
assert.deepStrictEqual(toFixture(adapterShape), libraryFixture);
assert.deepStrictEqual(toFixture(adapterShape), toFixture(adapterShape));
check(true, 'toFixture is deterministic and returns equal results');

const convertRun = run(adapter, ['--input', path.join(fixtures, 'api-shape.json'), '--output', path.join(out, 'from-api.fixture.json')]);
console.log(`exit code: ${convertRun.status}`);
check(convertRun.status === 0, 'adapter CLI exits 0');
const convertedFixture = JSON.parse(fs.readFileSync(path.join(out, 'from-api.fixture.json'), 'utf8'));
assert.deepStrictEqual(convertedFixture, libraryFixture);
check(true, 'adapter CLI output equals pure library result');
console.log(`fixture: schemaVersion=${convertedFixture.schemaVersion} files=${convertedFixture.changedFiles.map((f) => f.path).join(',')} docs=${Object.keys(convertedFixture.docs).join(',')}`);
check(convertedFixture.schemaVersion === 1, 'converted fixture has schemaVersion 1');
check(convertedFixture.changedFiles[0].path === 'src/api/client.js' && convertedFixture.changedFiles[0].status === 'modified', 'filename/status mapped to path/status');
check(convertedFixture.changedFiles[2].patch === '', 'null patch normalized to empty string');
check(Object.keys(convertedFixture.docs).includes('README.md') && !Object.keys(convertedFixture.docs).includes('./README.md'), 'doc paths normalized');
check(convertedFixture.docs['CHANGELOG.md'].content.length > 0 && convertedFixture.docs['docs/api.md'].content.length > 0, 'string and {content} doc values both normalized');

console.log('\n$ node index.js --input out/from-api.fixture.json --json-out out/from-api.result.json --comment-out out/from-api.comment.md --json');
const convertedRun = runEntry([
  '--input', path.join(out, 'from-api.fixture.json'),
  '--json-out', path.join(out, 'from-api.result.json'),
  '--comment-out', path.join(out, 'from-api.comment.md'),
  '--json',
]);
console.log(`exit code: ${convertedRun.status}`);
const convertedResult = JSON.parse(convertedRun.stdout);
console.log(`status: ${convertedResult.status} | findings: ${convertedResult.summary.total} (${convertedResult.summary.errors} error / ${convertedResult.summary.warnings} warning) | checks: ${convertedResult.checks.map((c) => `${c.id}=${c.status}`).join(' ')}`);
convertedResult.findings.forEach((f) => console.log(`  ${f.id} [${f.severity}/${f.rule}] ${f.codeLocation.path}:${f.codeLocation.line} -> ${f.docLocation.path}:${f.docLocation.line}`));
check(convertedRun.status === 1, 'converted fake-API fixture exits 1 under default policy');
check(convertedResult.summary.errors === 4 && convertedResult.summary.warnings === 0, 'converted fixture keeps four errors');
check(new Set(convertedResult.findings.map((f) => f.rule)).size === 3, 'all three original rules still output findings on converted data');
check(convertedResult.checks.every((c) => c.status === 'fail'), 'all three rules fail on converted fake-API data');
check(fs.existsSync(path.join(out, 'from-api.result.json')) && fs.existsSync(path.join(out, 'from-api.comment.md')), 'converted-fixture outputs written');

console.log('\n$ node scripts/fixture-from-api-shape.js --input fixtures/api-shape.json --json');
const libraryBadRun = run(adapter, ['--input', path.join(fixtures, 'api-shape.json'), '--json']);
console.log(`exit code: ${libraryBadRun.status}`);
check(libraryBadRun.status === 0 && JSON.parse(libraryBadRun.stdout).changedFiles.length === 3, 'adapter --json prints a consumable fixture');

console.log(`\nTESTS OK: ${assertions} assertions passed`);
