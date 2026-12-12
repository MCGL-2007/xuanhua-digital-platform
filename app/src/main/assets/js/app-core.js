


const XH_BUCKET='xuanhua-documents';
const XH_CLOUD_FILE_MAX=8*1024*1024;
const XH_ARCHIVE_TYPE_LABELS={personal:'个人档案',official_doc:'国家公文',law:'法律法规',notice:'政务公告',institution:'机构档案',historical:'历史资料',study:'学习资料',other:'其他资料'};
async function markAllNotificationsRead(){
 const p=xhProfile();if(!p||xhNotificationBatchBusy)return;
 xhNotificationBatchBusy=true;
 const button=Array.from(document.querySelectorAll('#notifications .notification-toolbar button')).find(x=>x.getAttribute('onclick')==='markAllNotificationsRead()');
 if(button){button.disabled=true;button.setAttribute('aria-busy','true')}
 try{
  const now=new Date().toISOString();
  const updated=await xhApi('/rest/v1/user_notifications?user_id=eq.'+encodeURIComponent(p.id)+'&read_at=is.null',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({read_at:now})});
  if(!Array.isArray(updated))throw new Error('服务器未返回已更新的消息记录');
  if(xhProfile()?.id!==p.id)return;
  const ids=new Set(updated.map(x=>x.id));
  xhNotificationRows.forEach(x=>{if(ids.has(x.id)&&!x.read_at)x.read_at=now});
  renderNotificationList();await loadNotificationBadge();
 }catch(e){alert('批量更新失败：'+e.message)}
 finally{xhNotificationBatchBusy=false;if(button){button.disabled=false;button.removeAttribute('aria-busy')}}
}

async function saveProfile(){const p=xhProfile();if(!p){alert('请先登录云端账户');return}const display_name=val('citizenName'),area=document.getElementById('citizenArea').value,bio=val('citizenBio');if(!display_name){document.getElementById('profileStatus').textContent='显示名称不能为空';return}try{await xhApi('/rest/v1/profiles?id=eq.'+encodeURIComponent(p.id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({display_name,area:area||null,bio})});await xhLoadProfile();loadProfile();document.getElementById('profileStatus').textContent='个人资料已全部保存至玄华云端，可在其他设备登录后读取。';}catch(e){document.getElementById('profileStatus').textContent='保存失败：'+e.message}}
function renderGovernmentTasksList(){
 const e=document.getElementById('governmentTaskList');if(!e)return;
 let rows=xhGovernmentTasks.slice();
 if(xhGovernmentTaskFilter==='active')rows=rows.filter(x=>['issued','accepted','in_progress','returned'].includes(x.status));
 if(xhGovernmentTaskFilter==='submitted')rows=rows.filter(x=>x.status==='submitted_for_review');
 if(xhGovernmentTaskFilter==='overdue')rows=rows.filter(governmentTaskIsOverdue);
 if(xhGovernmentTaskFilter==='completed')rows=rows.filter(x=>x.status==='completed');
 rows.sort((a,b)=>{const ao=governmentTaskIsOverdue(a),bo=governmentTaskIsOverdue(b);if(ao!==bo)return ao?-1:1;return (a.due_at||'9999').localeCompare(b.due_at||'9999')});
 e.innerHTML=rows.map(x=>{
  const overdue=governmentTaskIsOverdue(x),source=x.source_meeting_id?'会议依据':x.source_reference||'一般工作部署';
  return '<article class="government-task-card '+(overdue?'is-overdue':'')+'"><div class="government-task-card-head"><div><small>任务编号 '+escapeText(x.id.slice(0,8).toUpperCase())+' · '+escapeText(source)+'</small><h4>'+escapeText(x.title)+'</h4></div><span class="government-task-status status-'+escapeText(x.status)+'">'+escapeText(governmentTaskStatusLabel(x.status))+'</span></div><div class="government-task-meta"><span>承办部门：'+escapeText(x.assigned_department)+'</span><span>期限：'+escapeText(x.due_at?new Date(x.due_at).toLocaleString():'未设置')+'</span><span>优先级：'+(x.priority==='urgent'?'紧急':x.priority==='high'?'重要':x.priority==='low'?'较低':'一般')+'</span>'+(overdue?'<b class="task-overdue-label">已逾期</b>':'')+'</div><p>'+escapeText(x.description||'暂无详细要求')+'</p><div class="task-progress-track"><span style="width:'+Math.max(0,Math.min(100,Number(x.progress)||0))+'%"></span></div><div class="task-progress-caption"><span>办理进度</span><b>'+Number(x.progress||0)+'%</b></div>'+(x.progress_note?'<div class="task-report-note"><b>最近办理报告</b><p>'+escapeText(x.progress_note)+'</p></div>':'')+(x.review_note&&['returned','completed'].includes(x.status)?'<div class="task-return-note"><b>'+(x.status==='returned'?'退回意见':'验收意见')+'</b><p>'+escapeText(x.review_note)+'</p></div>':'')+'<div class="government-task-actions"><button class="task-dossier-open" data-id="'+escapeText(x.id)+'" onclick="openGovernmentTaskDossier(this.dataset.id)">办理卷宗</button>'+governmentTaskActionButtons(x)+'</div></article>';
 }).join('')||'<div class="executive-empty">当前筛选条件下暂无任务。下达部门任务后，办理状态和进度会在这里持续更新。</div>';
}
async function renderMeetingMinutes(){
 const select=document.getElementById('minutesMeeting'),list=document.getElementById('minutesHistory');if(!select||!list)return;
 const meetings=meetingsData();
 const writable=meetings.filter(x=>x.workflow_status==='awaiting_minutes');
 select.innerHTML=writable.map(x=>'<option value="'+escapeText(x.id)+'">'+escapeText(x.title)+'</option>').join('');
 if(!writable.length)select.innerHTML='<option value="">暂无待登记纪要的会议</option>';
 if(!xhProfile()){list.innerHTML='<div class="meeting-empty">登录后查看云端会议纪要。</div>';return}
 list.innerHTML='<div class="meeting-empty">正在读取会议纪要…</div>';
 try{
  const rows=await xhApi('/rest/v1/xh_meeting_minutes?select=id,meeting_id,body,created_by,created_at&order=created_at.desc&limit=300'),titles=Object.fromEntries(meetings.map(x=>[x.id,x.title]));
  list.innerHTML=rows.map(x=>'<article class="minutes-card"><b>'+escapeText(titles[x.meeting_id]||'国家会议纪要')+'</b><small>'+escapeText(new Date(x.created_at).toLocaleString())+'</small><p>'+escapeText(x.body)+'</p></article>').join('')||'<div class="meeting-empty">还没有保存会议纪要。</div>';
 }catch(e){list.innerHTML='<div class="meeting-empty">会议纪要读取失败：'+escapeText(e.message)+'</div>'}
}

function goHome(){openPage('home')}
function showDetail(title,text){document.getElementById('modal-title').textContent=title;document.getElementById('modal-text').textContent=text;document.getElementById('modal').classList.add('open')}
let xhConstitution=null,xhConstitutionBook='第一编',xhConstitutionBookmarks=safeStoredArray('xh_constitution_bookmarks'),xhConstitutionBookmarkedOnly=false;
function closeDetail(){document.getElementById('modal').classList.remove('open')}

async function saveSymbolAdminText(){
 const key=val('symbolAdminKey'),title=val('symbolAdminTitle').trim(),description=val('symbolAdminDescription').trim();
 if(!title)return alert('请填写正式名称');
 await saveNationalSymbolText(key,title,description);
}

