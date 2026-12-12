/* 玄华前端模块：职责单一，保持全局函数兼容旧页面事件。 */
function renderCitizenDashboard(){
 const p=xhProfile(),set=(id,v)=>{const e=document.getElementById(id);if(e)e.textContent=v};
 set('citizenAvatar',(p?.display_name||p?.username||'玄').slice(0,1));
 set('citizenDisplayName',p?.display_name||p?.username||'玄华公民');
 set('citizenRole',p?(p.role==='superadmin'?'总管理员':p.role==='official'?'国家机关工作人员':'注册公民'):'访客模式 · 请登录账户');
 set('citizenDepartment',p?[p.area,p.department].filter(Boolean).join(' · ')||'尚未填写地区或部门':'登录后可查看个人账户资料');
}

function renderExecutiveDesk(){
 const p=xhProfile(),d=xhData(),items=plannerVisibleItems().filter(x=>!x.done).sort((a,b)=>(a.when||'').localeCompare(b.when||''));
 loadGovernmentTaskSummary();
 const set=(id,v)=>{const e=document.getElementById(id);if(e)e.textContent=v};
 set('executiveUser',p?(p.display_name||p.username)+' · '+(p.role==='superadmin'?'总管理员':p.role==='official'?'授权官员':'公民账户'):'访客浏览模式');
 set('execNoticeCount',(d.notices||[]).length);set('execInstitutionCount',(d.institutions||[]).length);set('execTaskCount',items.length);
 const task=document.getElementById('executiveTasks');if(task)task.innerHTML=items.slice(0,5).map(x=>'<div class="executive-task"><span class="task-dot"></span><div><b>'+escapeText(x.title)+'</b><small>'+escapeText(x.when?new Date(x.when).toLocaleString():'未设置时间')+'</small></div><span class="task-level">'+(x.priority==='urgent'?'紧急':x.priority==='high'?'重要':'普通')+'</span></div>').join('')||'<div class="executive-empty">暂无待办事项，当前工作安排较为清晰。</div>';
 const news=document.getElementById('executiveNotices');if(news){news.innerHTML=(d.notices||[]).slice().reverse().slice(0,4).map(x=>'<div class="executive-news-row"><span>政务公告</span><b>'+escapeText(x.title||'未命名公告')+'</b></div>').join('')||'<div class="executive-empty">暂未登记公告。</div>'}
}

let xhGovernmentTasks=[],xhGovernmentTaskFilter='all',xhGovernmentTaskDepartments=[];
function canManageGovernmentTask(action){const p=xhProfile();return !!p&&p.active&&(p.role==='superadmin'||(p.role==='official'&&safeGet('xh_cloud_scopes',[]).some(s=>(s.module==='governance_tasks'||s.module==='*')&&s['can_'+action])))}
function isDepartmentTaskOfficial(row){const p=xhProfile();return !!p&&p.active&&p.role==='official'&&(row.assigned_to?row.assigned_to===p.id:!!p.department&&p.department===row.assigned_department)}

