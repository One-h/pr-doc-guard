# PR Doc Guard — PR 文档完整性检查（本地原型 · 未上线）

零第三方依赖的 Node.js 原型：读取**本地 JSON fixture**（模拟 PR 的 changed files 与文档现状），输出结构化检查结果和可直接粘贴到 PR 的 Markdown 评论。**不访问网络、不调用 GitHub API、不需要 `gh`、不需要账号、不产生费用。**

> 状态：可发布质量的**本地打磨版**，但未推送到任何仓库、未打 tag、未上架 Marketplace。生产化缺口见 [`QUALITY-REVIEW.md`](./QUALITY-REVIEW.md)。

## 规则与严重级别

| 规则 | 检查内容 | `error` | `warning` |
| --- | --- | --- | --- |
| `API_DOCS` | diff 中新增/修改的公开 API 是否在 API 文档可定位且文档随 PR 更新 | 文档中没有该符号（缺失） | 文档已提及该符号，但本次 PR 未更新文档（可能为陈旧文档） |
| `README_EXAMPLES` | 新增命令/参数是否在 README 示例可定位且 README 随 PR 更新 | README 中没有该 token（缺失） | README 已提及该 token，但本次 PR 未更新 README |
| `CHANGELOG` | 有源码变更时 CHANGELOG 是否新增带 PR 编号/版本号的条目 | 缺少本次 PR 的条目 | —（本规则只产生 error） |

warning 的设计意图：**已有文档的 token 存在但未随 PR 更新**，属于「需要复核」而非「文档缺失」，默认门禁不因它失败；若 PR 改了契约而文档未改，维护者应手工复核并更新。warning 的 `suggestion` 以「复核……如发生变化请同步更新」开头，error 的 `suggestion` 以「补充/增加/添加」开头。

结构化结果中的 `status`：`pass`（无 finding）、`warn`（只有 warning）、`fail`（至少一个 error）。每条 `checks[].status` 同理为 `pass`/`warn`/`fail`，并附 `errors`/`warnings` 计数。

## `--fail-on` 与退出码

| 模式 | 失败条件 | 语义 |
| --- | --- | --- |
| `error`（默认） | 至少一条 `error` finding | warning 只报告，不阻塞 CI |
| `warning` | `error` 或 `warning` finding | 任一 finding 都阻塞 |
| `any` | 任一 finding（含未来新增的其他 severity） | 当前只有 error/warning，故与 `warning` 表现相同；未来 `info` 等级会只被 `any` 阻塞 |
| `never` | 永不失败 | 只生成报告/评论 |

退出码：`0` = 未触发阈值，`1` = 触发阈值，`2` = 输入/参数错误。`--quiet` 只抑制 stdout 摘要，不影响退出码与输出文件。

已实测矩阵（命令与输出见 [`REPORT.md`](./REPORT.md)）：

| fixture | findings | `error` | `warning` | `any` | `never` |
| --- | --- | --- | --- | --- | --- |
| `fixtures/pass.json` | 0 | 0 | 0 | 0 | 0 |
| `fixtures/fail.json` | 4 error | 1 | 1 | 1 | 0 |
| `fixtures/warning.json` | 2 warning | 0 | 1 | 1 | 0 |
| `fixtures/mixed.json` | 1 error + 1 warning | 1 | 1 | 1 | 0 |

## 本地运行（真实输出）

需要 Node.js 18+（本地验证用 v26.13.0）。无需 `npm install`，无 `package.json` 依赖。工作目录：`/Users/ha-mini/.orca/bots/forge/pr-doc-guard`。

```sh
$ node index.js --input fixtures/pass.json --json-out out/pass.result.json --comment-out out/pass.comment.md
[pr-doc-guard] PASS 0 finding(s) (0 error / 0 warning) from /Users/ha-mini/.orca/bots/forge/pr-doc-guard/fixtures/pass.json
exit=0

$ node index.js --input fixtures/fail.json --json-out out/fail.result.json --comment-out out/fail.comment.md
[pr-doc-guard] FAIL 4 finding(s) (4 error / 0 warning) from /Users/ha-mini/.orca/bots/forge/pr-doc-guard/fixtures/fail.json
exit=1

$ node index.js --input fixtures/warning.json --json-out out/warning.result.json --comment-out out/warning.comment.md
[pr-doc-guard] WARN 2 finding(s) (0 error / 2 warning) from /Users/ha-mini/.orca/bots/forge/pr-doc-guard/fixtures/warning.json
exit=0

$ node index.js --input fixtures/mixed.json
[pr-doc-guard] FAIL 2 finding(s) (1 error / 1 warning) from /Users/ha-mini/.orca/bots/forge/pr-doc-guard/fixtures/mixed.json
exit=1
```

warning fixture 的真实 finding（来自 `out/warning.comment.md`）：

