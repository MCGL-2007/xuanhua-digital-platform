/* 玄华数字政务平台：按业务域拆分的经典脚本模块。 */
function accounts(){const p=xhProfile();return p?[p]:[]}function current(){return xhProfile()}function role(){return xhProfile()?.role||''}
async function setupSuperAdmin(){accountMsg('总管理员已在云端初始化，请使用授权邮箱登录。')}
function showForgotPassword(){window.xhRecoveryLinkMode=false;document.getElementById('loginBox').hidden=true;document.getElementById('registerBox').hidden=true;document.getElementById('accountWorkspace').hidden=true;document.getElementById('forgotBox').hidden=false;document.getElementById('resetEmail').readOnly=false;document.getElementById('resetEmail').value=val('loginUser').toLowerCase();document.getElementById('requestResetButton').hidden=false;document.getElementById('resetCodeLabel').hidden=true;document.getElementById('resetCode').hidden=true;document.getElementById('resetHelpText').textContent='系统将向注册邮箱发送密码重设邮件。请打开邮件中的重置按钮，随后返回玄华 App 设置新密码。';document.getElementById('resetStatus').textContent='';}
async function handleAuthDeepLink(raw){try{const url=new URL(raw),fragment=(url.hash||'').replace(/^#/,'');const params=new URLSearchParams(fragment||url.search.replace(/^\?/,'') );const error=params.get('error_description')||params.get('error');if(error)throw new Error(error);const type=params.get('type'),access=params.get('access_token'),refresh=params.get('refresh_token');if(type!=='recovery'||!access||!refresh)throw new Error('未收到有效的密码重置授权，请重新打开邮件中的重置按钮');const expires=Number(params.get('expires_in')||3600);const session={access_token:access,refresh_token:refresh,token_type:params.get('token_type')||'bearer',expires_in:expires,expires_at:Math.floor(Date.now()/1000)+expires};safeSet('xh_cloud_session',session);const user=await xhApi('/auth/v1/user');session.user=user;safeSet('xh_cloud_session',session);window.xhRecoveryLinkMode=true;document.getElementById('loginBox').hidden=true;document.getElementById('registerBox').hidden=true;document.getElementById('accountWorkspace').hidden=true;document.getElementById('forgotBox').hidden=false;document.getElementById('resetEmail').value=user.email||'';document.getElementById('resetEmail').readOnly=true;document.getElementById('requestResetButton').hidden=true;document.getElementById('resetCodeLabel').hidden=true;document.getElementById('resetCode').hidden=true;document.getElementById('resetHelpText').textContent='邮箱验证已完成。请直接设置新的账户密码。';document.getElementById('resetStatus').textContent='身份验证成功，请设置新密码。';}catch(e){document.getElementById('loginBox').hidden=false;document.getElementById('forgotBox').hidden=false;document.getElementById('resetStatus').textContent='无法处理重置链接：'+e.message;}}
async function requestPasswordCode(){const email=val('resetEmail').toLowerCase();if(!email||!email.includes('@')){document.getElementById('resetStatus').textContent='请输入有效邮箱地址';return}try{document.getElementById('resetStatus').textContent='正在发送密码重设邮件…';const redirect='xuanhua://auth/callback';await xhApi('/auth/v1/recover?redirect_to='+encodeURIComponent(redirect),{method:'POST',body:JSON.stringify({email})});document.getElementById('resetStatus').textContent='如果该邮箱已注册，系统会发送密码重设邮件。请打开邮件中的重置按钮；验证通过后将自动返回玄华 App。'}catch(e){document.getElementById('resetStatus').textContent='发送失败：'+e.message}}
async function completePasswordReset(){const email=val('resetEmail').toLowerCase(),token=val('resetCode'),password=document.getElementById('resetNewPass').value,confirmPassword=document.getElementById('resetConfirmPass').value;if(password.length<12){document.getElementById('resetStatus').textContent='新密码至少需要12位';return}if(password!==confirmPassword){document.getElementById('resetStatus').textContent='两次输入的新密码不一致';return}try{let session=xhSession();if(window.xhRecoveryLinkMode){if(!session?.access_token)throw new Error('密码重置链接已失效，请重新申请');document.getElementById('resetStatus').textContent='正在更新云端密码…'}else{if(!email||!token){document.getElementById('resetStatus').textContent='请填写邮箱和验证码';return}document.getElementById('resetStatus').textContent='正在验证验证码…';session=await xhApi('/auth/v1/verify',{method:'POST',body:JSON.stringify({email,token,type:'recovery'})});if(!session?.access_token||!session?.user?.id)throw new Error('验证码验证未返回有效登录会话');safeSet('xh_cloud_session',session)}await xhApi('/auth/v1/user',{method:'PUT',body:JSON.stringify({password})});window.xhRecoveryLinkMode=false;await xhLoadProfile();await xhLoadCloudContent();document.getElementById('resetCode').value='';document.getElementById('resetNewPass').value='';document.getElementById('resetConfirmPass').value='';document.getElementById('forgotBox').hidden=true;refreshAccounts();accountMsg('密码已成功更新，当前已登录账户。请妥善保管新密码。')}catch(e){document.getElementById('resetStatus').textContent='重设失败：'+e.message}}
async function changeCloudPassword(){const current=document.getElementById('currentCloudPass').value,newPass=document.getElementById('newCloudPass').value,confirmPass=document.getElementById('confirmCloudPass').value,email=xhSession()?.user?.email;const status=document.getElementById('securityStatus');if(!email){status.textContent='账户会话已失效，请重新登录';return}if(!current||!newPass){status.textContent='请填写当前密码和新密码';return}if(newPass.length<12){status.textContent='新密码至少需要12位';return}if(newPass!==confirmPass){status.textContent='两次输入的新密码不一致';return}if(newPass===current){status.textContent='新密码不能与当前密码相同';return}const oldSession=xhSession();try{status.textContent='正在验证当前密码…';const fresh=await xhApi('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password:current})});if(!fresh?.access_token||!fresh?.user?.id)throw new Error('当前密码验证未通过');safeSet('xh_cloud_session',fresh);status.textContent='身份验证成功，正在更新云端密码…';await xhApi('/auth/v1/user',{method:'PUT',body:JSON.stringify({password:newPass})});document.getElementById('currentCloudPass').value='';document.getElementById('newCloudPass').value='';document.getElementById('confirmCloudPass').value='';status.textContent='云端密码修改成功！其他设备下次登录请使用新密码。'}catch(e){safeSet('xh_cloud_session',oldSession);status.textContent='修改失败：'+e.message}}
async function loginAccount(){const email=val('loginUser').toLowerCase(),password=document.getElementById('loginPass').value;if(!email||!password){accountMsg('请输入邮箱和密码');return}try{accountMsg('正在安全连接云端…');const session=await xhApi('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})});if(!session?.access_token||!session?.user?.id)throw new Error('登录响应不完整');safeSet('xh_cloud_session',session);await xhLoadProfile();await xhLoadCloudContent();refreshAccounts();if(canEditMasterData())await ensureBundledSymbolsCloud();accountMsg('登录成功，云端身份已验证')}catch(e){safeSet('xh_cloud_session',null);safeSet('xh_cloud_profile',null);accountMsg(e.message||'登录失败')}}
async function logoutAccount(){try{if(xhSession()?.access_token)await xhApi('/auth/v1/logout',{method:'POST'})}catch(_){}safeSet('xh_cloud_session',null);safeSet('xh_cloud_profile',null);safeSet('xh_cloud_scopes',[]);safeSet('xh_managed_documents',[]);refreshAccounts();accountMsg('已退出云端账户')}
function showRegister(){document.getElementById('loginBox').hidden=true;document.getElementById('registerBox').hidden=false}
function showLogin(){document.getElementById('loginBox').hidden=false;document.getElementById('registerBox').hidden=true;document.getElementById('forgotBox').hidden=true;document.getElementById('accountWorkspace').hidden=true}
async function registerCitizen(){const email=val('regUser').toLowerCase(),password=document.getElementById('regPass').value,name=val('regName');if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)){accountMsg('请输入有效的邮箱地址');return}if(password.length<12){accountMsg('为保障账户安全，密码至少需要12位');return}if(name.length>30){accountMsg('显示名称不能超过30个字符');return}try{accountMsg('正在创建云端公民账户…');const result=await xhApi('/auth/v1/signup',{method:'POST',body:JSON.stringify({email,password,data:{display_name:name||email.split('@')[0]}})});if(result?.access_token){safeSet('xh_cloud_session',result);await xhLoadProfile();await xhLoadCloudContent();refreshAccounts();accountMsg('注册成功，已登录云端账户')}else{accountMsg('注册申请已提交。请检查邮箱并完成验证，然后返回此处登录。');showLogin()}}catch(e){accountMsg(e.message||'注册失败')}}
function accountMsg(t){document.getElementById('accountStatus').textContent=t}
function refreshAccounts(){const me=xhProfile(),session=xhSession(),signedIn=!!(me&&session);document.getElementById('accountPanel').hidden=signedIn;document.getElementById('setupBox').hidden=true;document.getElementById('loginBox').hidden=signedIn;document.getElementById('registerBox').hidden=true;document.getElementById('accountWorkspace').hidden=!(me&&session);if(!me||!session){document.getElementById('accountTitle').textContent='云端账户登录';document.getElementById('homeUser').textContent='访客模式 · 请登录';const masthead=document.getElementById('mastheadAccountStatus');if(masthead)masthead.textContent='登录 / 注册';return}document.getElementById('accountTitle').textContent='云端账户工作台';document.getElementById('accountSummary').innerHTML='<b>'+escapeText(me.display_name||me.username)+'</b><p>账户：'+escapeText(session.user.email||me.username)+'　身份：'+(me.role==='superadmin'?'总管理员':me.role==='official'?'官员':'公民')+'</p><p>所属机构：'+escapeText(me.department||'—')+'</p><p>账户来源：玄华云端统一身份系统</p>';document.getElementById('superTools').hidden=me.role!=='superadmin';document.getElementById('contentTools').hidden=!['superadmin','official'].includes(me.role);document.getElementById('homeUser').textContent=(me.display_name||me.username)+' · '+(me.role==='superadmin'?'总管理员':me.role==='official'?'官员':'公民');const masthead=document.getElementById('mastheadAccountStatus');if(masthead)masthead.textContent=(me.display_name||me.username);renderManageList();if(me.role==='superadmin')renderPeople()}
async function loadOfficialDepartmentOptions(){const e=document.getElementById('offDept');if(!e)return;try{const rows=await xhApi('/rest/v1/institutions?select=name&category=eq.department&active=eq.true&order=display_order.asc');e.innerHTML='<option value="">请选择所属部门</option>'+rows.map(x=>'<option value="'+escapeText(x.name)+'">'+escapeText(x.name)+'</option>').join('')}catch(err){e.innerHTML='<option value="">部门名录读取失败：'+escapeText(err.message)+'</option>'}}
async function createOfficial(){if(role()!=='superadmin')return;const username=val('offUser'),email=val('offEmail').toLowerCase(),password=document.getElementById('offPass').value,scope=document.getElementById('offScope').value,department=val('offDept');if(!username||!email||password.length<12){alert('请填写用户名、真实邮箱，初始密码至少12位');return}const scopes=scope==='all'?['notices','laws','election','institutions','feedback','files','official_docs','parliament']:[scope];try{const result=await xhApi('/functions/v1/create-official',{method:'POST',body:JSON.stringify({username,email,password,display_name:val('offName')||username,department,scopes})});document.getElementById('offPass').value='';document.getElementById('offUser').value='';document.getElementById('offEmail').value='';document.getElementById('offName').value='';document.getElementById('offDept').value='';await renderPeople();alert('官员账户创建成功：'+result.email)}catch(e){alert('创建失败：'+e.message)}}
async function renderPeople(){
 const e=document.getElementById('peopleList');if(!e)return;
 try{
  const [rows,departments]=await Promise.all([
   xhApi('/rest/v1/profiles?select=id,username,display_name,role,department,active&order=created_at.asc'),
   xhApi('/rest/v1/institutions?select=name&category=eq.department&active=eq.true&order=display_order.asc').catch(()=>[])
  ]);
  const mods=[['notices','公告'],['laws','法律'],['election','选举'],['institutions','机构'],['feedback','反馈'],['files','文件'],['official_docs','公文'],['parliament','议会'],['meetings','会议'],['governance_tasks','政务任务']];
  const parts=await Promise.all(rows.map(async a=>{
   const id=escapeText(a.id);let selected=[];
   if(a.role==='official'){try{selected=(await xhApi('/rest/v1/role_scopes?select=module&user_id=eq.'+encodeURIComponent(a.id))).map(x=>x.module)}catch(_){}}
   const scopeOptions=mods.map(([v,l])=>'<option value="'+v+'" '+(selected.includes(v)?'selected':'')+'>'+l+'</option>').join('');
   const deptSet=new Set((departments||[]).map(x=>x.name));if(a.department)deptSet.add(a.department);
   const deptOptions='<option value="">请选择所属部门</option>'+Array.from(deptSet).sort((x,y)=>x.localeCompare(y,'zh-CN')).map(name=>'<option value="'+escapeText(name)+'" '+(a.department===name?'selected':'')+'>'+escapeText(name)+'</option>').join('');
   const roleControls=a.role==='superadmin'?'唯一总管理员':'<div class="account-role-editor"><label>账户身份</label><select id="personRole_'+id+'"><option value="citizen" '+(a.role==='citizen'?'selected':'')+'>公民</option><option value="official" '+(a.role==='official'?'selected':'')+'>官员</option></select><label>所属部门（官员必填）</label><select id="personDept_'+id+'">'+deptOptions+'</select><button class="secondary" onclick="setPersonRole(\''+id+'\')">保存身份与部门</button><button class="secondary" onclick="togglePerson(\''+id+'\')">'+(a.active?'停用账户':'启用账户')+'</button>'+(a.role==='official'?'<div class="scope-editor"><label>授权模块（可多选）</label><select id="scope_'+id+'" multiple size="4">'+scopeOptions+'</select><button onclick="savePersonScopes(\''+id+'\')">保存权限</button></div>':'')+'</div>';
   return '<div class="manage-row account-row"><b>'+escapeText(a.display_name)+' · '+(a.role==='superadmin'?'总管理员':a.role==='official'?'官员':'公民')+'<small>'+escapeText(a.username)+' / '+escapeText(a.department||'未分配部门')+' · '+(a.active?'正常':'已停用')+'</small></b>'+roleControls+'</div>';
  }));
  e.innerHTML=parts.join('');
  await loadOfficialAccountReviewQueue();
 }catch(err){e.textContent='人员列表读取失败：'+err.message}
}
async function loadOfficialAccountReviewQueue(){
 const host=document.getElementById('officialAccountReviewQueue');
 if(!host)return;
 if(role()!=='superadmin'){host.textContent='仅总管理员可查看审核队列。';return}
 try{
  const [apps,history]=await Promise.all([
   xhApi('/rest/v1/official_account_applications?select=id,user_id,requested_department,reason,created_at&status=eq.pending&order=created_at.asc&limit=100'),
   xhApi('/rest/v1/official_account_applications?select=id,user_id,requested_department,status,reviewer_id,reviewer_note,created_at,reviewed_at&status=in.(approved,rejected)&order=reviewed_at.desc&limit=50')
  ]);
  const all=[...(apps||[]),...(history||[])];
  const ids=[...new Set(all.flatMap(x=>[x.user_id,x.reviewer_id].filter(Boolean)))].filter(x=>/^[0-9a-f-]{36}$/i.test(x));
  const profiles=ids.length?await xhApi('/rest/v1/profiles?select=id,username,display_name&id=in.('+ids.join(',')+')'):[];
  const byId=new Map((profiles||[]).map(x=>[x.id,x]));
  const pendingMarkup=(apps||[]).map(app=>{
   const person=byId.get(app.user_id)||{},id=escapeText(app.id);
   return '<article class="citizen-review-record"><div class="citizen-application-top"><b>'+escapeText(person.display_name||person.username||'账户资料不可用')+'</b><span class="citizen-status citizen-status-pending">待审核</span></div><p>申请部门：'+escapeText(app.requested_department)+'</p><p>'+escapeText(app.reason)+'</p><small>账户：'+escapeText(person.username||'—')+' · 提交：'+escapeText(new Date(app.created_at).toLocaleString('zh-CN'))+'</small><label for="officialReviewNote_'+id+'">审核意见</label><textarea id="officialReviewNote_'+id+'" maxlength="1000" placeholder="批准时可填写补充说明；拒绝时必须填写原因"></textarea><div class="citizen-review-actions"><button class="primary" type="button" onclick="reviewOfficialAccountApplication(\''+id+'\',true)">批准并分配部门</button><button class="secondary" type="button" onclick="reviewOfficialAccountApplication(\''+id+'\',false)">不予批准</button></div></article>';
  }).join('')||'<div class="empty">目前没有待审核的官方身份申请。</div>';
  const historyMarkup=(history||[]).map(app=>{
   const person=byId.get(app.user_id)||{},reviewer=byId.get(app.reviewer_id)||{};
   const approved=app.status==='approved';
   return '<article class="citizen-application-record"><div class="citizen-application-top"><b>'+escapeText(person.display_name||person.username||'账户资料不可用')+'</b><span class="citizen-status citizen-status-'+(approved?'approved':'rejected')+'">'+(approved?'已批准':'未予批准')+'</span></div><p>申请部门：'+escapeText(app.requested_department)+'</p><small>审核人：'+escapeText(reviewer.display_name||reviewer.username||'—')+' · 审核时间：'+escapeText(app.reviewed_at?new Date(app.reviewed_at).toLocaleString('zh-CN'):'—')+'</small>'+(app.reviewer_note?'<p>审核意见：'+escapeText(app.reviewer_note)+'</p>':'')+'</article>';
  }).join('')||'<div class="empty">暂无已处理的申请记录。</div>';
  host.innerHTML='<div class="official-review-pending-list">'+pendingMarkup+'</div><details class="official-review-history"><summary>最近审核记录（最多显示50条）</summary><div class="stack">'+historyMarkup+'</div></details>';
 }catch(e){host.textContent='官方身份审核队列载入失败：'+e.message}
}
async function reviewOfficialAccountApplication(id,approve){
 if(role()!=='superadmin')return;
 if(!/^[0-9a-f-]{36}$/i.test(String(id)))return;
 window.xhOfficialReviewBusy=window.xhOfficialReviewBusy||new Set();
 if(window.xhOfficialReviewBusy.has(id))return;
 const note=document.getElementById('officialReviewNote_'+id)?.value.trim()||'';
 if(!approve&&note.length<2){alert('不予批准时必须填写审核理由');return}
 if(!await xhConfirm(approve?'确认批准申请？申请人将获得官员身份和所申请部门，但不会自动获得业务权限。':'确认不予批准此项官方身份申请？'))return;
 window.xhOfficialReviewBusy.add(id);
 try{
  await xhApi('/rest/v1/rpc/xh_review_official_account_application',{method:'POST',body:JSON.stringify({p_application_id:id,p_approve:approve,p_note:note})});
  await loadOfficialAccountReviewQueue();
  await renderPeople();
  alert(approve?'申请已批准，官员身份及部门已登记。请在人员账户管理中另行配置业务权限。':'申请已不予批准，审核结果已登记。');
 }catch(e){alert('审核未完成：'+e.message)}
 finally{window.xhOfficialReviewBusy.delete(id)}
}
async function setPersonRole(id){
 if(role()!=='superadmin')return;
 if(!/^[0-9a-f-]{36}$/i.test(String(id)))return;
 const roleSelect=document.getElementById('personRole_'+id),deptSelect=document.getElementById('personDept_'+id);
 if(!roleSelect||!deptSelect)return;
 const nextRole=roleSelect.value,department=deptSelect.value;
 if(!['citizen','official'].includes(nextRole)){alert('不允许设置该账户身份');return}
 if(nextRole==='official'&&!department){alert('请先选择官员所属部门');return}
 const button=deptSelect.parentElement?.querySelector('button[onclick*="setPersonRole"]');
 if(button){button.disabled=true;button.dataset.originalText=button.textContent;button.textContent='正在保存…'}
 try{
  const current=await xhApi('/rest/v1/profiles?id=eq.'+encodeURIComponent(id)+'&select=role');
  if(!current.length||current[0].role==='superadmin')throw new Error('账户不存在或不允许变更总管理员身份');
  const changed=current[0].role!==nextRole;
  const confirmText=changed?(nextRole==='official'?'确认将该已注册账户调整为官员身份？调整后仍需单独分配业务权限。':'确认将该账户恢复为公民身份？现有官员权限将被清除。'):'确认更新该官员的所属部门？';
  if(!await xhConfirm(confirmText))return;
  if(current[0].role===nextRole){
   await xhApi('/rest/v1/profiles?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({department:nextRole==='official'?department:null})});
  }else{
   // Clear prior grants first: a former official must never regain stale permissions on re-promotion.
   await xhApi('/rest/v1/role_scopes?user_id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:{Prefer:'return=minimal'}});
   await xhApi('/rest/v1/profiles?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({role:nextRole,department:nextRole==='official'?department:null})});
  }
  let warning='';
  try{await xhAudit('account.role.update','accounts',id,{role:nextRole,department:nextRole==='official'?department:null})}catch(e){warning='身份已保存，但审计日志写入失败：'+e.message}
  await renderPeople();
  if(warning)alert(warning);
 }catch(e){alert('身份变更失败：'+e.message)}
 finally{if(button){button.disabled=false;button.textContent=button.dataset.originalText||'保存身份与部门'}}
}
async function savePersonScopes(id){
 if(role()!=='superadmin')return;
 const el=document.getElementById('scope_'+id);if(!el)return;
 const modules=Array.from(el.selectedOptions).map(x=>x.value);
 const button=el.parentElement?.querySelector('button[onclick*="savePersonScopes"]');
 if(button){button.disabled=true;button.dataset.originalText=button.textContent;button.textContent='正在保存…'}
 try{
  await xhApi('/rest/v1/rpc/xh_replace_official_scopes',{method:'POST',body:JSON.stringify({p_user_id:id,p_modules:modules})});
  let auditWarning='';
  try{await xhAudit('account.permissions.update','accounts',id,{modules})}
  catch(auditError){auditWarning='权限已成功保存，但审计日志写入失败：'+auditError.message}
  alert('官员权限已更新'+(auditWarning?'。'+auditWarning:''));
 }catch(e){alert('权限更新失败，原有权限未被部分替换：'+e.message)}
 finally{if(button){button.disabled=false;button.textContent=button.dataset.originalText||'保存权限'}}
}
async function togglePerson(id){if(role()!=='superadmin')return;try{const rows=await xhApi('/rest/v1/profiles?id=eq.'+encodeURIComponent(id)+'&select=active,role');if(!rows.length)return;if(id===xhSession()?.user?.id&&rows[0].active)throw new Error('为防止管理员锁定自己，不能停用当前登录账户。');if(rows[0].role==='superadmin')throw new Error('总管理员账户不能通过此处停用。');const nextActive=!rows[0].active;await xhApi('/rest/v1/profiles?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({active:nextActive})});await xhAudit('account.status.update','accounts',id,{active:nextActive});await renderPeople()}catch(e){alert('账户状态修改失败：'+e.message)}}
function removePerson(){alert('账户删除需通过安全的 Auth 管理接口执行；请使用停用功能。')}
function canEdit(k){const p=xhProfile();return !!p&&p.active&&(p.role==='superadmin'||(p.role==='official'&&safeGet('xh_cloud_scopes',[]).some(s=>(s.module===k||s.module==='*')&&s.can_create&&s.can_update)))}
function canDelete(k){const p=xhProfile();return !!p&&p.active&&(p.role==='superadmin'||(p.role==='official'&&safeGet('xh_cloud_scopes',[]).some(s=>(s.module===k||s.module==='*')&&s.can_delete)))}
async function saveManagedContent(){
 const k=document.getElementById('editType').value;if(!canEdit(k)){alert('当前账户没有该板块编辑权限');return}
 const t=val('editTitle'),body=val('editBody');if(!t||!body){alert('标题和正文均不能为空');return}
 const requestedId=document.getElementById('editType').dataset.editId||'',isUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedId),id=isUuid?requestedId:xhUuid(),old=k==='institutions'?(xhData()[k]||[]).find(v=>v.id===requestedId):(safeGet('xh_managed_documents',[])||[]).find(v=>v.id===requestedId);
 try{
  if(k==='institutions'){
   const row={name:t,responsibilities:body,composition:'',category:'central',level:1,nature:'国家机构',active:true,display_order:old?0:Date.now()};
   if(old?.id&&!old.id.startsWith('seed-v2-'))await xhApi('/rest/v1/institutions?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(row)});
   else await xhApi('/rest/v1/institutions',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify(row)});
  }else{
   const isAdmin=role()==='superadmin';const payload={id,module:k,title:t,body,status:isAdmin?'published':'draft',updated_by:xhSession().user.id,published_at:isAdmin?new Date().toISOString():null};
   if(old&&isUuid)await xhApi('/rest/v1/documents?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(payload)});
   else await xhApi('/rest/v1/documents',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({...payload,created_by:xhSession().user.id})});
  }
  await xhLoadCloudContent();await xhAudit(old?'content.update':'content.create',k,id,{title:t});clearEditor();alert('已保存至玄华云端');
 }catch(e){alert('云端保存失败：'+e.message)}
}
function clearEditor(){document.getElementById('editTitle').value='';document.getElementById('editBody').value='';delete document.getElementById('editType').dataset.editId}
function editContent(k,id){if(!canEdit(k))return;let x=k==='institutions'?(xhData()[k]||[]).find(v=>v.id===id):(safeGet('xh_managed_documents',[])||[]).find(v=>v.id===id);if(!x)return;document.getElementById('editType').value=k;document.getElementById('editType').dataset.editId=id;document.getElementById('editTitle').value=x.title;document.getElementById('editBody').value=x.body;document.getElementById('contentTools').scrollIntoView({behavior:'smooth'})}
async function deleteContent(k,id){if(!canDelete(k)){alert('当前账户没有该板块的删除权限');return}if(!await xhConfirm('确定删除该云端内容？此操作不可撤销。'))return;try{if(k==='institutions')await xhApi('/rest/v1/institutions?id=eq.'+encodeURIComponent(id),{method:'DELETE'});else await xhApi('/rest/v1/documents?id=eq.'+encodeURIComponent(id),{method:'DELETE'});await xhLoadCloudContent()}catch(e){alert('删除失败：'+e.message)}}
function renderManageList(){
 const e=document.getElementById('manageList');if(!e)return;
 const rows=[];
 (xhData().institutions||[]).forEach(x=>rows.push({module:'institutions',item:x}));
 (safeGet('xh_managed_documents',[])||[]).forEach(x=>rows.push({module:x.module,item:x}));
 e.innerHTML=rows.map(({module,item})=>{
  const edit=canEdit(module)?'<button onclick="editContent('+JSON.stringify(module)+','+JSON.stringify(item.id)+')">编辑</button>':'只读';
  const del=canDelete(module)?'<button onclick="deleteContent('+JSON.stringify(module)+','+JSON.stringify(item.id)+')">删除</button>':'';
  return '<div class="manage-row"><b>'+escapeText(item.title)+'<small>'+escapeText(module)+(item.status==='draft'?' · 草稿':'')+'</small></b>'+edit+del+'</div>';
 }).join('')||'暂无新增内容';
}
function showManagedDetail(k,id){
 const item=(xhData()[k]||[]).find(x=>x.id===id);if(!item)return;
 const date=item.date||item.updated||'';
 showDetail(item.title||'内容详情',(date?date+'\n\n':'')+(item.body||'暂无正文'));
}
function renderManaged(k){
 const id={notices:'noticeList',laws:'lawList',institutions:'customInstitutions',election:'customElection',official_docs:'officialDocList'}[k],e=document.getElementById(id);if(!e)return;
 const a=xhData()[k]||[];
 e.innerHTML=a.slice().reverse().map(x=>'<article class="info-card"><small>'+escapeText(x.date||x.updated||'')+'</small><h3>'+escapeText(x.title)+'</h3><p class="managed-preview">'+escapeText((x.body||'').slice(0,150))+(String(x.body||'').length>150?'…':'')+'</p><button class="text-button" data-id="'+escapeText(x.id||'')+'" onclick="showManagedDetail(&quot;'+k+'&quot;,this.dataset.id)">阅读全文 ›</button></article>').join('')||'<div class="empty">暂无已发布内容。</div>';
 if(k==='notices'){let empty=e.parentElement.querySelector('.empty-state');if(empty)empty.style.display=a.length?'none':'block';const preview=document.getElementById('homeNoticePreview');if(preview)preview.innerHTML=a.slice().reverse().slice(0,3).map(x=>'<p><b>'+escapeText(x.title)+'</b><small> · '+escapeText(x.date||'')+'</small></p>').join('')||'<p>暂无已发布国家公告。</p>'}
}
async function exportBackup(){try{await XHPlatform.exportBackup(JSON.stringify({format:'xh-backup-v4',data:xhData(),planner:plannerItems(),note:'包含本机缓存和日程任务；云端账户、云端公告及云端资料不在此备份中。'}))}catch(e){alert('导出备份失败：'+e.message)}}
async function pickBackupFile(){if(role()!=='superadmin'){alert('仅总管理员可导入备份');return}try{const result=await XHPlatform.pickBackup();if(result?.raw)onNativeBackupImported(result.raw)}catch(e){alert('当前平台无法选择备份文件：'+e.message)}}
function onNativeBackupImported(raw){try{let x=JSON.parse(raw);if(!['xh-backup','xh-backup-v2','xh-backup-v3','xh-backup-v4'].includes(x.format)||!x.data||typeof x.data!=='object')throw Error();xhSave(x.data);if(Array.isArray(x.planner))safeSet('xh_planner_items',x.planner);refreshAccounts();renderHomeStats();renderPlanner();alert('本机资料与备份中包含的日程已恢复；云端数据仍以服务器为准。')}catch(e){alert('备份格式不正确或内容不完整')}}
