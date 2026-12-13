# dsh-skills-sh-manager

DeepSeek Harness (DSH) 技能管理插件：无需修改 DSH 源代码，在 DSH WebUI 设置界面提供独立入口，仅通过 <https://www.skills.sh/> 搜索、浏览、安装、检查更新、安全更新与卸载本机 DSH 技能。

## 一键安装

在已安装 `dsh` CLI 的环境中，复制执行以下命令即可直接从 GitHub 仓库安装到 Web profile：

```sh
dsh plugin --profile web add github:Splash-savage/dsh-skills-sh-manager
```

重启或启动 DSH WebUI 后，打开 **设置 → Skills.sh 技能管理** 即可使用。

> **为什么无需额外构建权限？** 本仓库同步提交了与 `src/` 一致的预构建产物 `lib/index.js`（Host ESM）与 `lib/client.js`（DSH `window.__ModuleLoader__` 懒加载 CJS 工厂），同时在 `package.json` 声明了 `dsh.bundle.patch` 与 `engines.dsh: ">=0.2.0 <0.4.0-0"`，兼容最新公开版 DSH `0.2.x` 与 `0.3.x`。

---

## 核心功能

1. **关键词搜索 Skills.sh 技能**：调用 `https://www.skills.sh/api/search`，并从 `https://www.skills.sh/` 补全技能简介。
2. **完整信息展示**：每个搜索卡片展示 **技能名称、简介、来源（`owner/repo`）、安装量（格式化展示）与可点击的 Skills.sh 页面链接**。
3. **安装与 DSH 自动发现**：从 `https://www.skills.sh/api/download/<owner>/<repo>/<skillId>` 下载快照并原子写入 `<DSH_HOME>/skills/<localName>/SKILL.md`（及附属资源），自动校验并保障 `SKILL.md` frontmatter 符合 DSH `@deepseek-ai/dsh-skill-filesystem` 规范，同时探测 DSH 实时注册表汇报发现状态。
4. **受管技能列表**：在「已安装技能」标签页展示由本插件管理的本机技能、DSH 发现状态、版本哈希、文件数与来源状态。
5. **检查更新与带回滚的原子更新**：支持单个或全部检查更新，基于 Skills.sh 内容哈希（`skills-sh-tree-v2`）准确识别 **最新 / 有更新 / 来源失效（HTTP 404/410）/ 检查失败**；更新过程先在 DSH 技能目录内部暂存并备份旧版，失败自动回滚保留原版本。
6. **卸载受管技能**：从 DSH 技能目录与受管清单中安全删除，拒绝操作非插件受管目录。
7. **确认门禁与完整异常态**：
   - **覆盖安装（重复安装 / 同名目录冲突）、单个更新、批量更新、卸载** 均在执行前弹出明确确认框（API 层同样对覆盖安装要求显式 `overwrite: true`，否则返回 `409 ALREADY_EXISTS`）。
   - 完整覆盖 **加载中、空结果、网络失败/超时（含重试）、重复安装冲突、更新失败回滚、来源失效**。

---

## 安全与架构设计

```mermaid
flowchart LR
  UI["DSH WebUI Settings<br/>settings.section (lib/client.js)"]
  Conn["DSH Connection Trust Fence<br/>/api/skills-sh-manager/*"]
  Svc["SkillManagerService<br/>(lib/index.js)"]
  Guard["PathGuard<br/>Strictly inside &lt;DSH_HOME&gt;/skills"]
  Store["ManagedManifestStore<br/>.skills-sh-manager.json"]
  SkillsSh["https://www.skills.sh/<br/>/api/search &amp; /api/download"]

  UI -- "same-origin Cookie" --> Conn
  Conn --> Svc
  Svc --> Guard
  Svc --> Store
  Svc -- "HTTPS only (sole source)" --> SkillsSh
```

### 关键约束保障

- **唯一在线数据源（[ADR-0001](docs/adr/0001-skills-sh-sole-online-source.md)）**：代码强制校验请求源必须为 `https://www.skills.sh/`（`assertAllowedSkillsShBaseUrl`），不调用 GitHub API，不执行 `git clone`。
- **DSH 技能目录路径边界（[ADR-0002](docs/adr/0002-dsh-skill-root-confinement.md)）**：
  - 受管清单 `.skills-sh-manager.json`、原子更新临时目录 `.skills-sh-staging/`、技能安装/更新/删除全部严格限制在 `<DSH_HOME>/skills`（默认 `~/.dsh/skills`）内。
  - `src/path-guard.ts` 拦截 `..`、绝对路径、Windows 盘符/反斜杠/保留设备名（`CON`/`NUL` 等）、空字节、`.git`/`.system` 保留目录以及符号链接/联接（symlink/junction）逃逸。
