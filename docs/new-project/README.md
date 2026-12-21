# Atrium 新项目设计文档（独立新项目，不修改 Plannotator）

> 本目录是一套完整的「新项目立项包」：产品定位、11 条产品线需求、总体架构、领域模型与协议、生态适配、多端体验、安全合规、商业化、路线图、验收测试与工程规范。
> 所有设计**参考 Plannotator 的设计思想与已有验证**，但新项目独立立项、独立代码库，不直接修改 Plannotator。

---

## 一、项目命名与根文件夹

### 推荐名称

| 项 | 建议值 | 说明 |
|---|---|---|
| 项目英文名 | **Atrium** | 意为「中庭 / 公共大厅」，隐喻人、Agent、团队共同停留与决策的空间；不绑死「代码审阅」，可覆盖内容审阅、审批、评测、教学等全部产品线 |
| 中文名 | **中庭** | 对外中文名「Atrium 中庭」，文档与界面可同时使用 |
| 根文件夹名 | **`atrium`** | 全小写、无连字符、跨平台安全；git 仓库名 `atrium` |
| npm scope | `@atrium/*` | `@atrium/core`、`@atrium/ui`、`@atrium/server` 等 |
| CLI 命令 | `atrium` | 本地守护进程、审阅、收件箱、分享、评测统一入口 |
| 数据目录 | `~/.atrium` | 可用 `ATRIUM_HOME` 覆盖；测试必须使用临时目录 |
| 本地 Hub 默认地址 | `http://127.0.0.1:7317` | 仅回环监听；端口可通过 `ATRIUM_HUB_PORT` 配置 |

### 备选名称（若需规避商标/域名冲突）

| 名称 | 根文件夹 | 含义 | 备注 |
|---|---|---|---|
| **Arbiter** | `arbiter` | 仲裁者、裁决者 | 更强调审批与决策，偏严肃 |
| **Quorum** | `quorum` | 法定人数、共识 | 强调多人/多 Agent 达成一致 |
| **Verity** | `verity` | 真实、校验 | 强调可信与验证 |
| **Loom** | `loom` | 织机 | 强调把多源信息编织在一起 |

> 定名前请自行完成：商标检索（中国商标网 / USPTO）、GitHub 组织与仓库名、npm scope、`.com/.cn/.ai` 域名核查。本文档以下统一使用 **Atrium** 与根目录 **`atrium`**。

### 产品族命名（对外可独立售卖、对内共用底座）

| 产品 | 对应产品线 | 一句话定位 |
|---|---|---|
| **Atrium Review** | P2/P10/P11 | 审阅 SDK 与本地审阅工作台：批注、代码/内容/实时页面/文档审阅 |
| **Atrium Inbox** | P4/P5 | 团队版 Agent 收件箱与手机遥控器：跨设备、IM 通知、问答与审批 |
| **Atrium Guard** | P6 | Human-in-the-loop 审批 API 与审计（平台化能力） |
| **Atrium Gate** | P3 | CI / 非代码变更审阅网关 |
| **Atrium Studio** | P2 | 可嵌入的审阅组件与 SDK（OEM/白标） |
| **Atrium Map** | P7 | 架构图即代码 + 架构漂移检测 |
| **Atrium Learn** | P8 | Guided Review 教学、新人导学与知识分发 |
| **Atrium Eval** | P9 | Prompt / Agent 输出评审与评测（PromptOps） |
| **Atrium Bridge** | P1 | 国内 Agent / IM / 模型 / 代码托管生态适配包 |

---

## 二、这套文档怎么读

| 文档 | 内容 | 主要读者 |
|---|---|---|
| [01-产品定位与需求规格.md](01-产品定位与需求规格.md) | 愿景、用户画像、产品矩阵、11 条产品线逐条需求（FR/NFR/验收/优先级） | 创始人、产品、全员 |
| [02-总体架构设计.md](02-总体架构设计.md) | 架构原则、系统上下文、容器图、运行时模型、模块划分、技术栈、存储与同步、部署形态 | 架构师、后端、客户端 |
| [03-领域模型与协议规范.md](03-领域模型与协议规范.md) | 领域实体、状态机、REST/SSE/MCP 协议、消息信封、离线 outbox、E2EE、版本化 | 后端、SDK、客户端 |
| [04-Agent与生态适配规范.md](04-Agent与生态适配规范.md) | Agent Adapter 接口、国内 Agent/IM/模型/代码托管/CI 适配清单与插件 SDK | 平台、适配器开发 |
| [05-多端体验与设计系统.md](05-多端体验与设计系统.md) | 桌面/Web/移动/IDE/CLI/TUI/浏览器扩展、UI SDK seam、设计令牌、i18n、无障碍 | 前端、设计 |
| [06-安全合规与部署商业化.md](06-安全合规与部署商业化.md) | 威胁模型、安全基线、PIPL/等保/生成式 AI 合规、部署拓扑、版本与定价 | 安全、运维、商业化 |
| [07-实施路线图与验收测试.md](07-实施路线图与验收测试.md) | 里程碑 M0–M6、退出标准、测试策略、性能 SLO、验收清单、风险登记 | 全员 |
| [08-工程结构与开发规范.md](08-工程结构与开发规范.md) | monorepo 目录树、包边界、构建顺序、配置、迁移、日志、发布、编码约定 | 工程全员 |
| [09-Plannotator借鉴对照与迁移清单.md](09-Plannotator借鉴对照与迁移清单.md) | Plannotator 模块对照、借鉴/不借鉴清单、许可证注意、踩坑教训 | 架构师、全员 |

