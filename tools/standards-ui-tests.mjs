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
let browser;
try {
 browser=await pw.chromium.launch({channel:process.env.JUNGLE_BROWSER||'msedge',headless:true});
 await mkdir(join(root,'.ui-review'),{recursive:true});
 for(const width of [360,1280]) {
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await context.newPage(), errors=[];page.on('pageerror',e=>errors.push(e.message));
  const base='http://127.0.0.1:'+server.address().port;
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
  const all=await page.locator('.std-card').count();
  await page.locator('[data-scope="subject"]').click();
  const current=await page.locator('.std-card').count();assert.ok(current>0 && current<all);
  assert.equal(await page.locator('#searchInput').inputValue(),'알고리즘');
  const sid=await page.evaluate(()=>SUBJECTS[1].id);
  assert.ok(await page.locator('.card-chk').evaluateAll((els,sid)=>els.every(e=>e.dataset.sid===sid),sid));
  await page.locator('[data-scope="all"]').click();assert.equal(await page.locator('.std-card').count(),all);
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
  const explanationButton=section.getByRole('button',{name:/^해설 \d+/});
  await explanationButton.focus();await page.keyboard.press('Enter');
  assert.equal(await explanationButton.getAttribute('aria-expanded'),'true');
  assert.ok(await section.locator('.domain-expl').isVisible());
  assert.equal(await section.locator('.domain-expl-tx').first().innerText(),await page.evaluate(code=>ACHV_EXPL[code],code));
  await explanationButton.click();assert.equal(await explanationButton.getAttribute('aria-expanded'),'false');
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
  // 담은 항목 버튼: 성취기준 화면에선 0개여도 보이고, 담으면 숫자가 오르며 눌러서 패널을 연다.
  assert.equal(await page.locator('#fab').isVisible(),true);
  await card.locator('.card-chk').check();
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
  await domainCopy.click();assert.equal(await domainCopy.innerText(),'성취기준 모두 복사');
  await page.evaluate(()=>{navigator.clipboard.writeText=async t=>{window.testCopied=t};});
  await card.locator('[data-mode="full"]').click();
  await page.waitForFunction(()=>window.testCopied);
  assert.equal(await page.evaluate(()=>window.testCopied),code+' '+await card.locator('.card-chk').getAttribute('data-text'));
  assert.equal(await card.locator('[data-mode="full"]').innerText(),'복사됨!');
  const full=card.locator('[data-mode="full"]');
  assert.equal(await iconMotions(full),1);
  await full.click();
  await full.locator('use[href="#ki-copy"]').waitFor({state:'attached',timeout:3000});
  assert.equal(await full.textContent(),'복사');
  const save=page.locator('[data-onclick="app:downloadTxt"]');
  const [download]=await Promise.all([page.waitForEvent('download'),save.click()]);
  assert.equal(await iconMotions(save),1);
  assert.ok(download.suggestedFilename().endsWith('_성취기준.txt'));
  assert.ok((await readFile(await download.path(),'utf8')).includes(code));
  assert.equal((await page.locator('#subtabBar').boundingBox()).height,41);
  // 화면 전환 중의 translateY를 제외하고 고정된 여백을 잰다.
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const id of ['textbook','fav','swrec','appstore']){
   await page.goto(base+'/#'+id);
   await page.locator('#main .ov-eyebrow').first().waitFor();
   assert.equal(await page.locator('#subtabBar').isVisible(),false);
   const gap=await page.evaluate(()=>document.querySelector('#main .ov-eyebrow').getBoundingClientRect().top-document.querySelector('.header').getBoundingClientRect().bottom);
   assert.equal(Math.round(gap),width<=760?16:20,id+' 상단 여백');
  }
  assert.deepEqual(errors,[]);console.log(width+'px: 검색 범위·홈/과목 기본값·해설 키보드·담기 이름·복사 실패/성공·넘침 PASS');await context.close();
 }
} finally {await browser?.close();server.close();}
