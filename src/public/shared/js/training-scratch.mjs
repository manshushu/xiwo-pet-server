import * as Scratch from '../vendor/scratch-blocks-2.2.21/main.mjs';

Scratch.ScratchMsgs.setLocale('zh-cn');
Scratch.defineBlocksWithJsonArray([
    {type:'pet_move',message0:'前进 1 格',extensions:['colours_motion','shape_statement']},
    {type:'pet_take',message0:'拿 1 个',extensions:['colours_looks','shape_statement']},
    {type:'pet_right',message0:'右转 90°',extensions:['colours_motion','shape_statement']},
    {type:'pet_left',message0:'左转 90°',extensions:['colours_motion','shape_statement']},
    {type:'pet_item',message0:'脚下有饼干？',extensions:['colours_sensing','output_boolean']},
    {type:'pet_wall',message0:'前面有墙？',extensions:['colours_sensing','output_boolean']}
]);

const media='/shared/vendor/scratch-blocks-2.2.21/media/';
function newTheme(){
    const colours={
        motion:['#4C97FF','#4280D7','#3373CC'], looks:['#9966FF','#855CD6','#774DCB'],
        events:['#FFBF00','#E6AC00','#CC9900'], event:['#FFBF00','#E6AC00','#CC9900'],
        control:['#FFAB19','#EC9C13','#CF8B17'], sensing:['#5CB1D6','#47A8D1','#2E8EB8'],
        textField:['#FFFFFF','#FFFFFF','#BAC7DA'], operators:['#59C059','#46A646','#389438'],
        data:['#FF8C1A','#EC7D10','#CF700D'], sounds:['#CF63CF','#C94FC9','#BD42BD'],
        more:['#FF6680','#F55069','#CC4D63']
    };
    const blockStyles=Object.fromEntries(Object.entries(colours).map(([k,[colourPrimary,colourSecondary,colourTertiary]])=>[k,{colourPrimary,colourSecondary,colourTertiary,colourQuaternary:colourTertiary}]));
    return Scratch.Theme.defineTheme('xiwo-scratch',{blockStyles,componentStyles:{workspaceBackgroundColour:'#fffdf8',flyoutBackgroundColour:'#f3ede0'}});
}
const hat='event_whenflagclicked';
const simple={move:'pet_move',take:'pet_take',right:'pet_right',left:'pet_left'};
const shadow=(n)=>({type:'math_whole_number',fields:{NUM:n}});
const sensors={ifWall:'pet_wall',ifItem:'pet_item'};
function state(blocks){
    let next;
    for(const b of [...blocks].reverse()){
        let node;
        if(b.op==='repeat')node={type:'control_repeat',inputs:{TIMES:{shadow:shadow(b.count)}}};
        else if(sensors[b.op])node={type:'control_if_else',inputs:{CONDITION:{block:{type:sensors[b.op]}}}};
        else node={type:simple[b.op]};
        if(b.body?.length)node.inputs.SUBSTACK={block:state(b.body)};
        if(b.yes?.length)node.inputs.SUBSTACK={block:state(b.yes)};
        if(b.no?.length)node.inputs.SUBSTACK2={block:state(b.no)};
        if(next)node.next={block:next};
        next=node;
    }
    return next;
}
const entry=(op)=>{
    if(op==='condition')return {kind:'block',type:'control_if_else'};
    return {kind:'block',...state([op==='repeat'?{op,count:3}:{op}])};
};
function readChain(block, depth=0){
    if(depth>3)throw Error('积木最多嵌套三层。');
    const out=[];
    for(let b=block;b;b=b.getNextBlock()){
        const model=Object.keys(simple).find(k=>simple[k]===b.type);
        if(model)out.push({op:model});
        else if(b.type==='control_repeat'){
            const num=b.getInputTargetBlock('TIMES');
            const count=Number(num?.getFieldValue('NUM'));
            if(!Number.isInteger(count)||count<1||count>8)throw Error('重复次数填 1 到 8。');
            out.push({op:'repeat',count,body:readChain(b.getInputTargetBlock('SUBSTACK'),depth+1)});
        }else if(b.type==='control_if_else'){
            const type=b.getInputTargetBlock('CONDITION')?.type;
            const op=Object.keys(sensors).find(k=>sensors[k]===type);
            if(!op)throw Error('把本关提供的蓝色感应积木拖进六边形条件槽。');
            out.push({op,yes:readChain(b.getInputTargetBlock('SUBSTACK'),depth+1),no:readChain(b.getInputTargetBlock('SUBSTACK2'),depth+1)});
        }else throw Error('请使用本关左侧提供的积木。');
    }
    return out;
}
export function mount(container,q,{onChange=()=>{},program,readOnly=false,draftKey,allowReset=true}={}){
    const palette=q.palette||Object.keys(simple).concat('repeat','ifWall','ifItem');
    const contents=palette.filter(op=>!sensors[op]).map(entry);
    if(palette.some(op=>sensors[op]))contents.push(entry('condition'));
    for(const op of palette.filter(op=>sensors[op]))contents.push({kind:'block',type:sensors[op]});
    const w=Scratch.inject(container,{
        media,sounds:false,readOnly,theme:newTheme(),
        toolbox:readOnly?undefined:{kind:'flyoutToolbox',contents},
        scrollbars:true,trashcan:!readOnly,maxBlocks:45,zoom:{controls:false,wheel:false,startScale:0.86}
    });
    const slot=draftKey?'xiwo-training-scratch:'+draftKey:null;
    let saved;
    if(slot){try{saved=JSON.parse(sessionStorage.getItem(slot)||'null');}catch{}}
    const install=()=>{
        const starter=state(program||q.starter||[]);
        const flyoutWidth=w.getFlyout()?.getWidth()||0;
        const config={type:hat,x:Math.ceil(flyoutWidth/w.scale)+22,y:25};
        if(starter)config.next={block:starter};
        Scratch.serialization.blocks.append(config,w);
    };
    if(saved){try{Scratch.serialization.workspaces.load(saved,w);}catch{w.clear();install();}}
    else install();
    const pin=()=>{for(const b of w.getTopBlocks(false))if(b.type===hat){b.setDeletable(false);b.setMovable(false);}};
    pin();
    w.addChangeListener(e=>{
        if(!e.isUiEvent){
            if(slot){try{sessionStorage.setItem(slot,JSON.stringify(Scratch.serialization.workspaces.save(w)));}catch{}}
            onChange();
        }
    });
    const resize=new ResizeObserver(()=>Scratch.svgResize(w));resize.observe(container);
    return {
        compile(){
            const roots=w.getTopBlocks(false), seed=roots.find(b=>b.type===hat);
            if(!seed?.getNextBlock())throw Error('把积木接到绿旗下面。');
            if(roots.length!==1)throw Error('还有积木没接上，接好或拖回左边回收。');
            return readChain(seed.getNextBlock());
        },
        reset(){if(!allowReset)return;w.clear();install();pin();},
        dispose(){resize.disconnect();w.dispose();}
    };
}
