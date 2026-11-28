#!/usr/bin/env node
'use strict';

// pr-doc-guard: zero-dependency PR documentation completeness checker.
// Reads a local JSON fixture (no network, no GitHub API) and emits structured
// findings plus a Markdown comment that can be pasted into a PR.

const fs = require('fs');
const path = require('path');

const VERSION = '1.0.0';
const FAIL_ON_MODES = ['error', 'warning', 'any', 'never'];
const RULES = {
  API_DOCS: '新增/修改的公开 API 必须在 API 文档中被提及，且文档随 PR 更新',
  README_EXAMPLES: '新增/修改的命令与参数必须出现在 README 示例中，且 README 随 PR 更新',
  CHANGELOG: '源码变更必须在 CHANGELOG 中记录本次 PR',
};

function usage() {
  return [
    'Usage: node index.js --input <fixture.json> [options]',
    '',
    'Options:',
    '  --input <path>          JSON fixture (or env INPUT_FIXTURE)',
    '  --json-out <path>       write structured result JSON (or env INPUT_JSON_OUTPUT)',
    '  --comment-out <path>    write paste-ready Markdown comment (or env INPUT_COMMENT_OUTPUT)',
    '  --fail-on <mode>        error | warning | any | never (default: error; env INPUT_FAIL_ON)',
    '                            error: only error findings fail (default)',
    '                            warning: error or warning findings fail',
    '                            any: any finding fails (incl. future non error/warning severities)',
    '                            never: report only, never fail',
    '  --json                  print the full JSON result to stdout',
    '  --quiet                 suppress the one-line human summary',
    'Exit codes: 0 = clean / below threshold, 1 = findings above threshold, 2 = bad input',
  ].join('\n');
}

function parseArgs(argv) {
  const opts = {
    input: process.env.INPUT_FIXTURE || '',
    jsonOut: process.env.INPUT_JSON_OUTPUT || '',
    commentOut: process.env.INPUT_COMMENT_OUTPUT || '',
    failOn: process.env.INPUT_FAIL_ON || 'error',
    json: false,
    quiet: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    const eq = raw.indexOf('=');
    const key = eq === -1 ? raw : raw.slice(0, eq);
    const inline = eq === -1 ? null : raw.slice(eq + 1);
    const next = () => {
      if (inline !== null) return inline;
      i += 1;
      if (i >= argv.length) throw new Error(`missing value for ${key}`);
      return argv[i];
    };
    switch (key) {
      case '--input': opts.input = next(); break;
      case '--json-out': opts.jsonOut = next(); break;
      case '--comment-out': opts.commentOut = next(); break;
      case '--fail-on': opts.failOn = next(); break;
      case '--json': opts.json = true; break;
      case '--quiet': opts.quiet = true; break;
      case '--help':
      case '-h': opts.help = true; break;
      default: throw new Error(`unknown option: ${key}`);
    }
  }
  if (!FAIL_ON_MODES.includes(opts.failOn)) {
    throw new Error(`invalid --fail-on "${opts.failOn}" (expected ${FAIL_ON_MODES.join('|')})`);
  }
  return opts;
}

function readJson(file) {
  const abs = path.resolve(file);
  return JSON.parse(fs.readFileSync(abs, 'utf8'));
}

function isDocPath(p) {
  return /\.md$/i.test(p) || /(^|\/)docs\//i.test(p);
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Parse a unified diff patch; return only lines ADDED to the new file with
// their new-file line numbers. Lines outside a hunk are ignored.
function parsePatch(patch) {
  const added = [];
  let newLine = 0;
  let inHunk = false;
  for (const raw of String(patch || '').split(/\r?\n/)) {
    const hunk = raw.match(/^@@\s+-\d+(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@/);
    if (hunk) {
      inHunk = true;
      newLine = parseInt(hunk[1], 10);
      continue;
    }
    if (!inHunk) continue;
    if (raw.startsWith('\\') || raw.startsWith('diff ') || raw.startsWith('index ')) continue;
    if (raw.startsWith('+')) {
      added.push({ line: newLine, text: raw.slice(1) });
      newLine += 1;
    } else if (raw.startsWith(' ')) {
      newLine += 1;
    } else if (raw.startsWith('-')) {
      // removed line: does not advance the new-file line counter
    } else if (raw === '') {
      newLine += 1;
    }
  }
  return added;
}

function docLineInfo(content, token) {
  const lines = String(content || '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(token)) {
      return { line: i + 1, context: `包含 \`${token}\` 的行`, matched: true };
    }
  }
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*#{1,3}\s/i.test(lines[i])) {
      return { line: i + 2, context: `小节 ${lines[i].trim()}`, matched: false };
    }
  }
  return { line: 1, context: '文件开头', matched: false };
}