function closeGovernmentTaskDossier(){
 const overlay=document.getElementById('governmentTaskDossier');if(overlay)overlay.hidden=true;
}
async function openGovernmentTaskDossier(id){
 const row=xhGovernmentTasks.find(x=>x.id===id);if(!row)return;
 const overlay=document.getElementById('governmentTaskDossier'),summary=document.getElementById('taskDossierSummary'),history=document.getElementById('taskDossierHistory');
 if(!overlay||!summary||!history)return;
 overlay.hidden=false;
 document.getElementById('taskDossierTitle').textContent=row.title||'政务任务卷宗';
 document.getElementById('taskDossierId').textContent='卷宗编号 '+String(row.id).slice(0,8).toUpperCase();
 const due=row.due_at?new Date(row.due_at).toLocaleString():'未设定';
 const source=row.source_meeting_id?'国家会议：'+(row.source_reference||row.source_meeting_id):(row.source_reference||'一般工作部署');
 summary.innerHTML='<div><span>承办部门</span><b>'+escapeText(row.assigned_department)+'</b></div><div><span>办理状态</span><b>'+escapeText(governmentTaskStatusLabel(row.status))+'</b></div><div><span>办理期限</span><b>'+escapeText(due)+'</b></div><div><span>优先级</span><b>'+escapeText(row.priority==='urgent'?'紧急':row.priority==='high'?'重要':row.priority==='low'?'一般（较低）':'普通')+'</b></div><div class="task-dossier-wide"><span>任务要求</span><p>'+escapeText(row.description||'暂无详细要求')+'</p></div><div class="task-dossier-wide"><span>任务依据</span><p>'+escapeText(source)+'</p></div><div class="task-dossier-wide"><span>当前进度</span><b>'+Math.max(0,Math.min(100,Number(row.progress)||0))+'%</b><p>'+escapeText(row.progress_note||'暂无部门反馈')+'</p></div>'+(row.review_note?'<div class="task-dossier-wide"><span>最近审核意见</span><p>'+escapeText(row.review_note)+'</p></div>':'');
 history.innerHTML='<div class="executive-empty">正在读取真实办理记录…</div>';
 try{
  const events=await xhApi('/rest/v1/audit_logs?select=id,actor_id,action,detail,created_at&module=eq.governance_tasks&record_id=eq.'+encodeURIComponent(id)+'&order=created_at.asc&limit=100');
  const labels={'governance_task.created':'任务登记','governance_task.workflow.transition':'办理状态变更','governance_task.progress.updated':'部门进度反馈'};
  history.innerHTML=(events||[]).map(event=>{
   const d=event.detail||{},action=labels[event.action]||event.action;
   let body='';
   if(event.action==='governance_task.created')body='登记任务：'+(d.title||row.title)+' · 承办部门：'+(d.department||row.assigned_department);
   else if(event.action==='governance_task.workflow.transition')body=(governanceTaskStatusLabel(d.from)||d.from||'')+' → '+(governanceTaskStatusLabel(d.to)||d.to||'')+(d.review_note?'\n审核意见：'+d.review_note:'')+(d.progress!==undefined?'\n办理进度：'+d.progress+'%':'');
   else if(event.action==='governance_task.progress.updated')body='办理进度更新为 '+(d.progress??'—')+'%'+(d.progress_note?'\n办理说明：'+d.progress_note:'');
   else body=JSON.stringify(d);
   return '<article class="task-history-event"><span class="task-history-node"></span><div class="task-history-content"><div><b>'+escapeText(action)+'</b><time>'+escapeText(event.created_at?new Date(event.created_at).toLocaleString():'时间未知')+'</time></div><p>'+escapeText(body)+'</p><small>办理账户：'+escapeText(event.actor_id?String(event.actor_id).slice(0,8).toUpperCase():'系统')+'</small></div></article>';
  }).join('')||'<div class="executive-empty">尚无可显示的云端办理记录。</div>';
 }catch(e){history.innerHTML='<div class="executive-empty">卷宗正文已载入，但办理历史读取失败：'+escapeText(e.message||'权限或网络错误')+'</div>'}
}

