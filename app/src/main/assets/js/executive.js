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

let xhGovernmentTasks=[],xhGovernmentTaskFilter='all',xhGovernmentTaskDepartments=[],xhGovernmentTaskLoadToken=0,xhGovernmentTaskSummaryToken=0,xhGovernmentTaskDossierToken=0;
const xhGovernmentTaskBusy=new Set();
function canManageGovernmentTask(action){const p=xhProfile();return !!p&&p.active&&(p.role==='superadmin'||(p.role==='official'&&safeGet('xh_cloud_scopes',[]).some(s=>(s.module==='governance_tasks'||s.module==='*')&&s['can_'+action])))}
function isDepartmentTaskOfficial(row){const p=xhProfile();return !!p&&p.active&&p.role==='official'&&(row.assigned_to?row.assigned_to===p.id:!!p.department&&p.department===row.assigned_department)}

function closeGovernmentTaskDossier(){
 xhGovernmentTaskDossierToken++;
 const overlay=document.getElementById('governmentTaskDossier');if(overlay)overlay.hidden=true;
}
async function openGovernmentTaskDossier(id){
 let row=xhGovernmentTasks.find(x=>x.id===id);
 const token=++xhGovernmentTaskDossierToken;
 const overlay=document.getElementById('governmentTaskDossier'),summary=document.getElementById('taskDossierSummary'),history=document.getElementById('taskDossierHistory');
 if(!overlay||!summary||!history)return;
 if(!row){
  overlay.hidden=false;history.innerHTML='<div class="executive-empty">正在读取任务卷宗…</div>';
  try{
   const found=await xhApi('/rest/v1/governance_tasks?select=id,title,description,assigned_department,assigned_to,priority,due_at,source_meeting_id,source_reference,status,progress,progress_note,review_note,created_by,created_at,updated_at,issued_by,issued_at,accepted_at,submitted_at,completed_at&id=eq.'+encodeURIComponent(id)+'&limit=1');
   if(token!==xhGovernmentTaskDossierToken||overlay.hidden)return;
   row=Array.isArray(found)?found[0]:null;
   if(!row){history.innerHTML='<div class="executive-empty">当前账户无权查看该任务，或任务已不存在。</div>';return}
   xhGovernmentTasks.push(row);
  }catch(error){if(token===xhGovernmentTaskDossierToken&&!overlay.hidden)history.innerHTML='<div class="executive-empty">任务卷宗读取失败：'+escapeText(error.message||'网络或权限错误')+'</div>';return}
 }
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
  if(token!==xhGovernmentTaskDossierToken||overlay.hidden)return;
  history.innerHTML=(events||[]).map(event=>{
   const d=event.detail||{},action=labels[event.action]||event.action;
   let body='';
   if(event.action==='governance_task.created')body='登记任务：'+(d.title||row.title)+' · 承办部门：'+(d.department||row.assigned_department);
   else if(event.action==='governance_task.workflow.transition')body=(governanceTaskStatusLabel(d.from)||d.from||'')+' → '+(governanceTaskStatusLabel(d.to)||d.to||'')+(d.review_note?'\n审核意见：'+d.review_note:'')+(d.progress!==undefined?'\n办理进度：'+d.progress+'%':'');
   else if(event.action==='governance_task.progress.updated')body='办理进度更新为 '+(d.progress??'—')+'%'+(d.progress_note?'\n办理说明：'+d.progress_note:'');
   else body=JSON.stringify(d);
   return '<article class="task-history-event"><span class="task-history-node"></span><div class="task-history-content"><div><b>'+escapeText(action)+'</b><time>'+escapeText(event.created_at?new Date(event.created_at).toLocaleString():'时间未知')+'</time></div><p>'+escapeText(body)+'</p><small>办理账户：'+escapeText(event.actor_id?String(event.actor_id).slice(0,8).toUpperCase():'系统')+'</small></div></article>';
  }).join('')||'<div class="executive-empty">尚无可显示的云端办理记录。</div>';
 }catch(e){if(token===xhGovernmentTaskDossierToken&&!overlay.hidden)history.innerHTML='<div class="executive-empty">卷宗正文已载入，但办理历史读取失败：'+escapeText(e.message||'权限或网络错误')+'</div>'}
}

