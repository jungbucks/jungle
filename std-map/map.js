'use strict';

(() => {
  const graph = window.STD_GRAPH;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const icon = name => `<svg aria-hidden="true" class="ic"><use href="#${name}"/></svg>`;
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const compact = () => innerWidth < 1024;
  const standards = graph.nodes.filter(n=>n.type==='std');
  const tags = graph.nodes.filter(n=>n.type==='tag').sort((a,b)=>b.deg-a.deg);
  const byId = new Map(graph.nodes.map(n=>[n.id,n]));
  const byTopic = new Map(tags.map(t=>[t.label,standards.filter(s=>s.tags.includes(t.label))]));
  const samples = { middle:'[9정03-04]', high:'[12정03-02]', ai:'[12인기01-04]', cs:'[12정과03-06]', prog:'[프그01-03]' };
  function tier(level) {
    if(level==='초등학교')return '초등';
    if(level==='중학교')return '중학교';
    if(level.includes('일반'))return '일반선택';
    if(/과학계열|전문/.test(level))return '심화·전문';
    return '진로·융합선택';
  }
  const tierNames = ['초등','중학교','일반선택','진로·융합선택','심화·전문']
    .filter(name=>graph.subjects.some(s=>tier(s.level)===name));
  const courses = graph.subjects.map(s=>({...s,tier:tierNames.indexOf(tier(s.level)),color:`var(--${s.id}, ${s.color})`}));
  const subjects = Object.fromEntries(courses.map(s=>[s.id,s]));
  const constellation = createConstellation({map:$('map'),tiers:$('tiers'),subjects,tierNames,esc,reduceMotion});
  const galaxy = createGalaxy({graph,subjects,tierNames,reduceMotion,navigate,reset});
  const defaultTopic = byTopic.has('알고리즘')?'알고리즘':tags[0].label;
  let state = { view:'sky', topic:defaultTopic, id:byId.get(samples.high)?.id || byTopic.get(defaultTopic)[0].id, all:false };
  let hidden = new Set();
  const history = [];
  const active = () => byId.get(state.id);
  const items = () => byTopic.get(state.topic);
  function groups(visibleOnly=false) {
    const result=[];
    for(const course of courses) {
      if(visibleOnly && hidden.has(course.id))continue;
      const rows=items().filter(n=>n.subject===course.id);
      if(!rows.length)continue;
      const sample=rows.find(n=>n.id===samples[course.id])||rows[0];
      result.push({...course,items:rows,sample});
    }
    return result;
  }
  function currentRows() {
    if(state.view==='list' && state.all)return standards;
    return state.view==='galaxy'?items().filter(n=>!hidden.has(n.subject)):items();
  }

  // 이전 화면은 과목 필터와 확대 위치까지 함께 복원한다.
  function remember() {
    history.push({...state,hidden:[...hidden],camera:galaxy.snapshot(),scroll:$('panelContent').scrollTop,
      listScroll:$('all').scrollTop,query:$('search').value,offset:scrollY});
    if(history.length>50)history.shift();
  }
  function back() {
    const previous=history.pop();
    if(!previous)return;
    const {camera,hidden:off,scroll,listScroll,query,offset,...saved}=previous;
    state=saved;
    hidden=new Set(off);
    $('search').value=query;
    dismissSearch();
    render('back',camera);
    $('panelContent').scrollTop=scroll;
    $('all').scrollTop=listScroll;
    window.scrollTo(0,offset);
  }
  function navigate(id,action='focus') {
    const node=byId.get(id);
    if(!node)return;
    if(id!==state.id)remember();
    state.id=id;
    if(node.type==='tag'){
      state.topic=node.label;
      state.all=false;
      if(state.view==='galaxy' && !currentRows().length)items().forEach(n=>hidden.delete(n.subject));
    }else{
      if(!node.tags.includes(state.topic))state.topic=node.tags[0];
      if(state.view==='galaxy')hidden.delete(node.subject);
    }
    dismissSearch(true);
    render(action);
  }
  function choose(topic) {
    if(!byTopic.has(topic))return;
    if($('picker').open)$('picker').close();
    if(state.view==='galaxy'){navigate('tag:'+topic);return}
    const rows=byTopic.get(topic);
    const keep=rows.find(n=>n.id===state.id);
    const target=keep || (topic===defaultTopic && rows.find(n=>n.id===samples.high)) || rows[0];
    if(topic!==state.topic || state.id!==target.id || state.all)remember();
    state.topic=topic;
    state.id=target.id;
    state.all=false;
    dismissSearch(true);
    render('topic');
    window.scrollTo(0,0);
  }
  function switchView(view) {
    if(view===state.view)return;
    remember();
    state.view=view;
    if(view==='galaxy' && active()?.type==='std')hidden.delete(active().subject);
    if(view!=='galaxy' && !state.id)state.id=items()[0].id;
    dismissSearch();
    render('view');
    window.scrollTo(0,0);
  }
  function reset() {
    history.length=0;
    hidden.clear();
    state.id=null;
    dismissSearch(true);
    render('fit');
  }

  function entry(n,short=false) {
    const course=subjects[n.subject];
    return `<button class="entry" data-code="${esc(n.id)}" style="--color:${course.color}" aria-current="${n.id===state.id}">
      <span><b><span class="dot"></span>${esc(course.name)}${short?'':' '+esc(n.id)}</b>
      <small>${esc(n.text)}</small></span>${icon('forth')}</button>`;
  }
  function tagChip(t) {
    return `<button class="chip" data-tag="${esc(t)}">${esc(t)}</button>`;
  }
  function renderPanel(action) {
    const n=active(), panel=$('panel'), body=$('panelBody'), related=$('related');
    const clicked=['focus','step','pick'].includes(action);
    panel.classList.toggle('on',!!n);
    if(action!=='resize') {
      panel.classList.toggle('sheet',compact()&&clicked&&!!n);
      panel.classList.remove('folded');
      $('sheetToggle').setAttribute('aria-expanded','true');
      $('sheetToggle').textContent='접기';
    }
    $('goBack').disabled=!history.length;
    $('trail').textContent=panel.classList.contains('sheet') && n?.type==='std'?n.id:state.topic;
    panel.style.setProperty('--picked',n?.type==='std'?subjects[n.subject].color:'var(--accent)');
    if(!n && state.view!=='galaxy'){
      body.replaceChildren();
      related.replaceChildren();
    }else if(!n) {
      body.innerHTML=`<h2>전체 은하</h2><p class="meta">2022 개정 교육과정 · ${courses.length}과목</p>
        <p class="original">큰 원을 눌러 같은 개념을 다루는 과목을 비교해 보세요. 작은 점을 누르면 성취기준 원문이 열립니다.</p>`;
      related.innerHTML='<h3>개념별 성취기준</h3>'+tags.map(t=>`<button class="entry" data-tag="${esc(t.label)}">${esc(t.label)}<small>${t.deg}개</small></button>`).join('');
    }else if(n.type==='tag') {
      const rows=currentRows();
      body.innerHTML=`<h2 class="code">${esc(n.label)}</h2><p class="meta">${rows.length}개 성취기준이 이 개념으로 이어집니다.</p>
        ${state.view==='sky'?'<button class="soft" data-view="list">목록으로 보기</button>':'<button class="soft" data-view="sky">별자리로 보기</button>'}`;
      related.innerHTML=rows.length?rows.map(row=>entry(row)).join(''):'<p class="meta">과목 필터에서 과목을 다시 표시하세요.</p>';
    }else{
      const course=subjects[n.subject], rows=currentRows();
      body.innerHTML=`<div class="nav"><div class="subname"><span class="dot" style="--color:var(--picked)"></span>${esc(course.name)}</div>
        <div class="arrows" ${rows.length>1?'':'hidden'}>
          <button class="prev" data-step="-1" aria-label="이전 성취기준">${icon('back')}</button>
          <button class="prev" data-step="1" aria-label="다음 성취기준">${icon('forth')}</button>
        </div></div>
        <h2 class="code">${esc(n.id)}</h2><p class="meta">${esc(n.domain)}</p>
        <p class="original">${esc(n.text)}</p>
        <div class="chips" aria-label="이어지는 개념">${n.tags.map(tagChip).join('')}</div>
        <button class="soft" id="copy">${icon('copyIcon')}성취기준 복사</button>`;
      const other=groups(state.view==='galaxy').filter(g=>g.id!==course.id);
      const others=other.length?other.map(g=>g.sample):items().filter(it=>it.id!==n.id && it.subject===n.subject);
      related.innerHTML=others.length
        ? `<h3>${other.length?'다른 과목의 '+esc(state.topic):'같은 개념의 성취기준'}</h3>`+others.map(it=>entry(it,!!other.length)).join('')
        : '<h3>다른 개념 탐색</h3><button class="soft" data-open="picker">개념 선택</button>';
    }
    if(action!=='resize')$('panelContent').scrollTop=0;
    const rowTitle=n?.type==='std'?n.id+' '+n.text:n?.label||'성취기준 상세';
    panel.setAttribute('aria-label',rowTitle);
  }

  let mapKey='', listKey='';
  function render(action, camera) {
    const isSky=state.view==='sky', universe=state.view==='galaxy', list=state.view==='list';
    $('sky').dataset.mode=state.view;
    document.querySelectorAll('.views button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===state.view)));
    $('map').hidden=!isSky;
    $('tiers').hidden=!isSky;
    $('universe').hidden=!universe;
    $('all').hidden=!list;
    $('foot').hidden=list;
    $('browse').hidden=universe;
    $('legendToggle').hidden=!universe;
    $('hint').textContent=universe?'큰 원은 개념, 작은 점은 성취기준입니다.':'별 하나가 성취기준 하나입니다.';
    $('concept').innerHTML=esc(universe?'전체 은하':list&&state.all?'전체 성취기준':state.topic)+icon('down');
    const groupList=groups();
    const nCourses=universe?courses.length-hidden.size:list&&state.all?courses.length:groupList.length;
    const nCriteria=universe?standards.filter(n=>!hidden.has(n.subject)).length:currentRows().length;
    $('count').innerHTML=`<b>${nCourses}과목</b>의 성취기준 <b>${nCriteria}개</b>`+(universe?` · 개념 ${tags.filter(t=>byTopic.get(t.label).some(n=>!hidden.has(n.subject))).length}개`:'');
    $('sky').classList.toggle('dense',isSky&&groupList.some(g=>groupList.filter(a=>a.tier===g.tier).length>=3));
    const shortcuts=['알고리즘','인공지능','기계학습','자료구조','데이터 분석','정보보호'];
    $('more').setAttribute('aria-label',list?'목록 범위':'다른 개념');
    $('more').innerHTML=list
      ? `<button data-scope="topic" aria-pressed="${!state.all}">${esc(state.topic)}만</button><button data-scope="all" aria-pressed="${state.all}">전체 기준 ${standards.length}개</button>`
      : '<span>다른 개념</span>'+shortcuts.filter(t=>t!==state.topic && byTopic.has(t)).slice(0,4)
        .map(t=>`<button data-topic="${esc(t)}">${esc(t)}</button>`).join('');
    if(isSky) {
      const key=state.topic+'|'+innerWidth+'|'+innerHeight;
      if(mapKey!==key||action==='resize'||action==='view'||action==='back'){
        constellation.render(groupList,state.topic,state.id,mapKey!==''&&action!=='resize');
        mapKey=key;
      }else constellation.select(state.id);
    }
    if(universe) {
      syncLegend();
      galaxy.render(state.id,hidden,action,camera);
    }
    if(list) {
      const key=state.all?'*':state.topic;
      if(listKey!==key){
        $('all').innerHTML=currentRows().map(n=>entry(n)).join('');
        listKey=key;
        $('all').scrollTop=0;
      }
      $('all').querySelectorAll('button').forEach(el=>el.setAttribute('aria-current',String(el.dataset.code===state.id)));
      if(action!=='back'&&action!=='resize'&&action!=='pick'){
        const current=$('all').querySelector('[aria-current=true]');
        if(current)$('all').scrollTop+=current.getBoundingClientRect().top-$('all').getBoundingClientRect().top-12;
      }
    }
    renderPanel(action);
    if(active() && ['focus','step','pick','back'].includes(action))$('selection').textContent=$('panel').getAttribute('aria-label');
  }

  // 과목 필터는 전체 은하에만 적용한다. 다른 보기에서 나갔다 돌아와도 그대로 둔다.
  $('legendList').innerHTML=courses.map(s=>`<button class="lg" data-subject="${s.id}" aria-pressed="true">
    <span class="dot" style="--color:${s.color}"></span>${esc(s.name)}<small>${standards.filter(n=>n.subject===s.id).length}개</small></button>`).join('');
  function syncLegend(){
    for(const b of $('legendList').children){
      const off=hidden.has(b.dataset.subject);
      b.classList.toggle('off',off);
      b.setAttribute('aria-pressed',String(!off));
    }
    $('hiddenNote').hidden=!hidden.size;
    $('hiddenNote').querySelector('span').textContent=hidden.size+'과목 숨김';
    $('legendToggle').querySelector('span').textContent=hidden.size?hidden.size+'과목 숨김':'과목 필터';
  }
  function toggleSubject(id) {
    if(hidden.has(id))hidden.delete(id);
    else {
      if(hidden.size===courses.length-1){
        $('hiddenNote').querySelector('span').textContent='과목을 하나 이상 표시해야 합니다.';
        return;
      }
      hidden.add(id);
    }
    const n=active();
    if(n && (hidden.has(n.subject) || n.type==='tag'&&!currentRows().length))state.id=null;
    render('filter');
  }

  function normalize(text) {
    return text.normalize('NFKC').toLowerCase().replace(/[\s\[\]‐‑‒–—−-]/g,'');
  }
  function similarTags(q) {
    const grams=value=>{
      const matches=new Set();
      for(let i=0;i<value.length;i++){
        matches.add(value[i]);
        if(i+1<value.length)matches.add(value.slice(i,i+2));
      }
      return matches;
    };
    const chars=grams(q);
    return tags.map(t=>{
      const score=[...grams(normalize(t.label))].reduce((a,x)=>a+(chars.has(x)?x.length:0),0);
      return {label:t.label,score};
    }).sort((a,b)=>b.score-a.score).slice(0,3).map(o=>o.label);
  }
  function dismissSearch(clear=false) {
    $('hits').hidden=true;
    $('search').setAttribute('aria-expanded','false');
    if(clear)$('search').value='';
    if(state.view==='galaxy')galaxy.search(null);
  }
  function search() {
    let q=normalize($('search').value);
    if(!q){dismissSearch();return}
    if(q==='ai')q='인공지능';
    if(q==='머신러닝')q='기계학습';
    const concepts=tags.filter(t=>normalize(t.label).includes(q));
    const codes=standards.filter(n=>normalize(n.id).includes(q)||normalize(n.text).includes(q));
    const count=concepts.length+codes.length;
    $('searchHint').innerHTML=count?count+'개 일치 · 결과를 선택하세요':
      '일치하는 결과가 없습니다. 다른 개념을 살펴보세요.<div class="chips">'+similarTags(q).map(tagChip).join('')+'</div>';
    $('searchResults').innerHTML=concepts.map(t=>`<button class="entry" data-topic="${esc(t.label)}">${esc(t.label)} · ${t.deg}개 기준${icon('forth')}</button>`).join('')
      +codes.map(n=>entry(n)).join('');
    $('hits').hidden=false;
    $('hits').scrollTop=0;
    $('search').setAttribute('aria-expanded','true');
    if(state.view==='galaxy')galaxy.search(new Set([...codes,...concepts].map(n=>n.id)));
  }
  $('search').addEventListener('input',search);
  $('search').addEventListener('focus',search);
  $('search').addEventListener('keydown',event=>{
    if(event.isComposing||$('hits').hidden)return;
    if(event.key==='Enter') {
      event.preventDefault();
      $('searchResults').querySelector('button')?.click();
    }else if(event.key==='ArrowDown') {
      event.preventDefault();
      $('hits').querySelector('button')?.focus();
    }
  });
  $('hits').addEventListener('keydown',event=>{
    if(!['ArrowDown','ArrowUp'].includes(event.key))return;
    event.preventDefault();
    const buttons=[...$('hits').querySelectorAll('button')];
    const index=buttons.indexOf(event.target)+(event.key==='ArrowDown'?1:-1);
    if(index<0)$('search').focus();else buttons[index]?.focus();
  });
  document.addEventListener('focusin',e=>{
    if(!$('hits').hidden&&!e.target.closest('.search'))dismissSearch();
  });
  document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]')||e.isComposing)return;
    if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.target.matches('input,textarea')){
      e.preventDefault();$('search').focus();
    }
    if(e.key==='Escape'){
      if(!$('hits').hidden){$('search').focus();dismissSearch(true)}
      else if($('panel').classList.contains('sheet'))closePanel();
    }
  });

  let timer;
  function notify(text) {
    $('notice').textContent=text;
    clearTimeout(timer);
    timer=setTimeout(()=>$('notice').textContent='',2600);
  }
  async function copyStandard(){
    const n=active();
    if(n?.type!=='std')return;
    const text=n.id+' '+n.text;
    try {
      await navigator.clipboard.writeText(text);
      notify('성취기준을 복사했습니다.');
    } catch {
      if(n!==active())return;
      const box=$('copyText') || document.createElement('textarea');
      box.readOnly=true;
      box.id='copyText';
      box.value=text;
      box.setAttribute('aria-label','복사할 성취기준');
      $('panelBody').append(box);
      box.focus();box.select();
      notify('선택된 내용을 직접 복사해 주세요.');
    }
  }
  function openPicker(){
    $('topics').innerHTML=tags.map(t=>`<button class="pick" data-topic="${esc(t.label)}" aria-pressed="${t.label===state.topic}">
      ${esc(t.label)}<small>${t.deg}개</small></button>`).join('');
    $('picker').showModal();
  }
  function closePanel(){
    if($('panel').classList.contains('sheet')){
      $('panel').classList.remove('sheet','folded');
      $('trail').textContent=state.topic;
      $('sheetToggle').setAttribute('aria-expanded','true');
      $('sheetToggle').textContent='접기';
      $('concept').focus({preventScroll:true});
    }else{
      remember();
      state.id=null;
      render('close');
      $('concept').focus({preventScroll:true});
    }
  }
  function focusCurrent() {
    const current=state.view==='list'?$('all').querySelector('[aria-current=true]'):
      state.view==='sky'?$('map').querySelector('.star[aria-pressed=true]'):null;
    (current||$('concept')).focus({preventScroll:true});
  }
  document.addEventListener('click',event=>{
    if(!event.target.closest('.search')&&!$('hits').hidden)dismissSearch();
    const button=event.target.closest('button');
    if(!button)return;
    const {code,topic,tag,scope,view,step,subject,open}=button.dataset;
    const keyboard=event.detail===0;
    if(view) {
      switchView(view);
      if(keyboard&&!button.isConnected)focusCurrent();
    }else if(topic){
      choose(topic);
      if(keyboard)focusCurrent();
    }else if(tag){
      navigate('tag:'+tag);
      if(keyboard)$('panelBody').focus({preventScroll:true});
    }else if(code){
      const fromResults=button.closest('#hits');
      navigate(code,button.closest('#all')?'pick':'focus');
      if(fromResults)$('search').blur();
      if(keyboard && (!button.isConnected||fromResults))focusCurrent();
    }else if(step){
      const rows=currentRows();
      const index=(rows.indexOf(active())+Number(step)+rows.length)%rows.length;
      navigate(rows[index].id,'step');
      $('panelBody').querySelector(`[data-step="${step}"]`)?.focus({preventScroll:true});
    }else if(subject)toggleSubject(subject);
    else if(scope){
      remember();state.all=scope==='all';render('scope');
      $('more').querySelector('[aria-pressed=true]').focus({preventScroll:true});
    }else if(button.hasAttribute('data-close'))button.closest('dialog').close();
    else if(open==='picker'||button.id==='concept'||button.id==='browse')openPicker();
    else if(button.id==='legendToggle')$('legend').showModal();
    else if(button.id==='showAll'){hidden.clear();render('filter');$('legend').querySelector('.done').focus()}
    else if(button.id==='goBack')back();
    else if(button.id==='copy')copyStandard();
    else if(button.id==='panelClose')closePanel();
    else if(button.id==='sheetToggle'){
      const folded=$('panel').classList.toggle('folded');
      button.setAttribute('aria-expanded',String(!folded));
      button.textContent=folded?'펼치기':'접기';
    }
  });

  $('stats').textContent=`2022 개정 교육과정의 ${courses.length}과목, 성취기준 ${standards.length}개를 담았습니다.`;
  $('browse').querySelector('span').textContent='개념 '+tags.length+'개';
  $('panelBody').tabIndex=-1;
  $('stage').setAttribute('tabindex','0');
  function linkedStandard() {
    const code=new URLSearchParams(location.hash.slice(1)).get('code');
    return code && standards.find(n=>normalize(n.id)===normalize(code));
  }
  const linked=linkedStandard();
  if(linked){
    state.id=linked.id;
    state.topic=linked.tags[0];
  }
  render(linked?'focus':'initial');
  window.addEventListener('hashchange',()=>{
    const n=linkedStandard();
    if(n)navigate(n.id);
  });
  let frame;
  const observer=new ResizeObserver(()=>{
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      if(state.view==='sky')constellation.render(groups(),state.topic,state.id,false);
      if(state.view==='galaxy')galaxy.render(state.id,hidden,'resize');
      if(!compact() && $('panel').classList.contains('sheet')){
        $('panel').classList.remove('sheet','folded');
        $('trail').textContent=state.topic;
      }
      scheduleBackdrop();
    });
  });
  observer.observe($('sky'));
  observer.observe($('map'));
  observer.observe($('universe'));
  const sheetSize=new ResizeObserver(()=>{
    document.body.style.setProperty('--sheet-height',$('panel').offsetHeight+'px');
  });
  sheetSize.observe($('panel'));
  // 배경은 창 너비가 달라질 때만 다시 그린다. 별을 고를 때는 좌표와 강조만 갱신한다.
  let drawnWidth=0, redraw;
  function refreshBackdrop(){
    const width=$('stars').clientWidth;
    if(width!==drawnWidth){
      drawnWidth=width;
      paintSky($('stars'));
    }
  }
  refreshBackdrop();
  function scheduleBackdrop(){
    clearTimeout(redraw);
    redraw=setTimeout(refreshBackdrop,150);
  }
  window.STDMAP={nodes:galaxy.nodes,links:galaxy.links,tierOf:galaxy.tierOf,focus:navigate};
})();
