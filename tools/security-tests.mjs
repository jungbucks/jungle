import assert from 'node:assert/strict';
import { ensureGlobals } from './render.mjs';
ensureGlobals();
globalThis.setTimeout = () => 0; // 토스트 표시 타이머는 테스트 프로세스를 붙잡지 않는다.
const u = await import('../assets/utils.js');
const gem = await import('../assets/gemini.js');
let passed = 0;
const failures = [];
async function test(name, fn) { try { await fn(); passed++; } catch(e) { failures.push(name + ': ' + e.message); } }
const bad = {v:2,slots:{'middle:1':{items:{}}}};
await test('malformed persisted evaluation falls back without throwing at startup', () => {
  localStorage.setItem('jungle_evalplan', JSON.stringify(bad));
  assert.equal(u.loadState('jungle_evalplan', null), null);
});
localStorage.removeItem('jungle_evalplan');
await test('backup validation rejects malformed or injected values and permits legacy valid data', () => {
  assert.equal(typeof u.validStoredState, 'function');
  assert.equal(u.validStoredState('jungle_evalplan', bad), false);
  assert.equal(u.validStoredState('jungle_regexam', {rows:[{num:'<b>AUDIT</b>',topic:'',stds:[],level:'중',score:1}]}), false);
  assert.equal(u.validStoredState('jungle_collected', [{code:3,text:'x',sid:'middle'}]), false);
  assert.equal(u.validStoredState('jungle_lesson_plan', {rows:[{monthWeek:'3/1',domain:'데이터',linkedCodes:[],method:'강의',evalMethod:'관찰'}]}), true);
  assert.equal(u.validStoredState('jungle_evalplan', {generated:true,items:[{type:'exam',name:'시험',ratio:'40',linkedCodes:[],scoreChoice:'',scoreEssay:30}]}), true);
});
await test('native number-input exponent strings remain valid', () => {
  for (const totalScore of ['1e2', '1e+2', '1E-2', '.5', '1.'])
    assert.equal(u.validStoredState('jungle_rubric', {totalScore,selectedCodes:[],rubricRows:[]}), true);
});
await test('opening an invalid slot store does not overwrite the recoverable original', async () => {
  const raw = JSON.stringify(bad);
  localStorage.setItem('jungle_evalplan', raw);
  const ctx = await import('../assets/planctx.js');
  assert.equal(ctx.slotStore('jungle_evalplan').load(), null);
  assert.equal(localStorage.getItem('jungle_evalplan'),raw);
  localStorage.removeItem('jungle_evalplan');
});
await test('API keys are memory-only by default', () => {
  gem.clearGeminiKey(); gem.saveGeminiKey('audit-dummy-key');
  assert.equal(gem.loadGeminiKey(), 'audit-dummy-key');
  assert.equal(localStorage.getItem('jungle_gemini_api_key'), null);
});
await test('explicit key persistence and revocation', () => {
  gem.saveGeminiKey('audit-dummy-key', true);
  assert.equal(localStorage.getItem('jungle_gemini_api_key'), 'audit-dummy-key');
  gem.saveGeminiKey('audit-dummy-key', false);
  assert.equal(localStorage.getItem('jungle_gemini_api_key'), null);
  gem.clearGeminiKey(); assert.equal(gem.loadGeminiKey(), '');
});
await test('spreadsheet text neutralizes formulas and embedded cell separators', () => {
  assert.equal(typeof u.spreadsheetText, 'function');
  for (const s of ['=1+1',' +1','-1','@SUM(A1)','＝1+1','x\t=1+1','x\r=1+1']) {
    const safe = u.spreadsheetText(s);
    assert.equal(/[\t\r\n]/.test(safe), false);
    assert.equal(/^[\s]*[=+\-@＝＋－＠]/.test(safe), false);
  }
  assert.equal(u.spreadsheetText('00123'), '00123');
});
await test('legacy device keys migrate to memory without silently persisting again', async () => {
  localStorage.setItem('gemini_api_key', 'audit-legacy');
  localStorage.removeItem('jungle_gemini_key_opt_in');
  const fresh = await import('../assets/gemini.js?legacy-test');
  assert.equal(fresh.loadGeminiKey(), 'audit-legacy');
  assert.equal(localStorage.getItem('gemini_api_key'), null);
  assert.equal(localStorage.getItem('jungle_gemini_api_key'), null);
  fresh.clearGeminiKey();
});
await test('injected values are escaped even when bypassing storage validation', async () => {
  const ep = await import('../assets/evalplan.js');
  Object.assign(ep.evalState,{generated:true,items:[{type:'exam',name:'시험',ratio:'0"><b data-audit-injection>bad</b>',scoreChoice:70,scoreEssay:30,linkedCodes:[]}]});
  assert.equal(ep.renderEvalPlan().includes('<b data-audit-injection>'), false);
  ep.evalState.items = [];
});
// 실제 백업 가져오기: FileReader와 클릭만 대체하고 검증·저장·확인 흐름은 그대로 실행.
const { backupImport } = await import('../assets/backup.js');
let reading, reloads = 0;
const notices = [];
globalThis.location.reload = () => { reloads++; };
globalThis.FileReader = class { readAsText(file) { this.result = file.text; reading = this.onload(); } };
const originalCreate = document.createElement;
document.createElement = () => {
  const listeners = {};
  return { children:[], style:{}, classList:{add(){},remove(){}},setAttribute(){},remove(){},focus(){},
    addEventListener(type, fn) { listeners[type] = fn; }, removeEventListener(){},
    querySelectorAll(){return [];},
    appendChild(child) { this.children.push(child); if (child.textContent) notices.push(child.textContent); },
    click(){listeners.click?.();},
  };
};
const oldAppend = document.body.appendChild;
document.body.appendChild = element => {
  const walk = node => { if (node.textContent === '덮어쓰기') queueMicrotask(() => node.click()); node.children?.forEach(walk); };
  walk(element);
};
const importData = async data => { reading = null; backupImport({size:100,text:JSON.stringify({app:'jungle-backup',version:1,data})}); await reading; };
await test('invalid backup is rejected before any state change', async () => {
  localStorage.setItem('jungle_darkmode','0');
  await importData({jungle_darkmode:'1',jungle_evalplan:JSON.stringify(bad)});
  assert.equal(localStorage.getItem('jungle_darkmode'),'0'); assert.equal(reloads,0);
  await importData({jungle_darkmode:'1',jungle_evalplan:{}});
  assert.equal(localStorage.getItem('jungle_darkmode'),'0'); assert.equal(reloads,0);
});
await test('valid old backup imports and unknown keys are ignored', async () => {
  await importData({jungle_darkmode:'1',collected:JSON.stringify([{code:'test',text:'기준',sid:'middle'}]),jungle_gemini_api_key:'never-import'});
  assert.equal(reloads,1); assert.equal(localStorage.getItem('jungle_darkmode'),'1');
  assert.equal(JSON.parse(localStorage.getItem('jungle_collected'))[0].code,'test');
  assert.equal(localStorage.getItem('jungle_gemini_api_key'),null);
});
await test('storage failure restores the previous values without reloading', async () => {
  const set = localStorage.setItem;
  const before = localStorage.getItem('jungle_collected');
  const part = 'jungle_lesson_plan/middle:1', content = JSON.stringify({ rows:[{content:'원본'}] });
  localStorage.setItem(part, content);
  localStorage.setItem = function(k,v) { if(k==='jungle_darkmode'&&v==='0') throw new Error('quota'); return set.call(this,k,v); };
  try { await importData({jungle_collected:'[]',jungle_darkmode:'0',jungle_lesson_plan:JSON.stringify({v:2,slots:{}})}); }
  finally {localStorage.setItem=set;}
  assert.equal(reloads,1); assert.equal(localStorage.getItem('jungle_collected'),before);
  assert.equal(localStorage.getItem('jungle_darkmode'),'1');
  assert.equal(localStorage.getItem(part),content);
});
await test('v2 복원은 이전 수정본만 교체하고 다른 도구와 개인 설정은 보존한다', async () => {
  const part = 'jungle_rubric/high:1';
  localStorage.setItem(part, JSON.stringify({ task:'루브릭' }));
  const plan = { v:2, slots:{'middle:1':{rows:[{content:'복원'}]}} };
  await importData({jungle_lesson_plan:JSON.stringify(plan)});
  assert.equal(reloads,2);
  assert.equal(localStorage.getItem('jungle_lesson_plan/middle:1'),null);
  assert.deepEqual(JSON.parse(localStorage.getItem('jungle_lesson_plan')), plan);
  assert.equal(JSON.parse(localStorage.getItem(part)).task,'루브릭');
});
await test('복구 백업에도 학생 번호·점수·API 키를 담지 않는다', async () => {
  const { backupSnapshot } = await import('../assets/backup.js');
  localStorage.setItem('jungle_gemini_api_key','private-test');
  localStorage.setItem('jungle_gradecalc', JSON.stringify({ ratios:{e1:20,e2:40,perf:40}, students:[{sid:'private-test',s1:75}] }));
  const file = backupSnapshot();
  assert.equal(JSON.stringify(file).includes('private-test'), false);
  assert.deepEqual(JSON.parse(file.data.jungle_gradecalc), {ratios:{e1:20,e2:40,perf:40}});
});
await test('옛 백업의 음수 평가 비율만 비워 복구하고 다른 과목은 보존한다', async () => {
  const slot = ratio => ({ items:[{ type:'exam', name:'기말', ratio }] });
  const plan = { v:2, slots:{'high:1':slot(-1),'middle:1':slot(50)} };
  await importData({jungle_evalplan:JSON.stringify(plan)});
  assert.equal(reloads,3);
  assert.deepEqual(JSON.parse(localStorage.getItem('jungle_evalplan')).slots, {'high:1':slot(''),'middle:1':slot(50)});
});
document.createElement=originalCreate; document.body.appendChild=oldAppend;
console.log(`보안 회귀: ${passed} 통과 / ${failures.length} 실패`);
failures.forEach(s => console.error(s));
process.exitCode = failures.length ? 1 : 0;
