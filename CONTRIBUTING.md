# CONTRIBUTING — PR Doc Guard

本项目是**本地原型**：零第三方依赖、无网络调用、无账号、无计费。请保持这些边界。

## 本地运行

需要 Node.js 18+；无需 `npm install`（没有 `package.json` 依赖）。

```sh
cd /Users/ha-mini/.orca/bots/forge/pr-doc-guard
node index.js --input fixtures/pass.json
node index.js --input fixtures/warning.json --fail-on warning
node index.js --input fixtures/fail.json --json-out out/fail.result.json --comment-out out/fail.comment.md
```

`--fail-on` 支持 `error`（默认）、`warning`、`any`、`never`。退出码：`0` 未触发阈值，`1` 触发阈值，`2` 输入错误。

## 测试

```sh
node --check index.js
node --check scripts/fixture-from-api-shape.js
node --check tests/run-tests.js
node tests/run-tests.js
```

测试全部使用本地文件与 `child_process`，不联网、不调用 `gh`、不调用 git。真实输出保存在 `out/test-output.txt`。

## Fixture 格式

`fixtures/*.json`：

```json
{
  "schemaVersion": 1,
  "pr": { "number": 129, "title": "..." },
  "docs": { "README.md": { "content": "# ..." } },
  "changedFiles": [
    { "path": "src/cli.js", "status": "modified", "patch": "@@ -1,2 +1,3 @@\n ...\n+--flag" }
  ]
}
```

- `changedFiles[].patch` 是 unified diff hunk；只对 hunk 内的 `+` 行做规则判断，行号从 `+a,b` 推导。
- `docs` 的键是文档路径，值是 `{ "content": "文档全文" }`。
- 新增 fixture 时同时补充测试断言：预期 `status`、`summary.errors/warnings`、逐规则 `checks[].status` 与关键定位。
- `fixtures/api-shape.json` 是**假 GitHub API 响应**，经 `scripts/fixture-from-api-shape.js` 转成上述 schema；该脚本是纯函数 + 本地 CLI，不得加入网络请求。

## 提交前检查

1. 上述 `node --check` 与 `node tests/run-tests.js` 全部通过。
2. 不引入第三方依赖，不新增网络/Actions API/gh 调用。
3. 更新 README / action.yml（输入、输出、退出码语义）与必要时更新 REPORT.md / QUALITY-REVIEW.md。
4. 不修改 `SOUL.md`、`AGENTS.md`、`CLAUDE.md`。
5. 本阶段不推送、不打 tag、不创建仓库或账号、不联网、不付费。
