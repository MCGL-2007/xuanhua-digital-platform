/* 玄华公民证图片生成器：只读取当前登录账户自己的有效公民登记。 */
(function(global){
 'use strict';
 const W=1200,H=760;
 const FLAG='symbols/national-flag.webp';
 const EMBLEM='symbols/national-emblem.webp';
 const esc=v=>String(v??'').trim();
 function loadImage(src){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('国家标识图样加载失败：'+src));image.src=src;});}
 function rounded(ctx,x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
 function drawGuilloche(ctx){ctx.save();ctx.globalAlpha=.12;ctx.strokeStyle='#f6d98d';ctx.lineWidth=1;for(let y=0;y<H;y+=22){ctx.beginPath();for(let x=0;x<=W;x+=8){const yy=y+Math.sin((x+y)/34)*7;ctx.lineTo(x,yy)}ctx.stroke()}ctx.restore();}
 function text(ctx,value,x,y,size,color,weight='400'){ctx.fillStyle=color;ctx.font=weight+' '+size+'px "Noto Sans SC", "Arial", sans-serif;ctx.fillText(value,x,y);}
 async function render(record,side){
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('当前设备无法创建证件画布');
  const [flag,emblem]=await Promise.all([loadImage(FLAG),loadImage(EMBLEM)]);
  ctx.drawImage(flag,0,0,W,H);ctx.fillStyle='rgba(80,8,22,.55)';ctx.fillRect(0,0,W,H);drawGuilloche(ctx);
  if(side==='front'){
   ctx.fillStyle='rgba(255,248,225,.94)';rounded(ctx,42,42,W-84,H-84,24);ctx.fill();
   ctx.drawImage(flag,42,42,W-84,122);ctx.fillStyle='rgba(75,8,20,.34)';ctx.fillRect(42,42,W-84,122);
   ctx.drawImage(emblem,66,58,86,86);
   text(ctx,'玄华社会主义人民联邦共和国',174,102,32,'#fff5d8','700');
   text(ctx,'Федеративная Народная Социалистическая Республика Сюаньхуа',174,139,17,'#ffe7b0');
   text(ctx,'公民证',78,218,35,'#7c1c2a','700');text(ctx,'УДОСТОВЕРЕНИЕ ГРАЖДАНИНА',78,251,18,'#7c1c2a','600');
   const portrait=record.portrait_url;
   ctx.fillStyle='#e9dfd0';rounded(ctx,78,292,238,300,12);ctx.fill();
   if(portrait){try{const p=await loadImage(portrait);ctx.save();rounded(ctx,78,292,238,300,12);ctx.clip();ctx.drawImage(p,78,292,238,300);ctx.restore();}catch(_){text(ctx,'PHOTO',155,445,24,'#8a7763','700');}}
   else{text(ctx,'PHOTO',155,445,24,'#8a7763','700');}
   const fields=[['姓名 / Фамилия и имя',esc(record.legal_name)],['公民证号码 / Номер документа',esc(record.citizen_number)],['户籍地区 / Регион регистрации',esc(record.region)],['签发日期 / Дата выдачи',record.issued_at?new Date(record.issued_at).toLocaleDateString('zh-CN'):'—'],['状态 / Статус',record.status==='active'?'有效 / Действительно':'暂停或失效 / Недействительно']];
   let y=330;for(const [label,value] of fields){text(ctx,label,362,y,18,'#795d48','600');text(ctx,value||'—',362,y+39,25,'#3c2d25','600');y+=92;}
   text(ctx,'团结 · 人民 · 正义 · 复兴',78,654,20,'#8d1d2b','700');
  }else{
   ctx.fillStyle='rgba(255,248,225,.95)';rounded(ctx,42,42,W-84,H-84,24);ctx.fill();
   ctx.drawImage(flag,42,42,W-84,150);ctx.fillStyle='rgba(75,8,20,.38)';ctx.fillRect(42,42,W-84,150);
   text(ctx,'证件说明 / СВЕДЕНИЯ О ДОКУМЕНТЕ',78,245,25,'#7c1c2a','700');
   text(ctx,'本证件为玄华社会主义人民联邦共和国平台签发的电子公民身份凭证。',78,310,22,'#49372d');
   text(ctx,'Настоящий документ подтверждает гражданский статус в цифровой системе Сюаньхуа.',78,354,18,'#49372d');
   text(ctx,'核验方式 / Проверка документа',78,435,22,'#7c1c2a','700');
   text(ctx,'请通过玄华国家证件核验中心核验。本版本二维码核验接口尚未启用。',78,482,18,'#49372d');
   text(ctx,'Проверяйте документ через государственный центр проверки документов.',78,520,17,'#49372d');
   text(ctx,'证件状态以云端登记为准 / Статус определяется реестром',78,635,18,'#7c1c2a','600');
  }
  return canvas;
 }
 async function generateCitizenCard(record){
  if(!record||record.status!=='active'||!record.citizen_number)throw new Error('仅可为已签发且有效的公民登记生成证件图片');
  const front=await render(record,'front'),back=await render(record,'back');
  const download=(canvas,suffix)=>{const a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download='Xuanhua-Citizen-'+record.citizen_number+'-'+suffix+'.png';a.click();};
  download(front,'front');download(back,'back');
  return {front,back};
 }
 global.XHCardRenderer=Object.freeze({generateCitizenCard});
})(window);
