// ============================================================
//  정글 계산 로직 단위 테스트 (test.mjs)
//  실행:  node tools/test.mjs      (단독 실행 시 종료코드 0/1)
//  통합:  verify.mjs 의 [5] 항목이 runGradeTests() 를 호출
//
//  대상: gradecalc.js 의 순수 계산 코어(__gcTest) — 등급 판정·환산 총점.
//  "틀리면 실무 사고"인 코드의 회귀 방지가 목적. 실제 앱 코드를 직접 호출한다
//  (로직 복제 금지 — 복제하면 테스트가 자기 사본만 검증하게 됨).
// ============================================================
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// ── 브라우저 환경 최소 스텁 (verify.mjs 와 동일 패턴 — gradecalc/utils 로드용) ──
function node() {
  return {
    innerHTML: '', textContent: '', value: '', dataset: {}, children: [], offsetWidth: 0,
    style: { setProperty() {}, removeProperty() {} },
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
    setAttribute() {}, getAttribute() { return null; }, removeAttribute() {},
    addEventListener() {}, appendChild() {}, remove() {}, focus() {}, click() {},
    querySelector() { return null; }, querySelectorAll() { return []; }, closest() { return null; },
  };
}
if (!globalThis.document) {
  globalThis.document = {
    getElementById() { return node(); }, querySelector() { return null; },
    querySelectorAll() { return []; }, createElement() { return node(); },
    addEventListener() {}, body: node(),
    documentElement: { setAttribute() {}, style: { setProperty() {}, removeProperty() {} } },
  };
  globalThis.window = globalThis;
  globalThis.addEventListener = () => {};
  globalThis.requestAnimationFrame = (cb) => { try { cb(); } catch (e) {} return 1; };
  globalThis.setTimeout = () => 0;
  globalThis.localStorage = { _d: {}, get length() { return Object.keys(this._d).length; }, key(i) { return Object.keys(this._d)[i]; }, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
  globalThis.CSS = { escape: (s) => s };
  globalThis.scrollTo = () => {};
  try { Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText() { return Promise.resolve(); } } }, configurable: true }); } catch (e) {}
}

// data.js 전역(SUBJECTS 등)을 로드 — state.js/evalplan.js가 모듈 평가 시 참조.
// (verify.mjs가 먼저 로드한 경우 중복이지만 무해)
if (!globalThis.SUBJECTS) {
  try {
    const assetsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
    const dataSrc = readFileSync(join(assetsDir, 'data.js'), 'utf8');
    const g = ['SUBJECTS', 'ACHIEVEMENTS', 'HS_SEMS', 'HS_SUBJECTS', 'HS_TYPE_COLOR', 'APPSTORE_APPS', 'RECOMMENDED_SITES', 'SW_DATA', 'LP_METHODS', 'LP_EVAL_METHODS', 'AFFECTIVE', 'AFFECTIVE_VERIFIED'];
    (0, eval)(dataSrc + '\n' + g.map(n => `try{globalThis.${n}=${n};}catch(e){}`).join(''));
  } catch (e) { console.error('data.js 로드 실패:', e.message); }
}

const { __gcTest } = await import('../assets/gradecalc.js');
const { state, compute, gradeCums, newStudent } = __gcTest;
const { __chasiTest } = await import('../assets/chasi.js');
const { __evalTest } = await import('../assets/evalplan.js');
const { __achvTest } = await import('../assets/achv.js');
const { __affTest } = await import('../assets/affective.js');
const { __simTest } = await import('../assets/simulator.js');
const { __lpTest } = await import('../assets/lessonplan.js');
const { __rubricTest } = await import('../assets/rubric.js');
const planCtx = await import('../assets/planctx.js');
const { getAchvKey, josa } = await import('../assets/utils.js');

// ── 테스트 헬퍼 ──────────────────────────────────────────────
function makeStudents(rows) {
  // rows: [sid, s1, s2, sp, a1?, a2?]
  return rows.map((t) => {
    const st = newStudent(t[0], t[1] ?? '', t[2] ?? '', t[3] ?? '');
    if (t.length > 4) st.a1 = t[4];
    if (t.length > 5) st.a2 = t[5];
    return st;
  });
}
function run(rows, ratios, tieMode) {
  state.students = makeStudents(rows);
  if (ratios) state.ratios = ratios;
  state.tieMode = tieMode || 'mid';
  return compute();
}
function gradesBySid(res) { const o = {}; res.rows.forEach((r) => { o[r.sid] = r.grade; }); return o; }
function counts(cums) { return cums.map((c, i) => c - (i ? cums[i - 1] : 0)); }

