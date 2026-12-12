/* 玄华数字政务平台：按业务域拆分的经典脚本模块。 */
function escapeText(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'\'',"'":'&#39;'}[c]))}
function safeGet(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}}
function safeStoredArray(k){const value=safeGet(k,[]);return Array.isArray(value)?value:[]}
function safeSet(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}
function xhData(){return safeGet('xh_data',{notices:[],laws:[],institutions:[],election:[],official_docs:[]})}
function xhSave(d){if(!safeSet('xh_data',d))alert('本机存储空间不足，保存失败')}
function xhSession(){return safeGet('xh_cloud_session',null)}
function xhProfile(){return safeGet('xh_cloud_profile',null)}
const XH_SUPABASE_URL='https://ibrqaasjhcqduyrucmpj.supabase.co';
const XH_SUPABASE_KEY='sb_publishable_8n_eSbgPz1iTQLD5tcwsVQ_-j6vKYNQ';
async function xhApi(path,options={},retried=false){
 const session=xhSession(),headers={'apikey':XH_SUPABASE_KEY,'Content-Type':'application/json',...(options.headers||{})};
 if(session?.access_token)headers.Authorization='Bearer '+session.access_token;
 const response=await fetch(XH_SUPABASE_URL+path,{...options,headers});
 const raw=await response.text();let data=null;try{data=raw?JSON.parse(raw):null}catch(_){data=raw}
 if(response.status===401&&!retried&&session?.refresh_token&&path!=='/auth/v1/token?grant_type=refresh_token'){
  const refreshed=await fetch(XH_SUPABASE_URL+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:XH_SUPABASE_KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:session.refresh_token})});
  if(refreshed.ok){const next=await refreshed.json();safeSet('xh_cloud_session',next);return xhApi(path,options,true)}
 }
 if(!response.ok)throw new Error(data?.msg||data?.message||data?.error_description||data?.hint||('云端请求失败：'+response.status));
 return data;
}
function xhUuid(){return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,ch=>{const r=Math.random()*16|0;return (ch==='x'?r:(r&3|8)).toString(16)})}
async function xhLoadProfile(){
 const session=xhSession();
 const userId=session?.user?.id;
 if(!userId)throw new Error('登录会话缺少用户信息，请重新登录');
 const rows=await xhApi('/rest/v1/profiles?select=id,username,display_name,role,department,active,area,bio&id=eq.'+encodeURIComponent(userId));
 const profile=rows?.[0];
 if(!profile)throw new Error('云端账户资料不存在，请联系总管理员核查');
 if(!profile.active)throw new Error('该账户已被停用，请联系总管理员');
 safeSet('xh_cloud_profile',profile);
 let scopes=[];
 if(profile.role==='official'){
  scopes=await xhApi('/rest/v1/role_scopes?select=module,can_read,can_create,can_update,can_delete&user_id=eq.'+encodeURIComponent(userId));
 }
 safeSet('xh_cloud_scopes',Array.isArray(scopes)?scopes:[]);
 return profile;
}
async function xhLoadCloudContent(){
 const d=xhData();
 const docs=await xhApi('/rest/v1/documents?select=id,module,title,body,status,created_at,updated_at&order=created_at.desc');
 safeSet('xh_managed_documents',role()==='superadmin'||role()==='official'?docs||[]:[]);
 for(const k of ['notices','laws','election','official_docs']){
  const list=(docs||[]).filter(x=>x.module===k&&x.status==='published');
  d[k]=list.map(x=>({id:x.id,title:x.title,body:x.body,date:x.created_at||x.updated_at,status:x.status}));
 }
 let inst=await xhApi('/rest/v1/institutions?select=id,parent_id,category,name,level,nature,responsibilities,composition,display_order,created_at,active&active=eq.true&order=display_order.asc');
 if(inst?.length)d.institutions=inst.map(x=>({id:x.id,parent_id:x.parent_id,category:x.category,level:x.level,nature:x.nature,title:x.name,body:x.responsibilities+(x.composition?'\n组成：'+x.composition:''),date:x.created_at||'机构名录'}));else d.institutions=[];
 xhSave(d);['notices','laws','institutions','election','official_docs'].forEach(renderManaged);renderManageList();renderHomeStats();
}
function val(id){return document.getElementById(id).value.trim()}
async function loadProfile(){const p=xhProfile(),meta=xhSession()?.user?.user_metadata||{};if(!p){document.getElementById('profileStatus').textContent='请先登录后编辑个人资料';return}document.getElementById('citizenName').value=p.display_name||meta.display_name||'';document.getElementById('citizenArea').value=p.area||meta.area||'';document.getElementById('citizenBio').value=p.bio||meta.bio||''}
async function xhAudit(action,module,recordId,detail={}){
 const profile=xhProfile();if(!profile?.id)return false;
 try{
  const safeDetail=detail&&typeof detail==='object'?detail:{value:String(detail??'')};
  await xhApi('/rest/v1/audit_logs',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({
   actor_id:profile.id,
   action:String(action||'unknown').slice(0,120),
   module:String(module||'general').slice(0,80),
   record_id:recordId===null||recordId===undefined?null:String(recordId).slice(0,256),
   detail:safeDetail
  })});
  return true;
 }catch(error){
  console.warn('Audit record could not be saved',error);
  const status=document.getElementById('cloudSyncStatus');
  if(status)status.textContent='业务操作已完成，但审计记录暂未写入云端：'+error.message;
  return false;
 }
}
function xhToast(message){
 let host=document.getElementById('xhToastHost');
 if(!host){host=document.createElement('div');host.id='xhToastHost';host.className='xh-toast-host';document.body.appendChild(host)}
 const item=document.createElement('div');item.className='xh-toast';item.textContent=String(message??'');host.appendChild(item);
 requestAnimationFrame(()=>item.classList.add('show'));setTimeout(()=>{item.classList.remove('show');setTimeout(()=>item.remove(),240)},2600);
}

