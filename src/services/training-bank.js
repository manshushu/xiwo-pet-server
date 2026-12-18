'use strict';

const fs=require('fs');
const path=require('path');
const {randomUUID}=require('crypto');
const {SERIES,MODES,prepare}=require('./training-engine');
const dataStore=require('./data-store');
const {missions}=require('./training-missions');
const legacy=[
    {id:'loop-01',series:'loop',mode:'predict',title:'饼干有几个？',prompt:'每走一格，宠物就拿 1 块饼干。程序结束时，一共拿了几块？',map:'>oooooo',target:3,explanation:'重复 3 次，每次拿 1 块，一共是 3 块。'},
    {id:'loop-02',series:'loop',mode:'repair',points:2,title:'多拿了两块',prompt:'宠物本该拿满 3 块并停在旗子上，但它多拿了。运行一下，找出原因并修好。',map:'>ooOooo',target:3,explanation:'重复 3 次，每次前进再拿 1 块，就刚好停在旗子上。'},
    {id:'loop-04',series:'loop',mode:'repair',points:2,variant:'order',title:'空手起步',prompt:'宠物一出发就伸手，脚下却没有饼干。调整两块积木的顺序，收齐 3 块再到旗子。',map:'>ooO',target:3,explanation:'先走进有饼干的一格，再拿。循环里积木的先后顺序同样会改变结果。'},
    {id:'loop-05',series:'loop',mode:'repair',points:3,variant:'scope',title:'怎么只拿了一块？',prompt:'宠物走到了旗子，却只拿了 1 块。改一改这段程序，让它一路拿齐 4 块。',map:'>oooO',target:4,explanation:'原程序只反复前进，「拿」在循环外，只执行一次。把每次都要做的动作放在循环里。'},
    {id:'loop-03',series:'loop',mode:'build',points:3,title:'沿路收饼干',prompt:'用循环拿 4 块饼干，正好停在旗子上。换个起点朝向，程序也要能用。',map:'>oooO.',extraMap:'#v#\n#o#\n#o#\n#o#\n#O#',target:4,explanation:'把「前进」和「拿 1 个」一起放进循环，换了朝向也不用改写每一步。'},
    {id:'loop-06',series:'loop',mode:'build',points:4,variant:'corner',firstLeg:2,title:'拐角有饼干',prompt:'前两块在这一段，后两块在右转后的路上。拿齐 4 块、停到旗子；换张图也要能用。',map:'>oo#\n##o#\n##O#',extraMap:'##v\n##o\nOoo',target:4,explanation:'转弯只做一次，放在两段循环之间。每段循环各管一段路。'},
    {id:'loop-07',series:'loop',mode:'build',points:5,variant:'corner',firstLeg:3,title:'两段路的饼干派送',prompt:'沿路把 6 块饼干都拿到。看地图决定哪里重复、哪里右转，换图后也要停在旗子上。',map:'>ooo#\n###o#\n###o#\n###O#',extraMap:'oooO\no###\no###\n^###',target:6,explanation:'先数清两段路各有几个格子，再安排两段循环和中间的一次转弯。'},
    {id:'branch-01',series:'branch',mode:'predict',title:'前面有堵墙',prompt:'运行这一段积木，宠物最后朝哪个方向？',map:'>#.\n...',explanation:'前面是墙，所以执行「如果」里的右转，宠物朝下。'},
    {id:'branch-02',series:'branch',mode:'repair',points:2,title:'别撞墙',prompt:'前面有墙就右转，没墙就前进。修好这段程序。',map:'>#.\n...',extraMap:'>..\n...',explanation:'先看条件是否成立，再执行对应分支。有墙才转弯，没墙继续走。'},
    {id:'branch-04',series:'branch',mode:'repair',points:2,variant:'bothTurn',title:'明明没墙，为什么转弯？',prompt:'前面有空路，宠物却转弯了。修好程序：没墙就前进一步，有墙才右转。',map:'>..\n...',extraMap:'>#.\n...',explanation:'有墙时原本就会转弯。需要修的是「否则」这一栏，让没墙时能前进。'},
    {id:'branch-05',series:'branch',mode:'build',points:3,variant:'decision',title:'给宠物写交通规则',prompt:'从绿旗开始搭一段新程序：有墙就右转，没墙就前进一步。平台会换一张图，检查另一种情况。',map:'v..\n#..',extraMap:'..<\n...',explanation:'同一段程序根据眼前的路决定动作，不需要预先知道地图。'},
    {id:'branch-06',series:'branch',mode:'build',points:3,variant:'advance',title:'转完弯，还要走',prompt:'让宠物一定前进一步。有墙时先右转再走；没墙时直接走。两张图都要通过。',map:'>#.\n...',extraMap:'.v.\n...',explanation:'「右转」只在有墙时执行，「前进」两种情况都用得上，也可以放在判断之后。'},
    {id:'branch-03',series:'branch',mode:'build',points:4,title:'换张图也能走',prompt:'让宠物一路避开墙，走到旗子。搭好后会再换一张图检查。',map:'>..G\n###.',extraMap:'>.#\n.G#',explanation:'反复判断前面有没有墙，地图不同也能用同一段程序。'},
    {id:'branch-07',series:'branch',mode:'build',points:5,title:'双拐角巡逻',prompt:'让宠物绕过两处拐角走到旗子。不要把每一次转弯写死，另一张图的拐弯位置变了。',map:'>..#\n##.#\nG..#',extraMap:'###v\n##G.\n##..\n##..',explanation:'让程序在每一步重新看有没有墙，而不是背下一张图的动作顺序。'}
].map(d=>({...d,revision:3,published:d.mode!=='predict',extraMap:d.extraMap||'',target:d.target||3,points:d.points||1}));

