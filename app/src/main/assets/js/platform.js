/* 玄华跨平台原生能力适配层。
 * 统一业务接口；Android 暂时回落到现有 JavaScriptInterface。
 * Capacitor 原生插件就绪前，iOS 会明确返回不支持，不会静默假成功。
 */
(function(global){
 'use strict';
 const plugin=()=>global.Capacitor?.Plugins?.XuanhuaNative||null;
 const legacy=()=>global.NativeBridge||null;
 function invoke(method,capArgs=[],legacyArgs=[]){
  const cap=plugin();
  if(global.Capacitor?.isNativePlatform?.()&&cap&&typeof cap[method]==='function'){
   return Promise.resolve().then(()=>cap[method](...capArgs)).then(result=>{
    if(result&&typeof result==='object'&&'value'in result)return result.value;
    return result;
   });
  }
  const bridge=legacy();
  if(bridge&&typeof bridge[method]==='function'){
   try{return Promise.resolve(bridge[method](...legacyArgs));}
   catch(error){return Promise.reject(error);}
  }
  return Promise.reject(new Error('当前平台尚未实现 '+method+' 原生能力'));
 }
 async function listImportedFiles(){
  const raw=await invoke('listImportedFiles');
  const value=typeof raw==='string'?JSON.parse(raw):raw;
  if(!Array.isArray(value))throw new Error('本机文件列表格式无效');
  return value;
 }
 global.XHPlatform=Object.freeze({
  isNative:()=>!!(global.Capacitor?.isNativePlatform?.()||legacy()),
  platform:()=>global.Capacitor?.getPlatform?.()||(legacy()?'android':'web'),
  pickFile:()=>invoke('pickFile'),
  listImportedFiles,
  openImportedFile:id=>invoke('openImportedFile',[{id}],[id]),
  deleteImportedFile:id=>invoke('deleteImportedFile',[{id}],[id]),
  pickBackup:()=>invoke('pickBackup'),
  exportBackup:raw=>invoke('exportBackup',[{raw}],[raw]),
  saveCloudFile:(name,mime,base64)=>invoke('saveCloudFile',[{name,mime,base64}],[name,mime,base64])
 });
})(window);
