// ============================================================
//  정글 화면 카탈로그 — 화면을 데이터 조합마다 실제로 렌더한다
//  실행:  node tools/render.mjs      (요약 출력, 최소 장수 미달이면 종료코드 1)
//  verify.mjs [6]이 이 모듈을 import 해 쓴다.
//
//  ⚠️ 이 파일은 "규칙"을 모른다. 규칙은 tools/invariants.mjs에 있다.
// ============================================================
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = join(root, 'assets');

// kind별 최소 장수 — 렌더가 조용히 죽어 "위반 0건"으로 통과하는 것을 막는다
export const EXPECTED_MIN = { achvModal: 27, evalPreview: 2, stdCard: 1, standardTabs: 7, homeShell: 1, mapShell: 1, simulator: 2, domainSection: 20, stdPicker: 7, securityRender: 1, invalidRatio: 2, aiTool: 2, library: 3, planForm: 6, reading: 6 };

export function checkCounts(screens) {
  const problems = [];
  for (const [kind, min] of Object.entries(EXPECTED_MIN)) {
    const n = screens.filter(s => s.kind === kind).length;
    if (n < min) problems.push(`${kind}: ${n}장 (최소 ${min}장이어야 함 — 렌더가 죽었을 수 있음)`);
  }
  return problems;
}

// ── 브라우저 환경 준비 (없을 때만 만든다 — verify.mjs가 먼저 깔았을 수 있다) ──
function leaf() {
  return {
    innerHTML: '', textContent: '', value: '', placeholder: '', selectionEnd: 0,
    style: { setProperty() {}, removeProperty() {} }, dataset: {}, children: [], offsetWidth: 0,
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
    setAttribute() {}, getAttribute() { return null; }, removeAttribute() {},
    addEventListener() {}, removeEventListener() {}, appendChild() {}, remove() {},
    focus() {}, scrollIntoView() {}, setSelectionRange() {}, click() {},
    querySelector() { return null; }, querySelectorAll() { return []; }, closest() { return null; },
  };
}

// innerHTML 대입을 붙잡는 노드. trapFocus가 querySelector 결과에 접근하므로 leaf를 준다.
function captureNode() {
  const n = leaf();
  let html = '';
  Object.defineProperty(n, 'innerHTML', { get: () => html, set: v => { html = String(v); } });
  n.querySelector = () => leaf();
  return n;
}

export function ensureGlobals() {
  if (!globalThis.addEventListener) globalThis.addEventListener = () => {};
  if (!globalThis.scrollTo) globalThis.scrollTo = () => {};
  if (!globalThis.window) globalThis.window = globalThis;
  if (!globalThis.document) {
    globalThis.document = {
      getElementById() { return leaf(); }, querySelector() { return null; },
      querySelectorAll() { return []; }, createElement() { return leaf(); },
      addEventListener() {}, body: leaf(),
      documentElement: { setAttribute() {}, style: { setProperty() {}, removeProperty() {} } },
    };
  }
  if (!globalThis.location) globalThis.location = { hash: '', origin: 'http://localhost' };
  if (!globalThis.history) globalThis.history = { replaceState() {}, pushState() {} };
  if (!globalThis.requestAnimationFrame) globalThis.requestAnimationFrame = (cb) => { try { cb(); } catch (e) {} return 1; };
  if (!globalThis.localStorage) globalThis.localStorage = {
    _d: {}, get length() { return Object.keys(this._d).length; }, key(i) { return Object.keys(this._d)[i]; }, getItem(k) { return this._d[k] ?? null; },
    setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; },
  };
  if (!globalThis.CSS) globalThis.CSS = { escape: (s) => s };
  if (!globalThis.SUBJECTS) {
    const src = readFileSync(join(assetsDir, 'data.js'), 'utf8');
    const names = ['SUBJECTS', 'ACHIEVEMENTS', 'HS_SEMS', 'HS_SUBJECTS', 'HS_TYPE_COLOR', 'APPSTORE_APPS',
      'RECOMMENDED_SITES', 'SW_DATA', 'LP_METHODS', 'LP_EVAL_METHODS', 'AFFECTIVE', 'AFFECTIVE_VERIFIED', 'ACHV_EXPL', 'CONTENT_SYS'];
    (0, eval)(src + '\n' + names.map(n => `try{globalThis.${n}=${n};}catch(e){}`).join(''));
  }
}