function governmentTaskStatusLabel(status){return ({draft:'待签发',issued:'待部门承办',accepted:'已接收',in_progress:'办理中',submitted_for_review:'已提交 · 待验收',returned:'退回补正',completed:'已办结',cancelled:'已取消'})[status]||'状态未知'}
function governmentTaskIsOverdue(row){return !!row.due_at&&!['completed','cancelled'].includes(row.status)&&new Date(row.due_at).getTime()<Date.now()}
async function loadGovernmentTaskDepartments(){
 const select=document.getElementById('governmentTaskDepartment'),board=document.getElementById('cabinetDepartmentBoard');
 try{
  const rows=await xhApi('/rest/v1/institutions?select=id,name,responsibilities,composition,display_order&category=eq.department&active=eq.true&order=display_order.asc');
  xhGovernmentTaskDepartments=rows||[];
  if(select)select.innerHTML='<option value="">请选择承办部门</option>'+rows.map(x=>'<option value="'+escapeText(x.name)+'">'+escapeText(x.name)+'</option>').join('');
  if(board)board.innerHTML=rows.map(x=>'<article class="department-row"><div><b>'+escapeText(x.name)+'</b><small>'+escapeText(x.responsibilities||'职责资料待补充')+'</small></div><button data-title="'+escapeText(x.name)+'" data-body="'+escapeText(x.responsibilities||'职责资料待补充')+'" onclick="showDetail(this.dataset.title,this.dataset.body)">职责</button></article>').join('')||'<div class="executive-empty">机构名录中暂无启用的中央行政部门。</div>';
 }catch(e){if(select)select.innerHTML='<option value="">部门名录读取失败</option>';if(board)board.textContent='读取部门名录失败：'+e.message}
}
async function loadGovernmentTaskSources(){
 const type=document.getElementById('governmentTaskSourceType')?.value||'none',select=document.getElementById('governmentTaskSource');
 if(!select)return;
 select.disabled=type==='none';select.innerHTML='<option value="">'+(type==='none'?'无需关联依据':'正在读取可用依据…')+'</option>';
 if(type==='none')return;
 try{
  let rows=[];
  if(type==='meeting')rows=await xhApi('/rest/v1/xh_meetings?select=id,title,completed_at&workflow_status=eq.completed&order=completed_at.desc&limit=100');
  else if(type==='document')rows=await xhApi('/rest/v1/documents?select=id,title,created_at&module=eq.official_docs&status=eq.published&order=created_at.desc&limit=100');
  else rows=await xhApi('/rest/v1/parliament_items?select=id,title,created_at&status=eq.approved&order=created_at.desc&limit=100');
  select.innerHTML='<option value="">选择依据（可不选）</option>'+rows.map(x=>'<option value="'+x.id+'">'+escapeText(x.title)+'</option>').join('');
 }catch(e){select.innerHTML='<option value="">依据读取失败：'+escapeText(e.message)+'</option>'}
}
async function createGovernmentTask(){
 const p=xhProfile(),status=document.getElementById('governmentTaskCreateStatus');
 if(!p){status.textContent='请先登录云端账户';return}
 if(!canManageGovernmentTask('create')){status.textContent='当前账户没有创建部门任务的权限';return}
 const title=val('governmentTaskTitle'),department=val('governmentTaskDepartment'),description=val('governmentTaskDescription'),due=document.getElementById('governmentTaskDue').value,priority=document.getElementById('governmentTaskPriority').value,type=document.getElementById('governmentTaskSourceType').value,source=document.getElementById('governmentTaskSource').value;
 if(title.length<3||!department||description.length<10){status.textContent='请填写至少3字的标题、承办部门及不少于10字的工作要求';return}
 let sourceMeetingId=null,sourceReference='';
 if(source){
  const option=document.getElementById('governmentTaskSource').selectedOptions[0],label=option?.textContent||'';
  if(type==='meeting'){sourceMeetingId=source;sourceReference='国家会议依据：'+label+'（'+source+'）'}
  else sourceReference=(type==='document'?'国家公文依据：':'议会决定依据：')+label+'（'+source+'）';
 }
 const payload={title,description,assigned_department:department,assigned_to:null,due_at:due?new Date(due).toISOString():null,priority,source_meeting_id:sourceMeetingId,source_reference:sourceReference,status:'draft',progress:0,created_by:p.id};
 try{
  const rows=await xhApi('/rest/v1/governance_tasks?select=id',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(payload)});
  const id=rows?.[0]?.id;if(!id)throw new Error('任务草案已保存，但未返回任务编号');
  if(canManageGovernmentTask('update')){
   await xhApi('/rest/v1/governance_tasks?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:'issued'})});
   status.textContent='任务已正式签发，承办部门可在本部门账户中接收办理';
  }else status.textContent='任务草案已保存，尚待具有签发权限的账户正式下达';
  document.getElementById('governmentTaskTitle').value='';document.getElementById('governmentTaskDescription').value='';document.getElementById('governmentTaskDue').value='';document.getElementById('governmentTaskPriority').value='normal';document.getElementById('governmentTaskSourceType').value='none';await loadGovernmentTaskSources();
  await loadGovernmentTasks();
 }catch(e){status.textContent='保存或签发失败：'+e.message}
}
function filterGovernmentTasks(filter,button){
 xhGovernmentTaskFilter=filter;
 document.querySelectorAll('[data-task-filter]').forEach(x=>x.classList.toggle('active',x===button));
 renderGovernmentTasksList();
}
function governmentTaskActionButtons(row){
 const manager=canManageGovernmentTask('update'),worker=isDepartmentTaskOfficial(row),id=escapeText(row.id),btn=(label,action,cls='')=>'<button class="'+cls+'" data-id="'+id+'" data-action="'+action+'" onclick="handleGovernmentTaskAction(this.dataset.id,this.dataset.action)">'+label+'</button>';
 const actions=[];
 if(manager&&row.status==='draft')actions.push(btn('正式签发','issue','task-action-primary'));
 if(worker&&row.status==='issued')actions.push(btn('接收任务','accept','task-action-primary'));
 if(worker&&row.status==='accepted')actions.push(btn('开始办理','start','task-action-primary'));
 if(worker&&row.status==='returned')actions.push(btn('重新办理','start','task-action-primary'));
 if(worker&&row.status==='in_progress')actions.push(btn('更新进度','progress'),btn('提交办理报告','submit','task-action-primary'));
 if(manager&&row.status==='submitted_for_review')actions.push(btn('验收办结','complete','task-action-primary'),btn('退回补正','return'));
 if(manager&&!['completed','cancelled','submitted_for_review'].includes(row.status))actions.push(btn('取消任务','cancel','task-action-danger'));
 return actions.join('')||'<span class="task-no-action">当前账户暂无可执行操作</span>';
}
async function loadGovernmentTasks(){
 const e=document.getElementById('governmentTaskList');if(!e)return;
 if(!xhProfile()){e.innerHTML='<div class="executive-empty">请登录后查看部门任务。</div>';return}
 e.innerHTML='<div class="executive-empty">正在读取云端政务任务台账…</div>';
 const panel=document.getElementById('governmentTaskCreatePanel');if(panel)panel.hidden=!canManageGovernmentTask('create');
 try{
  xhGovernmentTasks=await xhApi('/rest/v1/governance_tasks?select=id,title,description,assigned_department,assigned_to,priority,due_at,source_meeting_id,source_reference,status,progress,progress_note,review_note,created_by,created_at,updated_at,accepted_at,submitted_at,completed_at&order=due_at.asc.nullslast&limit=300');
  const rows=xhGovernmentTasks,overdue=rows.filter(governmentTaskIsOverdue).length;
  const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=String(v)};
  set('governmentTaskTotal',rows.length);set('governmentTaskPending',rows.filter(x=>['draft','issued','submitted_for_review'].includes(x.status)).length);set('governmentTaskOverdue',overdue);set('governmentTaskCompleted',rows.filter(x=>x.status==='completed').length);
  renderGovernmentTasksList();
  await loadGovernmentTaskSummary();
 }catch(err){e.innerHTML='任务台账读取失败：'+escapeText(err.message)}
}
async function handleGovernmentTaskAction(id,action){
 const row=xhGovernmentTasks.find(x=>x.id===id);if(!row)return;
 const patch={};
 if(action==='issue')patch.status='issued';
 else if(action==='accept')patch.status='accepted';
 else if(action==='start')patch.status='in_progress';
 else if(action==='progress'){
  const value=await xhPrompt('填写当前办理进度（1—99）：',String(Math.max(1,Math.min(99,row.progress||1))),{title:'更新任务进度'});
  if(value===null)return;const n=Number(value);if(!Number.isInteger(n)||n<1||n>99)return xhToast('进度必须为1至99的整数');if(n<Number(row.progress||0))return xhToast('办理进度不能低于此前已登记的进度');
  const note=await xhPrompt('填写本次办理情况：',row.progress_note||'',{title:'进度情况说明'});if(note===null)return;if(note.trim().length<3)return xhToast('进度说明至少需要3个字');
  patch.progress=n;patch.progress_note=note.trim();
 }else if(action==='submit'){
  const note=await xhPrompt('填写正式办理报告（至少10字）：',row.progress_note||'',{title:'提交办理报告'});if(note===null)return;if(note.trim().length<10)return xhToast('办理报告至少需要10个字');
  patch.status='submitted_for_review';patch.progress=100;patch.progress_note=note.trim();
 }else if(action==='return'||action==='complete'){
  const note=await xhPrompt(action==='return'?'填写退回补正意见（至少10字）：':'填写验收结论（至少10字）：','',{title:action==='return'?'退回任务补正':'任务验收办结'});if(note===null)return;if(note.trim().length<10)return xhToast('办理意见至少需要10个字');
  patch.status=action==='return'?'returned':'completed';patch.review_note=note.trim();
 }else if(action==='cancel'){
  if(!await xhConfirm('确定取消这项部门任务？取消后任务将保留在台账中。'))return;
  patch.status='cancelled';
 }else return;
 try{
  await xhApi('/rest/v1/governance_tasks?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(patch)});
  await loadGovernmentTasks();
  await loadGovernmentTaskSummary();
 }catch(e){xhToast('办理操作未成功：'+e.message)}
}
async function loadGovernmentTaskSummary(){
 const host=document.getElementById('executiveGovernmentTasks');if(!host)return;
 if(!xhProfile()){host.innerHTML='<div class="executive-empty">登录后读取部门执行任务。</div>';const inbox=document.getElementById('executiveTaskApprovals');if(inbox)inbox.innerHTML='<div class="executive-empty">请登录后查看待审批事项。</div>';return}
 try{
  const rows=await xhApi('/rest/v1/governance_tasks?select=id,title,description,assigned_department,assigned_to,due_at,status,priority,progress,progress_note,review_note,created_by,created_at,updated_at,accepted_at,submitted_at,completed_at&order=due_at.asc.nullslast&limit=100');
  xhGovernmentTasks=Array.isArray(rows)?rows:[];
  const open=rows.filter(x=>!['completed','cancelled'].includes(x.status));
  host.innerHTML=open.slice(0,4).map(x=>'<div class="executive-task government-task-summary"><span class="task-dot"></span><div><b>'+escapeText(x.title)+'</b><small>'+escapeText(x.assigned_department)+' · '+escapeText(governmentTaskStatusLabel(x.status))+' · '+escapeText(x.due_at?new Date(x.due_at).toLocaleDateString():'未设期限')+'</small></div><span class="task-level">'+(governmentTaskIsOverdue(x)?'逾期':x.priority==='urgent'?'紧急':Number(x.progress||0)+'%')+'</span></div>').join('')||'<div class="executive-empty">目前没有尚未办结的部门任务。</div>';
  const inbox=document.getElementById('executiveTaskApprovals');
  if(inbox){
   if(!canManageGovernmentTask('update'))inbox.innerHTML='<div class="executive-empty">当前账户没有国家任务审核权限。</div>';
   else{
    const pending=rows.filter(x=>x.status==='submitted_for_review');
    inbox.innerHTML=pending.map(x=>'<article class="executive-approval-card"><div><b>'+escapeText(x.title)+'</b><small>'+escapeText(x.assigned_department)+' · 提交办结审核 · '+escapeText(x.submitted_at?new Date(x.submitted_at).toLocaleString():'提交时间待同步')+'</small><p>'+escapeText(x.progress_note||'承办部门尚未填写办结报告')+'</p></div><div class="executive-approval-actions"><button data-id="'+escapeText(x.id)+'" onclick="openGovernmentTaskDossier(this.dataset.id)">查看卷宗</button><button class="approve" data-id="'+escapeText(x.id)+'" onclick="handleGovernmentTaskAction(this.dataset.id,\'complete\')">验收办结</button><button data-id="'+escapeText(x.id)+'" onclick="handleGovernmentTaskAction(this.dataset.id,\'return\')">退回补正</button></div></article>').join('')||'<div class="executive-empty">目前没有等待总统工作台审核的部门办结申请。</div>';
   }
  }
 }catch(e){host.innerHTML='<div class="executive-empty">任务督办数据暂不可用：'+escapeText(e.message)+'</div>'}
}

function renderCabinetSummary(){const e=document.querySelector('#cabinet .cabinet-emblem');if(e)e.textContent=xhProfile()?'全国部长会议 · '+(xhProfile().display_name||'当前账户'):'全国部长会议 · 访客浏览';loadGovernmentTaskDepartments()}
