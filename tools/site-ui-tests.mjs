// node tools/site-ui-tests.mjs · 기본 브라우저는 헤드리스 Edge. 외부 통신과 실제 클립보드를 사용하지 않는다.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, dirname, extname, sep, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
const require = createRequire(import.meta.url);
let pw;
for (const name of [process.env.JUNGLE_PLAYWRIGHT, 'playwright',
  join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')].filter(Boolean)) {
  try { pw = require(name); break; } catch {}
}
if (!pw) throw Error('Playwright 필요. tools/README.md 참조');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const mime = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml',
  '.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.json':'application/json'};
const server = createServer(async(req,res) => {
  try {
    const path = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if (path.includes('\\') || path.split('/').some(p => p.startsWith('.'))) throw Error('private');
    const file = resolve(root,'.'+path+(path.endsWith('/')?'index.html':''));
    if (!file.startsWith(root+sep)) throw Error('path');
    const data = await readFile(file);
    res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream');
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;
const routes = ["home","overview:map","overview:simulator","overview:compare","overview:guide","overview:dsai","evalplan:chasi","evalplan:lesson","evalplan:eval","evalplan:rubric","evalplan:regexam","evalplan:grade","evalplan:affective","ai:idea","ai:codevar","textbook","fav","swrec","appstore"];
const failures = [];
let browser;
const focus = async el => el.evaluate(node => node === document.activeElement);
const text = async el => (await el.textContent()).trim();
const settle = p => p.evaluate(async () => {
  await document.fonts.ready;
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
});
async function fresh(width, dark = false) {
  const p = await browser.newPage({viewport:{width,height:width<600?844:768},serviceWorkers:'block',
    colorScheme:dark?'dark':'light', reducedMotion:'reduce', locale:'ko-KR', hasTouch:width<=768});
  p.setDefaultTimeout(4500);
  p.on('pageerror', err => failures.push(p.url()+' '+err.message));
  const requests = [];
  await p.addInitScript(() => {
    window.testCopy = [];
    document.execCommand = () => false;
    Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{
      writeText: async str => window.testCopy.push({'text/plain':str}),
      write: async items => {
        const copy = {};
        for (const item of items) for (const type of item.types) copy[type] = await (await item.getType(type)).text();
        window.testCopy.push(copy);
      },
    }});
  });
  await p.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === origin) return route.continue();
    if (url.hostname !== 'generativelanguage.googleapis.com') return route.abort();
    const payload = req.postDataJSON();
    requests.push(payload);
    const sample = {title:'모의 응답 <b>정렬</b>',type:'실습',description:'두 방법을 비교합니다.',
      materials:'카드',tips:'교사 메모',code:'print("<div>")'};
    const data = {ideas:[sample], variations:[sample], problems:[sample]};
    if (JSON.stringify(payload).includes('오래 걸리는 예시')) await new Promise(r => setTimeout(r,180));
    const error = JSON.stringify(payload).includes('실패 예시');
    await route.fulfill({status:error?503:200, headers:{'access-control-allow-origin':origin},
      json:error?{error:{message:'모의 오류'}}:{candidates:[{content:{parts:[{text:JSON.stringify(data)}]}}]}});
  });
  const $ = sel => p.locator(sel);
  const btn = action => $('[data-onclick="'+action+'"]');
  const go = async r => { await p.goto(origin+'/#'+r); await settle(p); };
  const clipboard = async () => {
    await p.waitForFunction(() => window.testCopy.length > 0);
    return p.evaluate(() => window.testCopy.shift());
  };
  await p.goto(origin);
  await p.waitForSelector('#main .home-card');
  await settle(p);
  return {p,$,btn,go,requests,clipboard};
}

