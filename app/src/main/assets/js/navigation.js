/* 玄华数字政务平台：按业务域拆分的经典脚本模块。 */
function filterHomeServices(group,button){
 document.querySelectorAll('.home-service-tabs button').forEach(b=>{
  const active=b===button;
  b.classList.toggle('active',active);
  b.setAttribute('aria-pressed',active?'true':'false');
 });
 document.querySelectorAll('.home-directory-item[data-service-group]').forEach(item=>{
  item.hidden=group!=='all'&&item.dataset.serviceGroup!==group;
 });
}
const PAGE_CONTEXT={settings:['应用设置','应用偏好、版本更新与运行维护','系统设置'],diagnostics:['诊断报告','运行日志、异常线索与故障排查','系统维护'],workbench:['国家工作台','个人待办、会议动态、政务提醒与常用工作入口','个人工作台'],citizenId:['公民证与户籍登记','身份资料、入籍申请、审核进度与签发记录','公民服务'],wallet:['国币钱包与国库','个人模拟账户、收支流水与国库管理记录','公民服务'],governmentTasks:['政务任务中心','任务下达、部门承办、进度报告与结果验收','政务工作'],searchCenter:['国家统一检索中心','跨类别检索法律、公文、公告、机构和本人授权档案','国家信息服务'],caseCenter:['个人事务中心','集中追踪个人申请、反馈、议会事项与账户记录','个人工作台'],citizen:['公民服务','个人账户、资料与服务事项','个人服务'],institutions:['国家机构','机构名录、上下级关系与职责档案','国家事务'],symbols:['国家象征','国家标识、礼仪与正式图样','国家事务'],laws:['法律法规','制度依据、法律文本与修订记录','国家事务'],election:['选举事务','选区、候选人与选举程序','国家事务'],notices:['政务公告','国家公告、通知与政策发布','政务工作'],officialDocs:['国家公文','总统令、决议、通报与正式文件','政务工作'],parliament:['议会事务','议案审议、会议安排与表决','政务工作'],audit:['操作日志','管理操作记录与审计追踪','政务工作'],feedback:['监督反馈','意见提交、受理与办理进度','公民服务'],files:['国家文件中心','私有云文件、档案分类与跨设备访问','档案管理'],admin:['人员与内容管理','账户、角色、权限和内容维护','系统管理'],planner:['日程与任务中心','会议日程、个人待办和工作提醒','个人工作台'],community:['公民议事广场','公开讨论、评论与互动','公民服务'],notifications:['消息通知','账户消息、公告提醒与办理反馈','个人工作台'],presidentOffice:['总统工作台','国家运行概况、工作督办与重点事项','政务工作'],cabinet:['部长会议','行政部门议程与跨部门协同','政务工作'],meetings:['会议中心','会议安排、参会信息与会议纪要','政务工作'],voting:['模拟表决厅','议题投票、统计与表决记录','议会事务'],archive:['国家档案馆','按机构、类别和时间查阅国家档案','档案管理'],communications:['机构内部通讯','部门消息、工作联系与协同记录','政务工作'],documentStudio:['国家公文拟稿室','模板编排、版式预览与云端草稿管理','政务工作'],institutionWorkspace:['机构工作台','本机构档案、下辖单位与政务协作入口','机构工作台']};
let xhLastPage='home';
const xhPageStack=['home'];
let xhCurrentPage='home';
function renderPageContext(id){
 const bar=document.getElementById('pageContextBar');if(!bar)return;
 if(id==='home'||id==='symbols'||id==='institutions'){bar.hidden=true;bar.removeAttribute('data-section');bar.removeAttribute('data-page');return}
 const meta=PAGE_CONTEXT[id];if(!meta){bar.hidden=true;bar.removeAttribute('data-section');return}
 const previous=xhPageStack.length>1?xhPageStack[xhPageStack.length-2]:'home';
 bar.hidden=false;bar.dataset.section=meta[2];bar.dataset.page=id;
 bar.innerHTML='<button type="button" class="context-back" aria-label="返回上一工作空间" onclick="goBack()">‹ '+(previous==='home'?'首页':'返回上一页')+'</button><div><small>'+meta[2].toUpperCase()+' / XUANHUA WORKSPACE</small><b>'+meta[0]+'</b><span>'+meta[1]+'</span></div><button type="button" class="context-home" aria-label="返回门户首页" onclick="goHome()">⌂</button>';
}
function openPage(id,options={}){
 if(!_pages.includes(id))return false;
 try{if(window.NativeBridge&&NativeBridge.logDiagnostic)NativeBridge.logDiagnostic('PAGE_NAV',String(xhCurrentPage)+' -> '+String(id));}catch(_){}
 const replace=options&&options.replace===true;
 if(id===xhCurrentPage&&!replace){window.scrollTo({top:0,behavior:'smooth'});return true}
 if(replace){xhPageStack[xhPageStack.length-1]=id}
 else if(id==='home'){xhPageStack.splice(0,xhPageStack.length,'home')}
 else {xhPageStack.push(id);if(xhPageStack.length>30)xhPageStack.splice(1,1)}
 xhLastPage=xhCurrentPage;xhCurrentPage=id;
 if(id==='home')renderHomeStats();
 if(id==='caseCenter')loadCaseCenter();
 if(id==='searchCenter')loadGlobalSearch();
 if(id==='documentStudio'){studioResetIfNeeded();loadDocumentStudioDrafts();}
 if(id==='workbench')renderWorkbench();
 if(id==='laws'&&!xhConstitution)loadConstitution();
 if(id==='symbols'){document.getElementById('symbolAdminPanel').hidden=!canEditMasterData();renderSymbols('flag');if(canEditMasterData()){loadSymbolAdminFields();ensureBundledSymbolsCloud()}}
 if(id==='institutions'){document.getElementById('institutionAdminPanel').hidden=!canEditMasterData();renderInstitutionDirectory()}
 if(id==='institutionWorkspace')loadInstitutionWorkspace(window.xhActiveInstitutionId);
 if(id==='archive')loadArchiveCategories();
 document.body.dataset.activePage=id;
 _pages.forEach(p=>{let e=document.getElementById(p);if(e){const active=p===id;e.classList.toggle('active',active);e.setAttribute('aria-hidden',active?'false':'true')}});
 document.querySelectorAll('.bottom-nav button').forEach(b=>{const active=b.dataset.page===id;b.classList.toggle('selected',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 renderPageContext(id);window.scrollTo({top:0,behavior:'smooth'});
 document.querySelectorAll('.page.active').forEach(p=>{p.classList.remove('page-enter');void p.offsetWidth;p.classList.add('page-enter')});
 if(id==='admin'){refreshAccounts();loadArchiveCategories();loadOfficialDepartmentOptions()}
 if(id==='files'){renderFiles();loadInstitutionChoices().then(()=>loadCloudFiles());loadArchiveCategories()}
 if(id==='community')loadCommunity();if(id==='notifications')loadNotifications();
 if(id==='planner'){renderPlanner();if(xhProfile())syncPlannerCloud()}
 if(['notices','laws','institutions','election'].includes(id))renderManaged(id);
 if(['citizen','citizenId','wallet'].includes(id)){if(id==='citizen'){renderCitizenDashboard();loadProfile()}loadCitizenServices()}
 if(id==='feedback')renderFeedback();if(id==='officialDocs')renderManaged('official_docs');
 if(id==='parliament')renderParliament();if(id==='audit')renderAuditLogs();if(id==='presidentOffice')renderExecutiveDesk();
 if(id==='meetings'){renderMeetings();renderMeetingMinutes()}if(id==='governmentTasks'){loadGovernmentTaskDepartments();loadGovernmentTaskSources();loadGovernmentTasks()}if(id==='voting')renderDemoVotes();if(id==='archive')renderArchive();
 if(id==='cabinet')renderCabinetSummary();if(id==='communications')loadDepartmentMessages();if(id==='election')renderElectionSimulator();
 return true;
}
function goBack(){
 if(xhPageStack.length<=1){goHome();return false}
 xhPageStack.pop();const target=xhPageStack[xhPageStack.length-1];
 return openPage(target,{replace:true});
}
function canNavigateBack(){return xhCurrentPage!=='home'||xhPageStack.length>1}
window.handleNativeBack=function(){if(!canNavigateBack())return false;goBack();return true};
window.addEventListener('popstate',()=>{if(canNavigateBack())goBack()});
function workbenchMetric(value,label,detail,icon){return '<div class="workbench-metric"><span>'+icon+'</span><b>'+value+'</b><small>'+label+'</small><em>'+detail+'</em></div>'}
function workbenchAction(label,desc,page,icon){return '<button class="workbench-action" onclick="openPage(\''+page+'\')"><span>'+icon+'</span><b>'+label+'</b><small>'+desc+'</small><i>›</i></button>'}
async function renderWorkbench(force){
 const profile=xhProfile(),date=new Date(),greeting=date.getHours()<11?'早上好':date.getHours()<18?'下午好':'晚上好';
 const dateEl=document.getElementById('workbenchDate'),title=document.getElementById('workbenchGreeting'),sub=document.getElementById('workbenchSubline'),identity=document.getElementById('workbenchProfile');
 if(!dateEl)return;
 dateEl.textContent=date.toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'})+' · 国家工作台';
 title.textContent=profile?greeting+'，'+(profile.display_name||profile.username||'玄华公民'):'欢迎进入玄华工作台';
 sub.textContent=profile?(profile.role==='superadmin'?'总管理员工作空间 · 国家运行与平台治理':profile.role==='official'?'公务人员工作空间 · 部门协同与政务办理':'公民服务空间 · 参与公共事务、管理个人事项'):'登录后可同步个人待办、会议安排与参与记录。';
 identity.textContent=profile?((profile.role==='superadmin'?'平台总管理员':profile.role==='official'?'公务人员':'玄华公民')+(profile.department?' · '+profile.department:'')):'访客模式 · 登录后开启个人工作台';
 const metrics=document.getElementById('workbenchMetrics'),inbox=document.getElementById('workbenchInbox'),actions=document.getElementById('workbenchActions'),news=document.getElementById('workbenchNews');
 const tasks=plannerVisibleItems(),openTasks=tasks.filter(x=>!x.done),overdue=openTasks.filter(plannerIsOverdue),notices=(xhData().notices||[]).slice().reverse();
 let meetings=[],polls=[],feedback=[],docs=safeGet('xh_managed_documents',[]);
 if(profile){
  const results=await Promise.allSettled([
   xhApi('/rest/v1/xh_meetings?select=id,title,starts_at,status&status=eq.scheduled&order=starts_at.asc&limit=30'),
   xhApi('/rest/v1/xh_poll_topics?select=id,title,status,total_votes,created_at&status=eq.open&order=created_at.desc&limit=50'),
   xhApi('/rest/v1/feedback?select=id,category,status,created_at&order=created_at.desc&limit=100')
  ]);
  if(results[0].status==='fulfilled')meetings=results[0].value||[];
  if(results[1].status==='fulfilled')polls=results[1].value||[];
  if(results[2].status==='fulfilled')feedback=results[2].value||[];
 }
 const pendingFeedback=feedback.filter(x=>['submitted','processing'].includes(x.status));
 const draftDocs=Array.isArray(docs)?docs.filter(x=>x.status==='draft'):[];
 const upcoming=meetings.filter(x=>x.starts_at&&new Date(x.starts_at).getTime()>=Date.now()).slice(0,3);
 metrics.innerHTML=[
  workbenchMetric(openTasks.length,'待办事项',overdue.length?'其中 '+overdue.length+' 项已逾期':'个人日程清单','◷'),
  workbenchMetric(profile?polls.length:'—','开放议题',profile?'可进入表决厅查看':'登录后查看','☑'),
  workbenchMetric(profile?(profile.role==='citizen'?feedback.length:pendingFeedback.length):'—',profile?(profile.role==='citizen'?'我的反馈':'待处理反馈'):'账户反馈',profile?'云端业务记录':'登录后同步','◎')
 ].join('');
 const inboxItems=[];
 overdue.slice(0,2).forEach(x=>inboxItems.push({icon:'!',tone:'urgent',title:x.title,desc:'个人任务已逾期',page:'planner',action:'处理任务'}));
 upcoming.forEach(x=>inboxItems.push({icon:'◷',tone:'meeting',title:x.title,desc:'会议时间：'+new Date(x.starts_at).toLocaleString(),page:'meetings',action:'查看会议'}));
 if(profile&&profile.role!=='citizen'&&pendingFeedback.length)inboxItems.push({icon:'◎',tone:'feedback',title:pendingFeedback.length+' 项反馈等待处理',desc:'公民意见与问题反映',page:'feedback',action:'进入办理'});
 if(draftDocs.length&&profile&&profile.role!=='citizen')inboxItems.push({icon:'▤',tone:'draft',title:draftDocs.length+' 份政务文件尚未发布',desc:'检查草稿内容与发布状态',page:'officialDocs',action:'管理公文'});
 if(!inboxItems.length)inboxItems.push({icon:'✓',tone:'done',title:profile?'目前没有需要立即处理的事项':'先登录，建立你的个人政务工作空间',desc:profile?'可以查看最新公告，或安排下一项工作':'登录后即可同步账户、会议和待办数据',page:profile?'notices':'admin',action:profile?'查看公告':'登录账户'});
 inbox.innerHTML=inboxItems.slice(0,6).map(x=>'<article class="workbench-inbox-item"><span class="workbench-inbox-icon '+x.tone+'">'+x.icon+'</span><div><b>'+escapeText(x.title)+'</b><small>'+escapeText(x.desc)+'</small></div><button onclick="openPage(\''+x.page+'\')">'+x.action+' ›</button></article>').join('');
 let actionItems=profile&&profile.role==='superadmin'?[
  workbenchAction('机构管理','维护国家机构目录','institutions','▦'),workbenchAction('账户与权限','管理公民及公务账户','admin','♙'),workbenchAction('公文管理','起草、审核与发布','officialDocs','▤'),workbenchAction('平台审计','查看操作记录','audit','⌕'),workbenchAction('国家象征','维护国家标识','symbols','✦'),workbenchAction('会议中心','组织会议与纪要','meetings','◷')
 ]:profile&&profile.role==='official'?[
  workbenchAction('公文办理','查看与管理政务文件','officialDocs','▤'),workbenchAction('会议中心','安排会议与纪要','meetings','◷'),workbenchAction('意见办理','处理公民反馈','feedback','◎'),workbenchAction('部门通讯','与本部门成员协作','communications','✉'),workbenchAction('机构档案','查看机构资料','institutions','▦'),workbenchAction('工作日程','安排个人任务','planner','◷')
 ]:[
  workbenchAction('政务公告','了解最新公开信息','notices','▤'),workbenchAction('参与表决','查看开放议题','voting','☑'),workbenchAction('意见反馈','提交问题与建议','feedback','◎'),workbenchAction('个人档案','管理个人资料与文件','citizen','♙'),workbenchAction('个人日程','安排自己的事项','planner','◷'),workbenchAction('法律法规','查阅宪法与法律','laws','⚖')
 ];
 actions.innerHTML=actionItems.join('');
 news.innerHTML=notices.slice(0,3).map(x=>'<button class="workbench-news-item" onclick="showManagedDetail(\'notices\',\''+String(x.id||'').replace(/'/g,'')+'\')"><span>国家公告</span><b>'+escapeText(x.title)+'</b><small>'+escapeText(x.date||'')+'</small><i>›</i></button>').join('')||'<div class="workbench-empty">暂无已发布公告</div>';
 const updated=document.getElementById('workbenchUpdated');if(updated)updated.textContent='更新于 '+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
}

async function renderHomeStats(){
 const d=xhData(),set=(id,n)=>{const e=document.getElementById(id);if(e)e.textContent=n};
 set('statNotices',(d.notices||[]).length);set('statLaws',(d.laws||[]).length);set('statInstitutions',(d.institutions||[]).length);
 try{const localFiles=await XHPlatform.listImportedFiles();set('statFiles',localFiles.length)}catch(_){set('statFiles','—')}
}
async function refreshPlatformData(){
 const button=document.getElementById('cloudRefreshButton'),status=document.getElementById('cloudSyncStatus');
 if(button)button.disabled=true;if(status)status.textContent='正在连接玄华云端…';
 try{
  if(xhSession()?.access_token){await xhLoadProfile();refreshAccounts()}
  await xhLoadCloudContent();renderHomeStats();
  const stamp=new Date().toLocaleString();safeSet('xh_last_cloud_sync',stamp);
  if(status)status.textContent='云端数据已更新 · '+stamp;
 }catch(e){if(status)status.textContent='暂时无法连接云端，当前显示本机缓存数据';console.warn('Manual cloud refresh failed',e)}
 finally{if(button)button.disabled=false}
}
window.addEventListener('load',async()=>{refreshAccounts();renderHomeStats();['notices','laws','institutions','election'].forEach(renderManaged);const status=document.getElementById('cloudSyncStatus');if(status)status.textContent='正在连接玄华云端…';if(xhSession()?.access_token){try{await xhLoadProfile();refreshAccounts();if(canEditMasterData())await ensureBundledSymbolsCloud()}catch(e){safeSet('xh_cloud_session',null);safeSet('xh_cloud_profile',null);refreshAccounts()}}try{await xhLoadCloudContent();const stamp=new Date().toLocaleString();safeSet('xh_last_cloud_sync',stamp);if(status)status.textContent='云端连接正常 · '+stamp;if(xhProfile())syncPlannerCloud()}catch(e){console.warn('Public cloud content unavailable',e);if(status)status.textContent='云端暂不可用 · 显示本机缓存'}});

/* 首页交互统一委托：避免静态页面散落内联事件。 */
/* 首页即时检索只查本机公开目录；完整检索再进入统一检索中心读取云端数据。 */
function homeSearchText(key,fallback){return window.xhT?window.xhT(key,fallback):fallback}
function searchPortal(value){
 const box=document.getElementById('portalSearchResults');
 if(!box)return;
 const term=String(value??'').trim();
 if(!term){box.innerHTML='';box.hidden=true;return}
 if(term.length>120){box.innerHTML='<div class="home-search-empty">'+escapeText(homeSearchText('home.search.tooLong','关键词过长，请缩短后重试。'))+'</div>';box.hidden=false;return}
 const needle=term.toLocaleLowerCase(),d=xhData();
 const sources=[
  {key:'institutions',label:homeSearchText('home.search.category.institutions','国家机构'),page:'institutions'},
  {key:'laws',label:homeSearchText('home.search.category.laws','法律法规'),page:'laws'},
  {key:'official_docs',label:homeSearchText('home.search.category.documents','国家公文'),page:'officialDocs'},
  {key:'notices',label:homeSearchText('home.search.category.notices','政务公告'),page:'notices'},
  {key:'election',label:homeSearchText('home.search.category.elections','选举资料'),page:'election'}
 ];
 const matches=[];
 sources.forEach(source=>(Array.isArray(d[source.key])?d[source.key]:[]).forEach(item=>{
  const title=String(item.title||item.name||'未命名记录');
  const body=String(item.body||item.description||'');
  if((title+' '+body).toLocaleLowerCase().includes(needle)){
   matches.push({title,body,label:source.label,page:source.page});
  }
 }));
 const rows=matches.slice(0,5);
 box.innerHTML=rows.map(item=>'<button type="button" class="home-search-result" data-home-page="'+item.page+'"><span><b>'+escapeText(item.title)+'</b><small>'+escapeText(item.label)+' · '+escapeText(item.body.slice(0,76))+'</small></span><i>›</i></button>').join('')
  +'<button type="button" class="home-search-more" data-home-search-more="true">'+escapeText(homeSearchText('home.search.full','进入全站检索中心，搜索云端及授权资料 ›'))+'</button>';
 if(!rows.length)box.innerHTML='<div class="home-search-empty">'+escapeText(homeSearchText('home.search.noLocal','本机公开目录暂无匹配记录。可进入全站检索中心继续搜索云端资料。'))+'</div><button type="button" class="home-search-more" data-home-search-more="true">'+escapeText(homeSearchText('home.search.openFull','进入全站检索中心 ›'))+'</button>';
 box.hidden=false;
}
function openHomeSearch(value){
 const term=String(value??'').trim();
 if(!term){const input=document.getElementById('portalSearch');input?.focus();return}
 window.xhPendingGlobalSearch=term;
 openPage('searchCenter');
}
document.addEventListener('click',event=>{
 const target=event.target.closest?.('[data-home-page],[data-home-filter],[data-home-search],[data-home-refresh],[data-home-search-more]');
 if(!target||!target.closest('#home'))return;
 if(target.dataset.homePage){openPage(target.dataset.homePage);return;}
 if(target.dataset.homeFilter){filterHomeServices(target.dataset.homeFilter,target);return;}
 if(target.hasAttribute('data-home-search-more')){openHomeSearch(document.getElementById('portalSearch')?.value||'');return;}
 if(target.hasAttribute('data-home-search')){openHomeSearch(document.getElementById('portalSearch')?.value||'');return;}
 if(target.hasAttribute('data-home-refresh'))refreshPlatformData();
});
document.addEventListener('input',event=>{
 const input=event.target;
 if(input?.matches?.('#home [data-home-search-input]'))searchPortal(input.value);
});
document.addEventListener('keydown',event=>{
 const input=event.target;
 if(event.key==='Enter'&&input?.matches?.('#home [data-home-search-input]')){
  event.preventDefault();
  openHomeSearch(input.value);
 }
});
