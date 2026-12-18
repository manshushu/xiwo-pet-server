'use strict';

const {missionSpec}=require('./training-missions');
const labels = { move: '前进 1 格', take: '拿 1 个', right: '右转 90°', left:'左转 90°', ifItem:'如果脚下有饼干', repeat: '重复', ifWall: '如果前面有墙' };
const arrows = '>v<^';
const steps = [[1,0],[0,1],[-1,0],[0,-1]];

function parseMap(value) {
    const rows = typeof value === 'string' ? value.trim().split(/\r?\n/).map(s => s.trim()) : [];
    if (!rows.length || rows.length > 7 || !rows[0].length || rows[0].length > 9 ||
        rows.some(row => row.length !== rows[0].length || !/^[.oOG#>v<^]+$/.test(row))) {
        throw Error('地图要等宽，最多 9 列、7 行，且只能使用说明里的符号。');
    }
    const starts = [], goals = [], items = [];
    rows.forEach((row,y) => [...row].forEach((v,x) => {
        if (arrows.includes(v)) starts.push({ x, y, d: arrows.indexOf(v) });
        if (v === 'G' || v === 'O') goals.push({ x, y });
        if (v === 'o' || v === 'O') items.push(y*9+x);
    }));
    if (starts.length !== 1 || goals.length > 1) throw Error('地图必须有 1 个起点，终点最多 1 个。');
    return { rows, start: starts[0], goal: goals[0] || null, items };
}

function validateProgram(program, palette) {
    let size = 0;
    function walk(blocks, depth) {
        if (!Array.isArray(blocks) || depth > 3) throw Error('积木最多嵌套三层。');
        return blocks.map(b => {
            if (++size > 24 || !b || typeof b !== 'object' || !palette.includes(b.op)) throw Error('使用本关给出的积木，最多 24 个。');
            if (b.op === 'repeat') {
                if (!Number.isInteger(b.count) || b.count < 1 || b.count > 8) throw Error('重复次数填 1 到 8。');
                if (!b.body?.length) throw Error('给「重复」放至少一块积木。');
                return { op: b.op, count: b.count, body: walk(b.body,depth+1) };
            }
            if (b.op === 'ifWall' || b.op === 'ifItem') {
                if (!b.yes?.length && !b.no?.length) throw Error('给「如果」或「否则」放至少一块积木。');
                return { op: b.op, yes: walk(b.yes,depth+1), no: walk(b.no,depth+1) };
            }
            return { op: b.op };
        });
    }
    if (!program?.length) throw Error('先放一块积木。');
    return walk(program,0);
}

function simulate(board, program, stopAtGoal = false) {
    const s = { ...board.start, count:0, bumps:0, misses:0, loop:false, loopItems:0, yes:false, no:false, itemYes:false, itemNo:false, itemLoopYes:false, itemLoopNo:false, wallLoopYes:false, wallLoopNo:false, movedRepeated:0, limit:false };
    const items = new Set(board.items), frames = [], goal = board.goal;
    const atGoal = () => !!goal && s.x === goal.x && s.y === goal.y;
    const snapshot = (action) => frames.push({ x:s.x, y:s.y, d:s.d, count:s.count, items:[...items], action });
    let tick = 0;
    const next = () => [s.x + steps[s.d][0], s.y + steps[s.d][1]];
    const blocked = ([x,y]) => !board.rows[y]?.[x] || board.rows[y][x] === '#';
    function execute(blocks, repeated = false) {
        for (const b of blocks) {
            if (stopAtGoal && atGoal() && !(['take','ifItem'].includes(b.op)&&items.has(s.y*9+s.x))) return;
            if (++tick > 128) { s.limit = true; return; }
            const n = next();
            if (b.op === 'move') {
                if (blocked(n)) { s.bumps++; snapshot('撞到墙，没前进'); }
                else { [s.x,s.y] = n; if(repeated)s.movedRepeated++; snapshot(labels.move); }
            } else if (b.op === 'right') { s.d = (s.d+1)%4; snapshot(labels.right); }
            else if (b.op === 'left') { s.d = (s.d+3)%4; snapshot(labels.left); }
            else if (b.op === 'take') {
                if (items.delete(s.y*9+s.x)) { s.count++; if(repeated)s.loopItems++; snapshot(labels.take); }
                else { s.misses++; snapshot('这里没有可拿的东西'); }
            } else if (b.op === 'repeat') {
                s.loop ||= b.count > 1;
                for (let i=0; i<b.count && !s.limit && !(stopAtGoal && atGoal()); i++) execute(b.body,repeated||b.count>1);
            } else if (b.op === 'ifItem') {
                const present = items.has(s.y*9+s.x); s[present?'itemYes':'itemNo']=true; if(repeated)s[present?'itemLoopYes':'itemLoopNo']=true;
                snapshot(present?'脚下有饼干，走「如果」':'脚下没有饼干，走「否则」');
                execute(present ? b.yes : b.no,repeated);
            } else {
                const wall = blocked(n); s[wall ? 'yes' : 'no'] = true; if(repeated)s[wall?'wallLoopYes':'wallLoopNo']=true;
                snapshot(wall ? '前面有墙，走「如果」' : '前面没墙，走「否则」');
                execute(wall ? b.yes : b.no,repeated);
            }
            if (s.limit) return;
        }
    }
    snapshot('起点'); execute(program);
    return { ...s, reached:atGoal(), frames };
}

const move={op:'move'}, take={op:'take'}, right={op:'right'};
const repeat=(count,body)=>({op:'repeat',count,body});
const cond=(yes,no)=>({op:'ifWall',yes,no});
const SERIES = [
    { id:'loop', title:'饼干工坊', icon:'🍪', skill:'循环',scene:'cloud_bakery.png',pet:'starter_fire_fox_1.png' },
    { id:'branch', title:'迷宫巡逻', icon:'🧭', skill:'有墙／没墙',scene:'bamboo_hotspring.png',pet:'starter_grass_dino_1.png' },
    { id:'route', title:'邮差小路', icon:'📮', skill:'顺序、左右转',scene:'sunny_courtyard.png',pet:'starter_grass_dino_1.png' },
    { id:'collect', title:'饼干搜寻', icon:'🧺', skill:'循环、按需收集',scene:'cloud_bakery.png',pet:'starter_fire_fox_1.png' },
    { id:'logic', title:'机动探险', icon:'⛰️', skill:'会转弯、会收集',scene:'bamboo_hotspring.png',pet:'starter_grass_dino_1.png' }
];
const MODES = { predict:'猜结果', repair:'调试作品', build:'创作挑战' };
const directions = ['向右','向下','向左','向上'];

function prepare(d) {
    const { series, mode, map, extraMap, target, variant, firstLeg } = d;
    if(d.mission)return prepareMission(d);
    const boards = [parseMap(map)];
    // 两种地图必须都跑通；第二张不会下发给学生。
    if (mode === 'build' || (series === 'branch' && mode === 'repair')) {
        boards.push(parseMap(extraMap));
        if (boards[0].rows.join() === boards[1].rows.join()) throw Error('请给换图测试换一个布局。');
    }
    let palette, reference, choices=[], starter=[], stop=false, rule;
    if (series === 'loop') {
        if (mode === 'predict' && (boards[0].items.length < target || target < 2)) throw Error('预测题地图物品不足，目标件数至少为 2。');
        palette=['move','take','repeat']; reference=[repeat(target,[move,take])];
        if(variant==='corner'){
            if(mode!=='build'||!Number.isInteger(firstLeg)||firstLeg<2||target-firstLeg<2) throw Error('拐角任务的两段路各至少收 2 件。');
            palette.push('right');
            reference=[repeat(firstLeg,[move,take]),right,repeat(target-firstLeg,[move,take])];
        }
        if (mode === 'predict') {
            starter=reference; choices=[target+1,target-1,target].map(n=>({label:n+' 个',value:n}));
            rule='算出程序结束时拿了几个。';
        } else if (mode === 'repair') {
            starter=variant==='order'?[repeat(target,[take,move])]:variant==='scope'?[repeat(target,[move]),take]:[repeat(Math.min(8,target+2),[move,take])];
            rule='先运行找到问题，再把程序改对。';
        } else rule='用「重复」搭一段程序，换地图也要跑对。';
    } else {
        palette=['move','right','repeat','ifWall']; reference=[cond([right],[move])];
        if (mode === 'predict') {
            starter=reference; choices=directions.map((label,value)=>({label,value}));
            rule='看清墙在哪，猜宠物最后朝哪边。';
        } else if (mode === 'repair') {
            starter=variant==='bothTurn'?[cond([right],[right])]:[cond([move],[right])];
            rule='分别给「有墙」和「没墙」安排动作。';
        } else {
            if(variant==='decision'||variant==='advance'){
                if(variant==='advance')reference=[cond([right],[]),move];
                rule='给有墙和没墙的两种情况安排动作。';
            }else{
                reference=[repeat(8,reference)]; stop=true;
                rule='用「如果…否则…」避开墙，走到旗子。换地图也要成功。';
            }
            if (stop && boards.some(b=>!b.goal)) throw Error('搭程序的迷宫每张都要有一面旗子 G。');
        }
    }
    const expected=boards.map(b=>simulate(b,reference,stop));
    if (series==='branch' && boards.length>1 &&
        (!expected.some(r=>r.yes) || !expected.some(r=>r.no))) throw Error('两张图合起来必须用到「有墙」和「没墙」两种情况。');
    if (expected.some(r=>r.limit||r.bumps||r.misses ||
        (series==='loop' ? r.count!==target || (mode!=='predict' && !r.reached) : stop && !r.reached))) {
        throw Error(series==='loop'?'请让参考程序能每格拿一件，修错/搭程序的旗子 O 放在最后一件。':'参考程序走不到旗子，请调整地图。');
    }
    if(mode==='repair' && boards.every((b,i)=>{
        const r=simulate(b,starter,stop);
        return !r.bumps&&!r.misses&&!r.limit&&(series==='loop'?
            r.reached&&r.count===target&&r.loopItems===target:
            r.x===expected[i].x&&r.y===expected[i].y&&r.d===expected[i].d);
    })) throw Error('起始程序已经能通关，请换一张能体现问题的地图。');
    return { boards, palette, reference, choices, starter, stop, expected, rule };
}

function evaluate(d, spec, answer) {
    if(d.mission)return evaluateMission(d,spec,answer);
    const { boards, stop, reference, choices, palette, expected } = spec;
    let program;
    if (d.mode!=='predict') program=validateProgram(answer?.program,palette);
    else {
        if (!Number.isInteger(answer?.option) || !choices[answer.option]) throw Error('先选一个答案。');
        program=reference;
    }
    const results=boards.map(b=>simulate(b,program,stop));
    let firstFailed=results.findIndex((r,i)=>{
        if (r.limit||r.bumps||r.misses) return true;
        if (d.mode==='predict') return choices[answer.option].value!==(d.series==='loop'?r.count:r.d);
        if (d.series==='loop') return r.count!==d.target||!r.reached||r.loopItems!==d.target;
        if (stop) return !r.reached;
        return r.x!==expected[i].x||r.y!==expected[i].y||r.d!==expected[i].d;
    });
    if (firstFailed<0 && d.series==='branch' && d.mode!=='predict' && (!results.some(r=>r.yes)||!results.some(r=>r.no))) firstFailed=0;
    const passed=firstFailed<0;
    const first=results[0];
    let feedback = d.explanation;
    if (!passed) {
        if (firstFailed>0) feedback='这张图跑对了，换一张就不行。再想想宠物要根据什么决定下一步。';
        else if (d.mode==='predict') feedback=d.series==='loop'?'看每次循环拿几个，数一数一共拿了几个。':'看看宠物前面有没有墙，程序走了哪个分支？';
        else if (first.limit) feedback='程序太长了，看看能不能少重复几次。';
        else if (first.bumps) feedback='宠物撞了墙，看看撞墙前执行的是哪块积木。';
        else if (first.misses) feedback='有一步没拿到东西，看看拿东西前有没有走到对应的格子。';
        else if (d.series==='loop' && first.loopItems!==d.target && first.reached) feedback='结果对了。再把每次拿饼干的动作放进「重复」。';
        else feedback=d.series==='loop'?'看最后停在哪、拿了几个，再改一改。':'看看有墙和没墙时，宠物分别做了什么。';
    }
    let evidence=[];
    if(d.mode!=='predict'){
        const outcome = (r,i) => !r.limit&&!r.bumps&&!r.misses &&
            (d.series==='loop'?r.count===d.target&&r.reached:stop?r.reached:r.x===expected[i].x&&r.y===expected[i].y&&r.d===expected[i].d);
        const strategy = d.series==='loop' ? results.every(r=>r.loopItems===d.target):
            results.some(r=>r.yes)&&results.some(r=>r.no);
        evidence=[
            { label:d.series==='loop'?'数量正确，停到旗子':'路线正确，没有撞墙',ok:outcome(first,0) },
            { label:d.series==='loop'?'用循环完成收集':'程序按有墙、没墙走不同分支',ok:strategy }
        ];
        if(results.length>1)evidence.push({label:'换地图仍能完成任务',ok:results.slice(1).every((r,i)=>outcome(r,i+1))});
    }
    // This is what the submitted program did, not a guessed answer or a matched block layout.
    return {passed:passed&&evidence.every(e=>e.ok),feedback,frames:first.frames,evidence,program:d.mode==='predict'?null:program};
}
function prepareMission(d){
    const boards=[parseMap(d.map),parseMap(d.extraMap)];
    if(boards.some(b=>!b.goal)||boards[0].rows.join()===boards[1].rows.join())throw Error('两张不同的测试地图都要有旗子。');
    const spec={...missionSpec(d),boards,choices:[]};
    validateProgram(spec.reference,spec.palette);
    if(!evaluateMission(d,spec,{program:spec.reference}).passed)throw Error('参考程序未能通过这两张地图。');
    if(d.mode==='repair'&&evaluateMission(d,spec,{program:spec.starter}).passed)throw Error('初始积木已经能通关。');
    return spec;
}
function evaluateMission(d,spec,answer){
    const program=validateProgram(answer?.program,spec.palette);
    const {boards,stop}=spec;
    const results=boards.map(board=>simulate(board,program,stop));
    const collecting=d.series==='collect'||d.mission.collect===true;
    const outcome=(r,i)=>r.reached&&!r.limit&&!r.bumps&&!r.misses&&(!collecting||r.count===boards[i].items.length);
    const evidence=[{label:collecting?'拿齐饼干，停到旗子':'无碰撞，到达旗子',ok:outcome(results[0],0)}];
    if(d.series==='route'&&d.difficulty>=2)evidence.push({label:'直路使用循环',ok:results.every(r=>r.movedRepeated>0)});
    if(d.series==='logic')evidence.push({label:'在循环里按墙的位置做判断',ok:results.every(r=>r.movedRepeated>0)&&results.some(r=>r.wallLoopYes)&&results.some(r=>r.wallLoopNo)});
    if(collecting)evidence.push({label:'循环中区分有饼干和空格',ok:results.some(r=>r.itemLoopYes)&&results.some(r=>r.itemLoopNo)&&results.some(r=>r.loopItems>0)});
    evidence.push({label:'换地图仍能完成任务',ok:outcome(results[1],1)});
    const passed=evidence.every(e=>e.ok),first=results[0];
    let feedback=d.explanation;
    if(!passed)feedback=first.limit?'积木执行太多次，试着缩短循环。':first.bumps?'有一步撞了墙，倒回去看转弯方向或重复次数。':first.misses?'空格不用拿。用条件积木先检查脚下。':!first.reached?'还没停在旗子，看看走到哪一步了。':collecting&&first.count!==boards[0].items.length?'到旗子了，但饼干还没拿全。':'试着让程序能适应换图，并检查下面哪一项还没满足。';
    return {passed,feedback,frames:first.frames,evidence,program};
}
module.exports={labels,SERIES,MODES,parseMap,validateProgram,simulate,prepare,evaluate};