async function bounds(p, reason) {
  const result = await p.evaluate(() => {
    const main = document.getElementById('main');
    const visible = e => !!(e.clientWidth && e.clientHeight && e.getClientRects().length);
    const fields = [...main.querySelectorAll('input,textarea,select,[contenteditable=true]')].filter(visible);
    const bad = fields.filter(e => !e.labels?.length && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby'));
    const off = fields.filter(e => {
      if (e.closest('.ov-table-box,.gc-result-table')) return false;
      const r=e.getBoundingClientRect();
      return r.left < -1 || r.right > document.documentElement.clientWidth+1;
    });
    return {
      overflow:document.documentElement.scrollWidth > document.documentElement.clientWidth+1,
      unlabeled:bad.map(e => e.outerHTML.slice(0,100)), offscreen:off.map(e => e.className),
    };
  });
  assert.deepEqual(result,{overflow:false,unlabeled:[],offscreen:[]},reason+' '+JSON.stringify(result));
}
// 도구의 하위 메뉴는 옆으로 넘기지 않아도 보인다. 과목 탭은 standards-ui-tests에서 확인한다.
async function subnav(p, route, width) {
  const section = route.split(':')[0];
  const count = ({overview:6,evalplan:7,ai:2})[section] || 4;
  const layout = await p.locator('#subtabBarInner').evaluate(el => {
    const tabs = [...el.children];
    return {
      rows:[...new Set(tabs.map(t => t.offsetTop))].map(y => tabs.filter(t => t.offsetTop===y).length),
      fits:el.scrollWidth <= el.clientWidth+1 && tabs.every(t => t.scrollWidth <= t.clientWidth+1 && t.offsetHeight >= 44),
      selected:el.querySelectorAll('button[aria-selected="true"][tabindex="0"]').length,
      dots:el.querySelectorAll('.tab-status').length,
    };
  });
  const rows = width<820 && count>4 ? [count-3,3] : [count];
  assert.deepEqual(layout,{rows,fits:true,selected:1,dots:section==='evalplan'?2:0},route+' 하위 메뉴 '+width);
}

async function libraryMenu(p, $, width) {
  const toggle = $('#libraryToggle'), list = $('#libraryLinks'), links = list.locator('a');
  assert.deepEqual(await $('#tabs .tab:not(.tab-suggest)').allTextContents(),['교육과정','성취기준','수업·평가','AI 도구','자료실']);
  assert.equal(await $('#tabs [aria-expanded]').count(),1);
  assert.ok(await list.isHidden());
  assert.equal(await toggle.getAttribute('aria-current'),'true');
  assert.equal(await $('#subtabBarInner').getAttribute('aria-label'),'자료실');
  await toggle.press('ArrowUp');
  assert.ok(await focus(links.last()));
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  await contrast(p,'자료실 목록 '+width);
  await p.keyboard.press('ArrowDown');
  assert.ok(await focus(links.first()));
  await p.keyboard.press('Escape');
  assert.ok(await focus(toggle));
  assert.ok(await list.isHidden());
  await toggle.click();
  await links.last().press('Tab');
  assert.ok(await focus($('.tab-suggest')));
  assert.ok(await list.isHidden());
  await toggle.click();
  await p.mouse.click(5,5);
  assert.ok(await list.isHidden());
  await toggle.press('ArrowDown');
  await p.keyboard.press('Enter');
  const active = $('#subtabBarInner .subtab.active');
  assert.equal(new URL(p.url()).hash,'#textbook');
  assert.ok(await focus(active));
  for (const [key, hash] of [['ArrowRight','fav'],['End','appstore'],['ArrowLeft','swrec']]) {
    await p.keyboard.press(key);
    assert.equal(new URL(p.url()).hash,'#'+hash);
    assert.ok(await focus(active));
  }
  await p.goBack();
  await $('#libraryLinks a[aria-current="page"][href="#appstore"]').waitFor({state:'attached'});
  await p.goForward();
  await p.reload();
  await $('#libraryLinks a[aria-current="page"][href="#swrec"]').waitFor({state:'attached'});
  assert.equal(await text(active),'추천 SW');
  await $('#tabs [data-section="overview"]').click();
  assert.equal(await toggle.getAttribute('aria-current'),'false');
  await p.goto(origin+'/#overview:unknown');
  await settle(p);
  assert.equal(await text(active),'한눈에 보기');
  await active.press('End');
  await p.keyboard.press('ArrowRight');
  assert.equal(new URL(p.url()).hash,'#overview:map');
  assert.equal(p.context().pages().length,1,'화살표 이동으로 새 창이 열렸다');
  await toggle.click();
  await p.setViewportSize({width:819,height:768});
  await p.waitForFunction(() => document.getElementById('libraryToggle').getAttribute('aria-expanded')==='false');
  await p.setViewportSize({width,height:768});
}

async function routesAndMenu(width) {
  const {p,$,go,btn,requests} = await fresh(width,width===768||width===320||width===1280);
  const titles = new Set();
  for (const route of routes) {
    if (route!=='home') await go(route);
    await bounds(p,route+' '+width);
    if (route!=='home') await subnav(p,route,width);
    if ([390,1366,320,768,1280].includes(width)) await contrast(p,route+' '+width);
    assert.ok(await $('#main').evaluate(e => e.innerText.length > 18),route);
    titles.add(await p.title());
  }
  assert.equal(titles.size,routes.length,'각 도구의 브라우저 제목을 구분해야 함');
  assert.equal(requests.length,0);
  const before = p.url();
  await $('.skip-link').focus();
  await p.keyboard.press('Enter');
  assert.ok(await focus($('#main')));
  assert.equal(p.url(),before,'건너뛰기가 라우트를 변경함');
  if (width < 820) {
    const menu = $('#hamburger');
    await menu.focus();
    await p.keyboard.press('Enter');
    assert.equal(await menu.getAttribute('aria-expanded'),'true');
    await contrast(p,'모바일 메뉴 '+width);
    await p.keyboard.press('Shift+Tab');
    assert.ok(await $('#navDrawer').evaluate(e => e.contains(document.activeElement)));
    await p.keyboard.press('Escape');
    await $('#navDrawer').waitFor({state:'hidden'});
    assert.ok(await focus(menu));
    await menu.click();
    const dark = await $('html').getAttribute('data-theme');
    const themeAction = dark==='dark'?'라이트 모드로 바꾸기':'다크 모드로 바꾸기';
    await $('#navDrawer').getByRole('button',{name:themeAction,exact:true}).click();
    assert.notEqual(await $('html').getAttribute('data-theme'),dark);
    assert.ok(await focus($('.nav-theme')));
    assert.notEqual(await text($('.nav-theme')),themeAction);
    await $('#navDrawer').getByRole('button',{name:'AI 수업 아이디어'}).click();
    await $('#aiideaTopic').waitFor();
    assert.equal(await menu.getAttribute('aria-expanded'),'false');
    await menu.click();
    await $('#navDrawer').getByRole('button',{name:'교과서',exact:true}).click();
    await $('#tbkSearch').waitFor();
    assert.ok(await $('#navDrawer').isHidden());
    await menu.click();
    await p.setViewportSize({width:820,height:768});
    await $('#navDrawer').waitFor({state:'hidden'});
    assert.equal(await menu.getAttribute('aria-expanded'),'false');
  } else {
    assert.ok(await $('#tabs').evaluate(el => el.scrollWidth <= el.clientWidth+1));
    assert.ok(await $('#hamburger').isHidden());
    await libraryMenu(p,$,width);
  }
  await go('home');
  assert.equal(await $('.home-quick button').count(),4);
  assert.equal(await $('.home-galaxy').count(),1);
  await btn('app:focusSearch').first().click();
  assert.ok(await focus($('#searchInput')));
  await p.close();
  console.log(width+'px · '+titles.size+'개 화면, 본문 이동, 메뉴 통과');
}

// 보이는 단색 면의 글자 위주로 검사한다. 투명 배경·이미지·장식·호버 등은 별도로 눈으로 확인한다.
async function contrast(p, name) {
  const failures = await p.evaluate(() => {
    const rgb = color => color.match(/[\d.]+/g)?.map(Number);
    const luminance = rgb => rgb.slice(0,3).map(n=>n/255).map(v=>v<=0.04045?v/12.92:((v+.055)/1.055)**2.4)
      .reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],.05);
    const errors = [];
    for (const el of document.querySelectorAll('#main *, .home-cover *, .ctx-bar *, .header *, .subtab-bar *, .site-footer *, .nav-drawer *')) {
      if (el.closest('svg, .sr-only, [hidden], option') || el.getBoundingClientRect().height<=1) continue;
      const content = [...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue.trim()).join('');
      if (!content || el.closest(':disabled')) continue;
      const style = getComputedStyle(el), ink = rgb(style.color);
      if (ink?.length!==3) continue;
      let paper;
      for (let node=el;node;node=node.parentElement) {
        const css = getComputedStyle(node);
        if (css.backgroundImage!=='none') break;
        const bg = rgb(css.backgroundColor);
        if (bg?.[3]===0) continue;
        if (bg?.length===3) paper = bg;
        break;
      }
      if (!paper) continue;
      const lum = luminance(ink) / luminance(paper);
      const ratio = Math.max(lum,1/lum);
      const size = parseFloat(style.fontSize);
      const large = size>=24 || (size>=18.67 && Number(style.fontWeight)>=700);
      if (ratio < (large ? 3 : 4.5)) errors.push([el.className,content.slice(0,24),ratio.toFixed(2)]);
    }
    return errors.slice(0,5);
  });
  assert.deepEqual(failures,[],name+' 텍스트 대비 '+JSON.stringify(failures));
}

