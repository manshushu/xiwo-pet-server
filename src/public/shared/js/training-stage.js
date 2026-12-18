'use strict';

window.PetTrainingStage = function mountStage(host, board, series) {
    const svgNS='http://www.w3.org/2000/svg';
    const make=(tag,attrs={},parent)=>{
        const n=document.createElementNS(svgNS,tag);
        for(const [key,value] of Object.entries(attrs))n.setAttribute(key,String(value));
        if(parent)parent.append(n);
        return n;
    };
    const bakery=['loop','collect'].includes(series.id), name=series.title, cols=board.rows[0].length, rows=board.rows.length;
    const step=Math.min(68,410/cols,238/rows);
    const left=(480-step*cols)/2;
    const top=Math.min(260-(step*rows)/2,328-step*rows);
    const cx=x=>left+step*(x+.5), cy=y=>top+step*(y+.5);
    const stage=make('svg',{viewBox:'0 0 480 360',class:'pet-stage-svg',role:'img','aria-label':name+'舞台'},host);
    const defs=make('defs',{},stage);
    function gradient(id,a,b,c){
        const g=make('linearGradient',{id,x2:0,y2:1},defs);
        make('stop',{offset:'0%','stop-color':a},g);
        make('stop',{offset:'70%','stop-color':b},g);
        make('stop',{offset:'100%','stop-color':c||b},g);
    }
    gradient('stage-tint','#1b3f3840','#1b3f3810','#102e3b70');
    gradient('wall-stone','#8da595','#496558','#435a4d');
    gradient('trail-tile',bakery?'#fff1d4':'#e7f2e5',bakery?'#e7c68d':'#baccae');
    make('image',{href:'/shared/assets/scenes/'+series.scene,width:480,height:360,preserveAspectRatio:'xMidYMid slice'},stage);
    make('rect',{x:0,y:0,width:480,height:360,fill:'url(#stage-tint)'},stage);

    const path=make('g',{'aria-hidden':true},stage);
    make('rect',{x:left-7,y:top-6,width:cols*step+14,height:rows*step+13,rx:13,fill:bakery?'#5d4128':'#203d31',opacity:.45},path);
    const cells=[], objects=new Map();
    board.rows.forEach((row,y)=>[...row].forEach((ch,x)=>{
        const tile=make('g',{transform:'translate('+cx(x)+' '+cy(y)+')'},path);
        cells[y*9+x]=tile;
        const wall=ch==='#', finish=ch==='G'||ch==='O';
        make('rect',{class:wall?'stage-wall':'stage-tile',x:-step*.475,y:-step*.455,width:step*.95,height:step*.93,rx:step*.15,
            fill:wall?'url(#wall-stone)':'url(#trail-tile)',stroke:wall?'#36473d':'#fff3de','stroke-width':1.4},tile);
        if(wall){
            make('path',{d:'M '+(-step*.385)+' '+(-step*.13)+' H '+step*.385+' M '+(-step*.385)+' '+step*.16+' H '+step*.385+' M 0 '+(-step*.405)+' V '+(-step*.13)+' M '+(-step*.18)+' '+(-step*.13)+' V '+step*.16+' M '+step*.17+' '+step*.16+' V '+step*.41,
                fill:'none',stroke:'#293d32','stroke-opacity':.5,'stroke-width':Math.max(1,step*.037)},tile);
        }else{
            make('ellipse',{class:'stage-visit',cx:0,cy:step*.25,rx:step*.19,ry:step*.055,fill:'#567f662a'},tile);
        }
        if(finish){
            const f=make('g',{transform:'translate('+step*.23+' '+(-step*.19)+') scale('+step*.024+')'},tile);
            make('ellipse',{cx:1,cy:16,rx:7,ry:2.1,fill:'#75493647'},f);
            make('path',{d:'M -3 16 V -15',stroke:'#784033','stroke-width':2.6,'stroke-linecap':'round'},f);
            make('path',{d:'M -2 -15 L 14 -10 L -2 -3Z',fill:'#db4e59',stroke:'#a63040','stroke-width':1.1},f);
        }
        if(board.items.includes(y*9+x)){
            const item=make('g',{transform:'translate('+(-step*.03)+' '+step*.13+') scale('+step*.028+')',class:'stage-item'},tile);
            objects.set(y*9+x,item);
            make('ellipse',{cx:1,cy:9,rx:10,ry:3,fill:'#6b442238'},item);
            make('circle',{cx:0,cy:0,r:9,fill:'#d99454',stroke:'#9b5d35','stroke-width':1.2},item);
            [[-4,-3,1.55],[1.8,-5,1.4],[4,1.5,1.55],[-2,3.8,1.7],[-.2,-.6,1]].forEach(([x,y,r])=>make('circle',{cx:x,cy:y,r,fill:'#714029'},item));
        }
    }));
    const actor=make('g',{class:'stage-actor'},stage);
    const size=Math.max(42,step*1.18);
    make('ellipse',{cx:0,cy:step*.26,rx:step*.27,ry:step*.087,fill:'#2d342254'},actor);
    const sprite=make('image',{href:'/shared/assets/pets/'+series.pet,
        x:-size/2,y:step*.29-size,width:size,height:size,class:'stage-sprite'},actor);
    const arrowGroup=make('g',{class:'stage-facing'},actor);
    make('path',{d:'M 12 -5 L 19 0 L 12 5Z',fill:'#255749',stroke:'#fff','stroke-width':1.4},arrowGroup);
    const wallMark=make('g',{class:'stage-alert'},actor);
    make('circle',{cx:size*.38,cy:-size*.63,r:10,fill:'#a43734',stroke:'#fff','stroke-width':1.6},wallMark);
    const warning=make('text',{x:size*.38,y:-size*.63+4,'text-anchor':'middle',fill:'#fff','font-size':13,'font-weight':800},wallMark);
    warning.textContent='!';
    function paint(frame,trail,animate) {
        const remaining=new Set(frame.items||board.items);
        for(const [id,node] of objects)node.classList.toggle('collected',!remaining.has(id));
        cells.forEach((node,id)=>node.classList.toggle('visited',trail.has(id)));
        actor.classList.toggle('is-animated',animate);
        actor.style.transform='translate('+cx(frame.x)+'px,'+cy(frame.y)+'px)';
        sprite.style.transform=frame.d===2?'scaleX(-1)':'none';
        arrowGroup.style.transform='rotate('+(frame.d*90)+'deg) scale('+Math.min(1.35,step/43)+')';
        wallMark.classList.toggle('visible',frame.action.includes('撞到墙'));
        host.dataset.col=String(frame.x);host.dataset.row=String(frame.y);host.dataset.direction=String(frame.d);
        const d=['右','下','左','上'][frame.d];
        stage.setAttribute('aria-label',name+'舞台，宠物在第 '+(frame.y+1)+' 行、第 '+(frame.x+1)+' 格，朝'+d+'。');
    }
    return {paint};
};