export function runGradeTests() {
  const snap = { students: state.students, ratios: state.ratios, tieMode: state.tieMode };
  let pass = 0; const fails = [];
  const eq = (name, got, want) => {
    const g = JSON.stringify(got), w = JSON.stringify(want);
    if (g === w) pass++; else fails.push(`${name}: got ${g} · want ${w}`);
  };

  // ── ① gcGradeCums 등급 경계 (누적 인원) — 소인원 분포 ──
  eq('cums N=1', gradeCums(1), [0, 0, 1, 1, 1]);          // 1명 → 3등급 1명
  eq('cums N=2', gradeCums(2), [0, 1, 1, 2, 2]);
  eq('cums N=3', gradeCums(3), [0, 1, 2, 3, 3]);
  eq('cums N=4', gradeCums(4), [0, 1, 3, 4, 4]);          // 문서 예: 2·3·3·4등급
  eq('cums N=5(조견표)', gradeCums(5), [1, 2, 3, 4, 5]);   // GC_GRADE_TABLE[5]
  eq('cums N=25', gradeCums(25), [3, 9, 17, 23, 25]);
  eq('분포 N=4 (등급별 인원)', counts(gradeCums(4)), [0, 1, 2, 1, 0]);
  eq('분포 N=25 (등급별 인원)', counts(gradeCums(25)), [3, 6, 8, 6, 2]); // 문서 예와 일치

  for (const [e1,e2,perf] of [[-10,70,40],[101,0,0],['',60,40],[NaN,60,40],[Infinity,0,0],[30,30,40.001],[30,30,39],['1x',59,40]]) {
    eq('잘못된 반영 비율 차단 ' + [e1,e2,perf], run([['1','100','0','0']], { e1,e2,perf }, 'mid'), null);
  }
  eq('소수 비율 허용', run([['1','100','100','33.34']], { e1:'33.33',e2:33.33,perf:33.34 }, 'mid').rows[0].total, 100);
  // ── ② 수행 무가공 합산 (v2 핵심 회귀 — 구버그: 수행에 비율 곱해 76) ──
  {
    const r = run([['1', '100', '100', '40']], { e1: 30, e2: 30, perf: 40 }, 'mid');
    eq('수행 무가공 100*.3+100*.3+40', r.rows[0].total, 100);
  }
  // ── ③ 결시 처리 (a1=false → 1차 0점) ──
  {
    const r = run([['1', '100', '100', '40', false, true]], { e1: 30, e2: 30, perf: 40 }, 'mid');
    eq('1차 결시', r.rows[0].total, 70); // 0 + 30 + 40
  }
  // ── ④ 5명 분포: 1등급이 반드시 존재 (구버그: 5명 시 1등급 0명) ──
  {
    const r = run([['A', '100'], ['B', '90'], ['C', '80'], ['D', '70'], ['E', '60']], { e1: 100, e2: 0, perf: 0 }, 'mid');
    eq('5명 등급(석차순)', r.rows.map((x) => x.grade), [1, 2, 3, 4, 5]);
  }
  // ── ⑤ 동점 경계: 중간석차 vs RANK.EQ 가 등급을 다르게 판정 ──
  {
    const rows = [['A', '100'], ['B', '100'], ['C', '90'], ['D', '80'], ['E', '70']];
    const ratios = { e1: 100, e2: 0, perf: 0 };
    eq('동점 top · RANK.EQ (전원 위 등급)', gradesBySid(run(rows, ratios, 'eq')), { A: 1, B: 1, C: 3, D: 4, E: 5 });
    eq('동점 top · 중간석차 (전원 아래 등급)', gradesBySid(run(rows, ratios, 'mid')), { A: 2, B: 2, C: 3, D: 4, E: 5 });
  }
  // ── ⑥ 반영 비율이 반영되는지 (1차만 100% → 총점=1차 점수) ──
  {
    const r = run([['1', '88', '0', '0']], { e1: 100, e2: 0, perf: 0 }, 'mid');
    eq('비율 100% 반영', r.rows[0].total, 88);
  }

  // ── ⑦ CSV 왕복: 우리가 내려준 양식을 그대로 다시 올려도 헤더가 데이터로 안 새는가 ──
  //    2026-08-13 실사용 결함: parseFloat('1차점수') 가 1 이라 헤더가 1번 학생으로 들어갔다.
  {
    const { parseCsv } = __gcTest;
    const 양식헤더 = '번호,1차점수,2차점수,수행점수(만점=반영비율)';

    const r1 = parseCsv(양식헤더 + '\r\n1,88,90,18\r\n2,70,75,15\r\n');
    eq('양식 헤더를 건너뛴다(행 수)', r1.length, 2);
    eq('첫 행이 헤더가 아니라 1번 학생', r1[0].sid, '1');
    eq('첫 행 점수가 문자가 아님', r1[0].s1, '88');

    // BOM 이 붙어 내려가므로(gcDownloadCsv) BOM 포함본도 같아야 한다
    const r2 = parseCsv('﻿' + 양식헤더 + '\r\n1,88,90,18\r\n');
    eq('BOM 붙은 양식도 헤더 건너뜀', r2.length, 1);

    // 점수를 아직 안 채운 첫 행을 헤더로 오인하면 안 된다
    const r3 = parseCsv('1,,,\r\n2,80,80,10\r\n');
    eq('빈 점수 첫 행은 데이터로 유지', r3.length, 2);
    eq('빈 점수 첫 행의 번호 보존', r3[0].sid, '1');

    // 헤더 없이 숫자만 올려도 첫 행이 살아야 한다
    const r4 = parseCsv('1,88,90,18\r\n2,70,75,15\r\n');
    eq('헤더 없는 CSV는 전부 데이터', r4.length, 2);
    eq('헤더 없는 CSV 첫 행 보존', r4[0].s1, '88');

    // 산출결과는 점수 입력 양식과 열 의미가 달라 오입력을 거부한다
    let resultRejected = false;
    try { parseCsv('번호,환산총점,등급\r\n1,88.5,2\r\n'); } catch (e) { resultRejected = /산출결과/.test(e.message); }
    eq('결과 CSV를 점수 입력으로 오인하지 않음', resultRejected, true);
  }

  // 상태 복원 (모듈 싱글턴 — 다른 검사에 영향 주지 않도록)
  state.students = snap.students; state.ratios = snap.ratios; state.tieMode = snap.tieMode;
  return { pass, fail: fails.length, fails };
}

