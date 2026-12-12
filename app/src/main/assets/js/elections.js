/* 玄华前端模块：职责单一，保持全局函数兼容旧页面事件。 */
function electionTypeLabel(type){return type==='president'?'总统全国直选':type==='local'?'议会地方直选':'全国开放名单'}
function electionScope(){
 const type=val('electionType')||'president',district=type==='local'?val('electionDistrict'):'';
 return {type,district,key:type+'|'+district};
}
function toggleCandidateDistrict(){
 const type=val('candidateElectionType'),wrap=document.getElementById('candidateDistrictWrap');
 if(wrap)wrap.hidden=type!=='local';
}
function toggleElectionSelection(id,checked){
 const scope=electionScope(),selected=window.xhElectionSelection||[];
 const limit=scope.type==='local'?5:1;
 if(checked&&!selected.includes(id)){
  if(selected.length>=limit){xhToast('该类别最多选择'+limit+'名候选人');const box=document.querySelector('[data-election-candidate="'+id+'"]');if(box)box.checked=false;return}
  selected.push(id);
 }else if(!checked){window.xhElectionSelection=selected.filter(x=>x!==id)}
 if(checked)window.xhElectionSelection=selected;
 const count=window.xhElectionSelection?.length||0;
 const text=document.getElementById('electionSelectionCount');if(text)text.textContent='已选择 '+count+' / '+limit+' 名';
 const submit=document.getElementById('electionSubmitButton');if(submit)submit.disabled=count!==limit;
}
async function addDemoCandidate(){
 const p=xhProfile(),type=val('candidateElectionType'),name=val('candidateName'),party=val('candidateParty'),bio=val('candidateBio'),district=type==='local'?val('candidateDistrict'):null,status=document.getElementById('candidateStatus');
 if(!p){if(status)status.textContent='请先登录账户后登记候选人。';return}
 if(!name||!party||!bio){if(status)status.textContent='请完整填写候选人名称、党派身份和简介。';return}
 if(!canEditMasterData()&&!canEdit('election')){if(status)status.textContent='当前账户没有候选人登记权限，请联系中央选举事务委员会授权。';return}
 try{
  await xhApi('/rest/v1/xh_election_candidates',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({election_type:type,district,name,party,bio,created_by:p.id,active:true})});
  ['candidateName','candidateParty','candidateBio'].forEach(id=>{const x=document.getElementById(id);if(x)x.value=''});
  if(status)status.textContent='候选人资料已登记至玄华云端。';await xhAudit('election.candidate.create','election',name,{election_type:type,district});await renderElectionSimulator();
 }catch(e){if(status)status.textContent='候选人登记失败：'+e.message}
}
async function castElectionDemo(){
 const p=xhProfile(),scope=electionScope(),selected=[...(window.xhElectionSelection||[])];
 const required=scope.type==='local'?5:1;
 if(!p){xhToast('请先登录后参与选举演练');return}
 if(selected.length!==required){xhToast('当前选举类别需要选择'+required+'名候选人');return}
 try{
  await xhApi('/rest/v1/xh_election_ballots',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({election_type:scope.type,district:scope.district||null,voter_id:p.id,selections:selected})});
  window.xhElectionSelection=[];await xhAudit('election.ballot.submit','election',scope.key,{selection_count:selected.length});xhToast('选票已安全提交至云端。');await renderElectionSimulator();
 }catch(e){xhToast(e.message.includes('duplicate')||e.message.includes('unique')?'该类别与选区已经提交过选票。':'选票提交失败：'+e.message)}
}
async function renderElectionSimulator(){
 const scope=electionScope(),p=xhProfile(),ballot=document.getElementById('electionBallotList'),directory=document.getElementById('candidateDirectory'),results=document.getElementById('electionResultSummary'),districtWrap=document.getElementById('electionDistrictWrap');
 if(districtWrap)districtWrap.hidden=scope.type!=='local';
 if(!p){if(ballot)ballot.innerHTML='<div class="meeting-empty">请登录账户后查看云端候选人并参与演练。</div>';return}
 if(ballot)ballot.innerHTML='<div class="meeting-empty">正在读取候选人名册与个人选票…</div>';
 try{
  if(window.xhElectionScope!==scope.key){window.xhElectionScope=scope.key;window.xhElectionSelection=[]}
  const filter='/rest/v1/xh_election_candidates?select=id,election_type,district,name,party,bio,vote_count,active,created_at&active=eq.true&election_type=eq.'+encodeURIComponent(scope.type)+(scope.type==='local'?'&district=eq.'+encodeURIComponent(scope.district):'')+'&order=created_at.asc&limit=300';
  const allCandidates=await xhApi('/rest/v1/xh_election_candidates?select=id,election_type,district,name,party,bio,vote_count,active,created_at&active=eq.true&order=created_at.asc&limit=500');
  const candidates=await xhApi(filter);
  let ballotQuery='/rest/v1/xh_election_ballots?select=id,selections,election_type,district,created_at&voter_id=eq.'+encodeURIComponent(p.id)+'&election_type=eq.'+encodeURIComponent(scope.type)+'&limit=1';
  ballotQuery+=scope.type==='local'?'&district=eq.'+encodeURIComponent(scope.district):'&district=is.null';
  const mine=(await xhApi(ballotQuery))[0]||null,submitted=Array.isArray(mine?.selections)?mine.selections:[];
  if(mine)window.xhElectionSelection=[...submitted];
  const limit=scope.type==='local'?5:1;
  const hint=document.getElementById('electionSelectionHint');
  if(hint)hint.textContent=mine?'本账户已于 '+new Date(mine.created_at).toLocaleString()+' 提交选票。选票不可修改或撤回。':(scope.type==='local'?'请选择五名不同候选人后提交选票。':'请选择一名候选人后提交选票。');
  const count=document.getElementById('electionSelectionCount');if(count)count.textContent='已选择 '+(window.xhElectionSelection?.length||0)+' / '+limit+' 名';
  const submit=document.getElementById('electionSubmitButton');if(submit){submit.disabled=!!mine||(window.xhElectionSelection?.length||0)!==limit;submit.textContent=mine?'选票已提交':'确认并提交选票'}
  if(ballot){
   ballot.innerHTML=candidates.map(x=>{
    const checked=submitted.includes(x.id)||(!mine&&(window.xhElectionSelection||[]).includes(x.id));
    return '<article class="candidate-card candidate-card-cloud"><div class="candidate-avatar">'+escapeText((x.name||'候').slice(0,1))+'</div><div class="candidate-main"><small>'+escapeText(x.party)+' · '+escapeText(electionTypeLabel(x.election_type))+'</small><b>'+escapeText(x.name)+'</b><p>'+escapeText(x.bio||'暂无候选人简介')+'</p></div><label class="candidate-select"><input type="checkbox" data-election-candidate="'+x.id+'" '+(checked?'checked':'')+' '+(mine?'disabled':'')+' onchange="toggleElectionSelection(this.dataset.electionCandidate,this.checked)"><span>'+(mine?(checked?'已投':'—'):(checked?'已选择':'选择'))+'</span></label></article>';
   }).join('')||'<div class="meeting-empty">当前选举类别尚无候选人。可由获得选举管理权限的账户在“候选人名册”中登记。</div>';
  }
  if(directory){
   directory.innerHTML=allCandidates.map(x=>'<article class="candidate-directory-row"><b>'+escapeText(x.name)+'</b><span>'+escapeText(electionTypeLabel(x.election_type))+(x.district?' · '+escapeText(x.district):'')+' · '+escapeText(x.party)+'</span><p>'+escapeText(x.bio||'暂无简介')+'</p><small>'+(x.active?'有效候选人':'已停用')+'</small></article>').join('')||'<div class="meeting-empty">云端候选人名册为空。</div>';
  }
  if(results){
   const total=candidates.reduce((n,x)=>n+(Number(x.vote_count)||0),0);
   const ranked=[...candidates].sort((a,b)=>(Number(b.vote_count)||0)-(Number(a.vote_count)||0));
   results.innerHTML='<div class="election-results-overview"><b>'+total+'</b><span>候选人累计得票</span><small>'+escapeText(electionTypeLabel(scope.type))+(scope.district?' · '+escapeText(scope.district):'')+'</small></div>'+ranked.map((x,i)=>{const votes=Number(x.vote_count)||0,pct=total?Math.round(votes/total*100):0;return '<div class="election-result-row election-result-cloud"><div><b>'+String(i+1).padStart(2,'0')+' · '+escapeText(x.name)+'</b><small>'+escapeText(x.party)+'</small><div class="poll-result-track"><i style="width:'+pct+'%"></i></div></div><strong>'+votes+' 票 · '+pct+'%</strong></div>'}).join('')||'<div class="meeting-empty">当前类别尚无候选人或投票记录。</div>';
  }
 }catch(err){if(ballot)ballot.innerHTML='<div class="meeting-empty">云端选举服务暂不可用：'+escapeText(err.message)+'</div>'}
}
