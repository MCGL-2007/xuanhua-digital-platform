# 玄华数字国家平台

玄华数字国家平台 Android 原生客户端、Capacitor iOS 跨平台工程及配套 Supabase 服务端项目。

## 当前版本与构建

- Android applicationId：`org.xuanhua.digital`
- APK 版本名：`1.49.<构建编号>`
- versionCode：`100000 + 构建编号`
- 构建编号：`GITHUB_RUN_NUMBER * 1000 + GITHUB_RUN_ATTEMPT`
- Gradle 通过 `XH_BUILD_NUMBER` 接收 CI 构建编号。
- Android Release 工作流目前仅允许手动触发；完成新仓库 Secrets 配置后再执行正式签名构建。

## 2026-12-12 开发整合

- 更新国家门户首页、账户、公民服务、社区、政务工作区、文件、通知、导航与多语言模块。
- 新增钱包单笔调整金额数据库边界校验、官方身份申请与审核流程、在职官员政务任务访问控制。
- 新增 Capacitor 9.1.1 跨平台工程、iOS 原生文件/备份桥接、iOS 模拟器构建工作流和 Codemagic Android/iOS 测试构建配置。
- Android 正式签名工作流仅手动触发；Codemagic 使用临时测试签名，不替代现有正式签名证书。

## 项目结构

- `app/`：Android 原生应用与内置前端资源
- `supabase/`：数据库迁移、配置及 Edge Functions
- `docs/`：架构与迁移说明
- `scripts/`、`tests/`：项目检查与自动化测试

## 安全说明

- 本仓库不包含 Android 签名密钥、私钥、访问令牌或服务端密钥。
- Android 签名材料必须保存在 GitHub Actions Secrets 中，不得提交到仓库。
- Release 构建需要在本仓库单独配置 `XUANHUA_SIGNING_BUNDLE` 和 `SUPABASE_SERVICE_ROLE_KEY` 两项 Actions Secrets；旧仓库的 Secrets 不会自动复制。
- Supabase Service Role Key 仅允许保存在受保护的服务端环境变量中；客户端只能使用 anon/publishable key。
- 未完成新仓库 Secrets 配置前，不要手动运行 Android Release 工作流。

## 开发说明

本项目使用 Android Gradle 构建。数据库迁移文件位于 `supabase/migrations/`。部署前应先审查迁移内容，并在独立测试环境验证权限策略与账户流程。
