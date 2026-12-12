/* 玄华数字政务平台：按业务域拆分的经典脚本模块。 */
function xhStorageHeaders(extra={}){const s=xhSession();if(!s?.access_token)throw new Error('请先登录云端账户');return {'apikey':XH_SUPABASE_KEY,'Authorization':'Bearer '+s.access_token,...extra}}
function xhStorageUrl(path){return XH_SUPABASE_URL+'/storage/v1/object/'+encodeURIComponent(XH_BUCKET)+'/'+path.split('/').map(encodeURIComponent).join('/')}
async function xhStorageFetch(url,options={},retried=false){
 const session=xhSession();
 if(!session?.access_token)throw new Error('云端登录状态已失效，请重新登录后再试');
 const headers={...(options.headers||{}),'apikey':XH_SUPABASE_KEY,'Authorization':'Bearer '+session.access_token};
 const response=await fetch(url,{...options,headers});
 if(response.status===401&&!retried&&session.refresh_token){
  const refreshed=await fetch(XH_SUPABASE_URL+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:XH_SUPABASE_KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:session.refresh_token})});
  if(refreshed.ok){
   const next=await refreshed.json();safeSet('xh_cloud_session',next);
   return xhStorageFetch(url,options,true);
  }
  throw new Error('云端会话已过期且自动续期失败，请退出后重新登录');
 }
 return response;
}
async function runCloudDiagnostics(){
 const box=document.getElementById('cloudDiagnostics');if(!box)return;
 const checks=[];const add=(name,ok,detail)=>checks.push({name,ok,detail});
 box.textContent='正在检查云端身份、数据库和私有文件存储…';
 try{
  let profile=xhProfile();
  if(!xhSession()?.access_token)throw new Error('尚未登录云端账户');
  profile=await xhLoadProfile();
  add('身份验证',true,'已登录，账户权限资料读取成功');
  try{const rows=await xhApi('/rest/v1/institutions?select=id&active=eq.true&limit=1');add('机构目录',true,'机构目录接口正常');}
  catch(e){add('机构目录',false,e.message)}
  try{await xhApi('/rest/v1/file_records?select=id&limit=1');add('档案登记',true,'档案元数据接口正常');}
  catch(e){add('档案登记',false,e.message)}
  try{
   const r=await xhStorageFetch(XH_SUPABASE_URL+'/storage/v1/object/list/'+encodeURIComponent(XH_BUCKET),{method:'POST',headers:xhStorageHeaders({'Content-Type':'application/json'}),body:JSON.stringify({prefix:profile.id,limit:1,offset:0})});
   if(!r.ok)throw new Error('HTTP '+r.status+' '+(await r.text()).slice(0,180));
   add('私有文件存储',true,'当前账户可访问私有存储桶');
  }catch(e){add('私有文件存储',false,e.message)}
 }catch(e){add('身份验证',false,e.message)}
 const passed=checks.filter(x=>x.ok).length;
 box.innerHTML='<b>云端自检：'+passed+'/'+checks.length+' 项通过</b><div class="cloud-diagnostic-list">'+checks.map(x=>'<div class="cloud-diagnostic-row"><span class="'+(x.ok?'ok':'fail')+'">'+(x.ok?'✓':'!')+' '+escapeText(x.name)+'</span><small>'+escapeText(x.detail)+'</small></div>').join('')+'</div>';
}
async function loadCloudFiles(){
 const box=document.getElementById('cloudFileList');if(!box)return;
 if(!xhProfile()){box.innerHTML='<div class="empty">登录后可查看个人及授权机构云端档案。</div>';return}
 try{await xhCloudQueueRefresh(xhProfile().id)}catch(_e){}
 try{await loadInstitutionChoices()}catch(e){console.warn('机构目录暂不可用，档案列表仍将继续加载',e)}
 box.innerHTML='<div class="empty">正在读取当前账户有权访问的云端档案…</div>';
 try{
  const rows=await xhApi('/rest/v1/file_records?select=id,object_path,file_name,mime_type,size_bytes,visibility,category,archive_type,institution_id,institution_name,owner_id,created_at&order=created_at.desc&limit=500');
  const q=(document.getElementById('fileSearch')?.value||'').trim().toLowerCase(),sort=document.getElementById('fileSort')?.value||'new';
  let data=(rows||[]).filter(x=>(x.file_name||'').toLowerCase().includes(q));
  if(sort==='name')data.sort((a,b)=>a.file_name.localeCompare(b.file_name,'zh-CN'));
  if(sort==='size')data.sort((a,b)=>Number(b.size_bytes)-Number(a.size_bytes));
  const total=(rows||[]).reduce((n,x)=>n+Number(x.size_bytes||0),0);
  const count=document.getElementById('fileCount'),bytes=document.getElementById('fileBytes');
  if(count)count.textContent=(rows||[]).length;if(bytes)bytes.textContent=formatFileSize(total);
  const me=xhProfile();
  box.innerHTML=data.map(x=>{
   const own=x.owner_id===me.id,mayDelete=own||canEditMasterData()||canDelete('files'),mayEdit=own||canEditMasterData()||canEdit('files');
   const archiveOptions=Object.entries(XH_ARCHIVE_TYPE_LABELS).map(([k,v])=>'<option value="'+k+'" '+(x.archive_type===k?'selected':'')+'>'+escapeText(v)+'</option>').join('');
   const institutionOptions='<option value="">个人档案 / 不归属机构</option>'+Object.entries(window.xhInstitutionMap||{}).map(([id,name])=>'<option value="'+id+'" '+(x.institution_id===id?'selected':'')+'>'+escapeText(name)+'</option>').join('');
   const editor=mayEdit?'<details class="cloud-file-editor"><summary>编辑档案信息</summary><label>档案名称</label><input class="cloud-edit-name" maxlength="160" value="'+escapeText(x.file_name)+'"><label>档案类型</label><select class="cloud-edit-type">'+archiveOptions+'</select><label>归属机构</label><select class="cloud-edit-institution">'+institutionOptions+'</select><label>访问范围</label><select class="cloud-edit-visibility"><option value="private" '+(x.visibility==='private'?'selected':'')+'>个人私有</option><option value="official" '+(x.visibility==='official'?'selected':'')+'>玄华内部正式档案</option><option value="public" '+(x.visibility==='public'?'selected':'')+'>公开档案</option></select><p>此处修改档案目录信息，不会改变原始文件内容。</p><button data-id="'+x.id+'" onclick="saveCloudFileMetadata(this.dataset.id,this)">保存档案信息</button></details>':'';
   return '<article class="panel cloud-file-card"><div class="file-card-head"><span class="file-type">☁</span><div><b>'+escapeText(x.file_name)+'</b><small>'+escapeText(x.mime_type||'文件')+' · '+formatFileSize(Number(x.size_bytes)||0)+' · '+escapeText(XH_ARCHIVE_TYPE_LABELS[x.archive_type]||x.category||'文件')+'</small><small>'+escapeText(window.xhInstitutionMap?.[x.institution_id]||x.institution_name||'个人档案')+' · '+escapeText(own?'本人上传':'授权共享')+' · '+escapeText(new Date(x.created_at).toLocaleString())+'</small></div></div><div class="file-actions"><button data-id="'+x.id+'" onclick="previewCloudFile(this.dataset.id)">预览 / 打开</button><button data-id="'+x.id+'" onclick="downloadCloudFile(this.dataset.id)">下载</button>'+(mayEdit?'<button data-id="'+x.id+'" onclick="loadFileRecordHistory(this.dataset.id)">修改历史</button>':'')+(mayDelete?'<button data-id="'+x.id+'" onclick="deleteCloudFile(this.dataset.id)">删除</button>':'')+'</div>'+editor+'</article>';
  }).join('')||'<div class="empty">'+(q?'没有匹配的授权云端文件':'云端档案为空，上传一份文件试试吧。')+'</div>';
  const status=document.getElementById('cloudFileStatus');if(status)status.textContent='已读取 '+(rows||[]).length+' 份当前账户有权访问的档案 · '+new Date().toLocaleTimeString();
 }catch(e){box.innerHTML='<div class="empty">读取云端文件失败：'+escapeText(e.message)+'</div>'}
}
async function loadFileRecordHistory(id){
 const modal=document.getElementById('cloudPreviewModal'),body=document.getElementById('cloudPreviewBody'),title=document.getElementById('cloudPreviewTitle');
 if(!modal||!body)return;
 modal.classList.add('open');modal.setAttribute('aria-hidden','false');
 if(title)title.textContent='档案目录修改记录';
 body.innerHTML='<div class="empty">正在读取档案修改历史…</div>';
 try{
  const rows=await xhApi('/rest/v1/file_record_revisions?select=id,file_record_id,file_name,mime_type,size_bytes,visibility,archive_type,institution_id,institution_name,change_note,created_at&file_record_id=eq.'+encodeURIComponent(id)+'&order=created_at.desc&limit=30');
  body.innerHTML=rows.map((x,i)=>'<article class="symbol-history-row"><div><b>修改前记录 '+String(rows.length-i).padStart(2,'0')+' · '+escapeText(x.file_name)+'</b><small>'+escapeText(new Date(x.created_at).toLocaleString())+' · '+escapeText(XH_ARCHIVE_TYPE_LABELS[x.archive_type]||x.archive_type)+' · '+escapeText(x.institution_name||'个人档案')+'</small><small>'+escapeText(x.change_note||'档案目录变更前自动留档')+' · '+formatFileSize(Number(x.size_bytes)||0)+'</small></div><button data-id="'+x.id+'" onclick="restoreFileRecordMetadata(this.dataset.id)">恢复目录</button></article>').join('')||'<div class="empty">该档案暂无目录修改历史。此处保存的是档案目录信息，不是文件内容副本。</div>';
 }catch(e){body.innerHTML='<div class="empty">读取修改历史失败：'+escapeText(e.message)+'</div>'}
}
async function restoreFileRecordMetadata(revisionId){
 if(!await xhConfirm('恢复此版本的档案名称、分类、归属机构和访问范围？当前目录信息会先自动留档。'))return;
 try{
  const rows=await xhApi('/rest/v1/file_record_revisions?select=file_record_id,file_name,visibility,category,archive_type,institution_id,institution_name&id=eq.'+encodeURIComponent(revisionId)+'&limit=1'),v=rows?.[0];
  if(!v)throw new Error('历史记录不存在或无权访问');
  await xhApi('/rest/v1/file_records?id=eq.'+encodeURIComponent(v.file_record_id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({file_name:v.file_name,visibility:v.visibility,category:v.category,archive_type:v.archive_type,institution_id:v.institution_id,institution_name:v.institution_name,updated_at:new Date().toISOString()})});
  await xhAudit('file.metadata.restore','files',v.file_record_id,{revision_id:revisionId});
  await loadCloudFiles();await loadFileRecordHistory(v.file_record_id);
 }catch(e){alert('恢复失败：'+e.message)}
}
async function saveCloudFileMetadata(id,button){
 const card=button?.closest('.cloud-file-card');if(!card)return;
 const name=card.querySelector('.cloud-edit-name')?.value.trim(),archiveType=card.querySelector('.cloud-edit-type')?.value,institutionId=card.querySelector('.cloud-edit-institution')?.value||null,visibility=card.querySelector('.cloud-edit-visibility')?.value||'private';
 if(!name){alert('档案名称不能为空');return}
 if(name.length>160){alert('档案名称不能超过160个字符');return}
 if(visibility!=='private'&&!canEditMasterData()&&!canEdit('files')){alert('普通账户只能将自己的档案设为个人私有；发布机构共享档案需要相应权限。');return}
 const institutionName=institutionId?(window.xhInstitutionMap?.[institutionId]||'已登记机构'):'个人档案';
 button.disabled=true;button.textContent='正在保存…';
 try{
  await xhApi('/rest/v1/file_records?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({file_name:name,archive_type:archiveType,institution_id:institutionId,institution_name:institutionName,visibility,updated_at:new Date().toISOString()})});
  await xhAudit('file.metadata.update','files',id,{file_name:name,archive_type:archiveType,institution_id:institutionId,visibility});
  await loadCloudFiles();
 }catch(e){alert('档案信息保存失败：'+e.message);button.disabled=false;button.textContent='保存档案信息'}
}
function xhCloudMimeForFile(file){
 const ext=(file.name.split('.').pop()||'').toLowerCase();
 const known={
  pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',
  txt:'text/plain',md:'text/markdown',json:'application/json',
  docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'
 };
 return known[ext]||'';
}
const XH_UPLOAD_QUEUE_DB='xh_cloud_upload_queue_v1';
function xhOpenCloudUploadQueue(){
 return new Promise((resolve,reject)=>{
  if(!window.indexedDB){reject(new Error('当前设备不支持本地持久化队列'));return}
  const request=indexedDB.open(XH_UPLOAD_QUEUE_DB,1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('uploads')){const store=db.createObjectStore('uploads',{keyPath:'id'});store.createIndex('owner_id','owner_id',{unique:false})}};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error||new Error('无法打开本地上传队列'));
 });
}
async function xhCloudQueuePut(item){
 const db=await xhOpenCloudUploadQueue();
 try{await new Promise((resolve,reject)=>{const tx=db.transaction('uploads','readwrite');tx.objectStore('uploads').put(item);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('保存待上传文件失败'));tx.onabort=()=>reject(tx.error||new Error('保存待上传文件被中断'))})}
 finally{db.close()}
}
async function xhCloudQueueList(ownerId){
 const db=await xhOpenCloudUploadQueue();
 try{return await new Promise((resolve,reject)=>{const tx=db.transaction('uploads','readonly'),request=tx.objectStore('uploads').index('owner_id').getAll(ownerId);request.onsuccess=()=>resolve(request.result||[]);request.onerror=()=>reject(request.error||new Error('读取待上传文件失败'))})}
 finally{db.close()}
}
async function xhCloudQueueDelete(id){
 if(window.xhCloudUploadQueueUnavailable){window.xhPendingCloudUploadItems=(window.xhPendingCloudUploadItems||[]).filter(x=>x.id!==id);window.xhPendingCloudUploads=window.xhPendingCloudUploadItems.map(x=>x.file).filter(Boolean);return}
 const db=await xhOpenCloudUploadQueue();
 try{await new Promise((resolve,reject)=>{const tx=db.transaction('uploads','readwrite');tx.objectStore('uploads').delete(id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('清除已完成队列记录失败'));tx.onabort=()=>reject(tx.error||new Error('清除队列记录被中断'))})}
 finally{db.close()}
}
async function xhCloudQueueRefresh(ownerId){
 if(window.xhCloudUploadQueueUnavailable){const memory=Array.isArray(window.xhPendingCloudUploadItems)?window.xhPendingCloudUploadItems:[];const button=document.getElementById('retryCloudUploads');if(button){button.hidden=!memory.length;button.textContent='重试失败文件（'+memory.length+'）'}return memory}
 try{
  const rows=await xhCloudQueueList(ownerId);
  window.xhPendingCloudUploadItems=rows;
  window.xhPendingCloudUploads=rows.map(x=>x.file).filter(Boolean);
  const button=document.getElementById('retryCloudUploads');
  if(button){button.hidden=!rows.length;button.textContent='重试失败文件（'+rows.length+'）'}
  return rows;
 }catch(e){
  window.xhCloudUploadQueueUnavailable=true;
  console.warn('本地持久化上传队列不可用：',e);
  return Array.isArray(window.xhPendingCloudUploadItems)?window.xhPendingCloudUploadItems:[];
 }
}
async function uploadCloudFile(retryOnly=false){
 if(window.xhCloudUploadBusy){const s=document.getElementById('cloudFileStatus');if(s)s.textContent='已有上传任务正在执行，请等待本轮完成。';return}
 const p=xhProfile(),input=document.getElementById('cloudFileInput'),status=document.getElementById('cloudFileStatus');
 const retryButton=document.getElementById('retryCloudUploads'),uploadButton=document.querySelector('#files button[onclick="uploadCloudFile()"]');
 if(!p){if(status)status.textContent='请先登录云端账户后再上传或重试';return}
 const visibility=document.getElementById('cloudFileVisibility')?.value||'private';
 if(visibility!=='private'&&!(canEditMasterData()||canEdit('files'))){if(status)status.textContent='只有获授权的文件管理员可以发布机构共享档案';return}
 const category=document.getElementById('cloudFileCategory')?.value||'personal',archiveType=document.getElementById('cloudArchiveType')?.value||'personal',institutionId=document.getElementById('cloudArchiveInstitution')?.value||window.xhSelectedInstitutionId||null,institutionName=institutionId?(window.xhInstitutionMap?.[institutionId]||'已登记机构'):'个人档案';
 let items=[];
 if(retryOnly){
  items=await xhCloudQueueRefresh(p.id);
  if(!items.length&&Array.isArray(window.xhPendingCloudUploads)&&window.xhPendingCloudUploads.length){
   items=window.xhPendingCloudUploads.map(file=>({id:xhUuid(),owner_id:p.id,file,object_path:p.id+'/'+xhUuid()+'_'+file.name.replace(/[\\/]/g,'_').slice(0,160),metadata:{visibility,category,archive_type:archiveType,institution_id:institutionId,institution_name:institutionName},status:'pending'}));
  }
 }else{
  const files=Array.from(input?.files||[]);
  if(!files.length){if(status)status.textContent='请先选择要上传的文件';return}
  if(files.length>20){if(status)status.textContent='单次最多选择20份文件，请分批上传';return}
  for(const file of files){
   if(file.size>XH_CLOUD_FILE_MAX){if(status)status.textContent='文件 '+file.name+' 超过8MB，未开始上传';return}
   if(!xhCloudMimeForFile(file)){if(status)status.textContent='文件格式不支持：'+file.name;return}
  }
  items=files.map(file=>({id:xhUuid(),owner_id:p.id,file,object_path:p.id+'/'+xhUuid()+'_'+file.name.replace(/[\\/]/g,'_').slice(0,160),metadata:{visibility,category,archive_type:archiveType,institution_id:institutionId,institution_name:institutionName},status:'pending',created_at:new Date().toISOString()}));
  window.xhPendingCloudUploadItems=items;
  try{for(const item of items)await xhCloudQueuePut(item)}
  catch(e){window.xhCloudUploadQueueUnavailable=true;try{const partial=await xhCloudQueueList(p.id);for(const saved of partial)await xhCloudQueueDelete(saved.id)}catch(_cleanup){}if(status)status.textContent='警告：本机无法建立持久化重试队列，本次失败文件仅在当前页面保留。'+e.message}
 }
 if(!items.length){if(status)status.textContent='没有需要重试的文件';return}
 window.xhCloudUploadBusy=true;
 if(retryButton)retryButton.hidden=true;
 if(uploadButton){uploadButton.disabled=true;uploadButton.dataset.originalText=uploadButton.textContent;uploadButton.textContent='正在上传…'}
 let completed=0,failed=[],auditWarnings=[],cleanupWarnings=[],uncertain=[];
 try{
  for(let index=0;index<items.length;index++){
   const item=items[index],file=item.file,safeName=(file?.name||'未命名文件').replace(/[\\/]/g,'_').slice(0,160),path=item.object_path,mime=xhCloudMimeForFile(file),meta=item.metadata||{visibility,category,archive_type:archiveType,institution_id:institutionId,institution_name:institutionName};
   if(!file){failed.push(safeName+'：本地文件数据不存在，请重新选择文件');continue}
   if(status)status.textContent='正在处理第 '+(index+1)+' / '+items.length+' 份：'+safeName;
   if(item.status==='completed'){
    try{await xhCloudQueueDelete(item.id);completed++}catch(e){uncertain.push(safeName+'：文件已完成，清理本地队列失败；再次重试不会重新上传')}
    continue;
   }
   let recordCreated=false,objectUploaded=false,preserveObject=false;
   try{
    const existing=await xhApi('/rest/v1/file_records?select=id&object_path=eq.'+encodeURIComponent(path)+'&limit=1');
    if(existing?.length){recordCreated=true;item.status='completed';await xhCloudQueuePut(item);await xhCloudQueueDelete(item.id);completed++;continue}
    const res=await xhStorageFetch(xhStorageUrl(path),{method:'POST',headers:xhStorageHeaders({'Content-Type':mime,'x-upsert':'false'}),body:file});
    if(!res.ok){
     if(res.status===409){
      const head=await xhStorageFetch(xhStorageUrl(path),{method:'HEAD',headers:xhStorageHeaders()});
      if(!head.ok)throw new Error('存储上传冲突且无法确认原文件状态（HTTP '+head.status+'）');
      objectUploaded=true;
     }else{const msg=await res.text();throw new Error('存储上传失败（'+res.status+'）：'+msg.slice(0,150))}
    }else objectUploaded=true;
    try{
     await xhApi('/rest/v1/file_records',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({owner_id:p.id,object_path:path,file_name:safeName,mime_type:mime,size_bytes:file.size,visibility:meta.visibility,category:meta.category,archive_type:meta.archive_type,institution_id:meta.institution_id,institution_name:meta.institution_name})});
     recordCreated=true;
    }catch(metaError){
     let after;
     try{after=await xhApi('/rest/v1/file_records?select=id&object_path=eq.'+encodeURIComponent(path)+'&limit=1')}
     catch(checkError){preserveObject=true;throw new Error('档案登记结果尚未确认，云端文件已保留以防误删；重试时将先核对登记记录。'+checkError.message)}
     if(after?.length)recordCreated=true;else throw new Error('档案登记结果尚未确认：'+metaError.message);
    }
    item.status='completed';item.completed_at=new Date().toISOString();
    try{await xhCloudQueuePut(item)}catch(queueError){uncertain.push(safeName+'：云端档案已登记，但本地队列状态未能更新，请勿重复选择同一文件上传')}
    completed++;
    try{await xhAudit('file.upload','files',path,{file_name:safeName,size_bytes:file.size,category:meta.category,archive_type:meta.archive_type})}
    catch(auditError){auditWarnings.push(safeName+'：文件已登记，但审计日志暂未写入（'+auditError.message+'）')}
    try{await xhCloudQueueDelete(item.id)}catch(queueError){uncertain.push(safeName+'：文件已完成，队列清理失败；重试时会先核对云端登记记录')}
   }catch(e){
    if(!recordCreated&&objectUploaded&&!preserveObject){
     try{const cleanup=await xhStorageFetch(xhStorageUrl(path),{method:'DELETE',headers:xhStorageHeaders()});if(!cleanup.ok&&cleanup.status!==404)cleanupWarnings.push(safeName+'：临时对象清理返回HTTP '+cleanup.status)}
     catch(cleanupError){cleanupWarnings.push(safeName+'：临时对象清理失败，需管理员检查云端孤立对象')}
    }
    item.last_error=e.message;item.last_attempt_at=new Date().toISOString();
    try{await xhCloudQueuePut(item)}catch(queueError){uncertain.push(safeName+'：失败状态无法写入本地队列')}
    failed.push(safeName+'：'+e.message);
   }
  }
  const remaining=await xhCloudQueueRefresh(p.id);
  if(!remaining.length&&input)input.value='';
  if(status){
   status.textContent='本轮上传结束：完成 '+completed+' 份，待重试 '+remaining.filter(x=>x.status!=='completed').length+' 份。'+(failed.length?'失败详情：'+failed.join('；'):'')+(auditWarnings.length?' 审计提醒：'+auditWarnings.join('；'):'')+(cleanupWarnings.length?' 清理提醒：'+cleanupWarnings.join('；'):'')+(uncertain.length?' 状态提醒：'+uncertain.join('；'):'')+(window.xhCloudUploadQueueUnavailable?' 注意：本机持久化队列不可用，失败文件可能在关闭页面后丢失。':'');
  }
  await loadCloudFiles();
 }finally{
  window.xhCloudUploadBusy=false;
  if(uploadButton){uploadButton.disabled=false;uploadButton.textContent=uploadButton.dataset.originalText||'上传至云端文件中心'}
  if(retryButton){const left=await xhCloudQueueRefresh(p.id);retryButton.hidden=!left.length}
 }
}
function retryFailedCloudUploads(){return uploadCloudFile(true)}
async function previewCloudFile(id){
 const modal=document.getElementById('cloudPreviewModal'),body=document.getElementById('cloudPreviewBody'),title=document.getElementById('cloudPreviewTitle');
 if(!modal||!body)return;
 modal.classList.add('open');modal.setAttribute('aria-hidden','false');body.innerHTML='<div class="empty">正在安全读取云端档案…</div>';
 try{
  const rows=await xhApi('/rest/v1/file_records?select=id,object_path,file_name,mime_type,size_bytes&id=eq.'+encodeURIComponent(id)+'&limit=1'),f=rows?.[0];
  if(!f)throw new Error('文件不存在或当前账户无权访问');
  if(Number(f.size_bytes)>XH_CLOUD_FILE_MAX)throw new Error('文件超过8MB预览上限，请使用下载方式处理');
  const r=await xhStorageFetch(xhStorageUrl(f.object_path),{headers:xhStorageHeaders()});if(!r.ok)throw new Error('读取文件失败：HTTP '+r.status);
  const blob=await r.blob(),mime=f.mime_type||blob.type||'application/octet-stream';
  if(window.xhCloudPreviewUrl){URL.revokeObjectURL(window.xhCloudPreviewUrl);window.xhCloudPreviewUrl=null}
  if(title)title.textContent=f.file_name;
  if(mime.startsWith('image/')){
   window.xhCloudPreviewUrl=URL.createObjectURL(blob);
   body.innerHTML='<img class="cloud-preview-image" src="'+window.xhCloudPreviewUrl+'" alt="'+escapeText(f.file_name)+'"><small>'+escapeText(f.file_name)+' · '+formatFileSize(blob.size)+'</small>';
  }else if(mime==='application/pdf'||/\\.pdf$/i.test(f.file_name)){
   closeCloudPreview();await downloadCloudFile(id);return;
  }else if(mime.startsWith('text/')||mime==='application/json'){
   const content=await blob.text();body.innerHTML='<pre class="cloud-preview-text">'+escapeText(content.slice(0,200000))+(content.length>200000?'\n\n（预览最多显示前20万字符）':'')+'</pre>';
  }else{closeCloudPreview();await downloadCloudFile(id);return}
 }catch(e){body.innerHTML='<div class="empty">预览失败：'+escapeText(e.message)+'</div>'}
}
function closeCloudPreview(){
 const modal=document.getElementById('cloudPreviewModal');if(modal){modal.classList.remove('open');modal.setAttribute('aria-hidden','true')}
 if(window.xhCloudPreviewUrl){URL.revokeObjectURL(window.xhCloudPreviewUrl);window.xhCloudPreviewUrl=null}
 const body=document.getElementById('cloudPreviewBody');if(body)body.innerHTML='';
}
async function downloadCloudFile(id){
 try{
  const rows=await xhApi('/rest/v1/file_records?select=id,object_path,file_name,mime_type,size_bytes&id=eq.'+encodeURIComponent(id)+'&limit=1'),f=rows?.[0];if(!f)throw new Error('文件记录不存在或无权访问');
  if(Number(f.size_bytes)>XH_CLOUD_FILE_MAX)throw new Error('该文件超过本版本的安全下载上限8MB');
  const r=await xhStorageFetch(xhStorageUrl(f.object_path),{headers:xhStorageHeaders()});
  if(!r.ok)throw new Error('下载失败：HTTP '+r.status);
  const blob=await r.blob();if(blob.size>XH_CLOUD_FILE_MAX)throw new Error('文件超过8MB下载限制');
  const reader=new FileReader();reader.onload=async()=>{const data=String(reader.result).split(',')[1]||'';try{await XHPlatform.saveCloudFile(f.file_name,f.mime_type||'application/octet-stream',data)}catch(e){alert('保存到本机失败：'+e.message)}};
  reader.onerror=()=>alert('文件读取失败');reader.readAsDataURL(blob);
 }catch(e){alert('无法下载文件：'+e.message)}
}
async function deleteCloudFile(id){
 if(!await xhConfirm('确定删除云端文件？该操作会同时删除云端对象和文件记录。'))return;
 try{
  const rows=await xhApi('/rest/v1/file_records?select=id,object_path,file_name&id=eq.'+encodeURIComponent(id)+'&limit=1'),f=rows?.[0];if(!f)throw new Error('文件不存在或无权访问');
  const r=await xhStorageFetch(xhStorageUrl(f.object_path),{method:'DELETE',headers:xhStorageHeaders()});
  if(!r.ok)throw new Error('删除云端对象失败：HTTP '+r.status);
  await xhApi('/rest/v1/file_records?id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:{Prefer:'return=minimal'}});
  await xhAudit('file.delete','files',f.object_path,{file_name:f.file_name});await loadCloudFiles();
 }catch(e){alert('删除失败：'+e.message)}
}


