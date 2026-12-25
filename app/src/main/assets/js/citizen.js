/* 玄华数字政务平台：公民登记、证件和模拟钱包业务。 */
function citizenT(key,fallback){return window.xhT?window.xhT(key,fallback):fallback;}
function citizenDate(value){
 const d=value?new Date(value):null;
 const locale=window.xhGetLanguage?.()||document.documentElement.lang||'zh-CN';
 return d&&!Number.isNaN(d.getTime())?new Intl.DateTimeFormat(locale,{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(d):citizenT('citizen.date.unavailable','时间记录不可用');
}
function citizenStatusLabel(status){
 const labels={pending:['citizen.status.pending','等待审核'],approved:['citizen.status.approved','审核通过'],rejected:['citizen.status.rejected','未予批准'],active:['citizen.status.active','有效'],suspended:['citizen.status.suspended','已暂停'],revoked:['citizen.status.revoked','已注销']};
 const entry=labels[status];return entry?citizenT(entry[0],entry[1]):citizenT('citizen.status.unknown','状态待核验');
}
let xhCitizenLoadGeneration=0;
let xhWalletLedgerRows=[];
let xhWalletLedgerPage=1;
const xhWalletLedgerPageSize=20;
function renderWalletLedger(){
 const host=document.getElementById('walletTransactions');
 if(!host)return;
 const query=(document.getElementById('walletLedgerSearch')?.value||'').trim().toLocaleLowerCase();
 const kind=document.getElementById('walletLedgerType')?.value||'all';
 const filtered=xhWalletLedgerRows.filter(t=>{
  const memo=String(t.memo||'').toLocaleLowerCase();
  const type=String(t.transaction_type||'').toLocaleLowerCase();
  return (!query||memo.includes(query)||type.includes(query))&&(kind==='all'||type===kind);
 });
 const pages=Math.max(1,Math.ceil(filtered.length/xhWalletLedgerPageSize));
 xhWalletLedgerPage=Math.min(xhWalletLedgerPage,pages);
 const start=(xhWalletLedgerPage-1)*xhWalletLedgerPageSize;
 const typeLabels={treasury_issue:'国库发放',treasury_deduct:'国库扣减',adjustment:'账户调整'};
 const fmt=n=>new Intl.NumberFormat(window.xhGetLanguage?.()||'zh-CN',{maximumFractionDigits:2}).format(n);
 host.innerHTML=filtered.slice(start,start+xhWalletLedgerPageSize).map(t=>{
  const delta=Number(t.delta),balance=Number(t.balance_after),valid=Number.isFinite(delta)&&Number.isFinite(balance);
  const memo=String(t.memo||'未填写摘要'),type=String(t.transaction_type||'其他');
  return '<details class="wallet-ledger-row"><summary><div><b class="'+(valid&&delta>0?'positive':'negative')+'">'+(valid?(delta>0?'+':'')+fmt(delta)+' XHC':'金额记录异常')+'</b><small>'+escapeText(memo)+'</small></div><div class="wallet-ledger-meta"><b>'+(valid?fmt(balance)+' XHC':'余额不可用')+'</b><small>'+escapeText(citizenDate(t.created_at))+'</small></div></summary><div class="wallet-ledger-detail"><span>流水类型：'+escapeText(typeLabels[type]||type||'未分类')+'</span><span>流水编号：'+escapeText(t.id||'未提供')+'</span><span>记账后余额：'+(valid?escapeText(fmt(balance))+' XHC':'不可用')+'</span><span>记录时间：'+escapeText(citizenDate(t.created_at))+'</span></div></details>';
 }).join('')||'<div class="empty">'+escapeText(citizenT('citizen.wallet.transactions.empty','没有符合条件的收支记录。'))+'</div>';
 const pager=document.getElementById('walletLedgerPager');
 if(pager)pager.innerHTML='<span>共 '+filtered.length+' 条 · 第 '+xhWalletLedgerPage+' / '+pages+' 页</span><div><button type="button" data-wallet-page="prev" '+(xhWalletLedgerPage<=1?'disabled':'')+'>上一页</button><button type="button" data-wallet-page="next" '+(xhWalletLedgerPage>=pages?'disabled':'')+'>下一页</button></div>';
}
function ensureWalletLedgerTools(){
 const host=document.getElementById('walletTransactions');
 if(!host||document.getElementById('walletLedgerTools'))return;
 host.insertAdjacentHTML('beforebegin','<div id="walletLedgerTools" class="wallet-ledger-tools" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(120px,auto);gap:8px;margin:12px 0"><input id="walletLedgerSearch" type="search" maxlength="100" placeholder="搜索流水摘要或类型" aria-label="搜索钱包流水"><select id="walletLedgerType" aria-label="筛选流水类型"><option value="all">全部类型</option><option value="treasury_issue">国库发放</option><option value="treasury_deduct">国库扣减</option><option value="adjustment">账户调整</option></select></div>');
 host.insertAdjacentHTML('afterend','<div id="walletLedgerPager" class="wallet-ledger-pager" style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin:10px 0;font-size:13px"></div>');
 const search=document.getElementById('walletLedgerSearch'),type=document.getElementById('walletLedgerType');
 search?.addEventListener('input',()=>{xhWalletLedgerPage=1;renderWalletLedger()});
 type?.addEventListener('change',()=>{xhWalletLedgerPage=1;renderWalletLedger()});
}
async function loadCitizenServices(){
 const requestGeneration=++xhCitizenLoadGeneration;
 const p=xhProfile(),status=document.getElementById('citizenApplicationStatus');
 if(!p){
  document.getElementById('citizenCardName').textContent=citizenT('citizen.login.required','请先登录');
  document.getElementById('citizenCardNumber').textContent=citizenT('citizen.login.apply','登录后提交入籍申请');
  document.getElementById('citizenCardRegion').textContent=citizenT('citizen.region.prefix','户籍地区：')+citizenT('citizen.not.registered','未登记');
  document.getElementById('citizenCardIssuedAt').textContent=citizenT('citizen.issued.prefix','签发日期：')+'—';
  document.getElementById('myCitizenApplications').textContent=citizenT('citizen.login.cloud','请登录云端账户。');
  document.getElementById('walletBalance').textContent='—';
  document.getElementById('walletTransactions').textContent=citizenT('citizen.login.cloud','请登录云端账户。');
  document.getElementById('citizenApplicationForm').hidden=false;
  document.getElementById('citizenReviewPanel').hidden=true;
  document.getElementById('walletTreasuryPanel').hidden=true;
  await loadOfficialAccountApplication(null);
  return;
 }
 try{
  // Load each service independently so a wallet outage cannot hide a valid citizen record.
  const results=await Promise.allSettled([
   xhApi('/rest/v1/citizen_registry?select=citizen_number,legal_name,region,status,issued_at&user_id=eq.'+encodeURIComponent(p.id)+'&limit=1'),
   xhApi('/rest/v1/citizen_applications?select=id,legal_name,region,status,review_note,created_at,reviewed_at&user_id=eq.'+encodeURIComponent(p.id)+'&order=created_at.desc'),
   xhApi('/rest/v1/wallet_accounts?select=balance,currency_code&user_id=eq.'+encodeURIComponent(p.id)+'&limit=1'),
   xhApi('/rest/v1/wallet_transactions?select=id,delta,balance_after,transaction_type,memo,created_at&user_id=eq.'+encodeURIComponent(p.id)+'&order=created_at.desc&limit=200')
  ]);
  if(requestGeneration!==xhCitizenLoadGeneration||xhProfile()?.id!==p.id)return;
  const [registryResult,appsResult,accountResult,txResult]=results;
  const errors=[];
  const registry=registryResult.status==='fulfilled'?registryResult.value:null;
  const apps=appsResult.status==='fulfilled'?appsResult.value:null;
  const account=accountResult.status==='fulfilled'?accountResult.value:null;
  const tx=txResult.status==='fulfilled'?txResult.value:null;
  const c=registry?.[0];
  const cardImageButton=document.getElementById('generateCitizenCardButton');
  if(cardImageButton)cardImageButton.hidden=!(c&&c.status==='active');
  if(registryResult.status==='rejected'){
   errors.push('公民登记信息暂不可用');
   document.getElementById('citizenCardName').textContent='登记信息暂不可用';
   document.getElementById('citizenCardNumber').textContent='请稍后刷新核验';
   document.getElementById('citizenCardRegion').textContent=citizenT('citizen.region.prefix','户籍地区：')+'—';
   document.getElementById('citizenCardIssuedAt').textContent=citizenT('citizen.issued.prefix','签发日期：')+'—';
  }else{
   document.getElementById('citizenCardName').textContent=c?String(c.legal_name||''):citizenT('citizen.not.registered','尚未入籍');
   document.getElementById('citizenCardNumber').textContent=c?c.citizen_number:citizenT('citizen.application.required','提交入籍申请并经审核后领取');
   document.getElementById('citizenCardRegion').textContent=citizenT('citizen.region.prefix','户籍地区：')+(c?.region||citizenT('citizen.not.registered','未登记'));
   document.getElementById('citizenCardIssuedAt').textContent=citizenT('citizen.issued.prefix','签发日期：')+(c?citizenDate(c.issued_at):'—');
  }
  const card=document.getElementById('citizenCard');
  if(card){
   card.dataset.status=registryResult.status==='rejected'?'unavailable':c?.status||'not-issued';
   card.setAttribute('aria-label',registryResult.status==='rejected'?'公民登记信息暂不可用':c?citizenT('citizen.card.aria.prefix','玄华公民证，')+c.legal_name+'，'+citizenStatusLabel(c.status):citizenT('citizen.card.aria.unissued','尚未签发公民证'));
  }
  document.getElementById('citizenApplicationForm').hidden=!!c||registryResult.status==='rejected';
  const applicationList=document.getElementById('myCitizenApplications');
  if(appsResult.status==='rejected'){
   errors.push('申请记录暂不可用');
   applicationList.textContent='申请记录暂不可用，请稍后刷新。';
  }else{
   applicationList.innerHTML=(apps||[]).map(a=>{
    const state=a.status==='pending'?citizenT('citizen.application.state.processing','处理中'):a.status==='approved'?citizenT('citizen.application.state.completed','已办结'):citizenT('citizen.application.state.resubmit','需补充后重新申请');
   return '<article class="citizen-application-record"><div class="citizen-application-top"><b>'+escapeText(a.legal_name)+'</b><span class="citizen-status citizen-status-'+escapeText(a.status)+'">'+escapeText(citizenStatusLabel(a.status))+'</span></div><p>'+escapeText(citizenT('citizen.application.region.prefix','户籍地区：'))+escapeText(a.region)+'</p><div class="citizen-process"><span class="done">'+escapeText(citizenT('citizen.application.step.submitted','申请提交'))+'</span><i></i><span class="'+(a.status==='pending'?'current':'done')+'">'+escapeText(citizenT('citizen.application.step.review','资格审核'))+'</span><i></i><span class="'+(a.status==='pending'?'waiting':'done')+'">'+escapeText(a.status==='approved'?citizenT('citizen.application.step.issued','公民证签发'):a.status==='rejected'?citizenT('citizen.application.step.ended','审核结束'):citizenT('citizen.application.step.result','办理结果'))+'</span></div><small>'+escapeText(citizenT('citizen.application.submitted.prefix','提交：'))+escapeText(citizenDate(a.created_at))+(a.reviewed_at?escapeText(citizenT('citizen.application.reviewed.prefix',' · 审核：'))+escapeText(citizenDate(a.reviewed_at)):'')+'</small>'+(a.review_note?'<p class="citizen-review-note">'+escapeText(citizenT('citizen.application.reviewNote.prefix','审核意见：'))+escapeText(a.review_note)+'</p>':'')+'</article>';
   }).join('')||'<div class="empty">'+escapeText(citizenT('citizen.application.empty','暂无申请记录。填写申请后，可在这里查看受理和审核进度。'))+'</div>';
  }
  const walletAccount=account?.[0]||null;
  const walletBalance=walletAccount?Number(walletAccount.balance):NaN;
  document.getElementById('walletBalance').textContent=accountResult.status==='rejected'?'暂不可用':walletAccount&&Number.isFinite(walletBalance)?new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format(walletBalance)+' XHC':walletAccount?'余额数据异常':'尚未开通';
  document.getElementById('walletAccountNumber').textContent=accountResult.status==='rejected'?'钱包账户读取失败':walletAccount?citizenT('citizen.wallet.account.prefix','账户状态：')+'已开通 · '+(walletAccount.currency_code||'XHC'):citizenT('citizen.wallet.account.prefix','账户状态：')+'未开通，领取有效公民证后自动开通';
  if(accountResult.status==='rejected')errors.push('钱包余额暂不可用');
  const transactionList=document.getElementById('walletTransactions');
  if(txResult.status==='rejected'){
   errors.push('钱包流水暂不可用');
   transactionList.textContent='钱包流水暂不可用，请稍后刷新。';
   xhWalletLedgerRows=[];
  }else{
   xhWalletLedgerRows=Array.isArray(tx)?tx:[];
   xhWalletLedgerPage=1;
   ensureWalletLedgerTools();
   renderWalletLedger();
  }
  if(errors.length&&status)status.textContent=errors.join('；')+'，其他可用服务仍可正常查看。';
  const review=role()==='superadmin';
  document.getElementById('citizenReviewPanel').hidden=!review;
  document.getElementById('walletTreasuryPanel').hidden=!review;
  if(review)await loadCitizenReviewQueue();
  await loadOfficialAccountApplication(p);
 }catch(e){if(status)status.textContent=citizenT('citizen.load.failed','公民服务载入失败：')+e.message;console.warn(e)}
}
async function loadOfficialAccountApplication(profile=xhProfile()){
 const host=document.getElementById('officialAccountApplicationRecords');
 const form=document.getElementById('officialAccountApplicationForm');
 const status=document.getElementById('officialAccountApplicationStatus');
 const dept=document.getElementById('officialAccountDepartment');
 if(!host||!form||!status||!dept)return;
 if(!profile){
  form.hidden=true;host.textContent='请登录后查看官方身份申请。';return;
 }
 if(profile.role!=='citizen'){
  form.hidden=true;
  host.textContent=profile.role==='official'?'当前账户已具有官员身份。':'当前账户不符合官方身份申请条件。';
  return;
 }
 form.hidden=false;
 try{
  const [departments,applications]=await Promise.all([
   xhApi('/rest/v1/institutions?select=name&category=eq.department&active=eq.true&order=display_order.asc'),
   xhApi('/rest/v1/official_account_applications?select=id,requested_department,reason,status,reviewer_note,created_at,reviewed_at&user_id=eq.'+encodeURIComponent(profile.id)+'&order=created_at.desc')
  ]);
  const previous=dept.value;
  dept.innerHTML='<option value="">请选择拟申请部门</option>'+(departments||[]).map(d=>'<option value="'+escapeText(d.name)+'">'+escapeText(d.name)+'</option>').join('');
  if(previous&&Array.from(dept.options).some(o=>o.value===previous))dept.value=previous;
  const pending=(applications||[]).some(a=>a.status==='pending');
  form.querySelector('button[data-official-application-submit]').disabled=pending;
  form.querySelector('button[data-official-application-submit]').textContent=pending?'已有待审核申请':'提交官方身份申请';
  host.innerHTML=(applications||[]).map(a=>{
   const label=a.status==='pending'?'等待审核':a.status==='approved'?'审核通过':'未予批准';
   return '<article class="citizen-application-record"><div class="citizen-application-top"><b>'+escapeText(a.requested_department)+'</b><span class="citizen-status citizen-status-'+escapeText(a.status)+'">'+label+'</span></div><p>'+escapeText(a.reason)+'</p><small>提交时间：'+escapeText(citizenDate(a.created_at))+(a.reviewed_at?' · 审核时间：'+escapeText(citizenDate(a.reviewed_at)):'')+'</small>'+(a.reviewer_note?'<p class="citizen-review-note">审核意见：'+escapeText(a.reviewer_note)+'</p>':'')+'</article>';
  }).join('')||'<div class="empty">尚未提交官方身份申请。申请获批后，仍需由总管理员单独配置业务权限。</div>';
 }catch(e){host.textContent='官方身份申请记录暂不可用：'+e.message}
}
async function submitOfficialAccountApplication(){
 const p=xhProfile(),status=document.getElementById('officialAccountApplicationStatus');
 const form=document.getElementById('officialAccountApplicationForm');
 const button=form?.querySelector('button[data-official-application-submit]');
 const department=document.getElementById('officialAccountDepartment')?.value||'';
 const reason=(document.getElementById('officialAccountReason')?.value||'').trim();
 if(!p){status.textContent='请先登录后申请';return}
 if(p.role!=='citizen'){status.textContent='仅公民账户可以申请官方身份';return}
 if(!department){status.textContent='请选择拟申请部门';return}
 if(reason.length<10||reason.length>1000){status.textContent='申请理由须为10至1000个字符';return}
 if(window.xhOfficialApplicationBusy)return;
 window.xhOfficialApplicationBusy=true;
 if(button){button.disabled=true;button.dataset.originalText=button.textContent;button.textContent='正在提交…'}
 status.textContent='正在提交申请，请勿重复操作…';
 try{
  await xhApi('/rest/v1/rpc/xh_submit_official_account_application',{method:'POST',body:JSON.stringify({p_department:department,p_reason:reason})});
  document.getElementById('officialAccountReason').value='';
  status.textContent='申请已提交，等待总管理员审核。';
  await loadOfficialAccountApplication(p);
 }catch(e){status.textContent='提交失败：'+e.message}
 finally{window.xhOfficialApplicationBusy=false;if(button){button.disabled=!!document.querySelector('#officialAccountApplicationRecords .citizen-status-pending');button.textContent=button.disabled?'已有待审核申请':(button.dataset.originalText||'提交官方身份申请')}}
}
async function submitCitizenApplication(){
 const p=xhProfile(),status=document.getElementById('citizenApplicationStatus');
 const button=document.querySelector('#citizenApplicationForm [data-citizen-action="submit-application"]');
 if(window.xhCitizenApplicationSubmitting)return;
 const legal_name=val('citizenLegalName').trim(),region=document.getElementById('citizenLegalRegion').value,statement=val('citizenStatement').trim();
 if(!p){status.textContent='请先登录后提交申请';return}
 if(legal_name.length<2||!region){status.textContent='请填写公民姓名并选择户籍地区';return}
 if(statement.length>500){status.textContent='申请说明不能超过500个字符';return}
 window.xhCitizenApplicationSubmitting=true;
 if(button){button.disabled=true;button.dataset.originalText=button.textContent;button.textContent='正在提交…'}
 status.textContent='正在提交申请，请勿重复点击…';
 try{
  await xhApi('/rest/v1/citizen_applications',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({user_id:p.id,legal_name,region,statement})});
  let auditWarning='';
  try{await xhAudit('citizen.application.submit','citizen',p.id,{region})}
  catch(auditError){auditWarning='申请已提交，但审计日志写入失败：'+auditError.message}
  status.textContent='申请已提交，等待总管理员审核。'+(auditWarning?' '+auditWarning:'');
  document.getElementById('citizenLegalName').value='';
  document.getElementById('citizenLegalRegion').value='';
  document.getElementById('citizenStatement').value='';
  await loadCitizenServices();
  if(auditWarning)status.textContent='申请已提交，等待总管理员审核。'+auditWarning;
 }catch(e){status.textContent='提交失败：'+e.message+'。如提示已有待审核申请，请查看下方申请记录。'}
 finally{
  window.xhCitizenApplicationSubmitting=false;
  if(button){button.disabled=false;button.textContent=button.dataset.originalText||'提交入籍申请'}
 }
}
async function loadCitizenReviewQueue(){
 const list=document.getElementById('citizenReviewList'),select=document.getElementById('walletTargetCitizen');if(!list)return;
 try{
  const apps=await xhApi('/rest/v1/citizen_applications?select=id,user_id,legal_name,region,statement,created_at&status=eq.pending&order=created_at.asc');
  list.innerHTML=(apps||[]).map(a=>'<article class="citizen-review-record"><div class="citizen-application-top"><b>'+escapeText(a.legal_name)+'</b><span class="citizen-status citizen-status-pending">待审核</span></div><p>'+escapeText(a.region)+' · '+escapeText(a.statement||'未填写说明')+'</p><small>提交时间：'+escapeText(citizenDate(a.created_at))+'</small><label for="citizenReviewNote_'+a.id+'">审核意见 / 不予批准原因</label><textarea id="citizenReviewNote_'+a.id+'" maxlength="500" placeholder="批准时可填写补充意见；不予批准时必须填写原因"></textarea><div class="citizen-review-actions"><button class="primary" type="button" data-citizen-review-id="'+escapeText(a.id)+'" data-citizen-approve="true">批准并发证</button><button class="secondary" type="button" data-citizen-review-id="'+escapeText(a.id)+'" data-citizen-approve="false">不予批准</button></div></article>').join('')||'<div class="empty">当前没有待审核申请。</div>';
  const citizens=await xhApi('/rest/v1/citizen_registry?select=user_id,legal_name,citizen_number&status=eq.active&order=legal_name.asc');
  if(select)select.innerHTML='<option value="">选择已登记公民</option>'+(citizens||[]).map(c=>'<option value="'+escapeText(c.user_id)+'">'+escapeText(c.legal_name)+' · '+escapeText(c.citizen_number)+'</option>').join('');
 }catch(e){list.textContent='审核队列载入失败：'+e.message}
}
async function reviewCitizenApplication(id,approve){
 if(!canEditMasterData()){alert('仅总管理员可以审核入籍申请');return}
 window.xhCitizenReviewBusy=window.xhCitizenReviewBusy||new Set();
 if(window.xhCitizenReviewBusy.has(id))return;
 const note=document.getElementById('citizenReviewNote_'+id)?.value.trim()||'';
 if(!approve&&!note){alert('请填写不予批准原因');return}
 if(!await xhConfirm(approve?'确认批准此项入籍申请并签发公民证？':'确认不予批准此项申请？请核对审核意见。'))return;
 window.xhCitizenReviewBusy.add(id);
 try{
  await xhApi('/rest/v1/rpc/xh_review_citizen_application',{method:'POST',body:JSON.stringify({p_application_id:id,p_approve:approve,p_note:note})});
  let auditWarning='';
  try{await xhAudit('citizen.application.review','citizen',id,{approved:approve,note})}
  catch(auditError){auditWarning='；但审计日志写入失败：'+auditError.message}
  await loadCitizenServices();
  if(auditWarning)alert((approve?'申请已批准并签发公民证':'申请已不予批准')+auditWarning);
 }catch(e){alert('审核未完成：'+e.message)}
 finally{window.xhCitizenReviewBusy.delete(id)}
}
window.addEventListener('xh-language-change',()=>{const page=document.getElementById('citizen');if(page?.classList.contains('active'))loadCitizenServices();});
async function submitWalletAdjustment(){
 if(!canEditMasterData()){alert('仅总管理员可以办理国库业务');return}
 if(window.xhWalletAdjustmentBusy)return;
 const user_id=document.getElementById('walletTargetCitizen').value,amount=Number(document.getElementById('walletAmount').value),op=document.getElementById('walletOperation').value,memo=val('walletMemo').trim(),status=document.getElementById('walletAdminStatus');
 if(!user_id||!Number.isSafeInteger(amount)||amount<1||amount>100000000||!memo){status.textContent='请选择公民，填写有效整数数量和操作依据';return}
 const delta=op==='issue'?amount:-amount;
 if(!await xhConfirm('确认'+(delta>0?'发放':'扣减')+' '+amount+' XHC？该操作会写入不可直接删除的账目流水。'))return;
 window.xhWalletAdjustmentBusy=true;
 const button=document.querySelector('#walletTreasuryPanel [data-citizen-action="submit-wallet-adjustment"]');
 if(button){button.disabled=true;button.dataset.originalText=button.textContent;button.textContent='正在登记账目…'}
 status.textContent='正在办理并登记账目…';
 try{
  await xhApi('/rest/v1/rpc/xh_wallet_adjust',{method:'POST',body:JSON.stringify({p_user_id:user_id,p_delta:delta,p_memo:memo})});
  let auditWarning='';
  try{await xhAudit('wallet.adjust','wallet',user_id,{delta,memo})}
  catch(auditError){auditWarning=' 账目已成功登记，但审计日志写入失败：'+auditError.message}
  status.textContent='国库操作完成，账目已登记。'+auditWarning;
  document.getElementById('walletAmount').value='';
  document.getElementById('walletMemo').value='';
  await loadCitizenServices();
  if(auditWarning)status.textContent='国库操作完成，账目已登记。'+auditWarning;
 }catch(e){status.textContent='办理失败：'+e.message}
 finally{window.xhWalletAdjustmentBusy=false;if(button){button.disabled=false;button.textContent=button.dataset.originalText||'确认办理'}}
}

/* 公民服务采用事件委托，避免页面结构和业务代码继续耦合内联处理器。 */
document.addEventListener('click',event=>{
 const generateCard=event.target.closest?.('#generateCitizenCardButton');
 if(generateCard){
  const status=document.getElementById('citizenCardGenerateStatus');
  if(generateCard.disabled)return;
  generateCard.disabled=true;if(status)status.textContent='正在读取已签发登记并生成正反面图片…';
  (async()=>{try{const p=xhProfile();if(!p)throw new Error('请先登录');const rows=await xhApi('/rest/v1/citizen_registry?select=citizen_number,legal_name,region,status,issued_at&user_id=eq.'+encodeURIComponent(p.id)+'&limit=1');const record=rows?.[0];if(!record||record.status!=='active')throw new Error('未找到有效的本人公民证登记');await XHCardRenderer.generateCitizenCard(record);if(status)status.textContent='已生成并下载公民证正面、背面 PNG 图片。';}catch(error){if(status)status.textContent='生成失败：'+error.message;}finally{generateCard.disabled=false;}})();
  return;
 }

 const pageButton=event.target.closest?.('[data-wallet-page]');
 if(pageButton){
  xhWalletLedgerPage=Math.max(1,xhWalletLedgerPage+(pageButton.dataset.walletPage==='next'?1:-1));
  renderWalletLedger();
  return;
 }
 const target=event.target.closest?.('[data-citizen-action],[data-citizen-page],[data-citizen-review-id]');
 if(!target)return;
 if(target.dataset.citizenPage){openPage(target.dataset.citizenPage);return;}
 const action=target.dataset.citizenAction;
 if(action==='home'){goHome();return;}
 if(action==='save-profile'){saveProfile();return;}
 if(action==='submit-application'){submitCitizenApplication();return;}
 if(action==='submit-official-account-application'){submitOfficialAccountApplication();return;}
 if(action==='submit-wallet-adjustment'){submitWalletAdjustment();return;}
 if(target.hasAttribute('data-citizen-review-id'))reviewCitizenApplication(target.dataset.citizenReviewId,target.dataset.citizenApprove==='true');
});
