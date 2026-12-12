/* 玄华前端模块：职责单一，保持全局函数兼容旧页面事件。 */
function switchSymbol(id,button){document.querySelectorAll('.symbol-tabs button').forEach(b=>b.classList.toggle('active',b.dataset.symbol===id||b===button));const target=document.getElementById('symbolCard-'+id);if(target)target.scrollIntoView({behavior:'smooth',block:'start'});if(canEditMasterData()){document.getElementById('symbolAdminKey').value=id;loadSymbolAdminFields()}}
async function renderSymbols(activeKey){
 const box=document.getElementById('symbolGallery');if(!box)return;
 box.innerHTML='<div class="empty">正在读取国家象征档案…</div>';
 try{
  const rows=await xhApi('/rest/v1/national_symbols?select=id,symbol_key,title,description,object_path,mime_type,updated_at,active&active=eq.true&order=symbol_key');
  const order=['flag','emblem','president_flag','anthem','institution_chart'];
  const meta={flag:{label:'玄华国旗',sub:'NATIONAL FLAG',desc:'国家正式旗帜'},emblem:{label:'玄华国徽',sub:'NATIONAL EMBLEM',desc:'国家正式徽记'},president_flag:{label:'总统旗',sub:'PRESIDENTIAL STANDARD',desc:'联邦总统职务旗'},anthem:{label:'《玄华前进曲》',sub:'NATIONAL ANTHEM',desc:'国家国歌与礼仪资料'},institution_chart:{label:'中央国家机构体系图',sub:'CENTRAL INSTITUTIONAL CHART',desc:'国家机构组织关系'}};
  const localArt={flag:'symbols/national-flag.webp',emblem:'symbols/national-emblem.webp',president_flag:'symbols/president-flag.webp',institution_chart:'symbols/organization-chart.webp'};
  box.innerHTML=order.map((key,index)=>{
   const x=rows.find(r=>r.symbol_key===key);if(!x)return '';
   const m=meta[key],src=x.object_path?xhSymbolUrl(x.object_path):localArt[key],updated=x.updated_at?new Date(x.updated_at).toLocaleString():'尚无更新记录';
   const art=key==='anthem'?'<div class="anthem-art anthem-art-expanded"><span>♫</span><b>《玄华前进曲》</b><small>正式音频与曲谱可在此登记</small></div>':'<button class="symbol-image-open" type="button" onclick="openSymbolImage(\''+escapeText(src)+'\')"><img class="symbol-art" src="'+escapeText(src)+'?v='+encodeURIComponent(x.updated_at||'bundled')+'" alt="'+escapeText(x.title||m.label)+'" loading="lazy"><span>点击查看原图 ↗</span></button>';
   const status=key==='anthem'?(x.object_path?'已登记附件':'音频 / 曲谱待导入'):(x.object_path?'云端正式图样':'内置默认图样 · 可替换');
   return '<article class="symbol-exhibit symbol-exhibit-'+key+'" id="symbolCard-'+key+'" data-symbol="'+key+'"><div class="symbol-exhibit-head"><div><small>'+m.sub+'</small><h3>'+escapeText(x.title||m.label)+'</h3><p class="symbol-subtitle">'+m.desc+'</p></div><span class="symbol-number">'+String(index+1).padStart(2,'0')+'</span></div>'+art+'<p>'+escapeText(x.description||'暂无正式说明。')+'</p><div class="symbol-status-row"><span class="symbol-status">'+status+'</span><small>更新：'+updated+'</small></div>'+(canEditMasterData()?'<button class="symbol-inline-edit" type="button" onclick="selectSymbolForEdit(\''+key+'\')">编辑此项资料与图样</button>':'')+'</article>';
  }).join('')||'<div class="empty">国家象征目录尚未建立。</div>';
  const chart=document.getElementById('institutionChartImage'),chartRow=rows.find(x=>x.symbol_key==='institution_chart');
  if(chart&&chartRow){const p=chartRow.object_path?xhSymbolUrl(chartRow.object_path):localArt.institution_chart;chart.src=p+'?v='+encodeURIComponent(chartRow.updated_at||'bundled')}
  if(activeKey){const tab=document.querySelector('.symbol-tabs button[data-symbol="'+activeKey+'"]');if(tab)document.querySelectorAll('.symbol-tabs button').forEach(b=>b.classList.toggle('active',b===tab))}
 }catch(e){box.innerHTML='<div class="empty">国家象征读取失败：'+escapeText(e.message)+'</div>'}
}
function selectSymbolForEdit(key){const panel=document.getElementById('symbolAdminPanel');if(panel)panel.scrollIntoView({behavior:'smooth',block:'start'});const select=document.getElementById('symbolAdminKey');if(select){select.value=key;loadSymbolAdminFields()}}
function previewSymbolUpload(input){
 const file=input?.files?.[0],wrap=document.getElementById('symbolUploadPreview'),img=document.getElementById('symbolUploadPreviewImage');
 if(!file||!wrap||!img)return clearSymbolUploadPreview();
 if(!xhImageMime(file)){document.getElementById('symbolAdminStatus').textContent='图片格式无法识别，请选择 JPG、PNG 或 WebP';input.value='';return clearSymbolUploadPreview()}
 if(file.size>8*1024*1024){document.getElementById('symbolAdminStatus').textContent='图片不能超过8MB';input.value='';return clearSymbolUploadPreview()}
 if(window.xhSymbolPreviewUrl)URL.revokeObjectURL(window.xhSymbolPreviewUrl);
 window.xhSymbolPreviewUrl=URL.createObjectURL(file);img.src=window.xhSymbolPreviewUrl;wrap.hidden=false;
 img.onload=()=>{document.getElementById('symbolUploadPreviewTitle').textContent=file.name;document.getElementById('symbolUploadPreviewMeta').textContent=img.naturalWidth+' × '+img.naturalHeight+' px · '+(file.size/1024).toFixed(0)+' KB'+(img.naturalWidth<1000?' · 分辨率偏低，建议选择原图':' · 高清图样')};
 document.getElementById('symbolAdminStatus').textContent='已选中图片。确认预览无误后，点击“上传 / 替换图样”。';
}
function clearSymbolUploadPreview(){const input=document.getElementById('symbolAdminImage'),wrap=document.getElementById('symbolUploadPreview'),img=document.getElementById('symbolUploadPreviewImage');if(input)input.value='';if(wrap)wrap.hidden=true;if(img)img.removeAttribute('src');if(window.xhSymbolPreviewUrl){URL.revokeObjectURL(window.xhSymbolPreviewUrl);window.xhSymbolPreviewUrl=null}}
function openSymbolImage(src){const img=document.getElementById('symbolLightbox');if(!img)return;img.src=src;img.onload=()=>{img.alt='国家象征原始图样，'+img.naturalWidth+'×'+img.naturalHeight+'像素'};document.getElementById('symbolLightboxWrap').classList.add('open');document.body.classList.add('symbol-viewing')}
function closeSymbolImage(){document.getElementById('symbolLightboxWrap')?.classList.remove('open');document.body.classList.remove('symbol-viewing')}
function canEditMasterData(){return role()==='superadmin'}
async function uploadNationalSymbol(key,input){
 const file=input?.files?.[0],status=document.getElementById('symbolAdminStatus');
 if(!canEditMasterData()){if(status)status.textContent='仅总管理员可以修改国家象征';return}
 if(!file){if(status)status.textContent='请先选择图片';return}
 const mime=xhImageMime(file);
 if(!mime){if(status)status.textContent='仅支持 JPG、PNG、WebP 图片';return}
 if(file.size>8*1024*1024){if(status)status.textContent='图片不能超过8MB';return}
 const ext=mime==='image/png'?'png':mime==='image/webp'?'webp':'jpg',path='symbols/'+key+'/'+xhUuid()+'.'+ext;
 if(status)status.textContent='正在上传高清图样…';
 let uploaded=false;
 try{
  const current=await xhApi('/rest/v1/national_symbols?select=id&symbol_key=eq.'+encodeURIComponent(key)+'&limit=1');
  if(!current?.[0])throw new Error('国家象征目录不存在，无法替换');
  const up=await xhStorageFetch(XH_SUPABASE_URL+'/storage/v1/object/xuanhua-public-symbols/'+path,{method:'POST',headers:xhStorageHeaders({'Content-Type':mime,'x-upsert':'false'}),body:file});
  if(!up.ok)throw new Error('图片上传失败：HTTP '+up.status+' '+(await up.text()).slice(0,150));
  uploaded=true;
  await xhApi('/rest/v1/national_symbols?symbol_key=eq.'+encodeURIComponent(key),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({object_path:path,mime_type:mime,updated_by:xhProfile().id,updated_at:new Date().toISOString()})});
  if(status)status.textContent='高清图样更新成功。旧图由数据库自动保存为历史版本，可随时恢复。';
  clearSymbolUploadPreview();await renderSymbols(key);await loadSymbolHistory();
  await xhAudit('symbol.replace','symbols',key,{file_name:file.name,size_bytes:file.size});
 }catch(e){
  if(uploaded)await xhStorageFetch(XH_SUPABASE_URL+'/storage/v1/object/xuanhua-public-symbols',{method:'DELETE',headers:xhStorageHeaders(),body:JSON.stringify({prefixes:[path]})}).catch(()=>{});
  if(status)status.textContent='更新失败：'+e.message;
 }
}