// ============================================================
//  chasi (차시 계산) — chasiCalc·chasiWeeklyAlerts
//  ※ 월 경계·제외일의 시간대별 검증은 workflow-tests.mjs에서 추가 실행.
//  (2026-01-05=월 … 01-09=금, 01-10=토, 01-11=일)
// ============================================================
export function runChasiTests() {
  const { state, calc, alerts } = __chasiTest;
  const snap = JSON.stringify({ s: state.startDate, e: state.endDate, d: state.days, x: state.exceptions, sem: state.semester });
  let pass = 0; const fails = [];
  const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) pass++; else fails.push(`${name}: got ${g} · want ${w}`); };
  const set = (s, e, d, x) => { state.startDate = s; state.endDate = e; state.days = d; state.exceptions = x || []; };

  // 주당 시수 = days 합
  set('2026-01-05', '2026-01-09', [1, 1, 0, 0, 0]); eq('주당시수 2', calc().weeklyHours, 2);
  set('2026-01-05', '2026-01-09', [2, 0, 2, 0, 0]); eq('주당시수 4(블록)', calc().weeklyHours, 4);
  // 한 주(월~금) 매일 1시수 → 5차시
  set('2026-01-05', '2026-01-09', [1, 1, 1, 1, 1]); eq('한 주 5일 → 5차시', calc().total, 5);
  // 블록타임 월·수 → 4차시
  set('2026-01-05', '2026-01-09', [2, 0, 2, 0, 0]); eq('월·수 블록 → 4차시', calc().total, 4);
  // 주말만 선택된 범위 → 0 (요일 스킵)
  set('2026-01-10', '2026-01-11', [1, 1, 1, 1, 1]); eq('주말 범위 → 0', calc().total, 0);
  // 예외일이 수업일(수요일) 제거 → 4차시
  set('2026-01-05', '2026-01-09', [1, 1, 1, 1, 1], [{ id: 1, label: '행사', start: '2026-01-07', end: '2026-01-07' }]);
  eq('수요일 제외 → 4차시', calc().total, 4);
  // 잘못된 범위·빈 요일 → 0
  set('2026-01-09', '2026-01-05', [1, 1, 1, 1, 1]); eq('시작>종료 → 0', calc().total, 0);
  set('2026-01-05', '2026-01-09', [0, 0, 0, 0, 0]); eq('요일 0 → 0', calc().total, 0);
  // 월별 합 = 총계 (TZ로 월 경계가 흔들려도 합은 total과 일치)
  set('2026-03-02', '2026-04-30', [1, 1, 1, 1, 1]);
  { const r = calc(); eq('월별 합 == 총계', r.monthly.reduce((s, m) => s + m.hours, 0), r.total); }
  // 주별 변동 경고: 예외 없으면 0, 수요일 제외면 1건(lost 1)
  set('2026-01-05', '2026-01-09', [1, 1, 1, 1, 1]); eq('경고 없음', alerts().length, 0);
  set('2026-01-05', '2026-01-09', [1, 1, 1, 1, 1], [{ id: 1, label: '행사', start: '2026-01-07', end: '2026-01-07' }]);
  { const a = alerts(); eq('경고 1건 lost=1', [a.length, a[0] && a[0].lost], [1, 1]); }

  const b = JSON.parse(snap); state.startDate = b.s; state.endDate = b.e; state.days = b.d; state.exceptions = b.x; state.semester = b.sem;
  return { pass, fail: fails.length, fails };
}