async function directory(width) {
  const {p,$,go} = await fresh(width);
  const cards = $('.home-nav button.home-card');
  assert.equal(await cards.count(),25);
  const visited = [];
  for (let i=0;i<25;i++) {
    await cards.nth(i).click();
    await settle(p);
    const route = new URL(p.url()).hash.slice(1);
    assert.ok(route && route!=='home');
    visited.push(route);
    await go('home');
  }
  const expected = [...routes.slice(1),'middle','high','ai','ds','cs','prog','sw'];
  assert.deepEqual(visited.sort(),expected.sort());
  await p.close();
  console.log(width+'px · 홈의 25개 목적지 이동 통과');
}

async function curriculum(width) {
  const {p,$,go,btn} = await fresh(width,width===320);
  await go('overview:map');
  const original = p.url();
  const assertJump = async (target, pinned) => {
    const bar = await $(pinned).boundingBox(), rect = await target.boundingBox();
    assert.ok(await focus(target));
    assert.ok(rect.y >= bar.y + bar.height + 12 && rect.y + rect.height < p.viewportSize().height,
      '목차로 이동한 제목과 상단 메뉴 사이 여백 '+width+'px, 제목 '+rect.y+', 메뉴 아래 '+(bar.y+bar.height));
  };
  const jumps = btn('ov:jumpSection');
  for (let i=0;i<3;i++) {
    const jump = jumps.nth(i);
    await jump.click();
    const target = $('#'+await jump.getAttribute('aria-controls'));
    await assertJump(target, width<820 ? '.header' : '#subtabBar');
    assert.equal(p.url(),original);
  }
  await go('overview:compare');
  const domain = btn('ov:jumpDomain').nth(2);
  await domain.click();
  await assertJump($('#'+await domain.getAttribute('aria-controls')),'.cmp-domain-nav');
  await go('overview:guide');
  const a = $('#guideFirst'), b = $('#guideSecond');
  const expected = await p.evaluate(() => Object.fromEntries(window.SUBJECTS
    .filter(s=>s.domains?.length && s.id!=='middle')
    .map(s=>[s.id,s.domains.map(d=>d.items.length)])));
  assert.equal(await a.locator('option').count(),Object.keys(expected).length);
  await a.selectOption('ai');
  assert.equal(await b.inputValue(),'ds');
  for (const first of Object.keys(expected)) {
    await a.selectOption(first);
    for (const second of Object.keys(expected).filter(id=>id!==first)) {
      await b.selectOption(second);
      const actual = await $('.guide-chart').evaluateAll(nodes => nodes.map(node => ({
        id:node.dataset.course,
        counts:[...node.querySelectorAll('li')].map(row=>row.querySelectorAll('i').length),
        total:parseInt(node.querySelector('header strong').textContent),
        wraps:[...node.querySelectorAll('.guide-dots')].some(group => group.clientHeight>12),
      })));
      assert.deepEqual(actual,[first,second].map(id => ({
        id,counts:expected[id],total:expected[id].reduce((a,b)=>a+b,0),wraps:false,
      })));
    }
  }
  await bounds(p,'과목 비교 '+width);
  await $('.guide-action').click();
  await $('#simBody').waitFor();
  await go('textbook');
  const textbookTabs = btn('tb:switch');
  await textbookTabs.last().click();
  assert.equal(await textbookTabs.first().getAttribute('aria-pressed'),'false');
  assert.equal(await textbookTabs.last().getAttribute('aria-pressed'),'true');
  await bounds(p,'고시외 과목 '+width);
  await p.close();
  console.log(width+'px · 교육과정 바로가기, 비교 30쌍, 편성 이동과 교과서 탭 통과');
}

