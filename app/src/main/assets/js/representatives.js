/* 玄华代表资格登记、总统审批及代表证生成入口。 */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const esc=v=>typeof escapeText==='function'?escapeText(String(v??'')):String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 async function load(){
  const host=$('myRepresentativeCredentials'),pending=$('representativePendingApplications'),panel=$('presidentRepresentativeReview');
  if(!host)return;
  const profile=typeof xhProfile==='function'?xhProfile():null;
  if(!profile){host.textContent='请登录云端账户后查看代表资格。';if(panel)panel.hidden=true;return;}
  try{
   const rows=await xhApi('/rest/v1/representative_registry?select=id,representative_number,full_name,institution,position,term_start,term_end,status,issued_at&user_id=eq.'+encodeURIComponent(profile.id)+'&order=issued_at.desc');
   host.innerHTML=(rows||[]).map(r=>'<article class="citizen-application-record"><b>'+esc(r.institution)+' · '+esc(r.position)+'</b><p>'+esc(r.full_name)+' / '+esc(r.representative_number)+'</p><p>任期：'+esc(r.term_start)+' — '+esc(r.term_end)+' · 状态：'+esc(r.status)+'</p><button type="button" data-representative-generate="'+esc(r.id)+'">生成代表证正反面图片 / Сформировать</button></article>').join('')||'<div class="empty">尚无已签发的代表证。提交资格登记并经总统批准后，系统将生成独立证件号码。</div>';
   if(profile.role==='superadmin'){
    panel.hidden=false;
    const apps=await xhApi('/rest/v1/representative_applications?select=id,user_id,institution,position,term_start,term_end,qualification_note,submitted_at,status&status=eq.pending&order=submitted_at.asc');
    pending.innerHTML=(apps||[]).map(a=>'<article class="citizen-application-record"><b>'+esc(a.institution)+' · '+esc(a.position)+'</b><p>申请人账户：'+esc(a.user_id)+'</p><p>任期：'+esc(a.term_start)+' — '+esc(a.term_end)+'</p><p>'+esc(a.qualification_note||'未填写资格说明')+'</p><textarea data-representative-note="'+esc(a.id)+'" maxlength="1200" placeholder="审批意见；不予批准时必须填写"></textarea><div><button type="button" data-representative-review="approve" data-id="'+esc(a.id)+'">批准并签发</button> <button type="button" data-representative-review="reject" data-id="'+esc(a.id)+'">不予批准</button></div></article>').join('')||'<div class="empty">目前没有待审批的代表资格申请。</div>';
    const active=await xhApi('/rest/v1/representative_registry?select=id,representative_number,full_name,institution,position,term_start,term_end,status&status=eq.active&order=term_end.asc');
    pending.insertAdjacentHTML('beforeend','<h4>任期终止确认</h4>'+((active||[]).map(r=>'<article class="citizen-application-record"><b>'+esc(r.full_name)+' · '+esc(r.institution)+'</b><p>'+esc(r.representative_number)+' · 任期至 '+esc(r.term_end)+'</p><textarea data-term-note="'+esc(r.id)+'" maxlength="1200" placeholder="任期终止确认意见"></textarea><button type="button" data-representative-end="'+esc(r.id)+'">总统确认任期终止</button></article>').join('')||'<div class="empty">暂无待确认终止的有效代表证。</div>'));
   }else if(panel)panel.hidden=true;
  }catch(e){host.textContent='代表资格信息读取失败：'+e.message;if(pending)pending.textContent='审批列表暂不可用：'+e.message;}
 }
 async function submit(){
  const status=$('representativeApplicationStatus'),profile=typeof xhProfile==='function'?xhProfile():null;
  if(!profile){status.textContent='请先登录云端账户。';return;}
  const institution=$('representativeInstitution').value.trim(),position=$('representativePosition').value.trim(),start=$('representativeTermStart').value,end=$('representativeTermEnd').value,note=$('representativeQualificationNote').value.trim();
  if(!institution||!position||!start||!end||end<start){status.textContent='请完整填写代表机关、职务及有效任期。';return;}
  try{status.textContent='正在提交资格登记…';await xhApi('/rest/v1/rpc/xh_submit_representative_application',{method:'POST',body:JSON.stringify({p_institution:institution,p_position:position,p_term_start:start,p_term_end:end,p_qualification_note:note})});status.textContent='申请已提交，须经联邦总统审批后方可签发代表证。';$('representativeApplicationForm').querySelectorAll('input,textarea').forEach(x=>x.value='');await load();}
  catch(e){status.textContent='提交失败：'+e.message;}
 }
 document.addEventListener('click',async event=>{
  const submitButton=event.target.closest?.('#submitRepresentativeApplication');
  if(submitButton){submitButton.disabled=true;try{await submit();}finally{submitButton.disabled=false;}return;}
  if(event.target.closest?.('#refreshRepresentativeCredentials')){await load();return;}
  const gen=event.target.closest?.('[data-representative-generate]');
  if(gen){gen.disabled=true;try{const rows=await xhApi('/rest/v1/representative_registry?select=representative_number,full_name,institution,position,term_start,term_end,status&id=eq.'+encodeURIComponent(gen.dataset.representativeGenerate)+'&limit=1');const record=rows?.[0];if(!record||record.status!=='active')throw new Error('仅可生成当前有效代表证');await XHCardRenderer.generateRepresentativeCard(record);}catch(e){alert('代表证生成失败：'+e.message);}finally{gen.disabled=false;}return;}
  const end=event.target.closest?.('[data-representative-end]');
  if(end){end.disabled=true;try{const id=end.dataset.representativeEnd,note=document.querySelector('[data-term-note="'+CSS.escape(id)+'"]')?.value||'';await xhApi('/rest/v1/rpc/xh_confirm_representative_term_end',{method:'POST',body:JSON.stringify({p_representative_id:id,p_note:note})});await load();alert('已由总统确认该届代表任期终止。');}catch(e){alert('确认失败：'+e.message);}finally{end.disabled=false;}return;}
  const review=event.target.closest?.('[data-representative-review]');
  if(review){review.disabled=true;try{const id=review.dataset.id,note=document.querySelector('[data-representative-note="'+CSS.escape(id)+'"]')?.value||'';await xhApi('/rest/v1/rpc/xh_review_representative_application',{method:'POST',body:JSON.stringify({p_application_id:id,p_approve:review.dataset.representativeReview==='approve',p_note:note})});await load();alert(review.dataset.representativeReview==='approve'?'总统审批通过，代表证已签发。':'申请已不予批准。');}catch(e){alert('审批失败：'+e.message);}finally{review.disabled=false;}}
 });
 window.loadRepresentativeServices=load;
 document.addEventListener('DOMContentLoaded',()=>{load().catch(()=>{});});
})();
