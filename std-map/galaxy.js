'use strict';

// 전체 은하 전용. 원본 링크와 노드는 별자리·목록에서도 쓰므로 D3에는 사본만 넘긴다.
function createGalaxy({ graph, subjects, tierNames, reduceMotion, navigate, reset }) {
  const $=id=>document.getElementById(id);
  const nodes=graph.nodes.map(n=>({...n}));
  const links=graph.links.map(l=>({...l}));
  const byId=new Map(nodes.map(n=>[n.id,n]));
  const neighbors=new Map(nodes.map(n=>[n.id,new Set()]));
  for(const l of links){
    neighbors.get(l.source).add(l.target);
    neighbors.get(l.target).add(l.source);
  }
  const tierOf=n=>n.type==='std'?subjects[n.subject].tier:null;
  const tierWidth=304, W=tierNames.length*tierWidth, H=880;
  const tierX=i=>(i+.5)*tierWidth;
  const radius=n=>n.type==='tag'?Math.min(29,12+.72*n.deg):6;
  const svg=d3.select('#stage'), stage=svg.node();
  const root=svg.append('g');
  let selected=null, spotlight=false, hidden=new Set(), coach=true;
  let circles, lines, scale, lastSize, simulation;
  const visible=d=>d.type==='std'?!hidden.has(d.subject):
    [...neighbors.get(d.id)].some(id=>!hidden.has(byId.get(id).subject));
  const transform=()=>d3.zoomTransform(stage);

  function init(){
    // 화면 너비와 독립적인 논리 캔버스에서 학교급별 열을 만든다.
    for (const n of nodes) if(n.subject==='elem') n.fx=tierX(tierOf(n));
    simulation=d3.forceSimulation(nodes)
      .force('link',d3.forceLink(links).id(n=>n.id).distance(62).strength(.32))
      .force('repel',d3.forceManyBody().strength(-125))
      .force('x',d3.forceX(n=>n.type==='std'?tierX(tierOf(n)):W/2).strength(n=>n.type==='std'?.62:.035))
      .force('y',d3.forceY(H/2).strength(.095))
      .force('space',d3.forceCollide().radius(n=>n.type==='tag'?radius(n)+23:radius(n)+5))
      .stop().tick(300);
    tierNames.forEach((name,i)=>{
      const label=document.createElement('span');
      label.className='band-label';
      label.textContent=name;
      $('tierLabels').append(label);
      if(i)root.append('line').attr('class','band-sep')
        .attr('x1',tierWidth*i).attr('x2',tierWidth*i).attr('y1',-H).attr('y2',2*H);
    });
    lines=root.append('g').selectAll('line').data(links).join('line').attr('class','lk');
    circles=root.append('g').selectAll('g').data(nodes).join('g')
      .attr('class',n=>'nd '+n.type)
      .style('--color',n=>n.type==='tag'?'var(--accent)':subjects[n.subject].color)
      .on('mouseenter',(_,n)=>highlight(n.id))
      .on('mouseleave',()=>highlight(spotlight?selected:null))
      .on('click',(e,n)=>{e.stopPropagation();navigate(n.id)})
      .call(d3.drag().clickDistance(4)
        .on('start',(e,n)=>{
          if(!e.active&&!reduceMotion()) simulation.alphaTarget(.12).restart();
          n.fx=n.x; n.fy=n.y; dismiss();
        })
        .on('drag',(e,n)=>{n.fx=n.x=e.x;n.fy=n.y=e.y;position()})
        .on('end',(e,n)=>{
          if(!e.active)simulation.alphaTarget(0);
          n.fx=n.subject==='elem'?tierX(tierOf(n)):null;n.fy=null;
          labels();
        }));
    circles.append('circle').attr('r',radius);
    circles.append('title').text(n=>n.type==='tag'?n.label+' · '+n.deg+'개':subjects[n.subject].name+' '+n.id+' '+n.text);
    const tags=circles.filter(n=>n.type==='tag').attr('tabindex',0).attr('role','button')
      .attr('aria-label',n=>n.label+' 개념, 성취기준 '+n.deg+'개')
      .on('keydown',(e,n)=>{if([' ','Enter'].includes(e.key)){e.preventDefault();navigate(n.id)}})
      .on('focus',(_,n)=>{
        const [x,y]=transform().apply([n.x,n.y]);
        if(x<20||y<20||x>stage.clientWidth-20||y>stage.clientHeight-20)center(n,Math.max(1,transform().k));
      });
    tags.append('circle').attr('class','hub-dot');
    tags.append('text').attr('class','degree').attr('text-anchor','middle').attr('dy','.37em')
      .text(n=>n.deg);
    tags.filter(n=>n.id==='tag:알고리즘').append('circle').attr('class','coach-ring').attr('r',n=>radius(n)+7);
    circles.append('text').attr('class','node-label').attr('text-anchor','middle')
      .text(n=>n.type==='tag'?n.label:n.id.slice(1,-1));
    simulation.on('tick',position).on('end',labels);
    position();
    scale=d3.zoom().scaleExtent([.1,5]).on('zoom',event=>{
      if(event.sourceEvent)dismiss();
      root.attr('transform',event.transform);
      labels();
    });
    svg.call(scale).on('click',()=>{spotlight=false;highlight(null);dismiss()});
    $('coach').onclick=()=>navigate('tag:알고리즘');
    $('zoomIn').onclick=()=>zoom(1.4);
    $('zoomOut').onclick=()=>zoom(1/1.4);
    $('resetView').onclick=reset;
    stage.addEventListener('keydown',e=>{
      const pan={ArrowUp:[0,60],ArrowDown:[0,-60],ArrowLeft:[60,0],ArrowRight:[-60,0]};
      if(!Object.hasOwn(pan,e.key))return;
      e.preventDefault();
      const [x,y]=pan[e.key],k=transform().k;
      svg.interrupt().call(scale.translateBy,x/k,y/k);
    });
  }
  function position(){
    lines.attr('x1',l=>l.source.x).attr('y1',l=>l.source.y)
      .attr('x2',l=>l.target.x).attr('y2',l=>l.target.y);
    circles.attr('transform',n=>`translate(${n.x},${n.y})`);
  }
  function dismiss(){
    coach=false;
    $('coach').hidden=true;
    root.selectAll('.coach-ring').remove();
  }
  function labels(){
    const t=transform(),k=t.k,w=stage.clientWidth,h=stage.clientHeight;
    // 과목 이름은 줌·이동에 맞춰 실제 열 위를 따라간다.
    let edge=-4;
    [...$('tierLabels').children].forEach((el,i)=>{
      const x=t.applyX(tierX(i));
      el.textContent=w<540?tierNames[i].replace('선택',''):tierNames[i];
      const half=el.offsetWidth/2;
      const left=Math.max(half,Math.min(w-half,x));
      const show=x>=-half&&x<=w+half&&left-half>=edge+4;
      el.style.left=left+'px';
      el.style.visibility=show?'visible':'hidden';
      if(show)edge=left+half;
    });
    // 먼저 그린 큰 개념과 겹치면 작은 라벨은 다음 확대 단계에서 표시한다.
    const occupied=[];
    const priority=n=>n.id===selected?100:n.type==='tag'?n.deg:0;
    const codes=new Set();
    for(const n of [...nodes].sort((a,b)=>priority(b)-priority(a))){
      if(!visible(n))continue;
      if(n.id!==selected && (n.type==='std'?k<1.8:n.deg<(k>=1.1?0:k>.58?5:13)))continue;
      const x=t.applyX(n.x),y=t.applyY(n.y)+radius(n)*k+12;
      const r=n.type==='std'?36:(n.label.length*13+8)/2;
      if(x-r<0 || x+r>w || y<0 || y+10>h || occupied.some(a=>Math.abs(a.y-y)<19&&Math.abs(a.x-x)<a.r+r))continue;
      occupied.push({x,y,r});
      codes.add(n.id);
    }
    circles.select('.node-label').style('display',n=>codes.has(n.id)?null:'none')
      .attr('dy',n=>radius(n)+16/k).attr('font-size',n=>(n.id===selected?15:13)/k);
    // 축소된 지도는 작은 숫자 대신 점을 보여 주고, 확대하면 개념별 개수를 표시한다.
    circles.select('.degree').attr('font-size',13/k)
      .style('display',n=>radius(n)*k>=10?null:'none');
    circles.select('.hub-dot').attr('r',2/k)
      .style('display',n=>radius(n)*k<10?null:'none');
    const node=byId.get('tag:알고리즘');
    const el=$('coach');
    el.hidden=true;
    if(coach&&node&&visible(node)){
      const x=t.applyX(node.x), y=t.applyY(node.y)-(radius(node)+7)*k;
      if(x>85&&x<w-85&&y>62&&y<h-56){
        el.hidden=false;
        el.style.left=x+'px';
        el.style.top=(y+$('tierLabels').offsetHeight-9)+'px';
      }
    }
  }
  function highlight(id){
    const group=new Set(id?[id,...neighbors.get(id)]:[]);
    // 기준을 선택해도 공통 개념을 공유하는 다른 과목의 별을 함께 남긴다.
    const hubs=new Set();
    if(id)for(const key of [...group]){
      if(byId.get(key).type!=='tag')continue;
      hubs.add(key);
      for(const other of neighbors.get(key))group.add(other);
    }
    circles.classed('faded',n=>!!id&&!group.has(n.id));
    lines.classed('faded',l=>!!id&&!hubs.has(l.target.id)).classed('hl',l=>l.source.id===id||l.target.id===id);
  }
  function changeZoom(action, value, animate){
    svg.interrupt();
    const target=animate&&!reduceMotion()?svg.transition().duration(250):svg;
    target.call(action,value);
  }
  function zoom(factor){dismiss();changeZoom(scale.scaleBy,factor,true)}
  function center(n,k){
    const t=d3.zoomIdentity.translate(stage.clientWidth/2-n.x*k,stage.clientHeight*(innerWidth<1024?.32:.5)-n.y*k).scale(k);
    changeZoom(scale.transform,t,true);
  }
  function fit(animate=false){
    const w=stage.clientWidth,h=stage.clientHeight;
    const [a,b]=d3.extent(nodes,n=>n.x),[c,d]=d3.extent(nodes,n=>n.y);
    const x0=Math.min(a-50,0),x1=Math.max(b+50,W);
    const k=Math.min(w/(x1-x0),(h-52)/(d-c+96),1.5);
    changeZoom(scale.transform,d3.zoomIdentity.translate((w-(x0+x1)*k)/2,(h-52-(c+d)*k)/2).scale(k),animate);
  }
  function render(id,filter,action,restore){
    if(!simulation)init();
    const size=stage.clientWidth+'x'+stage.clientHeight;
    selected=id;hidden=filter;
    if(coach && id && id!=='[12정03-02]')dismiss();
    circles.style('display',n=>visible(n)?null:'none').classed('selected',n=>n.id===id);
    lines.style('display',l=>visible(l.source)&&visible(l.target)?null:'none');
    if(action==='fit'||!lastSize||size!==lastSize){
      fit(action==='fit'&&!!lastSize);
      spotlight=false;
    }
    lastSize=size;
    if(action==='focus'&&id){
      dismiss();
      spotlight=true;
      const n=byId.get(id);
      center(n,Math.min(1.6,Math.max(transform().k*1.3,.85)));
    }else if(restore){
      dismiss();
      spotlight=restore.spotlight;
      changeZoom(scale.transform,restore.transform,false);
    }else if(action==='filter'||action==='fit'){
      dismiss();spotlight=false;
    }
    highlight(spotlight?id:null);
    labels();
  }
  function search(matches){
    if(!circles)return;
    if(!matches){highlight(spotlight?selected:null);return}
    dismiss();
    circles.classed('faded',n=>!matches.has(n.id));
    lines.classed('faded',true).classed('hl',false);
  }
  return {nodes,links,tierOf,render,search,snapshot:()=>({transform:transform(),spotlight})};
}