async function toolsAndLibrary(width) {
  const {p,$,btn,go,clipboard} = await fresh(width,width===768);
  await go('overview:simulator');
  assert.ok(await btn('sim:copy').isDisabled());
  const add = btn('sim:mobDrop');
  await add.nth(1).focus();
  await p.keyboard.press('Enter');
  const picker = $('#simPicker');
  await picker.waitFor();
  await p.keyboard.press('Escape');
  assert.ok(await focus(add.nth(1)));
  await add.nth(1).click();
  await btn('sim:pick').first().click();
  assert.ok(await picker.isHidden());
  await $('.sim-credit-select').first().selectOption('5');
  await $('#sp_s1').click();
  assert.equal(await $('#sp_s1').getAttribute('aria-pressed'),'true');
  await add.first().click();
  assert.deepEqual(await $('.sim-credit-select').evaluateAll(list=>list.map(s=>s.value)),['5','5']);
  assert.equal(await text($('.sim-sum-total')),'총 5학점');
  await btn('sim:copy').click();
  assert.match((await clipboard())['text/plain'],/정보/);
  await btn('sim:reset').click();
  await $('.ui-confirm .sec').click();
  assert.equal(await text($('.sim-sum-total')),'총 5학점');
  await btn('sim:reset').click();
  await $('.ui-confirm .pri').click();
  assert.equal(await text($('.sim-sum-total')),'총 0학점');

  for (const [route,id,clear] of [['fav','siteSearch','rs:reset'],['swrec','softwareSearch','rs:clear'],['appstore','appSearch','rs:clear']]) {
    await go(route);
    const search = $('#'+id);
    const counter = $('.rs-result-count');
    const all = await text(counter);
    assert.match(all,/[1-9]\d*개/);
    await search.fill('이름에 전혀 없는 항목 0000');
    assert.match(await text(counter),/0개/);
    assert.ok(await focus(search));
    await btn(clear).click();
    assert.ok(await focus(search));
    assert.equal(await text(counter),all);
    if (route==='swrec') {
      await search.fill('무료');
      assert.equal(await btn('rs:os').first().getAttribute('aria-pressed'),'true');
      await $('[data-filter="windows"]').click();
      assert.equal(await $('[data-filter="windows"]').getAttribute('aria-pressed'),'true');
      const rows = await $('[data-words]:visible').evaluateAll(items => items.map(e=>[e.closest('[data-os]').dataset.os,e.dataset.words]));
      assert.ok(rows.length && rows.every(([os,words]) => os==='windows' && words.includes('무료')));
      await btn(clear).click();
      assert.equal(await text(counter),all);
    } else {
      if (route==='appstore') {
        const term = await text($('article .astore-card-name, article .astore-card-title, article h3').first());
        await search.fill(term);
        assert.ok(await $('article.astore-card:visible').count());
      } else {
        await btn('rs:category').nth(1).click();
        assert.notEqual(await text(counter),all);
      }
      const copy = $('[data-onclick="rs:copyLink"]:visible').first();
      const target = await copy.getAttribute('data-url');
      const pageUrl = p.url();
      await copy.click();
      assert.equal((await clipboard())['text/plain'],target);
      assert.equal(p.url(),pageUrl);
      assert.equal(p.context().pages().length,1);
    }
    await bounds(p,route+' 필터 '+width);
  }
  await p.close();
  console.log(width+'px · 학점 편성, 분반, 복사, 자료 필터와 주소 복사 통과');
}