async function saveNationalSymbolText(key,title,description){
 if(!canEditMasterData())return;
 const status=document.getElementById('symbolAdminStatus');
 try{
  await xhApi('/rest/v1/national_symbols?symbol_key=eq.'+encodeURIComponent(key),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({title,description,updated_by:xhProfile().id,updated_at:new Date().toISOString()})});
  await renderSymbols(key);
  if(status)status.textContent='国家象征名称与说明已保存；更新前资料已自动进入历史版本。';
  await loadSymbolHistory();await xhAudit('symbol.update','symbols',key,{title});
 }catch(e){if(status)status.textContent='保存失败：'+e.message}
}

async function loadSymbolAdminFields(){
 const key=val('symbolAdminKey'),rows=await xhApi('/rest/v1/national_symbols?select=symbol_key,title,description&symbol_key=eq.'+encodeURIComponent(key)+'&limit=1'),x=rows?.[0];
 document.getElementById('symbolAdminTitle').value=x?.title||'';
 document.getElementById('symbolAdminDescription').value=x?.description||'';
}
async function loadSymbolHistory(){
 const key=val('symbolAdminKey'),box=document.getElementById('symbolHistoryList');if(!box)return;
 box.hidden=false;box.innerHTML='<div class="empty">正在读取历史版本…</div>';
 try{
  const rows=await xhApi('/rest/v1/national_symbol_revisions?select=id,symbol_key,title,description,object_path,mime_type,revision_no,changed_by,change_note,created_at&symbol_key=eq.'+encodeURIComponent(key)+'&order=revision_no.desc&limit=40');
  box.innerHTML=rows.map(x=>'<article class="symbol-history-row"><div><b>第 '+x.revision_no+' 版 · '+escapeText(x.title)+'</b><small>'+escapeText(new Date(x.created_at).toLocaleString())+' · '+escapeText(x.change_note||'更新前自动备份')+'</small></div><button data-id="'+x.id+'" onclick="restoreSymbolVersion(this.dataset.id)">恢复此版本</button></article>').join('')||'<div class="empty">尚无历史版本。每次修改名称、说明或图样时，系统会自动保存修改前版本。</div>';
 }catch(e){box.innerHTML='<div class="empty">历史版本读取失败：'+escapeText(e.message)+'</div>'}
}

