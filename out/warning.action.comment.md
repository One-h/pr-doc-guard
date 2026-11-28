<!-- pr-doc-guard v1.0 | generated from local JSON fixture; no GitHub API calls -->
## 📚 PR 文档完整性检查

结论：**有提醒 ⚠️** · 2 项待处理（0 error / 2 warning）· 规则 1/3 通过

| 规则 | 结果 | error | warning |
| --- | --- | --- | --- |
| 新增/修改的公开 API 必须在 API 文档中被提及，且文档随 PR 更新 | ⚠️ | 0 | 1 |
| 新增/修改的命令与参数必须出现在 README 示例中，且 README 随 PR 更新 | ⚠️ | 0 | 1 |
| 源码变更必须在 CHANGELOG 中记录本次 PR | ✅ | 0 | 0 |

### 待补充项（按定位顺序）

1. **[warning / API_DOCS]** 公开 API `exportSnapshot` 已在 docs/api.md 中提及，但本次 PR 未更新该文档
   - 变更位置：`src/api/client.js:16` — `export async function exportSnapshot(client, options) {`
   - 文档位置：`docs/api.md:3`（docs/api.md 已提及该符号，但未包含在 changedFiles 中）
   - 建议：复核 docs/api.md:3（包含 `exportSnapshot` 的行）中 `exportSnapshot` 的签名、参数、返回值与示例；如本次 PR 改变了契约，请同步更新文档
2. **[warning / README_EXAMPLES]** 命令/参数 `--format` 已在 README 中提及，但本次 PR 未更新 README
   - 变更位置：`src/cli.js:21` — `opts.format = argv.includes('--format') ? 'json' : 'text';`
   - 文档位置：`README.md:8`（README.md 已提及该 token，但未包含在 changedFiles 中）
   - 建议：复核 README.md:8（包含 `--format` 的行）中 `--format` 的示例；如行为发生变化，请在本次 PR 中同步更新

### 可直接复制的修复清单

- [ ] 复核 docs/api.md:3（包含 `exportSnapshot` 的行）中 `exportSnapshot` 的签名、参数、返回值与示例；如本次 PR 改变了契约，请同步更新文档
- [ ] 复核 README.md:8（包含 `--format` 的行）中 `--format` 的示例；如行为发生变化，请在本次 PR 中同步更新

<details><summary>机器可读摘要</summary>

```json
{
  "pr": {
    "number": 130,
    "title": "Reuse exportSnapshot and --format",
    "base": "main",
    "head": "docs/review-only"
  },
  "status": "warn",
  "summary": {
    "errors": 0,
    "warnings": 2,
    "total": 2,
    "rulesRun": 3
  }
}
```

</details>
