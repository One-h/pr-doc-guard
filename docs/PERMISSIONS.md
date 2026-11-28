# PR Doc Guard：最小权限与只读运行

> 适用范围：本仓库本地原型（`.github/workflows/pr-doc-guard.yml` + 根目录 `action.yml`）。
> 公开仓库已创建并推送；本文件仍只说明示例工作流的本地只读验证，没有真实 Actions 运行记录。
> 本文件说明示例工作流如何声明权限，以及将来接真实 API 时应守住的边界。

## 1. 权限清单：每一项为什么需要

| 权限 | 声明位置 | 为什么需要 | 不需要时如何去掉 |
| --- | --- | --- | --- |
| `contents: read` | workflow 顶层 `permissions` | `actions/checkout@v4` 读取仓库文件；`uses: ./` 调用仓库根目录的本地 Action；读取 fixture 与文档现状 | 无法去掉：只读运行也需要读代码和文档。注意这是 **read**，不是 `contents: write` |
| `pull-requests: write` | 仅 `comment` job（`permissions` 覆盖顶层） | 仅在需要把生成的 `out/comment.md` 发成 PR 评论时，通过 Issues API `createComment` 写入一条评论；PR 上的 issue comment 可由 `pull-requests: write` 授权，因此**不必**额外申请 `issues: write` | 默认就不需要：不设置仓库变量 `PR_DOC_GUARD_COMMENT=true`，`comment` job 被跳过，只有 `contents: read` |
| `actions: read` | 未声明 | 同一 workflow run 内用 `actions/download-artifact@v4` 取回报告，使用 run 自带的 runtime token，不需要额外权限 | 若将来改成跨 run 下载 artifact，才在**那一个 job** 加 `actions: read`，并说明原因 |

**明确不申请**：`contents: write`、`issues: write`、`checks: write`、`workflows: write`、`id-token: write`、`discussions: write` 等；也不需要任何 PAT 或第三方 secret。顶层 `permissions` 是显式声明，避免继承仓库/org 默认的高权限 token。

`pull-requests: write` 的三道闸门（见工作流 `comment` job 的 `if`）：

1. 仓库变量 `vars.PR_DOC_GUARD_COMMENT == 'true'`（默认未设置 ⇒ 不写）；
2. `github.event.pull_request.head.repo.full_name == github.repository`（仅同仓库 PR）；
3. `needs.doc-check` 结果为 `success` 或 `failure`（配合 `always()`，检查失败时仍能贴报告，但取消/跳过时不贴）。

若评论文件缺失，`actions/github-script` 会 `core.warning` 后直接返回，不会抛错刷屏。

## 2. 如何只读运行

默认配置就是只读：顶层 `permissions: contents: read`，`comment` job 因变量未设置而跳过；Action 本身只生成 `out/result.json` 与 `out/comment.md`，由 `actions/upload-artifact@v4` 上传供人工查看或手工粘贴，**不自动写 PR**。

可进一步收紧：

- 删除整个 `comment` job，则 workflow 在任何情况下都只有 `contents: read`；
- `fail-on: never` 让检查只报告、不阻塞合并（`error` / `warning` / `any` 会按严重度返回非零退出码）；
- `actions/checkout` 已设 `persist-credentials: false`，工作区不保留带写权限的 git 凭据；
- 若改用已发布的 Action，用固定 commit SHA 引用，而不是可变 tag；本示例的 `uses: ./` 只适用于 Action 与工作流同仓库。

## 3. fork PR 的安全注意事项

- **只用 `pull_request`，不要用 `pull_request_target` 去 checkout 和运行 fork 的代码。** `pull_request_target` 在基础仓库上下文中运行，可用带写权限的 token 和 secrets；一旦执行来自 fork 的脚本/Action 就等于把仓库写权限交给不可信代码。
- fork 发起的 `pull_request` 运行中，GitHub 给的 `GITHUB_TOKEN` 本身就是只读，且不会传入仓库 secrets；示例的 `comment` job 对 fork PR 直接跳过，不去尝试一个注定失败（或更糟：借高权限绕过限制）的写操作。
- **不要把 secrets 传进任何处理 PR 内容的步骤**：当前原型不需要 secret；将来接真实 API 时优先只用只读 `GITHUB_TOKEN`。确需 PAT 时，把它放在 secrets 中、只在可信 job 里通过 env 读取，绝不 echo、不写进 artifact、不传给 fork PR 触发的运行。不要靠 `pull_request_target` 绕过这条限制。
- PR 标题、正文、diff、文档内容都是**不可信数据**：不要拼进 shell 命令（`run: ... ${{ github.event.pull_request.title }}` 是注入面），传给脚本时用 env 或文件；生成的 `out/comment.md` 可能被回显到 PR，渲染端按普通文本处理，不要当 HTML/模板执行。
- artifact 只包含 `out/result.json` 与 `out/comment.md`（PR 内容与文档片段）；有仓库读权限的人可以下载，因此其中不得混入 token、cookie、内部凭据。
- 第三方 Action（`actions/checkout`、`upload-artifact`、`download-artifact`、`github-script`）在示例中用大版本 tag；生产环境建议固定 SHA，并随依赖更新复核权限需求。

## 4. 验证边界（本地实测，非真实 GitHub 运行）

- 本地对 `.github/workflows/pr-doc-guard.yml` 做了 YAML 解析检查（离线环境无 `actionlint`，未做 GitHub Actions 语义校验）；
- 本地跑通原有 `tests/run-tests.js`（105 条断言），原始输出归档在 `out/ci-permissions-verification.txt`；
- **没有**在 GitHub 上实际触发 workflow、没有验证 token 在真实运行中的权限生效情况、没有泄露或索取任何 token。上线前应在真实仓库用一次同仓库 PR 与一次 fork PR 对照验证权限矩阵。

旧文件 `.github/workflows/example.yml` 是 Markdown 文档（代码块里是 YAML 示意），不是会被 Actions 读取的工作流；真实可用的示例以本目录下的 `pr-doc-guard.yml` 为准。