- **官方鉴权与无侵入集成（[ADR-0003](docs/adr/0003-connection-fetch-and-settings-section.md)）**：
  - 宿主路由全部通过 `ctx.connection.fetch.register()` 注册，自动继承 DSH 官方 `Host`/`Origin`、`sec-fetch-site` 与签名 Cookie 鉴权（同时兼容 Web 与 Desktop）。
  - 浏览器端通过 `settings.section` 与 `settings.section.icon` 插槽挂载独立设置页。

---

## 本地开发、构建与测试命令

```sh
# 安装依赖
npm install

# 1. 类型检查（TypeScript strict）
npm run typecheck

# 2. 双端构建（Host ESM lib/index.js + DSH Browser ModuleLoader lib/client.js + 类型声明）
npm run build

# 3. 自动化测试（Vitest：路径安全、安装/覆盖、更新/回滚/来源失效、卸载、路由与 WebUI 确认流）
npm test
```

### 测试覆盖范围（9 个测试套件，30 条用例）

| 测试文件 | 覆盖内容 |
| :--- | :--- |
| `src/path-guard.test.ts` | `DSH_HOME` 解析、非法目录名、兄弟目录前缀欺骗、快照路径穿越（zip-slip）、Windows 保留名、符号链接/联接逃逸拦截 |
| `src/managed-store.test.ts` | 受管清单在 DSH 技能目录内原子持久化、并发写入串行化、损坏 JSON 报错 |
| `src/frontmatter.test.ts` | YAML frontmatter 单行/多行块标量解析、DSH kebab-case 发现规范校验与自动补齐 |
| `src/skills-sh.test.ts` | 唯一数据源域名锁死、搜索与简介补全（`SKILL.md` + HTML meta 兜底）、空结果、网络失败、超时、HTTP 404 来源失效 |
| `src/skill-manager.test.ts` | 安装与 DSH 发现、重复安装 `409` 冲突与覆盖确认、4 种更新检查状态、更新失败自动回滚、恶意路径快照拦截、仅卸载受管技能 |
| `src/routes.test.ts` | 全部 7 条 `/api/skills-sh-manager/*` 路由、HTTP 状态码、preset 级 DSH 发现探测、插件卸载清理 |
| `src/client/SkillsManagerPanel.test.tsx` | `settings.section` 独立入口注册、搜索/空结果/网络失败重试、覆盖安装/更新/卸载确认弹窗门禁、来源失效展示 |
| `src/bundle-artifact.test.ts` | `package.json` DSH 清单校验、`lib/client.js` 真实加载验证（`window.__ModuleLoader__.load`） |
| `src/protocol.test.ts` | 插件标识与协议常量一致性校验 |

---

## 开发流程与工程文档

本项目按 [Matt Pocock Skills](https://github.com/mattpocock/skills) 规范配置并推进：

- Agent 与 Tracker 配置：[AGENTS.md](AGENTS.md)、[docs/agents/issue-tracker.md](docs/agents/issue-tracker.md)、[docs/agents/domain.md](docs/agents/domain.md)、[docs/agents/triage-labels.md](docs/agents/triage-labels.md)
- 领域术语表与架构决策：[GLOSSARY.md](GLOSSARY.md)、[docs/adr/](docs/adr/)
- 需求规格与纵向切片任务拆解：[docs/issues/00-spec.md](docs/issues/00-spec.md) 及 `docs/issues/01-*.md` ~ `06-*.md`
- PR 记录模板（含测试结果、AI 工具与模型、关键人工判断）：[docs/prs/pr-records.md](docs/prs/pr-records.md)
- 演示视频分镜脚本：[docs/demo-script.md](docs/demo-script.md)
- 一键发布到 GitHub 脚本（待本地 `gh auth login` 后可选执行）：[scripts/publish-to-github.ps1](scripts/publish-to-github.ps1)

## License

MIT