async function plans(width) {
  const {p,$,btn,go,clipboard} = await fresh(width,width===320);
  const jump = async (input,row,index) => {
    await $(input).selectOption(String(index));
    await settle(p);
    assert.ok(await focus(row));
    const rect = await row.boundingBox(), bar = await $(input).locator('..').boundingBox();
    assert.ok(rect.y >= bar.y + bar.height - 1 && rect.y < 240,'고정 메뉴에 이동한 행이 가려짐');
    const pinned = await $(width < 820 ? '.header' : '#subtabBar').boundingBox();
    assert.ok(Math.abs(bar.y - (pinned.y + pinned.height)) <= 1,'고정된 메뉴와 행 이동 사이 간격');
  };
  const cancel = async () => {
    await $('.ui-confirm').waitFor();
    await p.keyboard.press('Escape');
    await $('.ui-confirm').waitFor({state:'hidden'});
  };
  await $('.home-quick').getByText('이번 학기 계획').click();
  await btn('lp:generate').click();
  const row = $('.lp-table tr[data-row="8"]');
  await bounds(p,'수업계획 편집 '+width);
  const count = await $('.lp-table tbody tr').count();
  if (width<=1080) await jump('#lpJump',row,8);
  else assert.ok(await $('#lpJump').isHidden());
  const field = row.locator('textarea');
  const written = '카드 8장으로 두 방법 비교하기 <정렬>';
  await field.fill(written);
  await row.locator('.lp-multi summary').first().click();
  await row.locator('.lp-multi input').first().check();
  await row.locator('.lp-multi summary').first().click();
  await row.locator('.lp-del-row').click();
  await cancel();
  assert.equal(await field.inputValue(),written);
  await $(width<=1080?'.plan-jump [data-onclick="lp:copy"]':'.lp-copy-btn').click();
  const plan = await clipboard();
  assert.ok(plan['text/html'].includes('&lt;정렬&gt;'));
  assert.ok(plan['text/plain'].includes(written));
  assert.equal(plan['text/plain'].trim().split('\n').length,count+1);
  assert.equal(plan['text/plain'].split('\n')[0].split('\t').length,6);
  await go('home');
  assert.match(await text($('.home-recent')), new RegExp('수업계획\\s*'+count+'주'));
  await $('.recent-plan button').first().click();
  assert.equal(await field.inputValue(),written);
  await go('evalplan:eval');
  await btn('ev:generate').click();
  await bounds(p,'평가계획 편집 '+width);
  await $('#choice_0').fill('70');
  await $('#essay_0').fill('30');
  assert.match(await text($('#evalScoreSum_0')),/100점/);
  await go('evalplan:regexam');
  const first = $('.regexam-score-input').first();
  await first.fill('4');
  await $('.regexam-level-sel').first().selectOption('상');
  for (const id of ['regExamTotal','regExamTotalFoot','regExamLiveTotal']) assert.equal(await text($('#'+id)),'4점');
  assert.match(await text($('#regExamHint')), /96점 부족/);
  assert.match(await text($('.regexam-sum-item').first()),/1문항\s*4점/);
  await bounds(p,'정기시험 편집 '+width);
  const last = $('.regexam-table tr[data-question="19"]');
  if (width<=760) await jump('#rxJump',last,19);
  await last.locator('.regexam-score-input').fill('96');
  assert.equal(await text($('#regExamTotalFoot')),'100점');
  assert.match(await text($('#regExamHint')), /같습니다/);
  await $('[data-onchange="rx:count"]').selectOption('15');
  await cancel();
  assert.equal(await $('[data-onchange="rx:count"]').inputValue(),'20');
  assert.equal(await last.locator('.regexam-score-input').inputValue(),'96');
  await go('evalplan:rubric');
  await btn('rubric:openModal').click();
  await $('#stdPickerModal .eval-std-chk').first().check();
  await $('#stdPickerConfirmBtn').click();
  await $('#rubricName').fill('정렬 과정 설명');
  await $('#rubricTotal').fill('20');
  await $('#rubricBase').fill('5');
  await $('#rubricTask').fill('순서 설명하기');
  await btn('rubric:generate').click();
  await $('.rubric-score-input').first().fill('20');
  assert.equal(await text($('#rubricScores')),'20점');
  assert.equal(await text($('.rubric-row-max')),'최고 20점');
  const task = '단계별로 설명 <정렬>';
  await $('[data-oninput="rubric:rowText"]').first().fill(task);
  await btn('rubric:addRow').first().click();
  await btn('rubric:removeRow').first().click();
  await cancel();
  await bounds(p,'루브릭 편집 '+width);
  await btn('rubric:copy2').click();
  assert.ok((await clipboard())['text/html'].includes('&lt;정렬&gt;'));
  await go('evalplan:chasi');
  const total = $('.chasi-result-total strong');
  assert.ok(await total.evaluate(e => e.offsetHeight <= parseFloat(getComputedStyle(e).fontSize)*1.8));
  await go('evalplan:grade');
  const choose = p.waitForEvent('filechooser');
  await btn('gc:openCsv').focus();
  await p.keyboard.press('Enter');
  await (await choose).setFiles([]);
  await $('#gcFillN').fill('2');
  await btn('gc:fill').click();
  const students = $('.gc-input-table tbody tr');
  assert.equal(await students.count(),2);
  for (const [i,scores] of [[0,[100,100,40]],[1,[80,90,35]]]) {
    const fields = students.nth(i).locator('input[type="number"]');
    for (const [j,score] of scores.entries()) await fields.nth(j).fill(String(score));
  }
  await btn('gc:del').first().click();
  await cancel();
  assert.equal(await students.count(),2);
  await btn('gc:calc').click();
  await $('#gcResult').waitFor();
  await bounds(p,'성적 산출 '+width);
  assert.equal(await $('.gc-result-table thead tr').evaluate(e => getComputedStyle(e).display),'table-row');
  assert.deepEqual(await $('.gc-r-total').allTextContents(),['100','86']);
  await p.reload();
  await $('#gcFillN').waitFor();
  assert.equal(await $('.gc-r-total').count(),0);
  assert.equal(await $('.gc-input-table tbody input[type=number]').count(),0);
  await p.close();
  console.log(width+'px · 수업계획과 복사, 평가계획, 출제 합계, 루브릭, 차시, 성적 산출 통과');
}

