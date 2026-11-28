# 本地验证报告 — PR Doc Guard（打磨版）

日期：2026-11-28。工作目录：`/Users/ha-mini/.orca/bots/forge/pr-doc-guard`。
全程只使用本地 `node` 与本地文件；**未联网、未运行 `gh` / `git push` / `git remote`、未安装依赖、未创建账号或仓库、未付费**。所有输出为实际运行所得，完整日志见 [`out/verification-log.txt`](./out/verification-log.txt)，完整测试输出见 [`out/test-output.txt`](./out/test-output.txt)。

## 1. 语法检查

```
$ node --version
v26.13.0
exit=0

$ node --check index.js && node --check scripts/fixture-from-api-shape.js && node --check tests/run-tests.js
（无输出）
exit=0
```

## 2. 四个 fixture 的实际输出

```
$ node index.js --input fixtures/pass.json --json-out out/pass.result.json --comment-out out/pass.comment.md
[pr-doc-guard] PASS 0 finding(s) (0 error / 0 warning) from /Users/ha-mini/.orca/bots/forge/pr-doc-guard/fixtures/pass.json
exit=0

$ node index.js --input fixtures/fail.json --json-out out/fail.result.json --comment-out out/fail.comment.md
[pr-doc-guard] FAIL 4 finding(s) (4 error / 0 warning) from /Users/ha-mini/.orca/bots/forge/pr-doc-guard/fixtures/fail.json
exit=1

$ node index.js --input fixtures/warning.json --json-out out/warning.result.json --comment-out out/warning.comment.md
[pr-doc-guard] WARN 2 finding(s) (0 error / 2 warning) from /Users/ha-mini/.orca/bots/forge/pr-doc-guard/fixtures/warning.json
exit=0

$ node index.js --input fixtures/mixed.json --json-out out/mixed.result.json --comment-out out/mixed.comment.md
[pr-doc-guard] FAIL 2 finding(s) (1 error / 1 warning) from /Users/ha-mini/.orca/bots/forge/pr-doc-guard/fixtures/mixed.json
exit=1
```

warning fixture 的真实 finding（`out/warning.result.json`）：

```
DOC-001 [warning/API_DOCS] src/api/client.js:16 -> docs/api.md:3
DOC-002 [warning/README_EXAMPLES] src/cli.js:21 -> README.md:8
```

mixed fixture 的真实 finding（`out/mixed.result.json`）：

```
DOC-001 [error/API_DOCS] src/api/client.js:4 -> docs/api.md:2
DOC-002 [warning/README_EXAMPLES] src/cli.js:9 -> README.md:6
```

## 3. 四种 `--fail-on` 策略（warning fixture，`--quiet` 无 stdout）

```
$ node index.js --input fixtures/warning.json --fail-on error --quiet
exit=0

$ node index.js --input fixtures/warning.json --fail-on warning --quiet
exit=1

$ node index.js --input fixtures/warning.json --fail-on any --quiet
exit=1

$ node index.js --input fixtures/warning.json --fail-on never --quiet
exit=0
```

完整矩阵（每种模式都在测试中逐条断言，含 `--quiet` 静默检查）：

```
pass:    error=0 warning=0 any=0 never=0
fail:    error=1 warning=1 any=1 never=0
warning: error=0 warning=1 any=1 never=0
mixed:   error=1 warning=1 any=1 never=0
```

`warning` 与 `any` 当前结果相同，是因为分析器只产出 `error`/`warning` 两种 severity；`any` 定义为「任一 finding」，可覆盖未来新增的 severity。

## 4. 假 API 适配层

```
$ node scripts/fixture-from-api-shape.js --input fixtures/api-shape.json --output out/from-api.fixture.json
exit=0

$ node index.js --input out/from-api.fixture.json
[pr-doc-guard] FAIL 4 finding(s) (4 error / 0 warning) from /Users/ha-mini/.orca/bots/forge/pr-doc-guard/out/from-api.fixture.json
exit=1
```