// ============================================================
//  evalplan (평가계획 비율) — 비율 합계·자동 분배·논술형 반영비율
// ============================================================
export function runAchvTests() {
  const { mergeLevelTexts } = __achvTest;
  let pass = 0; const fails = [];
  const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) pass++; else fails.push(`${name}: got ${g} · want ${w}`); };

  // join: 마지막 문장만 종결형으로 남고, 앞 문장은 으며 → 고 순으로 교대
  eq('join 2개 (있다)',
    mergeLevelTexts(['가를 설명할 수 있다.', '나를 분석할 수 있다.'], 'join'),
    '가를 설명할 수 있으며, 나를 분석할 수 있다.');
  eq('join 3개 어미 교대',
    mergeLevelTexts(['가할 수 있다.', '나할 수 있다.', '다할 수 있다.'], 'join'),
    '가할 수 있으며, 나할 수 있고, 다할 수 있다.');
  eq('join 4개 어미 교대 반복',
    mergeLevelTexts(['가할 수 있다.', '나할 수 있다.', '다할 수 있다.', '라할 수 있다.'], 'join'),
    '가할 수 있으며, 나할 수 있고, 다할 수 있으며, 라할 수 있다.');
  // "한다." 종결 (컴퓨팅 시스템 영역 12건이 이 형태)
  eq('join 한다 종결',
    mergeLevelTexts(['시스템을 구성한다.', '시스템을 효과적으로 구성한다.'], 'join'),
    '시스템을 구성하며, 시스템을 효과적으로 구성한다.');
  eq('join 있다+한다 혼합',
    mergeLevelTexts(['가할 수 있다.', '나를 구성한다.', '다할 수 있다.'], 'join'),
    '가할 수 있으며, 나를 구성하고, 다할 수 있다.');
  // 규칙 밖 어미는 원문 보존 (데이터가 늘어도 문장이 깨지지 않게 하는 안전판)
  eq('join 규칙 밖 어미 원문 보존',
    mergeLevelTexts(['알 수 없음', '가할 수 있다.'], 'join'),
    '알 수 없음 가할 수 있다.');
  // 1개만 선택하면 연결이 일어나지 않는다
  eq('join 1개 = 원문', mergeLevelTexts(['가할 수 있다.'], 'join'), '가할 수 있다.');
  eq('raw 1개 = 원문', mergeLevelTexts(['가할 수 있다.'], 'raw'), '가할 수 있다.');
  // raw: 원문을 공백 1칸으로만 잇는다
  eq('raw 2개 공백 연결',
    mergeLevelTexts(['가할 수 있다.', '나할 수 있다.'], 'raw'),
    '가할 수 있다. 나할 수 있다.');
  // 빈 값·공백 처리
  eq('빈 배열 = 빈 문자열', mergeLevelTexts([], 'join'), '');
  eq('빈 문자열 항목 제거', mergeLevelTexts(['', '  ', '가할 수 있다.'], 'join'), '가할 수 있다.');
  eq('mode 생략 시 join', mergeLevelTexts(['가할 수 있다.', '나할 수 있다.']), '가할 수 있으며, 나할 수 있다.');

  // ── 실제 데이터로 수집·조립 (데이터가 바뀌면 잡히도록 실제 ACHIEVEMENTS 사용) ──
  const { collectSelectedStds, buildLevelParagraphs } = __achvTest;

  const picked = collectSelectedStds('middle', ['[9정03-01]', '[9정03-02]']);
  eq('수집 2건', picked.stds.length, 2);
  eq('수집 순서 = 코드순', picked.stds.map(s => s.code), ['[9정03-01]', '[9정03-02]']);
  eq('과목명', picked.subj.name, '중학교 정보');
  eq('없는 코드는 무시', collectSelectedStds('middle', ['[9정03-01]', '[9정99-99]']).stds.length, 1);
  eq('빈 선택', collectSelectedStds('middle', []).stds.length, 0);
  eq('없는 과목 = null', collectSelectedStds('nope', ['[9정03-01]']), null);

  // 고등학교는 getAchvKey가 '_고' 접미사를 붙여야 찾힌다 (키 접미사 회귀 방지)
  eq('고등 과목 수집', collectSelectedStds('high', ['[12정03-01]']).stds.length, 1);

  const paras = buildLevelParagraphs(picked.stds, 'join');
  eq('5개 레벨 모두 생성', Object.keys(paras), ['A', 'B', 'C', 'D', 'E']);
  eq('A 문단은 마지막만 종결형', /있다\.$/.test(paras.A.text), true);
  eq('A 문단에 연결어미 등장', paras.A.text.includes('있으며,'), true);
  eq('A 출처 코드 2건', paras.A.codes, ['[9정03-01]', '[9정03-02]']);
  eq('raw 모드는 연결어미 없음', buildLevelParagraphs(picked.stds, 'raw').A.text.includes('있으며,'), false);
  eq('빈 선택이면 빈 문단', buildLevelParagraphs([], 'join').A.text, '');

  // ── data.js 정합성: 모든 과목의 모든 도메인명이 ACHIEVEMENTS 키와 매칭되어야 한다 ──
  // 하나라도 어긋나면 그 단원이 학기 단위 성취수준·ABCDE 모달에서 통째로 누락된다
  // (2026-07-21 실사고: 소프트웨어와 생활 3개 단원의 " 영역" 접미사 불일치로 19개 중 7개만 반영).
  SUBJECTS.filter(s => s.domains && s.domains.length).forEach(s => {
    // 도메인이 하나도 매칭 안 되면 성취수준 미보유 과목(예: 프로그래밍 — 데이터 부재는 의도됨). 스킵.
    // 하나라도 매칭되면 성취수준을 가진 과목이므로 나머지도 전부 매칭돼야 한다(부분 불일치 = 오타).
    if (!s.domains.some(d => ACHIEVEMENTS[getAchvKey(s.id, d.name)])) return;
    s.domains.forEach(d => {
      eq(`도메인 키 매칭 ${s.id}/${d.name}`, !!ACHIEVEMENTS[getAchvKey(s.id, d.name)], true);
    });
  });

  return { pass, fail: fails.length, fails };
}