function governmentTaskIsMine(row){const p=xhProfile();if(!p||!p.active)return false;if(row.assigned_to)return row.assigned_to===p.id;return p.role==='superadmin'&&row.created_by===p.id;}
function governmentTaskStatusLabel(status){return ({draft:'待签发',issued:'待部门承办',accepted:'已接收',in_progress:'办理中',submitted_for_review:'已提交 · 待验收',returned:'退回补正',completed:'已办结',cancelled:'已取消'})[status]||'状态未知'}
function governmentTaskIsOverdue(row){return !!row.due_at&&!['completed','cancelled'].includes(row.status)&&new Date(row.due_at).getTime()<Date.now()}
async function loadGovernmentTaskDepartments(){
 const select=document.getElementById('governmentTaskDepartment'),board=document.getElementById('cabinetDepartmentBoard');
 try{
  const rows=await xhApi('/rest/v1/institutions?select=id,name,responsibilities,composition,display_order&category=eq.department&active=eq.true&order=display_order.asc');
  xhGovernmentTaskDepartments=rows||[];
  const taskDepartmentFilter=document.getElementById('governmentTaskDepartmentFilter');
  if(taskDepartmentFilter){const prior=taskDepartmentFilter.value;taskDepartmentFilter.innerHTML='<option value="all">全部可见部门</option>'+xhGovernmentTaskDepartments.map(x=>'<option value="'+escapeText(x.name)+'">'+escapeText(x.name)+'</option>').join('');taskDepartmentFilter.value=xhGovernmentTaskDepartments.some(x=>x.name===prior)?prior:'all';taskDepartmentFilter.hidden=!(xhProfile()?.role==='superadmin')}
  if(select)select.innerHTML='<option value="">请选择承办部门</option>'+rows.map(x=>'<option value="'+escapeText(x.name)+'">'+escapeText(x.name)+'</option>').join('');
  if(board)board.innerHTML=rows.map(x=>'<article class="department-row"><div><b>'+escapeText(x.name)+'</b><small>'+escapeText(x.responsibilities||'职责资料待补充')+'</small></div><button data-title="'+escapeText(x.name)+'" data-body="'+escapeText(x.responsibilities||'职责资料待补充')+'" onclick="showDetail(this.dataset.title,this.dataset.body)">职责</button></article>').join('')||'<div class="executive-empty">机构名录中暂无启用的中央行政部门。</div>';await loadGovernmentTaskAssignees();
 }catch(e){if(select)select.innerHTML='<option value="">部门名录读取失败</option>';if(board)board.textContent='读取部门名录失败：'+e.message}
}
async function loadGovernmentTaskAssignees(){
 const p=xhProfile(),field=document.getElementById('governmentTaskAssigneeField'),select=document.getElementById('governmentTaskAssignee');
 if(!field||!select)return;
 const allowed=!!p&&p.active&&p.role==='superadmin';
 field.hidden=!allowed;
 if(!allowed){select.value='';select.innerHTML='<option value="">由承办部门统筹办理</option>';return}
 const department=val('governmentTaskDepartment');
 if(!department){select.disabled=true;select.innerHTML='<option value="">请先选择承办部门</option>';return}
 select.disabled=true;select.innerHTML='<option value="">正在读取本部门有效官员…</option>';
 try{
  const rows=await xhApi('/rest/v1/profiles?select=id,username,display_name&role=eq.official&active=eq.true&department=eq.'+encodeURIComponent(department)+'&order=display_name.asc&limit=200');
  select.innerHTML='<option value="">由承办部门统筹办理</option>'+(rows||[]).map(x=>'<option value="'+escapeText(x.id)+'">'+escapeText(x.display_name||x.username||'未命名官员')+'</option>').join('');
  select.disabled=false;
 }catch(e){
  select.innerHTML='<option value="">人员名录读取失败</option>';select.disabled=true;
  xhToast('读取承办人员失败：'+(e.message||'权限或网络错误'));
 }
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
 const assignee=p.role==='superadmin'?val('governmentTaskAssignee'):'';const payload={title,description,assigned_department:department,assigned_to:assignee||null,due_at:due?new Date(due).toISOString():null,priority,source_meeting_id:sourceMeetingId,source_reference:sourceReference,status:'draft',progress:0,created_by:p.id};
 try{
  const rows=await xhApi('/rest/v1/governance_tasks?select=id',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(payload)});
  const id=rows?.[0]?.id;if(!id)throw new Error('任务草案已保存，但未返回任务编号');
  if(canManageGovernmentTask('update')){
   await xhApi('/rest/v1/governance_tasks?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:'issued'})});
   status.textContent='任务已正式签发，承办部门可在本部门账户中接收办理';
  }else status.textContent='任务草案已保存，尚待具有签发权限的账户正式下达';
  document.getElementById('governmentTaskTitle').value='';document.getElementById('governmentTaskDescription').value='';document.getElementById('governmentTaskDue').value='';const assigneeSelect=document.getElementById('governmentTaskAssignee');if(assigneeSelect)assigneeSelect.value='';document.getElementById('governmentTaskPriority').value='normal';document.getElementById('governmentTaskSourceType').value='none';await loadGovernmentTaskSources();
  await loadGovernmentTasks();
 }catch(e){status.textContent='保存或签发失败：'+e.message}
}
function filterGovernmentTasks(filter,button){
 xhGovernmentTaskFilter=filter;
 document.querySelectorAll('[data-task-filter]').forEach(x=>x.classList.toggle('active',x===button));
 renderGovernmentTasksList();
}
function resetGovernmentTaskFilters(){
 const search=document.getElementById('governmentTaskSearch');if(search)search.value='';
 const priority=document.getElementById('governmentTaskPriorityFilter');if(priority)priority.value='all';
 const department=document.getElementById('governmentTaskDepartmentFilter');if(department)department.value='all';
 const all=document.querySelector('[data-task-filter="all"]');filterGovernmentTasks('all',all);
}
function renderGovernmentTasksList(){
 const host=document.getElementById('governmentTaskList');
 if(!host)return;
 const rows=Array.isArray(xhGovernmentTasks)?xhGovernmentTasks:[];
 const filter=xhGovernmentTaskFilter||'all';
 const search=(document.getElementById('governmentTaskSearch')?.value||'').trim().toLocaleLowerCase();
 const priorityFilter=document.getElementById('governmentTaskPriorityFilter')?.value||'all';
 const departmentFilter=document.getElementById('governmentTaskDepartmentFilter')?.value||'all';
 const visible=rows.filter(row=>{
  if(search&&!([row.title,row.description,row.assigned_department,row.progress_note,row.review_note].some(value=>String(value||'').toLocaleLowerCase().includes(search))))return false;
  if(priorityFilter!=='all'&&row.priority!==priorityFilter)return false;
  if(departmentFilter!=='all'&&row.assigned_department!==departmentFilter)return false;
  if(filter==='mine')return governmentTaskIsMine(row);
  if(filter==='active')return ['issued','accepted','in_progress','returned'].includes(row.status);
  if(filter==='submitted')return row.status==='submitted_for_review';
  if(filter==='overdue')return governmentTaskIsOverdue(row);
  if(filter==='completed')return row.status==='completed';
  return true;
 });
 const resultCount=document.getElementById('governmentTaskResultCount');
 if(resultCount){const template=window.xhT?window.xhT('task.filters.count','显示 {shown} 项 / 当前可见 {total} 项'):'显示 {shown} 项 / 当前可见 {total} 项';resultCount.textContent=template.replace('{shown}',String(visible.length)).replace('{total}',String(rows.length));}
 if(!visible.length){
  const labels={all:'当前账户暂无可查看的政务任务。',mine:'当前账户没有明确分派给本人的任务。',active:'目前没有正在办理的部门任务。',submitted:'目前没有等待验收的任务。',overdue:'目前没有逾期任务。',completed:'目前尚无已办结任务。'};
  host.innerHTML='<div class="executive-empty">'+escapeText(labels[filter]||labels.all)+'</div>';
  return;
 }
 host.innerHTML=visible.map(row=>{
  const progress=Math.max(0,Math.min(100,Number(row.progress)||0));
  const due=row.due_at?new Date(row.due_at):null;
  const dueText=due&&!Number.isNaN(due.getTime())?due.toLocaleString():'未设定期限';
  const overdue=governmentTaskIsOverdue(row);
  const priority=row.priority==='urgent'?'紧急':row.priority==='high'?'重要':row.priority==='low'?'较低':'一般';
  const priorityClass=row.priority==='urgent'?'urgent':row.priority==='high'?'high':'normal';
  const status=governmentTaskStatusLabel(row.status);
  const report=row.progress_note?'<p class="task-card-note">'+escapeText(row.progress_note)+'</p>':'';
  return '<article class="government-task-card">'
   +'<div class="government-task-card-top"><div class="government-task-card-title"><span class="task-status-pill status-'+escapeText(row.status)+'">'+escapeText(status)+'</span><h4>'+escapeText(row.title||'未命名任务')+'</h4></div><span class="task-priority-pill priority-'+priorityClass+'">'+priority+'</span></div>'
   +'<div class="government-task-card-meta"><span>承办部门：'+escapeText(row.assigned_department||'未指定')+'</span><span>承办方式：'+(row.assigned_to?'个人指定':'部门统筹')+'</span><span class="'+(overdue?'task-overdue':'')+'">'+(overdue?'已逾期：':'办理期限：')+escapeText(dueText)+'</span></div>'
   +'<div class="government-task-progress"><div><span>办理进度</span><b>'+progress+'%</b></div><div class="government-task-progress-track"><i style="width:'+progress+'%"></i></div></div>'
   +report
   +'<div class="government-task-card-actions"><button class="secondary" data-id="'+escapeText(row.id)+'" onclick="openGovernmentTaskDossier(this.dataset.id)">查看卷宗</button>'+governmentTaskActionButtons(row)+'</div>'
   +'</article>';
 }).join('');
}
function governmentTaskActionButtons(row){
 const manager=canManageGovernmentTask('update'),worker=isDepartmentTaskOfficial(row),id=escapeText(row.id),locked=xhGovernmentTaskBusy.has(row.id),btn=(label,action,cls='')=>'<button class="'+cls+'" data-id="'+id+'" data-action="'+action+'" '+(locked?'disabled aria-busy="true"':'')+' onclick="handleGovernmentTaskAction(this.dataset.id,this.dataset.action)">'+label+'</button>';
 const actions=[];
 if(manager&&row.status==='draft')actions.push(btn('正式签发','issue','task-action-primary'));
 if(worker&&row.status==='issued')actions.push(btn('接收任务','accept','task-action-primary'));
 if(worker&&row.status==='accepted')actions.push(btn('开始办理','start','task-action-primary'));
 if(worker&&row.status==='returned')actions.push(btn('继续补正','start','task-action-primary'));
 if(worker&&row.status==='in_progress')actions.push(btn('更新进度','progress'),btn('提交办理报告','submit','task-action-primary'));
 if(manager&&row.status==='submitted_for_review')actions.push(btn('验收办结','complete','task-action-primary'),btn('退回补正','return'));
 if(manager&&!['completed','cancelled','submitted_for_review'].includes(row.status))actions.push(btn('取消任务','cancel','task-action-danger'));
 return actions.join('')||'<span class="task-no-action">当前账户暂无可执行操作</span>';
}
async function loadGovernmentTasks(){
 const host=document.getElementById('governmentTaskList');if(!host)return;
 const token=++xhGovernmentTaskLoadToken;
 if(!xhProfile()){host.innerHTML='<div class="executive-empty">请登录后查看部门任务。</div>';return}
 host.innerHTML='<div class="executive-empty">正在读取云端政务任务台账…</div>';
 const panel=document.getElementById('governmentTaskCreatePanel');if(panel)panel.hidden=!canManageGovernmentTask('create');
 try{
  const rows=await xhApi('/rest/v1/governance_tasks?select=id,title,description,assigned_department,assigned_to,priority,due_at,source_meeting_id,source_reference,status,progress,progress_note,review_note,created_by,created_at,updated_at,issued_by,issued_at,accepted_at,submitted_at,completed_at&order=due_at.asc.nullslast&limit=300');
  if(token!==xhGovernmentTaskLoadToken)return;
  xhGovernmentTasks=Array.isArray(rows)?rows:[];
  const overdue=xhGovernmentTasks.filter(governmentTaskIsOverdue).length;
  const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=String(v)};
  set('governmentTaskTotal',xhGovernmentTasks.length);
  set('governmentTaskPending',xhGovernmentTasks.filter(x=>['draft','issued','submitted_for_review'].includes(x.status)).length);
  set('governmentTaskOverdue',overdue);
  set('governmentTaskCompleted',xhGovernmentTasks.filter(x=>x.status==='completed').length);
  renderGovernmentTasksList();
  renderGovernmentTaskDepartmentBoard(xhGovernmentTasks);
  await loadGovernmentTaskSummary();
 }catch(err){
  if(token===xhGovernmentTaskLoadToken)host.innerHTML='任务台账读取失败：'+escapeText(err.message||'未知错误');
 }
}
async function handleGovernmentTaskAction(id,action){
 const row=xhGovernmentTasks.find(x=>x.id===id);if(!row||xhGovernmentTaskBusy.has(id))return;
 const manager=canManageGovernmentTask('update'),worker=isDepartmentTaskOfficial(row);
 const allowed={
  issue:manager&&row.status==='draft',
  accept:worker&&row.status==='issued',
  start:worker&&['accepted','returned'].includes(row.status),
  progress:worker&&['accepted','in_progress','returned'].includes(row.status),
  submit:worker&&row.status==='in_progress',
  return:manager&&row.status==='submitted_for_review',
  complete:manager&&row.status==='submitted_for_review',
  cancel:manager&&!['completed','cancelled','submitted_for_review'].includes(row.status)
 };
 if(!allowed[action]){xhToast('当前账户或任务状态不允许执行此操作，请刷新任务台账后重试。');return}
 xhGovernmentTaskBusy.add(id);
 const setBusy=busy=>document.querySelectorAll('[data-action]').forEach(button=>{
  if(button.dataset.id===id){
   button.disabled=busy;
   if(busy)button.setAttribute('aria-busy','true');else button.removeAttribute('aria-busy');
  }
 });
 setBusy(true);
 try{
  const patch={};
  if(action==='issue'){
   if(!await xhConfirm('确认正式签发这项任务？签发后任务要求和承办对象将锁定。'))return;
   patch.status='issued';
  }else if(action==='accept'){
   if(!await xhConfirm('确认接收该任务？接收后将进入办理准备阶段。'))return;
   patch.status='accepted';
  }else if(action==='start'){
   if(!await xhConfirm(row.status==='returned'?'确认继续补正？完成补正后可重新提交办理报告。':'确认开始办理这项任务？'))return;
   patch.status='in_progress';
  }else if(action==='progress'){
   const value=await xhPrompt('填写当前办理进度（1—99）：',String(Math.max(1,Math.min(99,row.progress||1))),{title:'更新任务进度'});
   if(value===null)return;
   const n=Number(value);
   if(!Number.isInteger(n)||n<1||n>99){xhToast('进度必须为1至99的整数');return}
   if(n<Number(row.progress||0)){xhToast('办理进度不能低于此前已登记的进度');return}
   const note=await xhPrompt('填写本次办理情况（至少3字）：',row.progress_note||'',{title:'进度情况说明'});
   if(note===null)return;
   if(note.trim().length<3){xhToast('进度说明至少需要3个字');return}
   patch.progress=n;patch.progress_note=note.trim();
  }else if(action==='submit'){
   const note=await xhPrompt('填写正式办理报告（至少10字）：',row.progress_note||'',{title:'提交办理报告'});
   if(note===null)return;
   if(note.trim().length<10){xhToast('办理报告至少需要10个字');return}
   if(!await xhConfirm('确认提交办理报告并申请验收？提交后将由有权限的主管审核。'))return;
   patch.status='submitted_for_review';patch.progress=100;patch.progress_note=note.trim();
  }else if(action==='return'||action==='complete'){
   const note=await xhPrompt(action==='return'?'填写退回补正意见（至少10字）：':'填写验收结论（至少10字）：','',{title:action==='return'?'退回任务补正':'任务验收办结'});
   if(note===null)return;
   if(note.trim().length<10){xhToast('办理意见至少需要10个字');return}
   if(!await xhConfirm(action==='return'?'确认退回补正？承办部门将收到通知。':'确认验收通过并办结？办结后任务将进入历史台账。'))return;
   patch.status=action==='return'?'returned':'completed';patch.review_note=note.trim();
  }else if(action==='cancel'){
   if(!await xhConfirm('确定取消这项部门任务？取消后任务将保留在台账中。'))return;
   patch.status='cancelled';
  }else return;
  await xhApi('/rest/v1/governance_tasks?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(patch)});
  await loadGovernmentTasks();
  xhToast('任务操作已提交，台账已刷新。');
 }catch(err){
  xhToast('办理操作未成功：'+(err.message||'请稍后重试'));
  await loadGovernmentTasks();
 }finally{
  xhGovernmentTaskBusy.delete(id);
  setBusy(false);
 }
}

function renderGovernmentTaskDepartmentBoard(sourceRows){
 const host=document.getElementById('governmentTaskDepartmentList');
 const stats=document.getElementById('governmentTaskDepartmentStats');
 const heading=document.getElementById('governmentTaskDepartmentTitle');
 if(!host||!stats)return;
 const p=xhProfile();
 if(!p||!p.active){
  if(heading)heading.textContent='部门执行总览';
  stats.innerHTML='';
  host.innerHTML='<div class="executive-empty">登录后查看部门任务总览。</div>';
  return;
 }
 const rows=Array.isArray(sourceRows)?sourceRows:[];
 const departmentRows=p.role==='official'&&p.department
  ?rows.filter(x=>x.assigned_department===p.department)
  :rows;
 if(heading)heading.textContent=p.role==='official'&&p.department?p.department+' · 部门执行总览':'政务任务执行总览';
 const counts=[
  ['待承办',departmentRows.filter(x=>['draft','issued'].includes(x.status)).length,'waiting'],
  ['办理中',departmentRows.filter(x=>['accepted','in_progress','returned'].includes(x.status)).length,'working'],
  ['待验收',departmentRows.filter(x=>x.status==='submitted_for_review').length,'review'],
  ['逾期',departmentRows.filter(governmentTaskIsOverdue).length,'overdue'],
  ['已办结',departmentRows.filter(x=>x.status==='completed').length,'done']
 ];
 stats.innerHTML=counts.map(x=>'<div class="department-task-stat stat-'+x[2]+'"><b>'+x[1]+'</b><span>'+x[0]+'</span></div>').join('');
 const sorted=departmentRows.slice().sort((a,b)=>{
  const rank=x=>governmentTaskIsOverdue(x)?0:x.status==='submitted_for_review'?1:x.status==='issued'?2:3;
  return rank(a)-rank(b)||(a.due_at||'9999').localeCompare(b.due_at||'9999');
 });
 host.innerHTML=sorted.slice(0,6).map(row=>{
  const due=row.due_at?new Date(row.due_at).toLocaleDateString():'未设期限';
  return '<article class="department-task-row"><div class="department-task-row-main"><span class="task-status-pill status-'+escapeText(row.status)+'">'+escapeText(governmentTaskStatusLabel(row.status))+'</span><b>'+escapeText(row.title||'未命名任务')+'</b><small>'+escapeText(row.assigned_department||'未指定部门')+' · '+(row.assigned_to?'个人指定':'部门统筹')+' · '+escapeText(due)+'</small></div><div class="department-task-row-side"><span>'+Math.max(0,Math.min(100,Number(row.progress)||0))+'%</span><button class="secondary" data-id="'+escapeText(row.id)+'" onclick="openGovernmentTaskDossier(this.dataset.id)">卷宗</button></div></article>';
 }).join('')||'<div class="executive-empty">当前账户可见范围内暂无部门任务。</div>';
 const note=document.getElementById('governmentTaskDepartmentScopeNote');
 if(note)note.textContent=p.role==='official'&&p.department
  ?'部门：'+p.department+'。统计仅依据当前账户经云端权限允许读取的任务记录。'
  :'统计仅依据当前账户经云端权限允许读取的任务记录；管理员视图可能包含多个部门。';
}

async function loadGovernmentTaskSummary(){
 const host=document.getElementById('executiveGovernmentTasks');if(!host)return;
 const token=++xhGovernmentTaskSummaryToken;
 if(!xhProfile()){host.innerHTML='<div class="executive-empty">登录后读取部门执行任务。</div>';const inbox=document.getElementById('executiveTaskApprovals');if(inbox)inbox.innerHTML='<div class="executive-empty">请登录后查看待审批事项。</div>';return}
 try{
  const rows=await xhApi('/rest/v1/governance_tasks?select=id,title,assigned_department,assigned_to,due_at,status,priority,progress,progress_note,created_at,submitted_at&order=due_at.asc.nullslast&limit=100');
  if(token!==xhGovernmentTaskSummaryToken)return;
  const visible=Array.isArray(rows)?rows:[];
  const open=visible.filter(x=>!['completed','cancelled'].includes(x.status));
  host.innerHTML=open.slice(0,4).map(x=>'<div class="executive-task government-task-summary"><span class="task-dot"></span><div><b>'+escapeText(x.title)+'</b><small>'+escapeText(x.assigned_department)+' · '+escapeText(governmentTaskStatusLabel(x.status))+' · '+escapeText(x.due_at?new Date(x.due_at).toLocaleDateString():'未设期限')+'</small></div><span class="task-level">'+(governmentTaskIsOverdue(x)?'逾期':x.priority==='urgent'?'紧急':Number(x.progress||0)+'%')+'</span></div>').join('')||'<div class="executive-empty">目前没有尚未办结的部门任务。</div>';
  const inbox=document.getElementById('executiveTaskApprovals');
  if(inbox){
   if(!canManageGovernmentTask('update'))inbox.innerHTML='<div class="executive-empty">当前账户没有国家任务审核权限。</div>';
   else{
    const pending=visible.filter(x=>x.status==='submitted_for_review');
    inbox.innerHTML=pending.map(x=>'<article class="executive-approval-card"><div><b>'+escapeText(x.title)+'</b><small>'+escapeText(x.assigned_department)+' · 提交办结审核 · '+escapeText(x.submitted_at?new Date(x.submitted_at).toLocaleString():'提交时间待同步')+'</small><p>'+escapeText(x.progress_note||'承办部门尚未填写办结报告')+'</p></div><div class="executive-approval-actions"><button data-id="'+escapeText(x.id)+'" onclick="openGovernmentTaskDossier(this.dataset.id)">查看卷宗</button><button class="approve" data-id="'+escapeText(x.id)+'" onclick="handleGovernmentTaskAction(this.dataset.id,\'complete\')">验收办结</button><button data-id="'+escapeText(x.id)+'" onclick="handleGovernmentTaskAction(this.dataset.id,\'return\')">退回补正</button></div></article>').join('')||'<div class="executive-empty">目前没有等待授权主管审核的部门办结申请。</div>';
   }
  }
 }catch(e){if(token===xhGovernmentTaskSummaryToken)host.innerHTML='<div class="executive-empty">任务督办数据暂不可用：'+escapeText(e.message)+'</div>'}
}

function renderCabinetSummary(){const e=document.querySelector('#cabinet .cabinet-emblem');if(e)e.textContent=xhProfile()?'全国部长会议 · '+(xhProfile().display_name||'当前账户'):'全国部长会议 · 访客浏览';loadGovernmentTaskDepartments()}
