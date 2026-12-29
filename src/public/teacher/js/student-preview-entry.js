'use strict';
(function(){
 if(typeof document.getElementById!=='function'||typeof MutationObserver==='undefined')return;
 const grid=document.getElementById('students-grid-container');if(!grid)return;
 let scheduled=false,managed=false;
 const normal=s=>String(s||'').replace(/[\s()（）【】[\]]+/g,'').trim();
 function currentClass(){return window.teacherApp?.config?.className||document.getElementById('class-switch-select')?.value||'';}
 function openPreview(id){
    const cls=currentClass();if(!cls)return;
    const u=new URL('/teacher/student-preview.html',location.origin);u.searchParams.set('className',cls);u.searchParams.set('id',String(id));
    const page=window.open(u.href,'xiwo-pet-student-preview');if(page)page.focus();else window.location.assign(u.href);
 }
 function refresh(){
    scheduled=false;
    for(const row of grid.querySelectorAll('.student-card .info-row')){
      if(row.querySelector('.student-view-entry'))continue;
      const card=row.closest('.student-card'),id=Number(card?.id?.replace('student-card-',''));
      if(!Number.isSafeInteger(id)||id<=0)continue;
      const button=document.createElement('button');button.type='button';button.className='student-view-entry';
      button.textContent='👁 查看';button.title='查看这位学生的宠物页面';button.setAttribute('aria-label','查看'+(card.querySelector('.card-name')?.textContent||'学生')+'宠物页面');
      button.addEventListener('click',e=>{e.stopPropagation();openPreview(id);});button.addEventListener('dblclick',e=>e.stopPropagation());
      const management=row.querySelector('span[onclick*="openSingleStudentModal"]')||row.querySelector('span:last-child');
      if(management)row.insertBefore(button,management);else row.append(button);
    }
    // Direct navigation fallback from a preview opened without an opener.
    const q=new URLSearchParams(location.search),id=Number(q.get('manageStudent'));
    if(!managed&&id>0&&window.teacherApp?.students?.length&&window.teacherApp?.config?.className){
      managed=true;
      if(normal(q.get('className'))===normal(currentClass())&&window.teacherApp.students.some(s=>Number(s.id)===id)){
         history.replaceState(null,'',location.pathname);window.teacherApp.openSingleStudentModal(id);
      }
    }
 }
 const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(refresh);}};
 new MutationObserver(schedule).observe(grid,{childList:true,subtree:true});schedule();
})();
