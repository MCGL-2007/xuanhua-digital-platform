/* 玄华前端模块：职责单一，保持全局函数兼容旧页面事件。 */
async function renderInstitutionDirectory(){
 const box=document.getElementById('institutionTree');if(!box)return;
 const q=(document.getElementById('institutionSearch')?.value||'').trim().toLowerCase(),filter=document.getElementById('institutionFilter')?.value||'all';
 try{
  const rows=await xhApi('/rest/v1/institutions?select=id,parent_id,category,name,level,nature,responsibilities,composition,display_order,active&active=eq.true&order=display_order.asc');
  const chart=document.getElementById('institutionChartImage');if(chart){try{const sr=await xhApi('/rest/v1/national_symbols?select=object_path&symbol_key=eq.institution_chart&active=eq.true&limit=1');chart.src=sr?.[0]?.object_path?xhSymbolUrl(sr[0].object_path):'symbols/organization-chart.webp'}catch(e){chart.src='symbols/organization-chart.webp'}}
  const matched=rows.filter(x=>(filter==='all'||x.category===filter)&&(!q||(x.name+' '+x.responsibilities+' '+(x.nature||'')).toLowerCase().includes(q)));
  const visible=new Set(matched.map(x=>x.id));let changed=true;
  while(changed){changed=false;rows.forEach(x=>{if(visible.has(x.id)&&x.parent_id&&!visible.has(x.parent_id)){visible.add(x.parent_id);changed=true}})}
  const shown=rows.filter(x=>visible.has(x.id)),byParent={};shown.forEach(x=>(byParent[x.parent_id||'root']??=[]).push(x));
  const render=(parent,depth)=> (byParent[parent]||[]).map(x=>'<article class="institution-node depth-'+Math.min(depth,5)+'"><div class="institution-node-main"><div class="institution-node-meta"><span>第 '+x.level+' 层</span><span>'+escapeText(x.nature||x.category)+'</span></div><h3>'+escapeText(x.name)+'</h3><p>'+escapeText(x.responsibilities||'暂无职责说明')+'</p>'+(x.composition?'<small>组成：'+escapeText(x.composition)+'</small>':'')+'</div>'+'<div class="institution-node-actions"><button class="institution-detail" data-id="'+x.id+'" onclick="openInstitutionWorkspace(this.dataset.id)">进入工作台</button><button class="institution-detail" data-id="'+x.id+'" onclick="openInstitutionDetail(this.dataset.id)">机构详情</button><button class="institution-detail" data-id="'+x.id+'" onclick="openInstitutionArchive(this.dataset.id)">机构档案</button>'+(canEditMasterData()?'<button class="institution-edit" data-id="'+x.id+'" onclick="editInstitution(this.dataset.id)">编辑</button>':'')+'</div>'+'</article>'+render(x.id,depth+1)).join('');
  box.innerHTML=render('root',0)||'<div class="empty">没有匹配的机构。可清除搜索或调整筛选条件。</div>';
  const count=document.getElementById('institutionCount'),levels=document.getElementById('institutionLevelCount'),deps=document.getElementById('institutionDepartmentCount');
  if(count)count.textContent=rows.length;if(levels)levels.textContent=new Set(rows.map(x=>x.level)).size;if(deps)deps.textContent=rows.filter(x=>x.category==='department').length;
 }catch(e){box.innerHTML='<div class="empty">机构目录读取失败：'+escapeText(e.message)+'</div>'}
}
async function openInstitutionWorkspace(id){window.xhActiveInstitutionId=id;window.xhSelectedInstitutionId=id;openPage('institutionWorkspace')}
async function loadInstitutionWorkspace(id){
 const profile=document.getElementById('institutionWorkspaceProfile'),childrenBox=document.getElementById('institutionWorkspaceChildren'),filesBox=document.getElementById('institutionWorkspaceFiles'),actions=document.getElementById('institutionWorkspaceActions');
 if(!id){if(profile)profile.innerHTML='<div class="empty">尚未选择机构。请从国家机构目录进入。</div>';return}
 [profile,childrenBox,filesBox].forEach(x=>{if(x)x.innerHTML='<div class="empty">正在读取云端资料…</div>'});
 try{
  const rows=await xhApi('/rest/v1/institutions?select=id,parent_id,category,name,level,nature,responsibilities,composition,created_at&active=eq.true');
  window.xhInstitutionMap=Object.fromEntries(rows.map(x=>[x.id,x.name]));
  const item=rows.find(x=>x.id===id);if(!item)throw new Error('机构不存在、已停用或当前账户无权读取');
  const parent=rows.find(x=>x.id===item.parent_id),children=rows.filter(x=>x.parent_id===id);
  const crumb=[];let cursor=item,guard=0;while(cursor&&guard++<12){crumb.unshift(cursor);cursor=rows.find(x=>x.id===cursor.parent_id)}
  const crumbBox=document.getElementById('institutionWorkspaceBreadcrumb');
  if(crumbBox)crumbBox.innerHTML=crumb.map((x,i)=>(i?'<span>›</span>':'')+'<button class="'+(i===crumb.length-1?'current':'')+'" data-id="'+x.id+'" onclick="openInstitutionWorkspace(this.dataset.id)">'+escapeText(x.name)+'</button>').join('');
  const files=xhProfile()?await xhApi('/rest/v1/file_records?select=id,file_name,mime_type,size_bytes,archive_type,visibility,created_at&institution_id=eq.'+encodeURIComponent(id)+'&order=created_at.desc&limit=12'):[];
  const title=document.getElementById('institutionWorkspaceTitle'),subtitle=document.getElementById('institutionWorkspaceSubtitle');
  if(title)title.textContent=item.name;
  if(subtitle)subtitle.textContent=(item.nature||'国家机构')+' · '+(parent?'上级：'+parent.name:'国家最高层级机构');
  document.getElementById('workspaceChildCount').textContent=children.length;
  document.getElementById('workspaceFileCount').textContent=files.length;
  document.getElementById('workspaceLevel').textContent='第 '+item.level+' 层';
  const edit=document.getElementById('workspaceEditButton');if(edit)edit.hidden=!canEditMasterData();
  if(profile)profile.innerHTML='<div class="workspace-profile-top"><span>'+escapeText(item.category||'国家机构')+'</span><b>第 '+item.level+' 层</b></div><h3>'+escapeText(item.name)+'</h3><p><b>机构性质</b>：'+escapeText(item.nature||'尚未登记')+'</p><p><b>上级机构</b>：'+escapeText(parent?.name||'国家最高层级')+'</p><div class="workspace-description"><b>主要职责</b><p>'+escapeText(item.responsibilities||'尚未登记职责')+'</p></div><div class="workspace-description"><b>机构组成</b><p>'+escapeText(item.composition||'尚未登记组成')+'</p></div>';
  if(childrenBox)childrenBox.innerHTML=children.map(x=>'<button class="workspace-child" data-id="'+x.id+'" onclick="openInstitutionWorkspace(this.dataset.id)"><small>'+escapeText(x.nature||x.category||'下辖单位')+'</small><b>'+escapeText(x.name)+'</b><span>查看下级工作台 ›</span></button>').join('')||'<div class="empty">当前机构暂无登记的下辖单位。</div>';
  if(filesBox)filesBox.innerHTML=files.map(x=>'<article class="workspace-file"><div><b>'+escapeText(x.file_name)+'</b><small>'+escapeText(XH_ARCHIVE_TYPE_LABELS[x.archive_type]||x.archive_type)+' · '+formatFileSize(Number(x.size_bytes)||0)+' · '+escapeText(new Date(x.created_at).toLocaleDateString())+'</small></div><div class="workspace-file-actions"><button data-id="'+x.id+'" onclick="previewCloudFile(this.dataset.id)">预览</button><button data-id="'+x.id+'" onclick="downloadCloudFile(this.dataset.id)">下载</button></div></article>').join('')||'<div class="empty">本机构尚无已登记的云端关联档案。</div>';
  if(actions){
   const common=[['文件档案','files','上传与管理机构文件'],['国家公文','officialDocs','起草、发布与查阅公文'],['机关会议','meetings','安排会议与形成纪要'],['内部通讯','communications','部门工作联络'],['机构档案','archive','查阅机构历史与资料']];
   const special=item.category==='judiciary'||item.category==='court'?[['法律法规','laws','法律制度与规范文本'],['监督审计','audit','依法记录管理行为']]:item.category==='legislature'?[['议会事务','parliament','议案审议与议事流程'],['模拟表决','voting','议题表决与结果统计']]:item.category==='military'?[['会议中心','meetings','军事行政会议与纪要'],['国家公文','officialDocs','军事行政公文目录']]:[];
   actions.innerHTML=[...special,...common].map((a,i)=>'<button class="workspace-action" onclick="openWorkspaceModule(\''+a[1]+'\',\''+id+'\')"><span>'+String(i+1).padStart(2,'0')+'</span><b>'+a[0]+'</b><small>'+a[2]+'</small><em>进入 ›</em></button>').join('');
  }
 }catch(e){if(profile)profile.innerHTML='<div class="empty">工作台读取失败：'+escapeText(e.message)+'</div>'}
}
async function openWorkspaceModule(page,id){
 window.xhSelectedInstitutionId=id;openPage(page);
 if(page==='archive'){
  await renderArchive();const select=document.getElementById('archiveInstitutionFilter');
  if(select){select.value=id;await renderArchive()}
 }
 if(page==='files'){
  await loadInstitutionChoices();const select=document.getElementById('cloudArchiveInstitution');
  if(select)select.value=id;const kind=document.getElementById('cloudArchiveType');
  if(kind)kind.value='institution';await loadCloudFiles();
 }
}