export function runAffectiveTests() {
  let pass = 0; const fails = [];
  const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) pass++; else fails.push(`${name}: got ${g} · want ${w}`); };

  const { affectiveSubjects, affectiveRows } = __affTest;

  // 데이터 있는 과목만 노출
  const subs = affectiveSubjects();
  eq('과목 목록은 배열', Array.isArray(subs), true);
  eq('middle 포함', subs.some(s => s.id === 'middle'), true);
  eq('프로그래밍 제외', subs.some(s => s.id === 'prog'), false);

  // 조회
  const rows = affectiveRows('middle');
  eq('middle 행 존재', Array.isArray(rows) && rows.length > 0, true);
  eq('행 필드', Object.keys(rows[0]).sort(), ['assess', 'codes', 'domain', 'values']);
  eq('없는 과목 = null', affectiveRows('nope'), null);

  // 정합성: 모든 과목의 domain이 SUBJECTS에 실재, codes가 성취기준에 실재
  affectiveSubjects().forEach(s => {
    const subj = SUBJECTS.find(x => x.id === s.id);
    const domainNames = new Set(subj.domains.map(d => d.name));
    const allCodes = new Set(subj.domains.flatMap(d => d.items.map(it => it.code)));
    affectiveRows(s.id).forEach(r => {
      eq(`정합 ${s.id}/${r.domain} 도메인실재`, domainNames.has(r.domain), true);
      eq(`정합 ${s.id}/${r.domain} 성취수준키`, !!ACHIEVEMENTS[getAchvKey(s.id, r.domain)], true);
      (r.codes || []).forEach(c => eq(`정합 ${s.id}/${r.domain} 코드 ${c}`, allCodes.has(c), true));
      eq(`정합 ${s.id}/${r.domain} values 비지않음`, (r.values || []).length > 0, true);
      eq(`정합 ${s.id}/${r.domain} assess 비지않음`, (r.assess || []).length > 0, true);
    });
  });

  return { pass, fail: fails.length, fails };
}

export function runEvalTests() {
  const { ratioSum, essayRatio, distribute } = __evalTest;
  let pass = 0; const fails = [];
  const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) pass++; else fails.push(`${name}: got ${g} · want ${w}`); };

  // 비율 합계
  eq('합계 100', ratioSum([{ ratio: 30 }, { ratio: 30 }, { ratio: 40 }]), 100);
  eq('합계 미달 90', ratioSum([{ ratio: 40 }, { ratio: 50 }]), 90);
  eq('빈/문자 무시', ratioSum([{ ratio: 50 }, { ratio: '' }, {}]), 50);
  // 자동 분배: 합이 항상 100, 앞쪽이 나머지 흡수
  eq('분배 3개 = [34,33,33]', distribute(3), [34, 33, 33]);
  eq('분배 4개 = [25,25,25,25]', distribute(4), [25, 25, 25, 25]);
  eq('분배 7개 합 100', distribute(7).reduce((s, x) => s + x, 0), 100);
  eq('분배 6개 = [17,17,17,17,16,16]', distribute(6), [17, 17, 17, 17, 16, 16]);
  eq('분배 0개 = []', distribute(0), []);
  // 논술형 반영비율: 정기시험은 논술 배점 비중 × 반영비율, 수행은 isEssay면 전액
  eq('시험 논술 절반', essayRatio([{ type: 'exam', ratio: 40, scoreChoice: 50, scoreEssay: 50 }]), 20);
  eq('시험 논술 0', essayRatio([{ type: 'exam', ratio: 40, scoreChoice: 100, scoreEssay: 0 }]), 0);
  eq('수행 논술형 전액', essayRatio([{ type: 'perf', ratio: 30, isEssay: true }]), 30);
  eq('수행 비논술 0', essayRatio([{ type: 'perf', ratio: 30, isEssay: false }]), 0);
  eq('혼합 20+30=50', essayRatio([{ type: 'exam', ratio: 40, scoreChoice: 50, scoreEssay: 50 }, { type: 'perf', ratio: 30, isEssay: true }]), 50);

  return { pass, fail: fails.length, fails };
}


