export function renderPet(host,p,size=120){
    try{host.innerHTML=window.PetRenderer.renderSvg(p.currentSkin||'default_cat',p.accessories||[],Number(p.colorHue)||0,size,{level:p.level||0,isCracked:p.isCracked,base:p.currentBase,floater:p.currentFloater,aura:p.currentAura,palette:p.currentPalette,themeSkin:p.currentThemeSkin});}
    catch(_){host.textContent='🐾';}
}
const blobData=b=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(b);});
export async function stagePet(stage,pet){
    const host=document.createElement('div');renderPet(host,pet,110);
    const target=stage.querySelector('.stage-sprite');if(!target)return;
    const img=host.querySelector('img'),svg=host.querySelector('svg');
    if(img&&!svg){const u=new URL(img.src,location.href);if(u.origin===location.origin)target.setAttribute('href',u.href);return;}
    if(!svg)return;
    const copy=svg.cloneNode(true);copy.setAttribute('xmlns','http://www.w3.org/2000/svg');
    for(const node of copy.querySelectorAll('image')){
        const href=node.getAttribute('href')||node.getAttributeNS('http://www.w3.org/1999/xlink','href');if(!href||href.startsWith('data:'))continue;
        const u=new URL(href,location.href);if(u.origin!==location.origin)return;
        const r=await fetch(u);if(!r.ok)return;const data=await blobData(await r.blob());node.setAttribute('href',data);node.setAttributeNS('http://www.w3.org/1999/xlink','xlink:href',data);
    }
    target.setAttribute('href','data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(copy)));
}