async function restoreSymbolVersion(id){
 if(!canEditMasterData())return alert('仅总管理员可以恢复国家象征版本');
 if(!await xhConfirm('确认恢复该历史图样？当前版本将自动保存到历史记录。'))return;
 const status=document.getElementById('symbolAdminStatus');
 try{
  const rows=await xhApi('/rest/v1/national_symbol_revisions?select=id,symbol_key,title,description,object_path,mime_type,revision_no&id=eq.'+encodeURIComponent(id)+'&limit=1'),v=rows?.[0];
  if(!v)throw new Error('历史版本不存在');
  await xhApi('/rest/v1/national_symbols?symbol_key=eq.'+encodeURIComponent(v.symbol_key),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({title:v.title,description:v.description,object_path:v.object_path,mime_type:v.mime_type,updated_by:xhProfile().id,updated_at:new Date().toISOString()})});
  if(status)status.textContent='已恢复第 '+v.revision_no+' 版。恢复前版本已自动留档。';
  await renderSymbols(v.symbol_key);await loadSymbolHistory();await loadSymbolAdminFields();
 }catch(e){if(status)status.textContent='恢复失败：'+e.message}
}

async function publishBundledSymbolsToCloud(){
 if(!canEditMasterData())return alert('仅总管理员可以执行');
 const status=document.getElementById('symbolAdminStatus');status.textContent='正在将四项国家正式图样同步至云端…';
 const list=[['flag','symbols/national-flag.webp'],['emblem','symbols/national-emblem.webp'],['president_flag','symbols/president-flag.webp'],['institution_chart','symbols/organization-chart.webp']];
 try{
  for(const [key,asset] of list){
   const response=await fetch(asset);if(!response.ok)throw new Error('读取内置图样失败：'+asset);
   const blob=await response.blob(),path='symbols/'+key+'/official-default.webp';
   const upload=await xhStorageFetch(XH_SUPABASE_URL+'/storage/v1/object/xuanhua-public-symbols/'+path,{method:'POST',headers:xhStorageHeaders({'Content-Type':'image/webp','x-upsert':'true'}),body:blob});
   if(!upload.ok)throw new Error('上传 '+key+' 失败：HTTP '+upload.status);
   await xhApi('/rest/v1/national_symbols?symbol_key=eq.'+key,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({object_path:path,mime_type:'image/webp',updated_by:xhProfile().id,updated_at:new Date().toISOString()})});
  }
  status.textContent='四项正式图样均已同步至云端，其他设备刷新后即可读取。';await renderSymbols();await xhAudit('symbol.publish_defaults','symbols',null,{count:4});
 }catch(e){status.textContent='同步未完成：'+e.message}
}


