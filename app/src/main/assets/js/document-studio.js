/* 国家公文拟稿室：仅创建云端草稿，不绕过既有发布权限。 */
const XH_STUDIO_TEMPLATES={
 order:{issuer:'玄华社会主义人民联邦共和国',signer:'玄华联邦总统',recipient:'各中央机关、各地方机构：',body:'为……，根据……，现作出如下决定：\n\n一、……\n\n二、……\n\n三、本令自发布之日起施行。'},
 resolution:{issuer:'玄华中央行政委员会',signer:'玄华中央行政委员会',recipient:'各有关机关、各级组织：',body:'经研究决定，现就有关事项决议如下：\n\n一、……\n\n二、……\n\n三、各有关单位应当认真贯彻执行。'},
 notice:{issuer:'玄华中央行政委员会',signer:'玄华中央行政委员会办公机构',recipient:'各部门、各有关单位：',body:'现将有关情况通报如下：\n\n一、基本情况\n……\n\n二、工作要求\n……'},
 circular:{issuer:'玄华中央行政委员会',signer:'玄华中央行政委员会办公机构',recipient:'各部门、各有关单位：',body:'为做好……工作，现将有关事项通知如下：\n\n一、工作内容\n……\n\n二、办理要求\n……\n\n三、落实与反馈\n……'},
 report:{issuer:'玄华中央行政委员会',signer:'报告单位',recipient:'呈：有关领导机关',body:'一、工作开展情况\n……\n\n二、主要成效与问题\n……\n\n三、下一阶段工作安排\n……'}
};
let xhStudioActiveDraftId='';
const studioValue=id=>document.getElementById(id)?.value?.trim()||'';
function studioSetStatus(message){const e=document.getElementById('studioStatus');if(e)e.textContent=message}
function studioCanDraft(){const p=xhProfile();return !!p&&p.active&&canEdit('official_docs')}
function studioDocumentText(){
 const issuer=studioValue('studioIssuer'),number=studioValue('studioNumber'),recipient=studioValue('studioRecipient'),body=studioValue('studioBody'),signer=studioValue('studioSigner'),date=studioValue('studioDate');
 return [issuer,number?'文号：'+number:'',recipient, '正文：',body,signer?'\n署名：'+signer:'',date?'\n'+date:''].filter(Boolean).join('\n');
}
function studioValidate(){
 const errors=[];
 if(!studioValue('studioIssuer'))errors.push('发文机关不能为空');
 if(studioValue('studioTitle').length<4)errors.push('标题至少填写4个字符');
 if(studioValue('studioBody').length<20)errors.push('正文至少填写20个字符');
 if(!studioValue('studioDate'))errors.push('请填写成文日期');
 const box=document.getElementById('studioValidation');
 if(box){box.textContent=errors.length?'尚未通过检查：'+errors.join('；'):'检查通过：基本要素完整，可以保存为云端草稿。';box.classList.toggle('is-valid',!errors.length);box.classList.toggle('has-errors',!!errors.length)}
 return errors;
}
function studioPreview(){
 const errors=studioValidate();if(errors.length){studioSetStatus('请先补齐必填内容，再生成预览。');return false}
 const type=document.getElementById('studioType').selectedOptions[0]?.textContent||'国家公文';
 const title=studioValue('studioTitle'),issuer=studioValue('studioIssuer'),number=studioValue('studioNumber'),recipient=studioValue('studioRecipient'),body=studioValue('studioBody'),signer=studioValue('studioSigner'),date=studioValue('studioDate');
 const paper=document.getElementById('studioPreview');if(!paper)return false;
 paper.innerHTML='<div class="studio-paper-top">'+escapeText(issuer)+'</div>'+(number?'<div class="studio-paper-number">'+escapeText(number)+'</div>':'')+'<div class="studio-paper-kind">'+escapeText(type)+'</div><h2>'+escapeText(title)+'</h2>'+(recipient?'<p class="studio-paper-recipient">'+escapeText(recipient)+'</p>':'')+'<div class="studio-paper-body">'+body.split(/\n{2,}/).map(p=>'<p>'+escapeText(p).replace(/\n/g,'<br>')+'</p>').join('')+'</div><div class="studio-paper-sign">'+escapeText(signer)+'</div><div class="studio-paper-date">'+escapeText(date)+'</div>';
 studioSetStatus('版式预览已生成。此预览不是正式发布文件。');return true;
}
function studioApplyTemplate(){
 const t=XH_STUDIO_TEMPLATES[document.getElementById('studioType')?.value];if(!t)return;
 if(!studioValue('studioIssuer')||studioValue('studioIssuer')==='玄华社会主义人民联邦共和国')document.getElementById('studioIssuer').value=t.issuer;
 document.getElementById('studioRecipient').value=t.recipient;
 document.getElementById('studioSigner').value=t.signer;
 if(!studioValue('studioBody'))document.getElementById('studioBody').value=t.body;
 studioValidate();
}
function studioResetIfNeeded(){
 const date=document.getElementById('studioDate');
 if(date&&!date.value)date.value=new Date().toISOString().slice(0,10);
 const p=xhProfile();
 const issuer=document.getElementById('studioIssuer');
 if(issuer&&p?.department&&!issuer.dataset.userEdited)issuer.value=p.department;
}
function studioNewDocument(){
 xhStudioActiveDraftId='';
 ['studioNumber','studioTitle','studioRecipient','studioBody'].forEach(id=>{const e=document.getElementById(id);if(e)e.value=''});
 document.getElementById('studioType').value='order';
 document.getElementById('studioIssuer').value='玄华社会主义人民联邦共和国';
 document.getElementById('studioSigner').value='玄华联邦总统';
 document.getElementById('studioDate').value=new Date().toISOString().slice(0,10);
 const paper=document.getElementById('studioPreview');if(paper)paper.innerHTML='<div class="studio-paper-placeholder"><span>玄华 · 正式文书</span><b>等待生成预览</b><p>填写文书信息后生成预览。</p></div>';
 studioSetStatus('已新建文书。选择模板并填写内容。');
}
function studioParseDraftBody(body){
 const lines=String(body||'').split('\n');
 const first=lines.shift()||'',number=lines[0]?.startsWith('文号：')?lines.shift().slice(3):'';
 const recipient=lines[0]?.endsWith('：')?lines.shift():'';
 if(lines[0]==='正文：')lines.shift();
 const dateIndex=lines.findIndex(x=>/^\d{4}-\d{2}-\d{2}$/.test(x));
 const date=dateIndex>=0?lines[dateIndex]:'';
 const signerIndex=dateIndex>0&&lines[dateIndex-1]?.startsWith('署名：')?dateIndex-1:-1;
 const signer=signerIndex>=0?lines[signerIndex].slice(3):'';
 const contentEnd=signerIndex>=0?signerIndex:(dateIndex>=0?dateIndex:lines.length);
 const content=lines.slice(0,contentEnd).join('\n').trim();
 return {issuer:first,number,recipient,body:content,signer,date};
}
async function loadDocumentStudioDrafts(){
 const box=document.getElementById('studioDraftList');if(!box)return;
 if(!xhProfile()){box.textContent='请登录并使用获授权的公务账户。';return}
 if(!studioCanDraft()){box.textContent='当前账户没有国家公文拟稿权限。请联系总管理员配置公文编辑范围。';return}
 box.innerHTML='<div class="studio-empty">正在读取本人云端草稿…</div>';
 try{
  const p=xhProfile(),filter=role()==='superadmin'?'':'&created_by=eq.'+encodeURIComponent(p.id);
  const rows=await xhApi('/rest/v1/documents?select=id,title,body,status,created_at,updated_at,created_by&module=eq.official_docs&status=eq.draft'+filter+'&order=updated_at.desc.nullslast&limit=100');
  box.innerHTML=rows.map(x=>'<article class="studio-draft-row"><div><small>草稿 · '+escapeText(new Date(x.updated_at||x.created_at).toLocaleString())+'</small><b>'+escapeText(x.title)+'</b><p>'+escapeText(String(x.body||'').slice(0,120))+'</p></div><button type="button" data-studio-action="open" data-id="'+escapeText(x.id)+'">继续编辑 ›</button></article>').join('')||'<div class="studio-empty">暂无云端草稿。完成第一份文书后，可在这里继续编辑。</div>';
 }catch(e){box.innerHTML='<div class="studio-empty">草稿读取失败：'+escapeText(e.message)+'</div>'}
}
async function studioOpenDraft(id){
 if(!studioCanDraft())return;
 try{
  const rows=await xhApi('/rest/v1/documents?select=id,title,body,status,created_by&id=eq.'+encodeURIComponent(id)+'&limit=1'),x=rows?.[0];
  if(!x||x.status!=='draft')throw new Error('草稿不存在或已不再处于草稿状态');
  if(x.created_by!==xhProfile().id&&role()!=='superadmin')throw new Error('只能继续编辑本人创建的草稿');
  const meta=studioParseDraftBody(x.body);
  xhStudioActiveDraftId=x.id;
  document.getElementById('studioTitle').value=x.title||'';
  document.getElementById('studioIssuer').value=meta.issuer||'';
  document.getElementById('studioNumber').value=meta.number||'';
  document.getElementById('studioRecipient').value=meta.recipient||'';
  document.getElementById('studioBody').value=meta.body||x.body||'';
  document.getElementById('studioSigner').value=meta.signer||'';
  document.getElementById('studioDate').value=meta.date||'';
  studioPreview();studioSetStatus('已载入云端草稿，可继续编辑。');
 }catch(e){studioSetStatus('载入草稿失败：'+e.message)}
}
async function studioSaveDraft(){
 if(!studioCanDraft()){studioSetStatus('当前账户没有公文拟稿权限。');return}
 const errors=studioValidate();if(errors.length){studioSetStatus('保存失败：'+errors.join('；'));return}
 const p=xhProfile(),session=xhSession(),title=studioValue('studioTitle'),body=studioDocumentText(),button=document.querySelector('[data-studio-action="save"]');
 if(button){button.disabled=true;button.textContent='正在保存…'}
 try{
  const payload={module:'official_docs',title,body,status:'draft',updated_by:p.id,updated_at:new Date().toISOString()};
  let rows;
  if(xhStudioActiveDraftId){
   const ownerFilter=role()==='superadmin'?'':'&created_by=eq.'+encodeURIComponent(p.id);
   rows=await xhApi('/rest/v1/documents?id=eq.'+encodeURIComponent(xhStudioActiveDraftId)+ownerFilter+'&select=id',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(payload)});
   if(!rows?.length)throw new Error('草稿未更新，请确认记录仍属于当前账户且具有编辑权限');
  }else{
   rows=await xhApi('/rest/v1/documents?select=id',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({...payload,created_by:session.user.id})});
   if(!rows?.[0]?.id)throw new Error('云端未返回草稿编号');
   xhStudioActiveDraftId=rows[0].id;
  }
  await xhAudit('document.studio.draft.save','official_docs',xhStudioActiveDraftId,{title});
  studioSetStatus('云端草稿已保存。草稿编号：'+xhStudioActiveDraftId.slice(0,8).toUpperCase()+'。正式发布仍需授权人员审定。');
  await loadDocumentStudioDrafts();
 }catch(e){studioSetStatus('保存失败：'+e.message)}
 finally{if(button){button.disabled=false;button.textContent='保存云端草稿'}}
}
document.addEventListener('change',event=>{
 if(event.target?.id==='studioType')studioApplyTemplate();
});
document.addEventListener('input',event=>{
 if(event.target?.closest?.('#documentStudio'))studioValidate();
});
document.addEventListener('click',event=>{
 const officialButton=event.target.closest?.('[data-official-studio-open]');if(officialButton){openPage('documentStudio');return;}
 const target=event.target.closest?.('[data-studio-action]');if(!target)return;
 const action=target.dataset.studioAction;
 if(action==='back'){openPage('officialDocs');return}
 if(action==='preview'){studioPreview();return}
 if(action==='save'){studioSaveDraft();return}
 if(action==='new'){studioNewDocument();return}
 if(action==='refresh'){loadDocumentStudioDrafts();return}
 if(action==='open'){studioOpenDraft(target.dataset.id)}
});