const defaults=[...legacy,...missions];
const difficulty=d=>d.difficulty||({2:1,3:2,4:3,5:4}[d.points]||1);
const file=()=>path.join(dataStore.getDataDirectory(),'training-bank.json');
function all() {
    try {
        const rows=JSON.parse(fs.readFileSync(file(),'utf8'));
        if (!Array.isArray(rows)) throw Error('题库格式错误');
        const saved=new Map(rows.map(d=>[d.id,d]));
        return [...defaults.map(seed=>{
            const old=saved.get(seed.id);
            return old && old.revision>=seed.revision ? old : seed;
        }),...rows.filter(d=>!defaults.some(seed=>seed.id===d.id))];
    } catch(e) {
        if (e.code==='ENOENT') return defaults;
        throw e;
    }
}
function clean(input) {
    if (!input || !SERIES.some(s=>s.id===input.series) || !Object.hasOwn(MODES,input.mode)) throw Error('请选择系列和题型。');
    const text=(k,len,required=true)=>{
        const s=typeof input[k]==='string'?input[k].trim():'';
        if ((required&&!s)||s.length>len) throw Error('请补全题目，标题最多 28 字，题干和讲解最多 140 字。');
        return s;
    };
    const d={series:input.series,mode:input.mode,title:text('title',28),prompt:text('prompt',140),
        explanation:text('explanation',140),map:text('map',90),extraMap:text('extraMap',90,false),
        target:input.series==='branch'?3:Number(input.target),points:Number(input.points),
        variant:input.variant||'',firstLeg:input.variant==='corner'?Number(input.firstLeg):null};
    const existing=input.id?get(input.id):null;
    const mission=missions.find(row=>row.id===(input.templateId||input.id)&&row.series===input.series&&row.mode===input.mode);
    if(!Number.isInteger(d.points)||d.points<1||d.points>5) throw Error('首次奖励填写 5 至 25 课堂币。');
    if(existing?.mission && existing.templateId!==mission?.id)throw Error('不支持更换既有关卡的判定模板。');
    if(mission){
        if(input.id&&existing?.templateId!==mission.id)throw Error('不支持在已发布关卡更换判定模板。');
        Object.assign(d,{templateId:mission.id,mission:mission.mission,difficulty:mission.difficulty,target:3});
        return {d,spec:prepare(d)};
    }
    if(!['loop','branch'].includes(d.series))throw Error('请复制现有实操题以保留判定模板。');
    const variants={loop:{repair:['','order','scope'],build:['','corner'],predict:['']},
        branch:{repair:['','bothTurn'],build:['','decision','advance'],predict:['']}};
    if(!variants[d.series][d.mode].includes(d.variant)) throw Error('这个模板不适用于当前题型。');
    if (!Number.isInteger(d.target)||d.target<2||d.target>7) throw Error('目标件数填 2 到 7。');
    // Reject any template that cannot be solved before it can be published.
    return {d,spec:prepare(d)};
}
function get(id) { return all().find(d=>d.id===id); }
function save(input) {
    const {d}=clean(input);
    const entries=all();
    const index=input.id ? entries.findIndex(x=>x.id===input.id) : -1;
    if (input.id && index<0) throw Error('找不到这道题，刷新题库后重试。');
    const old=entries[index];
    if (old && old.revision!==input.revision) throw Error('这道题已更新，刷新题库后重试。');
    const item={...d,id:old?.id||randomUUID(),revision:(old?.revision||0)+1,published:input.published===true};
    const next=old ? entries.map((row,i)=>i===index?item:row) : [...entries,item];
    const temp=file()+'.tmp-'+randomUUID();
    try {
        fs.writeFileSync(temp,JSON.stringify(next,null,2),'utf8');
        fs.renameSync(temp,file());
    } catch(e) {
        try { fs.unlinkSync(temp); } catch {}
        throw e;
    }
    return item;
}
function card(d,spec) {
    const {boards,palette,starter,choices,rule}=spec;
    return {id:d.id,revision:d.revision,title:d.title,prompt:d.prompt,series:d.series,mode:d.mode,points:d.points,difficulty:difficulty(d),
        board:boards[0],palette,starter,rule,transfer:boards.length>1,collecting:d.series==='loop'||d.series==='collect'||d.mission?.collect===true,
        choices:d.mode==='predict'?choices.map(({label})=>({label})):[]};
}
module.exports={all,clean,get,save,card,difficulty};
