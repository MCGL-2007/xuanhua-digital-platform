/* 玄华前端模块：职责单一，保持全局函数兼容旧页面事件。 */
function switchMeetingTab(tab,button){
 document.querySelectorAll('.meeting-tab').forEach(x=>x.hidden=true);
 const target=document.getElementById(tab==='schedule'?'meetingScheduleTab':tab==='create'?'meetingCreateTab':'meetingMinutesTab');
 if(target)target.hidden=false;
 document.querySelectorAll('.meeting-switch button').forEach(x=>x.classList.remove('active'));
 if(button)button.classList.add('active');
 if(tab==='schedule')renderMeetings();
 if(tab==='minutes')renderMeetingMinutes();
}
function meetingsData(){return safeGet('xh_meetings_v1',[])}
function saveMeetingsData(rows){safeSet('xh_meetings_v1',rows)}
const meetingWorkflowLabels={draft:'草案',pending_review:'待审核',approved:'已批准',rejected:'退回修改',notice_issued:'通知已发布',in_progress:'会议进行中',awaiting_minutes:'待提交纪要',completed:'已归档',cancelled:'已取消'};
function meetingWorkflowActions(x){
 if(!canEditMasterData()&&!canEdit('meetings'))return '<span class="meeting-state">'+escapeText(meetingWorkflowLabels[x.workflow_status]||'待办理')+'</span>';
 const id=String(x.id).replace(/'/g,'');
 const btn=(label,next,kind)=>'<button class="'+(kind||'')+'" data-id="'+escapeText(id)+'" onclick="advanceMeetingWorkflow(this.dataset.id,\''+next+'\')">'+label+'</button>';
 if(x.workflow_status==='draft')return btn('提交审核','pending_review')+btn('编辑草案','edit');
 if(x.workflow_status==='rejected')return btn('退回草案','draft')+btn('查看退回意见','view-note');
 if(x.workflow_status==='pending_review')return btn('批准会议','approved','meeting-action-primary')+btn('退回修改','rejected')+btn('取消会议','cancelled');
 if(x.workflow_status==='approved')return btn('发布会议通知','notice_issued','meeting-action-primary')+btn('取消会议','cancelled');
 if(x.workflow_status==='notice_issued')return btn('开始召开会议','in_progress','meeting-action-primary')+btn('取消会议','cancelled');
 if(x.workflow_status==='in_progress')return btn('结束会议并登记纪要','awaiting_minutes','meeting-action-primary');
 if(x.workflow_status==='awaiting_minutes')return '<button data-id="'+escapeText(id)+'" onclick="switchMeetingTab(\'minutes\',document.querySelectorAll(\'.meeting-switch button\')[2])">登记会议纪要</button>'+(x.minute_count>0?btn('完成归档','completed','meeting-action-primary'):'<span class="meeting-state">等待会议纪要登记</span>');
 return '<span class="meeting-state">'+escapeText(meetingWorkflowLabels[x.workflow_status]||'已办结')+'</span>';
}
async function renderMeetings(){
 const e=document.getElementById('meetingList');if(!e)return;
 if(!xhProfile()){e.innerHTML='<div class="meeting-empty">登录后可查看云端国家会议安排。</div>';return}
 e.innerHTML='<div class="meeting-empty">正在读取国家会议档案…</div>';
 try{
  const cloud=await xhApi('/rest/v1/xh_meetings?select=id,title,meeting_type,starts_at,place,agenda,attendees,status,workflow_status,review_note,reviewed_at,notice_issued_at,started_at,ended_at,completed_at,created_by,created_at&order=starts_at.asc&limit=300');
  const rows=cloud.map(x=>({id:x.id,title:x.title,type:x.meeting_type,when:x.starts_at,place:x.place,agenda:x.agenda,attendees:x.attendees,status:x.status,workflow_status:x.workflow_status||'draft',review_note:x.review_note||'',reviewed_at:x.reviewed_at,notice_issued_at:x.notice_issued_at,started_at:x.started_at,ended_at:x.ended_at,completed_at:x.completed_at,created_by:x.created_by}));
  let minutes=[];try{minutes=await xhApi('/rest/v1/xh_meeting_minutes?select=meeting_id&limit=1000')}catch(_){}
  const counts={};minutes.forEach(m=>counts[m.meeting_id]=(counts[m.meeting_id]||0)+1);
  rows.forEach(x=>x.minute_count=counts[x.id]||0);saveMeetingsData(rows);
  const count=(v)=>rows.filter(x=>v(x)).length;
  const upcoming=count(x=>['approved','notice_issued'].includes(x.workflow_status));
  const review=count(x=>x.workflow_status==='pending_review');
  const held=count(x=>['awaiting_minutes','completed'].includes(x.workflow_status));
  const cancelled=count(x=>x.workflow_status==='cancelled');
  [['meetingUpcoming',upcoming],['meetingReviewCount',review],['meetingHeld',held],['meetingCancelled',cancelled]].forEach(([id,n])=>{const el=document.getElementById(id);if(el)el.textContent=n});
  const stages=['draft','pending_review','approved','notice_issued','in_progress','awaiting_minutes','completed'];
  e.innerHTML=rows.map(x=>{
   const stage=meetingWorkflowLabels[x.workflow_status]||'待办理';
   const when=x.when?new Date(x.when):null;
   const date=when&&!isNaN(when.getTime())?when.toLocaleDateString():'时间待定';
   const time=when&&!isNaN(when.getTime())?when.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'待定';
   const idx=stages.indexOf(x.workflow_status);
   const track='<div class="meeting-workflow-track">'+stages.map((st,i)=>'<span class="'+(i<idx?'done':i===idx?'current':'')+'">'+escapeText(meetingWorkflowLabels[st])+'</span>').join('')+'</div>';
   const note=x.review_note?'<div class="meeting-review-note"><b>最近审核意见</b>'+escapeText(x.review_note)+'</div>':'';
   const actions=meetingWorkflowActions(x);
   return '<article class="meeting-card"><div class="meeting-date"><b>'+escapeText(date)+'</b><small>'+escapeText(time)+'</small></div><div class="meeting-info"><span>'+escapeText(x.type)+'</span><h3>'+escapeText(x.title)+'</h3><p>'+escapeText(x.place||'地点待定')+' · '+escapeText(x.attendees||'参会范围待定')+'</p><small>'+escapeText(x.agenda||'未填写议程')+'</small><div class="meeting-stage-label"><b>'+escapeText(stage)+'</b><span>'+x.minute_count+' 份纪要记录</span></div>'+track+note+'<div class="meeting-actions">'+actions+'</div></div></article>';
  }).join('')||'<div class="meeting-empty">尚未建立国家会议档案。可先拟订会议草案，再按程序送审。</div>';
 }catch(err){e.innerHTML='<div class="meeting-empty">云端会议读取失败：'+escapeText(err.message)+'</div>'}
}
async function saveMeeting(){
 const p=xhProfile(),title=val('meetingTitle').trim(),when=val('meetingWhen'),status=document.getElementById('meetingStatus');
 if(!p){status.textContent='请先登录账户';return}
 if(!title||!when){status.textContent='请填写会议名称和召开时间';return}
 const date=new Date(when);if(isNaN(date.getTime())||date.getTime()<Date.now()-60000){status.textContent='召开时间不能早于当前时间';return}
 const id=document.getElementById('meetingTitle').dataset.editId;
 const payload={title,meeting_type:val('meetingType'),starts_at:date.toISOString(),place:val('meetingPlace').trim(),agenda:val('meetingAgenda').trim(),attendees:val('meetingAttendees').trim(),updated_at:new Date().toISOString()};
 status.textContent='正在保存会议草案至云端…';
 try{
  let saved;
  if(id){saved=await xhApi('/rest/v1/xh_meetings?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(payload)})}
  else{saved=await xhApi('/rest/v1/xh_meetings',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({...payload,workflow_status:'draft',created_by:p.id})})}
  delete document.getElementById('meetingTitle').dataset.editId;
  ['meetingTitle','meetingWhen','meetingPlace','meetingAgenda','meetingAttendees'].forEach(k=>document.getElementById(k).value='');
  status.textContent='会议草案已保存。请在会议总览中提交审核。';
  await xhAudit(id?'meeting.update':'meeting.create','meetings',saved?.[0]?.id||id,{title});
  await renderMeetings();switchMeetingTab('schedule');
 }catch(err){status.textContent='云端保存失败：'+err.message}
}
function editMeeting(id){
 const x=meetingsData().find(x=>x.id===id);if(!x||x.workflow_status!=='draft')return xhToast('只有草案状态的会议可以编辑。');
 document.getElementById('meetingTitle').value=x.title;
 document.getElementById('meetingType').value=x.type;
 document.getElementById('meetingWhen').value=new Date(x.when).toISOString().slice(0,16);
 document.getElementById('meetingPlace').value=x.place||'';
 document.getElementById('meetingAgenda').value=x.agenda||'';
 document.getElementById('meetingAttendees').value=x.attendees||'';
 document.getElementById('meetingTitle').dataset.editId=id;
 switchMeetingTab('create');
}
function openMeetingDecisionNote(next){
 return new Promise(resolve=>{
  document.getElementById('meetingDecisionOverlay')?.remove();
  window.xhMeetingDecisionResolver=resolve;
  const approved=next==='approved';
  const overlay=document.createElement('div');
  overlay.id='meetingDecisionOverlay';
  overlay.className='meeting-decision-overlay';
  overlay.innerHTML='<section class="meeting-decision-dialog" role="dialog" aria-modal="true" aria-labelledby="meetingDecisionTitle"><div class="meeting-decision-kicker">OFFICIAL REVIEW RECORD</div><h3 id="meetingDecisionTitle">'+(approved?'批准会议':'退回修改')+'</h3><p>'+(approved?'请记录批准会议安排的审核依据。':'请说明需要补充、修改或重新核对的事项。')+'</p><label for="meetingDecisionText">书面审核意见（不少于10个字）</label><textarea id="meetingDecisionText" maxlength="500" placeholder="填写明确、具体的审核意见"></textarea><div class="meeting-decision-actions"><button type="button" onclick="closeMeetingDecisionNote(null)">返回</button><button type="button" class="primary" onclick="confirmMeetingDecisionNote()">确认意见</button></div></section>';
  document.body.appendChild(overlay);
  document.getElementById('meetingDecisionText')?.focus();
 });
}
function closeMeetingDecisionNote(value){
 const overlay=document.getElementById('meetingDecisionOverlay');if(overlay)overlay.remove();
 const resolve=window.xhMeetingDecisionResolver;window.xhMeetingDecisionResolver=null;
 if(typeof resolve==='function')resolve(value);
}
function confirmMeetingDecisionNote(){
 const note=(document.getElementById('meetingDecisionText')?.value||'').trim();
 if(note.length<10)return xhToast('审核意见至少填写10个字。');
 closeMeetingDecisionNote(note);
}
async function advanceMeetingWorkflow(id,next){
 const row=meetingsData().find(x=>x.id===id);if(!row)return xhToast('会议资料已更新，请刷新后重试。');
 if(next==='edit')return editMeeting(id);
 if(next==='view-note')return xhToast(row.review_note||'没有填写退回意见。');
 const allowed={draft:['pending_review'],pending_review:['approved','rejected','cancelled'],rejected:['draft'],approved:['notice_issued','cancelled'],notice_issued:['in_progress','cancelled'],in_progress:['awaiting_minutes'],awaiting_minutes:['completed'],completed:[],cancelled:[]};
 if(!(allowed[row.workflow_status]||[]).includes(next))return xhToast('当前会议不能执行该项操作。');
 let note='';
 if(next==='approved'||next==='rejected'){
  note=await openMeetingDecisionNote(next);
  if(note===null)return;
 }
 if(next==='completed'&&row.minute_count<1)return xhToast('请先提交至少一份会议纪要，再办理归档。');
 const labels={pending_review:'提交审核',approved:'批准会议',rejected:'退回修改',cancelled:'取消会议',draft:'退回草案',notice_issued:'发布会议通知',in_progress:'开始召开会议',awaiting_minutes:'结束会议并登记纪要',completed:'完成归档'};
 if(!await xhConfirm('确定执行“'+labels[next]+'”吗？此操作将写入会议办理记录。'))return;
 try{
  const patch={workflow_status:next,updated_at:new Date().toISOString()};
  if(note)patch.review_note=note;
  await xhApi('/rest/v1/xh_meetings?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(patch)});
  // The database workflow trigger records this transition once, including direct API updates.
  await renderMeetings();
  if(next==='awaiting_minutes'||next==='completed')switchMeetingTab('minutes');
  xhToast('已完成：'+labels[next]);
 }catch(err){xhToast('办理失败：'+err.message)}
}
async function setMeetingStatus(id,status){
 const next=status==='held'?'awaiting_minutes':status==='cancelled'?'cancelled':'';
 if(next)await advanceMeetingWorkflow(id,next);
}
function meetingMinutesData(){return safeGet('xh_meeting_minutes_v1',[])}
async function saveMeetingMinutes(){
 const p=xhProfile(),id=val('minutesMeeting'),body=val('minutesBody').trim();
 if(!p)return xhToast('请先登录账户');
 if(!id||!body)return xhToast('请选择会议并填写纪要');
 const meeting=meetingsData().find(x=>x.id===id);
 if(!meeting||meeting.workflow_status!=='awaiting_minutes')return xhToast('只有已结束且进入纪要阶段的会议可以登记纪要。');
 try{
  await xhApi('/rest/v1/xh_meeting_minutes',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({meeting_id:id,body,created_by:p.id})});
  document.getElementById('minutesBody').value='';
  await xhAudit('meeting.minutes.create','meetings',id,{length:body.length});
  await renderMeetings();await renderMeetingMinutes();xhToast('会议纪要已保存至云端');
 }catch(e){xhToast('会议纪要保存失败：'+e.message)}
}
async function createDemoVote(){
 const status=document.getElementById('voteStatus');
 if(!xhProfile()){if(status)status.textContent='请先登录账户后提交议题。';return}
 const title=val('voteTitle').trim(),description=val('voteDescription').trim();
 const options=[...new Set(val('voteOptions').split(/\\r?\\n|；|;/).map(x=>x.trim()).filter(Boolean))];
 if(!title||!description){if(status)status.textContent='请填写议题标题和说明。';return}
 if(options.length<2||options.length>6){if(status)status.textContent='表决选项须为2至6项，每行填写一个选项。';return}
 if(!canEdit('parliament')&&!canEditMasterData()){if(status)status.textContent='当前账户没有提交正式议题的权限，请联系议会管理人员。';return}
 try{
  await xhApi('/rest/v1/xh_poll_topics',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({title,description,options,created_by:xhProfile().id,status:'open'})});
  document.getElementById('voteTitle').value='';document.getElementById('voteDescription').value='';document.getElementById('voteOptions').value='赞成\\n反对\\n弃权';
  if(status)status.textContent='议题已提交至云端表决厅。';await xhAudit('poll.create','parliament',title,{options});await renderDemoVotes();
 }catch(e){if(status)status.textContent='议题提交失败：'+e.message}
}
function closePollWorkspace(){const e=document.getElementById('ballotWorkspace');if(e)e.remove();window.xhActiveBallot=null;window.xhActiveBallotChoice=null}
function openPollBallot(id){
 const topic=(window.xhPollTopics||[]).find(x=>x.id===id);if(!topic)return xhToast('议题资料已更新，请刷新后重试。');
 if(!xhProfile())return xhToast('请先登录账户后参与表决。');
 if(topic.status!=='open')return xhToast('该议题已结束，当前仅可查阅封存结果。');
 window.xhActiveBallot=topic;window.xhActiveBallotChoice=null;document.getElementById('ballotWorkspace')?.remove();
 const options=Array.isArray(topic.options)?topic.options:[];
 const overlay=document.createElement('div');overlay.id='ballotWorkspace';overlay.className='ballot-overlay';
 overlay.innerHTML='<section class="ballot-workspace" role="dialog" aria-modal="true" aria-labelledby="ballotWorkspaceTitle"><div class="ballot-workspace-top"><span>玄华国家在线表决厅</span><button type="button" onclick="closePollWorkspace()" aria-label="关闭表决窗口">×</button></div><div class="ballot-progress"><span class="current">01 了解议题</span><i></i><span>02 选择意见</span><i></i><span>03 核对提交</span></div><div class="ballot-stage-mark">正式议题 · 账户单次表决</div><h2 id="ballotWorkspaceTitle">'+escapeText(topic.title)+'</h2><p class="ballot-description">'+escapeText(topic.description||'本议题未附加说明。')+'</p><div class="ballot-rules"><b>表决须知</b><ul><li>请在阅读议题说明后独立作出选择。</li><li>每个账户对本议题仅可提交一次选票。</li><li>提交后不可撤回或修改；议题结束后公布统计结果。</li></ul></div><div class="ballot-choice-heading"><b>请选择你的表决意见</b><small>请选择一项</small></div><div class="ballot-choice-list">'+options.map((o,i)=>'<label class="ballot-choice"><input type="radio" name="xhBallotChoice" value="option_'+i+'"><span class="ballot-choice-index">'+String(i+1).padStart(2,'0')+'</span><span class="ballot-choice-text">'+escapeText(o)+'</span><span class="ballot-choice-check">✓</span></label>').join('')+'</div><p id="ballotStageStatusSelect" class="ballot-stage-status" aria-live="polite">请完成选择后进入选票核对。</p><div class="ballot-workspace-actions"><button type="button" class="ballot-cancel" onclick="closePollWorkspace()">暂不表决</button><button type="button" class="ballot-next" onclick="reviewPollBallot()">核对选票 <span>›</span></button></div></section>';
 overlay.addEventListener('click',event=>{if(event.target===overlay)closePollWorkspace()});document.getElementById('voting').appendChild(overlay);
}
function reviewPollBallot(){
 const selected=document.querySelector('input[name="xhBallotChoice"]:checked'),status=document.getElementById('ballotStageStatusSelect');
 if(!selected){if(status)status.textContent='尚未选择表决意见，请选择一项后继续。';return}
 const topic=window.xhActiveBallot;if(!topic||topic.status!=='open'){if(status)status.textContent='议题状态已变化，请关闭窗口并刷新列表。';return}
 window.xhActiveBallotChoice=selected.value;
 const choice=topic.options[Number(selected.value.split('_')[1])];
 const box=document.querySelector('.ballot-workspace');if(!box)return;
 box.innerHTML='<div class="ballot-workspace-top"><span>玄华国家在线表决厅</span><button type="button" onclick="closePollWorkspace()" aria-label="关闭表决窗口">×</button></div><div class="ballot-progress"><span class="done">01 了解议题</span><i></i><span class="done">02 选择意见</span><i></i><span class="current">03 核对提交</span></div><div class="ballot-review-seal">选票核对</div><h2>请确认你的最终意见</h2><p class="ballot-review-caption">议题：'+escapeText(topic.title)+'</p><div class="ballot-review-choice"><small>你选择的表决意见</small><b>'+escapeText(choice)+'</b></div><div class="ballot-final-warning"><b>提交前请确认</b><p>选票提交至云端后即视为正式登记。每个账户仅有一次表决机会，提交后不能修改或撤回。</p></div><p id="ballotStageStatusReview" class="ballot-stage-status" aria-live="polite">请确认议题与选项无误，再正式提交。</p><div class="ballot-workspace-actions"><button type="button" class="ballot-cancel" onclick="openPollBallot(window.xhActiveBallot.id)">返回修改</button><button type="button" class="ballot-next" onclick="confirmPollBallot()">确认并提交选票</button></div>';
}
async function confirmPollBallot(){
 const topic=window.xhActiveBallot,choice=window.xhActiveBallotChoice;
 if(!topic||!choice)return xhToast('选票信息不完整，请重新选择。');
 const status=document.getElementById('ballotStageStatus');if(status)status.textContent='正在向云端登记选票…';
 const buttons=document.querySelectorAll('.ballot-workspace-actions button');buttons.forEach(b=>b.disabled=true);
 try{
  await xhApi('/rest/v1/xh_poll_ballots',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({poll_id:topic.id,user_id:xhProfile().id,choice_key:choice})});
  await xhAudit('poll.vote','parliament',topic.id,{choice_key:choice});
  closePollWorkspace();await renderDemoVotes();xhToast('选票已成功登记。议题结束后可查阅封存结果。');
 }catch(e){
  buttons.forEach(b=>b.disabled=false);
  if(status)status.textContent=e.message.includes('duplicate')||e.message.includes('unique')?'系统检测到本账户已有选票，不能重复提交。':'云端登记失败：'+e.message;
 }
}
async function castDemoVote(id,choice){openPollBallot(id)}
async function closeDemoVote(id){
 if(!await xhConfirm('结束该议题？结束后将停止接收新选票，现有结果保留并向有权用户公开。'))return;
 try{await xhApi('/rest/v1/xh_poll_topics?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:'closed',closed_at:new Date().toISOString()})});await xhAudit('poll.close','parliament',id,{});await renderDemoVotes();}catch(e){xhToast('结束议题失败：'+e.message)}
}
async function renderDemoVotes(){
 const e=document.getElementById('demoVoteList');if(!e)return;
 if(!xhProfile()){e.innerHTML='<div class="meeting-empty">登录后查看云端议题并参与表决。<button class="text-button" onclick="showLogin()">登录账户 ›</button></div>';return}
 e.innerHTML='<div class="meeting-empty">正在读取云端议题与计票结果…</div>';
 try{
  const filter=val('voteFilter')||'open';
  const rows=await xhApi('/rest/v1/xh_poll_topics?select=id,title,description,options,results,total_votes,status,created_by,created_at,closed_at&order=created_at.desc&limit=200');
  const mine=await xhApi('/rest/v1/xh_poll_ballots?select=poll_id,choice_key&user_id=eq.'+encodeURIComponent(xhProfile().id)+'&limit=500');
  const myVotes=Object.fromEntries(mine.map(x=>[x.poll_id,x.choice_key]));
  window.xhPollTopics=rows;
  const visible=rows.filter(x=>filter==='all'||(filter==='closed'?x.status==='closed':x.status==='open'));
  e.innerHTML=visible.map(x=>{
   const options=Array.isArray(x.options)?x.options:[],results=x.results||{},total=Number(x.total_votes)||0,mineChoice=myVotes[x.id],closed=x.status==='closed';
   const optionRows=options.map((o,index)=>{const key='option_'+index,count=Number(results[key])||0,pct=total?Math.round(count/total*100):0;return '<div class="poll-result-row"><div class="poll-result-label"><span>'+escapeText(o)+'</span><b>'+count+'票 · '+pct+'%</b></div><div class="poll-result-track"><i style="width:'+pct+'%"></i></div></div>'}).join('');
   const canClose=canEdit('parliament')||canEditMasterData()||x.created_by===xhProfile().id;
   const state=closed?'<span class="poll-state closed">已封存</span>':mineChoice?'<span class="poll-state submitted">已提交选票</span>':'<span class="poll-state open">正在征集意见</span>';
   const action=closed?'<div class="poll-sealed-note">本议题已结束，统计结果已封存。</div>':mineChoice?'<div class="poll-private-note">你的选票已登记。为保障表决独立性，议题结束前不展示实时票数。</div>':'<button class="poll-enter-button" data-id="'+x.id+'" onclick="openPollBallot(this.dataset.id)">进入议题 · 开始表决 <span>›</span></button>';
   const result=closed?'<div class="poll-results">'+optionRows+'</div><div class="vote-counts"><span>有效票数 <b>'+total+'</b></span><span>选项数 <b>'+options.length+'</b></span></div>':'';
   return '<article class="vote-card vote-card-cloud"><div class="vote-card-head">'+state+'<small>'+escapeText(new Date(x.created_at).toLocaleString())+'</small></div><h3>'+escapeText(x.title)+'</h3><p>'+escapeText(x.description||'')+'</p><div class="vote-counts"><span>表决选项 <b>'+options.length+'</b></span><span>状态 <b>'+(closed?'已封存':'征集中')+'</b></span></div>'+action+result+(closed&&canClose?'<button class="vote-close" disabled>议题已封存</button>':'')+'</article>';
  }).join('')||'<div class="meeting-empty">当前筛选条件下没有议题。可切换筛选或等待议题发布。</div>';
 }catch(err){e.innerHTML='<div class="meeting-empty">云端表决服务暂不可用：'+escapeText(err.message)+'</div>'}
}

