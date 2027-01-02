// ============================================================
//  정글 렌더 불변식 규칙
//  실행:  node tools/invariants.mjs   (위반 있으면 종료코드 1)
//
//  규칙 하나는 반드시 "가짜"(일부러 깨진 화면)를 함께 갖는다.
//  하네스는 매번 "이 규칙이 그 가짜를 실제로 잡는가"를 확인한다.
//  없으면 영원히 통과만 하는 죽은 규칙이 쌓이고, 그물이 있다는 착각만 남는다.
//
//  ⚠️ 이 파일은 렌더 방법을 모른다. 렌더는 tools/render.mjs에 있다.
// ============================================================
import { pathToFileURL } from 'node:url';
import { renderAll, checkCounts } from './render.mjs';
import { locate, normalize, stylesheetHref } from './shell.mjs';

const 제목 = s => (s.html.match(/id="achvModalTitle"[^>]*>([^<]*)</) || [, ''])[1];

// 행 이름과 열 개수를 확인한 뒤 정렬을 비교한다. 속성 순서·공백·클래스 추가는 무관하다.
const EVAL_ROWS = ['ratio', 'score', 'essay', 'standards', 'elements', 'period'];
function attribute(attrs, name) {
  const match = [...attrs.matchAll(/(?:^|\s)([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
    .find(m => m[1].toLowerCase() === name);
  return match ? (match[2] ?? match[3] ?? match[4]) : '';
}
function evalTableAlignment(screen) {
  const body = screen.html.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i);
  if (!body) return '평가계획 표 본문을 찾지 못했다';
  const rows = [...body[1].matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)];
  if (rows.length !== EVAL_ROWS.length) return '평가계획 본문 행이 누락되거나 중복됐다';
  const columns = screen.meta.dataColumns;
  if (!Number.isInteger(columns) || columns < 2) return '예상 데이터 열 개수가 없다';
  for (const id of EVAL_ROWS) {
    const matched = rows.filter(row => attribute(row[1], 'data-eval-row') === id);
    if (matched.length !== 1) return id + ': 필수 행이 누락되거나 중복됐다';
    const cells = [...matched[0][2].matchAll(/<td\b([^>]*)>[\s\S]*?<\/td>/gi)];
    if (cells.length !== columns + 1) return id + ': 데이터 셀이 누락되거나 중복됐다';
    // 첫 칸은 행 제목. 배경색에 의존해 라벨 여부를 추측하지 않는다.
    const aligns = cells.slice(1).map(cell => {
      const style = attribute(cell[1], 'style');
      const declarations = [...style.matchAll(/(?:^|;)\s*text-align\s*:\s*([^;]+)/gi)];
      return declarations.length ? declarations.at(-1)[1].trim().toLowerCase() : '(없음)';
    });
    if (new Set(aligns).size > 1) return id + ': 한 행의 데이터 칸 정렬이 섞였다: ' + aligns.join(' / ');
  }
  return null;
}

// 시뮬레이터: 배치 카드의 선택된 학점 합 = 요약의 "총 N학점" (분반 짝이 없는 편성 기준)
function simCreditTotal(screen) {
  const selects = [...screen.html.matchAll(/<select class="sim-credit-select"[\s\S]*?<\/select>/g)];
  if (!selects.length) return '배치 카드의 학점 선택이 없다(학점이 고정 표시로 돌아갔을 수 있다)';
  const picked = selects.map(m => (m[0].match(/<option value="(\d)" selected>/) || [])[1]);
  if (picked.some(v => !v)) return '선택된 학점이 없는 카드가 있다';
  const sum = picked.reduce((a, v) => a + +v, 0);
  const total = +((screen.html.match(/총 (\d+)학점/) || [])[1]);
  return total === sum ? null : `카드 학점 합 ${sum} ≠ 요약 총 ${total}학점`;
}

// <button> 안에 또 다른 버튼(진짜 <button> 또는 role="button")이 있으면 위반. 중첩 깊이를 세며 훑는다.
function nestedInteractive(screen) {
  let depth = 0;
  for (const m of screen.html.matchAll(/<(\/?)(button)\b([^>]*)>|<[a-z]+\b[^>]*\brole="button"[^>]*>/gi)) {
    if (m[2]) {
      if (m[1]) { depth = Math.max(0, depth - 1); continue; }
      if (depth > 0) return '버튼 안에 버튼이 있다: ' + m[0].slice(0, 60);
      depth++;
    } else if (depth > 0) return '버튼 안에 role=button 요소가 있다: ' + m[0].slice(0, 60);
  }
  return null;
}

export const RULES = [
  {
    id:'course-comparison-data',
    왜:'주관적인 난이도와 교육과정 원자료를 혼동하지 않도록 두 과목을 구분하고 점·숫자·원자료가 일치해야 한다.',
    대상:'reading',
    검사: ({html,meta}) => {
      if (meta.tool !== 'guide') return null;
      const charts = [...html.matchAll(/<section class="guide-chart"[^>]*data-course="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)];
      if (charts.length !== 2 || charts[0][1] === charts[1][1]) return '비교할 두 과목이 다르지 않음';
      for (const [,id,body] of charts) {
        const dots = (body.match(/<i><\/i>/g)||[]).length;
        const total = Number(body.match(/<strong>(\d+)개<\/strong>/)?.[1]);
        if (!dots || dots !== total || dots !== meta.totals[id]) return id+' 비교 수치 불일치';
      }
      return html.includes('주관적') && html.includes('data-onchange="ov:guide"') ? null : '직접 선택 또는 난이도 안내 누락';
    },
    가짜: {html:'<section class="guide-chart" data-course="ds"><strong>19개</strong><i></i></section><section class="guide-chart" data-course="ai"><strong>19개</strong></section>', meta:{tool:'guide',totals:{ds:19,ai:19}}},
  },
  {
    id:'reading-controls',
    왜:'교육과정의 바로가기가 화면을 떠나지 않고 해당 소제목에 닿아야 하며 교과서 전환은 선택 여부를 전달해야 한다.',
    대상:'reading',
    검사: ({html,meta}) => {
      if (meta.tool==='map') {
        const destinations = [...html.matchAll(/<button[^>]+data-onclick="ov:jumpSection"[^>]*>/g)].map(m=>attribute(m[0],'aria-controls'));
        if (new Set(destinations).size !== 3 || !destinations.every(id=>html.includes('tabindex="-1" id="'+id+'"'))) return '이동할 수 있는 소제목이 빠짐';
      }
      if (meta.tool==='textbook') {
        const buttons = [...html.matchAll(/<button[^>]+data-onclick="tb:switch"[^>]*>/g)];
        if (buttons.map(m=>attribute(m[0],'aria-pressed')).sort().join(',')!=='false,true') return '교과서 선택 상태 누락';
      }
      return nestedInteractive({html});
    },
    가짜: {html:'<button data-onclick="tb:switch">교과서</button>',meta:{tool:'textbook'}},
  },
  {
    id: 'compare-jump-targets',
    왜: '중·고 비교의 영역을 누르면 고정 메뉴 아래로 그 영역 제목이 드러나고 초점이 옮겨야 한다. 실제 간격은 site-ui-tests에서 잰다.',
    대상: 'reading',
    검사: ({html,meta}) => {
      if (meta.tool !== 'compare') return null;
      const jumps = [...html.matchAll(/<button\b[^>]*data-onclick="ov:jumpDomain"[^>]*>/g)].map(m=>attribute(m[0],'aria-controls'));
      const targets = [...html.matchAll(/<h3\b[^>]*>/g)].map(m=>m[0]).filter(h => attribute(h,'class').split(/\s+/).includes('cmp-domain-title') && attribute(h,'tabindex')==='-1');
      return jumps.length && new Set(jumps).size===jumps.length && jumps.every(id=>id && targets.some(h=>attribute(h,'id')===id))
        ? null : '영역별 이동 버튼에 연결된 제목이나 초점 대상 누락';
    },
    가짜: {html:'<button data-onclick="ov:jumpDomain" aria-controls="cmp-domain-0">데이터</button><h3 id="cmp-domain-0">데이터</h3>',meta:{tool:'compare'}},
  },
  {
    id: 'prompt-first',
    왜: '요청문 작성과 복사에는 키가 필요 없다. 입력과 직접 전송이 섞이거나 키 입력이 첫 화면을 막으면 안 된다.',
    대상: 'aiTool',
    검사: ({html}) => {
      const panel = html.match(/<details\b[^>]*class="gemini-key-panel"[^>]*>[\s\S]*?<\/details>/)?.[0];
      if (!panel || /\bopen\b/.test(panel.split('>')[0])) return '선택형 Gemini 영역이 접혀 있지 않음';
      if (!panel.includes('type="password"') || !panel.includes('Google') || !panel.includes(':generate"')) return '외부 전송 안내 또는 실행 누락';
      const local = html.replace(panel,'');
      return local.includes('id="promptText"') && local.includes('data-onclick="gem:copyPrompt"')
        && local.includes('id="promptExample"') && !local.includes('id="geminiKeyInput"')
        && !local.includes(':generate"') ? null : '로컬 입력·복사와 직접 전송의 경계가 깨짐';
    },
    가짜: {html:'<details class="gemini-key-panel" open><input id="geminiKeyInput"></details>'},
  },
  {
    id: 'library-controls',
    왜: '도구가 많아져도 키보드로 검색·초기화·결과 확인이 가능하고, 주소를 복사할 때 다른 페이지가 열리지 않아야 한다.',
    대상: 'library',
    검사: ({html,meta}) => {
      const input = html.match(/<input\b[^>]*type="search"[^>]*>/)?.[0] || '';
      const id = attribute(input, 'id');
      if (!id || !html.includes('for="' + id + '"') || !html.includes('role="status"') || !/data-onclick="rs:(reset|clear)"/.test(html)) return '검색 이름·초기화·결과 상태 누락';
      if (meta.tool !== 'software' && !html.includes('data-onclick="rs:copyLink"')) return '자료 주소 복사 누락';
      return /<a\b[^>]*>(?:(?!<\/a>)[\s\S])*<button\b/i.test(html) ? '링크에 복사 버튼이 중첩됨' : nestedInteractive({html});
    },
    가짜: {html:'<input type="search" id="siteSearch"><a><button>복사</button></a>',meta:{tool:'site'}},
  },
  {
    id: 'plan-field-names',
    왜: '서로 다른 주차·평가·배점 입력을 이름으로 구별해야 한다. 표를 좁게 접어도 열 제목에 의존하지 않는다.',
    대상: 'planForm',
    검사: ({html}) => {
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
      if (new Set(ids).size !== ids.length) return '같은 ID를 여러 입력이 공유';
      const inputs = [...html.matchAll(/<(?:input|select|textarea)\b[^>]*>|<div\b[^>]*contenteditable="true"[^>]*>/g)];
      if (!inputs.length) return '검사할 입력이 없음';
      for (const {0:field,index} of inputs) {
        const id = attribute(field,'id');
        if (attribute(field,'aria-label') || attribute(field,'aria-labelledby') || (id && html.includes('for="' + id + '"'))) continue;
        const before = html.slice(0,index);
        if (before.lastIndexOf('<label') > before.lastIndexOf('</label>')) continue;
        return '입력 이름 누락 ' + field.slice(0,88);
      }
      return null;
    },
    가짜: {html:'<label>배점</label><input type="number" placeholder="만점">'},
  },
  {
    id: 'plan-editing',
    왜: '긴 계획표는 주차·문항으로 이동할 수 있고, 점수 입력 후 검산과 채점기준 복사를 같은 페이지에서 끝내야 한다.',
    대상: 'planForm',
    검사: ({html,meta}) => {
      const required = {
        lesson:['id="lpJump"', 'data-onchange="lp:jump"', 'data-row="1"', 'data-onclick="lp:copy"', 'lp:content'],
        regexam:['id="rxJump"', 'data-question="0"', 'id="regExamHint"', 'id="regExamStats"'],
        rubric:['rubric:rowScore','rubric:rowText','id="rubricScores"', 'rubric:copy1','rubric:copy2'],
        grade:['data-onclick="gc:openCsv"', 'id="gcCsvFile"', 'gc:calc'],
        chasi:['chasiExcLabelInput','chasiExcStartInput','chasiExcEndInput','chasi-result-total'],
        eval:['evalName_0','evalRatio_0','evalElements_0','ev:openModal'],
      }[meta.tool];
      if (!required || required.some(t => !html.includes(t))) return '편집 동작이나 확인할 결과가 사라짐';
      if (html.includes('<b data-audit-injection>')) return '입력값이 실제 태그로 해석됨';
      return nestedInteractive({html});
    },
    가짜: {html:'<table><tr data-row="1"></tr></table>',meta:{tool:'lesson'}},
  },
  {
    id: 'exam-visible-totals',
    왜: '배점이 위에는 4점, 아래에는 0점으로 남던 문제를 막는다. 입력 후 갱신은 site-ui-tests에서도 재현한다.',
    대상: 'planForm',
    검사: ({html,meta}) => {
      if (meta.tool !== 'regexam') return null;
      const totals = ['regExamTotal','regExamLiveTotal','regExamTotalFoot'].map(id => html.match(new RegExp('id="' + id + '"[^>]*>([^<]+)점<'))?.[1]);
      const sum = [...html.matchAll(/<input\b[^>]*data-oninput="rx:score"[^>]*>/g)].reduce((a,m) => a + Number(attribute(m[0], 'value')),0);
      return totals.every(n => Number(n) === Math.round(sum*10)/10) ? null : '상단·모바일·하단 총점이 입력 합계와 다름';
    },
    가짜: {html:'<input data-oninput="rx:score" value="4"><span id="regExamTotal">4점</span><span id="regExamLiveTotal">4점</span><td id="regExamTotalFoot">0점</td>', meta:{tool:'regexam'}},
  },
  {
    id: 'sim-keyboard-controls',
    왜: '드래그나 터치가 어려운 교사도 과목과 학기를 선택하고, 학점과 운영 방식을 구분해 바꿀 수 있어야 한다.',
    대상: 'simulator',
    검사: s => {
      const count = action => [...s.html.matchAll(/<button\b[^>]*>/g)].filter(m => attribute(m[0], 'data-onclick') === action).length;
      if (count('sim:select') < 1 || count('sim:mobDrop') !== 6) return '과목 또는 여섯 학기 버튼 누락';
      return [...s.html.matchAll(/<select\b[^>]*>/g)].every(m => attribute(m[0], 'aria-label')) ? null : '학기별 설정에 이름이 없다';
    },
    가짜: { html: '<div draggable="true" data-onclick="sim:select">정보</div>', meta: {} },
  },
  {
    id: 'shell-keyboard-navigation',
    왜: '본문 바로가기가 SPA 주소를 #main으로 바꾸면 작성 중인 도구가 홈으로 돌아간다. 닫힌 모바일 메뉴는 탭 순서에서 빠져야 한다.',
    대상: 'homeShell',
    검사: s => {
      const toggle = s.html.match(/<button\b[^>]*id="hamburger"[^>]*>/)?.[0] || '';
      if (attribute(toggle, 'aria-controls') !== 'navDrawer' || attribute(toggle, 'aria-expanded') !== 'false'
        || !/<dialog\b[^>]*id="navDrawer"/.test(s.html)) return '메뉴의 열림 상태 또는 대화상자 누락';
      return /<a\b[^>]*class="skip-link"[^>]*data-onclick="app:skip"/.test(s.html)
        && /<div\b[^>]*id="main"[^>]*tabindex="-1"/.test(s.html) ? null : '현재 화면에서 본문으로 초점을 옮길 수 없다';
    },
    가짜: { html: '<a href="#main" class="skip-link">본문 바로가기</a><button id="hamburger"></button><div id="navDrawer"></div>', meta: {} },
  },
  {
    id: 'home-directory',
    왜: '첫 방문과 캐시 재방문 모두에서 홈의 업무별 제목과 백업 동작이 보여야 한다. 같은 화면으로 가는 항목을 한 목록에 반복하지 않는다.',
    대상: 'homeShell',
    검사: s => {
      const home = s.html.slice(s.html.indexOf('<div class="home-nav">'), s.html.indexOf('<dialog id="homeGuide"'));
      const targets = [...home.matchAll(/<button\b[^>]*class="home-card"[^>]*>/g)]
        .map(m => attribute(m[0], 'data-onclick') + attribute(m[0], 'data-args'));
      if (targets.length < 25 || new Set(targets).size !== targets.length) return '바로가기가 빠지거나 중복됐다';
      return (home.match(/<h2\b/g) || []).length >= 5 && home.includes('data-onclick="home:backup"')
        && home.includes('data-onclick="home:restore"') ? null : '홈의 제목 또는 백업 동작 누락';
    },
    가짜: { html: '<div class="home-nav"><button class="home-card">수업계획</button></div>', meta: {} },
  },
  {
    id: 'storage-recovery',
    왜: '공간 부족이나 같은 계획의 동시 수정으로 저장하지 못했을 때, 화면을 옮겨도 수정본 백업과 재시도를 찾을 수 있어야 한다.',
    대상: 'homeShell',
    검사: s => {
      const banner = s.html.match(/<div id="storageWarning"[^>]*>[\s\S]*?<\/div>/)?.[0] || '';
      return ['role="alert"', 'id="storageMessage"', 'data-onclick="backup:recover"', 'data-onclick="backup:retry"']
        .every(part => banner.includes(part)) ? null : '저장 실패 경고 또는 복구 동작이 없다';
    },
    가짜: { html: '<div id="storageWarning" role="alert"><p id="storageMessage"></p><button data-onclick="backup:retry"></button></div>', meta: {} },
  },
  {
    id: 'invalid-ratio-feedback',
    왜: '합계가 100이어도 음수 비율이나 복구 중인 빈 비율은 잘못된 입력이다. 해당 칸과 안내를 연결해야 한다.',
    대상: 'invalidRatio',
    검사: s => {
      const field = [...s.html.matchAll(/<input\b([^>]*)>/g)].find(m => attribute(m[1], 'data-oninput') === s.meta.action);
      const note = field && attribute(field[1], 'aria-describedby');
      return note && s.html.includes('id="' + note + '"') && attribute(field[1], 'aria-invalid') === 'true'
        ? null : '잘못된 비율의 표시 또는 오류 안내가 없다';
    },
    가짜: { html: '<input data-oninput="gc:ratio" value="-10" min="0"><span>합계 100%</span>', meta: { action: 'gc:ratio' } },
  },
  {
    id: 'restored-data-is-text',
    왜: '백업/저장소의 숫자 자리에도 HTML이 들어올 수 있다. 복원 검증과 별개로 렌더러가 태그를 만들지 않아야 한다.',
    대상: 'securityRender',
    검사: s => /<b\s+data-audit-injection\b/i.test(s.html) ? '복원 데이터가 HTML 요소로 출력됨' : null,
    가짜: { html: '<b data-audit-injection>조작된 데이터</b>', meta: {} },
  },
  {
    id: 'standards-tabs',
    왜: '과목 탭의 선택 유형을 좁은 화면에서 줄여도 전체 이름과 순서, 키보드로 선택한 과목은 유지해야 한다.',
    대상: 'standardTabs',
    검사: ({html,meta}) => {
      const tabs = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
      if (tabs.length !== 7) return '성취기준 과목이 일곱 개가 아니다';
      for (const [i,[,attrs,body]] of tabs.entries()) {
        const {idx,name,level} = meta.courses[i];
        const label = attribute(attrs,'aria-label') || body.replace(/<[^>]*>/g,'').trim();
        const expected = [name,...level.split(' ').slice(1)].join(' ');
        if (label !== expected || !body.includes(name)) return name+'의 과목명 또는 선택 유형이 다르다';
        if (attribute(attrs,'data-args') !== '['+idx+']' || attribute(attrs,'role') !== 'tab'
          || attribute(attrs,'data-onkeydown') !== 'app:subtabKey') return name+' 탭 연결이 끊겼다';
        if (attribute(attrs,'aria-selected') !== String(idx===meta.active)
          || attribute(attrs,'tabindex') !== (idx===meta.active?'0':'-1')) return '현재 과목과 키보드 진입점이 다르다';
      }
      return null;
    },
    가짜: {html:'<button role="tab">고등학교 정보</button>'.repeat(7), meta:{courses:[{name:'고등학교 정보',level:'고등학교 (일반선택)'}]}},
  },
  {
    id: 'navigation-library',
    왜: '자료실 4종을 상단에 따로 늘어놓으면 태블릿에서 주 메뉴가 밀린다. 처음 열 때는 다섯 분류만 보이고 자료실에서 네 주소가 모두 열려야 한다.',
    대상: 'homeShell',
    검사: s => {
      const tabs = s.meta.rendered?.tabs || '';
      const buttons = [...tabs.matchAll(/<button\b([^>]*)>/g)].map(m => m[1]);
      const main = buttons.filter(b => attribute(b, 'data-onclick') !== 'app:suggest');
      if (main.length !== 5) return '상단 메뉴가 다섯 분류가 아니다';
      const [toggle, extra] = main.filter(b => attribute(b, 'aria-expanded') !== '');
      if (!toggle || extra || attribute(toggle, 'aria-expanded') !== 'false'
          || attribute(toggle, 'aria-controls') !== 'libraryLinks') return '자료실 펼침 버튼 누락 또는 중복';
      const links = tabs.match(/<span\b[^>]*id="libraryLinks"[^>]*\bhidden[^>]*>([\s\S]*?)<\/span>/)?.[1] || '';
      const destinations = [...links.matchAll(/<a\b[^>]*href="#([^"]+)"/g)].map(m => m[1]);
      return destinations.join(',') === 'textbook,fav,swrec,appstore' ? null : '자료실 경로나 순서가 다르다';
    },
    가짜: { html:'', meta:{ rendered:{ tabs:'<button>교과서</button><button>수업 사이트</button>'.repeat(4) } } },
  },
  {
    id: 'static-shell-matches-render',
    왜: 'index.html 정적 셸(첫 페인트)의 상단 메뉴·홈 바로가기가 렌더러 출력과 다르면 화면이 뜨자마자 바뀐다(규칙 9). 메뉴 순서는 state.js NAV 한 곳이 원천 — 고치면 node tools/shell.mjs로 셸을 다시 만든다.',
    대상: 'homeShell',
    검사: s => {
      if (!s.meta.rendered) return '렌더러 출력이 없다';
      let loc;
      try { loc = locate(s.html); } catch (e) { return e.message; }
      if (normalize(s.html.slice(...loc.tabs)) !== normalize(s.meta.rendered.tabs)) return '정적 상단 메뉴가 renderTabs 출력과 다르다';
      if (normalize(s.html.slice(...loc.home)) !== normalize(s.meta.rendered.home)) return '정적 홈 바로가기가 renderHome 출력과 다르다';
      return null;
    },
    가짜: { html: '<div class="tabs" id="tabs" role="navigation"><button>교과서</button></div><div class="main" id="main"><div class="home-nav"><div>옛 순서</div></div></div>', meta: { rendered: { tabs: '<button>교육과정</button>', home: '<div class="home-nav"><div>새 순서</div></div>' } } },
  },
  {
    id: 'shell-stylesheet-version',
    왜: '새 HTML이 이전 방문의 CSS를 읽으면 바로가기가 그림 위로 올라가고 아이콘이 검게 뭉친다. CACHE를 올린 뒤 node tools/shell.mjs를 실행한다.',
    대상: 'homeShell',
    검사: s => {
      const link = [...s.html.matchAll(/<link\b([^>]*)>/gi)].find(m => attribute(m[1], 'rel') === 'stylesheet');
      return link && attribute(link[1], 'href') === stylesheetHref() ? null : '스타일시트 주소가 SW 버전과 다르다';
    },
    가짜: { html: '<link rel="stylesheet" href="assets/style.css">', meta: {} },
  },
  {
    id: 'map-stylesheet-version',
    왜: '성취기준 은하의 CSS 주소가 SW 프리캐시 버전과 다르면 오프라인에서 별과 상세 패널의 배치가 깨진다. node tools/shell.mjs로 두 페이지를 함께 갱신한다.',
    대상: 'mapShell',
    검사: s => {
      const link = [...s.html.matchAll(/<link\b([^>]*)>/gi)].find(m => attribute(m[1], 'rel') === 'stylesheet');
      return link && attribute(link[1], 'href') === stylesheetHref('map.css') ? null : '성취기준 은하의 CSS 주소와 SW 버전이 다르다';
    },
    가짜: { html: '<link rel="stylesheet" href="map.css?v=jungle-v0">', meta: {} },
  },
  {
    id: 'shell-icon-geometry',
    왜: '정적 셸과 스타일시트의 캐시가 엇갈릴 때 아이콘이 크게 뜨거나, 공용 도형이 빠져 빈 버튼으로 보이지 않아야 한다.',
    대상: 'homeShell',
    검사: s => {
      for (const [, attrs] of s.html.matchAll(/<svg\b([^>]*)>/g)) {
        if (!attribute(attrs, 'class').split(/\s+/).includes('ki')) continue;
        if (attribute(attrs, 'aria-hidden') !== 'true') return '장식 SVG가 접근성 트리에 노출된다';
        if (attribute(attrs, 'fill') !== 'none' || attribute(attrs, 'stroke') !== 'currentColor') return '스타일시트 없이 선 아이콘을 그릴 수 없다';
        if (['width','height'].some(k => !(+attribute(attrs, k) > 0 && +attribute(attrs, k) <= 24))) return '아이콘 기본 크기가 없거나 너무 크다';
      }
      for (const [, id] of s.html.matchAll(/<use\b[^>]*href="#(ki-[\w-]+)"/g)) {
        if (!s.html.includes('id="' + id + '"')) return '공용 도형이 없다: ' + id;
      }
      return null;
    },
    가짜: { html: '<svg class="ki" width="18" height="18" fill="none" stroke="currentColor" aria-hidden="true"><use href="#ki-missing"/></svg>', meta: {} },
  },
  {
    id: 'theme-decided-before-paint',
    왜: '다크 테마는 첫 페인트 전에 정해야 한다. 모듈(app.js)에서 정하면 운영체제 다크 사용자에게 흰 화면이 번쩍인다. 토글 버튼도 헤더에 있어야 한다(2026-10 이전엔 toggleDarkMode를 부르는 곳이 없었다).',
    대상: 'homeShell',
    검사: s => {
      const head = (s.html.match(/<head>[\s\S]*?<\/head>/i) || [''])[0];
      if (!/<script src="assets\/theme-init\.js"><\/script>/.test(head)) return '<head>에 theme-init.js가 없다';
      return /id="themeToggle"/.test(s.html) ? null : '헤더에 테마 토글(#themeToggle)이 없다';
    },
    가짜: { html: '<html><head><link rel="stylesheet" href="assets/style.css"></head><body><div class="header"></div></body></html>', meta: {} },
  },
  {
    id: 'no-button-in-button',
    왜: '버튼 안의 버튼은 HTML 위반이고, 화면 읽기 도구는 바깥 버튼 이름만 읽어 안쪽 해설·성취수준·복사 버튼을 찾지 못한다(2026-10 영역 헤더).',
    대상: 'domainSection',
    검사: nestedInteractive,
    가짜: { html: '<button class="domain-header"><span class="domain-name">데이터</span><span class="achv-btn" role="button">ABCDE</span></button>', meta: {} },
  },
  {
    id: 'domain-actions-visible',
    왜: '영역별 해설·내용 체계·성취수준·복사를 한 단계 더 들어가서 찾아야 하는 일이 없도록 지원하는 버튼을 제목 옆에 둔다.',
    대상: 'domainSection',
    검사: s => {
      const header = s.html.match(/<div class="domain-header">([\s\S]*?)<\/div>/)?.[1] || '';
      const actions = header.match(/<div class="domain-actions"([^>]*)>([\s\S]*)/) || [];
      if (!actions[2] || /\bhidden\b/.test(actions[1])) return '영역 제목에 바로 보이는 도구가 없다';
      const buttons = [...s.html.matchAll(/<button\b[^>]*data-onclick="app:(?:copyDomain|achv|toggleDomainExpl)"[^>]*>/g)];
      if (!actions[2].includes('data-onclick="app:copyDomain"')) return '영역 복사 버튼 누락';
      return buttons.every(([tag]) => actions[2].includes(tag) && !/\shidden\b/.test(tag)) ? null : '영역 버튼이 숨겨졌거나 제목 밖에 있다';
    },
    가짜: { html: '<div class="domain-header"><div class="domain-actions" hidden><button data-onclick="app:copyDomain">영역 복사</button></div></div>', meta: {} },
  },
  {
    id: 'stdpicker-checkbox-name',
    왜: '성취기준 선택기의 체크박스는 어떤 성취기준을 고르는지 이름(코드)이 있어야 한다.',
    대상: 'stdPicker',
    검사: s => {
      const inputs = [...s.html.matchAll(/<input\b([^>]*class="eval-std-chk"[^>]*)>/g)];
      if (!inputs.length) return '선택 체크박스를 찾지 못했다';
      for (const m of inputs) {
        let code = '';
        try { code = JSON.parse(attribute(m[1], 'data-args').replace(/&quot;/g, '"'))[0] || ''; } catch (e) {}
        const label = attribute(m[1], 'aria-label');
        if (!code || !label.includes(code)) return `접근성 이름에 코드가 없다: ${code || '(코드 없음)'} → "${label}"`;
      }
      return null;
    },
    가짜: { html: '<div class="eval-std-item"><input type="checkbox" class="eval-std-chk" data-args="[&quot;[9정01-01]&quot;]"></div>', meta: {} },
  },
  {
    id: 'sim-total-matches-cards',
    왜: '학점을 카드마다 바꿀 수 있으므로 요약 합계가 과목 기본값(옛 credit:3 하드코딩)이 아니라 카드에 고른 값을 더해야 한다.',
    대상: 'simulator',
    검사: simCreditTotal,
    가짜: { html: '<select class="sim-credit-select"><option value="4" selected>4학점</option></select><span class="sim-sum-total">총 3학점</span>', meta: {} },
  },
  {
    id: 'home-cover-svg-safe-fallback-size',
    왜: '홈 히어로 그림은 새 HTML과 이전 CSS가 잠시 섞여도 원본 크기로 커지지 않아야 한다.',
    대상: 'homeShell',
    검사: s => {
      const svg = [...s.html.matchAll(/<(?:svg|img)\b([^>]*)>/gi)]
        .find(m => attribute(m[1], 'class').split(/\s+/).includes('cover-tree'));
      if (!svg) return 'cover-tree 그림(svg/img)을 찾지 못했다';
      const width = Number(attribute(svg[1], 'width'));
      const height = Number(attribute(svg[1], 'height'));
      return width > 0 && width <= 64 && height > 0 && height <= 64
        ? null
        : `CSS 미적용 시 안전한 크기가 없다: ${width || '없음'}×${height || '없음'}`;
    },
    가짜: { html: '<svg class="cover-tree" viewBox="0 0 480 440"></svg>', meta: {} },
  },
  {
    id: 'standard-related-content',
    왜: '카드에서 관련 기준이나 수업 자료를 펼칠 때 다른 기준의 코드를 전달하지 않도록 한다.',
    대상: 'stdCard',
    검사: s => {
      const tag = s.html.match(/<button\b[^>]*data-onclick="app:study"[^>]*>/)?.[0] || '';
      if (attribute(tag,'data-code') !== s.meta.code) return '자료 펼침 버튼과 성취기준 코드가 다르다';
      const id = attribute(tag, 'aria-controls');
      const panel = [...s.html.matchAll(/<div\b[^>]*>/g)].find(m => attribute(m[0], 'id') === id);
      return id && panel && /\shidden\b/.test(panel[0]) && attribute(tag, 'aria-expanded') === 'false'
        ? null : '수업 자료가 기본으로 열려 있거나 연결된 영역이 없다';
    },
    가짜: { html: '<button data-onclick="app:study" data-code="[9정01-01]" aria-expanded="false" aria-controls="study">수업 자료</button><div id="study" hidden></div>', meta:{code:'[12정03-02]'} },
  },
  {
    id: 'standard-copy-modes',
    왜: '코드 배지와 원문 복사 버튼은 같은 기준을 가리켜야 하며 원문 복사에는 기준 문장이 필요하다.',
    대상: 'stdCard',
    검사: s => {
      const buttons = [...s.html.matchAll(/<button\b[^>]*data-onclick="app:copy"[^>]*>/g)].map(m => m[0]);
      for (const mode of ['code', 'full']) {
        const b = buttons.find(t => attribute(t, 'data-mode') === mode);
        if (!b || attribute(b, 'data-code') !== s.meta.code) return mode + ' 복사 버튼의 코드가 다르다';
        if (mode === 'full' && !attribute(b, 'data-text')) return '복사할 원문이 없다';
      }
      return null;
    },
    가짜: { html: '<button data-onclick="app:copy" data-mode="code" data-code="[9정01-01]"></button><button data-onclick="app:copy" data-mode="full" data-code="[9정01-01]"></button>', meta:{code:'[9정01-01]'} },
  },
  {
    id: 'standard-checkbox-name',
    왜: '담기 체크박스는 화면 읽기 도구에도 어떤 성취기준을 선택하는지 알려야 한다.',
    대상: 'stdCard',
    검사: s => {
      const input = [...s.html.matchAll(/<input\b([^>]*)>/g)].find(m => attribute(m[1], 'class').split(/\s+/).includes('card-chk'));
      if (!input) return '담기 체크박스 누락';
      const label = attribute(input[1], 'aria-label');
      return label.includes(s.meta.code) && label.includes('담기') ? null : '성취기준 코드와 담기 이름 누락';
    },
    가짜: {html:'<input type="checkbox" class="card-chk">', meta:{code:'[12정01-01]'}},
  },
  {
    id: 'achv-title-no-internal-key',
    왜: '모달 제목은 사용자가 읽는 이름이다. ACHIEVEMENTS 조회 키(_고/_cs)가 새면 단원명과 어긋난다.',
    대상: 'achvModal',
    검사: s => {
      const t = 제목(s);
      // 제목을 못 찾으면 "위반 없음"이 아니라 추출기가 마크업 변경을 놓친 것이다.
      // modal-title-matches-unit이 같은 kind를 검사해 우연히 막아주고 있을 뿐이므로 이 규칙도 스스로 가드한다.
      if (!t) return '제목 요소를 찾지 못했다';
      return /_고|_cs/.test(t) ? `제목에 내부 키가 노출됐다: "${t}"` : null;
    },
    가짜: { html: '<span id="achvModalTitle">📊 데이터_고 — ABCDE 성취수준</span>', meta: { 단원: '데이터' } },
  },
  {
    id: 'modal-title-matches-unit',
    왜: '제목이 그 화면의 단원명을 담지 않으면 사용자는 다른 단원을 보고 있다고 오해한다.',
    대상: 'achvModal',
    검사: s => {
      const t = 제목(s);
      if (!t) return '제목 요소를 찾지 못했다';
      return t.includes(s.meta.단원) ? null : `제목 "${t}" 이 단원명 "${s.meta.단원}" 을 담지 않는다`;
    },
    가짜: { html: '<span id="achvModalTitle">📊 알고리즘 — ABCDE 성취수준</span>', meta: { 단원: '데이터' } },
  },
  {
    id: 'table-row-align-consistent',
    왜: '한 행에서 어떤 칸만 정렬이 다르면 표가 어긋나 보인다. 2026-08-07 평가계획 표에서 정기시험 칸만 좌측이었다.',
    대상: 'evalPreview',
    검사: evalTableAlignment,
    가짜: {
      html: '<table><tbody>' + EVAL_ROWS.map(id =>
        '<tr data-eval-row="' + id + '"><td>라벨</td>' +
        '<td style="text-align:' + (id === 'score' ? 'left' : 'center') + '">값</td>' +
        '<td style="text-align:center">합계</td></tr>').join('') + '</tbody></table>',
      meta: { dataColumns: 2 },
    },
  },
];

export function runInvariants(screens) {
  const violations = [];
  const selfFails = [];
  const 보류목록 = [];   // { id, 이유 } — 항상 출력해야 "규칙 N개"가 조용히 줄어든 걸 아무도 모르는 사태를 막는다

  // 1) 카탈로그가 비지 않았는가
  checkCounts(screens).forEach(p => violations.push(`[카탈로그] ${p}`));

  // 2) 규칙마다: 보류 정당성 확인 → 가짜를 잡는지 확인 → 진짜 화면에 적용
  const 활성규칙 = [];
  for (const r of RULES) {
    if ('보류' in r) {
      const 이유 = typeof r.보류 === 'string' ? r.보류.trim() : '';
      if (!이유) {
        // 설계 문서(2026-08-08-update-workflow-design.md "실패 처리"): 이유 없는 비활성화는 금지.
        // 보류:true 처럼 이유가 없으면 규칙을 끄지 않는다 — 조용히 검사가 빠지는 것보다
        // 시끄럽게 계속 검사되는 쪽이 안전하다.
        selfFails.push(`${r.id}: 보류가 이유 문자열이 아니다(${JSON.stringify(r.보류)}) — 이유 없는 비활성화는 금지, 규칙을 계속 활성 취급한다`);
      } else {
        보류목록.push({ id: r.id, 이유 });
        continue;
      }
    }
    활성규칙.push(r);

    if (!r.가짜) { selfFails.push(`${r.id}: 가짜 화면이 없다 — 규칙이 살아 있는지 확인할 수 없다`); continue; }
    const fake = { kind: r.대상, id: `가짜/${r.id}`, ...r.가짜 };
    if (!r.검사(fake)) selfFails.push(`${r.id}: 가짜 화면을 못 잡았다 — 규칙이 죽었다`);

    // 규칙이 실제로 몇 장에 걸렸는지 센다. 0장이면 "위반 없음"이 아니라 "검사를 안 한 것"이다.
    let matched = 0;
    for (const s of screens) {
      if (s.kind !== r.대상) continue;
      matched++;
      const why = r.검사(s);
      if (why) violations.push(`[${r.id}] ${s.id} — ${why}\n      ↳ ${r.왜}`);
    }
    if (matched === 0) selfFails.push(`${r.id}: 대상 '${r.대상}' 에 걸린 화면이 0장 — 대상 철자가 render.mjs의 kind와 다를 수 있다`);
  }

  // 3) 거울상: 카탈로그의 kind 중 활성 규칙 어느 것의 대상도 아닌 것이 있는가.
  //    안 막으면 화면 종류만 늘어도 "화면 N장 × 규칙 M개 — 위반 없음"이 그물이 더 튼튼해 보이게 만든다.
  const 규칙대상목록 = new Set(활성규칙.map(r => r.대상));
  const kind별장수 = {};
  for (const s of screens) kind별장수[s.kind] = (kind별장수[s.kind] || 0) + 1;
  for (const [kind, n] of Object.entries(kind별장수)) {
    if (!규칙대상목록.has(kind)) selfFails.push(`kind '${kind}' (${n}장)를 보는 규칙이 하나도 없다 — 화면만 늘고 검사는 안 된다`);
  }

  return { checked: screens.length, rules: 활성규칙.length, violations, selfFails, 보류목록 };
}

// 자체 실행
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const screens = await renderAll();
  const r = runInvariants(screens);
  console.log(`화면 ${r.checked}장 × 규칙 ${r.rules}개`);
  r.보류목록.forEach(b => console.log(`  ⏸ [보류] ${b.id} — ${b.이유}`));
  r.selfFails.forEach(m => console.log('  ✗ [자체] ' + m));
  r.violations.forEach(m => console.log('  ✗ ' + m));
  if (!r.selfFails.length && !r.violations.length) console.log('  ✓ 위반 없음');
  process.exit(r.selfFails.length + r.violations.length ? 1 : 0);
}
