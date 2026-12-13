package org.xuanhua.digital;

import android.app.Activity;
import android.app.DownloadManager;
import android.os.Environment;
import android.os.Build;
import android.util.Log;
import android.webkit.RenderProcessGoneDetail;
import android.widget.TextView;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import androidx.annotation.NonNull;
import androidx.webkit.WebViewAssetLoader;
import android.webkit.WebSettings;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.database.Cursor;
import android.provider.OpenableColumns;
import androidx.core.content.FileProvider;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.util.UUID;
import java.security.MessageDigest;

public class MainActivity extends Activity {
    static final int PICK_FILE=41, PICK_BACKUP=42, PICK_WEB_FILE=43;
    static final int MAX_IMPORTED_FILES=200;
    static final long MAX_IMPORTED_STORAGE_BYTES=100L*1024L*1024L;
    private ValueCallback<Uri[]> pendingFileChooser;
    WebView webView;
    private Uri pendingAuthUri;
    private boolean pageReady=false;
    File importDir;
    private WebViewAssetLoader assetLoader;

    private File diagnosticsFile;
    private static final long MAX_DIAGNOSTIC_BYTES = 512L * 1024L;
    private void installCrashHandler(){
        final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            StringWriter trace = new StringWriter();
            error.printStackTrace(new PrintWriter(trace));
            logDiagnostic("JAVA_UNCAUGHT", "thread=" + thread.getName() + "\n" + trace);
            if (previous != null) previous.uncaughtException(thread, error);
        });
    }
    public synchronized void logDiagnostic(String event, String detail){
        try {
            if (diagnosticsFile == null) diagnosticsFile = new File(getFilesDir(), "xuanhua-diagnostics.log");
            if (diagnosticsFile.exists() && diagnosticsFile.length() > MAX_DIAGNOSTIC_BYTES) {
                File previous = new File(getFilesDir(), "xuanhua-diagnostics.previous.log");
                if (previous.exists()) previous.delete();
                diagnosticsFile.renameTo(previous);
            }
            String safe = detail == null ? "" : detail;
            safe = safe.replaceAll("(?i)(access_token|refresh_token|password|apikey|api_key|authorization)(\\s*[:=]\\s*)[^\\s,;]+", "$1$2[REDACTED]");
            safe = safe.replaceAll("(?i)bearer\\s+[^\\s]+", "Bearer [REDACTED]");
            safe = safe.replaceAll("\\beyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}\\b", "[JWT REDACTED]");
            safe = safe.replaceAll("(?i)[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}", "[EMAIL REDACTED]");
            if (safe.length() > 6000) safe = safe.substring(0, 6000) + " [TRUNCATED]";
            Runtime runtime = Runtime.getRuntime();
            long heapUsedMb = (runtime.totalMemory() - runtime.freeMemory()) / (1024L * 1024L);
            long heapFreeMb = runtime.freeMemory() / (1024L * 1024L);
            long heapMaxMb = runtime.maxMemory() / (1024L * 1024L);
            long availableRamMb = -1L;
            boolean systemLowMemory = false;
            try {
                android.app.ActivityManager manager = (android.app.ActivityManager)getSystemService(ACTIVITY_SERVICE);
                if (manager != null) {
                    android.app.ActivityManager.MemoryInfo memoryInfo = new android.app.ActivityManager.MemoryInfo();
                    manager.getMemoryInfo(memoryInfo);
                    availableRamMb = memoryInfo.availMem / (1024L * 1024L);
                    systemLowMemory = memoryInfo.lowMemory;
                }
            } catch (Exception ignored) {}
            String safeEvent = event == null ? "UNKNOWN" : event.replaceAll("[^A-Za-z0-9_]", "_");
            String line = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSSZ", java.util.Locale.ROOT).format(new java.util.Date())
                + " | " + safeEvent + " | heapUsedMb=" + heapUsedMb + ", heapFreeMb=" + heapFreeMb + ", heapMaxMb=" + heapMaxMb
                + ", availableRamMb=" + availableRamMb + ", systemLowMemory=" + systemLowMemory
                + " | " + safe.replace("\r", "").replace("\n", " ⏎ ") + "\n";
            try (FileOutputStream out = new FileOutputStream(diagnosticsFile, true)) {
                out.write(line.getBytes("UTF-8"));
            }
        } catch (Exception e) { Log.e("XuanhuaDiagnostics", "Unable to write diagnostic record", e); }
    }
    private void recordHistoricalProcessExits(){
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return;
        try {
            android.app.ActivityManager manager =
                (android.app.ActivityManager)getSystemService(ACTIVITY_SERVICE);
            if (manager == null) return;
            long lastRecorded = getPreferences(0).getLong("xh_last_exit_reason_timestamp", 0L);
            long newestRecorded = lastRecorded;
            java.util.List<android.app.ApplicationExitInfo> exits =
                manager.getHistoricalProcessExitReasons(getPackageName(), 0, 10);
            for (android.app.ApplicationExitInfo exit : exits) {
                if (exit == null) continue;
                long timestamp = exit.getTimestamp();
                if (timestamp <= lastRecorded) continue;
                String reasonName;
                switch (exit.getReason()) {
                    case android.app.ApplicationExitInfo.REASON_ANR: reasonName = "ANR"; break;
                    case android.app.ApplicationExitInfo.REASON_CRASH: reasonName = "JAVA_CRASH"; break;
                    case android.app.ApplicationExitInfo.REASON_CRASH_NATIVE: reasonName = "NATIVE_CRASH"; break;
                    case android.app.ApplicationExitInfo.REASON_LOW_MEMORY: reasonName = "SYSTEM_LOW_MEMORY"; break;
                    case android.app.ApplicationExitInfo.REASON_SIGNALED: reasonName = "SIGNAL"; break;
                    case android.app.ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE: reasonName = "EXCESSIVE_RESOURCE"; break;
                    case android.app.ApplicationExitInfo.REASON_USER_REQUESTED: reasonName = "USER_REQUESTED"; break;
                    case android.app.ApplicationExitInfo.REASON_USER_STOPPED: reasonName = "USER_STOPPED"; break;
                    case android.app.ApplicationExitInfo.REASON_DEPENDENCY_DIED: reasonName = "DEPENDENCY_DIED"; break;
                    case android.app.ApplicationExitInfo.REASON_FREEZER: reasonName = "FREEZER"; break;
                    case android.app.ApplicationExitInfo.REASON_PACKAGE_STATE_CHANGE: reasonName = "PACKAGE_STATE_CHANGE"; break;
                    case android.app.ApplicationExitInfo.REASON_PACKAGE_UPDATED: reasonName = "PACKAGE_UPDATED"; break;
                    case android.app.ApplicationExitInfo.REASON_EXIT_SELF: reasonName = "EXIT_SELF"; break;
                    default: reasonName = "OTHER_" + exit.getReason(); break;
                }
                String detail = "timestamp=" + timestamp
                    + ", process=" + exit.getProcessName()
                    + ", exitedPid=" + exit.getPid()
                    + ", reason=" + reasonName
                    + ", rawReason=" + exit.getReason()
                    + ", status=" + exit.getStatus()
                    + ", importance=" + exit.getImportance()
                    + ", packageUid=" + exit.getPackageUid()
                    + ", definingUid=" + exit.getDefiningUid()
                    + ", pssKb=" + exit.getPss()
                    + ", rssKb=" + exit.getRss()
                    + ", description=" + exit.getDescription();
                logDiagnostic("PREVIOUS_PROCESS_EXIT", detail);
                if (timestamp > newestRecorded) newestRecorded = timestamp;
            }
            if (newestRecorded > lastRecorded) {
                getPreferences(0).edit()
                    .putLong("xh_last_exit_reason_timestamp", newestRecorded)
                    .apply();
            }
        } catch (Exception e) {
            logDiagnostic("EXIT_REASON_QUERY_FAILED", e.getClass().getSimpleName() + ": " + e.getMessage());
        }
    }
    public void exportDiagnosticReport(){
        try {
            logDiagnostic("REPORT_EXPORT", "User requested diagnostic export");
            File source = diagnosticsFile == null ? new File(getFilesDir(), "xuanhua-diagnostics.log") : diagnosticsFile;
            File targetDir = getExternalFilesDir(null);
            if (targetDir == null) throw new IOException("无法访问应用导出目录");
            File target = new File(targetDir, "xuanhua-diagnostics.txt");
            try (FileOutputStream out = new FileOutputStream(target)) {
                String header = "玄华数字国家平台故障诊断报告\n应用版本：" + getAppVersion()
                    + "\nAndroid：" + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")"
                    + "\n设备：" + Build.MANUFACTURER + " " + Build.MODEL + "\n\n";
                out.write(header.getBytes("UTF-8"));
                if (source.isFile()) try (InputStream in = new FileInputStream(source)) {
                    byte[] buffer = new byte[8192]; int count;
                    while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
                }
                File previous = new File(getFilesDir(), "xuanhua-diagnostics.previous.log");
                if (previous.isFile()) try (InputStream in = new FileInputStream(previous)) {
                    out.write("\n--- 较早记录 ---\n".getBytes("UTF-8"));
                    byte[] buffer = new byte[8192]; int count;
                    while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
                }
            }
            Uri reportUri = FileProvider.getUriForFile(this, getPackageName() + ".provider", target);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_STREAM, reportUri);
            send.putExtra(Intent.EXTRA_SUBJECT, "玄华 App 故障诊断报告");
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(android.content.ClipData.newUri(getContentResolver(), target.getName(), reportUri));
            startActivity(Intent.createChooser(send, "选择分享故障诊断报告"));
        } catch (Exception e) {
            android.widget.Toast.makeText(this, "导出诊断报告失败：" + (e.getMessage()==null?"未知错误":e.getMessage()), android.widget.Toast.LENGTH_LONG).show();
        }
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        installCrashHandler();
        recordHistoricalProcessExits();
        logDiagnostic("APP_CREATE", "process=" + android.os.Process.myPid() + ", processName=" + getApplicationInfo().processName + ", uid=" + android.os.Process.myUid() + ", version=" + getAppVersion());
        pendingAuthUri=getIntent()!=null?getIntent().getData():null;
        importDir=new File(getFilesDir(),"imports"); if(!importDir.exists()) importDir.mkdirs();
        assetLoader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();
        webView=new WebView(this); WebSettings s=webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        // The app is served through WebViewAssetLoader, never file://. Keep file-origin
        // privileges disabled and reject mixed-content downgrade paths.
        s.setAllowFileAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        webView.setWebViewClient(new androidx.webkit.WebViewClientCompat(){
            @Override public void onPageFinished(WebView view, String url){
                super.onPageFinished(view,url);
                pageReady=true;
                logDiagnostic("PAGE_FINISHED", url);
                // A successful page load clears the renderer recovery guard.
                getPreferences(0).edit()
                    .putInt("xh_renderer_recovery_count", 0)
                    .putLong("xh_renderer_recovery_time", 0L)
                    .apply();
                dispatchPendingAuthUri();
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail){
                boolean crashed = detail != null && detail.didCrash();
                int priority = detail == null ? -1 : detail.rendererPriorityAtExit();
                Log.e("XuanhuaWebView", "WebView renderer exited; crashed=" + crashed
                    + ", priority=" + priority);
                logDiagnostic("WEBVIEW_RENDERER_GONE", "crashed=" + crashed + ", priority=" + priority);
                pageReady = false;
                if (webView != null) {
                    webView = null;
                    view.destroy();
                }
                long now = System.currentTimeMillis();
                android.content.SharedPreferences prefs = getPreferences(0);
                long previous = prefs.getLong("xh_renderer_recovery_time", 0L);
                int attempts = now - previous > 120000L
                    ? 0 : prefs.getInt("xh_renderer_recovery_count", 0);
                attempts++;
                prefs.edit()
                    .putLong("xh_renderer_recovery_time", now)
                    .putInt("xh_renderer_recovery_count", attempts)
                    .apply();
                if (attempts == 1 && !isFinishing()) {
                    android.widget.Toast.makeText(MainActivity.this,
                        "页面渲染进程意外退出，正在尝试恢复玄华平台。",
                        android.widget.Toast.LENGTH_LONG).show();
                    recreate();
                } else {
                    TextView message = new TextView(MainActivity.this);
                    message.setText("玄华页面渲染进程连续异常退出。\n请返回桌面后重新打开应用；诊断记录已写入系统日志。");
                    message.setTextSize(16);
                    message.setPadding(40, 60, 40, 40);
                    message.setGravity(android.view.Gravity.CENTER);
                    setContentView(message);
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(@NonNull WebView view, @NonNull WebResourceRequest request){
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request){
                Uri uri=request.getUrl();
                boolean trustedAssetOrigin = "https".equals(uri.getScheme())
                    && WebViewAssetLoader.DEFAULT_DOMAIN.equals(uri.getHost())
                    && uri.getPort() == -1
                    && uri.getUserInfo() == null;
                if (trustedAssetOrigin) return false;

                // Never let the WebView navigate itself to arbitrary remote content.
                // External web pages are opened outside the privileged WebView.
                String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(java.util.Locale.ROOT);
                boolean allowedExternalScheme = "https".equals(scheme) || "http".equals(scheme)
                    || "mailto".equals(scheme) || "tel".equals(scheme)
                    || ("xuanhua".equals(scheme) && "auth".equals(uri.getHost()));
                if (allowedExternalScheme) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (Exception ignored) {}
                }
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params){
                if(pendingFileChooser!=null)pendingFileChooser.onReceiveValue(null);
                pendingFileChooser=callback;
                try{
                    Intent intent=params.createIntent();
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    intent.addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                    startActivityForResult(intent,PICK_WEB_FILE);
                    return true;
                }catch(Exception e){
                    pendingFileChooser=null;
                    callback.onReceiveValue(null);
                    android.widget.Toast.makeText(MainActivity.this,"无法打开文件选择器："+(e.getMessage()==null?"未知错误":e.getMessage()),android.widget.Toast.LENGTH_LONG).show();
                    return false;
                }
            }
        });
        webView.addJavascriptInterface(new NativeBridge(this),"NativeBridge"); setContentView(webView);
        webView.loadUrl("https://" + WebViewAssetLoader.DEFAULT_DOMAIN + "/assets/index.html");
    }
    @Override protected void onResume(){ super.onResume(); logDiagnostic("ACTIVITY_RESUME", ""); }
    @Override protected void onPause(){ logDiagnostic("ACTIVITY_PAUSE", ""); super.onPause(); }
    @Override public void onLowMemory(){ super.onLowMemory(); logDiagnostic("LOW_MEMORY", "onLowMemory callback"); }
    @Override public void onTrimMemory(int level){ super.onTrimMemory(level); logDiagnostic("TRIM_MEMORY", "level=" + level); }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        setIntent(intent);
        pendingAuthUri=intent!=null?intent.getData():null;
        dispatchPendingAuthUri();
    }
    private void dispatchPendingAuthUri(){
        if(!pageReady||pendingAuthUri==null||webView==null)return;
        Uri uri=pendingAuthUri;
        pendingAuthUri=null;
        String raw=uri.toString();
        webView.evaluateJavascript("if(window.handleAuthDeepLink){window.handleAuthDeepLink("+JSONObject.quote(raw)+");}",null);
    }
    private String fileName(Uri uri){
        String name="imported-file";
        try(Cursor c=getContentResolver().query(uri,null,null,null,null)){if(c!=null&&c.moveToFirst()){int i=c.getColumnIndex(OpenableColumns.DISPLAY_NAME);if(i>=0)name=c.getString(i);}}catch(Exception ignored){}
        return name.replaceAll("[^a-zA-Z0-9._()\\-\\u4e00-\\u9fa5]","_");
    }
    void pick(boolean backup){Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType(backup?"application/json":"*/*");startActivityForResult(i,backup?PICK_BACKUP:PICK_FILE);}
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==PICK_WEB_FILE){
            ValueCallback<Uri[]> callback=pendingFileChooser;
            pendingFileChooser=null;
            if(callback!=null){
                Uri[] selected=null;
                if(result==RESULT_OK&&data!=null){
                    if(data.getClipData()!=null){
                        int count=data.getClipData().getItemCount();selected=new Uri[count];
                        for(int i=0;i<count;i++)selected[i]=data.getClipData().getItemAt(i).getUri();
                    }else if(data.getData()!=null){selected=new Uri[]{data.getData()};}
                }
                callback.onReceiveValue(selected);
            }
            return;
        }
        if(result!=RESULT_OK||data==null||data.getData()==null)return;
        Uri uri=data.getData();
        try{
            if(request==PICK_FILE&&getFiles().length()>=MAX_IMPORTED_FILES)throw new IOException("本机导入文件数量已达200个上限，请先清理旧文件");
            byte[] bytes=readAll(uri,20*1024*1024);
            if(request==PICK_FILE && bytes.length > MAX_IMPORTED_STORAGE_BYTES - importedStorageBytes()) throw new IOException("本机导入文件总容量不能超过100MB，请先清理旧文件");
            if(request==PICK_BACKUP){
                String raw=new String(bytes,"UTF-8");
                String js="window.onNativeBackupImported("+JSONObject.quote(raw)+")";
                webView.evaluateJavascript(js,null);
            }else if(request==PICK_FILE){
                String name=fileName(uri);String mime=getContentResolver().getType(uri);
                if(mime==null)mime="application/octet-stream";
                String id=UUID.randomUUID().toString();File out=new File(importDir,id+"_"+name);
                try(FileOutputStream fos=new FileOutputStream(out)){fos.write(bytes);}
                JSONArray arr=getFiles();JSONObject item=new JSONObject();
                item.put("id",id);item.put("name",name);item.put("mime",mime);item.put("size",bytes.length);item.put("path",out.getName());arr.put(item);
                getPreferences(0).edit().putString("imports",arr.toString()).apply();
                webView.evaluateJavascript("window.onNativeFileImported(true,"+JSONObject.quote(name)+")",null);
            }
        }catch(Exception e){
            String msg=e.getMessage()==null?"读取失败":e.getMessage();
            webView.evaluateJavascript("window.onNativeFileImported(false,"+JSONObject.quote(msg)+")",null);
        }
    }
    private byte[] readAll(Uri uri,int max)throws Exception{try(InputStream in=getContentResolver().openInputStream(uri);ByteArrayOutputStream out=new ByteArrayOutputStream()){if(in==null)throw new IOException("无法读取文件");byte[] b=new byte[8192];int n,total=0;while((n=in.read(b))!=-1){total+=n;if(total>max)throw new IOException("文件超过20MB限制");out.write(b,0,n);}return out.toByteArray();}}
    JSONArray getFiles(){try{return new JSONArray(getPreferences(0).getString("imports","[]"));}catch(Exception e){return new JSONArray();}}
    long importedStorageBytes() throws IOException {
        File[] stored = importDir.listFiles();
        if (stored == null) throw new IOException("无法检查本机文件存储空间");
        long total = 0L;
        for (File file : stored) {
            if (!file.isFile()) continue;
            long size = file.length();
            if (size < 0 || size > MAX_IMPORTED_STORAGE_BYTES - total) return MAX_IMPORTED_STORAGE_BYTES;
            total += size;
        }
        return total;
    }
    File resolveImportedFile(JSONObject entry) throws IOException {
        if (entry == null) throw new IOException("文件记录无效");
        String id = entry.optString("id", "");
        String path = entry.optString("path", "");
        if (!id.matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}") || path.isEmpty()) throw new IOException("文件记录无效");
        File root = importDir.getCanonicalFile();
        File candidate = new File(root, path).getCanonicalFile();
        if (!root.equals(candidate.getParentFile()) || !candidate.isFile()) {
            throw new IOException("文件路径无效或文件已不存在");
        }
        return candidate;
    }

    private String resolvedMime(String name,String declared){
        if(declared!=null&&!declared.equals("application/octet-stream")&&!declared.equals("*/*")) return declared;
        String n=name.toLowerCase(java.util.Locale.ROOT);
        if(n.endsWith(".pdf"))return "application/pdf";
        if(n.endsWith(".doc"))return "application/msword";
        if(n.endsWith(".docx"))return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        if(n.endsWith(".xls"))return "application/vnd.ms-excel";
        if(n.endsWith(".xlsx"))return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        if(n.endsWith(".ppt"))return "application/vnd.ms-powerpoint";
        if(n.endsWith(".pptx"))return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
        if(n.endsWith(".txt")||n.endsWith(".md")||n.endsWith(".log"))return "text/plain";
        if(n.endsWith(".json"))return "application/json";
        if(n.endsWith(".png"))return "image/png";
        if(n.endsWith(".jpg")||n.endsWith(".jpeg"))return "image/jpeg";
        if(n.endsWith(".webp"))return "image/webp";
        return "*/*";
    }
    void shareFile(File file,String mime){
        if(file==null||!file.exists()){android.widget.Toast.makeText(this,"文件不存在，可能已被删除",android.widget.Toast.LENGTH_LONG).show();return;}
        try{
            Uri uri=FileProvider.getUriForFile(this,getPackageName()+".provider",file);
            String type=resolvedMime(file.getName(),mime);
            Intent view=new Intent(Intent.ACTION_VIEW);view.setDataAndType(uri,type);
            view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            view.setClipData(android.content.ClipData.newUri(getContentResolver(),file.getName(),uri));
            try{startActivity(Intent.createChooser(view,"选择应用打开文件"));return;}catch(android.content.ActivityNotFoundException noViewer){}
            Intent send=new Intent(Intent.ACTION_SEND);send.setType(type);send.putExtra(Intent.EXTRA_STREAM,uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(android.content.ClipData.newUri(getContentResolver(),file.getName(),uri));
            try{startActivity(Intent.createChooser(send,"选择应用打开或分享文件"));return;}catch(android.content.ActivityNotFoundException noShareTarget){}
            android.widget.Toast.makeText(this,"文件已安全导入，但手机没有可打开此格式的应用。请先安装支持该格式的阅读器。",android.widget.Toast.LENGTH_LONG).show();
        }catch(Exception e){android.widget.Toast.makeText(this,"打开文件失败："+(e.getMessage()==null?"未知错误":e.getMessage()),android.widget.Toast.LENGTH_LONG).show();}
    }

    public String getAppVersion(){ try{return getPackageManager().getPackageInfo(getPackageName(),0).versionName;}catch(Exception e){return "0.0.0";} }
    public synchronized String startApkUpdate(String url,String expectedSha,String version) throws Exception {
        Uri uri=Uri.parse(url==null?"":url);String path=uri.getPath()==null?"":uri.getPath();
        if(!"https".equals(uri.getScheme())||!"ibrqaasjhcqduyrucmpj.supabase.co".equalsIgnoreCase(uri.getHost())||!path.startsWith("/storage/v1/object/public/xuanhua-app-updates/")||!path.toLowerCase(java.util.Locale.ROOT).endsWith(".apk")||uri.getUserInfo()!=null)throw new IOException("更新地址不是玄华官方公开更新存储地址");
        if(expectedSha==null||!expectedSha.matches("(?i)[0-9a-f]{64}"))throw new IOException("更新包校验信息无效");
        if(version==null||!version.matches("[0-9]+\\.[0-9]+\\.[0-9]+"))throw new IOException("版本号格式无效");
        DownloadManager dm=(DownloadManager)getSystemService(DOWNLOAD_SERVICE);if(dm==null)throw new IOException("系统下载服务不可用");
        try{long old=getPreferences(0).getLong("xh_update_download_id",-1L);if(old>0)dm.remove(old);}catch(Exception ignored){}
        File dir=getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);if(dir==null)throw new IOException("无法访问应用下载目录");
        File oldFile=new File(dir,"xuanhua-platform-update.apk");if(oldFile.exists()&&!oldFile.delete())throw new IOException("无法清理旧更新包");
        DownloadManager.Request request=new DownloadManager.Request(uri);
        request.setTitle("玄华数字政务平台 "+version);request.setDescription("正在下载官方更新安装包");
        request.setMimeType("application/vnd.android.package-archive");
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        request.setAllowedOverMetered(true);request.setAllowedOverRoaming(false);
        request.setDestinationInExternalFilesDir(this,Environment.DIRECTORY_DOWNLOADS,"xuanhua-platform-update.apk");
        long id=dm.enqueue(request);
        getPreferences(0).edit().putLong("xh_update_download_id",id).putString("xh_update_sha",expectedSha.toLowerCase(java.util.Locale.ROOT)).putString("xh_update_version",version).putBoolean("xh_update_verified",false).apply();
        return Long.toString(id);
    }
    public String getApkUpdateStatus(){
        JSONObject out=new JSONObject();
        try{
            long id=getPreferences(0).getLong("xh_update_download_id",-1L);if(id<=0){out.put("status","idle");return out.toString();}
            DownloadManager dm=(DownloadManager)getSystemService(DOWNLOAD_SERVICE);
            try(Cursor c=dm.query(new DownloadManager.Query().setFilterById(id))){
                if(c==null||!c.moveToFirst()){out.put("status","missing");return out.toString();}
                int status=c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                long total=c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                long done=c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                out.put("progress",total>0?Math.max(0,Math.min(100,(int)(done*100/total))):0);out.put("downloaded",done);out.put("total",total);
                if(status==DownloadManager.STATUS_SUCCESSFUL){
                    File apk=new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS),"xuanhua-platform-update.apk");if(!apk.isFile()||apk.length()==0)throw new IOException("下载完成但安装包不存在");
                    if(!getPreferences(0).getBoolean("xh_update_verified",false)){
                        MessageDigest digest=MessageDigest.getInstance("SHA-256");
                        try(InputStream in=new FileInputStream(apk)){byte[] buf=new byte[16384];int n;while((n=in.read(buf))>0)digest.update(buf,0,n);}
                        StringBuilder hex=new StringBuilder();for(byte v:digest.digest())hex.append(String.format(java.util.Locale.ROOT,"%02x",v&0xff));
                        String expected=getPreferences(0).getString("xh_update_sha","");
                        if(!hex.toString().equalsIgnoreCase(expected)){apk.delete();throw new IOException("安装包 SHA-256 校验失败，已拒绝安装");}
                        getPreferences(0).edit().putBoolean("xh_update_verified",true).apply();
                    }
                    out.put("status","ready");out.put("progress",100);out.put("version",getPreferences(0).getString("xh_update_version",""));
                }else if(status==DownloadManager.STATUS_FAILED){out.put("status","failed");out.put("reason","系统下载失败，检查网络后可重新尝试");}
                else if(status==DownloadManager.STATUS_PAUSED){out.put("status","paused");out.put("reason","下载已暂停，可能正在等待网络");}
                else out.put("status","downloading");
            }
        }catch(Exception e){try{out.put("status","error");out.put("reason",e.getMessage()==null?"更新包验证失败":e.getMessage());}catch(Exception ignored){}}
        return out.toString();
    }
    public String installDownloadedApk(){
        try{
            JSONObject state=new JSONObject(getApkUpdateStatus());if(!"ready".equals(state.optString("status")))return "更新包尚未下载完成或校验未通过";
            if(Build.VERSION.SDK_INT>=26&&!getPackageManager().canRequestPackageInstalls()){
                Intent settings=new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getPackageName()));
                startActivity(settings);android.widget.Toast.makeText(this,"请允许玄华安装应用，返回后再次点击安装。",android.widget.Toast.LENGTH_LONG).show();return "请在系统设置中允许玄华安装应用，返回后再次点击安装";
            }
            File downloadDir=getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if(downloadDir==null)throw new IOException("无法访问更新包目录");
            File apk=new File(downloadDir,"xuanhua-platform-update.apk");
            if(!apk.isFile()||!apk.canRead()||apk.length()<=0)throw new IOException("已校验的安装包不存在或无法读取，请重新下载");
            Uri content=FileProvider.getUriForFile(this,getPackageName()+".provider",apk);
            Intent install=new Intent(Intent.ACTION_VIEW);
            install.setDataAndType(content,"application/vnd.android.package-archive");
            install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            install.setClipData(android.content.ClipData.newUri(getContentResolver(),apk.getName(),content));
            startActivity(install);
            return "已向 Android 提交安装请求。如果没有出现安装确认界面，请查看系统是否拦截了安装请求。";
        }catch(Exception e){return "无法启动安装："+(e.getMessage()==null?"未知错误":e.getMessage());}
    }
    @Override public void onBackPressed(){
        if(webView==null){super.onBackPressed();return;}
        webView.evaluateJavascript("window.handleNativeBack ? window.handleNativeBack() : false", value->{
            if(!"true".equals(value)) MainActivity.super.onBackPressed();
        });
    }
    @Override protected void onDestroy(){if(pendingFileChooser!=null){pendingFileChooser.onReceiveValue(null);pendingFileChooser=null;}if(webView!=null)webView.destroy();super.onDestroy();}
}
