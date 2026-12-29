'use strict';
(function(){
 const $=id=>document.getElementById(id),set=(id,val)=>{$(id).textContent=String(val??'');};
 const q=new URLSearchParams(location.search);let id=Number(q.get('id')),className=q.get('className')||'',data=null,seq=0;
 const normal=s=>String(s||'').replace(/[\s()（）【】[\]]+/g,'').trim();
 const cat=(n)=>Array.isArray(window[n])?window[n]:[],find=(n,id)=>cat(n).find(x=>x.id===id);
 const elt=(tag,cls,value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=String(value);return e;};
 const safeNum=(n,min,max)=>Math.max(min,Math.min(max,Number(n)||0));
 function render(d){
  const s=d.student,p=s.pet,g=d.growth,lv=safeNum(p.level,0,10),full=safeNum(p.fullness,0,100);
  const skin=find('SKINS_CATALOG',p.currentSkin)||cat('SKINS_CATALOG')[0]||{},bg=find('BACKGROUNDS_CATALOG',p.currentBackground);
  const petName=skin.stages?.[lv>=7?2:lv>=4?1:0]||skin.name||'宠物伙伴';
  set('preview-name',s.displayName);set('preview-class',d.className+' · 教师预览');set('preview-icon',skin.icon||'🐾');set('preview-coins',p.coins);set('preview-fullness',full+'%');$('preview-fullness-fill').style.width=full+'%';set('preview-level','Lv.'+lv);set('preview-scene',bg?.name||skin.sceneName||'阳光木屋');
  $('preview-bg').style.backgroundImage='url("'+(bg?.bgUrl||skin.sceneBg||'/shared/assets/scenes/sunny_courtyard.png')+'")';
  $('preview-pet').innerHTML=window.PetRenderer.renderSvg(p.currentSkin||'default_cat',p.accessories||[],p.colorHue||0,175,{level:lv,isCracked:p.isCracked,base:p.currentBase||'base_none',floater:p.currentFloater||'floater_none',aura:p.currentAura||'aura_none',palette:p.currentPalette||'palette_original',themeSkin:p.currentThemeSkin||null});
  $('preview-decor').innerHTML=window.PetRenderer.renderYardDecorHtml?.(p.yardDecor||{})||'';
  set('preview-pet-name',petName+' · Lv.'+lv);
  const threshold=lv===0?30:lv===10?0:lv*100;set('preview-exp',lv===10?'已满级':p.exp+' / '+threshold+' 经验 · 还差 '+Math.max(0,threshold-p.exp)+' 点升级');$('preview-exp-fill').style.width=(threshold?Math.min(100,p.exp/threshold*100):100)+'%';
  $('preview-previous').disabled=d.previousId==null;$('preview-next').disabled=d.nextId==null;
  $('preview-stage').hidden=false;$('preview-actions').hidden=false;$('preview-error').hidden=true;
  set('preview-banner',s.status==='frozen'?'👁 教师查看模式 · 该学生账号已暂停':'👁 教师查看模式 · 当前学生的宠物小窝');
  document.title=s.displayName+' · 教师查看';
 }
 async function load(next){
  const turn=++seq;id=next;data=null;$('preview-modal').classList.remove('active');$('preview-stage').hidden=true;$('preview-actions').hidden=true;$('preview-error').hidden=false;set('preview-error','正在读取学生档案...');$('preview-previous').disabled=true;$('preview-next').disabled=true;
  try{const u=new URL('/api/teacher/student-preview',location.origin);u.searchParams.set('className',className);u.searchParams.set('id',String(id));const res=await fetch(u,{cache:'no-store',credentials:'same-origin'});const d=await res.json();if(turn!==seq)return;if(!res.ok||!d.success)throw Error(d.message||'无法查看学生');
   if(normal(d.className)!==normal(className))throw Error('班级已切换，请返回班级大屏');
   data=d;render(d);q.set('id',String(id));history.replaceState(null,'',location.pathname+'?'+q.toString());
  }catch(e){if(turn===seq){data=null;set('preview-name','无法查看学生');set('preview-class','');set('preview-coins','—');set('preview-fullness','—');set('preview-level','—');$('preview-fullness-fill').style.width='0%';$('preview-pet').replaceChildren();$('preview-decor').replaceChildren();set('preview-error',e.message||'加载失败');}}
 }
 function modal(title){set('preview-modal-title',title);const body=$('preview-modal-body');body.replaceChildren();$('preview-modal').classList.add('active');return body;}
 function showGrowth(){if(!data)return;const g=data.growth,b=modal('📜 '+data.student.displayName+' · 成长史');b.append(elt('div','growth-sub',g.semester));const stats=elt('div','preview-stats');for(const [n,label] of [[g.homeworkDays,'作业获奖日'],[g.trainingCount,'关挑战'],[g.level,'当前等级']]){const card=elt('div','growth-stat');card.append(elt('b','',n),elt('span','growth-sub',label));stats.append(card);}b.append(stats);const list=elt('div','growth-timeline'),icons={adopt:'🥚',homework:'🏆',training:'🧩',evolution:'⭐',current:'⭐'};for(const e of g.events||[]){const card=elt('div','growth-event'),desc=elt('div','');desc.append(elt('b','',e.title),elt('p','growth-sub',e.detail));card.append(elt('span','event-icon',icons[e.kind]||'🌱'),desc,elt('time','',e.date||'当前'));list.append(card);}if(!list.children.length)list.append(elt('div','growth-empty','暂无成长记录'));b.append(list);}
 const groups=[
 ['物种','unlockedSkins','SKINS_CATALOG','currentSkin'],['饰品','unlockedAccessories','ACCESSORIES_CATALOG','accessories'],['背景','unlockedBackgrounds','BACKGROUNDS_CATALOG','currentBackground'],['边框','unlockedFrames','FRAMES_CATALOG','currentFrame'],['称号','unlockedTitles','TITLES_CATALOG','currentTitle'],['底座','unlockedBases','BASES_CATALOG','currentBase'],['随从','unlockedFloaters','FLOATERS_CATALOG','currentFloater'],['光效','unlockedAuras','AURAS_CATALOG','currentAura'],['涂装','unlockedPalettes','PALETTES_CATALOG','currentPalette'],['主题皮肤','unlockedThemeSkins','THEME_SKINS_CATALOG','currentThemeSkin'],['庭院摆件','unlockedYardDecor','YARD_DECOR_CATALOG','yardDecor']];
 function showCollection(){if(!data)return;const p=data.student.pet,b=modal('🎨 '+data.student.displayName+' · 装扮收藏');for(const [label,key,catalog,equipped] of groups){const items=p[key]||[];if(!items.length)continue;b.append(elt('div','preview-category',label+'（'+items.length+'）'));const grid=elt('div','preview-collection-grid'),current=Array.isArray(p[equipped])?p[equipped]:typeof p[equipped]==='object'&&p[equipped]?Object.values(p[equipped]):[p[equipped]];for(const x of items){const c=find(catalog,x);grid.append(elt('span','preview-chip'+(current.includes(x)?' equipped':''),(c?.icon||'')+' '+(c?.name||x)+(current.includes(x)?' · 已装备':'')));}b.append(grid);}}
 function showDex(){if(!data)return;const p=data.student.pet,b=modal('🏆 '+data.student.displayName+' · 图鉴'),list=p.dex||[];if(!list.length){b.append(elt('div','growth-empty','尚未收录满级宠物。'));return;}const grid=elt('div','preview-collection-grid');for(const x of list){const item=find('SKINS_CATALOG',x.skinId);grid.append(elt('div','preview-chip',(item?.icon||'🐾')+' '+(item?.name||x.skinId)+' · 第'+x.generation+'代 · Lv.'+x.level));}b.append(grid);}
 function sameOpener(){try{return window.opener&&!window.opener.closed&&window.opener.location.origin===location.origin&&window.opener.teacherApp;}catch(_){return null;}}
 function back(manage=false){const origin=sameOpener();if(origin&&(!manage||normal(origin.config?.className)===normal(className))){if(manage)origin.openSingleStudentModal(id);window.opener.focus();window.close();return;}const url=new URL('/teacher/',location.origin);if(manage){url.searchParams.set('manageStudent',String(id));url.searchParams.set('className',className);}location.assign(url.href);}
 $('preview-back').addEventListener('click',()=>back());$('preview-manage').addEventListener('click',()=>{if(data)back(true);});
 $('preview-previous').addEventListener('click',()=>{if(data?.previousId!=null)load(data.previousId);});$('preview-next').addEventListener('click',()=>{if(data?.nextId!=null)load(data.nextId);});
 $('preview-growth').addEventListener('click',showGrowth);$('preview-collection').addEventListener('click',showCollection);$('preview-dex').addEventListener('click',showDex);
 $('preview-modal-close').addEventListener('click',()=>$('preview-modal').classList.remove('active'));$('preview-modal').addEventListener('click',e=>{if(e.target===$('preview-modal'))$('preview-modal').classList.remove('active');});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')$('preview-modal').classList.remove('active');});
 load(id);
})();
