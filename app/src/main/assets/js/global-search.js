/* 国家统一检索：公开目录 + 当前账户可访问的个人资料。 */
const XH_SEARCH_PUBLIC=[
 {module:'laws',category:'law',label:'法律法规',page:'laws'},
 {module:'official_docs',category:'official_doc',label:'国家公文',page:'officialDocs'},
 {module:'notices',category:'notice',label:'政务公告',page:'notices'},
 {module:'election',category:'election',label:'选举资料',page:'election'}
];
let xhSearchIndex=[],xhSearchFilter='all';
function searchHistory(){return safeStoredArray('xh_global_search_history').slice(0,8)}
function renderSearchHistory(){const box=document.getElementById('globalSearchHistory');if(!box)return;const rows=searchHistory();box.innerHTML=rows.map(x=>'<button type="button" data-search-history="'+escapeText(x)+'">'+escapeText(x)+'</button>').join('')||'<small>暂无检索记录</small>'}
function saveSearchHistory(term){safeSet('xh_global_search_history',[term,...searchHistory().filter(x=>x.toLocaleLowerCase()!==term.toLocaleLowerCase())].slice(0,8));renderSearchHistory()}
async function loadGlobalSearch(){
 const results=document.getElementById('globalSearchResults');if(!results)return;renderSearchHistory();
 const meta=document.getElementById('globalSearchMeta');if(meta)meta.textContent='正在建立检索目录…';results.innerHTML='<div class="global-search-empty">正在读取公开目录与本人授权档案…</div>';
 const index=[],errors=[],d=xhData();
 XH_SEARCH_PUBLIC.forEach(source=>(d[source.module]||[]).forEach(x=>index.push({id:String(x.id||''),category:source.category,label:source.label,title:String(x.title||'未命名'),body:String(x.body||''),date:x.date||null,page:source.page,source:'公开政务目录'})));
 (d.institutions||[]).forEach(x=>index.push({id:String(x.id||''),category:'institution',label:'国家机构',title:String(x.title||''),body:String(x.body||''),date:x.date||null,page:'institutions',source:'国家机构名录'}));
 const p=xhProfile();
 const requests=[
  {label:'国家象征',path:'/rest/v1/national_symbols?select=id,symbol_key,title,description,updated_at&active=eq.true&order=symbol_key',category:'symbol',page:'symbols',title:x=>x.title,body:x=>x.description},
  ...(p?[
   {label:'本人档案',path:'/rest/v1/file_records?select=id,file_name,mime_type,archive_type,created_at,owner_id&owner_id=eq.'+encodeURIComponent(p.id)+'&order=created_at.desc&limit=300',category:'file',page:'files',title:x=>x.file_name,body:x=>(x.archive_type||'个人资料')+' · '+(x.mime_type||'文件')},
   {label:'本人议会事项',path:'/rest/v1/parliament_items?select=id,title,body,status,created_at,submitted_by&submitted_by=eq.'+encodeURIComponent(p.id)+'&order=created_at.desc&limit=200',category:'parliament',page:'parliament',title:x=>x.title,body:x=>x.body},
   {label:'本人消息',path:'/rest/v1/user_notifications?select=id,title,body,created_at,user_id&user_id=eq.'+encodeURIComponent(p.id)+'&order=created_at.desc&limit=200',category:'notification',page:'notifications',title:x=>x.title,body:x=>x.body}
  ]:[])
 ];
 const remote=await Promise.all(requests.map(async source=>{try{return {source,rows:await xhApi(source.path),error:null}}catch(error){return {source,rows:[],error}}}));
 remote.forEach(({source,rows,error})=>{if(error){errors.push(source.label);return}(rows||[]).forEach(x=>index.push({id:String(x.id||''),category:source.category,label:source.label,title:String(source.title(x)||source.label),body:String(source.body(x)||''),date:x.created_at||x.updated_at||null,page:source.page,source:source.label}))});
 xhSearchIndex=index;if(meta)meta.textContent='检索目录已就绪 · '+index.length+' 条记录'+(errors.length?' · 部分来源暂不可用：'+errors.join('、'):'');
 const input=document.getElementById('globalSearchInput'),pending=window.xhPendingGlobalSearch||'';
 if(input&&pending){input.value=pending;window.xhPendingGlobalSearch='';runGlobalSearch(pending)}else if(input?.value)runGlobalSearch(input.value);else renderGlobalSearchResults([]);
}
function runGlobalSearch(value){
 const term=String(value??document.getElementById('globalSearchInput')?.value??'').trim(),count=document.getElementById('globalSearchCount');
 if(!term){renderGlobalSearchResults([]);if(count)count.textContent='0 条结果';return}
 saveSearchHistory(term);const needle=term.toLocaleLowerCase(),sort=document.getElementById('globalSearchSort')?.value||'relevance';
 let rows=xhSearchIndex.filter(x=>(xhSearchFilter==='all'||x.category===xhSearchFilter)&&((x.title+' '+x.body+' '+x.id).toLocaleLowerCase().includes(needle)));
 const score=x=>{const title=x.title.toLocaleLowerCase();return (title===needle?100:title.includes(needle)?60:0)+(x.body.toLocaleLowerCase().includes(needle)?20:0)+(x.id.toLowerCase().includes(needle)?10:0)};
 rows.sort((a,b)=>sort==='newest'?new Date(b.date||0)-new Date(a.date||0):sort==='oldest'?new Date(a.date||0)-new Date(b.date||0):score(b)-score(a));
 renderGlobalSearchResults(rows);if(count)count.textContent=rows.length+' 条结果';if(document.getElementById('globalSearchMeta'))document.getElementById('globalSearchMeta').textContent='关键词：'+term+' · 匹配 '+rows.length+' 条记录';
}
function renderGlobalSearchResults(rows){const box=document.getElementById('globalSearchResults');if(!box)return;box.innerHTML=rows.slice(0,100).map(x=>'<article class="global-search-result"><div class="global-search-result-top"><span>'+escapeText(x.label)+'</span><small>'+escapeText(x.source)+'</small></div><h3>'+escapeText(x.title)+'</h3><p>'+escapeText(x.body.slice(0,220))+'</p><div class="global-search-result-foot"><small>'+escapeText(x.date?new Date(x.date).toLocaleDateString():'日期未登记')+' · '+escapeText(x.id.slice(0,8).toUpperCase())+'</small><button type="button" data-search-open="'+escapeText(x.page)+'">打开记录 ›</button></div></article>').join('')||'<div class="global-search-empty">没有找到匹配内容。请检查关键词，或切换检索类别。</div>'}
function executeGlobalSearch(){runGlobalSearch(document.getElementById('globalSearchInput')?.value||'')}
document.addEventListener('click',event=>{
 const target=event.target.closest?.('[data-global-search-run],[data-search-filter],[data-search-history],[data-search-clear-history],[data-search-open],[data-global-search-more]');if(!target)return;
 if(target.hasAttribute('data-global-search-more')){window.xhPendingGlobalSearch=document.getElementById('portalSearch')?.value||'';openPage('searchCenter');return}
 if(target.hasAttribute('data-global-search-run')){executeGlobalSearch();return}
 if(target.dataset.searchFilter){xhSearchFilter=target.dataset.searchFilter;document.querySelectorAll('[data-search-filter]').forEach(b=>b.classList.toggle('active',b===target));executeGlobalSearch();return}
 if(target.dataset.searchHistory){const input=document.getElementById('globalSearchInput');if(input)input.value=target.dataset.searchHistory;executeGlobalSearch();return}
 if(target.hasAttribute('data-search-clear-history')){safeSet('xh_global_search_history',[]);renderSearchHistory();return}
 if(target.dataset.searchOpen)openPage(target.dataset.searchOpen);
});
document.addEventListener('keydown',event=>{if(event.target?.id==='globalSearchInput'&&event.key==='Enter'){event.preventDefault();executeGlobalSearch()}});
document.addEventListener('change',event=>{if(event.target?.id==='globalSearchSort')executeGlobalSearch()});
