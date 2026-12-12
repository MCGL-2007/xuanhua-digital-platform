/* 玄华前端模块：职责单一，保持全局函数兼容旧页面事件。 */
async function loadConstitution(){
 const list=document.getElementById('constitutionArticleList');if(!list)return;
 try{
  const response=await fetch('constitution.json',{cache:'no-cache'});if(!response.ok)throw new Error('HTTP '+response.status);
  xhConstitution=await response.json();
  const total=xhConstitution.books.reduce((n,b)=>n+(b.articles||[]).length,0);
  document.getElementById('constitutionMeta').textContent='现存存档版 · '+xhConstitution.books.length+'个编章（含序言）· '+total+'条 · 可离线检索';
  const select=document.getElementById('constitutionBookSelect');
  select.innerHTML=xhConstitution.books.map((b,i)=>'<option value="'+i+'">'+escapeText(b.title)+'</option>').join('');
  renderConstitutionBook('1');
 }catch(e){list.innerHTML='<div class="empty">宪法正文载入失败：'+escapeText(e.message)+'。请检查安装包资源。</div>'}
}
function renderConstitutionBook(index){
 if(!xhConstitution)return;
 const book=xhConstitution.books[Number(index)]||xhConstitution.books[1];xhConstitutionBook=book.title;
 document.getElementById('constitutionBookSelect').value=String(xhConstitution.books.indexOf(book));
 const list=document.getElementById('constitutionArticleList');let items=[];
 if(book.title==='序言'){items=[{number:'序言',title:'宪法序言',body:(book.body||[]).join('\n')}];}
 else items=book.articles||[];
 const query=val('constitutionSearch').trim().toLowerCase();
 if(query)items=items.filter(a=>(a.number+a.title+a.body).toLowerCase().includes(query));
 if(xhConstitutionBookmarkedOnly)items=items.filter(a=>xhConstitutionBookmarks.includes(a.number));
 list.innerHTML=items.length?items.map((a,i)=>'<details class="constitution-article" id="constitution-'+escapeText(a.number)+'"><summary><span class="constitution-number">'+escapeText(a.number)+'</span><span class="constitution-title">'+escapeText(a.title||'')+'</span><button type="button" class="bookmark-button" onclick="event.preventDefault();toggleConstitutionBookmark(\''+escapeText(a.number)+'\')">'+(xhConstitutionBookmarks.includes(a.number)?'★':'☆')+'</button></summary><div class="constitution-body">'+escapeText(a.body||'').replace(/\n/g,'<br>')+'</div></details>').join(''):'<div class="empty">当前条件下没有找到条文。</div>';
 updateConstitutionProgress();
}
function searchConstitution(query){
 if(!xhConstitution)return;
 const book=xhConstitution.books.findIndex(b=>b.title===xhConstitutionBook);
 renderConstitutionBook(String(Math.max(0,book)));
}
function toggleConstitutionBookmark(number){
 xhConstitutionBookmarks=xhConstitutionBookmarks.includes(number)?xhConstitutionBookmarks.filter(x=>x!==number):[...xhConstitutionBookmarks,number];
 if(!safeSet('xh_constitution_bookmarks',xhConstitutionBookmarks))xhToast('本机空间不足，书签未能保存');
 renderConstitutionBook(String(xhConstitution.books.findIndex(b=>b.title===xhConstitutionBook)));
}
function toggleConstitutionBookmarks(){
 xhConstitutionBookmarkedOnly=!xhConstitutionBookmarkedOnly;
 const b=document.querySelector('.constitution-reader-head .outline');if(b)b.textContent=xhConstitutionBookmarkedOnly?'显示全部条文':'我的书签';
 renderConstitutionBook(String(xhConstitution.books.findIndex(x=>x.title===xhConstitutionBook)));
}
function updateConstitutionProgress(){
 const all=xhConstitution.books.flatMap(b=>b.articles||[]),read=safeStoredArray('xh_constitution_read');
 const percent=all.length?Math.round(read.length/all.length*100):0;
 const t=document.getElementById('constitutionProgressText'),bar=document.getElementById('constitutionProgressBar');
 if(t)t.textContent='阅读进度 '+percent+'% · 已标记 '+read.length+'/'+all.length+' 条';
 if(bar)bar.style.width=percent+'%';
}
