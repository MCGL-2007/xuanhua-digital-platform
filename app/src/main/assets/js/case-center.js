/* 个人事务中心：只汇总当前登录用户可访问的云端记录，不复制或改写原业务数据。 */
const XH_CASE_SOURCES=[
 {key:'citizen',table:'citizen_applications',select:'id,legal_name,region,status,review_note,created_at,updated_at',filter:'user_id=eq.',page:'citizen',label:'公民申请',title:x=>x.legal_name+' · 入籍申请',body:x=>(x.region||'地区未填写')+(x.review_note?' · '+x.review_note:''),status:x=>x.status,when:x=>x.updated_at||x.created_at},
 {key:'feedback',table:'feedback',select:'id,category,content,status,response,created_at,updated_at',filter:'user_id=eq.',page:'feedback',label:'办事与反馈',title:x=>x.category||'办事申请',body:x=>x.content+(x.response?' · 办理意见：'+x.response:''),status:x=>x.status,when:x=>x.updated_at||x.created_at},
 {key:'parliament',table:'parliament_items',select:'id,item_type,title,body,status,decision_text,created_at,updated_at',filter:'submitted_by=eq.',page:'parliament',label:'议会事项',title:x=>x.title,body:x=>x.body+(x.decision_text?' · 决定：'+x.decision_text:''),status:x=>x.status,when:x=>x.updated_at||x.created_at},
 {key:'planner',table:'planner_tasks',select:'id,title,notes,due_at,priority,is_done,created_at,updated_at',filter:'owner_id=eq.',page:'planner',label:'个人日程',title:x=>x.title,body:x=>x.notes||'个人待办事项',status:x=>x.is_done?'completed':(x.due_at&&new Date(x.due_at)<new Date()?'overdue':'pending'),when:x=>x.updated_at||x.created_at},
 {key:'notification',table:'user_notifications',select:'id,title,body,category,source_id,read_at,created_at',filter:'user_id=eq.',page:'notifications',label:'消息通知',title:x=>x.title,body:x=>x.body||'账户消息',status:x=>x.read_at?'completed':'pending',when:x=>x.created_at},
 {key:'wallet',table:'wallet_transactions',select:'id,delta,balance_after,transaction_type,memo,created_at',filter:'user_id=eq.',page:'citizen',label:'国币流水',title:x=>(Number(x.delta)>=0?'收入 +':'支出 ')+Math.abs(Number(x.delta)),body:x=>(x.memo||'账户记账')+' · 余额 '+x.balance_after,status:()=> 'completed',when:x=>x.created_at}
];
let xhCaseRows=[],xhCaseFilter='all',xhCaseLoadToken=0;
function caseT(key,fallback){return window.xhT?window.xhT(key,fallback):fallback;}
function caseStatusKey(status){
 if(['submitted','pending','issued','under_review','awaiting_review','unread','overdue'].includes(status))return 'pending';
 if(['processing','in_progress','accepted','returned'].includes(status))return 'processing';
 return 'completed';
}
function caseStatusText(status){
 const labels={submitted:'待受理',pending:'待处理',issued:'待承办',under_review:'审核中',awaiting_review:'等待审核',unread:'未读',overdue:'已逾期',processing:'办理中',in_progress:'办理中',accepted:'已受理',returned:'已退回',completed:'已完成',approved:'已通过',rejected:'未通过',replied:'已答复',closed:'已办结',draft:'草稿'};
 return caseT('case.status.'+status,labels[status]||status||'状态未知');
}
function caseFormatDate(value){
 if(!value)return '时间未登记';
 const d=new Date(value);return Number.isNaN(d.getTime())?'时间未登记':d.toLocaleString();
}
async function loadCaseCenter(){
 const token=++xhCaseLoadToken,p=xhProfile(),list=document.getElementById('caseCenterList');
 if(!list)return;
 const identity=document.getElementById('caseCenterIdentity'),notice=document.getElementById('caseCenterNotice');
 if(!p){if(identity)identity.textContent='访客模式 · 登录后可查看个人事务';if(notice)notice.textContent='请先登录云端账户。登录后，本页面会自动汇总你的申请、反馈、议会事项、日程、消息和账户流水。';list.innerHTML='<div class="case-empty"><b>尚未登录</b><p>登录后即可使用统一事务追踪。</p><button type="button" data-case-go="admin">前往账户登录</button></div>';renderCaseStats();return}
 if(identity)identity.textContent=(p.display_name||p.username||'当前账户')+' · '+({citizen:'公民账户',official:'政务账户',superadmin:'系统管理账户'}[p.role]||'平台账户');
 if(notice)notice.textContent='正在安全读取本人可访问的业务记录…';
 list.innerHTML='<div class="case-loading"><span></span>正在汇总云端事务…</div>';
 const results=await Promise.all(XH_CASE_SOURCES.map(async source=>{
  try{
   const rows=await xhApi('/rest/v1/'+source.table+'?select='+source.select+'&'+source.filter+encodeURIComponent(p.id)+'&order=created_at.desc&limit=200');
   return {source,rows:Array.isArray(rows)?rows:[],error:null};
  }catch(error){return {source,rows:[],error};}
 }));
 if(token!==xhCaseLoadToken)return;
 xhCaseRows=results.flatMap(({source,rows})=>rows.map(x=>({
  key:source.key,id:String(x.id),page:source.page,label:source.label,title:String(source.title(x)||source.label),body:String(source.body(x)||''),status:String(source.status(x)||'unknown'),when:source.when(x)||x.created_at||null,raw:x
 })));
 const failed=results.filter(x=>x.error);
 if(notice)notice.textContent=failed.length?('已读取 '+(results.length-failed.length)+' / '+results.length+' 类记录；部分业务暂不可用：'+failed.map(x=>x.source.label).join('、')+'。可稍后刷新。'):'全部业务记录已同步 · '+xhCaseRows.length+' 条';
 const updated=document.getElementById('caseLastUpdated');if(updated)updated.textContent='同步于 '+new Date().toLocaleTimeString();
 renderCaseStats();renderCaseList();
}
function renderCaseStats(){
 const total=xhCaseRows.length,pending=xhCaseRows.filter(x=>caseStatusKey(x.status)==='pending').length,processing=xhCaseRows.filter(x=>caseStatusKey(x.status)==='processing').length,completed=xhCaseRows.filter(x=>caseStatusKey(x.status)==='completed').length;
 [['caseTotal',total],['casePending',pending],['caseProcessing',processing],['caseCompleted',completed]].forEach(([id,value])=>{const e=document.getElementById(id);if(e)e.textContent=value});
}
function renderCaseList(){
 const list=document.getElementById('caseCenterList');if(!list)return;
 const q=(document.getElementById('caseSearch')?.value||'').trim().toLocaleLowerCase(),type=document.getElementById('caseType')?.value||'all';
 const rows=xhCaseRows.filter(x=>(type==='all'||x.key===type)&&(xhCaseFilter==='all'||caseStatusKey(x.status)===xhCaseFilter)&&(x.title+' '+x.body+' '+x.id+' '+x.label).toLocaleLowerCase().includes(q)).sort((a,b)=>new Date(b.when||0)-new Date(a.when||0));
 list.innerHTML=rows.map(x=>{const index=xhCaseRows.indexOf(x);return '<article class="case-record"><div class="case-record-mark mark-'+x.key+'">'+({citizen:'证',feedback:'办',parliament:'议',planner:'程',notification:'信',wallet:'币'}[x.key]||'事')+'</div><div class="case-record-main"><div class="case-record-top"><span>'+escapeText(x.label)+'</span><b class="case-status status-'+escapeText(caseStatusKey(x.status))+'">'+escapeText(caseStatusText(x.status))+'</b></div><h4>'+escapeText(x.title)+'</h4><p>'+escapeText(x.body.slice(0,180))+'</p><small>'+escapeText(caseFormatDate(x.when))+' · 编号 '+escapeText(x.id.slice(0,8).toUpperCase())+'</small></div><div class="case-record-actions"><button type="button" data-case-detail="'+index+'">查看卷宗</button><button type="button" data-case-open="'+index+'">进入业务 ›</button></div></article>'}).join('')||'<div class="case-empty"><b>没有找到匹配记录</b><p>可以更换业务类别、状态筛选或搜索关键词。</p></div>';
}
function caseDetailFields(row){
 const raw=row.raw||{},fields=[['case.dossier.fields.category','业务类别',row.label],['case.dossier.status','当前状态',caseStatusText(row.status)],['case.dossier.fields.id','记录编号',row.id],['case.dossier.fields.created','提交时间',caseFormatDate(raw.created_at)]];
 const map={citizen:[['case.dossier.fields.applicant','申请人',raw.legal_name],['case.dossier.fields.region','所属地区',raw.region],['case.dossier.fields.review','审核意见',raw.review_note]],feedback:[['case.dossier.fields.category','事项类别',raw.category],['case.dossier.fields.description','事项内容',raw.content],['case.dossier.fields.response','办理答复',raw.response]],parliament:[['case.dossier.fields.type','事项类型',raw.item_type],['case.dossier.fields.description','事项说明',raw.body],['case.dossier.fields.decision','决定内容',raw.decision_text]],planner:[['case.dossier.fields.description','事项说明',raw.notes],['case.dossier.fields.due','计划完成时间',caseFormatDate(raw.due_at)],['case.dossier.fields.priority','优先级',raw.priority]],notification:[['case.dossier.fields.messageCategory','消息类别',raw.category],['case.dossier.fields.description','消息内容',raw.body],['case.dossier.fields.related','关联记录',raw.source_id],['case.dossier.fields.read','阅读时间',caseFormatDate(raw.read_at)]],wallet:[['case.dossier.fields.transaction','交易类型',raw.transaction_type],['case.dossier.fields.memo','记账说明',raw.memo],['case.dossier.fields.amount','变动金额',String(raw.delta??'')],['case.dossier.fields.balance','记账后余额',String(raw.balance_after??'')]]};
 (map[row.key]||[]).forEach(([key,label,value])=>{if(value!==undefined&&value!==null&&String(value).trim()!=='')fields.push([key,label,String(value)])});
 if(raw.updated_at&&raw.updated_at!==raw.created_at)fields.push(['case.dossier.fields.updated','最近更新时间',caseFormatDate(raw.updated_at)]);
 return fields;
}
function openCaseDossier(index){
 const row=xhCaseRows[Number(index)];if(!row)return;
 let overlay=document.getElementById('caseDossierOverlay');
 if(!overlay){overlay=document.createElement('div');overlay.id='caseDossierOverlay';overlay.className='case-dossier-overlay';overlay.hidden=true;overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-labelledby','caseDossierTitle');document.getElementById('caseCenter')?.appendChild(overlay)}
 const fields=caseDetailFields(row);
 const timeline=[{key:'case.dossier.timeline.created',label:'记录创建',date:row.raw.created_at}];
 if(row.raw.updated_at&&row.raw.updated_at!==row.raw.created_at)timeline.push({key:'case.dossier.timeline.updated',label:'记录最近更新',date:row.raw.updated_at});
 timeline.push({key:'case.dossier.timeline.current',label:'当前业务状态',date:row.when,note:caseStatusText(row.status)});
 overlay.innerHTML='<div class="case-dossier-panel"><header><div><small>'+escapeText(caseT('case.dossier.heading','PERSONAL RECORD DOSSIER'))+'</small><h3 id="caseDossierTitle">'+escapeText(row.title)+'</h3><span>'+escapeText(row.label)+' · '+escapeText(row.id)+'</span></div><button type="button" data-case-close aria-label="关闭卷宗">×</button></header><section class="case-dossier-status"><span>'+escapeText(caseT('case.dossier.status','当前办理状态'))+'</span><b class="case-status status-'+escapeText(caseStatusKey(row.status))+'">'+escapeText(caseStatusText(row.status))+'</b></section><section class="case-dossier-fields">'+fields.map(([key,label,value])=>'<div><span>'+escapeText(caseT(key,label))+'</span><p>'+escapeText(value)+'</p></div>').join('')+'</section><section class="case-dossier-timeline"><h4>'+escapeText(caseT('case.dossier.timeline.title','记录时间线'))+'</h4>'+timeline.map((item,i)=>'<div class="case-dossier-event"><i></i><div><b>'+escapeText(caseT(item.key,item.label))+'</b><time>'+escapeText(caseFormatDate(item.date))+'</time>'+(item.note?'<p>'+escapeText(item.note)+'</p>':'')+'</div></div>').join('')+'</section><footer><small>'+escapeText(caseT('case.dossier.timeline.disclaimer','时间线仅展示本记录中实际保存的创建、更新时间和当前状态，不代表完整审计日志。'))+'</small><button type="button" data-case-dossier-open="'+escapeText(row.page)+'" >'+escapeText(caseT('case.dossier.action.open','进入对应业务'))+'</button></footer></div>';
 overlay.hidden=false;overlay.querySelector('[data-case-close]')?.focus();
}
function closeCaseDossier(){const overlay=document.getElementById('caseDossierOverlay');if(overlay)overlay.hidden=true}
function openCaseSource(index){const row=xhCaseRows[Number(index)];if(row?.page)openPage(row.page)}
document.addEventListener('click',event=>{
 const target=event.target.closest?.('[data-case-go],[data-case-filter],[data-case-refresh],[data-case-open],[data-case-detail],[data-case-close],[data-case-dossier-open]');
 if(!target)return;
 if(target.dataset.caseGo){openPage(target.dataset.caseGo);return}
 if(target.dataset.caseFilter){xhCaseFilter=target.dataset.caseFilter;document.querySelectorAll('[data-case-filter]').forEach(b=>b.classList.toggle('active',b===target));renderCaseList();return}
 if(target.hasAttribute('data-case-refresh')){loadCaseCenter();return}
 if(target.dataset.caseDetail!==undefined){openCaseDossier(target.dataset.caseDetail);return}
 if(target.dataset.caseOpen!==undefined){openCaseSource(target.dataset.caseOpen);return}
 if(target.hasAttribute('data-case-close')){closeCaseDossier();return}
 if(target.dataset.caseDossierOpen){closeCaseDossier();openPage(target.dataset.caseDossierOpen)}
});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeCaseDossier()});
document.addEventListener('click',event=>{const overlay=event.target;if(overlay?.id==='caseDossierOverlay')closeCaseDossier()});
document.addEventListener('input',event=>{if(event.target?.id==='caseSearch')renderCaseList()});
document.addEventListener('change',event=>{if(event.target?.id==='caseType')renderCaseList()});
window.addEventListener('xh-language-change',()=>{if(document.getElementById('caseCenter')?.classList.contains('active'))renderCaseList()});
