/* 玄华数字政务平台：按业务域拆分的经典脚本模块。 */
async function publishCivicPost(){
 const p=xhProfile(),title=val('communityTitle'),body=val('communityBody'),category=document.getElementById('communityCategory').value,status=document.getElementById('communityStatus');
 if(!p){status.textContent='请先登录云端账户后发布话题';return}
 if(!title||!body){status.textContent='请填写话题标题和正文';return}
 status.textContent='正在发布…';
 try{await xhApi('/rest/v1/civic_posts',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({author_id:p.id,author_name:p.display_name||p.username||'玄华公民',title,body,category})});document.getElementById('communityTitle').value='';document.getElementById('communityBody').value='';status.textContent='发布成功，话题已进入广场';await xhAudit('community.post','community',null,{title,category});await loadCommunity()}
 catch(e){status.textContent='发布失败：'+e.message}
}
async function loadCommunity(){
 const e=document.getElementById('communityFeed');if(!e)return;
 if(!xhProfile()){e.innerHTML='<div class="empty">请登录云端账户后参与公民议事广场。</div>';return}
 e.innerHTML='<div class="empty">正在加载广场动态…</div>';
 try{
  const category=document.getElementById('communityFilter')?.value||'';
  const posts=await xhApi('/rest/v1/civic_posts?select=id,author_id,author_name,title,body,category,created_at&status=eq.published&order=created_at.desc&limit=60'+(category?'&category=eq.'+encodeURIComponent(category):''));
  const ids=posts.map(x=>x.id);let comments=[],likes=[];
  if(ids.length){const inList='in.('+ids.join(',')+')';[comments,likes]=await Promise.all([xhApi('/rest/v1/civic_comments?select=id,post_id,author_id,author_name,body,created_at&post_id='+encodeURIComponent(inList)+'&order=created_at.asc'),xhApi('/rest/v1/civic_post_likes?select=post_id,user_id&post_id='+encodeURIComponent(inList))])}
  const me=xhProfile();
  e.innerHTML=posts.map(p=>{
   const cs=comments.filter(x=>x.post_id===p.id),ls=likes.filter(x=>x.post_id===p.id),liked=ls.some(x=>x.user_id===me.id);
   const commentHtml=cs.map(c=>'<div class="civic-comment"><b>'+escapeText(c.author_name||'玄华公民')+'</b><small>'+escapeText(new Date(c.created_at).toLocaleString())+'</small><p>'+escapeText(c.body)+'</p>'+(c.author_id===me.id||me.role==='superadmin'?'<button data-id="'+c.id+'" onclick="deleteCivicComment(this.dataset.id)">删除评论</button>':'')+'</div>').join('');
   return '<article class="civic-post"><div class="civic-post-meta"><span>'+escapeText(p.category)+'</span><small>'+escapeText(new Date(p.created_at).toLocaleString())+'</small></div><h3>'+escapeText(p.title)+'</h3><div class="civic-author">发布者：'+escapeText(p.author_name||'玄华公民')+'</div><p class="civic-body">'+escapeText(p.body)+'</p><div class="civic-post-actions"><button class="'+(liked?'liked':'')+'" data-id="'+p.id+'" onclick="toggleCivicLike(this.dataset.id,'+liked+')">'+(liked?'♥ 已点赞':'♡ 点赞')+' '+ls.length+'</button><button onclick="document.getElementById(\'comment_'+p.id+'\').focus()">评论 '+cs.length+'</button>'+(p.author_id===me.id||me.role==='superadmin'?'<button data-id="'+p.id+'" onclick="deleteCivicPost(this.dataset.id)">删除话题</button>':'')+'</div><div class="civic-comments">'+commentHtml+'</div><div class="civic-reply"><input id="comment_'+p.id+'" maxlength="1200" placeholder="写下你的评论…"><button data-id="'+p.id+'" onclick="commentCivicPost(this.dataset.id)">发送</button></div></article>'
  }).join('')||'<div class="empty">还没有话题，来发布广场第一条动态吧。</div>';
 }catch(err){e.innerHTML='<div class="empty">广场暂时无法加载：'+escapeText(err.message)+'</div>'}
}
async function toggleCivicLike(id,liked){
 const p=xhProfile();if(!p)return;
 try{if(liked)await xhApi('/rest/v1/civic_post_likes?post_id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(p.id),{method:'DELETE',headers:{Prefer:'return=minimal'}});else await xhApi('/rest/v1/civic_post_likes',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({post_id:id,user_id:p.id})});await loadCommunity()}catch(e){alert('点赞操作失败：'+e.message)}
}
async function commentCivicPost(id){
 const p=xhProfile(),input=document.getElementById('comment_'+id),body=input?.value.trim();if(!p||!body)return;
 try{await xhApi('/rest/v1/civic_comments',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({post_id:id,author_id:p.id,author_name:p.display_name||p.username||'玄华公民',body})});await loadCommunity()}catch(e){alert('评论失败：'+e.message)}
}
async function deleteCivicPost(id){if(!await xhConfirm('确定删除这条话题及其评论、点赞？'))return;try{await xhApi('/rest/v1/civic_posts?id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:{Prefer:'return=minimal'}});await loadCommunity()}catch(e){alert('删除失败：'+e.message)}}
async function deleteCivicComment(id){if(!await xhConfirm('删除这条评论？'))return;try{await xhApi('/rest/v1/civic_comments?id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:{Prefer:'return=minimal'}});await loadCommunity()}catch(e){alert('删除失败：'+e.message)}}
let xhNotificationRows=[];let xhNotificationFilter='all';let xhNotificationLoadToken=0,xhNotificationBadgeToken=0;const xhNotificationBusy=new Set();let xhNotificationBatchBusy=false;
async function loadNotifications(){
 const e=document.getElementById('notificationList');if(!e)return;
 const token=++xhNotificationLoadToken,p=xhProfile(),userId=p&&p.id;
 if(!userId){xhNotificationRows=[];e.innerHTML='<div class="empty">请登录后查看个人消息。</div>';renderNotificationList();return}
 e.innerHTML='<div class="empty">正在同步你的消息…</div>';
 try{
  const result=await xhApi('/rest/v1/user_notifications?select=id,title,body,category,source_id,read_at,created_at&user_id=eq.'+encodeURIComponent(userId)+'&order=created_at.desc&limit=200');
  if(token!==xhNotificationLoadToken||xhProfile()?.id!==userId)return;
  xhNotificationRows=Array.isArray(result)?result:[];
  const categories=[...new Set(xhNotificationRows.map(x=>x.category).filter(Boolean))].sort();
  const select=document.getElementById('notificationCategory'),current=select?.value||'';
  if(select){select.innerHTML='<option value="">全部消息类型</option>'+categories.map(x=>'<option value="'+escapeText(x)+'">'+escapeText(notificationCategoryLabel(x))+'</option>').join('');select.value=categories.includes(current)?current:''}
  renderNotificationList();await loadNotificationBadge();
 }catch(err){if(token===xhNotificationLoadToken&&xhProfile()?.id===userId)e.innerHTML='<div class="empty">通知读取失败：'+escapeText(err.message)+'</div>'}
}

function notificationCategoryLabel(v){return ({system:'系统通知',document:'公文通知',notice:'公告通知',notices:'政务公告',laws:'法律法规',election:'选举文件',official_docs:'国家公文',feedback:'办事反馈',meeting:'会议通知',task:'工作任务',account:'账户通知'})[v]||v||'其他消息'}
function openNotificationCategory(category){const page=({notices:'notices',laws:'laws',election:'election',official_docs:'officialDocs'})[category];if(page)openPage(page)}
function setNotificationFilter(filter,button){xhNotificationFilter=filter;document.querySelectorAll('.notification-filter-tabs button').forEach(x=>x.classList.toggle('active',x===button));renderNotificationList()}
function renderNotificationList(){
 const e=document.getElementById('notificationList');if(!e)return;
 const rows=xhNotificationRows||[],unread=rows.filter(x=>!x.read_at).length,read=rows.length-unread;
 const total=document.getElementById('notificationTotal'),u=document.getElementById('notificationUnread'),r=document.getElementById('notificationRead'),summary=document.getElementById('notificationSummary');
 if(total)total.textContent=rows.length;if(u)u.textContent=unread;if(r)r.textContent=read;
 if(summary)summary.textContent='共 '+rows.length+' 条 · '+unread+' 条未读';
 const q=(document.getElementById('notificationSearch')?.value||'').trim().toLocaleLowerCase(),cat=document.getElementById('notificationCategory')?.value||'';
 const filtered=rows.filter(x=>(xhNotificationFilter==='all'||(xhNotificationFilter==='unread'?!x.read_at:!!x.read_at))&&(!cat||x.category===cat)&&(!q||(x.title+' '+x.body).toLocaleLowerCase().includes(q)));
 e.innerHTML=filtered.map(x=>'<article class="notification-card '+(x.read_at?'is-read':'is-unread')+'"><div class="notification-card-top"><span class="notification-category">'+escapeText(notificationCategoryLabel(x.category))+'</span><small>'+escapeText(new Date(x.created_at).toLocaleString())+'</small></div><h3>'+escapeText(x.title)+'</h3><p>'+escapeText(x.body)+'</p><div class="notification-card-bottom"><span class="notification-read-state">'+(x.read_at?'✓ 已阅读':'● 尚未阅读')+'</span>'+(x.read_at?'':'<button data-id="'+x.id+'" onclick="markNotificationRead(this.dataset.id)">标记为已读　›</button>')+(x.category==='task'&&x.source_id?'<button data-task-id="'+escapeText(x.source_id)+'" onclick="openGovernmentTaskDossier(this.dataset.taskId)">查看任务卷宗　›</button>':'')+(['notices','laws','election','official_docs'].includes(x.category)?'<button onclick="openNotificationCategory(&quot;'+x.category+'&quot;)">查看相关内容　›</button>':'')+'</div></article>').join('')||'<div class="notification-empty"><b>这里暂时没有符合条件的消息</b><span>试试切换消息类型，或清空搜索条件。</span></div>';
}
async function loadNotificationBadge(){
 const token=++xhNotificationBadgeToken,p=xhProfile(),userId=p&&p.id;if(!userId)return;
 try{
  const rows=await xhApi('/rest/v1/user_notifications?select=id&user_id=eq.'+encodeURIComponent(userId)+'&read_at=is.null&limit=100');
  if(token!==xhNotificationBadgeToken||xhProfile()?.id!==userId)return;
  const b=document.querySelector('[data-page="notifications"]');if(b)b.innerHTML='<span>♢</span>消息'+(rows.length?' · '+rows.length:'');
 }catch(_){}
}

async function markNotificationRead(id){
 const p=xhProfile();if(!p||!id||xhNotificationBusy.has(id))return;
 const item=xhNotificationRows.find(x=>x.id===id);if(!item||item.read_at)return;
 xhNotificationBusy.add(id);
 const button=document.querySelector('.notification-card button[data-id="'+id+'"]');if(button){button.disabled=true;button.setAttribute('aria-busy','true')}
 try{
  const now=new Date().toISOString();
  const updated=await xhApi('/rest/v1/user_notifications?id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(p.id)+'&read_at=is.null',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({read_at:now})});
  if(!Array.isArray(updated)||!updated.some(x=>x.id===id))throw new Error('通知状态未发生变更，请刷新后重试');
  if(xhProfile()?.id!==p.id)return;
  item.read_at=updated.find(x=>x.id===id).read_at||now;renderNotificationList();await loadNotificationBadge();
 }catch(e){alert('更新通知失败：'+e.message)}
 finally{xhNotificationBusy.delete(id);if(button){button.disabled=false;button.removeAttribute('aria-busy')}}
}
