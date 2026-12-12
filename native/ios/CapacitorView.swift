import SwiftUI
import UIKit
import UniformTypeIdentifiers
import Capacitor

/// Capacitor 9 本地桥接入口。所有本机文件操作都在应用沙盒内完成。
class XuanhuaBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(XuanhuaNativePlugin())
    }
}

@objc(XuanhuaNativePlugin)
public class XuanhuaNativePlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    public let identifier = "XuanhuaNativePlugin"
    public let jsName = "XuanhuaNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pickFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listImportedFiles", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openImportedFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deleteImportedFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pickBackup", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "exportBackup", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveCloudFile", returnType: CAPPluginReturnPromise)
    ]

    private let indexKey = "xh.ios.importedFiles.v1"
    private let maxFileBytes = 20 * 1024 * 1024
    private let maxCloudBytes = 8 * 1024 * 1024
    private let maxFileCount = 200
    private let maxTotalBytes = 100 * 1024 * 1024
    private var pendingPickerCall: CAPPluginCall?
    private var pickerMode = "file"

    private var importsDirectory: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("XuanhuaImports", isDirectory: true)
    }

    private func ensureDirectory() throws {
        try FileManager.default.createDirectory(at: importsDirectory, withIntermediateDirectories: true)
    }

    private func records() -> [[String: Any]] {
        let stored = UserDefaults.standard.array(forKey: indexKey) as? [[String: Any]] ?? []
        // 清理用户在系统“文件”中移除、或应用升级后已不存在的索引项，避免容量统计和列表出现幽灵文件。
        let valid = stored.filter { item in
            guard let path = item["path"] as? String,
                  !path.isEmpty, !path.contains("/"), !path.contains("..") else { return false }
            return FileManager.default.fileExists(atPath: importsDirectory.appendingPathComponent(path).path)
        }
        if valid.count != stored.count { UserDefaults.standard.set(valid, forKey: indexKey) }
        return valid
    }

    private func saveRecords(_ value: [[String: Any]]) {
        UserDefaults.standard.set(value, forKey: indexKey)
    }

    private func totalBytes() -> Int {
        records().reduce(0) { $0 + (($1["size"] as? Int) ?? 0) }
    }

    private func safeName(_ raw: String) -> String {
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "._()- "))
        let cleaned = String(raw.unicodeScalars.map { allowed.contains($0) ? Character($0) : "_" })
        return String(cleaned.prefix(120)).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "imported-file" : String(cleaned.prefix(120))
    }

    private func mimeType(for url: URL) -> String {
        if let type = UTType(filenameExtension: url.pathExtension), let mime = type.preferredMIMEType { return mime }
        return "application/octet-stream"
    }

    private func store(data: Data, name: String, mime: String) throws -> [String: Any] {
        guard data.count <= maxFileBytes else { throw NSError(domain: "XuanhuaNative", code: 1, userInfo: [NSLocalizedDescriptionKey: "文件超过20MB限制"]) }
        var items = records()
        guard items.count < maxFileCount else { throw NSError(domain: "XuanhuaNative", code: 2, userInfo: [NSLocalizedDescriptionKey: "本机导入文件数量已达200个上限，请先清理旧文件"]) }
        guard data.count <= maxTotalBytes - totalBytes() else { throw NSError(domain: "XuanhuaNative", code: 3, userInfo: [NSLocalizedDescriptionKey: "本机导入文件总容量不能超过100MB，请先清理旧文件"]) }
        try ensureDirectory()
        let id = UUID().uuidString.lowercased()
        let filename = safeName(name)
        let storedName = id + "_" + filename
        let target = importsDirectory.appendingPathComponent(storedName)
        try data.write(to: target, options: .atomic)
        let item: [String: Any] = ["id": id, "name": filename, "mime": mime, "size": data.count, "path": storedName]
        items.append(item)
        saveRecords(items)
        return item
    }

    private func item(for id: String) -> [String: Any]? {
        records().first { ($0["id"] as? String) == id }
    }

    private func fileURL(for item: [String: Any]) throws -> URL {
        guard let path = item["path"] as? String, !path.isEmpty, !path.contains("/"), !path.contains("..") else {
            throw NSError(domain: "XuanhuaNative", code: 4, userInfo: [NSLocalizedDescriptionKey: "文件记录无效"])
        }
        let url = importsDirectory.appendingPathComponent(path)
        guard FileManager.default.fileExists(atPath: url.path) else {
            throw NSError(domain: "XuanhuaNative", code: 5, userInfo: [NSLocalizedDescriptionKey: "文件不存在或已被删除"])
        }
        return url
    }

    private func presentPicker(mode: String, call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.pendingPickerCall == nil, let presenter = self.bridge?.viewController else {
                call.reject("文件选择器当前正忙，请稍后重试")
                return
            }
            self.pendingPickerCall = call
            self.pickerMode = mode
            let types: [UTType] = mode == "backup" ? [.json] : [.item]
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: types, asCopy: true)
            picker.delegate = self
            picker.allowsMultipleSelection = false
            presenter.present(picker, animated: true)
        }
    }

    @objc public func pickFile(_ call: CAPPluginCall) { presentPicker(mode: "file", call: call) }
    @objc public func pickBackup(_ call: CAPPluginCall) { presentPicker(mode: "backup", call: call) }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let call = pendingPickerCall else { return }
        pendingPickerCall = nil
        guard let url = urls.first else { call.reject("没有选择文件"); return }
        let secured = url.startAccessingSecurityScopedResource()
        defer { if secured { url.stopAccessingSecurityScopedResource() } }
        do {
            // 先读取文件元数据做大小预检，避免对超限文件先整体读入内存。
            let fileSize = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
            guard fileSize <= maxFileBytes else {
                throw NSError(domain: "XuanhuaNative", code: 6, userInfo: [NSLocalizedDescriptionKey: "文件超过20MB限制"])
            }
            let data = try Data(contentsOf: url, options: [.mappedIfSafe])
            guard data.count <= maxFileBytes else {
                throw NSError(domain: "XuanhuaNative", code: 6, userInfo: [NSLocalizedDescriptionKey: "文件超过20MB限制"])
            }
            if pickerMode == "backup" {
                guard data.count <= maxFileBytes else { throw NSError(domain: "XuanhuaNative", code: 6, userInfo: [NSLocalizedDescriptionKey: "备份文件超过20MB限制"]) }
                guard let raw = String(data: data, encoding: .utf8) else { throw NSError(domain: "XuanhuaNative", code: 7, userInfo: [NSLocalizedDescriptionKey: "备份文件不是有效的UTF-8文本"]) }
                call.resolve(["raw": raw])
            } else {
                let item = try store(data: data, name: url.lastPathComponent, mime: mimeType(for: url))
                call.resolve(["ok": true, "name": item["name"] ?? "文件"])
            }
        } catch {
            call.reject(error.localizedDescription)
        }
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        let call = pendingPickerCall
        pendingPickerCall = nil
        call?.resolve(["cancelled": true])
    }

    @objc public func listImportedFiles(_ call: CAPPluginCall) {
        call.resolve(["value": records().map { item in
            ["id": item["id"] ?? "", "name": item["name"] ?? "", "mime": item["mime"] ?? "application/octet-stream", "size": item["size"] ?? 0]
        }])
    }

    @objc public func deleteImportedFile(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let item = item(for: id) else { call.reject("找不到要删除的文件"); return }
        do {
            let url = try fileURL(for: item)
            try FileManager.default.removeItem(at: url)
            saveRecords(records().filter { ($0["id"] as? String) != id })
            call.resolve(["deleted": true])
        } catch { call.reject(error.localizedDescription) }
    }

    private func presentShare(url: URL, call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let presenter = self.bridge?.viewController else { call.reject("无法打开系统分享面板"); return }
            let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            if let popover = sheet.popoverPresentationController {
                popover.sourceView = presenter.view
                popover.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 0, height: 0)
                popover.permittedArrowDirections = []
            }
            sheet.completionWithItemsHandler = { _, completed, _, error in
                if let error = error { call.reject(error.localizedDescription) }
                else { call.resolve(["completed": completed]) }
            }
            presenter.present(sheet, animated: true)
        }
    }

    @objc public func openImportedFile(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let item = item(for: id) else { call.reject("找不到要打开的文件"); return }
        do { presentShare(url: try fileURL(for: item), call: call) }
        catch { call.reject(error.localizedDescription) }
    }

    @objc public func exportBackup(_ call: CAPPluginCall) {
        guard let raw = call.getString("raw") else { call.reject("备份内容为空"); return }
        guard raw.utf8.count <= maxFileBytes else { call.reject("备份文件超过20MB安全限制"); return }
        do {
            try ensureDirectory()
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("xuanhua-backup-" + UUID().uuidString + ".json")
            try Data(raw.utf8).write(to: url, options: .atomic)
            presentShare(url: url, call: call)
        } catch { call.reject(error.localizedDescription) }
    }

    @objc public func saveCloudFile(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), let base64 = call.getString("base64") else { call.reject("云端文件参数不完整"); return }
        guard base64.utf8.count <= 12 * 1024 * 1024, let data = Data(base64Encoded: base64) else { call.reject("云端文件数据无效或超过8MB限制"); return }
        guard data.count <= maxCloudBytes else { call.reject("文件超过8MB安全限制"); return }
        let mime = call.getString("mime") ?? "application/octet-stream"
        do {
            let item = try store(data: data, name: name, mime: mime)
            try presentShare(url: fileURL(for: item), call: call)
        } catch { call.reject(error.localizedDescription) }
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        XuanhuaBridgeViewController()
    }
    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
