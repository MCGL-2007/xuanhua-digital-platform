/* 玄华数字政务平台：按业务域拆分的经典脚本模块。 */
async function pickImportedFile(){let m=current(),a=accounts().find(x=>m&&x.id===m.id);if(!a||!(a.role==='superadmin'||(a.role==='official'&&(a.scope==='all'||a.scope==='files')))){alert('当前账户没有文件导入权限');return}try{const result=await XHPlatform.pickFile();if(result?.ok)onNativeFileImported(true,result.name||'文件')}catch(e){alert('当前平台无法选择文件：'+e.message)}}
async function renderFiles(){
 try{
  let a=await XHPlatform.listImportedFiles(),e=document.getElementById('fileList');
  const total=a.reduce((n,x)=>n+(Number(x.size)||0),0);
  const count=document.getElementById('localFileCount'),bytes=document.getElementById('localFileBytes');
  if(count)count.textContent=a.length;if(bytes)bytes.textContent=formatFileSize(total);
  const q=(document.getElementById('fileSearch')?.value||'').trim().toLowerCase(),sort=document.getElementById('fileSort')?.value||'new';
  a=a.filter(x=>(x.name||'').toLowerCase().includes(q));
  if(sort==='name')a.sort((x,y)=>x.name.localeCompare(y.name,'zh-CN'));
  else if(sort==='size')a.sort((x,y)=>(y.size||0)-(x.size||0));
  else a.reverse();
  e.innerHTML=a.map(x=>'<article class="panel file-card"><div class="file-card-head"><span class="file-type">'+escapeText((x.name.split('.').pop()||'FILE').slice(0,5).toUpperCase())+'</span><div><b>'+escapeText(x.name)+'</b><small>'+escapeText(x.mime)+' · '+formatFileSize(x.size)+'</small></div></div><div class="file-actions"><button class="primary" data-id="'+escapeText(x.id)+'" onclick="openImportedFile(this.dataset.id)">打开 / 分享</button><button class="secondary" data-id="'+escapeText(x.id)+'" onclick="deleteImportedFile(this.dataset.id)">删除</button></div></article>').join('')||'<div class="empty">'+(q?'没有找到匹配文件':'暂无已导入文件')+'</div>';
 }catch(e){document.getElementById('fileList').textContent='文件服务不可用，请重启应用'}
}
async function openImportedFile(id){try{await XHPlatform.openImportedFile(id)}catch(e){alert('无法打开文件：'+e.message)}}
async function deleteImportedFile(id){if(await xhConfirm('确定删除这份本机文件？删除后无法恢复。')){try{await XHPlatform.deleteImportedFile(id);await renderFiles();renderHomeStats()}catch(e){alert('删除文件失败：'+e.message)}}}
function onNativeFileImported(ok,msg){alert(ok?'文件导入成功：'+msg:'导入失败：'+msg);renderFiles();renderHomeStats()}

