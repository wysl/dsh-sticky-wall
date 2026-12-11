# 发布流程（维护者）

这个包用 **npm Trusted Publishing（OIDC）** 发布，仓库里不保存 `NPM_TOKEN`。
发布工作流：`.github/workflows/publish.yml`（文件名必须保持 `publish.yml`，npm 的 Trusted Publisher 配置按文件名匹配）。

## 一次性准备（首次发布）

1. npm 账号需要有 `@wysl` scope 的发布权限，并确认 `@wysl/dsh-sticky-wall` 尚未被占用：

   ```bash
   npm whoami
   npm view @wysl/dsh-sticky-wall version   # 首次应为 404
   ```

2. 在本机做第一次手动发布（这一步用 token，OIDC 还不能用）：

   ```bash
   npm login
   npm publish --access public
   ```

3. 打开 npmjs.com → 该包的 **Settings → Publishing access → Trusted Publisher**，
   添加 **GitHub Actions**，填写：

   | 字段 | 值 |
   | --- | --- |
   | Organization or user | `wysl` |
   | Repository | `dsh-sticky-wall` |
   | Workflow filename | `publish.yml` |
   | Environment | 留空（工作流没有使用 environment） |

4. 保存后，**不要**再创建 `NPM_TOKEN` secret；之后每次发布都用 GitHub 的 OIDC 临时凭证。
   如果第 2 步用了 automation token，建议在 npm 里撤销它。

## 日常发布

1. 更新 `package.json` 的 `version`（SemVer），同步 `CHANGELOG.md`。
2. 提交并推送 `main`。
3. 三选一触发发布：
   - **推送 Tag（推荐，纯 SSH 环境可用）**：`git tag v<version> && git push origin v<version>`（例如 `v0.2.1`），工作流会自动校验 tag 与 `package.json` 版本一致并暂存发布。
   - **GitHub Release**：基于 `v<version>` 发布 Release；若该版本已先由 tag 发布上线，工作流会自动检测并跳过重复发布。
   - **手动**：Actions → **Publish** → **Run workflow**（发布 `main` 上的当前版本）。
4. 工作流执行 `npm stage publish`（Trusted Publisher 权限为 **npm stage publish**）：
   版本先进入**暂存区**，到 npmjs.com 包页面用 **2FA 批准**后才真正上线；拒绝则删除。
5. 到 npm 包页面确认新版本与 **Provenance** 标识；GitHub Actions 运行记录里有完整日志。
   首次 OIDC 发布成功后，Trusted Publisher 的 **Pending validation** 会自动变为已验证。

## 注意

- 仓库必须是 **public**，否则 npm 无法校验 provenance 来源。
- 不要修改工作流文件名；改了要同步更新 npm 上的 Trusted Publisher 配置。
- 发布前工作流会跑语法检查和 `node test/selftest.mjs`，测试失败不会发布。
- 首次手动发布之后如果改了包名或 scope，需要重新配置 Trusted Publisher。
