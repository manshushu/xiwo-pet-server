'use strict';

// Content comes from intended behaviours, not from counting learner blocks or matching one code layout.
const m={op:'move'},r={op:'right'},l={op:'left'},t={op:'take'};
const repeat=(count,...body)=>({op:'repeat',count,body});
const wall=(yes,no)=>({op:'ifWall',yes,no});
const item={op:'ifItem',yes:[t],no:[]};
const dirs=[[1,0],[0,1],[-1,0],[0,-1]];
const arrows='>v<^';
const short=c=>({F:m,R:r,L:l})[c];
function makeMap(route, facing=0, items=[]){
    let x=0,y=0,d=facing;
    const places=[[x,y]];
    for(const c of route){
        if(c==='R')d=(d+1)%4;
        else if(c==='L')d=(d+3)%4;
        else if(c==='F'){x+=dirs[d][0];y+=dirs[d][1];places.push([x,y]);}
        else throw Error('Unknown route');
    }
    if(new Set(places.map(([a,b])=>a+':'+b)).size!==places.length)throw Error('Route crosses itself: '+route);
    const xs=places.map(p=>p[0]),ys=places.map(p=>p[1]),a=Math.min(...xs),b=Math.min(...ys);
    const rows=Array.from({length:Math.max(...ys)-b+1},()=>Array(Math.max(...xs)-a+1).fill('#'));
    for(const [i,[xx,yy]] of places.entries()){
        rows[yy-b][xx-a]=i===0?arrows[facing]:i===places.length-1?(items.includes(i)?'O':'G'):(items.includes(i)?'o':'.');
    }
    return rows.map(s=>s.join('')).join('\n');
}
function repeatMoves(route, collect=false){
    return route.match(/F+|[RL]/g).flatMap(segment=>segment[0]!=='F'?[short(segment)]:segment.length===1?
        (collect?[m,item]:[m]):[repeat(segment.length,...(collect?[m,item]:[m]))]);
}
const routeRows=[
    ['第一面小旗','FFF',1,'把三块「前进」依次接到绿旗下面，停到旗子。'],
    ['右转才能到','FFRFF',1,'先走到路口，再右转到旗子。'],
    ['小路往左拐','FFLFF',1,'这条路要向左拐。看清宠物面朝哪边。'],
    ['弯弯的木桥','FRFFLFFF',2,'过桥要拐两次，别把左转和右转接反。'],
    ['把长路写短','FFFFFRFF',2,'长直路用「重复」，到路口再转弯。'],
    ['折角快递','FFFLFFRFFF',2,'三段路的长度不一样。哪几步可以重复，哪几步只做一次？'],
    ['港口回廊','FFFFRFFRF',3,'把长路和短路拆开写，转两个右弯后停在旗子。'],
    ['修一修短梯','FFLFFRFF',3,'前两段能走通，最后一段少走了一格。运行后修好。','repair'],
    ['修一修弯道','FFFRFFLFFF',3,'第二个弯转反了。找到转错的地方并修好。','repair'],
    ['山路三连弯','FFLFFRFLFFF',4,'三个弯的方向不全相同。尽量用循环缩短直路脚本。']
];
const collectRows=[
    ['看到才拿','FFF',[1,3],[2],2],['别在空格伸手','FFFF',[2,4],[1,3],2],
    ['间隔采集','FFFFF',[1,3,5],[2,3],2],['隔格取货','FFFFF',[2,4],[1,5],2],
    ['转角采一袋','FFRFFF',[1,3,5],[2,4],3],['两段各有空位','FFFLFF',[1,4],[2,3,5],3],
    ['前段密后段稀','FFFFRFF',[1,2,3,6],[2,4,5],3],
    ['左弯花圃','FFFLFFF',[2,3,6],[1,4,5],3],
    ['拐两个弯再收齐','FFLFFRFF',[1,4,6],[2,3,5],4],
    ['三段混合收集','FFRFFLFFF',[2,4,5,7],[1,2,6],4],
    ['码头漏了一格','FFFLFFRFF',[1,4,7],[2,3,5],4,'repair'],
    ['四段采集接力','FFLFFRFFLFF',[1,3,6,8],[2,4,5,7],5]
];
const logicRows=[
    ['右弯位置会变','FFRFF','FRFFF','right',3],
    ['左弯位置会变','FFLFF','FLFFF','left',3],
    ['多走一步就撞墙','FFFRF','FRFF','right',3],
    ['右拐回廊快跑','FRFRF','FFRFRFF','right',3],
    ['左拐回廊快跑','FLFLF','FFLFFLFF','left',3],
    ['左转不是右转','FFLFLF','FLFFLFF','left',3,'repair'],
    ['右转写反了','FRFFRF','FFRFRF','right',3,'repair'],
    ['一边巡逻一边取货','FFRFFF','FRFRFF','right',4,[1,4],[2,3]],
    ['左转巡逻顺手采','FFLFF','FLFLFF','left',4,[1,3],[2,4]],
    ['拐弯之后也要检查','FRFFRFF','FFRFRFFF','right',4,[2,5],[1,3,6]],
    ['左廊小小快递员','FLFFLFF','FFLFLFFF','left',4,[1,4],[2,3,6]],
    ['先走还是先伸手','FFRFFRF','FRFFRFFF','right',4,[2,4],[1,3,6],'repair'],
    ['两张图都收齐','FFLFFLF','FLFFLFFF','left',4,[1,3],[2,4,6]],
    ['U 形邮路','FFFRFFRFFF','FRFFRFFFF','right',5,[1,3,6,8],[2,4,7]],
    ['弯道上的空包裹','FFFLFFLFF','FLFFLFFFF','left',5,[2,4,6],[1,5,7]],
    ['终点前最后一颗','FFFRFFRFRF','FFRFFRFRF','right',5,[3,5,7],[1,3,6]]
];
function missionSpec({series,mission,difficulty,mode}){
    const route=mission.route;
    if(!/^[FRL]{3,30}$/.test(route||''))throw Error('路线模板缺失');
    let reference,starter=[],rule,stop=false;
    const palette=['move','repeat'];
    if(series==='route'){
        palette.push('right','left');
        reference=repeatMoves(route);
        if(mode==='repair'){
            starter=JSON.parse(JSON.stringify(reference));
            if(mission.repair==='turn'){const b=starter.filter(x=>x.op==='left'||x.op==='right')[1];b.op=b.op==='left'?'right':'left';}
            else {const last=starter.at(-1);if(last.op==='repeat')last.count--;else starter.pop();}
        }
        rule=difficulty>=2?'停到旗子；长直路用「重复」。':'按顺序排好动作，停在旗子。';
    }else if(series==='collect'){
        palette.push('take','ifItem');
        if(/[RL]/.test(route))palette.push('left','right');
        reference=repeatMoves(route,true);
        if(mode==='repair')starter=repeatMoves(route,true).slice(0,-1);
        rule='反复前进：脚下有饼干才拿。空格不能伸手。';
    }else if(series==='logic'){
        palette.push('right','left','ifWall');
        const collecting=mission.collect===true, turn=mission.turn==='left'?l:r;
        stop=true;
        if(collecting){
            palette.push('take','ifItem');
            reference=[repeat(8,wall([turn,m,item],[m,item]))];
        }else reference=[repeat(8,wall([turn,m],[m]))];
        if(mode==='repair'){
            if(collecting) starter=[repeat(8,item,wall([turn,m],[m]))];
            else starter=[repeat(8,wall([turn===r?l:r,m],[m]))];
        }
        rule=collecting?'遇墙才转；每次走到新格后，有饼干才拿。':'循环判断，遇墙才转，前进到旗子。';
    }else throw Error('未知关卡系列');
    return {palette,reference,starter,rule,stop};
}
const seed=(series,index,{title,prompt,explanation,map,extraMap,mission,difficulty,mode='build'})=>({
    id:series+'-'+String(index+1).padStart(2,'0'),templateId:series+'-'+String(index+1).padStart(2,'0'),series,mode,title,prompt,explanation,map,extraMap,mission,difficulty,
    points:[0,2,3,4,5,5][difficulty],revision:1,published:true,target:3
});
const missions=[
    ...routeRows.map(([title,route,difficulty,prompt,mode],i)=>seed('route',i,{title,prompt,mode,difficulty,
        map:makeMap(route),extraMap:makeMap(route,i%2?3:1),mission:{route,repair:i===8?'turn':'tail'},
        explanation:difficulty===1?'按走路顺序把积木接好。换了起始方向，左转和右转仍然相对于宠物自己。':'把每段直路放进循环；拐弯只执行一次，写在两段之间。'})),
    ...collectRows.map(([title,route,first,second,difficulty,mode],i)=>seed('collect',i,{title,prompt:mode?
        '程序漏走了最后一段。把漏掉的路补上，只在有饼干的格子里拿，并停到旗子。':'沿路拿齐饼干，停在旗子。换图后，饼干位置会变，空格不要拿。',mode,difficulty,
        map:makeMap(route,0,first),extraMap:makeMap(route,i%2?2:1,second),mission:{route},
        explanation:'先前进，再判断脚下有没有饼干；只有判断为真才执行「拿」。循环让这个检查在每个新格重复。'})),
    ...logicRows.map(([title,route,other,turn,difficulty,first,second,mode],i)=>{
        if(typeof first==='string'){mode=first;first=[];}const collect=!!first?.length;
        const direction=turn==='left'?'左':'右';
        return seed('logic',i,{title,prompt:collect?
            '宠物遇墙就'+direction+'转再走，没墙直接走。经过有饼干的格子顺手拿起，换图也要拿齐。':
            '宠物遇墙就'+direction+'转再走，没墙直接走。用同一段程序走到两张图的旗子。',mode,difficulty,
            map:makeMap(route,0,first),extraMap:makeMap(other,i%2?3:1,second),mission:{route,turn,collect},
            explanation:collect?'先解决路线，再判断脚下；转弯后的格子和直走的格子都不能漏检查。':
                '每一步重新看有没有墙，而不是记住第几步转弯。'});})
];
module.exports={missions,missionSpec};