// 화면 하나를 잡아낸다: document.getElementById(id)를 capture로 바꿨다가 되돌린다
function capture(id, fn) {
  const doc = globalThis.document;
  const orig = doc.getElementById;
  const node = captureNode();
  doc.getElementById = (x) => (x === id ? node : leaf());
  try { fn(); } finally { doc.getElementById = orig; }
  return node.innerHTML;
}

export async function renderAll() {
  ensureGlobals();
  const screens = [];

  screens.push({
    id: 'homeShell/index',
    kind: 'homeShell',
    html: readFileSync(join(root, 'index.html'), 'utf8'),
    meta: {},
  });
  screens.push({
    id: 'mapShell/index',
    kind: 'mapShell',
    html: readFileSync(join(root, 'std-map', 'index.html'), 'utf8'),
    meta: {},
  });

  const { getAchvKey } = await import(pathToFileURL(join(assetsDir, 'utils.js')).href);
  const { openAchvModal } = await import(pathToFileURL(join(assetsDir, 'achv.js')).href);

  for (const subj of globalThis.SUBJECTS) {
    for (const d of (subj.domains || [])) {
      const key = getAchvKey(subj.id, d.name);
      const data = globalThis.ACHIEVEMENTS[key];
      if (!data) continue;
      // app.js domainSectionHtml과 같은 인자로 부른다 (표시 라벨 = "과목 · 단원명")
      const html = capture('achvOverlay', () => openAchvModal(key, subj.accent, subj.name + ' · ' + d.name));
      screens.push({
        id: `achvModal/${subj.id}/${d.name}`,
        kind: 'achvModal',
        html,
        meta: { 과목: subj.name, 단원: d.name, 코드: data.map(x => x.code) },
      });
    }
  }
  const gc = await import(pathToFileURL(join(assetsDir, 'gradecalc.js')).href);
  const grade = gc.__gcTest.state;
  const priorRatios = grade.ratios;
  try {
    grade.ratios = { e1: -10, e2: 70, perf: 40 };
    screens.push({ id: 'grade/negative', kind: 'invalidRatio', html: gc.renderGradeCalc(), meta: { action: 'gc:ratio' } });
  } finally { grade.ratios = priorRatios; }
  // ── 평가계획 미리보기 표 ── 상태 의존 화면이라 __evalTest로 상태를 주입해 렌더한다
  const ep = await import(pathToFileURL(join(assetsDir, 'evalplan.js')).href);
  const priorEval = JSON.parse(JSON.stringify(ep.evalState));
  try {
    Object.assign(ep.evalState, { generated:true, items:[{type:'exam',name:'보안 확인',ratio:'0"><b data-audit-injection>test</b><input value="',scoreChoice:70,scoreEssay:30,linkedCodes:[],elements:'',period:''}] });
    screens.push({id:'security/eval',kind:'securityRender',html:ep.renderEvalPlan(),meta:{}});
    ep.evalState.items[0].ratio = '';
    screens.push({ id: 'eval/empty', kind: 'invalidRatio', html: ep.renderEvalPlan(), meta: { action: 'ev:ratio' } });
  } finally {
    Object.keys(ep.evalState).forEach(k => delete ep.evalState[k]);
    Object.assign(ep.evalState, priorEval);
  }
  const 항목 = (type, name, ratio, extra = {}) => ({
    type, name, ratio, scoreChoice: 0, scoreEssay: 0, isEssay: false,
    linkedCodes: [], elements: '', period: '', ...extra,
  });
  const 구성들 = [
    { 이름: '정기시험1+수행3', items: [
      항목('exam', '1학기 지필', 40, { scoreChoice: 70, scoreEssay: 30 }),
      항목('perf', '프로젝트', 30), 항목('perf', '실습', 20), 항목('perf', '서술형', 10, { isEssay: true }),
    ] },
    { 이름: '정기시험2+수행2', items: [
      항목('exam', '중간', 30, { scoreChoice: 80, scoreEssay: 20 }),
      항목('exam', '기말', 30, { scoreChoice: 60, scoreEssay: 40 }),
      항목('perf', '포트폴리오', 25), 항목('perf', '발표', 15),
    ] },
  ];
  for (const c of 구성들) {
    ep.evalState.subjectIdx = 1;
    ep.evalState.generated = true;
    ep.evalState.items = c.items;
    screens.push({
      id: `evalPreview/${c.이름}`,
      kind: 'evalPreview',
      html: ep.__evalTest.previewTableHtml(),
      meta: { 구성: c.이름, dataColumns: c.items.length + 1 },
    });
  }

  // ── 고교학점제 시뮬레이터 ── 편성 상태를 주입해 카드 학점과 합계가 같은 값을 보는지 확인한다
  const sim = await import(pathToFileURL(join(assetsDir, 'simulator.js')).href);
  const 편성들 = [
    { 이름: '6과목 기본', grid: { '1-1': [{ id: 's1', mode: 'solo', credit: 4 }], '1-2': [{ id: 's3', mode: 'solo', credit: 4 }], '2-1': [{ id: 's4', mode: 'solo', credit: 4 }], '2-2': [{ id: 's5', mode: 'solo', credit: 4 }], '3-1': [{ id: 's2', mode: 'solo', credit: 4 }], '3-2': [{ id: 's6', mode: 'solo', credit: 4 }] } },
    { 이름: '학점 혼합·옛 형태', grid: { '1-1': [{ id: 's1', mode: 'solo', credit: 5 }, { id: 's3', mode: 'solo' }], '2-2': [{ id: 's6', mode: 'solo', credit: 3 }] } },
  ];
  for (const p of 편성들) {
    sim.__simTest.setGrid(p.grid);
    screens.push({ id: `simulator/${p.이름}`, kind: 'simulator', html: sim.renderSimulator(), meta: {} });
  }
  sim.__simTest.setGrid({});

  // 실제 카드 렌더를 사용해 접근성 이름 누락을 방지한다.
  const { __stdTest, __navTest } = await import(pathToFileURL(join(assetsDir, 'app.js')).href);
  const { HS_SUBTAB_ORDER } = await import(pathToFileURL(join(assetsDir, 'state.js')).href);
  const courses = HS_SUBTAB_ORDER.map(idx => {
    const {name, level} = globalThis.SUBJECTS[idx];
    return {idx, name, level};
  });
  for (const {idx} of courses) {
    screens.push({kind:'standardTabs', id:'standardTabs/'+idx, html:__navTest.standardTabsHtml(idx), meta:{courses, active:idx}});
  }
  for (const subj of globalThis.SUBJECTS) {
    if (['overview','simulator','evalplan'].includes(subj.type)) continue;
    for (const domain of subj.domains || []) {
      // 영역 헤더(접기 버튼 + 해설·성취수준·복사 버튼)까지 포함한 단원 묶음
      screens.push({kind:'domainSection', id:'domainSection/' + subj.id + '/' + domain.name,
        html:__stdTest.domainSectionHtml(subj, domain, new Set()), meta:{}});
      for (const item of domain.items) {
        screens.push({kind:'stdCard', id:'stdCard/' + item.code,
          html:__stdTest.stdCardHtml(subj, item, new Set()), meta:{code:item.code}});
      }
    }
  }

  // ── 성취기준 선택기(공용 모달) 본문 ── 과목마다 렌더
  const { openStdPicker } = await import(pathToFileURL(join(assetsDir, 'stdpicker.js')).href);
  globalThis.SUBJECTS.forEach((subj, i) => {
    if (!subj.domains || !subj.domains.length) return;
    const html = capture('stdPickerModalBody', () => openStdPicker({ subjectIdx: i, selectAll: true }));
    screens.push({ kind: 'stdPicker', id: 'stdPicker/' + subj.id, html, meta: {} });
  });
  // 빈 설정 외에 실제 편집 상태도 검사한다. 저장 및 다른 화면의 상태를 건드리지 않는다.
  const moduleOf = name => import(pathToFileURL(join(assetsDir, name + '.js')).href);
  const add = (kind, id, html, meta = {}) => screens.push({kind, id: kind + '/' + id, html, meta: {tool:id, ...meta}});
  const overview = await moduleOf('overview');
  add('reading', 'map', overview.renderOverview());
  add('reading', 'compare', overview.renderCompare());
  add('reading', 'guide', overview.renderSubjectGuide(), {totals:Object.fromEntries(
    globalThis.SUBJECTS.filter(s => s.domains?.length).map(s => [s.id, s.domains.reduce((sum,d) => sum+d.items.length,0)]))});
  add('reading', 'dsai', overview.renderDsAiCompare());
  add('reading', 'textbook', (await moduleOf('textbook')).renderTextbook());
  add('reading', 'affective', (await moduleOf('affective')).renderAffective());

  const resources = await moduleOf('resources');
  add('library', 'site', resources.renderFav());
  add('library', 'software', resources.renderSWRec());
  add('library', 'app', (await moduleOf('appstore')).renderAppStore());
  add('aiTool', 'idea', (await moduleOf('aiidea')).renderAiIdea());
  add('aiTool', 'code', (await moduleOf('codevar')).renderCodeVar());
  add('planForm', 'grade', gc.renderGradeCalc());
  add('planForm', 'chasi', (await moduleOf('chasi')).renderChasi());
  add('planForm', 'regexam', (await moduleOf('regexam')).renderRegExam());
  const lp = await moduleOf('lessonplan');
  const rb = await moduleOf('rubric');
  const lesson = lp.__lpTest.state();
  const rubric = rb.__rubricTest.state();
  const code = screens.find(s => s.kind === 'stdCard').meta.code;
  const injection = '거품 정렬</textarea><b data-audit-injection>검사용</b>';
  const initial = [{...lesson}, {...rubric}, {...ep.evalState}];
  try {
    Object.assign(lesson, {generated:true, rows:[
      {monthWeek:'3/1',kind:'lesson',domain:'',methods:[],evalMethods:[],content:injection,linkedCodes:[code]},
      {monthWeek:'3/2',kind:'exam',domain:'',methods:[],evalMethods:[],content:'',linkedCodes:[],hours:2},
    ]});
    add('planForm', 'lesson', lp.renderLessonPlan());
    Object.assign(rubric, {generated:true, selectedCodes:[code], evalName:injection, totalScore:'20', baseScore:'5',
      rubricRows:[{code, baseText:injection, rows:[{text:injection,score:'20'}, {text:'분석',score:'15'}]}]});
    add('planForm', 'rubric', rb.renderRubric());
    Object.assign(ep.evalState, {generated:true, items:[항목('exam','첫 시험',40), 항목('perf',injection,60)]});
    add('planForm', 'eval', ep.renderEvalPlan());
  } finally {
    [lesson, rubric, ep.evalState].forEach((state, i) => {
      for (const key of Object.keys(state)) delete state[key];
      Object.assign(state, initial[i]);
    });
  }

  // 정적 셸 비교용: 홈 모드 렌더러 출력(상단 메뉴·홈 바로가기)
  const { rendered } = await import(pathToFileURL(join(root, 'tools', 'shell.mjs')).href);
  screens.find(s => s.kind === 'homeShell').meta.rendered = await rendered();
  return screens;
}

// 자체 실행
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const screens = await renderAll();
  const byKind = {};
  screens.forEach(s => { byKind[s.kind] = (byKind[s.kind] || 0) + 1; });
  console.log('화면 카탈로그: ' + (Object.entries(byKind).map(([k, n]) => `${k} ${n}장`).join(' · ') || '(비어 있음)'));
  const problems = checkCounts(screens);
  problems.forEach(p => console.log('  ✗ ' + p));
  process.exit(problems.length ? 1 : 0);
}
