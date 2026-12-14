'use strict';

// 별빛은 화면 크기에 맞춰 한 번 그린다. 데이터와 상호작용하는 별은 별도 버튼이다.
function paintSky(c) {
 const w=c.clientWidth, h=Math.min(1200,c.clientHeight), k=Math.min(2,devicePixelRatio), ctx=c.getContext('2d');
 if (!ctx || !w || !h) return;
 c.width=w*k;c.height=h*k;ctx.scale(k,k);
 let seed=98,rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 let grid=Array.from({length:65536},rand);
 function noise(x,y){
  let i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);
  const at=(a,b)=>grid[(a&255)+((b&255)<<8)];
  return (1-v)*((1-u)*at(i,j)+u*at(i+1,j))+v*((1-u)*at(i,j+1)+u*at(i+1,j+1));
 }
 const buf=document.createElement('canvas');buf.width=Math.ceil(Math.min(800,w*.6));buf.height=Math.ceil(Math.min(580,h*.6));
 const bc=buf.getContext('2d'),img=bc.createImageData(buf.width,buf.height);
 const amplitudes=Array.from({length:6},(_,i)=>Math.pow(2**i,-.68));
 for(let i=0;i<img.data.length;i+=4){
   const x=(i/4%buf.width)/buf.width,y=Math.floor(i/4/buf.width)/buf.height,axis=.78-.49*x;
   const n=noise(x*5,y*4),d=y-axis+.18*(n-.5),soft=Math.exp(-22*d*d),band=Math.exp(-124*d*d);
   let z=0;for(let j=0;j<6;j++){const a=2**j;z+=noise(x*7*a+92,y*6*a+73)*amplitudes[j]}
   const lit=Math.max(.03,Math.pow(z*.83,3.1))*(soft*.26+band*.68),blue=1-Math.abs(.48-x)*1.45;
   const fade=Math.min(1,y*6,(1-y)*6);
   img.data[i]=7+fade*(6*soft+lit*(12+35*x));
   img.data[i+1]=14+fade*(10*soft+lit*(34-13*x+11*blue));
   img.data[i+2]=33+fade*(19*soft+lit*(49+25*blue));
   img.data[i+3]=255;
 }
 bc.putImageData(img,0,0);ctx.drawImage(buf,0,0,w,h);
 for(let j=0;j<w*h/56;j++){
   const x=rand()*w,y=rand()*h,d=y/h-.78+.49*x/w,light=Math.exp(-60*d*d);
   if(rand()>.185+.72*light)continue;
   const s=rand(),r=.22+Math.pow(s,8)*1.03;ctx.fillStyle='rgba(191,216,255,'+(.1+.5*rand())+')';
   ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
   if(s>.993){ctx.fillRect(x-3.5,y-.25,7,.5);ctx.fillRect(x-.25,y-4,.5,8)}
 }
 ctx.strokeStyle='rgba(150,193,255,.08)';ctx.lineWidth=.85;
 for(let d=-1;d<1.4;d+=.18){ctx.beginPath();ctx.moveTo(0,(d+.14)*h);ctx.quadraticCurveTo(w*.52,(d-.12)*h,w,(d+.09)*h);ctx.stroke()}
 for(let d=-.12;d<1.3;d+=.135){ctx.beginPath();ctx.moveTo(d*w,0);ctx.quadraticCurveTo((d*.77+.115)*w,h*.55,d*w,h);ctx.stroke()}
}

