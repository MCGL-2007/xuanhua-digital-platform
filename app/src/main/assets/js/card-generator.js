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
 function text(ctx,value,x,y,size,color,weight='400'){ctx.fillStyle=color;ctx.font=weight+' '+size+'px "Noto Sans SC", "Arial", sans-serif';ctx.fillText(value,x,y);}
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
 function exportCardPair(front,back,prefix){
  const frontName=prefix+'-front.png',backName=prefix+'-back.png';
  const frontData=front.toDataURL('image/png'),backData=back.toDataURL('image/png');
  if(global.NativeBridge&&typeof global.NativeBridge.saveGeneratedCardPair==='function'){
   global.NativeBridge.saveGeneratedCardPair(frontName,frontData.split(',')[1],backName,backData.split(',')[1]);
   return;
  }
  for(const [data,name] of [[frontData,frontName],[backData,backName]]){
   const a=document.createElement('a');a.href=data;a.download=name;a.click();
  }
 }
 async function generateRepresentativeCard(record){
  if(!record||!record.representative_number||!record.full_name||!record.institution||!record.term_start||!record.term_end)throw new Error('代表证资料不完整，不能生成证件');
  if(record.status!=='active')throw new Error('仅可为当前有效的代表资格生成代表证');
  const [flag,emblem]=await Promise.all([loadImage(FLAG),loadImage(EMBLEM)]);
  const make=(side)=>{
   const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const ctx=canvas.getContext('2d');if(!ctx)throw new Error('当前设备无法创建证件画布');
   if(side==='front'){
    ctx.drawImage(flag,0,0,W,H);ctx.fillStyle='rgba(76,5,20,.38)';ctx.fillRect(0,0,W,H);drawGuilloche(ctx);
    ctx.drawImage(emblem,70,55,105,105);
    text(ctx,'玄华社会主义人民联邦共和国',205,100,34,'#fff2d0','700');
    text(ctx,'Федеративная Народная Социалистическая Республика Сюаньхуа',205,140,17,'#ffe4a5');
    ctx.fillStyle='rgba(255,247,222,.93)';rounded(ctx,65,190,1070,500,20);ctx.fill();
    text(ctx,'代表证',100,255,38,'#7d1b29','700');text(ctx,'УДОСТОВЕРЕНИЕ ПРЕДСТАВИТЕЛЯ',100,290,20,'#7d1b29','600');
    ctx.fillStyle='#e6d9c8';rounded(ctx,100,330,220,280,12);ctx.fill();if(record.portrait_url){try{const p=new Image();p.src=record.portrait_url;}catch(_){}}
    const fields=[['姓名 / Фамилия и имя',record.full_name],['代表证号码 / Номер документа',record.representative_number],['代表机关 / Представительный орган',record.institution],['代表职务 / Должность',record.position||'代表'],['任期 / Срок полномочий',record.term_start+' — '+record.term_end]];
    let y=365;for(const [label,value] of fields){text(ctx,label,365,y,17,'#765943','600');text(ctx,String(value),365,y+34,23,'#382b24','600');y+=62;}
    text(ctx,'总统签发 / Выдано Президентом',100,650,18,'#812331','600');
   }else{
    ctx.fillStyle='#781b2a';ctx.fillRect(0,0,W,H);ctx.drawImage(flag,0,0,W,H);ctx.fillStyle='rgba(78,5,19,.54)';ctx.fillRect(0,0,W,H);drawGuilloche(ctx);
    ctx.fillStyle='rgba(255,247,222,.94)';rounded(ctx,45,45,1110,670,22);ctx.fill();
    ctx.drawImage(flag,45,45,1110,130);ctx.fillStyle='rgba(83,8,22,.4)';ctx.fillRect(45,45,1110,130);
    text(ctx,'代表资格与签发信息 / ПОЛНОМОЧИЯ И ВЫДАЧА',85,235,25,'#7d1b29','700');
    text(ctx,'所属代表机关 / Представительный орган',85,305,18,'#765943','600');text(ctx,String(record.institution),85,345,25,'#392b24','600');
    text(ctx,'任期 / Срок полномочий',85,410,18,'#765943','600');text(ctx,record.term_start+' — '+record.term_end,85,450,24,'#392b24','600');
    text(ctx,'总统签发 / Выдано Президентом',85,535,20,'#7d1b29','700');
    text(ctx,'证件状态以玄华云端代表资格登记为准。',85,625,17,'#765943');text(ctx,'Статус определяется реестром представителей Сюаньхуа.',85,660,16,'#765943');
   }
   return canvas;
  };
  const front=make('front'),back=make('back');
  exportCardPair(front,back,'Xuanhua-Representative-'+record.representative_number);
  return {front,back};
 }
 async function generateCitizenCard(record){
  if(!record||record.status!=='active'||!record.citizen_number)throw new Error('仅可为已签发且有效的公民登记生成证件图片');
  const front=await render(record,'front'),back=await render(record,'back');
  exportCardPair(front,back,'Xuanhua-Citizen-'+record.citizen_number);
  return {front,back};
 }
 global.XHCardRenderer=Object.freeze({generateCitizenCard,generateRepresentativeCard});
})(window);
