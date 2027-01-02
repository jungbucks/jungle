// 실제 앱 이벤트 → CSV/클립보드/모달을 검증한다. 디스크·사용자 데이터는 쓰지 않는다.
import './test.mjs';
import assert from 'node:assert/strict';
import { initDelegation, pendingChanges, retrySaves, saveState } from '../assets/utils.js';
import { backupSnapshot } from '../assets/backup.js';
import { __gcTest as gc } from '../assets/gradecalc.js';
import { __chasiTest as ch, renderChasi } from '../assets/chasi.js';
import { evalState, __evalTest as ep } from '../assets/evalplan.js';
import { openStdPicker } from '../assets/stdpicker.js';
import '../assets/lessonplan.js';
import '../assets/rubric.js';
import * as planCtx from '../assets/planctx.js';
import { renderAll } from './render.mjs';
import { runInvariants } from './invariants.mjs';

const stored = key => planCtx.planDocument(key, localStorage.getItem(key), planCtx.slotIds(key));
const events = {};
initDelegation({ addEventListener(type, fn) { events[type] = fn; } });
function fire(type, name, args = [], fields = {}) {
  const el = { ...fields, closest() { return this; },
    getAttribute(key) { return key === 'data-args' ? JSON.stringify(args) : name; } };
  events[type]({ target: el });
}
function node() {
  return { innerHTML: '', textContent: '', disabled: false, style: { setProperty() {} },
    classList: { add() {}, remove() {}, toggle() {} },
    querySelector() { return null; }, querySelectorAll() { return []; },
    addEventListener() {}, removeEventListener() {}, focus() {}, scrollIntoView() {}, setAttribute() {}, removeAttribute() {} };
}
const originalGet = document.getElementById;
const nodes = new Map();
document.getElementById = id => { if (!nodes.has(id)) nodes.set(id, node()); return nodes.get(id); };
const savedClipboard = navigator.clipboard;
let copied = '';
navigator.clipboard = { writeText(s) { copied = s; return Promise.resolve(); } };
const originalUrl = URL.createObjectURL;
let blob;
URL.createObjectURL = value => { blob = value; return 'blob:test'; };
const snapshot = { gc: structuredClone(gc.state), ch: structuredClone(ch.state), ep: structuredClone(evalState), tz: process.env.TZ };
let pass = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); pass++; } catch (e) { failures.push(`${name}: ${e.message}`); }
}
try {
  await test('CSV와 복사 결과에서 번호의 수식/셀 경계가 실행 가능한 형태로 나가지 않음', async () => {
    gc.state.students = [gc.newStudent('=1+1', '80', '80', '30')];
    fire('click', 'gc:csvDown');
    assert.ok((await blob.text()).includes("'=1+1"));
    fire('click','gc:calc'); fire('click','gc:csvRes');
    assert.ok((await blob.text()).includes("'=1+1"));
    fire('click','gc:copyRes');
    assert.equal(copied.split('\n')[1].split('\t')[1], "'=1+1");
    gc.state.students = [gc.newStudent('x\t=1+1', '80', '80', '30')];
    fire('click','gc:calc'); fire('click','gc:copyRes');
    assert.equal(copied.split('\n')[1].split('\t').length, 5);
  });
  await test('CSV 저장/재입력은 응시 상태와 총점을 보존', async () => {
    gc.state.ratios = { e1: 30, e2: 30, perf: 40 };
    gc.state.students = [gc.newStudent('1', '100', '100', '40')];
    gc.state.students[0].a1 = false;
    assert.equal(gc.compute().rows[0].total, 70);
    fire('click', 'gc:csvDown');
    gc.state.students = gc.parseCsv(await blob.text());
    assert.equal(gc.compute().rows[0].total, 70);
    assert.equal(gc.state.students[0].a1, false);
  });
  await test('헤더 없는 소수 첫 행을 버리지 않음', () => {
    assert.deepEqual(gc.parseCsv('1,.5,80,30\n2,90,80,30').map(s => s.sid), ['1', '2']);
  });
  await test('추가 메모 열 때문에 첫 행을 버리지 않음', () => {
    assert.deepEqual(gc.parseCsv('1,80,80,30,memo\n2,90,80,30,memo').map(s => s.sid), ['1', '2']);
  });
  await test('기존 4열 양식은 헤더를 제외하고 기본 응시로 읽음', () => {
    const rows = gc.parseCsv('\uFEFF번호,1차점수,2차점수,수행점수(만점=반영비율)\r\n1,80,90,30');
    assert.equal(rows.length, 1); assert.equal(rows[0].sid, '1');
    assert.equal(rows[0].a1, true); assert.equal(rows[0].a2, true);
  });
  const item = (type, ratio) => ({ type, ratio, name: type, scoreChoice: 70, scoreEssay: 30, linkedCodes: [], elements: '', period: '' });
  for (const total of [70, 100, 110]) {
    await test(`평가계획 미리보기/복사 합계 ${total}%`, () => {
      evalState.items = [item('exam', 30), item('perf', total - 30)];
      const html = ep.previewTableHtml();
      const row = html.match(/<tbody>([\s\S]*?)<\/tr>/)[1];
      const last = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].at(-1)[1];
      assert.equal(last, `${total}%`);
      window.evalCopyPreviewTable();
      assert.equal(copied.split('\n')[1].split('\t').at(-1), `${total}%`);
      assert.equal(copied.split('\n')[2].split('\t').at(-1), `${total}%`);
    });
  }
  for (const tz of ['Asia/Seoul', 'UTC', 'America/New_York']) {
    await test(`월 경계 집계/제외일 경고 ${tz}`, () => {
      process.env.TZ = tz;
      Object.assign(ch.state, { startDate: '2026-09-01', endDate: '2026-09-01', days: [0,1,0,0,0], exceptions: [] });
      assert.deepEqual(ch.calc().monthly, [{ month: '2026-09', hours: 1 }]);
      ch.state.exceptions = [{ start: '2026-09-01', end: '2026-09-01', label: '행사' }];
      assert.equal(ch.calc().total, 0);
      assert.equal(ch.alerts().length, 1); assert.equal(ch.alerts()[0].lost, 1);
    });
  }
  await test('블록타임 표시도 시수 합계를 사용', () => {
    ch.state.days = [0,2,0,0,0];
    assert.equal(/주당 <strong>2<\/strong>시수/.test(renderChasi()), true);
  });
  const middle = SUBJECTS.findIndex(s => s.id === 'middle');
  const high = SUBJECTS.findIndex(s => s.id === 'high');
  const mc = SUBJECTS[middle].domains[0].items[0].code;
  const hc = SUBJECTS[high].domains[0].items[0].code;
  await test('과목 변경 시 이전 과목의 선택을 비움', () => {
    let result;
    openStdPicker({ subjectIdx: middle, preselected: [mc], onConfirm: codes => { result = codes; } });
    window.stdPickerChangeSubject(high);
    fire('change', 'sp:toggle', [hc], { checked: true });
    window.stdPickerConfirm(); assert.deepEqual(result, [hc]);
  });
  await test('평가계획 선택기는 계획 과목 고정', () => {
    evalState.subjectIdx = middle; evalState.items = [item('exam', 100)];
    fire('click', 'ev:openModal', [0]);
    window.stdPickerChangeSubject(high);
    fire('change', 'sp:toggle', [hc], { checked: true });
    window.stdPickerConfirm(); assert.deepEqual(evalState.items[0].linkedCodes, []);
    assert.equal(document.getElementById('stdPickerSubjSel').disabled, true);
  });
  await test('수업계획 복사는 학습 내용·다중 평가방법을 포함', async () => {
    fire('input', 'lp:startMW', [], { value: '9/1' });
    fire('input', 'lp:endMW', [], { value: '9/1' });
    fire('click', 'lp:generate');
    fire('change', 'lp:multi', [0, 'evalMethods', '수행평가'], { checked: true });
    fire('change', 'lp:multi', [0, 'evalMethods', '지필평가'], { checked: true });
    fire('input', 'lp:content', [0], { value: '정렬 알고리즘\n비교' });
    fire('click', 'lp:copy');
    await new Promise(r => setImmediate(r));
    const lines = copied.split('\n');
    assert.deepEqual(lines[0].split('\t'), ['월/주', '단원명', '성취기준', '학습 내용', '수업방법', '평가방법']);
    assert.equal(lines[1].split('\t')[0], '9월 1주');
    assert.equal(lines[1].split('\t')[3], '정렬 알고리즘 비교');
    assert.equal(lines[1].split('\t').at(-1), '지필평가, 수행평가');
  });
  await test('클래스가 추가된 행의 정렬 오류도 검출', async () => {
    const screens = await renderAll();
    for (const s of screens.filter(s => s.kind === 'evalPreview')) {
      s.html = s.html.replace(/<tr([^>]*)>(\s*<td[^>]*>영역 만점)/, '<tr$1 class="changed">$2')
        .replaceAll('line-height:1.8;text-align:center', 'line-height:1.8');
    }
    assert.ok(runInvariants(screens).violations.length >= 2);
  });

  await test('양쪽 미응시도 저장 후 보존하고 번호 쉼표를 복원', async () => {
    gc.state.students = [gc.newStudent('1,특수', '90', '80', '20')];
    gc.state.students[0].a1 = false; gc.state.students[0].a2 = false;
    fire('click', 'gc:csvDown');
    const rows = gc.parseCsv(await blob.text());
    assert.deepEqual([rows[0].sid, rows[0].a1, rows[0].a2], ['1,특수', false, false]);
  });
  await test('응시 열 순서가 바뀌어도 헤더 이름으로 읽음', () => {
    const rows = gc.parseCsv('번호,1차점수,2차점수,수행점수,2차응시,메모,1차응시\n1,90,80,20,0,메모,1');
    assert.deepEqual([rows[0].a1, rows[0].a2], [true, false]);
  });
  await test('잘못된 점수·응시 문자열을 조용히 변환하지 않음', () => {
    assert.throws(() => gc.parseCsv('1,80oops,90,30'), /숫자/);
    assert.throws(() => gc.parseCsv('번호,1차점수,2차점수,수행점수,1차응시\n1,80,90,30,maybe'), /응시/);
    assert.throws(() => gc.parseCsv('순위,번호,환산 총점,석차 백분율,예상 등급\n1,1,80,10%,1등급'), /산출결과/);
  });
  await test('수업계획과 루브릭도 과목 고정(공통 기준 과목)', async () => {
    planCtx.set({ subjectId: 'middle', semester: 1 });
    fire('input', 'lp:startMW', [], { value: '9/1' });
    fire('input', 'lp:endMW', [], { value: '9/1' });
    fire('click', 'lp:generate');
    await new Promise(r => setImmediate(r));
    fire('click', 'lp:openModal', [0]);
    window.stdPickerChangeSubject(high);
    fire('change', 'sp:toggle', [hc], { checked: true });
    window.stdPickerConfirm();
    assert.deepEqual(stored('jungle_lesson_plan').slots['middle:1'].rows[0].linkedCodes, []);
    fire('click', 'rubric:openModal');
    window.stdPickerChangeSubject(high);
    fire('change', 'sp:toggle', [hc], { checked: true });
    window.stdPickerConfirm();
    assert.deepEqual(stored('jungle_rubric').slots['middle:1'].selectedCodes, []);
  });
  await test('과목 전환 가능한 선택기는 잠금 상태를 이어받지 않음', () => {
    let chosen;
    openStdPicker({ subjectIdx: middle, preselected: [mc, hc], onConfirm: codes => { chosen = codes; } });
    assert.equal(document.getElementById('stdPickerSubjSel').disabled, false);
    window.stdPickerConfirm(); assert.deepEqual(chosen, [mc]);
  });
  await test('행/셀 속성 추가와 스타일 공백은 정상 표를 실패시키지 않음', async () => {
    const screens = await renderAll();
    for (const s of screens.filter(s => s.kind === 'evalPreview')) {
      s.html = s.html.replaceAll('<tr ', '<tr class="row" ').replaceAll('<td ', '<td class="cell" ')
        .replaceAll('background:var(--g50)', 'background: var(--g50)').replaceAll('text-align:center', 'text-align: center');
    }
    assert.deepEqual(runInvariants(screens).violations, []);
  });
  await test('필수 행 하나가 제거되면 실패', async () => {
    const screens = await renderAll();
    for (const s of screens.filter(s => s.kind === 'evalPreview'))
      s.html = s.html.replace(/<tr data-eval-row="score">[\s\S]*?<\/tr>/, '');
    assert.ok(runInvariants(screens).violations.length >= 2);
  });
  await test('한 행에서 셀 하나만 제거되어도 실패', async () => {
    const screens = await renderAll();
    for (const s of screens.filter(s => s.kind === 'evalPreview'))
      s.html = s.html.replace(/(<tr data-eval-row="score">)[\s\S]*?<\/td>/, '$1');
    assert.ok(runInvariants(screens).violations.length >= 2);
  });

  await test('잘못된 반영 비율은 마지막 정상값과 다른 과목을 보존', () => {
    planCtx.set({ subjectId: 'high', semester: 1 });
    fire('click','ev:generate');
    fire('input','ev:ratio',[0], { value:'12.5', setAttribute() {} });
    for (const value of ['-1', '100.1', '', '1e400']) {
      fire('input','ev:ratio',[0], { value, setAttribute() {} });
      assert.equal(evalState.items[0].ratio, 12.5);
    }
    const key = 'jungle_evalplan';
    const doc = stored(key);
    planCtx.slotIds(key).forEach(id => localStorage.removeItem(id));
    assert.equal(doc.slots['high:1'].items[0].ratio, 12.5);
    doc.slots['high:1'].items[0].ratio = -1;
    doc.slots['middle:1'] = { items: [{ type:'exam', name:'중간', ratio:100 }] };
    doc.slots['high:2'] = { items: '손상' };
    localStorage.setItem(key, JSON.stringify(doc));
    const store = planCtx.slotStore(key);
    assert.equal(store.load('high:1').items[0].ratio, '');
    assert.equal(store.load('middle:1').items[0].name, '중간');
    assert.equal(store.save({items:[]}, 'middle:1'), true);
    const saved = stored(key);
    assert.deepEqual(saved.slots['high:1'], doc.slots['high:1']);
    assert.deepEqual(saved.slots['high:2'], doc.slots['high:2']);
    const backup = backupSnapshot();
    assert.deepEqual(JSON.parse(backup.originals[key]), saved);
    assert.equal(JSON.parse(backup.data[key]).slots['high:1'].items[0].ratio, '');
    assert.equal(store.load('high:2'), null);
    assert.equal(store.save({items:[]}, 'high:2'), false);
    assert.deepEqual(stored(key), saved);
  });
  await test('두 탭의 다른 과목 저장·삭제 병합과 동일 과목 충돌 보존', () => {
    const key = 'jungle_lesson_plan';
    const a = planCtx.slotStore(key), b = planCtx.slotStore(key);
    const first = 'middle:1', second = 'high:2';
    a.load(first); b.load(first); b.load(second);
    const row = content => ({ rows: [{ content }] });
    assert.ok(a.save(row('A'), first));
    assert.ok(b.save(row('B'), second));
    assert.equal(b.save(row('B의 수정본'), first), false);
    assert.deepEqual(a.load(first), row('A'));
    assert.deepEqual(b.load(first), row('B의 수정본'));
    const file = backupSnapshot();
    assert.deepEqual(JSON.parse(file.originals[key]).slots[first], row('A'));
    assert.deepEqual(JSON.parse(file.data[key]).slots[first], row('B의 수정본'));
    assert.ok(b.remove(second));
    assert.deepEqual(a.keys(), [first]);
    assert.deepEqual(a.load(first), row('A'));
  });
  await test('공간 부족 시 여러 과목의 최신 수정본을 내려받고 재시도', () => {
    const key = 'jungle_regexam', store = planCtx.slotStore(key);
    const set = localStorage.setItem;
    try {
      localStorage.setItem = () => { throw new Error('quota'); };
      assert.equal(saveState('jungle_collected', []), false);
      for (const id of ['high:1','middle:2']) {
        const data = { rows: [{ topic: id }] };
        assert.equal(store.save(data, id), false);
        data.rows[0].topic = '외부 변경';
        assert.equal(store.load(id).rows[0].topic, id);
      }
      const file = backupSnapshot();
      assert.equal(file.recovery, true);
      assert.equal(file.data.jungle_collected, '[]');
      const slots = JSON.parse(file.data[key]).slots;
      for (const id of ['high:1','middle:2']) assert.equal(slots[id].rows[0].topic, id);
    } finally { localStorage.setItem = set; }
    retrySaves();
    assert.equal(pendingChanges().some(c => [key,'jungle_collected'].includes(c.key)), false);
    assert.equal(stored(key).slots['high:1'].rows[0].topic, 'high:1');
  });

  await test('계산과 다르게 해석되는 진법 표기는 거부', () => {
    for (const score of ['0x50', '0b1010', '0o12'])
      assert.throws(() => gc.parseCsv('1,' + score + ',0,0'), /숫자/);
    assert.equal(gc.parseCsv('1,8e1,.5,1.')[0].s1, '8e1');
  });
} finally {
  Object.assign(gc.state, snapshot.gc); Object.assign(ch.state, snapshot.ch); Object.assign(evalState, snapshot.ep);
  if (snapshot.tz === undefined) delete process.env.TZ; else process.env.TZ = snapshot.tz;
  document.getElementById = originalGet; navigator.clipboard = savedClipboard; URL.createObjectURL = originalUrl;
}
failures.forEach(f => console.error('FAIL ' + f));
console.log(`사용자 흐름 회귀: ${pass} 통과 / ${failures.length} 실패`);
process.exitCode = failures.length ? 1 : 0;