/* 같은 개념을 공유하는 과목별 묶음. 모양 안의 선은 학습 순서를 뜻하지 않는다. */
function createConstellation({ map, tiers, subjects, tierNames, esc, reduceMotion }) {
  const titles = {
    elem:'생활 속 문제 해결', middle:'알고리즘 표현과 설계', high:'정렬과 탐색',
    ai:'지능적 탐색과 기계학습', cs:'재귀와 복잡도', prog:'순서도와 의사 코드'
  };
  // 별 개수에 맞는 좌표와 가지를 고른다. 도수나 과목 순번을 가정하지 않는다.
  const patterns = {
    1: [[0,0]],
    2: [[-.78,-.4],[.77,.38]],
    3: [[-.92,.24],[-.08,-.88],[.95,.54]],
    4: [[-.89,-.48],[-.43,.51],[.46,.78],[.9,-.74]],
    5: [[-.97,.32],[-.55,-.75],[.08,.22],[.77,-.96],[.92,.9]],
    6: [[-.94,-.52],[-.47,.56],[.1,.9],[.81,.36],[.94,-.62],[.15,-.83]],
    7: [[-.94,-.53],[-.61,.63],[.08,.94],[.72,.41],[.96,-.65],[.12,-.95],[-.04,.01]],
    8: [[-.95,-.58],[-.26,-.92],[.35,-.46],[.97,-.78],[.8,.33],[.27,.88],[-.56,.69],[-.23,-.04]],
    9: [[-.9,-.88],[-.01,-.59],[.76,-.94],[.93,-.02],[.37,.85],[-.27,.49],[-.94,.86],[-.72,-.06],[.16,.02]],
    11: [[-.87,-.95],[-.06,-.64],[.77,-.89],[.97,-.19],[.28,.03],[-.46,-.13],[-.89,.36],[-.32,.85],[.31,.63],[.96,.98],[.9,.37]],
  };
  const high = [[-.13,-.59],[-.94,.78],[.88,.3]];
  function pattern(group){
    const count=group.items.length;
    if (count===3 && group.id==='high') return high;
    if (patterns[count]) return patterns[count];
    // 다수가 모인 별자리는 교대로 방향을 바꿔 작은 화면에서도 인접한 별을 벌린다.
    const cols=Math.ceil(Math.sqrt(count)), rows=Math.ceil(count/cols);
    return group.items.map((_,i)=>{
      const row=Math.floor(i/cols), n=Math.min(cols,count-row*cols);
      const x=n===1?0:(i%cols)/(n-1)*1.84-.92;
      return [row%2?-x:x, 1.8*row/(rows-1)-.90+Math.cos(i*1.7)*.10];
    });
  }
  function edges(group){
    const n=group.items.length;
    if(n===3 && group.id==='high') return [[0,1],[0,2]];
    const links=group.items.slice(1).map((_,i)=>[i,i+1]);
    if(n===5) links.push([2,4]);
    if(n===7) links.push([6,1]);
    if(n===8) links.push([7,2]);
    if(n===9) links.push([8,3]);
    if(n===11) links.push([10,4]);
    return links;
  }
  function animate(el, from, delay=0) {
    el.animate([from,{ opacity:1,transform:'none' }], {duration:260, delay, easing:'cubic-bezier(.2,.7,.3,1)', fill:'backwards'});
  }
  function select(id) {
    for (const star of map.querySelectorAll('.star')) {
      const active=star.dataset.code===id;
      star.setAttribute('aria-pressed',String(active));
      const halo=star.querySelector('.halo');
      if (active && !halo) star.insertAdjacentHTML('afterbegin','<span class="halo"></span>');
      if (!active) halo?.remove();
    }
  }
  let lastLayout;
  function render(groupList, topic, id, motion) {
    const mobile=innerWidth<768;
    const columns=[...new Set(groupList.map(g=>g.tier))];
    const hero=topic==='알고리즘';
    const old=new Map();
    const previous=new Map();
    const move=motion && !reduceMotion() && typeof map.animate==='function';
    if(move){
      const outer=map.getBoundingClientRect();
      for (const el of map.querySelectorAll('.star')){
        const box=el.getBoundingClientRect();
        const pos=[box.left+box.width/2-outer.left,box.top+box.height/2-outer.top];
        old.set(el.dataset.code,pos);
        previous.set(el.dataset.course,pos);
      }
    }
    tiers.style.setProperty('--tiers',columns.length);
    tiers.innerHTML=columns.map(i=>'<span>'+tierNames[i]+'</span>').join('');
    const rows=Math.ceil(groupList.length/2);
    const rowHeights=Array.from({length:rows},(_,i)=>{
      const max=Math.max(...groupList.slice(i*2,i*2+2).map(g=>g.items.length));
      return max>7 ? 234 : max>5 ? 186 : max>1 ? 156 : 108;
    });
    map.style.height=mobile?rowHeights.reduce((a,b)=>a+b,0)+'px':'';
    const w=map.clientWidth,h=map.clientHeight;
    if(!w || !h) return;
    // 콘텐츠 높이 변경 직후의 ResizeObserver 콜백이 진행 중인 애니메이션을 지우지 않게 한다.
    const layout=[topic,mobile,w,h].join('|');
    if(lastLayout===layout){select(id);return}
    lastLayout=layout;
    const dx=mobile?w/2:w/columns.length;
    const layers=[], nodes=[], signs=[], centers=[], arrivals=[];
    const at=(x,y)=>`left:${x}px;top:${y}px`;
    for(let i=1;i<columns.length&&!mobile;i++){
      layers.push(`<line class="divider" x1="${dx*i}" x2="${dx*i}" y1="0" y2="${h}"/>`);
    }

    groupList.forEach((group,i)=>{
      const peers=groupList.filter(s=>s.tier===group.tier);
      const slot=peers.indexOf(group), row=Math.floor(i/2);
      const n=group.items.length;
      const rowHeight=mobile?rowHeights[row]:h/peers.length;
      const compact=!mobile && peers.length===3;
      const x=mobile?(i===groupList.length-1 && i%2===0 ? w/2 : (i%2+.5)*dx):(columns.indexOf(group.tier)+.5)*dx;
      const start=mobile?rowHeights.slice(0,row).reduce((a,b)=>a+b,0):rowHeight*slot;
      const top=mobile?12:compact?9:14;
      const bottom=mobile?65:compact?60:79;
      const rx=Math.min(dx*.398,104);
      const ry=Math.max(10,Math.min((rowHeight-top-bottom)/2,n>=8?94:n>=6?63:mobile?43:59));
      const weight=hero?({elem:.42,middle:.60,high:.345,ai:.51,cs:.19,prog:.69})[group.id]:undefined;
      const target=weight===undefined?start+rowHeight*(mobile?.46:[.46,.54,.39,.49,.44][i%5]):h*weight;
      const y=Math.max(start+top+ry,Math.min(start+rowHeight-ry-bottom,mobile?start+(rowHeight+top-bottom)/2:target));
      const coords=pattern(group).map(([a,b])=>[x+a*rx,y+b*ry]);
      const labelY=Math.max(...coords.map(p=>p[1]))+(mobile?13:compact?14:30);
      const line2=hero && titles[group.id] ? titles[group.id] : n+'개 성취기준';
      const color=subjects[group.id].color;
      const rep=group.sample;
      signs.push(`<button class="sign" style="${at(x,labelY)};--color:${color}" data-code="${esc(rep.id)}">
        <strong>${esc(group.name)}</strong><small>${line2}</small></button>`);
      for (const [a,b] of edges(group)) {
        const [x1,y1]=coords[a], [x2,y2]=coords[b];
        layers.push(`<line class="thread" x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}" stroke="${color}"
          style="transform-origin:${x1}px ${y1}px" stroke-opacity=".83" stroke-width="1.5"/>`);
      }
      centers.push(coords[0]);
      group.items.forEach((node,j)=>{
        const [cx,cy]=coords[j];
        const major=node===rep;
        const tip=(cx<75?' start':cx>w-75?' edge':'')+(cy<60?' low':'');
        nodes.push(`<button class="star" aria-label="${esc(group.name+' '+node.id+' '+node.text)}"
          aria-pressed="false" data-code="${esc(node.id)}" data-course="${group.id}"
          style="${at(cx,cy)};--color:${color};--size:${major?14:8+(j+i)%4}px">
          <svg class="beam${major||j%2?'':' minor'}" aria-hidden="true"><use href="#beam"/></svg>
          <span class="spark"></span><span class="tip${tip}">${esc(node.id.slice(1,-1))}</span></button>`);
        const [ox,oy]=old.get(node.id)||previous.get(group.id)||[x,y];
        arrivals.push([ox-cx,oy-cy]);
      });
    });
    if(!mobile) centers.slice(1).forEach(([tx,ty],i)=>{
      const [x,y]=centers[i], bend=i%2?.23:-.23;
      layers.unshift(`<path class="thread" d="M${x} ${y} Q${(x+tx)/2+bend*(ty-y)} ${(y+ty)/2+bend*(tx-x)} ${tx} ${ty}"
        style="transform-origin:${x}px ${y}px" stroke="var(--accent)" fill="none" stroke-width="1.2" stroke-dasharray="4 6" stroke-opacity=".72"/>`);
    });
    map.innerHTML=`<svg class="chart" aria-hidden="true">${layers.join('')}</svg>`+nodes.join('')+signs.join('');
    select(id);
    if(move){
      map.querySelectorAll('.star').forEach((el,i)=>{
        const [x,y]=arrivals[i];
        el.animate([{opacity:.35,transform:`translate(-50%,-50%) translate(${x}px,${y}px) scale(.75)`},
          {opacity:1,transform:'translate(-50%,-50%)'}],{duration:290,easing:'cubic-bezier(.2,.7,.3,1)'});
      });
      map.querySelectorAll('.thread').forEach((el,i)=>animate(el,{opacity:0,transform:'scale(.01)'},95+i%5*32));
    }
  }
  return {render,select};
}