function xhDialog(options={}){
 return new Promise(resolve=>{
  const old=document.getElementById('xhDialogOverlay');if(old)old.remove();
  const overlay=document.createElement('div');overlay.id='xhDialogOverlay';overlay.className='xh-dialog-overlay';
  const card=document.createElement('section');card.className='xh-dialog-card';card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');
  const eyebrow=document.createElement('div');eyebrow.className='xh-dialog-eyebrow';eyebrow.textContent=options.eyebrow||'玄华数字国家平台';
  const title=document.createElement('h3');title.className='xh-dialog-title';title.textContent=options.title||'请确认操作';
  const message=document.createElement('p');message.className='xh-dialog-message';message.textContent=options.message||'';
  card.append(eyebrow,title,message);
  let field=null;
  if(options.input){field=document.createElement('textarea');field.className='xh-dialog-input';field.rows=options.rows||3;field.maxLength=options.maxLength||2000;field.placeholder=options.placeholder||'请输入内容';field.value=options.value||'';card.append(field)}
  const actions=document.createElement('div');actions.className='xh-dialog-actions';
  const cancel=document.createElement('button');cancel.type='button';cancel.className='xh-dialog-cancel';cancel.textContent=options.cancelText||'取消';
  const ok=document.createElement('button');ok.type='button';ok.className='xh-dialog-confirm';ok.textContent=options.confirmText||'确认';
  actions.append(cancel,ok);card.append(actions);overlay.append(card);document.body.append(overlay);
  let done=false;const finish=value=>{if(done)return;done=true;overlay.classList.remove('show');setTimeout(()=>overlay.remove(),160);document.removeEventListener('keydown',onKey);resolve(value)};
  const onKey=e=>{if(e.key==='Escape'){e.preventDefault();finish(options.input?null:false)}else if(e.key==='Enter'&&!options.input){e.preventDefault();finish(true)}else if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();finish(field.value)}};
  cancel.addEventListener('click',()=>finish(options.input?null:false));ok.addEventListener('click',()=>finish(options.input?field.value:true));overlay.addEventListener('click',e=>{if(e.target===overlay)finish(options.input?null:false)});document.addEventListener('keydown',onKey);
  requestAnimationFrame(()=>{overlay.classList.add('show');(field||ok).focus()});
 });
}
function xhConfirm(message,options={}){return xhDialog({...options,message,title:options.title||'确认操作',confirmText:options.confirmText||'继续'});}
function xhPrompt(message,value='',options={}){return xhDialog({...options,message,value,input:true,title:options.title||'填写信息',confirmText:options.confirmText||'保存',placeholder:options.placeholder||'请输入内容'});}

window.alert=(message)=>xhToast(message);
document.addEventListener('toggle',function(e){
 const d=e.target;if(!d.matches?.('.constitution-article')||!d.open||!xhConstitution)return;
 const number=d.id.replace('constitution-','');const read=safeStoredArray('xh_constitution_read');
 if(!read.includes(number)){read.push(number);if(safeSet('xh_constitution_read',read))updateConstitutionProgress();else xhToast('本机空间不足，阅读进度未能保存')}
},{capture:true});

function xhSymbolUrl(path){return XH_SUPABASE_URL+'/storage/v1/object/public/xuanhua-public-symbols/'+String(path||'').split('/').map(encodeURIComponent).join('/')}
function xhImageMime(file){
 const type=file?.type||'',name=file?.name||'';
 if(['image/jpeg','image/png','image/webp'].includes(type))return type;
 if(/\.(png)$/i.test(name))return 'image/png';
 if(/\.(jpe?g)$/i.test(name))return 'image/jpeg';
 if(/\.(webp)$/i.test(name))return 'image/webp';
 return '';
}
function formatFileSize(bytes){if(bytes<1024)return bytes+' B';if(bytes<1048576)return (bytes/1024).toFixed(1)+' KB';return (bytes/1048576).toFixed(2)+' MB'}