> 建议阅读顺序：01 → 02 → 03 → 其余按角色取用。首次立项可只读 01、02、07 三篇。

---

## 三、设计摘要（先看结论）

### 1. 新项目的本质

Atrium 是一个 **本地优先（local-first）、隐私优先的人机协作与审阅平台**：

- **一个本地 Hub 守护进程**（`atrium hub`）运行在用户机器上，管理审阅会话、Agent 连接、收件箱、审批、调度、架构图、评测任务与所有本地数据。
- **一个可嵌入的审阅 SDK**（`@atrium/core` + `@atrium/ui` + `@atrium/reviewer`），任何宿主应用可通过 `configureAtriumUI()` 接入自己的后端，复用同一套批注/对比/评论体验。
- **一个事件驱动的工作流层**（Inbox / Thread / Question / Approval / Ship / Routine / Super Thread / Swarm / Spaces），让 Agent 可以异步向人提问、等回复、被唤醒，而不阻塞会话。
- **一个可选的云端中继与团队服务**（Relay / API / Share / Notify / Billing），全程端到端加密：服务器只看到密文与路由元数据，看不到内容。
- **N 个生态适配器**（Agent 宿主、IM、模型、代码托管、CI），全部走统一 Adapter 接口与一致性测试。

### 2. 技术选型一句话版

| 层 | 选型 |
|---|---|
| 语言 | TypeScript 严格模式，ESM |
| 运行时 | Bun（本地 Hub / CLI / 测试 / 打包）；Node 22+ 兼容发布物；Cloudflare Workers 或 Bun + PostgreSQL（云服务） |
| 前端 | React 19 + Vite + Tailwind CSS v4 + Base UI + motion + lucide-react |
| 编辑器/渲染 | CodeMirror 6、marked + DOMPurify、Shiki、Mermaid、KaTeX |
| 桌面 | Tauri 2（Rust 壳 + Bun sidecar），Win/macOS/Linux |
| 移动 | Expo（React Native），iOS/Android |
| 本地存储 | SQLite（`bun:sqlite`，WAL）+ 追加式 JSONL 事件日志 + 文件目录（0600） |
| 云端存储 | PostgreSQL 16 + Redis + S3 兼容对象存储（R2/OSS） |
| 协议 | REST `/api/v1` + SSE + WebSocket（Relay）+ MCP（stdio / Streamable HTTP） |
| 校验/契约 | zod + 版本化 JSON Schema + 生成的 OpenAPI/TS 客户端 |
| 可观测 | OpenTelemetry、结构化日志、默认关闭的匿名遥测 |

### 3. 11 条产品线 → 里程碑映射

| 产品线 | 里程碑 | 优先级 |
|---|---|---|
| P1 国内生态适配包 | M2 | P0 |
| P2 审阅 SDK / 嵌入式组件 | M1 | P0 |
| P3 CI / 非代码变更审阅网关 | M4 | P1 |
| P4 团队版 Inbox / 审批中继 | M3 | P0 |
| P5 手机端 Agent 遥控器 | M3 | P1 |
| P6 HITL / 审批 API 平台 | M3（内核）→ M6（商业化） | P1 |
| P7 架构图即代码 + 漂移检测 | M4 | P2 |
| P8 Guided Review 教学/导学 | M5 | P2 |
| P9 Prompt / Agent 评测平台 | M4 | P1 |
| P10 Live App 走查 / AI QA | M5 | P1 |
| P11 内容协作审阅 | M5 | P1 |

### 4. 与 Plannotator 的关系

- **只借鉴设计，不直接拷贝整仓代码**；可直接参考的小型纯逻辑（如批注锚点算法、diff 解析、guide 格式）在保留 MIT/Apache 版权声明的前提下按需移植，并做归属记录。
- 新项目补齐 Plannotator 明确没有做的部分：多租户云端、计费、原生移动端、IM 网关、国内 Agent 生态、内容协作、评测、CI 网关、企业 SSO/审计。
- 详见 [09-Plannotator借鉴对照与迁移清单.md](09-Plannotator借鉴对照与迁移清单.md)。

---

## 四、术语约定

| 术语 | 含义 |
|---|---|
| **Hub** | 每台机器上的本地守护进程，所有本地能力的唯一入口 |
| **Door** | Hub 对外（Tailnet / 隧道 / 中继）暴露的受控接口集合，带设备授权 |
| **Thread** | 人与 Agent（们）围绕一件事的会话线程，Inbox 的基本单位 |
| **Review** | 一次审阅会话（计划 / 代码 / 内容 / 实时页面 / CI / 架构图） |
| **Annotation** | 针对文档片段或代码范围的批注（含评论、建议、问题） |
| **Question** | Agent 向人提出的结构化问题（选项 / 自由文本 / 附件） |
| **Approval** | 需要明确决策与审计记录的审批请求（可多人、可法定人数） |
| **Guide** | 把大变更/大文档拆成章节的「引导式审阅」结构 |
| **Space** | 用事件溯源（Event Sourcing）维护的协作空间与计划状态 |
| **Relay** | 端到端加密的云端存储转发服务，连接多台设备与团队 |
| **Capability** | 功能/实验能力开关，按机器、按组织、按版本下发 |
| **Seam** | `@atrium/ui` 暴露给宿主的后端替换点（`configureAtriumUI()`） |
| **Adapter** | Agent / IM / 模型 / 代码托管 / CI 的适配器，统一接口与一致性测试 |
