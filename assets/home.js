import { esc, registerActions } from './utils.js';
import * as planCtx from './planctx.js';
import { NAV, OV_SUBTABS, STANDARDS_IDS, HOME_CARD_META, PLAN_TOOLS, PLAN_FLOW, AI_TOOLS } from './state.js';


// --- 홈 렌더 — app.js에서 분리 (2026-07-08 F2) ---
// 규칙 10: 이 마크업을 바꾸면 index.html 정적 홈 셸도 반드시 같이 갱신할 것.
// 버튼의 data-onclick 액션(app:subject/app:ovSubtab/app:focusSearch/app:lucky)은 app.js에 등록돼 있다.

// 홈은 한 줄에 목적지와 용도를 함께 보여 주는 도구 목록이다.
// 섹션 순서·이름은 state.js NAV, 항목 이름은 서브 탭과 공유한다.
const groupPaths = {
  overview: '<path d="M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1ZM12 6v14"/>',
  standards: '<path d="M5 19V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4-7 4Z"/><path d="m9 10 2 2 4-4"/>',
  evalplan: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5"/>',
  aitools: '<path d="M10 3c1 6 3 8 8 9-5 1-7 3-8 9-1-6-3-8-8-9 5-1 7-3 8-9Zm9 0v5m-2.5-2.5h5"/>',
  library: '<path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM7 12h10"/>',
};
function icon(path) {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

export function renderHome() {
  const row = (action, key, label, desc, mark = '') =>
    `<button type="button" class="home-card" data-onclick="${action}" data-args="${esc(JSON.stringify([key]))}">
      <span class="home-card-name">${mark}${esc(label)}</span>
      <span class="home-card-desc">${esc(desc)}</span>
    </button>`;
  function subject(id) {
    const idx = SUBJECTS.findIndex(s => s.id === id);
    if (idx < 0) return '';
    const s = SUBJECTS[idx];
    const dot = STANDARDS_IDS.includes(id)
      ? `<span class="home-card-dot" style="--hc-accent:${s.accent}" aria-hidden="true"></span>` : '';
    return row('app:subject', idx, s.name, HOME_CARD_META[id]?.desc || '', dot);
  }
  const mapLink = `<a class="home-card home-galaxy" href="std-map/" target="_blank" rel="noopener">
    <span><span class="home-card-name">성취기준 은하 <span aria-hidden="true">↗</span></span>
      <span class="home-card-desc">과목을 잇는 개념 지도<span class="sr-only"> (새 탭에서 열기)</span></span>
    </span>
    <svg viewBox="0 0 132 72" fill="none" width="132" height="72" aria-hidden="true">
      <path d="m10 47 27-27 31 17 26-24 27 19-21 24-32-19-22 20-36-10M37 20l9 37m48-44 6 43" stroke="currentColor" stroke-width="1.2" opacity=".42"/>
      <g fill="currentColor"><circle cx="10" cy="47" r="3"/><circle cx="37" cy="20" r="4"/><circle cx="46" cy="57" r="3"/><circle cx="94" cy="13" r="3"/><circle cx="100" cy="56" r="4"/><circle cx="121" cy="32" r="2.5"/></g>
      <circle cx="68" cy="37" r="13" fill="currentColor" opacity=".14"/>
      <path d="M68 26q1 10 11 11-10 1-11 11-1-10-11-11 10-1 11-11Z" fill="var(--curr)"/>
      <path d="M11 14h8m-4-4v8m99 40h8m-4-4v8M60 9h4m-2-2v4" stroke="currentColor" stroke-linecap="round"/>
    </svg>
  </a>`;
  function section(n) {
    const id = n.id || n.kind;
    const title = n.label || SUBJECTS.find(s => s.id === id)?.name || '';
    let cards = '', hint = '';
    if (id === 'overview') {
      cards = OV_SUBTABS.map(t => row('app:ovSubtab', t.key, t.label, t.desc)).join('') + mapLink;
    } else if (id === 'standards') {
      cards = STANDARDS_IDS.map(subject).join('');
      const count = SUBJECTS.filter(s => STANDARDS_IDS.includes(s.id))
        .reduce((sum,s) => sum + s.domains.reduce((n,d) => n + d.items.length, 0), 0);
      hint = `<span>${STANDARDS_IDS.length}과목 · ${count}개</span>`;
    } else if (id === 'evalplan') {
      cards = PLAN_FLOW.map((key,i) => row('app:epSubtabNav', key, PLAN_TOOLS[key].label, PLAN_TOOLS[key].desc,
        `<span class="home-card-step" aria-hidden="true">${i + 1}</span>`)).join('');
    } else if (id === 'aitools') {
      cards = AI_TOOLS.map(t => row('app:aiGo', t.key, t.label, t.desc)).join('');
    } else if (id === 'library') {
      cards = n.ids.map(subject).join('');
    } else cards = subject(id);
    return `<section class="home-nav-section home-${id}" aria-labelledby="home-${id}">
      <h2 class="home-nav-label" id="home-${id}">${icon(groupPaths[id] || groupPaths.library)}${esc(title)}${hint}</h2>
      <div class="home-card-grid">${cards}</div>
    </section>`;
  }
  return `<div class="home-nav">
    ${NAV.map(section).join('')}
    <div class="home-local-note">
      ${icon('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>')}
      <p>수업·평가계획과 담은 성취기준은 <strong>이 브라우저에만 저장됩니다.</strong> 다른 기기에서는 백업 파일을 불러오세요.</p>
      <div><button type="button" data-onclick="home:backup">데이터 백업</button>
      <button type="button" data-onclick="home:restore">백업 복원</button></div>
    </div>
  </div>`;
}

// --- 이어서 하기 (최근 작업 칩, 최대 3개) ---
// 이미 저장 중인 jungle_last_used·수업/평가계획 슬롯·jungle_collected만 읽는다(새 저장 없음). 없으면 영역 전체를 숨긴다.
function readJSON(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
export function recentItems() {
  const items = [];
  let last = '';
  try { last = localStorage.getItem('jungle_last_used') || ''; } catch (e) {}
  const idxOf = id => SUBJECTS.findIndex(s => s.id === id);
  const overview = OV_SUBTABS.find(t => last === 'overview:' + t.key);
  const ai = AI_TOOLS.find(t => last === 'ai:' + t.key);
  const library = NAV.find(n => n.kind === 'library');
  if (overview) {
    items.push({ label: overview.label, action: 'app:ovSubtab', args: [overview.key] });
  } else if (ai) {
    items.push({ label: ai.label, action: 'app:aiGo', args: [ai.key] });
  } else if (library?.ids.includes(last) && idxOf(last) >= 0) {
    items.push({ label: SUBJECTS[idxOf(last)].name, action: 'app:subject', args: [idxOf(last)] });
  } else if (last.startsWith('evalplan:') && Object.hasOwn(PLAN_TOOLS, last.slice(9))) {
    const k = last.slice(9);
    items.push({ label: PLAN_TOOLS[k].label, action: 'app:epSubtabNav', args: [k] });
  } else if (last === 'simulator') {
    items.push({ label: '고교학점제 시뮬레이터', action: 'app:ovSubtab', args: ['simulator'] });
  } else if (STANDARDS_IDS.includes(last) && idxOf(last) >= 0) {
    items.push({ label: SUBJECTS[idxOf(last)].name + ' 성취기준', action: 'app:subject', args: [idxOf(last)] });
  }
  const col = readJSON('jungle_collected');
  if (Array.isArray(col) && col.length) items.push({ label: '담은 성취기준 ' + col.length + '개', action: 'app:openCollected', args: [] });
  return items.slice(0, 3);
}
export function renderRecent() {
  const ctx = planCtx.get(), lesson = planCtx.consume('lesson'), progress = planCtx.consume('evalProgress');
  const stats = [];
  if (lesson?.generated) {
    const weeks = new Set(lesson.rows.map(r => planCtx.formatMW(r.monthWeek)).filter(Boolean));
    stats.push(['lesson', '수업계획 ' + weeks.size + '주 작성']);
  }
  if (progress) stats.push(['eval', '평가계획 성취기준 ' + (progress.missing ? progress.missing + '개 미연결' : '모두 연결') + (progress.semester ? '' : ' (학년 전체)')]);
  const items = recentItems().filter(it => it.action !== 'app:epSubtabNav' || !stats.some(([k]) => k === it.args[0]));
  if (!items.length && !stats.length) return '';
  const summary = stats.length ? `<div class="recent-plan"><strong>${esc(planCtx.subject().name)} · ${ctx.year}학년도 ${ctx.semester}학기</strong>
    <div>${stats.map(([k, label]) => `<button type="button" data-onclick="app:epSubtabNav" data-args='["${k}"]'>${label}</button>`).join('')}</div></div>` : '';
  return '<span class="home-recent-label">' + (stats.length ? '이어서 작업하기' : '최근 작업') + '</span>' + summary + items.map(it =>
    '<button type="button" class="home-recent-chip" data-onclick="' + it.action + '"' + (it.args.length ? ' data-args="' + esc(JSON.stringify(it.args)) + '"' : '') + '>' + esc(it.label) + '</button>').join('');
}

registerActions('click', {
  'home:backup': () => document.getElementById('backupExportBtn').click(),
  'home:restore': () => document.getElementById('backupImportBtn').click(),
  'home:openGuide': function() { document.getElementById('homeGuide').showModal(); },
  'home:closeGuide': function() { document.getElementById('homeGuide').close(); },
  'home:startSearch': function() {
    document.getElementById('homeGuide').close();
    document.getElementById('searchInput').focus();
  },
});
