'use strict';
const crypto=require('crypto');
const {parseMap,validateProgram,simulate}=require('./training-engine');
const REGIONS=[
 {id:'home',title:'小窝出发',icon:'🏡',scene:'sunny_courtyard.png',pet:'starter_fire_fox_1.png',threshold:0,width:7,strips:2,items:1,skill:'顺序与转弯'},
 {id:'forest',title:'迷雾森林',icon:'🌳',scene:'bamboo_hotspring.png',pet:'starter_grass_dino_1.png',threshold:2,width:9,strips:3,items:3,skill:'循环收集'},
 {id:'sakura',title:'樱花谷',icon:'🌸',scene:'sakura_picnic.png',pet:'starter_fire_fox_1.png',threshold:4,width:9,strips:3,items:3,skill:'路线与判断'},
 {id:'ruins',title:'古堡遗迹',icon:'🏯',scene:'starry_treehouse.png',pet:'starter_grass_dino_1.png',threshold:7,width:9,strips:4,items:3,skill:'多段路线'},
 {id:'space',title:'星际之门',icon:'🪐',scene:'cyber_lab.png',pet:'starter_water_penguin_1.png',threshold:10,width:9,strips:4,items:3,skill:'复杂路线与条件'}
];
const PALETTE=['move','right','left','take','repeat','ifWall','ifItem'];
const arrows='>v<^',directions=[[1,0],[0,1],[-1,0],[0,-1]];
function rng(seed){let n=crypto.createHash('sha256').update(String(seed)).digest().readUInt32LE(0)||1;return max=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)%max;};}
const key=(x,y)=>x+','+y;
function generate(regionId,seed){
 const region=REGIONS.find(r=>r.id===regionId);if(!region)throw Error('区域不存在。');
 const next=rng(seed),w=region.width,h=region.strips*2-1,mirror=next(2),flip=next(2);
 const map=Array.from({length:h},()=>Array(w).fill('#')),segments=[];
 let x=mirror?w-1-next(2):next(2),y=flip?h-1:0,sign=mirror?-1:1,dv=flip?-1:1;
 const start={x,y,d:sign===1?0:2},path=[{x,y}];map[y][x]=arrows[start.d];
 function carve(dir,len){
   const [dx,dy]=directions[dir];
   for(let i=0;i<len;i++){x+=dx;y+=dy;map[y][x]='.';path.push({x,y});}
   segments.push({dir,len,x,y});
 }
 for(let i=0;i<region.strips;i++){
   const endpoint=sign===1?w-1-next(2):next(2);
   carve(sign===1?0:2,Math.abs(endpoint-x));
   if(i<region.strips-1){carve(dv===1?1:3,2);sign=-sign;}
 }
 const goal={x,y};map[y][x]='G';
 // Pick actual path endpoints. A small number of turns keeps every generated solution
 // expressible within the existing Scratch engine's 24-block / 128-step bounds.
 const picks=new Set(),choices=segments.slice(0,-1).map((_,i)=>i);
 while(picks.size<region.items&&choices.length){const idx=next(choices.length);picks.add(choices.splice(idx,1)[0]);}
 for(const i of picks){const end=segments[i];map[end.y][end.x]='o';}
 const pathKeys=new Set(path.map(p=>key(p.x,p.y)));
 // Carve a few optional branches, keeping a guaranteed main path.
 for(let i=0;i<region.strips*3;i++){const p=path[next(path.length)],dir=directions[next(4)],nx=p.x+dir[0],ny=p.y+dir[1];if(map[ny]?.[nx]==='#'&&!pathKeys.has(key(nx,ny)))map[ny][nx]='.';}
 const board=parseMap(map.map(row=>row.join('')).join('\n'));
 const reference=[];let facing=start.d;
 segments.forEach((seg,i)=>{
   const diff=(seg.dir-facing+4)%4;if(diff===1)reference.push({op:'right'});if(diff===3)reference.push({op:'left'});if(diff===2)reference.push({op:'right'},{op:'right'});facing=seg.dir;
   if(seg.len===1)reference.push({op:'move'});else reference.push({op:'repeat',count:seg.len,body:[{op:'move'}]});
   if(picks.has(i))reference.push({op:'take'});
 });
 const checked=validateProgram(reference,PALETTE),actual=simulate(board,checked,false);
 if(!actual.reached||actual.count!==board.items.length||actual.bumps||actual.misses||actual.limit)throw Error('地图生成失败，请换一张。');
 return {board,reference:checked,region};
}
function evaluateMap(board,program){
 const verified=validateProgram(program,PALETTE),r=simulate(board,verified,false);
 const passed=r.reached&&r.count===board.items.length&&!r.bumps&&!r.misses&&!r.limit;
 const feedback=passed?'探险成功，饼干全部收集并到达出口！':r.limit?'程序执行次数太多，试试缩短循环。':r.bumps?'有一步撞到了墙，检查转弯或判断。':r.misses?'空格没有饼干，检查「拿」的位置。':!r.reached?'还未到达出口，看看宠物停在哪里。':'已经到出口，但饼干还没收齐。';
 return {passed,feedback,frames:r.frames,count:r.count,reached:r.reached,evidence:[{label:'收齐饼干',ok:r.count===board.items.length},{label:'无碰撞并到达出口',ok:r.reached&&!r.bumps&&!r.misses&&!r.limit}],program:verified};
}
module.exports={REGIONS,PALETTE,generate,evaluateMap};
