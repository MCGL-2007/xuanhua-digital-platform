# iOS / Cross-platform Foundation Audit

Date: 2026-12-12
Base commit: 0157497559deb6079f46728359c906771aed2e98

## Current verified project shape

- The production Android app is a native Android application using a WebView.
- Web assets live in `app/src/main/assets/`; the entry page is `index.html`.
- Front-end behavior is split across plain JavaScript modules in `app/src/main/assets/js/` and CSS files in the assets directory.
- Android host code lives in `app/src/main/java/org/xuanhua/digital/`.
- The existing backend is Supabase; its data model and RLS policies must remain the shared backend for both mobile platforms.
- There is no root `package.json`, Capacitor configuration, or iOS project in the current repository tree.
- Existing GitHub Actions workflows build Android on `ubuntu-latest` and run Node-based project checks. No macOS/iOS workflow is present.

## Android-native bridge inventory

The existing JavaScript interface is registered as `NativeBridge` and currently exposes:

| Method | Existing responsibility | iOS implementation direction |
|---|---|---|
| `getAppVersion()` | Read installed Android app version | Capacitor App plugin / native adapter |
| `startApkUpdate(url, sha, version)` | Download Android APK update | Android-only capability; iOS uses App Store/TestFlight distribution |
| `getApkUpdateStatus()` | Read APK download and SHA-256 verification status | Android-only capability |
| `installDownloadedApk()` | Open Android package installer | Android-only capability |
| `pickFile()` | Open Android document picker | Capacitor Filesystem / native document picker |
| `pickBackup()` | Select local JSON backup | Capacitor Filesystem / native document picker |
| `listImportedFiles()` | List Android-private imported files | Shared app-facing API backed by platform storage |
| `deleteImportedFile(id)` | Delete imported Android-private file | Shared app-facing API backed by platform storage |
| `openImportedFile(id)` | Open/share imported file via Android intents | Capacitor Share / Filesystem / native preview |
| `saveCloudFile(name,mime,base64)` | Persist downloaded cloud file locally and open/share | Shared app-facing API backed by platform storage and share sheet |
| `exportBackup(raw)` | Write and share local JSON backup | Capacitor Filesystem + Share |

Note: the table lists the JavaScript interface methods observed in `NativeBridge.java`; it is not a claim that every native flow has passed device-level acceptance.

## Current direct front-end dependencies

- `app-updater.js` calls the Android APK update methods directly.
- `files.js` calls native file import, listing, opening, and deletion methods.
- `storage.js` calls `saveCloudFile` after a cloud-file download.
- `accounts.js` calls native backup import/export methods.
- `navigation.js` reads the local imported-file count through the Android bridge.

These direct calls must be moved behind one platform adapter before a second native runtime is introduced. Existing Android behavior must remain supported during the migration.

## Migration constraints

1. Do not replace or delete the current Android host while the Capacitor implementation is unverified.
2. Keep the current Android application ID, signing identity, Supabase project, database schema, RLS rules, national-symbol assets, and user data intact.
3. Preserve Android APK update behavior. Do not expose APK installation actions on iOS.
4. On iOS, application binary updates must use Apple's distribution mechanisms; only compatible web content/configuration can be updated remotely.
5. Keep platform-specific file storage, file selection, sharing, deep links, and lifecycle behavior behind a stable JavaScript interface.
6. Do not call an iOS build successful until a macOS runner has produced the expected Xcode build output. Do not call a signed IPA distributable until signing and device/TestFlight validation are complete.

## Staged implementation plan

### Stage 1 — Inventory and safety baseline
- Record all Android bridge methods and all JavaScript call sites.
- Add regression tests for platform-adapter contracts.
- Preserve the existing Android build as the baseline.

### Stage 2 — Platform adapter
- Add a single front-end platform service with explicit capability detection.
- Route file, backup, share, version, and update calls through it.
- Keep a legacy Android adapter so the current APK continues to work.
- Provide safe, explicit unsupported-capability responses instead of silent no-ops.

### Stage 3 — Capacitor shell
- Add an isolated Capacitor workspace rather than overwriting the current Android project.
- Point its web asset directory at the existing app assets or a reproducible staging copy.
- Add native plugins only for capabilities actually used by the app.
- Generate the iOS project and a separate Capacitor Android project for comparison and validation.

### Stage 4 — macOS CI and device acceptance
- Add a macOS workflow for dependency installation, Capacitor sync, and simulator build.
- Add signing only when the required Apple credentials are explicitly configured.
- Test login, role permissions, citizen card, wallet, cloud files, backup/restore, deep links, language switching, and key navigation on real devices.

## Acceptance gates

- Existing Android workflow remains green.
- Front-end business modules no longer call `NativeBridge` directly after the adapter migration.
- Adapter tests cover Android legacy, Capacitor, and unsupported environments.
- iOS simulator build succeeds on macOS CI.
- Core workflows pass on a real iPhone before claiming feature parity.
- No production data, signing material, or secrets are committed to the repository.
