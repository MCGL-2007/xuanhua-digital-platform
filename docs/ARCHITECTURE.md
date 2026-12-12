# 玄华数字国家平台：工程架构与升级路线

## 目标
在保留现有 Android 安装包、Supabase 数据、业务页面和国家资料的前提下，逐步建立可测试、可维护、可审计的工程体系。升级采用小步迁移：每一步独立构建、验证和回滚，不以一次性重写替代现有功能。

## 当前基线（2026-12-08）
- Android 容器：Java Activity + AndroidX WebView。
- 前端：本地 HTML/CSS，业务 JavaScript 主要集中在 app/src/main/assets/index.html。
- 后端：Supabase Auth、Postgres、RLS、Storage、Edge Functions。
- 数据库变更：supabase/migrations/ 版本化 SQL。
- 交付：GitHub Actions 构建固定签名 APK。
- 国家资料：宪法 JSON、国家机构图、国旗、国徽、总统旗作为应用资源保留。

## 目标分层
Android Host（生命周期、WebView、文件选择、分享、深链）
→ Presentation（页面、组件、导航、表单）
→ Application（用例、权限前置检查、输入校验、统一错误处理）
→ Domain（公民、机构、议会、选举、档案等业务模型）
→ Infrastructure（Supabase 适配器、Repository、本机缓存、日志）
→ Supabase（Postgres + RLS + Storage + Edge Functions）

## 建议技术选型
| 层 | 目标技术 | 采用原则 |
|---|---|---|
| Android 宿主 | 现有 Java + AndroidX WebKit；新原生功能可逐步用 Kotlin | 不为追新而重写稳定宿主 |
| 前端 | TypeScript + Vite，构建为本地静态资源 | APK 内必须打包产物；运行时不依赖 CDN |
| UI | 保留现有 CSS 设计体系，逐页组件化 | 不擅自改动国家视觉识别 |
| 数据访问 | 统一 API / Repository 层，逐步引入类型化 Supabase 客户端 | 页面不得散落重复请求逻辑 |
| 数据库 | PostgreSQL、SQL migrations、RLS、约束、索引 | 权限由数据库兜底 |
| 测试 | Node 原生测试起步；后续 Vitest、Playwright 与 Android 测试 | 先覆盖关键规则，再扩展端到端测试 |
| 质量 | ESLint、Prettier、类型检查、CI 构建门禁 | 分阶段引入 |
| 交付 | GitHub Actions、固定签名、APK 校验、构建产物留档 | 未通过检查不得发布 |

## 关键工程规则
1. 页面只负责展示和交互；数据访问逐步迁入 Repository。
2. 业务域独立组织：auth、citizens、institutions、documents、parliament、elections、archive、notifications、files、admin。
3. 新增数据库对象必须包含 migration、RLS、索引评估和回滚说明；APK 不得包含 service_role 密钥。
4. 角色和机构权限必须由服务端/RLS再次校验；前端权限只改善交互。
5. 私有文件通过当前账户授权访问；国家象征公开展示与政务私有档案继续分桶。
6. NativeBridge 仅暴露必要白名单方法；限制调用来源、参数长度、文件大小和文件名。
7. 离线缓存明确标注数据时间和来源，不得伪装成最新云端数据。
8. 国家象征、宪法和机构资料为受保护资产；重构不得覆盖或重新生成正式资料。
9. 关键流程必须有自动化测试：登录/角色、公文发布、RLS边界、消息、文件访问、投票唯一性、选举重复投票。
10. 先做兼容层和测试，再迁移模块；每次迁移保留回退点。

## 已落地的安全基线（2026-12-08）
- WebView 禁止 file:// 来源脚本跨域访问、禁止混合内容、禁止脚本自动弹出窗口及多窗口。
- WebView 只允许受信任的 WebViewAssetLoader HTTPS 源在应用内加载；外部网页通过系统浏览器打开。
- 外部 Intent scheme 采用白名单，保留 HTTPS/HTTP、mailto、tel 及玄华认证回调 scheme。
- Node 工程检查会校验上述关键设置，防止后续修改时意外回退。

### NativeBridge 文件边界加固（待本轮 CI 验证）
- 导入文件打开/删除统一经过 canonical path 校验，限制文件必须直接位于应用私有 imports 目录；记录 ID 使用标准 UUID 格式校验。
- 本机导入文件数量限制为 200 个，并对 imports 目录实际文件总量设置 100MB 上限；按磁盘实际文件大小统计，避免通过异常元数据绕过配额。
- 备份导出内容限制为 20MB，避免异常大参数造成内存压力。
- 这属于文件边界与资源配额加固，不替代 WebMessageListener 来源隔离及完整 NativeBridge 权限审计。

### 尚未完成的安全事项
- Android 的 addJavascriptInterface 对 iframe 同样可见；必须进一步迁移至带 origin 规则的 WebMessageListener，或证明页面不存在可控 iframe，并增加专项测试。
- 逐项审查 NativeBridge 的参数、文件路径、大小、调用线程和数据访问授权。
- 检查仓库历史中的旧签名材料与当前发布密钥是否相同；不得在未确认已发布 APK 签名连续性的情况下轮换密钥。
- 完成 Supabase RLS/Storage policy 全表审计及 Android 设备端安全测试。

## 分阶段落地
### 阶段 A：工程质量底座（本次）
- 加入架构说明与工程约定。
- 增加无需第三方依赖的静态项目校验和自动化测试。
- 将项目校验纳入 APK 构建前置门禁。

### 阶段 B：前端模块化
- 引入固定版本 Node、TypeScript、Vite。
- 先迁移纯工具函数和数据模型，再迁移 Supabase API / Repository。
- 使用 Vite 将模块打包为本地资源，禁止 WebView 运行时从 CDN 加载模块。
- 分业务域迁移页面脚本；每迁移一域即增加单元测试。

### 阶段 C：数据与权限治理
- 对公开表、个人表、管理表逐表核对 RLS 与授权矩阵。
- 对 Storage 两个桶核对读写、删除、历史版本权限。
- 为关键关系补齐外键、唯一约束、检查约束和索引。
- 统一审计事件格式、错误码和服务端日志。

### 阶段 D：Android 安全与体验
- 审核 WebView 调试开关、混合内容、导航白名单、深链校验和 NativeBridge 暴露面。
- 为文件选择、导入、导出和分享增加边界测试。
- 逐步引入 Android 单元测试与设备端 smoke test。

### 阶段 E：发布治理
- 区分内部验证包与正式发布包。
- 固定工具链、依赖版本与构建环境。
- 对 APK 执行签名、完整性、版本号和依赖安全检查。
- 建立发布说明、回滚版本和数据库备份恢复演练。

## 当前状态声明
本次提交只建立工程规范和自动化校验底座，不宣称已经完成 TypeScript/Vite 迁移、全量 RLS 审计、Android 安全审计或真实设备端到端验收。上述工作必须在后续阶段逐项完成并提供证据。
