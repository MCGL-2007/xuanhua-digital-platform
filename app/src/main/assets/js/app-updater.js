/* 玄华 Android 应用内更新：公开 Supabase Storage 清单 + 原生下载、SHA-256 校验和系统安装。 */
(function(){
 'use strict';
 const MANIFEST_URL='https://ibrqaasjhcqduyrucmpj.supabase.co/storage/v1/object/public/xuanhua-app-updates/latest.json';
 let latest=null,pollHandle=null;
 const el=id=>document.getElementById(id);
 function native(){return window.NativeBridge&&typeof NativeBridge.getAppVersion==='function'}
 function versionParts(v){return String(v||'0.0.0').replace(/^v/i,'').split('.').map(x=>parseInt(x,10)||0)}
 function newer(a,b){const x=versionParts(a),y=versionParts(b);for(let i=0;i<3;i++){if((x[i]||0)!==(y[i]||0))return (x[i]||0)>(y[i]||0)}return false}
 function setStatus(message){const e=el('appUpdateStatus');if(e)e.textContent=message}
 function setProgress(percent,message){const wrap=el('appUpdateProgress'),fill=el('appUpdateProgressFill'),label=el('appUpdateProgressText');const value=Number(percent);const safe=Number.isFinite(value)?Math.max(0,Math.min(100,value)):0;if(wrap)wrap.hidden=false;if(fill)fill.style.width=safe+'%';if(label)label.textContent=message||'正在下载…'}
 function stopPolling(){if(pollHandle){clearInterval(pollHandle);pollHandle=null}}
 function validSha(v){return /^[a-f0-9]{64}$/i.test(String(v||''))}
 function readUpdateState(){
  try{const raw=NativeBridge.getApkUpdateStatus();const state=JSON.parse(typeof raw==='string'?raw:'{}');return state&&typeof state==='object'&&!Array.isArray(state)?state:{status:'error',reason:'更新状态数据格式无效'};}
  catch(e){return {status:'error',reason:'读取下载状态失败，请重新进入更新页面后重试。'};}
 }
 async function checkAppUpdate(){
  const check=el('appCheckUpdate'),install=el('appInstallUpdate'),notes=el('appUpdateNotes');
  if(!native()){setStatus('当前环境不支持原生安装更新，请使用 Android 正式安装包。');return}
  const current=NativeBridge.getAppVersion();
  if(el('appCurrentVersion'))el('appCurrentVersion').textContent='当前版本 '+current;
  if(check)check.disabled=true;if(install)install.hidden=true;if(notes)notes.hidden=true;
  setStatus('正在连接玄华公开更新服务…');
  try{
   const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
   let response;
   try{
    response=await fetch(MANIFEST_URL+'?t='+Date.now(),{headers:{'Accept':'application/json'},cache:'no-store',signal:controller.signal});
   }finally{clearTimeout(timeout)}
   if(response.status===404)throw new Error('官方更新清单尚未发布，请稍后重试。');
   if(!response.ok)throw new Error('更新服务暂不可用（HTTP '+response.status+'）');
   const manifest=await response.json();
   const version=String(manifest.version||'');
   const url=String(manifest.apk_url||'');
   const sha=String(manifest.sha256||'').toLowerCase();
   if(!/^\d+\.\d+\.\d+$/.test(version))throw new Error('更新清单中的版本号无效');
   if(!validSha(sha))throw new Error('更新清单缺少有效 SHA-256 校验值');
   const parsed=new URL(url);
   if(parsed.protocol!=='https:'||parsed.hostname!=='ibrqaasjhcqduyrucmpj.supabase.co'||!parsed.pathname.startsWith('/storage/v1/object/public/xuanhua-app-updates/')||!parsed.pathname.toLowerCase().endsWith('.apk'))throw new Error('更新清单中的安装包地址不属于玄华官方更新存储');
   latest={version,url,sha,notes:String(manifest.notes||'玄华数字政务平台版本更新')};
   if(notes){notes.textContent=latest.notes;notes.hidden=false}
   if(newer(version,current)){
    if(install){install.textContent='下载并安装 '+version;install.hidden=false;install.dataset.mode='download'}
    setStatus('发现新版本 '+version+'，安装包约 '+(manifest.size?((Number(manifest.size)/1024/1024).toFixed(1)+' MB'):'大小以下载为准')+'。');
   }else{setStatus('当前已是最新版本（'+current+'）。')}
  }catch(e){setStatus('检查更新失败：'+(e?.name==='AbortError'?'连接超时（15秒），请检查网络后重试。':(e&&e.message?e.message:'网络连接异常')))}
  finally{if(check)check.disabled=false}
 }
 function startAppUpdate(){
  if(!native()){setStatus('当前设备不支持应用内更新。');return}
  if(!latest){setStatus('请先检查更新。');return}
  let result;
  try{result=NativeBridge.startApkUpdate(latest.url,latest.sha,latest.version)}
  catch(e){setStatus('无法启动系统下载：'+(e?.message||'原生更新接口异常'));return}
  if(String(result).startsWith('ERROR:')){setStatus('无法开始下载：'+String(result).slice(6));return}
  const install=el('appInstallUpdate');if(install)install.hidden=true;
  setStatus('已提交系统下载任务，下载可在后台继续。');setProgress(0,'正在准备下载…');
  stopPolling();pollHandle=setInterval(pollAppUpdate,1200);pollAppUpdate();
 }
 function pollAppUpdate(){
  if(!native())return;
  const state=readUpdateState();
  if(state.status==='error'){stopPolling();setStatus(state.reason||'读取下载状态失败');return}
  if(state.status==='downloading'||state.status==='paused'){setProgress(state.progress||0,state.status==='paused'?'下载暂停，等待网络…':'正在下载 '+(state.progress||0)+'%');return}
  if(state.status==='ready'){
   stopPolling();setProgress(100,'下载完成，SHA-256 校验通过。');
   const install=el('appInstallUpdate');if(install){install.hidden=false;install.textContent='立即安装 '+(state.version||'更新');install.dataset.mode='install'}
   setStatus('更新包已安全下载并通过完整性校验。点击“立即安装”继续。');return;
  }
  if(state.status==='failed'||state.status==='missing'){
   stopPolling();setStatus(state.reason||'下载失败，可重新检查更新后再试。');
   const install=el('appInstallUpdate');if(install&&latest){install.hidden=false;install.textContent='重新下载';install.dataset.mode='download'}
   return;
  }
  stopPolling();setStatus(state.reason||'收到无法识别的下载状态，已停止后台轮询。请重新检查更新。');
 }
 function installAppUpdate(){if(!native())return;try{const result=NativeBridge.installDownloadedApk();if(result!=='INSTALL_REQUESTED')setStatus(result||'无法提交系统安装请求');else setStatus('正在请求 Android 系统安装器…')}catch(e){setStatus('无法提交系统安装请求：'+(e?.message||'原生安装接口异常'))}}
 window.onNativeApkInstallResult=function(message){const value=String(message||'');setStatus(value||'系统安装请求已处理');if(value.startsWith('无法启动安装：')||value.includes('不存在')||value.includes('无法读取')){const status=el('appUpdateStatus');if(status)status.setAttribute('role','alert')}};
 function handleInstallClick(){const b=el('appInstallUpdate');if(!b)return;if(b.dataset.mode==='install')installAppUpdate();else startAppUpdate()}
 function init(){
  if(!native()){setStatus('请在玄华 Android App 中使用此功能。');return}
  const current=NativeBridge.getAppVersion();if(el('appCurrentVersion'))el('appCurrentVersion').textContent='当前版本 '+current;
  const state=readUpdateState();
  if(state.status==='error'){setStatus(state.reason||'更新状态暂不可用，请重新进入页面。');return}
  if(state.status==='downloading'||state.status==='paused'){setProgress(state.progress||0,'正在恢复更新下载状态…');pollHandle=setInterval(pollAppUpdate,1200)}
  else if(state.status==='ready'){setProgress(100,'已有更新包下载完成并通过校验。');const b=el('appInstallUpdate');if(b){b.hidden=false;b.textContent='立即安装 '+(state.version||'更新');b.dataset.mode='install'}setStatus('检测到已下载的更新包。')}
  else setStatus('当前版本 '+current+'。点击“检查更新”获取官方最新版本。');
 }
 window.checkAppUpdate=checkAppUpdate;window.startAppUpdate=startAppUpdate;window.handleInstallClick=handleInstallClick;
 document.addEventListener('DOMContentLoaded',init);
})();