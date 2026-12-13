/* 玄华前端模块：职责单一，保持全局函数兼容旧页面事件。 */
function setArchiveCategory(key){const select=document.getElementById('archiveCategory');if(select)select.value=key;renderArchive()}
async function renderArchive(){
 const d=xhData(),q=val('archiveSearch').trim().toLowerCase(),cat=val('archiveCategory'),inst=val('archiveInstitutionFilter'),all=[];
 const add=(category,label,rows)=>rows.forEach(x=>all.push({id:x.id,category,label,title:x.title||x.name||'未命名档案',body:x.body||x.responsibilities||'',date:x.date||x.published_at||x.created_at||'',institution:x.institution_name||x.institution||x.department||label,institution_id:x.institution_id||null,source:'平台目录'}));
 add('law','法律法规',d.laws||[]);add('official_doc','国家公文',d.official_docs||[]);add('notice','政务公告',d.notices||[]);
 const box=document.getElementById('archiveList');if(box)box.innerHTML='<div class="meeting-empty">正在汇总国家目录与授权云端档案…</div>';
 try{
  const institutions=await xhApi('/rest/v1/institutions?select=id,parent_id,name,category,nature,responsibilities,composition,created_at&active=eq.true&order=display_order.asc');
  window.xhInstitutionMap=Object.fromEntries(institutions.map(x=>[x.id,x.name]));
  const instSelect=document.getElementById('archiveInstitutionFilter'),keep=instSelect?.value||'';
  if(instSelect){instSelect.innerHTML='<option value="">全部所属机构</option>'+institutions.map(x=>'<option value="'+escapeText(x.id)+'">'+escapeText(x.name)+'</option>').join('');if([...instSelect.options].some(x=>x.value===keep))instSelect.value=keep}
  institutions.forEach(x=>{const parent=institutions.find(p=>p.id===x.parent_id);all.push({id:x.id,category:'institution',label:'国家机构',title:x.name,body:(parent?'上级机构：'+parent.name+'\n':'')+(x.nature?'机构性质：'+x.nature+'\n':'')+'职责：'+(x.responsibilities||'暂无职责说明')+'\n组成：'+(x.composition||'暂无组成资料'),date:x.created_at,institution:x.name,institution_id:x.id,source:'云端机构目录'})});
  const symbols=await xhApi('/rest/v1/national_symbols?select=id,symbol_key,title,description,object_path,updated_at&active=eq.true&order=symbol_key');
  const art={flag:'symbols/national-flag.webp',emblem:'symbols/national-emblem.webp',president_flag:'symbols/president-flag.webp',institution_chart:'symbols/organization-chart.webp'};
  symbols.forEach(x=>all.push({id:x.id,category:'symbol',label:'国家象征',title:x.title,body:x.description||'暂无说明',date:x.updated_at,institution:'国家象征档案',source:'国家象征登记',symbolKey:x.symbol_key,imageSrc:x.object_path?xhSymbolUrl(x.object_path):art[x.symbol_key]}));
  if(xhProfile()){
   const rows=await xhApi('/rest/v1/file_records?select=id,file_name,mime_type,size_bytes,archive_type,institution_id,institution_name,created_at,object_path,owner_id&order=created_at.desc&limit=500');
   rows.forEach(x=>{const linkedId=x.institution_id||institutions.find(v=>v.name===(x.institution_name||''))?.id||null;all.push({id:x.id,category:x.archive_type||'personal',label:XH_ARCHIVE_TYPE_LABELS[x.archive_type]||'云端文件',title:x.file_name,body:(x.mime_type||'文件')+' · '+formatFileSize(Number(x.size_bytes)||0),date:x.created_at,institution:(window.xhInstitutionMap?.[linkedId]||x.institution_name||'个人档案'),institution_id:linkedId,source:x.owner_id===xhProfile().id?'本人云端档案':'授权机构档案',object_path:x.object_path,owner_id:x.owner_id})});
  }
 }catch(err){console.warn('Archive cloud index unavailable',err);if(box)box.innerHTML='<div class="meeting-empty">部分云端档案暂时无法读取：'+escapeText(err.message)+'</div>'}
 const summary=document.getElementById('archiveSummary');
 if(summary){
  const keys=[['all','全部'],['law','法律法规'],['official_doc','国家公文'],['notice','政务公告'],['institution','机构'],['symbol','国家象征'],['personal','个人档案'],['historical','历史资料']];
  summary.innerHTML=keys.map(([key,label])=>{const count=key==='all'?all.length:all.filter(x=>x.category===key).length;return '<button type="button" class="archive-chip '+(cat===key?'active':'')+'" data-category="'+key+'" onclick="setArchiveCategory(this.dataset.category)"><b>'+count+'</b><span>'+label+'</span></button>'}).join('');
 }
 const filtered=all.filter(x=>(cat==='all'||cat===x.category)&&(!inst||x.institution_id===inst)&&(!q||(x.title+' '+x.body+' '+x.institution+' '+x.label).toLowerCase().includes(q)));
 const count=document.getElementById('archiveCount');if(count)count.textContent=filtered.length+' 份可访问档案';
 if(box)box.innerHTML=filtered.map((x,i)=>'<article class="archive-row"><span class="archive-index">'+String(i+1).padStart(2,'0')+'</span><div><small>'+escapeText(x.label)+' · '+escapeText(x.source||'政务目录')+'</small><b>'+escapeText(x.title)+'</b><p>'+escapeText(x.institution)+' · '+escapeText(String(x.body).slice(0,100))+'</p><small>'+escapeText(x.date?new Date(x.date).toLocaleDateString():'日期未登记')+'</small></div><button data-index="'+i+'" onclick="openArchiveDetail(this.dataset.index)">查看 ›</button></article>').join('')||'<div class="meeting-empty">没有找到匹配档案。请调整分类或搜索关键词。</div>';
 window._xhArchiveCache=filtered;
}
async function openArchiveDetail(index){
 const x=window._xhArchiveCache?.[Number(index)];if(!x)return;
 if(x.object_path){await previewCloudFile(x.id);return}
 if(x.imageSrc){if(x.symbolKey){openPage('symbols');setTimeout(()=>{document.getElementById('symbolCard-'+x.symbolKey)?.scrollIntoView({behavior:'smooth',block:'center'});openSymbolImage(x.imageSrc)},180)}else openSymbolImage(x.imageSrc);return}
 if(x.category==='institution'){await openInstitutionDetail(x.id);return}
 showDetail(x.title,(x.institution?'归属机构：'+x.institution+'\n':'')+(x.body||'该档案暂无摘要。'));
}