function lastHeadingLine(content) {
  const lines = String(content || '').split('\n');
  let last = 0;
  lines.forEach((line, i) => { if (/^\s*##\s/.test(line)) last = i + 1; });
  return last > 0 ? last + 1 : 1;
}

function extractSymbols(text) {
  const patterns = [
    /^\s*export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var|interface|type|enum)\s+([A-Za-z_$][\w$]*)/,
    /^\s*(?:async\s+)?(?:function|def|class)\s+([A-Za-z_$][\w$]*)/,
    /^\s*@public\s+([A-Za-z_$][\w$]*)/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && !m[1].startsWith('_')) return [m[1]];
  }
  return [];
}

function extractExampleTokens(text) {
  const tokens = new Set();
  for (const m of text.matchAll(/--[a-z][a-z0-9-]*/g)) tokens.add(m[0]);
  for (const m of text.matchAll(/\b(?:npx|npm\s+run|yarn|pnpm|prtool|cli)\s+([a-z][a-z0-9-]+)/g)) tokens.add(m[1]);
  return tokens;
}

function analyze(fixture) {
  const pr = fixture.pr || {};
  const docs = fixture.docs || {};
  const changedFiles = Array.isArray(fixture.changedFiles) ? fixture.changedFiles : [];
  const changedMap = new Map(changedFiles.map((f) => [f.path, f]));
  const docPaths = Object.keys(docs);

  const apiDocPath = docPaths.find((p) => /(^|\/)api\.md$/i.test(p)) || 'docs/api.md';
  const readmePath = docPaths.find((p) => /^readme\.md$/i.test(p)) || 'README.md';
  const changelogPath = docPaths.find((p) => /^changelog\.md$/i.test(p)) || 'CHANGELOG.md';
  const apiContent = docs[apiDocPath] ? docs[apiDocPath].content || '' : '';
  const readmeContent = docs[readmePath] ? docs[readmePath].content || '' : '';
  const changelogContent = docs[changelogPath] ? docs[changelogPath].content || '' : '';

  const findings = [];
  function add(rule, severity, message, codeLocation, docLocation, suggestion) {
    findings.push({
      id: `DOC-${String(findings.length + 1).padStart(3, '0')}`,
      rule,
      severity,
      message,
      codeLocation,
      docLocation,
      suggestion,
    });
  }

  // Rule 1: public API -> API docs. A symbol absent from the docs is an error;
  // a symbol already documented but not touched by this PR is a warning
  // (existing API, stale-doc risk rather than missing documentation).
  const symbols = new Map();
  for (const file of changedFiles) {
    if (isDocPath(file.path)) continue;
    for (const a of parsePatch(file.patch)) {
      for (const name of extractSymbols(a.text)) {
        const key = `${file.path}:${a.line}:${name}`;
        if (!symbols.has(key)) {
          symbols.set(key, { name, path: file.path, line: a.line, snippet: a.text.trim() });
        }
      }
    }
  }
  const apiChanged = changedMap.has(apiDocPath);
  for (const s of symbols.values()) {
    const mentioned = new RegExp(`\\b${escapeRegExp(s.name)}\\b`).test(apiContent);
    if (mentioned && apiChanged) continue;
    const info = docLineInfo(apiContent, s.name);
    if (mentioned) {
      add(
        'API_DOCS',
        'warning',
        `公开 API \`${s.name}\` 已在 ${apiDocPath} 中提及，但本次 PR 未更新该文档`,
        { path: s.path, line: s.line, snippet: s.snippet },
        { path: apiDocPath, line: info.line, reason: `${apiDocPath} 已提及该符号，但未包含在 changedFiles 中` },
        `复核 ${apiDocPath}:${info.line}（${info.context}）中 \`${s.name}\` 的签名、参数、返回值与示例；如本次 PR 改变了契约，请同步更新文档`,
      );
      continue;
    }
    const reason = !docs[apiDocPath]
      ? `${apiDocPath} 不存在于 fixture.docs`
      : `未找到符号 ${s.name}`;
    add(
      'API_DOCS',
      'error',
      `公开 API \`${s.name}\` 于 ${s.path}:${s.line} 新增/修改，但 API 文档证据不足`,
      { path: s.path, line: s.line, snippet: s.snippet },
      { path: apiDocPath, line: info.line, reason },
      `在 ${apiDocPath}:${info.line}（${info.context}）补充 \`${s.name}\` 的签名、参数、返回值与调用示例`,
    );
  }

  // Rule 2: new command/flag -> README example. Present-but-not-updated is a
  // warning; a missing token is an error.
  const tokens = new Map();
  for (const file of changedFiles) {
    if (isDocPath(file.path)) continue;
    for (const a of parsePatch(file.patch)) {
      for (const token of extractExampleTokens(a.text)) {
        if (!tokens.has(token)) {
          tokens.set(token, { path: file.path, line: a.line, snippet: a.text.trim() });
        }
      }
    }
  }
  const readmeChanged = changedMap.has(readmePath);
  for (const [token, loc] of [...tokens.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const present = readmeContent.includes(token);
    if (present && readmeChanged) continue;
    const info = docLineInfo(readmeContent, token);
    if (present) {
      add(
        'README_EXAMPLES',
        'warning',
        `命令/参数 \`${token}\` 已在 README 中提及，但本次 PR 未更新 README`,
        { path: loc.path, line: loc.line, snippet: loc.snippet },
        { path: readmePath, line: info.line, reason: `${readmePath} 已提及该 token，但未包含在 changedFiles 中` },
        `复核 ${readmePath}:${info.line}（${info.context}）中 \`${token}\` 的示例；如行为发生变化，请在本次 PR 中同步更新`,
      );
      continue;
    }
    const reason = !docs[readmePath]
      ? `${readmePath} 不存在于 fixture.docs`
      : `未找到 \`${token}\``;
    add(
      'README_EXAMPLES',
      'error',
      `命令/参数 \`${token}\` 在源码中新增，但 README 缺少对应示例`,
      { path: loc.path, line: loc.line, snippet: loc.snippet },
      { path: readmePath, line: info.line, reason },
      `在 ${readmePath}:${info.line}（${info.context}）增加 \`${token}\` 的可复制示例`,
    );
  }

  // Rule 3: source change -> CHANGELOG entry for this PR.
  const sourceChanges = changedFiles.filter((f) => !isDocPath(f.path));
  if (sourceChanges.length > 0) {
    const changelogFile = changedMap.get(changelogPath);
    const added = changelogFile ? parsePatch(changelogFile.patch) : [];
    const hasEntry = added.some((a) => {
      const t = a.text;
      return (pr.number && t.includes(`#${pr.number}`)) || /\b\d+\.\d+\.\d+\b/.test(t);
    });
    if (!hasEntry) {
      const first = parsePatch(sourceChanges[0].patch)[0] || { line: 1, text: '' };
      const line = lastHeadingLine(changelogContent);
      const title = pr.title || '本次变更';
      const number = pr.number ? ` (#${pr.number})` : '';
      add(
        'CHANGELOG',
        'error',
        `CHANGELOG 未记录 PR${pr.number ? ` #${pr.number}` : ''} 的源码变更`,
        { path: sourceChanges[0].path, line: first.line, snippet: first.text.trim() },
        {
          path: changelogPath,
          line,
          reason: !docs[changelogPath]
            ? `${changelogPath} 不存在于 fixture.docs`
            : !changelogFile
              ? `${changelogPath} 未包含在 changedFiles 中`
              : '新增行未包含 PR 编号或版本号',
        },
        `在 ${changelogPath}:${line} 添加 \`- ${title}${number}\``,
      );
    }
  }

  const checks = Object.keys(RULES).map((id) => {
    const own = findings.filter((f) => f.rule === id);
    const checkErrors = own.filter((f) => f.severity === 'error').length;
    const checkWarnings = own.length - checkErrors;
    return {
      id,
      title: RULES[id],
      status: checkErrors > 0 ? 'fail' : checkWarnings > 0 ? 'warn' : 'pass',
      checked: id === 'API_DOCS' ? symbols.size : id === 'README_EXAMPLES' ? tokens.size : sourceChanges.length,
      findingCount: own.length,
      errors: checkErrors,
      warnings: checkWarnings,
    };
  });

  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.length - errors;
  return {
    schemaVersion: 1,
    tool: `pr-doc-guard@${VERSION}`,
    pr: {
      number: pr.number || null,
      title: pr.title || null,
      base: pr.base || null,
      head: pr.head || null,
    },
    status: errors > 0 ? 'fail' : warnings > 0 ? 'warn' : 'pass',
    summary: { errors, warnings, total: findings.length, rulesRun: checks.length },
    checks,
    findings,
  };
}

function buildComment(result) {
  const { pr, status, findings, checks, summary } = result;
  const verdict = status === 'pass' ? '通过 ✅' : status === 'warn' ? '有提醒 ⚠️' : '未通过 ❌';
  const out = [
    '<!-- pr-doc-guard v1.0 | generated from local JSON fixture; no GitHub API calls -->',
    '## 📚 PR 文档完整性检查',
    '',
    `结论：**${verdict}** · ${summary.total} 项待处理（${summary.errors} error / ${summary.warnings} warning）· 规则 ${checks.filter((c) => c.status === 'pass').length}/${checks.length} 通过`,
    '',
    '| 规则 | 结果 | error | warning |',
    '| --- | --- | --- | --- |',
    ...checks.map((c) => `| ${c.title} | ${c.status === 'pass' ? '✅' : c.status === 'warn' ? '⚠️' : '❌'} | ${c.errors} | ${c.warnings} |`),
    '',
  ];

  if (findings.length === 0) {
    out.push('本次 PR 的公开 API、README 示例与 CHANGELOG 均有对应文档证据，未发现缺失项。👍');
  } else {
    out.push('### 待补充项（按定位顺序）');
    out.push('');
    findings.forEach((f, i) => {
      const code = f.codeLocation;
      const doc = f.docLocation;
      out.push(`${i + 1}. **[${f.severity} / ${f.rule}]** ${f.message}`);
      out.push(`   - 变更位置：\`${code.path}:${code.line}\`${code.snippet ? ` — \`${code.snippet}\`` : ''}`);
      out.push(`   - 文档位置：\`${doc.path}:${doc.line}\`（${doc.reason}）`);
      out.push(`   - 建议：${f.suggestion}`);
    });
    out.push('');
    out.push('### 可直接复制的修复清单');
    out.push('');
    findings.forEach((f) => out.push(`- [ ] ${f.suggestion}`));
  }

  out.push('');
  out.push(`<details><summary>机器可读摘要</summary>`);
  out.push('');
  out.push('```json');
  out.push(JSON.stringify({ pr, status, summary }, null, 2));
  out.push('```');
  out.push('');
  out.push('</details>');
  return out.join('\n') + '\n';
}

function writeText(file, content) {
  const abs = path.resolve(file);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
  return abs;
}

// Exit policy. `warning` and `any` coincide today because analyze() only emits
// error/warning severities; `any` additionally blocks any future severity
// (e.g. info), while `warning` is explicitly limited to these two levels.
function shouldFail(failOn, summary) {
  if (failOn === 'never') return false;
  if (failOn === 'error') return summary.errors > 0;
  return summary.total > 0;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    process.stdout.write(usage() + '\n');
    return 0;
  }
  if (!opts.input) throw new Error(`--input is required\n${usage()}`);

  const fixture = readJson(opts.input);
  const result = analyze(fixture);
  result.comment = buildComment(result);

  if (opts.jsonOut) writeText(opts.jsonOut, JSON.stringify(result, null, 2) + '\n');
  if (opts.commentOut) writeText(opts.commentOut, result.comment);

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, [
      `status=${result.status}`,
      `findings=${result.summary.total}`,
      `errors=${result.summary.errors}`,
      `warnings=${result.summary.warnings}`,
      `comment-path=${opts.commentOut ? path.resolve(opts.commentOut) : ''}`,
      '',
    ].join('\n'), 'utf8');
  }

  if (opts.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } else if (!opts.quiet) {
    const label = result.status.toUpperCase();
    console.log(`[pr-doc-guard] ${label} ${result.summary.total} finding(s) (${result.summary.errors} error / ${result.summary.warnings} warning) from ${path.resolve(opts.input)}`);
  }

  return shouldFail(opts.failOn, result.summary) ? 1 : 0;
}

try {
  process.exitCode = main();
} catch (err) {
  console.error(`[pr-doc-guard] ${err && err.message ? err.message : String(err)}`);
  process.exitCode = 2;
}
