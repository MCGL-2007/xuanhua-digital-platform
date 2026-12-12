/* 玄华前端模块：职责单一，保持全局函数兼容旧页面事件。 */
async function saveFeedback(){const p=xhProfile(),content=val('feedbackContent');if(!p){alert('请先登录后提交反馈');return}if(!content){alert('请填写反馈内容');return}try{const category=document.getElementById('feedbackType').value;const rows=await xhApi('/rest/v1/feedback?select=id',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({user_id:p.id,category,content})});await xhAudit('feedback.submit','feedback',rows?.[0]?.id,{category});document.getElementById('feedbackContent').value='';document.getElementById('feedbackStatus').textContent='反馈已提交至玄华云端';await renderFeedback()}catch(e){document.getElementById('feedbackStatus').textContent='提交失败：'+e.message}}
function feedbackStatusLabel(status){return ({submitted:'已提交 · 待受理',processing:'办理中',replied:'已答复',closed:'已办结'})[status]||status||'状态未知'}
async function renderFeedback(){const p=xhProfile(),e=document.getElementById('feedbackHistory');if(!e)return;if(!p){e.innerHTML='<div class="service-empty">登录后即可提交申请并追踪办理进度。</div>';return}try{const rows=await xhApi('/rest/v1/feedback?select=id,category,content,status,response,created_at&order=created_at.desc');e.innerHTML=rows.map(x=>'<article class="service-case"><div class="service-case-head"><div><small>申请编号 '+escapeText(String(x.id).slice(0,8).toUpperCase())+'</small><b>'+escapeText(x.category)+'</b></div><span class="service-status '+escapeText(x.status)+'">'+escapeText(feedbackStatusLabel(x.status))+'</span></div><p>'+escapeText(x.content)+'</p><small class="service-case-time">'+escapeText(new Date(x.created_at).toLocaleString())+'</small>'+(x.response?'<div class="service-response"><b>办理意见</b><p>'+escapeText(x.response)+'</p></div>':'')+(canEdit('feedback')?'<button class="text-button" onclick="handleFeedback(&quot;'+x.id+'&quot;)">受理 / 回复此申请 ›</button>':'')+'</article>').join('')||'<div class="service-empty">目前没有申请记录。提交第一份申请后，可在这里追踪办理进度。</div>'}catch(err){e.textContent='读取失败：'+escapeText(err.message)}}
async function handleFeedback(id){if(!canEdit('feedback'))return;const response=await xhPrompt('填写处理意见或回复（留空则标记为处理中）：');if(response===null)return;const p=xhProfile(),status=response.trim()?'replied':'processing';try{await xhApi('/rest/v1/feedback?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status,response:response.trim()||null,handled_by:p.id})});await renderFeedback()}catch(e){alert('处理反馈失败：'+e.message)}}
function clearFeedback(){alert('云端反馈记录由平台统一留档，当前版本不提供本机清空。')}
async function saveParliamentItem(status){
 const p=xhProfile(),statusBox=document.getElementById('parliamentStatus');
 if(!p){statusBox.textContent='请先登录云端账户';return false}
 const title=val('parliamentTitle'),body=val('parliamentBody'),type=document.getElementById('parliamentType').value,when=document.getElementById('parliamentMeetingAt').value;
 if(!title||!body){statusBox.textContent='标题和正文不能为空';return false}
 const id=document.getElementById('parliamentTitle').dataset.editId;
 const payload={item_type:type,title,body,status,meeting_at:when?new Date(when).toISOString():null,submitted_by:p.id};
 try{
  let rows;
  if(id){
   rows=await xhApi('/rest/v1/parliament_items?id=eq.'+encodeURIComponent(id)+'&select=id',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(payload)});
   if(!rows?.length)throw new Error('未能更新事项，请检查本人权限或事项状态');
   await xhAudit('parliament.update','parliament',id,{item_type:type,status});
  }else{
   rows=await xhApi('/rest/v1/parliament_items?select=id',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(payload)});
   if(!rows?.[0]?.id)throw new Error('云端未返回议案编号');
   await xhAudit('parliament.create','parliament',rows[0].id,{item_type:type,status});
  }
  ['parliamentTitle','parliamentBody','parliamentMeetingAt'].forEach(id=>{const e=document.getElementById(id);if(e)e.value=''});
  delete document.getElementById('parliamentTitle').dataset.editId;
  statusBox.textContent=status==='draft'?'草稿已保存至云端。':'事项已正式提交，已进入议会待受理队列。';
  await renderParliament();xhToast(status==='draft'?'议案草稿已保存':'议案已提交至议会事务处');
  return true;
 }catch(e){statusBox.textContent='保存失败：'+e.message;return false}
}
async function reviewParliamentSubmission(){
 const title=val('parliamentTitle'),body=val('parliamentBody'),type=document.getElementById('parliamentType').value,when=document.getElementById('parliamentMeetingAt').value;
 const status=document.getElementById('parliamentStatus');
 if(!xhProfile()){status.textContent='请先登录云端账户';return}
 if(!title||!body){status.textContent='请先填写事项标题和正文';return}
 const labels={bill:'议案',meeting:'会议通知',minutes:'会议纪要',vote:'表决事项'};
 const ok=await xhConfirm('请核对以下资料。正式提交后，事项将进入议会待受理队列；如需修改，请先返回编辑。\\n\\n事项类型：'+(labels[type]||type)+'\\n事项标题：'+title+'\\n正文长度：'+body.length+' 字'+(when?'\\n会议时间：'+new Date(when).toLocaleString():'') ,{title:'议会事项提交核对',confirmText:'确认并正式提交'});
 if(ok)await saveParliamentItem('submitted');
}
async function renderParliament(){
 const e=document.getElementById('parliamentList');if(!e)return;const p=xhProfile();if(!p){e.textContent='请先登录后查看议会事务';return}
 try{
  const type=document.getElementById('parliamentFilter')?.value||'',q=(document.getElementById('parliamentSearch')?.value||'').trim().toLowerCase();
  const rows=await xhApi('/rest/v1/parliament_items?select=id,item_type,title,body,status,submitted_by,meeting_at,decision_text,created_at,updated_at&order=created_at.desc&limit=300');
  window.xhParliamentItems=rows||[];
  const labels={bill:'议案',meeting:'会议通知',minutes:'会议纪要',vote:'表决事项'},statusLabels={draft:'草稿',submitted:'待受理',under_review:'审议中',approved:'已通过',rejected:'未通过',archived:'已归档'};
  const set=(id,v)=>{const x=document.getElementById(id);if(x)x.textContent=v};
  set('parliamentTotal',rows.length);set('parliamentReview',rows.filter(x=>x.status==='under_review').length);set('parliamentApproved',rows.filter(x=>x.status==='approved').length);set('parliamentDrafts',rows.filter(x=>x.status==='draft').length);
  const data=rows.filter(x=>(!type||x.item_type===type)&&(!q||(x.title+' '+x.body+' '+(labels[x.item_type]||'')).toLowerCase().includes(q)));
  e.innerHTML=data.map(x=>{
   const steps=['draft','submitted','under_review','approved','archived'],pos=steps.indexOf(x.status),progress=x.status==='rejected'?4:(pos<0?1:pos+1);
   const mine=x.submitted_by===p.id,canManage=canEdit('parliament');
   return '<article class="parliament-record"><div class="parliament-record-head"><span class="tag">'+escapeText(labels[x.item_type]||x.item_type)+'</span><span class="parliament-status status-'+escapeText(x.status)+'">'+escapeText(statusLabels[x.status]||x.status)+'</span></div><h3>'+escapeText(x.title)+'</h3><small>登记 '+escapeText(new Date(x.created_at).toLocaleString())+(x.updated_at&&x.updated_at!==x.created_at?' · 最近更新 '+escapeText(new Date(x.updated_at).toLocaleString()):'')+'</small><div class="parliament-card-bottom"><span>'+escapeText(x.status==='draft'?'尚未提交':x.status==='submitted'?'等待议会事务处受理':x.status==='under_review'?'正在审议':x.status==='archived'?'已形成卷宗':x.status==='approved'?'决定已形成':'已作出不通过决定')+'</span><button data-id="'+x.id+'" onclick="openParliamentDossier(this.dataset.id)">打开事项卷宗 <b>›</b></button></div><div class="workflow-track">'+steps.map((st,i)=>'<span class="'+(i<progress?'reached':'')+'">'+['登记','提交','审议','决定','归档'][i]+'</span>').join('')+'</div>'+(mine&&['draft','submitted'].includes(x.status)?'<button class="text-button" onclick="editParliamentItem(&quot;'+x.id+'&quot;)">编辑本人事项 ›</button>':'')+'</article>';
  }).join('')||'<div class="empty-state">没有符合条件的议会事项。你可以提交新议案，或调整搜索条件。</div>';
 }catch(err){e.textContent='读取失败：'+escapeText(err.message)}
}
async function openParliamentDossier(id){
 const mount=document.getElementById('parliamentDossierMount');if(!mount)return;
 try{
  const [rows,events]=await Promise.all([xhApi('/rest/v1/parliament_items?id=eq.'+encodeURIComponent(id)+'&select=id,item_type,title,body,status,submitted_by,meeting_at,decision_text,created_at,updated_at'),xhApi('/rest/v1/audit_logs?select=id,actor_id,action,detail,created_at&module=eq.parliament&record_id=eq.'+encodeURIComponent(id)+'&order=created_at.asc&limit=100').catch(()=>[])]);
  const x=rows?.[0];if(!x){xhToast('该事项不存在或当前账户无权查阅');return}
  window.xhActiveParliamentItem=x;
  const labels={bill:'议案',meeting:'会议通知',minutes:'会议纪要',vote:'表决事项'},statuses={draft:'草稿',submitted:'待受理',under_review:'审议中',approved:'已通过',rejected:'未通过',archived:'已归档'};
  const stage=x.status==='draft'?0:x.status==='submitted'?1:x.status==='under_review'?2:(x.status==='approved'||x.status==='rejected')?3:4;
  const stageNames=['登记','提交','审议','决定','归档'];
  const manager=canEdit('parliament'),owner=x.submitted_by===xhProfile()?.id;
  let action='';
  if(manager&&x.status==='submitted')action='<div class="dossier-next-step"><small>下一程序</small><b>受理并列入议事日程</b><p>受理后，事项状态将变更为审议中。</p><button class="dossier-primary" onclick="advanceParliamentItem(&quot;'+x.id+'&quot;,&quot;under_review&quot;)">受理并开始审议 ›</button></div>';
  else if(manager&&x.status==='under_review')action='<div class="dossier-next-step"><small>审议结论</small><b>形成正式审议决定</b><p>请先填写决定依据，再选择通过或不通过。决定文本将与状态一并保存。</p><label for="parliamentDecisionInput">审议意见与决定依据</label><textarea id="parliamentDecisionInput" maxlength="3000" placeholder="写明审议过程、主要意见、表决结论及依据。"></textarea><div class="dossier-decision-actions"><button onclick="advanceParliamentItem(&quot;'+x.id+'&quot;,&quot;approved&quot;)">形成通过决定</button><button onclick="advanceParliamentItem(&quot;'+x.id+'&quot;,&quot;rejected&quot;)">形成不通过决定</button></div></div>';
  else if(manager&&(x.status==='approved'||x.status==='rejected'))action='<div class="dossier-next-step"><small>最后程序</small><b>整理正式卷宗</b><p>核对决定文本后，可将事项归档。归档后事项进入只读状态。</p><button class="dossier-primary" onclick="advanceParliamentItem(&quot;'+x.id+'&quot;,&quot;archived&quot;)">确认归档入卷 ›</button></div>';
  else if(owner&&['draft','submitted'].includes(x.status))action='<div class="dossier-next-step"><small>提交人操作</small><b>'+(x.status==='draft'?'草稿尚未正式提交':'事项已进入待受理队列')+'</b><p>'+(x.status==='draft'?'可继续编辑，完成后从议会事务表单正式提交。':'受理前可修订本人提交的事项。')+'</p><button class="dossier-secondary" onclick="editParliamentItem(&quot;'+x.id+'&quot;)">返回编辑事项</button></div>';
  const workflowEvents=(events||[]).filter(e=>e.action==='parliament.workflow.transition');
  const submittedEvent=(events||[]).find(e=>(e.action==='parliament.create'||e.action==='parliament.update')&&e.detail?.status==='submitted');
  const eventFor=target=>workflowEvents.find(e=>e.detail?.to===target);
  const stageEvents=[{created_at:x.created_at,actor_id:x.submitted_by},submittedEvent||(x.status==='submitted'?{created_at:x.updated_at}:null),eventFor('under_review')||(x.status==='under_review'?{created_at:x.updated_at}:null),eventFor(x.status==='rejected'?'rejected':'approved')||(['approved','rejected'].includes(x.status)?{created_at:x.updated_at}:null),eventFor('archived')||(x.status==='archived'?{created_at:x.updated_at}:null)];
  const timeline=stageNames.map((name,i)=>{
   const event=stageEvents[i],complete=i<stage,active=i===stage;
   const when=event?.created_at?new Date(event.created_at).toLocaleString():(i===0?new Date(x.created_at).toLocaleString():'等待办理');
   const actor=event?.actor_id?'办理账户 '+String(event.actor_id).slice(0,8).toUpperCase():'';
   return '<div class="dossier-timeline-step '+(complete?'done':active?'current':'')+'"><span>'+(complete?'✓':String(i+1).padStart(2,'0'))+'</span><div><b>'+name+'</b><small>'+(active?'当前阶段':complete?'已完成':'等待前序程序')+'</small><small class="dossier-step-time">'+escapeText(when)+'</small>'+(actor?'<small class="dossier-step-actor">'+escapeText(actor)+'</small>':'')+'</div></div>';
  }).join('');
  const processEvents=[];
  if(submittedEvent)processEvents.push({label:'正式提交',event:submittedEvent});
  workflowEvents.forEach(event=>processEvents.push({label:({under_review:'受理并列入审议',approved:'形成通过决定',rejected:'形成不通过决定',archived:'归档入卷'})[event.detail?.to]||'程序状态更新',event}));
  processEvents.sort((a,b)=>new Date(a.event.created_at)-new Date(b.event.created_at));
  const historyHtml=processEvents.length?processEvents.map(item=>'<div class="dossier-history-item"><span class="dossier-history-dot"></span><div><b>'+escapeText(item.label)+'</b><small>'+escapeText(new Date(item.event.created_at).toLocaleString())+' · 办理账户 '+escapeText(String(item.event.actor_id||'').slice(0,8).toUpperCase())+'</small></div></div>').join(''):'<p class="dossier-history-empty">事项登记已记录。后续受理、审议、决定与归档操作将在发生后自动追加至此处。</p>';
  mount.innerHTML='<div class="dossier-overlay" role="dialog" aria-modal="true" aria-labelledby="parliamentDossierTitle"><section class="dossier-sheet"><div class="dossier-topline"><span>玄华中央议会 · 事项卷宗</span><button onclick="closeParliamentDossier()" aria-label="关闭卷宗">×</button></div><div class="dossier-ref">PARLIAMENTARY RECORD / '+escapeText(x.id.slice(0,8).toUpperCase())+'</div><div class="dossier-heading"><span>'+escapeText(labels[x.item_type]||x.item_type)+'</span><b class="parliament-status status-'+escapeText(x.status)+'">'+escapeText(statuses[x.status]||x.status)+'</b></div><h2 id="parliamentDossierTitle">'+escapeText(x.title)+'</h2><div class="dossier-meta"><span>登记时间 '+escapeText(new Date(x.created_at).toLocaleString())+'</span>'+(x.meeting_at?'<span>会议时间 '+escapeText(new Date(x.meeting_at).toLocaleString())+'</span>':'')+'<span>最近更新 '+escapeText(new Date(x.updated_at||x.created_at).toLocaleString())+'</span></div><div class="dossier-content"><small>事项正文</small><p>'+escapeText(x.body)+'</p></div><div class="dossier-process"><div class="dossier-section-title"><small>PROCEDURAL TRACK</small><b>办理程序</b></div><div class="dossier-timeline">'+timeline+'</div></div>'+(x.decision_text?'<div class="dossier-decision"><small>正式审议决定 / 处理意见</small><p>'+escapeText(x.decision_text)+'</p></div>':'')+ '<div class="dossier-history"><div class="dossier-section-title"><small>PROCESS LOG</small><b>实际办理记录</b></div>'+historyHtml+'</div>'+action+'<div class="dossier-footer"><span>本卷宗状态由云端记录提供</span><button onclick="closeParliamentDossier()">返回事项列表</button></div></section></div>';
  const overlay=mount.querySelector('.dossier-overlay');overlay.addEventListener('click',e=>{if(e.target===overlay)closeParliamentDossier()});
 }catch(e){xhToast('打开事项卷宗失败：'+e.message)}
}
function closeParliamentDossier(){const mount=document.getElementById('parliamentDossierMount');if(mount)mount.innerHTML='';window.xhActiveParliamentItem=null}
async function advanceParliamentItem(id,nextStatus){
 if(!canEdit('parliament')){xhToast('当前账户没有议会事项办理权限');return}
 const transitions={submitted:['under_review'],under_review:['approved','rejected'],approved:['archived'],rejected:['archived']};
 try{
  const rows=await xhApi('/rest/v1/parliament_items?id=eq.'+encodeURIComponent(id)+'&select=id,title,status,decision_text');
  const x=rows?.[0];if(!x)throw new Error('事项不存在或无权访问');
  if(!(transitions[x.status]||[]).includes(nextStatus))throw new Error('程序状态已变化，请刷新卷宗后再办理');
  const patch={status:nextStatus};
  if(nextStatus==='approved'||nextStatus==='rejected'){
   const decision=document.getElementById('parliamentDecisionInput')?.value.trim()||'';
   if(decision.length<10){xhToast('决定依据至少填写10个字，不能只选择结果');return}
   patch.decision_text=decision;
  }
  const labels={under_review:'受理并列入审议',approved:'形成通过决定',rejected:'形成不通过决定',archived:'归档入卷'};
  const ok=await xhConfirm('即将执行：'+labels[nextStatus]+'\\n事项：'+x.title+'\\n当前阶段：'+x.status+'\\n下一阶段：'+nextStatus+'\\n\\n该操作将更新云端事项状态并写入审计记录。',{title:'议会程序办理确认',confirmText:'确认办理'});
  if(!ok)return;
  const updated=await xhApi('/rest/v1/parliament_items?id=eq.'+encodeURIComponent(id)+'&select=id',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(patch)});
  if(!updated?.length)throw new Error('云端未确认状态更新，请检查办理权限');
  await xhAudit('parliament.workflow.transition','parliament',id,{from:x.status,to:nextStatus,decision_text:patch.decision_text||null});
  await renderParliament();await openParliamentDossier(id);xhToast('已完成：'+labels[nextStatus]);
 }catch(e){xhToast('办理未完成：'+e.message)}
}
async function editParliamentItem(id){
 try{
  const rows=await xhApi('/rest/v1/parliament_items?id=eq.'+encodeURIComponent(id)+'&select=id,item_type,title,body,meeting_at,status,submitted_by');
  const x=rows?.[0];if(!x)return;
  if(x.submitted_by!==xhProfile()?.id||!['draft','submitted'].includes(x.status)){xhToast('仅可编辑本人尚未受理的议会事项');return}
  closeParliamentDossier();
  document.getElementById('parliamentType').value=x.item_type;document.getElementById('parliamentTitle').value=x.title;document.getElementById('parliamentBody').value=x.body;document.getElementById('parliamentMeetingAt').value=x.meeting_at?new Date(x.meeting_at).toISOString().slice(0,16):'';document.getElementById('parliamentTitle').dataset.editId=x.id;document.getElementById('parliamentTitle').scrollIntoView({behavior:'smooth'});
 }catch(e){xhToast('读取事项失败：'+e.message)}
}
async function renderAuditLogs(){const e=document.getElementById('auditList');if(!e)return;if(role()!=='superadmin'){e.textContent='仅超级管理员可查看完整审计记录';return}try{const module=document.getElementById('auditModule')?.value||'';const rows=await xhApi('/rest/v1/audit_logs?select=id,actor_id,action,module,record_id,detail,created_at&order=created_at.desc&limit=100'+(module?'&module=eq.'+encodeURIComponent(module):''));e.innerHTML=rows.map(x=>'<article class="history-item"><b>'+escapeText(x.action)+'</b><small>'+escapeText(x.module||'—')+' · '+escapeText(new Date(x.created_at).toLocaleString())+'</small><p>操作账户：'+escapeText(x.actor_id||'—')+' · 记录：'+escapeText(x.record_id||'—')+'</p><p>'+escapeText(JSON.stringify(x.detail||{}))+'</p></article>').join('')||'暂无操作日志'}catch(err){e.textContent='读取日志失败：'+escapeText(err.message)}}



