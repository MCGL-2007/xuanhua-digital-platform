# 玄华 iOS 原生桥接说明

## 当前实现

iOS 原生桥接位于 `native/ios/CapacitorView.swift`，通过 Capacitor 9 的 `CAPBridgedPlugin` 和 `registerPluginInstance` 注册，JavaScript 名称为 `XuanhuaNative`。CI 将该文件复制到生成的 iOS App target 后执行 Xcode 编译。

| JS 能力 | iOS 实现 | 说明 |
| --- | --- | --- |
| `pickFile()` | UIDocumentPickerViewController | 单文件导入到应用沙盒 |
| `listImportedFiles()` | UserDefaults 索引 + Application Support 文件目录 | 返回文件名、MIME、大小和内部 ID |
| `openImportedFile(id)` | UIActivityViewController | 系统分享/打开面板；不承诺每种格式都能在 App 内预览 |
| `deleteImportedFile(id)` | FileManager | 删除沙盒内对应文件和索引 |
| `pickBackup()` | UIDocumentPickerViewController | 选择 JSON 备份并返回 UTF-8 内容 |
| `exportBackup(raw)` | 临时 JSON 文件 + UIActivityViewController | 用户可在系统分享面板保存到“文件”等位置 |
| `saveCloudFile(name,mime,base64)` | Base64 解码、沙盒保存、系统分享面板 | 当前单文件上限 8 MB |

## 本机文件限制

- 单个普通导入文件不超过 20 MB。
- 最多保留 200 个导入文件。
- 导入文件总容量不超过 100 MB。
- 云端文件保存到本机的单文件上限为 8 MB。
- 文件名经过清理，文件 ID 使用随机 UUID；访问文件时校验内部路径，避免目录穿越。
- 文件导入先读取系统文件元数据检查大小，再读取内容；超限文件不会先整体载入内存。
- 读取文件列表时自动清理已经不存在的索引项，避免显示幽灵文件或错误占用容量。
- 文件内容保存在应用沙盒 Application Support 目录，不会自动上传云端。

## 重要边界

- 模拟器构建成功只证明 Swift 代码通过 Xcode 编译，不等于已经在模拟器内完成 UI/文件操作验收。
- 当前 CI 产物为未签名的 iOS Simulator 构建文件，不是可安装到普通 iPhone 的 IPA。
- 真机权限、系统文件提供商、分享扩展、后台行为和数据迁移仍需真机验收。
- iOS 不使用 Android APK 应用内更新流程；正式分发和更新应通过 TestFlight / App Store。
- Android 继续使用现有 NativeBridge；该 iOS 插件不会替换 Android 原生实现。

## 下一轮验收清单

1. 在 iOS 模拟器启动应用，确认 Capacitor 能发现 `XuanhuaNative` 插件。
2. 导入 PDF、图片、文本和 JSON 文件，检查列表、大小和 MIME。
3. 打开/分享文件、取消分享、删除文件，检查 UI 状态与文件索引一致。
4. 导入有效备份、无效 JSON、超限备份，确认只有有效备份能恢复。
5. 导出备份并保存到 Files，再重新导入验证往返一致性。
6. 下载 8 MB 以内云端文件并保存；验证超限文件被明确拒绝。
7. 在真实 iPhone 上重复上述关键用例，并检查不同 iOS 版本和文件提供商。
8. 完成签名、隐私清单、权限说明和 TestFlight 分发设置后，才考虑发布。

## 当前验证记录

- Capacitor 9.1.1 / Node.js 24。
- 最新已完成模拟器构建：`48920943182`，Xcode 显示 `BUILD SUCCEEDED`。
- 同一提交的自动化项目检查：60 项通过。
- 后续已增加 iOS 原生桥接静态回归检查；对应最新 CI 正在运行。
- 尚未完成 iOS Simulator 交互验收或真实 iPhone 验收。
