package org.xuanhua.digital;

import android.webkit.JavascriptInterface;
import android.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

public final class NativeBridge {
private final MainActivity host;
public NativeBridge(MainActivity host) { this.host = host; }
    @JavascriptInterface public String getAppVersion(){return host.getAppVersion();}
    @JavascriptInterface public void logDiagnostic(String event,String detail){host.logDiagnostic(event,detail);}
    @JavascriptInterface public void exportDiagnostics(){host.runOnUiThread(()->host.exportDiagnosticReport());}
    @JavascriptInterface public String startApkUpdate(String url,String sha,String version){try{return host.startApkUpdate(url,sha,version);}catch(Exception e){return "ERROR:"+e.getMessage();}}
    @JavascriptInterface public String getApkUpdateStatus(){return host.getApkUpdateStatus();}
    @JavascriptInterface public String installDownloadedApk(){host.runOnUiThread(()->{String result=host.installDownloadedApk();if(host.webView!=null){String callback="window.onNativeApkInstallResult&&window.onNativeApkInstallResult("+JSONObject.quote(result)+")";host.webView.evaluateJavascript(callback,null);}});return "INSTALL_REQUESTED";}
    @JavascriptInterface public void pickFile(){host.runOnUiThread(()->host.pick(false));}
    @JavascriptInterface public void pickBackup(){host.runOnUiThread(()->host.pick(true));}
    @JavascriptInterface public String listImportedFiles(){return host.getFiles().toString();}
    @JavascriptInterface public void deleteImportedFile(String id){host.runOnUiThread(()->{JSONArray old=host.getFiles(),next=new JSONArray();for(int i=0;i<old.length();i++){JSONObject x=old.optJSONObject(i);if(x==null)continue;if(id!=null&&id.equals(x.optString("id"))){try{host.resolveImportedFile(x).delete();}catch(IOException ignored){}}else next.put(x);}host.getPreferences(0).edit().putString("imports",next.toString()).apply();});}
    @JavascriptInterface public void openImportedFile(String id){host.runOnUiThread(()->{JSONArray a=host.getFiles();for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i);if(x!=null&&id.equals(x.optString("id"))){try{File f=host.resolveImportedFile(x);host.shareFile(f,x.optString("mime","*/*"));}catch(IOException e){android.widget.Toast.makeText(host,e.getMessage(),android.widget.Toast.LENGTH_LONG).show();}break;}}});}

    @JavascriptInterface public void saveCloudFile(String name,String mime,String base64){
        host.runOnUiThread(()->{
            try{
                if(base64==null||base64.length()>12*1024*1024)throw new IOException("文件超过8MB安全限制");
                if(host.getFiles().length()>=MainActivity.MAX_IMPORTED_FILES)throw new IOException("本机导入文件数量已达200个上限，请先清理旧文件");
                byte[] bytes=Base64.decode(base64,Base64.DEFAULT);
                if(bytes.length>8*1024*1024)throw new IOException("文件超过8MB安全限制");
                if(bytes.length>MainActivity.MAX_IMPORTED_STORAGE_BYTES-host.importedStorageBytes())throw new IOException("本机导入文件总容量不能超过100MB，请先清理旧文件");
                String clean=(name==null?"cloud-file":name).replaceAll("[^a-zA-Z0-9._()\\-\\u4e00-\\u9fa5]","_");
                File out=new File(host.importDir,"cloud_"+UUID.randomUUID().toString()+"_"+clean);
                try(FileOutputStream fos=new FileOutputStream(out)){fos.write(bytes);}
                JSONArray arr=host.getFiles();JSONObject item=new JSONObject();
                item.put("id",UUID.randomUUID().toString());item.put("name",clean);item.put("mime",mime==null?"application/octet-stream":mime);item.put("size",bytes.length);item.put("path",out.getName());arr.put(item);
                host.getPreferences(0).edit().putString("imports",arr.toString()).apply();
                host.shareFile(out,mime==null?"application/octet-stream":mime);
                if(host.webView!=null)host.webView.evaluateJavascript("window.renderFiles&&window.renderFiles()",null);
            }catch(Exception e){android.widget.Toast.makeText(host,"保存云端文件失败："+(e.getMessage()==null?"未知错误":e.getMessage()),android.widget.Toast.LENGTH_LONG).show();}
        });
    }
    @JavascriptInterface public void saveGeneratedCardPair(String frontName,String frontBase64,String backName,String backBase64){
        host.runOnUiThread(()->{
            try{
                if(frontBase64==null||backBase64==null||frontBase64.length()>12*1024*1024||backBase64.length()>12*1024*1024)
                    throw new IOException("证件图片数据超出安全限制");
                byte[] front=Base64.decode(frontBase64,Base64.DEFAULT),back=Base64.decode(backBase64,Base64.DEFAULT);
                if(front.length==0||back.length==0||front.length>8*1024*1024||back.length>8*1024*1024)
                    throw new IOException("单张证件图片不得超过8MB");
                if(host.getFiles().length()>=MainActivity.MAX_IMPORTED_FILES)
                    throw new IOException("本机文件数量已达上限，请先清理旧文件");
                String frontSafe=(frontName==null?"representative-front.png":frontName).replaceAll("[^a-zA-Z0-9._()\\-\\u4e00-\\u9fa5]","_");
                String backSafe=(backName==null?"representative-back.png":backName).replaceAll("[^a-zA-Z0-9._()\\-\\u4e00-\\u9fa5]","_");
                File out=new File(host.importDir,"xuanhua-card-pair-"+UUID.randomUUID().toString()+".zip");
                try(ZipOutputStream zip=new ZipOutputStream(new FileOutputStream(out))){
                    zip.putNextEntry(new ZipEntry(frontSafe));zip.write(front);zip.closeEntry();
                    zip.putNextEntry(new ZipEntry(backSafe));zip.write(back);zip.closeEntry();
                }
                if(out.length()>20*1024*1024||out.length()>MainActivity.MAX_IMPORTED_STORAGE_BYTES-host.importedStorageBytes()){
                    out.delete();throw new IOException("证件图片压缩包超出本机存储限制");
                }
                JSONArray arr=host.getFiles();JSONObject item=new JSONObject();
                item.put("id",UUID.randomUUID().toString());item.put("name",out.getName());
                item.put("mime","application/zip");item.put("size",out.length());item.put("path",out.getName());arr.put(item);
                host.getPreferences(0).edit().putString("imports",arr.toString()).apply();
                host.shareFile(out,"application/zip");
                if(host.webView!=null)host.webView.evaluateJavascript("window.renderFiles&&window.renderFiles()",null);
            }catch(Exception e){
                android.widget.Toast.makeText(host,"导出证件图片失败："+(e.getMessage()==null?"未知错误":e.getMessage()),android.widget.Toast.LENGTH_LONG).show();
            }
        });
    }
    @JavascriptInterface public void exportBackup(String raw){host.runOnUiThread(()->{try{if(raw==null||raw.length()>20*1024*1024)throw new IOException("备份文件超过20MB安全限制");File f=new File(host.getExternalFilesDir(null),"xuanhua-backup.json");try(FileOutputStream o=new FileOutputStream(f)){o.write(raw.getBytes("UTF-8"));}host.shareFile(f,"application/json");}catch(Exception ignored){}});}
}