`out/from-api.fixture.json` 由 `fixtures/api-shape.json`（假 GitHub API 响应）转换而来，直接喂给 `index.js` 后仍由三条规则产出 4 条 error：

```
DOC-001 [error/API_DOCS] src/api/client.js:4 -> docs/api.md:2
DOC-002 [error/README_EXAMPLES] src/cli.js:9 -> README.md:2
DOC-003 [error/README_EXAMPLES] src/cli.js:11 -> README.md:2
DOC-004 [error/CHANGELOG] src/api/client.js:3 -> CHANGELOG.md:4
```

测试另验证了 `toFixture()` 不修改输入、结果确定、CLI 输出与库调用深度相等、`null` patch 归一化、`./README.md` 路径归一化、字符串与 `{content}` 两种文档值都归一化。整个适配层没有网络调用。

## 5. 完整测试

```
$ node tests/run-tests.js
=== pr-doc-guard local tests (no network, no gh, no git) ===
status: pass | findings: 0 | checks: API_DOCS=pass README_EXAMPLES=pass CHANGELOG=pass
exit code: 0
status: fail | findings: 4 (4 error / 0 warning) | checks: API_DOCS=fail README_EXAMPLES=fail CHANGELOG=fail
exit code: 1
status: warn | findings: 2 (0 error / 2 warning) | checks: API_DOCS=warn README_EXAMPLES=warn CHANGELOG=pass
exit code: 0
status: fail | findings: 2 (1 error / 1 warning) | checks: API_DOCS=fail README_EXAMPLES=warn CHANGELOG=pass
exit code: 1
exit code: 2 | stderr: [pr-doc-guard] ENOENT: no such file or directory, open '/nonexistent/fixture.json'
exit code: 2 | stderr: [pr-doc-guard] invalid --fail-on "bogus" (expected error|warning|any|never)
TESTS OK: 105 assertions passed
exit=0
```

覆盖内容：通过/失败/warning/混合 fixture；warning 文案与建议；逐规则 `checks[].status`；`4 × 4` fail-on × fixture 退出码矩阵与静默；`GITHUB_OUTPUT` 的 `status/findings/errors/warnings/comment-path`；坏输入与非法参数；假 API 适配层的纯度、确定性、CLI 与产物消费。

## 6. 交付文件绝对路径

新增：

- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/LICENSE`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/CONTRIBUTING.md`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/QUALITY-REVIEW.md`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/.github/workflows/example.yml`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/scripts/fixture-from-api-shape.js`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/fixtures/api-shape.json`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/fixtures/warning.json`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/fixtures/mixed.json`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/out/warning.result.json`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/out/warning.comment.md`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/out/mixed.result.json`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/out/mixed.comment.md`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/out/from-api.fixture.json`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/out/from-api.result.json`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/out/from-api.comment.md`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/out/warning.action.comment.md`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/out/github-output.txt`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/out/test-output.txt`
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/out/verification-log.txt`

修改：

- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/index.js`（warning severity、`any` 模式、`pass/warn/fail` 状态、评论表格）
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/action.yml`（输入/输出语义更新）
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/README.md`（用法、阈值、适配层、限制）
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/tests/run-tests.js`（105 条断言）
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/REPORT.md`（本文件）
- `/Users/ha-mini/.orca/bots/forge/pr-doc-guard/out/pass.result.json`、`out/pass.comment.md`、`out/fail.result.json`、`out/fail.comment.md`（重新生成，格式含 severity 列）

未改动：`SOUL.md`、`AGENTS.md`、`CLAUDE.md`、`COMMERCIALIZATION.md`（商业化设想仍为假设）。

## 7. 结论与边界

本地原型已具备 warning、`any`/四种 fail-on、假 API 适配层、许可、示例工作流、贡献指南与诚实的 P0/P1/P2 自查，全部测试通过。仍**未上线**：鉴权、误报率评估、AST/多语言、缓存/重试、计费与合规等缺口逐项列在 `QUALITY-REVIEW.md`；`example.yml` 中是占位 owner，本次未推送、未发 tag、未上架、未产生收入。