// ── 고교학점제 시뮬레이터: 2022 개정 기본 4학점·카드별 3~5학점 ──
export function runSimTests() {
  const { setGrid, hsTotals, hsCopyText, hsSetCredit, hsPlace, grid } = __simTest;
  let pass = 0; const fails = [];
  const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) pass++; else fails.push(name + ': got ' + g + ' · want ' + w); };
  eq('과목 기본 4학점', HS_SUBJECTS.map(s => s.credit), [4, 4, 4, 4, 4, 4]);
  const e = id => ({ id, mode: 'solo', credit: 4 });
  setGrid({ '1-1': [e('s1')], '1-2': [e('s3')], '2-1': [e('s4')], '2-2': [e('s5')], '3-1': [e('s2')], '3-2': [e('s6')] });
  eq('6과목 배치 = 24학점', hsTotals().total, 24);
  hsSetCredit('3-2', 0, '5');
  eq('하나를 5학점으로 = 25학점', hsTotals().total, 25);
  eq('학년별 합계 반영', hsTotals().yc, { 1: 8, 2: 8, 3: 9 });
  eq('복사 텍스트에 5학점', hsCopyText().includes('[3학년 2학기] 프로그래밍(5학점)'), true);
  eq('복사 텍스트 총계', hsCopyText().split('\n').pop(),'총 25학점 (1학년 8 · 2학년 8 · 3학년 9)');
  hsSetCredit('3-2', 0, '7');
  eq('범위 밖(7) 무시', hsTotals().total, 25);
  // 옛 형태(credit 없음·문자열 id)는 과목 기본값으로 읽는다
  setGrid({ '1-1': [{ id: 's1', mode: 'solo' }, 's3'] });
  eq('credit 없는 옛 항목 = 기본 4학점', hsTotals().total, 8);
  // 같은 학년 두 학기의 같은 과목(분반)은 한 번만 세고, 학점을 바꾸면 짝도 같이 바뀐다
  setGrid({ '2-1': [e('s3')], '2-2': [e('s3')] });
  eq('분반 짝 1회 계산', hsTotals().total, 4);
  hsSetCredit('2-2', 0, 3);
  eq('분반 짝 학점 동기화', grid()['2-1'][0].credit, 3);
  eq('분반 짝 3학점', hsTotals().total, 3);
  // 먼저 편성한 2학기 과목의 조정 학점을 나중에 만든 1학기 분반에도 적용한다.
  setGrid({ '3-2': [{ ...e('s3'), credit: 5 }] });
  hsPlace('3-1', 's3');
  eq('나중에 추가한 분반의 학점', grid()['3-1'][0].credit, 5);
  eq('분반 추가로 조정 학점이 바뀌지 않음', hsTotals().total, 5);
  hsPlace('2-1', 's3');
  eq('다른 학년은 기본 학점', grid()['2-1'][0].credit, 4);
  setGrid({});
  return { pass, fail: fails.length, fails };
}

// ── 수업계획: 저장 형식 마이그레이션·주차 해석·자동 배분 ──
export function runLessonTests() {
  const { migrate, parseWeek, formatMW, distribute, copyPlain, copyHtml, setState } = __lpTest;
  let pass = 0; const fails = [];
  const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) pass++; else fails.push(name + ': got ' + g + ' · want ' + w); };
  // v1 저장본(문자열 method/evalMethod)을 깨지 않고 배열로 옮긴다
  const v1 = { subjectIdx: 2, semester: 1, startMW: '3/1', endMW: '7/2', generated: true,
    rows: [{ monthWeek: '3/1', domain: '데이터', linkedCodes: ['[12정01-01]'], method: '실습', evalMethod: '수행평가' },
           { monthWeek: '3/2', domain: '', linkedCodes: [], method: '', evalMethod: '' }] };
  const m = migrate(structuredClone(v1));
  eq('v1 method → methods', m.rows[0].methods, ['실습']);
  eq('v1 evalMethod → evalMethods', m.rows[0].evalMethods, ['수행평가']);
  eq('빈 문자열은 빈 배열', [m.rows[1].methods, m.rows[1].evalMethods], [[], []]);
  eq('유형 기본 수업', m.rows.map(r => r.kind), ['lesson', 'lesson']);
  eq('기존 값 보존', [m.subjectIdx, m.rows[0].domain, m.rows[0].linkedCodes], [2, '데이터', ['[12정01-01]']]);
  eq('옛 필드 제거', 'method' in m.rows[0] || 'evalMethod' in m.rows[0], false);
  eq('두 번 돌려도 같음', JSON.stringify(migrate(structuredClone(m))), JSON.stringify(m));
  eq('startMW 없는 초기화 상태 복구', migrate({ subjectIdx: 1, semester: 2, generated: false, rows: [] }).startMW, '8/2');
  const gen = __lpTest.genWeeks;
  eq('월요일 5개인 달', gen(1,'3/1','3/5',2026), ['3/1','3/2','3/3','3/4','3/5']);
  eq('5주에서 다음 달', gen(1,'3월 5주','4/1',2026), ['3/5','4/1']);
  eq('없는 주차', gen(1,'4/1','4/5',2026), []);
  eq('역순', gen(1,'6/1','4/1',2026), []);
  eq('2학기 연도 경계', gen(2,'12/4','1/2',2026), ['12/4','1/1','1/2']);
  eq('이듬해의 1월 5주차', gen(2,'1/4','1/5',2027), ['1/4','1/5']);
  eq('1학기 연도 경계 거부', gen(1,'12/4','1/2',2026), []);
  // 주차: '3/1'·'3월 1주' 모두, 범위 밖 거부
  eq('3/1', parseWeek('3/1'), { m: 3, w: 1 });
  eq('3월 1주', parseWeek('3월 1주'), { m: 3, w: 1 });
  eq('13/1 거부', parseWeek('13/1'), null);
  eq('3/6 거부', parseWeek('3/6'), null);
  eq('표시 형식', formatMW('11/4'), '11월 4주');
  // 자동 배분: 순서 유지·누락/중복 없음
  const flat = d => d.flat();
  eq('12개→4주', distribute(12, 4), [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11]]);
  eq('10개→4주 전부 한 번씩', flat(distribute(10, 4)), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  eq('10개→4주 고르게', distribute(10, 4).map(x => x.length), [2, 3, 2, 3]);
  eq('3개→6주 걸쳐 배치', distribute(3, 6), [[0], [0], [1], [1], [2], [2]]);
  eq('0주', distribute(5, 0), []);
  // 복사: 비수업 행은 유형 이름, 성취기준·방법 비움
  setState({ subjectIdx: 1, semester: 1, startMW: '3/1', endMW: '3/2', generated: true,
    rows: [{ monthWeek: '3/1', kind: 'exam', domain: 'x', linkedCodes: ['a'], content: '중간고사', methods: ['실습'], evalMethods: [] }] });
  eq('정기시험 행 복사', copyPlain().split('\n')[1], '3월 1주\t정기시험\t\t중간고사\t\t');
  eq('HTML 표에 학습 내용 열', copyHtml().includes('>학습 내용</th>'), true);
  setState(null);
  return { pass, fail: fails.length, fails };
}

