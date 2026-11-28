<!-- pr-doc-guard v1.0 | generated from local JSON fixture; no GitHub API calls -->
## 📚 PR 文档完整性检查

结论：**未通过 ❌** · 2 项待处理（1 error / 1 warning）· 规则 1/3 通过

| 规则 | 结果 | error | warning |
| --- | --- | --- | --- |
| 新增/修改的公开 API 必须在 API 文档中被提及，且文档随 PR 更新 | ❌ | 1 | 0 |
| 新增/修改的命令与参数必须出现在 README 示例中，且 README 随 PR 更新 | ⚠️ | 0 | 1 |
| 源码变更必须在 CHANGELOG 中记录本次 PR | ✅ | 0 | 0 |

### 待补充项（按定位顺序）

1. **[error / API_DOCS]** 公开 API `exportAudit` 于 src/api/client.js:4 新增/修改，但 API 文档证据不足
   - 变更位置：`src/api/client.js:4` — `export function exportAudit(client) {`
   - 文档位置：`docs/api.md:2`（未找到符号 exportAudit）
   - 建议：在 docs/api.md:2（小节 # API）补充 `exportAudit` 的签名、参数、返回值与调用示例
2. **[warning / README_EXAMPLES]** 命令/参数 `--verbose` 已在 README 中提及，但本次 PR 未更新 README
   - 变更位置：`src/cli.js:9` — `opts.verbose = argv.includes('--verbose');`
   - 文档位置：`README.md:6`（README.md 已提及该 token，但未包含在 changedFiles 中）
   - 建议：复核 README.md:6（包含 `--verbose` 的行）中 `--verbose` 的示例；如行为发生变化，请在本次 PR 中同步更新

### 可直接复制的修复清单

- [ ] 在 docs/api.md:2（小节 # API）补充 `exportAudit` 的签名、参数、返回值与调用示例
- [ ] 复核 README.md:6（包含 `--verbose` 的行）中 `--verbose` 的示例；如行为发生变化，请在本次 PR 中同步更新

<details><summary>机器可读摘要</summary>

```json
{
  "pr": {
    "number": 131,
    "title": "Add exportAudit and --verbose",
    "base": "main",
    "head": "feat/audit"
  },
  "status": "fail",
  "summary": {
    "errors": 1,
    "warnings": 1,
    "total": 2,
    "rulesRun": 3
  }
}
```

</details>
