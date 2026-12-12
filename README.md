# 玄华数字国家平台

玄华数字国家平台 Android 客户端及配套服务端项目。

## 项目结构

- `app/`：Android 原生应用与内置前端资源
- `supabase/`：数据库迁移、配置及 Edge Functions
- `docs/`：架构与迁移说明
- `scripts/`、`tests/`：项目检查与自动化测试

## 安全说明

- 本仓库不包含 Android 签名密钥、私钥、访问令牌或服务端密钥。
- Android 签名材料必须保存在 GitHub Actions Secrets 中，不得提交到仓库。
- Supabase Service Role Key 仅允许保存在受保护的服务端环境变量中；客户端只能使用 anon/publishable key。
- 新仓库的构建工作流需在重新配置 Secrets 并完成验证后启用。

## 开发说明

本项目使用 Android Gradle 构建。数据库迁移文件位于 `supabase/migrations/`。部署前应先审查迁移内容，并在独立测试环境验证权限策略与账户流程。