// ── 수업/평가계획 연결(2026-10): 공통 기준·슬롯·가져오기 ──
export function runPlanLinkTests() {
  let pass = 0; const fails = [];
  const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) pass++; else fails.push(name + ': got ' + g + ' · want ' + w); };
  const { planByDomain, applyChasi, setState, state } = __lpTest;
  // 1-5 단원 경계 배분: 중학교 정보, 수업 16주(18주 - 정기시험 2주)
  const mid = SUBJECTS.find(s => s.id === 'middle');
  const counts = mid.domains.map(d => d.items.length);
  const p16 = planByDomain(counts, 16);
  eq('16주: 섞이지 않음', p16.mixed, false);
  eq('16주: 어떤 주에도 단원 1개', p16.weeks.every(w => new Set(w.map(x => x.d)).size <= 1), true);
  eq('16주: 성취기준 전부 한 번씩', p16.weeks.flat().length, counts.reduce((a, b) => a + b, 0));
  eq('16주: 단원마다 최소 1주', counts.map((_, d) => p16.weeks.filter(w => w.some(x => x.d === d)).length >= 1), counts.map(() => true));
  eq('16주: 주 수 그대로', p16.weeks.length, 16);
  eq('단원 순서 유지', p16.weeks.flat().map(x => x.d), [...p16.weeks.flat().map(x => x.d)].sort((a, b) => a - b));
  const p3 = planByDomain(counts, 3);
  eq('주 < 단원 수 → mixed', p3.mixed, true);
  eq('mixed도 전부 배치', p3.weeks.flat().length, counts.reduce((a, b) => a + b, 0));
  const p40 = planByDomain([2, 3], 40);
  eq('주가 많으면 한 성취기준이 여러 주', p40.weeks.length, 40);
  // 1-2 차시 계산기 → 주 계획
  const ch = __chasiTest;
  Object.assign(ch.state, { year: 2026, semester: 1, startDate: '2026-03-03', endDate: '2026-07-11', days: [1, 0, 1, 0, 0],
    exceptions: [{ id: 1, label: '1차 고사', start: '2026-04-20', end: '2026-04-24' }, { id: 2, label: '2차 고사', start: '2026-06-29', end: '2026-07-03' }] });
  const plan = ch.weekPlan();
  eq('수업계획과 차시 계산기의 주차 일치', __lpTest.genWeeks(1,'3/1','7/1',2026), plan.weeks.map(w => w.mw));
  eq('정기시험 주 2개', plan.weeks.filter(w => w.kind === 'exam').map(w => w.mw), ['4/3', '6/5']);
  eq('시험 주 차시 0', plan.weeks.filter(w => w.kind === 'exam').map(w => w.hours), [0, 0]);
  eq('주별 차시 합 = 총 차시', plan.total, ch.calc().total);
  eq('요약 문구', ch.summary(plan).includes('정기시험 2주'), true);
  ch.state.exceptions.push({ id: 3, label: '체육대회', start: '2026-05-04', end: '2026-05-08' }, { id: 4, label: '여름방학', start: '2026-07-06', end: '2026-07-10' });
  const plan2 = ch.weekPlan();
  eq('한 주 전체 행사 → 학교행사', plan2.weeks.find(w => w.mw === '5/1').kind, 'event');
  eq('방학 사유 → 방학', plan2.weeks.find(w => w.mw === '7/1').kind, 'vacation');
  // 1-3 수업계획 → 평가 후보
  const L = (mw, kind, codes = [], dom = '', perf = false) => ({ monthWeek: mw, kind, domain: dom, linkedCodes: codes, content: '', methods: [], evalMethods: perf ? ['수행평가'] : [] });
  const lesson = { generated: true, rows: [L('3/1', 'lesson', ['a'], 'D1'), L('3/2', 'lesson', ['b'], 'D1', true), L('4/3', 'exam'), L('5/1', 'lesson', ['c'], 'D2', true), L('5/2', 'lesson', ['d'], 'D2', true), L('6/5', 'exam'), L('7/1', 'lesson', ['e'], 'D3')] };
  const cands = __evalTest.candidates(lesson);
  eq('시험 2개 이름', cands.filter(x => x.type === 'exam').map(x => x.name), ['1차 정기시험(중간)', '2차 정기시험(기말)']);
  eq('1차 범위 = 처음~직전 주', cands[0].linkedCodes, ['a', 'b']);
  eq('2차 범위 = 1차 다음 주~직전 주', cands[1].linkedCodes, ['c', 'd']);
  eq('시험 시기', cands.slice(0, 2).map(x => x.period), ['4월 3주', '6월 5주']);
  eq('수행평가 단원별 묶음', cands.filter(x => x.type === 'perf').map(x => [x.linkedCodes, x.period]), [[['b'], '3월 2주'], [['c', 'd'], '5월 1주 ~ 5월 2주']]);
  eq('시험 1회 기본 이름 = 2차(기말)', __evalTest.examNames(1), ['2차 정기시험(기말)']);
  eq('시험 1회 중간 선택', __evalTest.examNames(1, 'mid'), ['1차 정기시험(중간)']);
  eq('수업계획 없으면 null', __evalTest.candidates(null), null);
  // 루브릭 ← 수행평가
  eq('루브릭 불러오기 값', __rubricTest.fromPerf({ name: '프로젝트', linkedCodes: ['x'], ratio: 30 }).totalScore, '30');
  // 슬롯 분리: 2학기로 바꿔도 1학기 수업계획은 남는다
  planCtx.set({ subjectId: 'middle', semester: 1 });
  setState({ subjectIdx: 1, semester: 1, startMW: '3/1', endMW: '3/2', generated: true, rows: [L('3/1', 'lesson', ['q'])] });
  planCtx.set({ semester: 2 });
  eq('2학기 슬롯은 비어 있음', state().generated, false);
  planCtx.set({ semester: 1 });
  eq('1학기로 돌아오면 그대로', state().rows.map(r => r.linkedCodes), [['q']]);
  // 3-2 커버리지 분모: 수업계획이 있으면 거기 배치된 성취기준(학기), 없으면 학년 전체
  const { coverageBase } = __evalTest;
  eq('수업계획 있음 → 학기 기준', coverageBase(), { codes: ['q'], semester: true });
  setState(null);
  planCtx.set({ semester: 2 });
  eq('수업계획 없음 → 학년 전체', coverageBase().semester, false);
  eq('학년 전체 = 과목 성취기준 수', coverageBase().codes.length, counts.reduce((a, b) => a + b, 0));
  planCtx.set({ semester: 1 });
  setState(null);
  return { pass, fail: fails.length, fails };
}