async function ensureBundledSymbolsCloud(){
 if(!canEditMasterData())return;
 const status=document.getElementById('symbolAdminStatus');
 const defaults=[]; // 不再自动把低分辨率内置缩略图发布为正式国家象征。正式图样由管理员上传高清原图。
 try{
  const rows=await xhApi('/rest/v1/national_symbols?select=symbol_key,object_path&active=eq.true');
  let uploaded=0;
  for(const [key,asset] of defaults){
   const current=rows.find(x=>x.symbol_key===key);
   if(current?.object_path)continue;
   const response=await fetch(asset);if(!response.ok)throw new Error('读取内置图样失败：'+asset);
   const blob=await response.blob(),path='symbols/'+key+'/initial-'+xhUuid()+'.webp';
   const up=await xhStorageFetch(XH_SUPABASE_URL+'/storage/v1/object/xuanhua-public-symbols/'+path,{method:'POST',headers:xhStorageHeaders({'Content-Type':'image/webp','x-upsert':'false'}),body:blob});
   if(!up.ok)throw new Error('上传 '+key+' 失败：HTTP '+up.status+' '+(await up.text()).slice(0,120));
   await xhApi('/rest/v1/national_symbols?symbol_key=eq.'+encodeURIComponent(key),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({object_path:path,mime_type:'image/webp',updated_by:xhProfile().id,updated_at:new Date().toISOString()})});
   uploaded++;
  }
  if(uploaded){if(status)status.textContent='已将 '+uploaded+' 项缺失的默认图样初始化到云端；已有自定义图样未被覆盖。';await renderSymbols()}
 }catch(e){if(status)status.textContent='国家象征云端初始化待完成：'+e.message;console.warn('Symbol initialization failed',e)}
}

