<!-- pr-doc-guard v1.0 | generated from local JSON fixture; no GitHub API calls -->
## 📚 PR 文档完整性检查

结论：**未通过 ❌** · 4 项待处理（4 error / 0 warning）· 规则 0/3 通过

| 规则 | 结果 | error | warning |
| --- | --- | --- | --- |
| 新增/修改的公开 API 必须在 API 文档中被提及，且文档随 PR 更新 | ❌ | 1 | 0 |
| 新增/修改的命令与参数必须出现在 README 示例中，且 README 随 PR 更新 | ❌ | 2 | 0 |
| 源码变更必须在 CHANGELOG 中记录本次 PR | ❌ | 1 | 0 |

### 待补充项（按定位顺序）

1. **[error / API_DOCS]** 公开 API `redact` 于 src/api/client.js:4 新增/修改，但 API 文档证据不足
   - 变更位置：`src/api/client.js:4` — `export function redact(payload) {`
   - 文档位置：`docs/api.md:2`（未找到符号 redact）
   - 建议：在 docs/api.md:2（小节 # API）补充 `redact` 的签名、参数、返回值与调用示例
2. **[error / README_EXAMPLES]** 命令/参数 `--redact` 在源码中新增，但 README 缺少对应示例
   - 变更位置：`src/cli.js:9` — `opts.redact = argv.includes('--redact');`
   - 文档位置：`README.md:2`（未找到 `--redact`）
   - 建议：在 README.md:2（小节 # prtool）增加 `--redact` 的可复制示例
3. **[error / README_EXAMPLES]** 命令/参数 `clean` 在源码中新增，但 README 缺少对应示例
   - 变更位置：`src/cli.js:11` — `run('prtool clean');`
   - 文档位置：`README.md:2`（未找到 `clean`）
   - 建议：在 README.md:2（小节 # prtool）增加 `clean` 的可复制示例
4. **[error / CHANGELOG]** CHANGELOG 未记录 PR #129 的源码变更
   - 变更位置：`src/api/client.js:3`
   - 文档位置：`CHANGELOG.md:4`（CHANGELOG.md 未包含在 changedFiles 中）
   - 建议：在 CHANGELOG.md:4 添加 `- Add redact flag (#129)`

### 可直接复制的修复清单

- [ ] 在 docs/api.md:2（小节 # API）补充 `redact` 的签名、参数、返回值与调用示例
- [ ] 在 README.md:2（小节 # prtool）增加 `--redact` 的可复制示例
- [ ] 在 README.md:2（小节 # prtool）增加 `clean` 的可复制示例
- [ ] 在 CHANGELOG.md:4 添加 `- Add redact flag (#129)`

<details><summary>机器可读摘要</summary>

```json
{
  "pr": {
    "number": 129,
    "title": "Add redact flag",
    "base": "main",
    "head": "feat/redact"
  },
  "status": "fail",
  "summary": {
    "errors": 4,
    "warnings": 0,
    "total": 4,
    "rulesRun": 3
  }
}
```

</details>