// ── 조사 유틸(결과 없음 문구 '"파이썬"는' 오류 방지) ──
export function runJosaTests() {
  let pass = 0; const fails = [];
  const eq = (name, got, want) => { if (got === want) pass++; else fails.push(name + ': got ' + got + ' · want ' + want); };
  const cases = [['파이썬', '은/는', '파이썬은'], ['코딩', '은/는', '코딩은'], ['알고리즘', '이/가', '알고리즘이'], ['데이터', '은/는', '데이터는'],
    ['AI', '은/는', 'AI는'], ['HTML', '은/는', 'HTML은'], ['12정01-01', '을/를', '12정01-01을'], ['3', '은/는', '3은'], ['2', '은/는', '2는'],
    ['서울', '으로/로', '서울로'], ['학교', '으로/로', '학교로'], ['교실', '으로/로', '교실로'], ['책상', '으로/로', '책상으로'], ['"파이썬"', '은/는', '"파이썬"은']];
  cases.forEach(([w, p, want]) => eq(w + ' ' + p, josa(w, p), want));
  return { pass, fail: fails.length, fails };
}

// 전체 집계 (verify [5]가 호출)
export function runAllTests() {
  const parts = [['gradecalc', runGradeTests()], ['chasi', runChasiTests()], ['evalplan', runEvalTests()], ['achv', runAchvTests()], ['affective', runAffectiveTests()], ['simulator', runSimTests()], ['lessonplan', runLessonTests()], ['plan-link', runPlanLinkTests()], ['josa', runJosaTests()]];
  let pass = 0; const fails = [];
  for (const [name, r] of parts) { pass += r.pass; r.fails.forEach(f => fails.push(name + ' — ' + f)); }
  return { pass, fail: fails.length, fails, parts };
}

// ── 단독 실행 ───────────────────────────────────────────────
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = runAllTests();
  console.log('\n\x1b[1m계산 로직 단위 테스트 (gradecalc · chasi · evalplan · achv · affective)\x1b[0m');
  r.parts.forEach(([name, p]) => console.log(`   ${p.fail === 0 ? '\x1b[32m✓\x1b[0m' : '\x1b[31m✗\x1b[0m'} ${name}: ${p.pass}건 ${p.fail === 0 ? '통과' : `· ${p.fail}건 실패`}`));
  if (r.fail === 0) {
    console.log(`   \x1b[32m✓\x1b[0m 합계 ${r.pass}건 전부 통과`);
    process.exit(0);
  } else {
    r.fails.forEach((f) => console.log('   \x1b[31m✗\x1b[0m ' + f));
    console.log(`\n \x1b[41m\x1b[37m ❌ ${r.fail}건 실패 / ${r.pass}건 통과 \x1b[0m`);
    process.exit(1);
  }
}