```markdown
结论：**有提醒 ⚠️** · 2 项待处理（0 error / 2 warning）· 规则 1/3 通过
1. **[warning / API_DOCS]** 公开 API `exportSnapshot` 已在 docs/api.md 中提及，但本次 PR 未更新该文档
   - 变更位置：`src/api/client.js:16` — `export async function exportSnapshot(client, options) {`
   - 文档位置：`docs/api.md:3`（docs/api.md 已提及该符号，但未包含在 changedFiles 中）
   - 建议：复核 docs/api.md:3（包含 `exportSnapshot` 的行）中 `exportSnapshot` 的签名、参数、返回值与示例；如本次 PR 改变了契约，请同步更新文档
```

四种阈值示例（均用 `--quiet`，无 stdout）：

```sh
node index.js --input fixtures/warning.json --fail-on error  --quiet  # exit=0
node index.js --input fixtures/warning.json --fail-on warning --quiet # exit=1
node index.js --input fixtures/warning.json --fail-on any    --quiet  # exit=1
node index.js --input fixtures/warning.json --fail-on never  --quiet  # exit=0
```

其它用法：

```sh
node index.js --input fixtures/fail.json --json                 # 完整 JSON 打到 stdout
node index.js --help
```

也支持 Actions 环境变量 `INPUT_FIXTURE`、`INPUT_JSON_OUTPUT`、`INPUT_COMMENT_OUTPUT`、`INPUT_FAIL_ON`；设置 `GITHUB_OUTPUT` 时写入 `status`/`findings`/`errors`/`warnings`/`comment-path`（已本地实测，`status` 可能为 `warn`）。

## 测试

```sh
$ node --check index.js && node --check scripts/fixture-from-api-shape.js && node --check tests/run-tests.js
（无输出，exit=0）

$ node tests/run-tests.js
=== pr-doc-guard local tests (no network, no gh, no git) ===
...
TESTS OK: 105 assertions passed
```

覆盖：通过/失败/warning/混合 fixture、三条规则命中与定位、warning 生成文案与修复建议、`4 × 4` 的 fail-on × fixture 退出码矩阵、`--quiet` 静默、`GITHUB_OUTPUT`、坏输入（退出码 2）、假 API 适配器的纯度/确定性/CLI/产物被 `index.js` 直接消费。完整真实输出保存在 [`out/test-output.txt`](./out/test-output.txt) 与 [`REPORT.md`](./REPORT.md)。

## Fixture 格式

```json
{
  "schemaVersion": 1,
  "pr": { "number": 129, "title": "Add redact flag", "base": "main", "head": "feat/redact" },
  "docs": {
    "README.md": { "content": "# prtool\n..." },
    "CHANGELOG.md": { "content": "# Changelog\n..." },
    "docs/api.md": { "content": "# API\n..." }
  },
  "changedFiles": [
    { "path": "src/api/client.js", "status": "modified", "patch": "@@ -1,4 +1,8 @@ ...\n+export function redact(payload) {" }
  ]
}
```

`patch` 是 unified diff hunk；解析器从 `@@ -a,b +c,d @@` 计算**新文件行号**，只对 `+` 行做规则判断。`docs` 是 PR 之后（或当前基线）的文档全文，`changedFiles` 表示本次 PR 实际改动了哪些文件——两者共同决定「已提及但未更新」是否为 warning。

## 假 GitHub API 适配层（当前只用假数据）

`scripts/fixture-from-api-shape.js` 是**未来接真实 API 的适配层原型**：把 GitHub API 风格的假响应（`changedFiles[]` 含 `filename`/`status`/`patch`，`docContents{}` 含文档全文）转换成上述 fixture schema。它是纯函数 `toFixture(shape)` + 本地 CLI，**不调用网络或 GitHub API**。

```sh
$ node scripts/fixture-from-api-shape.js --input fixtures/api-shape.json --output out/from-api.fixture.json
exit=0

$ node index.js --input out/from-api.fixture.json
[pr-doc-guard] FAIL 4 finding(s) (4 error / 0 warning) from .../out/from-api.fixture.json
exit=1
```

样例 [`fixtures/api-shape.json`](./fixtures/api-shape.json) 完全是手工编造的假数据（含 `_comment` 说明）。本地测试验证：转换产物可被 `index.js` 直接消费，原有三条规则仍全部输出 error。将来接真实 API 时需在此适配层加入鉴权、分页、限流重试与缓存；本阶段**没有做**。

## GitHub Actions 示例（本次未推送）

[`.github/workflows/example.yml`](./.github/workflows/example.yml) 展示 `uses: '<owner>/pr-doc-guard@v1'`（占位）、最小权限 `contents: read`、输入与产物上传。它只是示例文件，未推送到任何仓库；本原型不会自动发布 PR 评论。

## 约束与限制

- 只读取本地 fixture；不拉取真实 PR、不写评论、不联网、不付费。fixture 真实性不在校验范围内。
- 规则基于正则启发式，不做 AST/语义分析；有误报（字符串里的 `--flag`）与漏报（动态导出、别名、其他语言）。
- 只处理 unified diff hunk 行号；不处理二进制、重命名检测、merge commit。
- 「文档已更新」仅指文档出现在 `changedFiles` 且包含对应 token，不判断内容质量、示例可运行性或版本兼容性。
- 鉴权、权限、缓存、并发、计费、留存、重试等生产化缺口见 [`QUALITY-REVIEW.md`](./QUALITY-REVIEW.md)；商业化为待验证假设，见 [`COMMERCIALIZATION.md`](./COMMERCIALIZATION.md)；**不代表已上线或已有收入**。
