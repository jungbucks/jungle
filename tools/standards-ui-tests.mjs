import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {resolve, dirname, extname, sep, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
const require=createRequire(import.meta.url);
let pw;
for (const name of [process.env.JUNGLE_PLAYWRIGHT,'playwright',join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')].filter(Boolean)) {try {pw=require(name);break;} catch {}}
if(!pw) throw Error('Playwright 필요: tools/README.md 참조');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const server=createServer(async(req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(name.split('/').some(p=>p.startsWith('.')))throw Error('private');const file=resolve(root,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(root+sep))throw Error('path');const data=await readFile(file);res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.woff2':'font/woff2'})[extname(file)]||'application/octet-stream');res.end(data);}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
// 과목 탭도 수업·평가의 버튼 크기와 선택 표현을 따른다. 선택 유형은 넓은 화면에서만 보인다.
async function checkSubjectTabs(browser, base) {
 const page=await browser.newPage({serviceWorkers:'block',reducedMotion:'reduce',locale:'ko-KR'});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 const bar=page.locator('#subtabBarInner');
 const active=bar.locator('[aria-selected="true"]');
 const measure=()=>bar.evaluate(el=>{
  const buttons=Array.from(el.children);
  const current=buttons.find(b=>b.getAttribute('aria-selected')==='true');
  const selected=getComputedStyle(current), other=getComputedStyle(buttons.find(b=>b!==current));
  return {
   style:[selected.fontFamily,selected.fontSize,selected.fontWeight,other.fontWeight,selected.borderRadius,selected.borderBottomWidth],
   rows:[...new Set(buttons.map(b=>b.offsetTop))].map(y=>buttons.filter(b=>b.offsetTop===y).length),
   fits:el.scrollWidth<=el.clientWidth+1 && buttons.every(b=>b.offsetHeight>=44 && b.scrollWidth<=b.clientWidth+1),
   wide:el.clientWidth>=1200,
   types:[...el.querySelectorAll('.subtab-qualifier')].filter(t=>t.offsetWidth).length,
   wrapped:buttons.some(b=>b.querySelector('.subtab-label').offsetHeight>28),
  };
 });
 await page.goto(base+'/#evalplan:lesson');
 await active.waitFor();
 await page.evaluate(()=>document.fonts.ready);
 const sizes=[1366,1215,1200,1024,820,819,768,390,385,360,320];
 const styles=new Map();
 for(const width of sizes){
  await page.setViewportSize({width,height:800});
  styles.set(width,(await measure()).style);
 }
 await page.goto(base+'/#high');
 await page.getByRole('tablist',{name:'성취기준 과목'}).waitFor();
 for(const width of sizes){
  await page.setViewportSize({width,height:800});
  const info=await measure();
  assert.deepEqual(info.style,styles.get(width),'다른 메뉴와 과목 탭의 크기·굵기·선택 표시가 다름 '+width);
  assert.deepEqual(info.rows,width<820?[4,3]:[7],width+'px 과목 탭 줄 수');
  assert.ok(info.fits&&!info.wrapped,width+'px 과목 탭 잘림 또는 줄바꿈');
  assert.equal(info.types,info.wide?6:0,'선택 유형 표시 '+width);
  assert.equal(await bar.getByRole('tab',{name:'고등학교 정보 (일반선택)',exact:true}).count(),1);
 }
 const input=page.locator('#searchInput');
 await input.fill('알고리즘');
 await page.locator('[data-scope="subject"][aria-pressed="true"]').waitFor();
 await active.focus();
 for(const [key,id] of [['ArrowRight','ai'],['End','prog'],['ArrowRight','middle'],['ArrowLeft','prog'],['Home','middle']]){
  await page.keyboard.press(key);
  assert.equal(new URL(page.url()).hash.split('?')[0],'#'+id);
  assert.ok(await active.evaluate(el=>el===document.activeElement && el.tabIndex===0));
  assert.equal(await input.inputValue(),'알고리즘');
 }
 await page.goBack();
 await page.reload();
 await bar.getByRole('tab',{name:'프로그래밍 (전문교과)',selected:true}).waitFor();
 assert.equal(await input.inputValue(),'알고리즘');
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('과목 탭 '+sizes.length+'개 폭 · 서체·전체 이름·배치·키보드·검색어·방문 기록 PASS');
}

let browser;
try {
 browser=await pw.chromium.launch({channel:process.env.JUNGLE_BROWSER||'msedge',headless:true});
 await mkdir(join(root,'.ui-review'),{recursive:true});
 const base='http://127.0.0.1:'+server.address().port;
 await checkSubjectTabs(browser,base);
 for(const width of [360,1280]) {
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await context.newPage(), errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);
  await page.evaluate(async()=>{await document.fonts.ready;await document.querySelector('.cover-tree').decode();});
  assert.ok(await page.evaluate(()=>{
   const box=s=>document.querySelector(s).getBoundingClientRect();
   const art=box('.cover-tree'), word=box('.hero-wordmark'), search=box('#searchInput');
   return art.width>0 && art.height>0 && word.right<=art.left &&
     (art.bottom<=search.top || search.right<=art.left) && box('#subtabBar').height===0;
  }),'홈 그림은 로고와 검색창을 가리지 않는다');
  const quick=page.locator('.home-quick button, .cover-lucky');
  assert.equal(await quick.count(),5);
  const iconMotions=button=>button.evaluate(el=>el.querySelector('.ki').getAnimations({subtree:true}).length);
  await quick.first().hover();
  assert.equal(await iconMotions(quick.first()),0,'동작 줄이기에서는 정지');
  await page.mouse.move(1,1);
  await page.emulateMedia({reducedMotion:'no-preference'});
  for(const btn of await quick.all()){
   await btn.hover();
   assert.ok(await iconMotions(btn)>0,await btn.innerText());
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('#searchInput').fill('알고리즘');
  await page.waitForFunction(()=>document.querySelectorAll('.std-card').length>0);
  assert.equal(await page.locator('[data-scope="all"]').getAttribute('aria-pressed'),'true');
  const tabs=page.locator('#subtabBarInner [role="tab"]');
  assert.equal(await tabs.count(),7);
  assert.equal(await page.locator('#subtabBarInner [aria-selected="true"]').count(),0);
  assert.equal(await tabs.evaluateAll(ts=>new Set(ts.map(t=>getComputedStyle(t).backgroundColor)).size),1,'전체 검색에서 특정 과목의 선택 배경이 남음');
  // 테마 변경은 탭을 다시 그려도 과목 검색 범위에 영향을 주지 않는다.
  const theme=await page.locator('html').getAttribute('data-theme');
  await page.emulateMedia({colorScheme:theme==='dark'?'light':'dark'});
  await page.waitForFunction(old=>document.documentElement.getAttribute('data-theme')!==old,theme);
  assert.equal(await page.locator('#subtabBarInner [aria-selected="true"]').count(),0,'테마 전환 후 전체 검색 유지');
  await page.emulateMedia({colorScheme:theme==='dark'?'dark':'light'});
  await page.waitForFunction(old=>(document.documentElement.getAttribute('data-theme')==='dark')===(old==='dark'),theme);
  const all=await page.locator('.std-card').count();
  await page.locator('[data-scope="subject"]').click();
  assert.equal(await tabs.first().getAttribute('aria-selected'),'true');
  assert.equal(await tabs.evaluateAll(ts=>new Set(ts.map(t=>getComputedStyle(t).backgroundColor)).size),2,'과목 검색 시 선택 배경 복원');
  const current=await page.locator('.std-card').count();assert.ok(current>0 && current<all);
  assert.equal(await page.locator('#searchInput').inputValue(),'알고리즘');
  const sid=await page.evaluate(()=>SUBJECTS[1].id);
  assert.ok(await page.locator('.card-chk').evaluateAll((els,sid)=>els.every(e=>e.dataset.sid===sid),sid));
  await page.locator('[data-scope="all"]').click();assert.equal(await page.locator('.std-card').count(),all);
  assert.equal(await page.locator('.std-study:visible,.domain-expl:visible,.domain-cs:visible,.study-links').count(),0);
  const actions=page.locator('.domain-header .domain-actions').first();
  assert.equal(await actions.locator('button:visible').count(),4);
  assert.equal(await actions.locator('button').evaluateAll(btns=>new Set(btns.map(b=>b.offsetTop)).size),1,'영역별 작업은 한 줄에 표시');
  assert.equal(await actions.locator('.domain-copy-btn').innerText(),'결과 복사');
  assert.equal(await page.locator('.search-scope-banner strong').innerText(),all+'개');
  // 정확한 코드를 검색해도 원문만 표시한다. 자료는 요청한 기준에서 한 번만 만든다.
  await page.locator('#searchInput').fill('12정0302');
  const sortCard=page.locator('.std-card').filter({has:page.locator('[data-code="[12정03-02]"]')});
  await page.waitForFunction(()=>document.querySelectorAll('.std-card').length===1);
  const study=sortCard.locator('.study-toggle');
  assert.equal(await study.getAttribute('aria-expanded'),'false');
  assert.equal(await sortCard.locator('.study-links').count(),0);
  await study.press('Enter');
  assert.equal(await study.getAttribute('aria-expanded'),'true');
  const mapLink=sortCard.locator('a[href^="std-map/"]');
  assert.equal(decodeURIComponent(await mapLink.getAttribute('href')),'std-map/index.html#code=[12정03-02]');
  assert.ok(await sortCard.getByText('한눈에 보는 정렬 실험실',{exact:false}).isVisible());
  await mapLink.press('Escape');
  assert.ok(await study.evaluate(el=>el===document.activeElement));
  assert.equal(await sortCard.locator('.std-study').isVisible(),false);
  await study.click();
  assert.equal(await sortCard.locator('.study-links').count(),1);
  await sortCard.locator('[data-onclick="app:relatedStd"][data-code="[9정03-03]"]').click();
  assert.equal(await page.locator('#searchInput').inputValue(),'[9정03-03]');
  assert.equal(await page.locator('.std-study:visible').count(),0);
  await page.goto(base+'/#'+sid);await page.reload();
  await page.locator('[data-scope="subject"][aria-pressed="true"]').waitFor();
  await page.locator('#searchInput').fill('인공 지능');await page.waitForTimeout(220);
  assert.equal(await page.locator('[data-scope="subject"]').getAttribute('aria-pressed'),'true');
  await page.locator('#searchClear').click();
  assert.equal(await page.locator('.std-explanation').count(),0);
  const card=page.locator('.std-card').first();
  const code=await card.locator('.card-chk').getAttribute('data-code');
  assert.equal(await card.locator('.card-chk').getAttribute('aria-label'),code+' 성취기준 담기');
  const section=card.locator('xpath=ancestor::*[contains(@class,"domain-section")]');
  const content=section.getByRole('button',{name:'내용 체계',exact:true});
  assert.ok(await content.isVisible());
  await section.locator('.domain-toggle').click();
  assert.equal(await card.isVisible(),false);
  assert.ok(await content.isVisible());
  await content.press('Enter');
  assert.ok(await card.isVisible());
  assert.ok(await section.locator('.domain-cs').isVisible());
  await section.locator('[data-onclick="app:copyCs"]').press('Escape');
  assert.equal(await content.getAttribute('aria-expanded'),'false');
  assert.ok(await content.evaluate(el=>el===document.activeElement));
  const explanationButton=section.getByRole('button',{name:/^해설 \d+/});
  await explanationButton.focus();await page.keyboard.press('Enter');
  assert.equal(await explanationButton.getAttribute('aria-expanded'),'true');
  assert.ok(await section.locator('.domain-expl').isVisible());
  assert.equal(await section.locator('.domain-expl-tx').first().innerText(),await page.evaluate(code=>ACHV_EXPL[code],code));
  await explanationButton.press('Escape');assert.equal(await explanationButton.getAttribute('aria-expanded'),'false');
  await explanationButton.click();
  await section.locator('.domain-toggle').click();
  assert.equal(await explanationButton.getAttribute('aria-expanded'),'false');
  await section.locator('.domain-toggle').click();
  // ABCDE 성취수준 모달: ESC로 닫히고 연 버튼으로 포커스가 돌아온다
  const achvButton=section.locator('.achv-btn');
  if(await achvButton.count()){await achvButton.click();assert.ok(await page.locator('#achvOverlay .achv-modal').isVisible());
   await page.keyboard.press('Escape');assert.equal(await page.locator('#achvOverlay').isVisible(),false);
   assert.ok(await achvButton.evaluate(el=>el===document.activeElement));}
  assert.equal(await card.locator('.std-text').innerText(),await card.locator('.card-chk').getAttribute('data-text'));
  await page.screenshot({path:join(root,'.ui-review','standards-'+width+'.png')});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator('footer').scrollIntoViewIfNeeded();
  const footerHeight=(await page.locator('footer').boundingBox()).height;
  // v89부터 추가된 이용 조건 한 줄과 그 위 간격은 따로 확인한다.
  const legalHeight=await page.locator('.site-footer-legal').evaluate(el=>el.offsetHeight+parseFloat(getComputedStyle(el).marginTop));
  assert.ok(legalHeight>0 && legalHeight<=32,'legal summary height: '+legalHeight);
  assert.ok(footerHeight-legalHeight <= (width < 640 ? 125 : 85),'compact footer height: '+footerHeight);
  await page.screenshot({path:join(root,'.ui-review','footer-compact-'+width+'.png')});
  console.log(width+'px footer: '+footerHeight+'px');
  // 빈 담기 버튼은 검색 결과를 가리지 않는다. 처음 담을 때 나타나고 마지막 항목을 빼면 사라진다.
  assert.equal(await page.locator('#fab').isVisible(),false);
  await card.locator('.card-chk').check();
  assert.equal(await page.locator('#fab').isVisible(),true);
  assert.equal(await iconMotions(page.locator('#fab')),0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('.std-card').nth(1).locator('.card-chk').check();
  assert.equal(await iconMotions(page.locator('#fab')),2);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('#fabCnt').innerText(),'2');
  await page.locator('#fab').click();
  assert.equal(await page.locator('#collectPanel').getAttribute('aria-hidden'),'false');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#collectPanel').getAttribute('aria-hidden'),'true');
  await page.reload();await page.locator('#fab').waitFor();
  assert.equal(await page.locator('#fabCnt').innerText(),'2');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('.std-card').nth(1).locator('.card-chk').uncheck();
  assert.equal(await iconMotions(page.locator('#fab')),0);
  await page.locator('#fab').click();
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}});document.execCommand=()=>false;});
  await page.locator('#copyAllBtn').click();assert.equal(await page.locator('#copyAllBtn').innerText(),'전체 복사');
  await page.locator('#panelCloseBtn').click();
  await card.locator('[data-mode="full"]').click();assert.equal((await card.locator('[data-mode="full"]').textContent()).trim(),'복사');
  const domain=card.locator('xpath=ancestor::*[contains(@class,"domain-section")]');
  const domainCopy=domain.locator('[data-onclick="app:copyDomain"]');
  await domainCopy.click();assert.equal(await domainCopy.innerText(),'영역 복사');
  await page.evaluate(()=>{navigator.clipboard.writeText=async t=>{window.testCopied=t};});
  await domainCopy.click();
  assert.equal(await page.evaluate(()=>window.testCopied),await domain.locator('.card-chk').evaluateAll(nodes=>nodes.map(n=>n.dataset.code+' '+n.dataset.text).join('\n')));
  await card.locator('.code-badge').click();
  assert.equal(await page.evaluate(()=>window.testCopied),code);
  assert.equal(await card.locator('.code-badge').innerText(),code);
  await card.locator('[data-mode="full"]').click();
  await page.waitForFunction(code=>window.testCopied.startsWith(code+' '),code);
  assert.equal(await page.evaluate(()=>window.testCopied),code+' '+await card.locator('.card-chk').getAttribute('data-text'));
  assert.equal(await card.locator('[data-mode="full"]').innerText(),'복사됨!');
  const full=card.locator('[data-mode="full"]');
  assert.equal(await iconMotions(full),1);
  await full.click();
  await full.locator('use[href="#ki-copy"]').waitFor({state:'attached',timeout:3000});
  assert.equal(await full.textContent(),'복사');
  await card.locator('.card-chk').uncheck();
  assert.equal(await page.locator('#fab').isVisible(),false);
  const save=page.locator('[data-onclick="app:downloadTxt"]');
  const [download]=await Promise.all([page.waitForEvent('download'),save.click()]);
  assert.equal(await iconMotions(save),1);
  assert.ok(download.suggestedFilename().endsWith('_성취기준.txt'));
  assert.ok((await readFile(await download.path(),'utf8')).includes(code));
  assert.ok(await page.locator('#subtabBar[data-section="standards"]').isVisible());
  assert.equal((await page.locator('#subtabBarInner .subtab').first().boundingBox()).height,44);
  // 화면 전환 중의 translateY를 제외하고 고정된 여백을 잰다.
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const id of ['textbook','fav','swrec','appstore']){
   await page.goto(base+'/#'+id);
   await page.locator('#main .ov-eyebrow').first().waitFor();
   assert.equal(await page.locator('#subtabBar[data-section="library"] button.subtab').count(),4);
   assert.equal(await page.locator('#libraryLinks a[aria-current="page"]').getAttribute('href'),'#'+id);
   const gap=await page.evaluate(()=>document.querySelector('#main .ov-eyebrow').getBoundingClientRect().top-document.querySelector('#subtabBar').getBoundingClientRect().bottom);
   assert.equal(Math.round(gap),width<=760?16:20,id+' 상단 여백');
  }
  assert.deepEqual(errors,[]);console.log(width+'px: 검색 범위·영역 도구·관련 자료·담기·코드/원문/영역 복사·키보드·넘침 PASS');await context.close();
 }
} finally {await browser?.close();server.close();}