async function openInstitutionDetail(id){
 try{
  const rows=await xhApi('/rest/v1/institutions?select=id,parent_id,name,category,level,nature,responsibilities,composition,created_at&active=eq.true&id=eq.'+encodeURIComponent(id)+'&limit=1'),x=rows?.[0];if(!x)return;
  const all=await xhApi('/rest/v1/institutions?select=id,parent_id,name&active=eq.true'),parent=all.find(v=>v.id===x.parent_id),children=all.filter(v=>v.parent_id===id);
  showDetail(x.name,'机构层级：第 '+x.level+' 层\n机构性质：'+(x.nature||x.category)+'\n上级机构：'+(parent?.name||'国家最高层级')+'\n下辖机构：'+(children.map(v=>v.name).join('、')||'暂无登记')+'\n\n主要职责：\n'+(x.responsibilities||'暂无')+'\n\n机构组成：\n'+(x.composition||'暂无'));
 }catch(e){showDetail('机构资料读取失败',e.message)}
}
async function openInstitutionArchive(id){
 window.xhSelectedInstitutionId=id;openPage('archive');await renderArchive();
 const select=document.getElementById('archiveInstitutionFilter');
 if(select){select.value=id;await renderArchive()}
}

async function loadInstitutionEditor(id){
 if(!canEditMasterData())return;
 const rows=await xhApi('/rest/v1/institutions?select=id,parent_id,category,name,level,nature,responsibilities,composition,display_order,active&active=eq.true&order=display_order.asc');
 const x=id?rows.find(v=>v.id===id):null;
 const modal=document.getElementById('institutionEditor');if(!modal)return;
 document.getElementById('institutionEditId').value=x?.id||'';
 document.getElementById('institutionEditName').value=x?.name||'';
 document.getElementById('institutionEditNature').value=x?.nature||'';
 document.getElementById('institutionEditCategory').value=x?.category||'central';
 document.getElementById('institutionEditLevel').value=x?.level||1;
 document.getElementById('institutionEditParent').innerHTML='<option value="">无上级机构 / 顶层</option>'+rows.filter(v=>v.id!==id).map(v=>'<option value="'+v.id+'" '+(x?.parent_id===v.id?'selected':'')+'>'+escapeText(v.name)+'</option>').join('');
 document.getElementById('institutionEditResponsibilities').value=x?.responsibilities||'';
 document.getElementById('institutionEditComposition').value=x?.composition||'';
 document.getElementById('institutionEditOrder').value=x?.display_order||0;
 modal.classList.add('open');
}
function editInstitution(id){loadInstitutionEditor(id).catch(e=>alert('打开编辑器失败：'+e.message))}
async function saveInstitutionEditor(){
 if(!canEditMasterData())return;
 const id=val('institutionEditId'),name=val('institutionEditName').trim(),parent=val('institutionEditParent')||null;
 if(!name){alert('机构名称不能为空');return}
 if(parent===id){alert('机构不能将自身设为上级机构');return}
 if(id&&parent){const check=await xhApi('/rest/v1/institutions?select=id,parent_id&active=eq.true');let cursor=parent,seen=new Set();while(cursor&&!seen.has(cursor)){if(cursor===id){alert('不能将机构设置到自己的下级机构之下');return}seen.add(cursor);cursor=check.find(v=>v.id===cursor)?.parent_id||null}}
 const row={name,parent_id:parent,category:val('institutionEditCategory'),level:Number(val('institutionEditLevel'))||1,nature:val('institutionEditNature'),responsibilities:val('institutionEditResponsibilities'),composition:val('institutionEditComposition'),display_order:Number(val('institutionEditOrder'))||0,active:true,updated_at:new Date().toISOString()};
 try{
  if(id)await xhApi('/rest/v1/institutions?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(row)});
  else await xhApi('/rest/v1/institutions',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify(row)});
  closeInstitutionEditor();await xhLoadCloudContent();await renderInstitutionDirectory();await xhAudit(id?'institution.update':'institution.create','institutions',id||name,{name,parent_id:parent});document.getElementById('institutionAdminStatus').textContent='机构资料已保存至云端';
 }catch(e){alert('保存失败：'+e.message)}
}
async function deactivateInstitution(){
 if(!canEditMasterData())return;const id=val('institutionEditId');if(!id)return;
 if(!await xhConfirm('停用该机构？已有档案记录不会删除。'))return;
 try{await xhApi('/rest/v1/institutions?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({active:false,updated_at:new Date().toISOString()})});closeInstitutionEditor();await xhLoadCloudContent();await renderInstitutionDirectory();document.getElementById('institutionAdminStatus').textContent='机构已停用；历史档案保留。'}catch(e){alert('停用失败：'+e.message)}
}
function closeInstitutionEditor(){document.getElementById('institutionEditor')?.classList.remove('open')}
async function loadArchiveCategories(){
 const box=document.getElementById('archiveCategoryAdminList');
 try{
  const rows=await xhApi('/rest/v1/archive_categories?select=id,category_key,title,description,display_order,active&active=eq.true&order=display_order.asc');
  if(box)box.innerHTML=rows.map(x=>'<div class="category-admin-row"><b>'+escapeText(x.title)+'</b><small>'+escapeText(x.category_key)+'</small><button data-id="'+x.id+'" onclick="editArchiveCategory(this.dataset.id)">编辑</button></div>').join('')||'<p>暂无档案分类</p>';
  const archiveSelect=document.getElementById('archiveCategory'),fileSelect=document.getElementById('cloudArchiveType');
  if(archiveSelect){const keep=archiveSelect.value;archiveSelect.innerHTML='<option value="all">全部档案类别</option>'+rows.map(x=>'<option value="'+escapeText(x.category_key)+'">'+escapeText(x.title)+'</option>').join('');archiveSelect.value=rows.some(x=>x.category_key===keep)?keep:'all'}
  if(fileSelect){const keep=fileSelect.value;fileSelect.innerHTML=rows.map(x=>'<option value="'+escapeText(x.category_key)+'">'+escapeText(x.title)+'</option>').join('');fileSelect.value=rows.some(x=>x.category_key===keep)?keep:(rows[0]?.category_key||'personal')}
 }catch(e){if(box)box.textContent='分类读取失败：'+e.message}
}
async function editArchiveCategory(id){
 const rows=await xhApi('/rest/v1/archive_categories?select=id,category_key,title,description,display_order&id=eq.'+encodeURIComponent(id)+'&limit=1'),x=rows?.[0];if(!x)return;
 const title=await xhPrompt('修改档案分类名称',x.title);if(title===null||!title.trim())return;
 const description=await xhPrompt('修改分类说明',x.description||'');if(description===null)return;
 try{await xhApi('/rest/v1/archive_categories?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({title:title.trim(),description,updated_at:new Date().toISOString()})});await loadArchiveCategories()}catch(e){alert('修改失败：'+e.message)}
}
async function addArchiveCategory(){
 if(!canEditMasterData())return;
 const key=await xhPrompt('新分类英文键（仅小写字母、数字和下划线）');if(!key||!/^[a-z][a-z0-9_]{1,30}$/.test(key))return alert('分类键格式不正确');
 const title=await xhPrompt('分类名称');if(!title?.trim())return;
 const description=await xhPrompt('分类说明')||'';
 try{await xhApi('/rest/v1/archive_categories',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({category_key:key,title:title.trim(),description,display_order:100})});await loadArchiveCategories();alert('档案分类已新增')}catch(e){alert('新增失败：'+e.message)}
}



async function loadInstitutionChoices(){
 const select=document.getElementById('cloudArchiveInstitution');if(!select)return;
 try{
  const rows=await xhApi('/rest/v1/institutions?select=id,name,parent_id,category,level&active=eq.true&order=display_order.asc');
  window.xhInstitutionMap=Object.fromEntries(rows.map(x=>[x.id,x.name]));
  const keep=select.value;
  select.innerHTML='<option value="">个人档案 / 不归属机构</option>'+rows.map(x=>'<option value="'+escapeText(x.id)+'">'+escapeText(x.name)+'</option>').join('');
  if([...select.options].some(x=>x.value===keep))select.value=keep;
 }catch(e){console.warn('Institution choices unavailable',e)}
}



function openWorkspacePasswordRecovery(){document.getElementById('accountWorkspace').hidden=true;showForgotPassword()}