function departmentProfile(){return xhProfile()?.department||''}
async function loadDepartmentMessages(){
 const p=xhProfile(),box=document.getElementById('commsList'),identity=document.getElementById('commsIdentity');if(!box)return;
 if(!p){if(identity)identity.textContent='访客模式 · 登录后查看部门通讯';box.innerHTML='<div class="meeting-empty">请登录账户后查看内部通讯。</div>';return}
 if(identity)identity.textContent=(p.department||'未配置部门')+' · '+(p.display_name||p.username||'当前账户');
 if(!p.department){box.innerHTML='<div class="meeting-empty">当前账户尚未配置所属部门。请联系总管理员分配部门后使用。</div>';return}
 box.innerHTML='<div class="meeting-empty">正在读取部门消息…</div>';
 try{
  const rows=await xhApi('/rest/v1/internal_messages?select=id,department,sender_id,sender_name,subject,body,created_at&department=eq.'+encodeURIComponent(p.department)+'&order=created_at.desc&limit=100');
  box.innerHTML=rows.map(x=>'<article class="comms-message"><div class="comms-message-head"><span>'+escapeText(x.department)+'</span><small>'+escapeText(new Date(x.created_at).toLocaleString())+'</small></div><h3>'+escapeText(x.subject)+'</h3><p>'+escapeText(x.body)+'</p><footer>发件人：'+escapeText(x.sender_name||'部门成员')+'</footer>'+(x.sender_id===p.id?'<button data-id="'+x.id+'" onclick="deleteDepartmentMessage(this.dataset.id)">撤回消息</button>':'')+'</article>').join('')||'<div class="meeting-empty">本部门暂时没有消息。</div>';
 }catch(e){box.innerHTML='<div class="meeting-empty">部门消息读取失败：'+escapeText(e.message)+'</div>'}
}
async function sendDepartmentMessage(){
 const p=xhProfile(),subject=val('commsTitle'),body=val('commsBody'),status=document.getElementById('commsStatus');
 if(!p){status.textContent='请先登录账户';return}if(!p.department){status.textContent='账户未配置所属部门，不能发送内部消息';return}
 if(!subject||!body){status.textContent='请填写标题和内容';return}
 status.textContent='正在发送至部门…';
 try{
  await xhApi('/rest/v1/internal_messages',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({department:p.department,sender_id:p.id,sender_name:p.display_name||p.username||'部门成员',subject,body})});
  document.getElementById('commsTitle').value='';document.getElementById('commsBody').value='';status.textContent='消息已发送至本部门';await xhAudit('department.message.send','communications',null,{department:p.department,subject});await loadDepartmentMessages();
 }catch(e){status.textContent='发送失败：'+e.message}
}
async function deleteDepartmentMessage(id){if(!await xhConfirm('确定撤回这条部门消息？'))return;try{await xhApi('/rest/v1/internal_messages?id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:{Prefer:'return=minimal'}});await loadDepartmentMessages()}catch(e){alert('撤回失败：'+e.message)}}

function searchPortal(q){
 const box=document.getElementById('portalSearchResults');if(!box)return;
 const term=String(q||'').trim().toLocaleLowerCase('zh-CN');if(!term){box.innerHTML='';return}
 const hits=[];
 document.querySelectorAll('main .page').forEach(page=>{
  if(page.id==='home')return;
  const raw=(page.textContent||'').replace(/\s+/g,' ').trim(),text=raw.toLocaleLowerCase('zh-CN');
  if(text.includes(term)){const title=page.querySelector('h2')?.textContent||page.id,index=text.indexOf(term),preview=raw.slice(Math.max(0,index-28),Math.min(raw.length,index+82));hits.push({id:page.id,title,preview})}
 });
 box.innerHTML=hits.slice(0,8).map(x=>'<button class="search-hit" data-target="'+escapeText(x.id)+'" onclick="openPage(this.dataset.target)"><b>'+escapeText(x.title)+'</b><small>'+escapeText(x.preview)+'</small></button>').join('')||'<div class="search-no-result">没有找到相关内容，试试更短的关键词。</div>';
 if(term)box.innerHTML+='<button type="button" class="search-more" data-global-search-more="true">进入国家统一检索中心，搜索云端目录与本人档案 ›</button>';
}
function plannerItems(){return safeGet('xh_planner_items',[])}
function plannerVisibleItems(){
 const p=xhProfile(),rows=plannerItems();
 return p?rows.filter(x=>!x.owner_id||x.owner_id===p.id):rows.filter(x=>!x.owner_id);
}
function plannerIsOverdue(x){return !x.done&&x.when&&new Date(x.when).getTime()<Date.now()}
function plannerLocalDate(value){
 if(!value)return '';
 const d=new Date(value);if(Number.isNaN(d.getTime()))return '';
 const local=new Date(d.getTime()-d.getTimezoneOffset()*60000);
 return local.toISOString().slice(0,16);
}
function plannerCloudMessage(message){const e=document.getElementById('plannerCloudStatus');if(e)e.textContent=message}
async function syncPlannerCloud(){
 const p=xhProfile(),session=xhSession(),status=document.getElementById('plannerCloudStatus');
 if(!p||!session?.access_token){plannerCloudMessage('当前为本机模式。登录云端账户后即可同步个人日程。');renderPlanner();return false}
 const button=document.querySelector('.planner-cloud-row button');if(button)button.disabled=true;
 plannerCloudMessage('正在安全同步个人日程…');
 try{
  let all=plannerItems().map(x=>!x.owner_id?{...x,owner_id:p.id}:x);
  const mine=all.filter(x=>x.owner_id===p.id);
  const tombstones=mine.filter(x=>x.deleted);
  for(const x of tombstones){
   if(x.id&&/^[0-9a-f-]{36}$/i.test(x.id))await xhApi('/rest/v1/planner_tasks?id=eq.'+encodeURIComponent(x.id)+'&owner_id=eq.'+encodeURIComponent(p.id),{method:'DELETE',headers:{Prefer:'return=minimal'}});
  }
  const active=mine.filter(x=>!x.deleted).map(x=>{
   const id=/^[0-9a-f-]{36}$/i.test(x.id||'')?x.id:xhUuid();
   x.id=id;
   return {id,owner_id:p.id,title:String(x.title||'').slice(0,80),notes:String(x.note||'').slice(0,500),due_at:x.when?new Date(x.when).toISOString():null,priority:['normal','high','urgent'].includes(x.priority)?x.priority:'normal',is_done:!!x.done,created_at:x.created_at||new Date().toISOString(),updated_at:x.updated_at||new Date().toISOString()};
  });
  if(active.length)await xhApi('/rest/v1/planner_tasks?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(active)});
  const remote=await xhApi('/rest/v1/planner_tasks?select=id,owner_id,title,notes,due_at,priority,is_done,created_at,updated_at&owner_id=eq.'+encodeURIComponent(p.id)+'&order=due_at.asc.nullslast');
  const remoteItems=(remote||[]).map(x=>({id:x.id,owner_id:x.owner_id,title:x.title,note:x.notes,when:plannerLocalDate(x.due_at),priority:x.priority,done:x.is_done,created_at:x.created_at,updated_at:x.updated_at}));
  const other=all.filter(x=>x.owner_id!==p.id);
  safeSet('xh_planner_items',[...other,...remoteItems]);
  plannerCloudMessage('云端同步完成 · '+new Date().toLocaleTimeString());
  renderPlanner();return true;
 }catch(e){
  plannerCloudMessage('同步暂不可用，已保留本机记录：'+(e.message||'网络错误'));
  console.warn('Planner cloud sync failed',e);renderPlanner();return false;
 }finally{if(button)button.disabled=false}
}
function renderPlanner(){
 const e=document.getElementById('plannerList');if(!e)return;
 const filter=document.getElementById('plannerFilter')?.value||'all';
 let rows=plannerVisibleItems().filter(x=>!x.deleted);
 if(filter==='open')rows=rows.filter(x=>!x.done);
 if(filter==='done')rows=rows.filter(x=>!!x.done);
 if(filter==='overdue')rows=rows.filter(plannerIsOverdue);
 rows.sort((a,b)=>{if(!!a.done!==!!b.done)return a.done?1:-1;return (a.when||'9999').localeCompare(b.when||'9999')});
 const priority={urgent:'紧急',high:'重要',normal:'普通'};
 e.innerHTML=rows.map(x=>{
  const overdue=plannerIsOverdue(x),status=x.done?'已完成':overdue?'已逾期':'待完成';
  return '<article class="planner-item '+(x.done?'is-done':overdue?'is-overdue':'')+'"><div class="planner-item-top"><b>'+escapeText(x.title)+'</b><span class="planner-priority priority-'+(x.priority||'normal')+'">'+(priority[x.priority]||'普通')+'</span></div><small>'+escapeText(x.when?new Date(x.when).toLocaleString():'未设置时间')+' · '+status+(xhProfile()?' · 云端账户':' · 本机')+'</small><p>'+escapeText(x.note||'无备注')+'</p><div class="planner-actions"><button data-id="'+escapeText(x.id)+'" onclick="togglePlannerDone(this.dataset.id)">'+(x.done?'重新打开':'标记完成')+'</button><button data-id="'+escapeText(x.id)+'" onclick="editPlannerItem(this.dataset.id)">编辑</button><button data-id="'+escapeText(x.id)+'" onclick="deletePlannerItem(this.dataset.id)">删除</button></div></article>';
 }).join('')||'<div class="empty">'+(filter==='overdue'?'目前没有逾期事项。':'暂无符合条件的事项，添加一条试试吧。')+'</div>';
}
function savePlannerItem(){
 const title=val('plannerTitle'),when=document.getElementById('plannerWhen').value,note=val('plannerNote'),priority=document.getElementById('plannerPriority').value,status=document.getElementById('plannerStatus'),editing=document.getElementById('plannerTitle').dataset.editId;
 if(!title){status.textContent='请填写事项名称';return}
 if(when&&Number.isNaN(new Date(when).getTime())){status.textContent='日期时间格式无效';return}
 const rows=plannerItems(),old=rows.find(x=>x.id===editing),p=xhProfile(),item={id:editing||xhUuid(),owner_id:old?.owner_id||p?.id||null,title,when,note,priority,done:old?.done||false,created_at:old?.created_at||new Date().toISOString(),updated_at:new Date().toISOString()};
 const next=editing?rows.map(x=>x.id===editing?item:x):[...rows,item];
 if(!safeSet('xh_planner_items',next)){status.textContent='本机存储空间不足，保存失败';return}
 cancelPlannerEdit();status.textContent=editing?'事项已更新':'事项已保存';renderPlanner();
 if(p)syncPlannerCloud();
}
function editPlannerItem(id){
 const x=plannerVisibleItems().find(v=>v.id===id&&!v.deleted);if(!x)return;
 document.getElementById('plannerTitle').value=x.title||'';document.getElementById('plannerWhen').value=x.when||'';
 document.getElementById('plannerNote').value=x.note||'';document.getElementById('plannerPriority').value=x.priority||'normal';
 document.getElementById('plannerTitle').dataset.editId=id;document.getElementById('plannerFormTitle').textContent='编辑日程 / 任务';
 document.getElementById('plannerCancelEdit').hidden=false;document.getElementById('plannerTitle').scrollIntoView({behavior:'smooth',block:'center'});
}
function cancelPlannerEdit(){
 document.getElementById('plannerTitle').value='';document.getElementById('plannerWhen').value='';document.getElementById('plannerNote').value='';
 document.getElementById('plannerPriority').value='normal';delete document.getElementById('plannerTitle').dataset.editId;
 document.getElementById('plannerFormTitle').textContent='新增日程 / 任务';document.getElementById('plannerCancelEdit').hidden=true;
}
function togglePlannerDone(id){
 const rows=plannerItems().map(x=>x.id===id?{...x,done:!x.done,updated_at:new Date().toISOString()}:x);
 safeSet('xh_planner_items',rows);renderPlanner();if(xhProfile())syncPlannerCloud();
}
async function deletePlannerItem(id){
 if(!await xhConfirm('确定删除这条日程？此操作不可恢复。'))return;
 const rows=plannerItems().map(x=>x.id===id?{...x,deleted:true,updated_at:new Date().toISOString()}:x);
 safeSet('xh_planner_items',rows);renderPlanner();if(xhProfile())syncPlannerCloud();
}
function filterCards(id,q){document.querySelectorAll('#'+id+' .info-card').forEach(e=>e.style.display=e.textContent.toLowerCase().includes(q.toLowerCase())?'':'none')}

const _pages=['home','caseCenter','searchCenter','workbench','institutionWorkspace','citizen','citizenId','wallet','institutions','symbols','laws','election','notices','officialDocs','parliament','audit','feedback','files','admin','settings','diagnostics','planner','community','notifications','presidentOffice','cabinet','governmentTasks','meetings','voting','archive','communications','documentStudio'];
