'use strict';
(function(){
  const app=window.studentApp;if(!app)return;
  const byId=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
  const icons={adopt:'🥚',homework:'🏆',training:'🧩',evolution:'⭐',current:'⭐'};
  let snapshot=null,request=0;
  function tab(which){
    const a=byId('growth-tab'),b=byId('growth-logs-tab');
    a.classList.toggle('active',which==='growth');b.classList.toggle('active',which==='logs');
    a.setAttribute('aria-selected',String(which==='growth'));b.setAttribute('aria-selected',String(which==='logs'));
    byId('growth-panel').hidden=which!=='growth';byId('growth-logs-panel').hidden=which!=='logs';
  }
  function render(data){
    const pet=app.student?.pet||{};
    const skin=typeof app.getSkinConfig==='function'?app.getSkinConfig(pet.currentSkin||'default_cat'):null;
    const petName=String(skin?.name||'我的宠物');const pct=data.needed?Math.min(100,100*data.exp/data.needed):100;
    const subtitle=data.days?'陪伴学习第 '+data.days+' 天':'本学期成长记录';
    const stage=data.level===10?'已达到满级':data.level===0?'还差 '+Math.max(0,data.needed-data.exp)+' 经验孵化':'距离下一等级 '+Math.max(0,data.needed-data.exp)+' 经验';
    const events=data.events||[];
    byId('growth-semester').textContent=data.semester;
    byId('growth-panel').innerHTML='<div class="growth-layout"><div><div class="growth-profile"><div id="growth-pet" class="pet-rig"></div><h3>'+esc(petName)+' · Lv.'+data.level+'</h3><span class="growth-chip">'+esc(subtitle)+'</span><div class="growth-track"><span style="width:'+pct+'%"></span></div><div class="growth-sub">'+esc(stage)+'</div></div><div class="growth-stats"><div class="growth-stat"><b>'+data.homeworkDays+'</b><span class="growth-sub">作业获奖日</span></div><div class="growth-stat"><b>'+data.trainingCount+'</b><span class="growth-sub">关挑战</span></div><div class="growth-stat"><b>'+data.level+'</b><span class="growth-sub">当前等级</span></div></div></div><div><div class="growth-heading">我的成长里程碑</div><div class="growth-timeline">'+(events.length?events.map(e=>'<div class="growth-event"><span class="event-icon">'+(icons[e.kind]||'🌱')+'</span><div><b>'+esc(e.title)+'</b><p class="growth-sub">'+esc(e.detail)+'</p></div><time>'+esc(e.date?e.date.slice(5).replace('-','月')+'日':'当前')+'</time></div>').join(''):'<div class="growth-empty">还没有成长记录。完成学习任务，开启你的成长旅程！</div>')+'</div><p class="growth-notice">依据已保留的课堂记录统计；同日作业奖励合计一次。</p></div></div><div class="growth-footer"><button id="growth-export" class="btn-dock">🖼️ 生成学期成长卡</button></div>';
    try{byId('growth-pet').innerHTML=window.PetRenderer.renderSvg(pet.currentSkin||'default_cat',pet.accessories||[],pet.colorHue||0,140,{level:data.level,isCracked:Boolean(pet.isCracked)});}catch(_){byId('growth-pet').textContent='🐾';}
    const logs=data.logs||[];
    byId('student-logs-list').innerHTML=logs.length?logs.map(l=>'<div class="growth-event"><span style="flex:1;font-size:13px;font-weight:600">'+esc(l.detail)+'</span><time>'+esc(l.date+' '+l.time)+'</time></div>').join(''):'<div class="growth-empty">暂无足迹记录</div>';
    byId('growth-export').addEventListener('click',()=>exportCard(data,petName));
  }
  async function open(){
    const generation=++request;snapshot=null;app.openModal('modal-logs');tab('growth');
    byId('growth-semester').textContent='';byId('growth-panel').innerHTML='<div class="growth-empty">正在获取成长足迹...</div>';
    byId('student-logs-list').innerHTML='<div class="growth-empty">正在获取记录...</div>';
    try{const res=await fetch('/api/student/growth-history',{cache:'no-store'}),data=await res.json();
      if(generation!==request)return;
      if(!res.ok||!data.success)throw new Error(data.message||'暂时无法加载');
      snapshot=data;render(data);
    }catch(e){if(generation===request){byId('growth-panel').innerHTML='<div class="growth-empty">'+esc(e.message||'加载失败，请稍后重试')+'</div>';byId('student-logs-list').innerHTML='<div class="growth-empty">暂时无法加载</div>';}}
  }
  const blobData=b=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(b);});
  async function petImage(){
    const svg=byId('growth-pet')?.querySelector('svg');if(!svg)return null;
    const copy=svg.cloneNode(true);copy.setAttribute('xmlns','http://www.w3.org/2000/svg');
    for(const img of copy.querySelectorAll('image')){
      const href=img.getAttribute('href')||img.getAttributeNS('http://www.w3.org/1999/xlink','href');if(!href||href.startsWith('data:'))continue;
      const url=new URL(href,location.href);if(url.origin!==location.origin)throw new Error('外部资源未导出');
      const response=await fetch(url);if(!response.ok)throw new Error('宠物素材不可用');
      const data=await blobData(await response.blob());img.setAttribute('href',data);img.setAttributeNS('http://www.w3.org/1999/xlink','xlink:href',data);
    }
    const uri=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml;charset=utf-8'}));
    try{return await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=uri;});}finally{URL.revokeObjectURL(uri);}
  }
  async function exportCard(data,petName){
    const button=byId('growth-export');if(!button||button.disabled||snapshot!==data)return;button.disabled=true;
    try{
      let image=null;try{image=await petImage();}catch(_){}
      if(snapshot!==data)return;
      const c=document.createElement('canvas');c.width=1200;c.height=760;const ctx=c.getContext('2d');
      const box=(x,y,w,h,r,fill)=>{ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();};
      const txt=(s,x,y,size,fill='#2C3531',bold=false,max=1000)=>{ctx.font=(bold?'700 ':'500 ')+size+'px "Microsoft YaHei",sans-serif';ctx.fillStyle=fill;ctx.fillText(String(s),x,y,max);};
      box(0,0,1200,760,0,'#FAF6EE');box(40,40,1120,680,32,'#FFFFFF');box(65,145,340,455,24,'#FFFBEB');
      txt('我的学期成长卡',80,108,40,'#228B5E',true);txt(data.semester,820,105,23,'#64706A',true,305);
      if(image)ctx.drawImage(image,115,185,240,240);else txt('🐾',166,350,110,'#34B37E',true);
      txt(petName+' · Lv.'+data.level,95,475,27,'#2C3531',true,280);
      if(data.days)txt('陪伴学习第 '+data.days+' 天',95,522,22,'#64706A',false,280);
      const metrics=[[data.homeworkDays,'作业获奖日'],[data.trainingCount,'关挑战'],[data.level,'当前等级']];
      metrics.forEach(([v,l],i)=>{const x=435+i*229;box(x,145,212,120,18,'#ECFDF5');txt(v,x+22,200,37,'#228B5E',true);txt(l,x+22,240,20,'#64706A');});
      txt('成长里程碑',435,317,28,'#2C3531',true);
      const events=(data.events||[]).filter(e=>e.date).slice(0,4);
      if(!events.length)txt('新的成长故事等你写下。',435,380,24,'#64706A');
      events.forEach((e,i)=>{const y=335+i*65;box(435,y,670,58,14,'#F3EDE0');txt(icons[e.kind]||'🌱',450,y+37,25);txt(e.title,495,y+35,21,'#2C3531',true,485);txt(e.date.slice(5),1017,y+35,17,'#64706A');});
      txt('我的萌宠小窝 · '+String(app.config?.className||''),80,670,22,'#64706A',false,540);txt('记录真实学习与成长',870,670,20,'#228B5E');
      const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(!blob)throw new Error('导出失败');
      const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='我的学期成长卡.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){alert('成长卡生成失败，请重试。');}finally{button.disabled=false;}
  }
  app.openLogsModal=open;
  byId('growth-tab').addEventListener('click',()=>tab('growth'));
  byId('growth-logs-tab').addEventListener('click',()=>tab('logs'));
})();
