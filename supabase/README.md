# Supabase 后端部署说明（v1）
本目录提供统一账户、权限、机构、公告法规、反馈、文件元数据和审计日志的数据库起始结构。

## 重要边界
- Android 应用当前连接的 Supabase 项目为 `xuanhua-digital-platform`（ref：`ibrqaasjhcqduyrucmpj`，区域 `us-west-1`，状态 `ACTIVE_HEALTHY`）。另一个名为“玄华数字政务平台”的 Supabase 项目尚未配置为当前 APK 的连接目标；不要将两者混用。
- 客户端不得内置 service_role key。Android 端只允许使用 Supabase Project URL + anon/publishable key。
- 唯一总管理员必须由部署者在 Supabase Auth 中创建首个用户，再在 SQL Editor 手动提升 profiles.role。公开注册永远只能创建 citizen。
- 管理员创建官员应通过受保护的 Edge Function/服务端接口调用 Admin API；不能由 Android 客户端直接写 role。
- 机构权限、内容权限必须由 RLS 负责，不能只依赖 UI 隐藏按钮。
- 当前应用已接入 Supabase Auth、Postgres REST 与 Storage；账户、机构、公告法规、会议、表决、选举演练和政务任务等表已部署并启用 RLS。具体业务仍须按多账户真实设备场景持续验收。
- 请在真实数据上线前审查并补齐所有机构的宪法依据和职权文本。

## 文件
- migrations/202612060001_initial_schema.sql：核心表、角色、权限函数与 RLS 策略
- institution_catalog_draft.txt：按现行项目资料整理的初始机构目录；已排除取消的全国最高委员会
- migrations/20261209035611_reconcile_official_institution_structure.sql：停用已取消机构、归档其专属旧选举记录，并规范旧会议类型

## 当前部署与后续验收
Android WebView 已配置当前项目 URL 与客户端 publishable/anon key，并通过 Supabase Auth、REST 与 Storage 访问云端数据；客户端不得包含 service_role key。数据库迁移历史以 Supabase 项目记录为准，仓库迁移文件应与已部署版本号保持一致。

仍需持续进行真实 Android 设备、多账户、断网恢复、文件上传下载及业务权限端到端验收；代码存在接口不等于每项业务已经完成设备级验收。