async function prompts(width) {
  const {p,$,btn,go,requests,clipboard} = await fresh(width,width<500);
  for (const [route,field,action,tool] of [
    ['ai:idea','#aiideaTopic','ai','aiidea'],
    ['ai:codevar','#codevarSource','cv','codevar'],
  ]) {
    await go(route);
    const start = requests.length;
    const source = $(field), preview = $('#promptText'), copy = $('#promptCopy');
    const submit = btn(action+':generate');
    assert.ok(await copy.isDisabled());
    assert.ok(await $('#geminiKeyInput').isHidden());
    await btn(action+':example').click();
    assert.ok((await source.inputValue()).length > 4);
    assert.ok(await $('#promptExample').isHidden());
    assert.ok(await copy.isEnabled());
    const value = '정렬 </textarea><b>카드</b>';
    await source.fill(value);
    assert.equal(await $('#promptText b').count(),0);
    if (action === 'ai') {
      for (const kind of ['grade','time','count']) {
        const next = btn('ai:'+kind).nth(1);
        await next.click();
        assert.equal(await next.getAttribute('aria-pressed'),'true');
      }
      assert.match(await text(preview),/고등학교.*2차시.*4개/);
    } else {
      const mode = btn('cv:mode');
      await mode.last().click();
      assert.equal(await source.inputValue(),'');
      await source.fill('반복문 연습');
      await mode.first().click();
      assert.equal(await source.inputValue(),value);
      await mode.last().click();
      assert.equal(await source.inputValue(),'반복문 연습');
      await mode.first().click();
    }
    await copy.click();
    const copied = (await clipboard())['text/plain'];
    assert.ok(copied.includes(value));
    assert.equal(copied,await text(preview));
    await $('.gemini-key-panel summary').click();
    await $('#geminiKeyInput').fill('mock-local-only');
    assert.equal(requests.length,start,'직접 생성을 누르기 전에 외부 요청이 발생함');
    assert.ok(!copied.includes('mock-local-only'));
    await submit.click();
    const result = $('#'+tool+'Results');
    await p.waitForFunction(() => document.querySelector('.gemini-generate button')?.getAttribute('aria-busy')==='false');
    assert.equal(requests.length,start+1);
    assert.ok(await result.isVisible(),await text($('#'+tool+'Error')));
    assert.match(await text(result),/모의 응답 <b>정렬<\/b>/);
    assert.equal(await result.locator('b').count(),0);
    await btn(action==='ai'?'ai:copyCard':'cv:copy').first().click();
    assert.match((await clipboard())['text/plain'],action==='ai'?/카드/:/print\("<div>"\)/);
    await bounds(p,route+' 생성 결과');
    await source.fill('오래 걸리는 예시');
    assert.ok(await result.isHidden());
    await submit.click();
    await source.fill('새로 쓴 초안');
    await p.waitForFunction(() => !document.querySelector('.gemini-generate button').disabled);
    assert.ok(await result.isHidden(),'이전 답변이 새 입력 위에 표시됨');
    assert.match(await text(preview),/새로 쓴 초안/);
    await source.fill('실패 예시');
    await submit.click();
    await $('#'+tool+'Error').waitFor();
    assert.match(await text($('#'+tool+'Error')),/모의 오류/);
    assert.equal(await source.inputValue(),'실패 예시');
    assert.ok(!await p.evaluate(() => JSON.stringify(localStorage).includes('mock-local-only')));
    // 저장소가 삭제를 거절하면 성공 메시지가 경고를 덮지 않아야 한다.
    if (action==='ai') await p.evaluate(() => {
      const original = Storage.prototype.removeItem;
      Storage.prototype.removeItem = function(key) {
        if (key==='jungle_gemini_api_key') throw new DOMException('모의 차단','SecurityError');
        return original.call(this,key);
      };
      window.restoreRemoval = () => { Storage.prototype.removeItem = original; };
    });
    await btn('gem:delKey').click();
    assert.equal(await $('#geminiKeyInput').inputValue(),'');
    if (action==='ai') {
      assert.match(await text($('.ui-toast.err')),/키 저장 상태를 변경하지 못했습니다/);
      await p.evaluate(() => window.restoreRemoval());
    } else assert.match(await text($('.ui-toast')),/API 키를 지웠습니다/);
  }
  assert.equal(requests.length,6);
  await p.close();
  console.log(width+'px · 키 없는 요청문, 복사, 직접 생성, 지연·오류 응답 통과');
}

try {
  browser = await pw.chromium.launch({channel:process.env.JUNGLE_BROWSER||'msedge',headless:true});
  for (const w of [390,1280,320,768,819,820,1024,1220,1366]) await routesAndMenu(w);
  for (const w of [390,1280,320,768]) {
    await curriculum(w);
    await plans(w);
    await toolsAndLibrary(w);
    if (w===390 || w===1280) {
      await directory(w);
      await prompts(w);
    }
  }
  assert.deepEqual(failures,[]);
  console.log('정글 화면 검증 완료');
} finally { await browser?.close(); server.close(); }
