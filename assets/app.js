import { kubaiIcon, showCopied, downloadStandards, matchesStandard, highlightStandard, uiToast, uiConfirm, initScrollFades, particle } from './utils.js';
import { esc, safeUrl, hi, cid, announce, setAccent, resetAccent, initDelegation, registerActions, clipboardWriteText, clipboardWriteHTML, getAchvKey, findTextByCode } from './utils.js';
import { HS_SUBTAB_ORDER, HS_SUBTAB_LABELS, NON_SUBJECT_TYPES, ALL_ITEMS, LP_SEM_DEFAULTS, HOME_CARD_META, NAV, OV_SUBTABS, PLAN_TOOLS, PLAN_FLOW, AI_TOOLS } from './state.js';
import { renderSimulator } from './simulator.js';
import { renderChasi } from './chasi.js';
import { renderEvalPlan, evalSubjects, evalHideSummary, evalShowSummary, evalPlanSubtab, evalState, setEvalPlanSubtab } from './evalplan.js';
import { renderLessonPlan } from './lessonplan.js';
import { renderRubric, rubricOpenModal } from './rubric.js';
import { renderRegExam } from './regexam.js';
import { renderCodeVar } from './codevar.js';
import { renderGradeCalc } from './gradecalc.js';
import { renderAiIdea, prepareIdea } from './aiidea.js';
import { renderTextbook, saveTextbookView, restoreTextbookView, textbookScroll } from './textbook.js';
import { renderAppStore } from './appstore.js';
import { renderFav, renderSWRec, relatedFor, relatedHtml } from './resources.js';
import { dacInit, renderDsAiCompare, renderSubjectGuide, renderCompare, renderOverview } from './overview.js';
import { openAchvModal, closeAchvModal, achvCopyAll, achvCopyStd, openSemesterAchvPicker } from './achv.js';
import { renderAffective } from './affective.js';
import * as planCtx from './planctx.js';
import { renderHome, renderRecent } from './home.js';
import { collected, updatePanel, togglePanel, closePanel, clearCollect, copyAll, downloadCollected } from './collect.js';
import { backupExport, backupImport, initBackupNag } from './backup.js';
import { initTypedPlaceholder } from './searchfx.js';

// --- App State ---
let curIdx = 0;
let query = '';
let searchScope = 'subject';
let collapsed = new Set();
let domainFilter = null;
let homeMode = true;
let overviewSubtab = 'map';
let compareSubtab = 'standards';
let isDark = (() => {
  const de = document.documentElement;
  if (de.getAttribute) return de.getAttribute('data-theme') === 'dark'; // theme-init.js가 이미 정함
  try { return localStorage.getItem('jungle_darkmode') === '1'; } catch(e) { return false; }
})();

// 드로어 테마 토글 아이콘 (index.html 헤더 토글과 같은 lucide 계열 stroke SVG)
const THEME_MOON_SVG = '<svg class="theme-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
const THEME_SUN_SVG = '<svg class="theme-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';

// --- Helpers ---
function S() { return SUBJECTS[curIdx]; }

// --- Domain filter ---
function renderDomainFilter() {  
  const s = S();  
  if (s.type === 'overview') return;  
  const chips = ['전체', ...s.domains.map(d => d.name)];  
  document.getElementById('domainFilter').innerHTML = chips.map(name => {    
    const isAll = name === '전체';    
    const active = isAll ? domainFilter === null : domainFilter === name;    
    const activeStyle = active ? `background:${s.accent};border-color:${s.accent};color:#fff` : '';    
    return `<button class="dchip${active?' active':''}" style="${activeStyle}" aria-pressed="${active}"
      data-onclick="app:domainFilter" data-args="${esc(JSON.stringify([isAll ? null : name]))}">${name}</button>`;
  }).join('');
}
function setDomainFilter(name) {
  domainFilter = name;
  announce(name ? `${name} 필터` : '전체 성취기준');
  render();
}

// --- Mobile Nav ---
function toggleMobileNav() {
  const drawer = document.getElementById('navDrawer');
  if (drawer.open) return closeMobileNav();
  document.getElementById('hamburger').setAttribute('aria-expanded', 'true');
  drawer.showModal();
  document.getElementById('mobileNavMenu').scrollTop = 0;
}
function closeMobileNav() {
  const drawer = document.getElementById('navDrawer');
  if (!drawer.open) return;
  drawer.close();
  document.getElementById('hamburger').setAttribute('aria-expanded', 'false');
}
document.addEventListener('keydown', function(e) {
  if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  // 위에 뜬 것부터 닫는다: 성취수준 모달(body 끝에 동적 생성) → 정적 모달 → 담은 항목 패널 → 드로어
  // (uiConfirm·홈 이용 안내 <dialog>는 각자 Escape를 처리한다)
  const achvOverlay = document.getElementById('achvOverlay');
  if (achvOverlay && achvOverlay.style.display !== 'none') { closeAchvModal(); return; }
  const stdPickerModal = document.getElementById('stdPickerModal');
  if (stdPickerModal && stdPickerModal.style.display !== 'none') { stdPickerClose(); return; }
  const evalPreviewModal = document.getElementById('evalPreviewModal');  
  if (evalPreviewModal && evalPreviewModal.style.display !== 'none') { evalClosePreview(); return; }  
  if (setLibraryOpen(false)) { document.getElementById('libraryToggle').focus(); return; }
  if (closePanel()) { document.getElementById('fab').focus(); return; }
  const card = e.target.closest?.('.std-card');
  const section = e.target.closest?.('.domain-section');
  if (!section) return;
  const trigger = card ? card.querySelector('.study-toggle')
    : [...section.querySelectorAll('.domain-expl-btn[aria-expanded="true"]')].find(btn =>
        btn.contains(e.target) || document.getElementById(btn.getAttribute('aria-controls'))?.contains(e.target));
  if (trigger?.getAttribute('aria-expanded') === 'true') {
    toggleDisclosure(trigger);
    trigger.focus();
  }
});

let aiSubtab = 'codevar';
// 계획 탭 상태 점: 없음 / 작성 중 / 완료 (현재 공통 기준의 과목·학기 기준)
const STATUS_TEXT = { none: '아직 없음', draft: '작성 중', done: '완료' };
function planStatusDot(key) {
  const name = key === 'lesson' ? 'lessonStatus' : key === 'eval' ? 'evalStatus' : '';
  const st = name && planCtx.consume(name);
  if (!st) return '';
  return `<span class="tab-status st-${st}" aria-hidden="true" title="${STATUS_TEXT[st]}"></span><span class="sr-only">(${STATUS_TEXT[st]})</span>`;
}

const library = NAV.find(n => n.kind === 'library');
const idxOf = id => SUBJECTS.findIndex(s => s.id === id);
const isPage = id => !homeMode && S().id === id;

// 홈 정적 셸과 실행 중인 화면이 같은 다섯 분류를 쓴다. 펼침은 자료실 한 곳뿐이다.
function desktopTabsHtml() {
  const tabs = NAV.map(n => {
    if (n.kind === 'library') {
      const current = n.ids.some(isPage);
      const links = n.ids.map(id => `<a href="#${id}" data-onclick="app:libraryItem" data-args="[${idxOf(id)}]"${isPage(id) ? ' aria-current="page"' : ''}>${esc(SUBJECTS[idxOf(id)].name)}<small aria-hidden="true">${esc(HOME_CARD_META[id].desc)}</small></a>`).join('');
      return `<span class="nav-library" data-onkeydown="app:libraryKey">
        <button type="button" class="tab${current ? ' active' : ''}" id="libraryToggle" aria-current="${current}" aria-expanded="false" aria-controls="libraryLinks" data-onclick="app:libraryToggle">${esc(n.label)}</button>
        <span id="libraryLinks" class="library-links" role="group" aria-labelledby="libraryToggle" hidden>${links}</span>
      </span>`;
    }
    const standards = n.kind === 'standards';
    const current = standards ? !homeMode && HS_SUBTAB_ORDER.includes(curIdx) : isPage(n.id);
    const name = standards ? n.label : SUBJECTS[idxOf(n.id)].name;
    const action = standards ? 'data-onclick="app:hsGroup"' : `data-onclick="app:subject" data-args="[${idxOf(n.id)}]"`;
    const ink = current && standards ? ` style="color:${S().accent}"` : '';
    return `<button type="button" class="tab${current ? ' active' : ''}" data-section="${standards ? 'standards' : n.id}" ${action}${ink} aria-current="${current ? 'page' : 'false'}">${esc(name)}</button>`;
  }).join('');
  return tabs + `<button type="button" class="tab tab-suggest" data-onclick="app:suggest" aria-label="건의사항 남기기">${kubaiIcon('message-circle')}건의사항</button>`;
}

function setLibraryOpen(open) {
  const links = document.getElementById('libraryLinks');
  if (!links || links.hidden === !open) return false;
  links.hidden = !open;
  document.getElementById('libraryToggle').setAttribute('aria-expanded', String(open));
  return true;
}

function libraryKey(el, e) {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const links = [...el.querySelectorAll('a')];
  const i = links.indexOf(e.target);
  let target;
  if (e.key === 'ArrowDown') target = (i + 1) % links.length;
  else if (e.key === 'ArrowUp') target = i <= 0 ? links.length - 1 : i - 1;
  else if (i >= 0 && e.key === 'Home') target = 0;
  else if (i >= 0 && e.key === 'End') target = links.length - 1;
  else return;
  e.preventDefault();
  setLibraryOpen(true);
  links[target].focus();
}

// '/' 단축키: 어느 화면에서든 검색창으로(입력 중·한글 조합 중·창이 열려 있을 땐 무시). 검색창이 없는 도구 화면이면 홈으로.
document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  const t = e.target;
  if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) return;
  if (document.querySelector('dialog[open]') || [...document.querySelectorAll('[aria-modal="true"]')].some(m => m.offsetParent !== null)) return;
  e.preventDefault();
  if (document.getElementById('searchSection').style.display === 'none') goHome();
  const inp = document.getElementById('searchInput');
  inp.focus(); inp.select();
});

// 홈과 탭의 title에는 긴 이름을, 공간이 한정된 탭 안에는 짧은 이름을 쓴다.
function compactTab({ label, short }, key, active, action) {
  const status = action === 'epSubtab' ? planStatusDot(key) : '';
  return `<button type="button" class="subtab${active ? ' active' : ''}" role="tab" aria-selected="${active}" tabindex="${active ? 0 : -1}"${short ? ` title="${esc(label)}"` : ''}
    data-onclick="app:${action}" data-onkeydown="app:subtabKey" data-args="${esc(JSON.stringify([key]))}"><span class="subtab-label">${esc(short || label)}${status}</span></button>`;
}

function renderTabs() {
  const from = document.activeElement;
  const topFocused = from?.matches?.('#tabs .tab');
  const subFocused = from?.matches?.('#subtabBar[data-section] button.subtab, #libraryLinks a');
  const isHS = !homeMode && HS_SUBTAB_ORDER.includes(curIdx);  
  document.getElementById('tabs').innerHTML = desktopTabsHtml();

  const mobileMenu = document.getElementById('mobileNavMenu');
  if (mobileMenu) {
    const themeFocused = document.activeElement?.classList?.contains('nav-theme');
    const item = (label, action, param, current) =>
      `<button type="button" class="nav-drawer-item" data-onclick="app:${action}" data-args="${esc(JSON.stringify([param]))}"${current ? ' aria-current="page"' : ''}>${esc(label)}</button>`;
    const group = (title, content) =>
      `<div class="nav-drawer-set" role="group" aria-label="${esc(title)}"><div class="nav-drawer-title">${esc(title)}</div>${content}</div>`;
    mobileMenu.innerHTML = NAV.map(n => {
      if (n.kind === 'standards') return item(n.label, 'hsGroupNav', null, isHS);
      if (n.kind === 'library') return group(n.label, n.ids.map(id =>
        item(SUBJECTS[idxOf(id)].name, 'subjectNav', idxOf(id), isPage(id))).join(''));
      const title = SUBJECTS[idxOf(n.id)].name;
      if (n.id === 'evalplan') return group(title, PLAN_FLOW.map(key =>
        item(PLAN_TOOLS[key].short || PLAN_TOOLS[key].label, 'epSubtabNav', key, isPage(n.id) && evalPlanSubtab === key)).join(''));
      if (n.id === 'aitools') return group(title, AI_TOOLS.map(t =>
        item(t.label, 'aiNav', t.key, isPage(n.id) && aiSubtab === t.key)).join(''));
      return item(title, 'subjectNav', idxOf(n.id), isPage(n.id));
    }).join('') + `<div class="nav-drawer-utils"><button type="button" class="nav-drawer-item" data-onclick="app:suggest">${kubaiIcon('message-circle')}건의사항</button>
      <button type="button" class="nav-drawer-item nav-theme" data-onclick="app:theme">${isDark ? THEME_SUN_SVG : THEME_MOON_SVG}${isDark ? '라이트 모드로 바꾸기' : '다크 모드로 바꾸기'}</button></div>`;
    if (themeFocused) mobileMenu.querySelector('.nav-theme').focus({ preventScroll:true });
  }

  const subtabBar = document.getElementById('subtabBar');
  const inner = document.getElementById('subtabBarInner');
  const section = homeMode || isHS ? '' : library.ids.some(isPage) ? 'library' : S().id;
  if (section) {
    subtabBar.setAttribute('data-section', section);
    inner.setAttribute('aria-label', section === 'library' ? library.label : S().name);
  } else {
    subtabBar.removeAttribute('data-section');
    inner.removeAttribute('aria-label');
  }
  if (section === 'overview') {
    inner.innerHTML = OV_SUBTABS.map(t => compactTab(t, t.key, overviewSubtab === t.key, 'ovSubtabSel')).join('')
    // 새 창으로 여는 외부 링크 — 탭(role=tab)이 아니라 실제 <a>로 두어 시맨틱 오용을 피한다.
    + `<a class="subtab subtab-ext" href="std-map/" target="_blank" rel="noopener" aria-label="성취기준 은하 (새 창에서 열림)" title="성취기준이 어떻게 연결되는지 그래프로 봅니다 (새 창)">
        <svg class="subtab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="2.3"/><circle cx="18" cy="8.5" r="2.3"/><circle cx="9" cy="18" r="2.3"/><path d="M8.1 6.6l7.8 1.5M7.6 8.1l1.6 8"/></svg>성취기준 은하<span class="subtab-ext-arrow" aria-hidden="true">↗</span></a>`;
  } else if (isHS) {
    inner.innerHTML = HS_SUBTAB_ORDER.map((idx, i) => {
      const s = SUBJECTS[idx];      
      const active = curIdx === idx;      
      return `<button class="subtab${active?' active':''}" role="tab" aria-selected="${active}" data-text="${esc(HS_SUBTAB_LABELS[i])}" data-onclick="app:subject" data-onkeydown="app:subtabKey" data-args="[${idx}]"
        style="${active?`color:${s.accent};border-bottom-color:${s.accent}`:''}">
        ${HS_SUBTAB_LABELS[i]}</button>`;
    }).join('');    
  } else if (section === 'evalplan') {
    inner.innerHTML = PLAN_FLOW.map(key => compactTab(PLAN_TOOLS[key], key, evalPlanSubtab === key, 'epSubtab')).join('');
  } else if (section === 'aitools') {
    inner.innerHTML = AI_TOOLS.map(t => compactTab(t, t.key, aiSubtab === t.key, 'aiSubtab')).join('');
  } else if (section === 'library') {
    inner.innerHTML = library.ids.map(id => {
      const idx = idxOf(id);
      return compactTab({ label: SUBJECTS[idx].name }, idx, isPage(id), 'subject');
    }).join('');
  } else {
    inner.innerHTML = '';
  }
  subtabBar.classList.toggle('visible', !!inner.innerHTML);
  // 과목 탭만 가로로 스크롤한다. 나머지 메뉴는 본문을 보던 위치를 유지한다.
  const actSub = subtabBar.querySelector?.('.subtab.active');
  if (isHS) actSub?.scrollIntoView?.({ inline: 'center', block: 'nearest' });
  if (subFocused) actSub?.focus({ preventScroll: true });
  if (topFocused) document.querySelector('#tabs .tab.active')?.focus({ preventScroll: true });
  updateSubtabArrows();
}

// 서브탭이 넘칠 때 더 볼 쪽에만 페이드+화살표(.can-prev/.can-next)를 켠다
function updateSubtabArrows() {
  const box = document.getElementById('subtabBox');
  const inner = document.getElementById('subtabBarInner');
  if (!box || !inner || !(inner.scrollWidth > 0)) return;
  const max = inner.scrollWidth - inner.clientWidth;
  box.classList.toggle('can-prev', inner.scrollLeft > 2);
  box.classList.toggle('can-next', inner.scrollLeft < max - 2);
}
function bindSubtabArrows() {
  const inner = document.getElementById('subtabBarInner');
  const box = document.getElementById('subtabBox');
  if (!inner || !box) return;
  inner.addEventListener('scroll', updateSubtabArrows, { passive: true });
  window.addEventListener('resize', updateSubtabArrows);
  box.addEventListener('click', e => {
    const arrow = e.target.closest && e.target.closest('.subtab-arrow');
    if (arrow) inner.scrollBy({ left: +arrow.dataset.dir * inner.clientWidth * 0.7, behavior: 'smooth' });
  });
}

// 좁은 화면(≤480px)에선 예시가 잘리므로 짧은 문구 — 홈의 타자 애니메이션(searchfx)은 홈에서만 돌아 충돌하지 않는다
const NARROW_MQ = window.matchMedia ? window.matchMedia('(max-width: 480px)') : null;
function searchPlaceholder() {
  return NARROW_MQ && NARROW_MQ.matches ? '성취기준 검색' : '성취기준 검색 (예: 알고리즘, 12정01-01)';
}
if (NARROW_MQ && NARROW_MQ.addEventListener) NARROW_MQ.addEventListener('change', () => {
  if (!homeMode) document.getElementById('searchInput').placeholder = searchPlaceholder();
});

function selectHSGroup() {
  // homeMode 체크 필수: 홈에서 누르면 curIdx가 이전 HS 과목을 가리키고 있어도 다시 진입해야 함
  if (homeMode || !HS_SUBTAB_ORDER.includes(curIdx) || query)
    selectSubject(HS_SUBTAB_ORDER.includes(curIdx) ? curIdx : HS_SUBTAB_ORDER[0]);
}

function updateSearchVisibility() {  
  const t = S().type;  
  const hideSearch = !homeMode && NON_SUBJECT_TYPES.includes(t);
  const hideDomain = homeMode || NON_SUBJECT_TYPES.includes(t);  
  const ss = document.getElementById('searchSection');  
  ss.style.display = hideSearch ? 'none' : '';  
  ss.classList.toggle('home-mode', homeMode);  
  document.getElementById('searchInput').placeholder = searchPlaceholder();
  document.getElementById('domainFilter').style.display = hideDomain ? 'none' : '';  
  document.getElementById('jungleImg').style.display = homeMode ? '' : 'none';
}

// --- Dark Mode ---
// 첫 테마는 <head>의 theme-init.js가 정한다(저장값 우선, 없으면 운영체제 설정). 여기서는 토글과 OS 변경만.
function applyTheme(dark) {
  isDark = dark;
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : '');
  const t = document.getElementById('themeToggle');
  if (t) { t.setAttribute('aria-pressed', String(isDark)); t.title = isDark ? '라이트 모드로 바꾸기' : '다크 모드로 바꾸기'; }
  renderTabs(); // 드로어의 토글 문구 갱신
}
function toggleDarkMode() {
  applyTheme(!isDark);
  try { localStorage.setItem('jungle_darkmode', isDark ? '1' : '0'); } catch(e) {}
  announce(isDark ? '다크 모드' : '라이트 모드');
}
const DARK_MQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
if (DARK_MQ && DARK_MQ.addEventListener) DARK_MQ.addEventListener('change', e => {
  let saved = null;
  try { saved = localStorage.getItem('jungle_darkmode'); } catch (err) {}
  if (saved === null) applyTheme(e.matches); // 사용자가 직접 고른 적 없을 때만 운영체제를 따른다
});

// --- URL Hash State ---
// 형식: #<화면>[:<서브탭>][?q=<검색어>&scope=all|subject]
// 화면 부분(? 앞)이 바뀌면 pushState(뒤로가기로 돌아올 수 있게), 같은 화면의 검색어·범위만 바뀌면 replaceState.
function hashEncode() {
  if (homeMode) return '#home';
  const id = SUBJECTS[curIdx] ? SUBJECTS[curIdx].id : 'home';
  if (id === 'overview') return '#overview:' + overviewSubtab;
  if (id === 'evalplan') return '#evalplan:' + evalPlanSubtab;
  if (id === 'aitools') return '#ai:' + aiSubtab;
  if (query && !NON_SUBJECT_TYPES.includes(S().type)) return '#' + id + '?q=' + encodeURIComponent(query) + '&scope=' + searchScope;
  return '#' + id;
}

function hashDecode(hash) {
  const raw = (hash || '').replace(/^#/, '');
  const qAt = raw.indexOf('?');
  const head = qAt < 0 ? raw : raw.slice(0, qAt);
  const params = new URLSearchParams(qAt < 0 ? '' : raw.slice(qAt + 1));
  query = (params.get('q') || '').trim();
  searchScope = params.get('scope') === 'all' ? 'all' : 'subject';
  syncSearchInput();
  if (!head || head === 'home') { homeMode = true; query = ''; syncSearchInput(); return; }
  // 첫 ':'에서만 나눈다 — 검색어는 ? 뒤에 있어 ':'가 들어가도 화면 부분을 깨지 않는다
  const colon = head.indexOf(':');
  const base = colon < 0 ? head : head.slice(0, colon);
  const sub = colon < 0 ? '' : head.slice(colon + 1);
  // AI 도구: #ai:codevar / #ai:idea ('#ai' 단독은 인공지능 기초 과목 — 서브탭이 있을 때만 AI 도구로 읽는다)
  // 옛 북마크 #evalplan:codevar / #evalplan:aiidea도 AI 도구로 정규화한다
  const aiSub = (base === 'ai' && (sub === 'codevar' || sub === 'idea')) ? sub
    : (base === 'evalplan' && sub === 'codevar') ? 'codevar' : (base === 'evalplan' && sub === 'aiidea') ? 'idea' : '';
  if (aiSub) {
    homeMode = false; curIdx = SUBJECTS.findIndex(s => s.id === 'aitools'); aiSubtab = aiSub;
    hashNeedsCanonical = base === 'evalplan';
    return;
  }
  const idx = SUBJECTS.findIndex(s => s.id === base);
  if (idx < 0) { homeMode = true; query = ''; syncSearchInput(); return; }
  homeMode = false;
  curIdx = idx;
  // 시뮬레이터는 교육과정(overview)의 하위 탭으로 렌더된다 → orphan '#simulator' 딥링크를 정규화(북마크·새로고침 견고성)
  if (base === 'simulator') { const ov = SUBJECTS.findIndex(s => s.id === 'overview'); if (ov >= 0) { curIdx = ov; overviewSubtab = 'simulator'; } }
  if (base === 'overview' && sub) overviewSubtab = OV_SUBTABS.some(t => t.key === sub) ? sub : 'map';
  if (base === 'evalplan' && sub) setEvalPlanSubtab(PLAN_FLOW.includes(sub) ? sub : 'lesson');
}

// 옛 해시로 들어온 경우 주소를 새 해시로 바꿔 둔다(히스토리를 쌓지 않음)
let hashNeedsCanonical = false;
function canonicalizeHash() {
  if (!hashNeedsCanonical) return;
  hashNeedsCanonical = false;
  history.replaceState(null, '', hashEncode());
}

function pushHash() {
  const h = hashEncode();
  if (location.hash === h) return;
  const screenOf = x => (x || '#home').split('?')[0];
  if (screenOf(location.hash) === screenOf(h)) history.replaceState(null, '', h);
  else history.pushState(null, '', h);
}

function syncSearchInput() {
  const inp = document.getElementById('searchInput');
  if (inp) inp.value = query;
  document.getElementById('searchClear').classList.toggle('on', query.length > 0);
}

window.addEventListener('popstate', () => {
  domainFilter = null;
  hashDecode(location.hash);
  canonicalizeHash();
  renderTabs(); updateSearchVisibility(); renderWithFade();
});

function goHome() {
  clearTimeout(_searchTimer);
  homeMode = true;
  query = ''; domainFilter = null; collapsed.clear();
  document.getElementById('searchInput').value = '';
  document.getElementById('searchClear').classList.remove('on');
  announce('홈');
  pushHash();
  renderTabs(); updateSearchVisibility(); renderWithFade();
}

function onHomeSearch(val) {
  clearTimeout(_searchTimer);
  searchScope = 'all';
  query = val.trim();
  if (!query) return;
  homeMode = false; curIdx = 1; domainFilter = null;
  document.getElementById('searchInput').value = query;
  document.getElementById('searchClear').classList.add('on');
  pushHash();
  renderTabs(); updateSearchVisibility(); renderWithFade();
}

function goToOverviewSubtab(key) {
  homeMode = false;
  curIdx = SUBJECTS.findIndex(s => s.id === 'overview');
  overviewSubtab = key;
  pushHash();
  renderTabs(); updateSearchVisibility(); renderWithFade();
}

function goToSimulator() {
  homeMode = false;
  curIdx = SUBJECTS.findIndex(s => s.id === 'overview');
  overviewSubtab = 'simulator';
  query = ''; domainFilter = null; collapsed.clear();
  document.getElementById('searchInput').value = '';
  document.getElementById('searchClear').classList.remove('on');
  pushHash();
  renderTabs(); updateSearchVisibility(); renderWithFade();
}

function selectSubject(i) {
  clearTimeout(_searchTimer);
  const keep = !homeMode && HS_SUBTAB_ORDER.includes(curIdx) && HS_SUBTAB_ORDER.includes(i);
  searchScope = 'subject';
  homeMode = false;
  curIdx = i; query = keep ? document.getElementById('searchInput').value.trim() : ''; domainFilter = null; collapsed.clear();
  syncSearchInput();
  try { localStorage.setItem('jungle_last_used', SUBJECTS[i].id); } catch(e) {}
  announce(SUBJECTS[i].name);
  pushHash();
  renderTabs(); updateSearchVisibility(); renderWithFade();
}

// --- Search ---
let _searchTimer = null;
// 한글 조합(IME) 중에는 화면을 옮기지 않는다 — 조합이 끝나고(compositionend) 잠시 멈춘 뒤에만 검색한다.
// (예전엔 홈에서 한 글자만 쳐도 곧바로 #middle로 넘어갔다)
let _composing = false;
const HOME_SEARCH_DELAY = 300, SEARCH_DELAY = 150;
function scheduleSearch(inp) {
  clearTimeout(_searchTimer);
  if (_composing) return;
  _searchTimer = setTimeout(() => {
    if (_composing) return;
    query = inp.value.trim();
    domainFilter = null;
    document.getElementById('searchClear').classList.toggle('on', query.length > 0);
    if (homeMode) {
      if (!query) return;
      // 홈 → 결과 화면: 같은 입력칸이 그대로 남으므로 포커스·커서만 지킨다
      const start = inp.selectionStart, end = inp.selectionEnd;
      searchScope = 'all';
      homeMode = false; curIdx = 1;
      renderTabs(); updateSearchVisibility();
      render(); pushHash();
      inp.focus(); inp.setSelectionRange(start, end);
      return;
    }
    render(); pushHash();
  }, homeMode ? HOME_SEARCH_DELAY : SEARCH_DELAY);
}
const _searchInp = document.getElementById('searchInput');
_searchInp.addEventListener('compositionstart', () => { _composing = true; clearTimeout(_searchTimer); });
_searchInp.addEventListener('compositionend', e => { _composing = false; scheduleSearch(e.target); });
_searchInp.addEventListener('input', e => {
  document.getElementById('searchClear').classList.toggle('on', e.target.value.trim().length > 0);
  if (e.isComposing) { _composing = true; return; }
  scheduleSearch(e.target);
});

function clearSearch() {
  clearTimeout(_searchTimer);
  query = ''; domainFilter = null;
  document.getElementById('searchInput').value = '';
  document.getElementById('searchClear').classList.remove('on');
  render(); pushHash();
}

// 전체 과목 검색 중에는 '지금 과목' 서브탭 강조를 끈다 (CSS .scope-all) — 검색을 지우면 원래대로
function syncSubtabScope() {
  const bar = document.getElementById('subtabBar');
  const all = !homeMode && !!query && searchScope === 'all' && HS_SUBTAB_ORDER.includes(curIdx);
  if (!bar) return;
  bar.classList.toggle('scope-all', all);
  // 화면 읽기 도구에도 '특정 과목 선택됨'으로 읽히지 않게 aria-selected까지 맞춘다
  if (bar.querySelectorAll) bar.querySelectorAll('.subtab.active').forEach(t => t.setAttribute('aria-selected', all ? 'false' : 'true'));
}

// --- Domain toggle ---
// aria-controls는 공백으로 여러 ID를 구분한다. 영역명의 공백도 치환한다.
function domainId(key) { return cid(key).replace(/\s+/g, '_'); }

function toggleDisclosure(button) {
  const panel = document.getElementById(button.getAttribute('aria-controls'));
  if (!panel) return;
  button.setAttribute('aria-expanded', String(panel.hidden));
  panel.hidden = !panel.hidden;
  return panel;
}

function toggleDomain(key) {
  collapsed.has(key) ? collapsed.delete(key) : collapsed.add(key);
  const el = document.getElementById('d_' + domainId(key));
  if (!el) return;
  el.classList.toggle('collapsed');
  const btn = el.querySelector('.domain-toggle');
  if (btn) btn.setAttribute('aria-expanded', collapsed.has(key) ? 'false' : 'true');
  if (collapsed.has(key)) el.querySelectorAll('.domain-expl-btn[aria-expanded="true"]').forEach(toggleDisclosure);
}

// --- Empty state ---
// 결과가 없을 때 대신 찾아볼 말 — 교육과정 문서가 쓰는 용어로 바꿔 준다(키는 소문자·공백 없이)
const SEARCH_SYNONYMS = {
  '파이썬': ['프로그래밍', '자료형', '함수'],
  'python': ['프로그래밍', '자료형'],
  '코딩': ['알고리즘', '프로그래밍'],
  'ai': ['인공지능'],
  '인공지능': ['기계학습', '딥러닝'],
  '기계학습': ['인공지능', '딥러닝'],
  '머신러닝': ['기계학습'],
  '딥러닝': ['인공지능', '기계학습'],
  '엑셀': ['데이터', '시각화'],
  '스프레드시트': ['데이터', '시각화'],
  '스크래치': ['프로그래밍', '알고리즘'],
  '블록코딩': ['프로그래밍', '알고리즘'],
  '아두이노': ['피지컬 컴퓨팅', '센서'],
  '챗gpt': ['인공지능', '생성형'],
  '해킹': ['보안', '정보 보호'],
  '저작권': ['저작권', '디지털 윤리'],
};
// 동의어 중 실제로 결과가 나오는 말만 칩으로(빈 결과로 또 보내지 않게)
function suggestTerms(q) {
  const key = q.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const cand = new Set();
  Object.entries(SEARCH_SYNONYMS).forEach(([k, vs]) => { if (key === k) vs.forEach(v => cand.add(v)); });
  const items = SUBJECTS.flatMap(s => (s.domains || []).flatMap(d => d.items));
  return [...cand].filter(t => t !== q && items.some(it => matchesStandard(it, t))).slice(0, 4);
}
function noResHtml(q, { retry = false } = {}) {
  const msgs = [
    { icon:'🤔', main:'성취기준이 이 키워드를 성취하지 못했습니다', sub:'검색어를 줄이거나 다른 키워드로 바꿔 보세요' },
    { icon:'😅', main:`"${esc(q)}"${particle(q, '은/는')} 교육과정에 아직 편입 신청을 안 한 것 같아요`, sub:'비슷한 단어나 성취기준 코드로 찾아 보세요' },
    { icon:'🏫', main:'교육부도 처음 들어본 키워드인 것 같습니다', sub:'혹시 교과서 용어라면 다른 말로 검색해 보세요' },
    { icon:'✍️', main:'이 키워드로 새 교육과정을 만드실 계획인가요?', sub:'아직은 없으니 다른 검색어를 써 보세요' },
    { icon:'📋', main:'전국 성취기준을 다 뒤졌는데 없어요', sub:'철자를 확인하거나 핵심 단어만 입력해 보세요' },
  ];
  const idx = [...q].reduce((a, c) => a + c.charCodeAt(0), 0) % msgs.length;
  const { icon, main, sub } = msgs[idx];
  const terms = q ? suggestTerms(q) : [];
  const chips = terms.length
    ? `<div class="no-res-suggest"><span>이 말로 찾아 보세요</span>${terms.map(t => `<button type="button" class="no-res-chip" data-onclick="app:suggestQuery" data-query="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : '';
  const retryBtn = retry ? `<button type="button" class="pbtn pri no-res-retry" data-onclick="app:retryAll">전체 과목에서 다시 찾기</button>` : '';
  return `<div class="no-res"><div class="no-res-icon">${icon}</div><div class="no-res-text">${main}</div><div class="no-res-sub">${sub}</div>${chips}${retryBtn}</div>`;
}

// --- Shared markup: domain section + standard card (render / renderGlobalSearch 공용) ---
function stdCardHtml(subj, it, collectedSet) {
  const isCol = collectedSet.has(it.code);
  const term = it.relatedTerm || query;
  const studyId = 'study_' + cid(it.code);
  return `<div class="std-card">
    <label class="card-select" title="성취기준 담기">
      <input type="checkbox" class="card-chk" aria-label="${esc(it.code)} 성취기준 담기" data-code="${esc(it.code)}" data-text="${esc(it.text)}" data-sid="${subj.id}"
        ${isCol?'checked':''} data-onchange="app:check" style="accent-color:${subj.accent}">
    </label>
    <button type="button" class="code-copy" title="코드만 복사" aria-label="${esc(it.code)} 코드만 복사"
      data-code="${esc(it.code)}" data-mode="code" data-onclick="app:copy">
      <span class="code-badge" style="background:${subj.aLight};color:${subj.aDark}">${highlightStandard(it.code,term)}</span>
    </button>
    <div class="std-text">${highlightStandard(it.text,term)}</div>
    <div class="card-btns">
      <button type="button" class="cbtn" aria-label="${esc(it.code)} 성취기준 전체 복사" title="코드와 원문 복사" data-code="${esc(it.code)}" data-text="${esc(it.text)}" data-mode="full"
        style="--accent:${subj.accent}" data-onclick="app:copy">${kubaiIcon('copy')}<span class="cbtn-label">복사</span></button>
      <button type="button" class="study-toggle" title="관련 기준·수업 자료" aria-label="${esc(it.code)} 관련 기준·수업 자료"
        aria-expanded="false" aria-controls="${studyId}" data-onclick="app:study" data-code="${esc(it.code)}">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>
      </button>
    </div>
    <div class="std-study" id="${studyId}" hidden></div>
  </div>`;
}

function domainSectionHtml(subj, d, collectedSet) {
  const key = subj.id + '||' + d.name;
  const viewKey = d.related ? 'related||' + key : key;
  const id = domainId(viewKey);
  const col = collapsed.has(viewKey);
  const achvKey = getAchvKey(subj.id, d.name);
  // 3번째 인자 = 모달 제목용 표시 라벨. achvKey는 '_고'/'_cs'가 붙어 제목에 쓰면 단원명과 어긋난다.
  const achvArgs = esc(JSON.stringify([achvKey, subj.accent, subj.name + ' · ' + d.name]));
  const achvBtn = ACHIEVEMENTS[achvKey]
    ? `<button type="button" class="achv-btn" data-onclick="app:achv" data-args="${achvArgs}" aria-haspopup="dialog" title="ABCDE 성취수준">성취수준</button>`
    : '';
  // 현재 목록에 해당하는 해설만 제공한다.
  const explItems = (typeof ACHV_EXPL !== 'undefined') ? d.items.filter(it => ACHV_EXPL[it.code]) : [];
  const explId = 'dexpl_' + id;
  const explBtn = explItems.length
    ? `<button type="button" class="domain-expl-btn" aria-expanded="false" aria-controls="${explId}" data-onclick="app:toggleDomainExpl">${kubaiIcon('book-open')}해설 ${explItems.length}</button>`
    : '';
  const explBox = explItems.length
    ? `<div class="domain-expl" id="${explId}" hidden>${explItems.map(it => `<div class="domain-expl-item"><span class="domain-expl-code" style="color:${subj.accent}">${esc(it.code)}</span><span class="domain-expl-tx">${esc(ACHV_EXPL[it.code])}</span></div>`).join('')}</div>`
    : '';
  // 내용 체계(핵심 아이디어 + 범주별 내용 요소): 교육과정 문서의 영역별 표를 헤더 토글로 펼친다. 데이터 없는 과목은 버튼 없음.
  const cs = (typeof CONTENT_SYS !== 'undefined') ? CONTENT_SYS[key] : null;
  const csId = 'dcs_' + id;
  const csBtn = cs
    ? `<button type="button" class="domain-expl-btn" aria-expanded="false" aria-controls="${csId}" data-onclick="app:toggleDomainExpl">내용 체계</button>`
    : '';
  const csList = arr => `<ul>${arr.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  const csBox = cs
    ? `<div class="domain-cs" id="${csId}" hidden>
        <div class="domain-cs-bar"><span>${esc(subj.name)} · ${esc(d.name)} 내용 체계</span><button type="button" class="domain-copy-btn" data-onclick="app:copyCs" data-args="${esc(JSON.stringify([key]))}">표 복사</button></div>
        <dl class="domain-cs-table">
          <div class="domain-cs-row idea"><dt>핵심 아이디어</dt><dd>${csList(cs.idea)}</dd></div>
          ${[['지식·이해', cs.know], ['과정·기능', cs.skill], ['가치·태도', cs.value]].map(([label, arr]) => `<div class="domain-cs-row"><dt>${label}</dt><dd>${csList(arr)}</dd></div>`).join('')}
        </dl>
      </div>`
    : '';
  return `<div class="domain-section${col?' collapsed':''}" id="d_${id}">
    <div class="domain-header">
      <button type="button" class="domain-toggle" data-key="${esc(viewKey)}" data-onclick="app:toggleDomain" aria-expanded="${col?'false':'true'}" aria-controls="d_body_${id}">
        <span class="domain-name">${esc(d.name)}</span>
        <span class="domain-cnt">${d.items.length}개</span>
      </button>
      <div class="domain-actions" role="group" aria-label="${esc(d.name)} 영역 도구">
        ${csBtn}${explBtn}${achvBtn}
        <button type="button" class="domain-copy-btn" data-onclick="app:copyDomain" data-args="${esc(JSON.stringify(['d_' + id]))}"
          title="${query ? '이 영역에서 검색된 성취기준 복사' : '이 영역의 성취기준 모두 복사'}">${kubaiIcon('copy')}${query ? '결과 복사' : '영역 복사'}</button>
      </div>
    </div>
    ${csBox}
    ${explBox}
    <div class="domain-body" id="d_body_${id}">${d.items.map(it => stdCardHtml(subj, it, collectedSet)).join('')}</div>
  </div>`;
}

function searchScopeHtml(status = '') {
  const options = [['subject', S().name], ['all', '전체 과목']];
  return `<div class="std-search-scope" role="group" aria-label="검색 범위">
    ${options.map(([value, label]) => `<button type="button" data-onclick="app:searchScope" data-scope="${value}" aria-pressed="${searchScope === value}">${esc(label)}</button>`).join('')}
    ${status}
  </div>`;
}

// --- Global search ---
function searchResults(subjects, q) {
  const terms = suggestTerms(q);
  const used = new Set();
  const results = [];
  let exact = 0, related = 0;
  for (const subj of subjects) {
    const direct = [], extra = [];
    for (const d of subj.domains) {
      const hits = [], others = [];
      for (const it of d.items) {
        if (matchesStandard(it, q)) { hits.push(it); exact++; continue; }
        const term = terms.find(t => matchesStandard(it, t));
        if (term) { others.push({ ...it, relatedTerm:term }); used.add(term); related++; }
      }
      if (hits.length) direct.push({name:d.name, items:hits});
      if (others.length) extra.push({name:d.name, items:others, related:true});
    }
    if (direct.length) results.push({subj, domains:direct});
    if (extra.length) results.push({subj, domains:extra, related:true});
  }
  return { results, exact, related, terms:[...used] };
}
function renderGlobalSearch() {
  document.getElementById('domainFilter').innerHTML = '';
  const collectedSet = new Set(collected.map(c => c.code));
  const scopeAll = searchScope === 'all';
  const { results, exact, related, terms } = searchResults(scopeAll ? HS_SUBTAB_ORDER.map(i => SUBJECTS[i]) : [S()], query);
  let html = searchScopeHtml(`<span class="search-scope-banner" role="status">원문 일치 <strong>${exact}개</strong>${related ? ` · <a href="#relatedResults" data-onclick="app:jumpRelated">관련어 ${related}개</a>` : ''}</span>`);
  if (!results.length) {
    html += noResHtml(query, { retry: searchScope !== 'all' });
  } else {
    for (const group of [false, true]) {
      if (group && related) html += `<h3 id="relatedResults" tabindex="-1" class="related-heading">관련어 결과 <span>${esc(terms.join(' · '))}</span></h3>`;
      results.filter(r => !!r.related === group).forEach(({subj, domains}) => {
        html += `<div style="display:flex;align-items:center;gap:8px;margin:16px 0 8px;padding-bottom:6px;border-bottom:2px solid ${subj.aLight}">
          <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${subj.accent};flex-shrink:0"></span>
          <span style="font-size:14px;font-weight:700;color:${subj.accent}">${esc(subj.name)}</span>
          <span style="font-size:13px;color:var(--g600)">${esc(subj.level)}</span>
        </div>`;
        domains.forEach(d => { html += domainSectionHtml(subj, d, collectedSet); });
      });
    }
  }
  document.getElementById('main').innerHTML = html;
}


function focusSearch() {
  const el = document.getElementById('searchInput');
  if (el) { el.focus(); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
}

// 🎲 "랜덤 성취기준" — 무작위 성취기준으로 점프
function luckyJump() {
  const codes = [];
  SUBJECTS.forEach(s => { if (Array.isArray(s.domains)) s.domains.forEach(d => d.items.forEach(it => codes.push(it.code))); });
  if (!codes.length) return;
  const code = codes[Math.floor(Math.random() * codes.length)];
  const inp = document.getElementById('searchInput');
  if (inp) inp.value = code;
  announce(`랜덤 성취기준: ${code}`);
  onHomeSearch(code);
}

// 홈 렌더·온보딩 배너: home.js로 분리 (2026-07-08 F2)

// --- Render ---
function renderWithFade() {
  const el = document.getElementById('main');
  el.classList.remove('page-enter');
  void el.offsetWidth;
  render();
  el.classList.add('page-enter');
  window.scrollTo({ top: !homeMode && S().type === 'textbook' ? textbookScroll() : 0, behavior: 'instant' });
}

const SITE_TITLE = '정글 · JunGLE | 정보교사 매니저';
function render() {
  saveTextbookView();
  evalHideSummary();
  resetAccent(); // 과목 페이지의 accent 오버라이드 복원 — 과목 목록 렌더 시에만 setAccent로 다시 칠함
  // 수업/평가계획 화면에서만 공통 기준 바(#planCtxBar, #main 밖)를 보인다
  planCtx.renderCtxBar(!homeMode && S().type === 'evalplan');
  syncSubtabScope();
  // 공통 타이포와 입력 크기는 업무 화면에서만 적용한다.
  document.getElementById('main').classList.toggle('workspace', !homeMode && NON_SUBJECT_TYPES.includes(S().type));
  // 브라우저 탭·방문 기록·즐겨찾기에서 화면을 구분할 수 있게 지금 화면 이름을 제목 앞에 붙인다
  const pageName = homeMode ? '' : S().type === 'overview' ? OV_SUBTABS.find(t => t.key === overviewSubtab)?.label
    : S().type === 'evalplan' ? PLAN_TOOLS[evalPlanSubtab]?.label
    : S().type === 'aitools' ? AI_TOOLS.find(t => t.key === aiSubtab)?.label : S().name;
  document.title = (homeMode ? '' : (pageName || S().name) + ' | ') + SITE_TITLE;
  // 도구는 마지막으로 연 화면만 기록한다. 검색어·입력값은 이 키에 넣지 않는다.
  if (!homeMode && NON_SUBJECT_TYPES.includes(S().type)) {
    try { localStorage.setItem('jungle_last_used', hashEncode().slice(1)); } catch {}
  }
  const recent = document.getElementById('homeRecent');
  if (recent) { const h = homeMode ? renderRecent() : ''; recent.innerHTML = h; recent.hidden = !h; }
  if (homeMode) { document.getElementById('main').innerHTML = renderHome(); return; }
  const s = S();
  if (s.type === 'overview') {
    if (overviewSubtab === 'simulator') {
      document.getElementById('main').innerHTML = renderSimulator();
    } else if (overviewSubtab === 'dsai') {
      document.getElementById('main').innerHTML = renderDsAiCompare();
      dacInit();
    } else {
      document.getElementById('main').innerHTML = overviewSubtab === 'compare' ? renderCompare(compareSubtab) : overviewSubtab === 'guide' ? renderSubjectGuide() : renderOverview();
    }
    return;
  }
  if (s.type === 'fav')       { document.getElementById('main').innerHTML = renderFav(); return; }
  if (s.type === 'swrec')      { document.getElementById('main').innerHTML = renderSWRec(); return; }
  if (s.type === 'textbook')   { document.getElementById('main').innerHTML = renderTextbook(); restoreTextbookView(); return; }
  if (s.type === 'appstore')   { document.getElementById('main').innerHTML = renderAppStore(); return; }
  if (s.type === 'chasi')      { document.getElementById('main').innerHTML = renderChasi(); return; }
  if (s.type === 'aitools')   { document.getElementById('main').innerHTML = aiSubtab === 'idea' ? renderAiIdea() : renderCodeVar(); return; }
  if (s.type === 'evalplan') {
    if (evalPlanSubtab === 'eval') {
      document.getElementById('main').innerHTML = renderEvalPlan();
      if (evalState.generated) evalShowSummary();
    } else if (evalPlanSubtab === 'affective') {
      document.getElementById('main').innerHTML = renderAffective();
    } else if (evalPlanSubtab === 'rubric') {
      document.getElementById('main').innerHTML = renderRubric();
    } else if (evalPlanSubtab === 'chasi') {
      document.getElementById('main').innerHTML = renderChasi();
    } else if (evalPlanSubtab === 'regexam') {
      document.getElementById('main').innerHTML = renderRegExam();
    } else if (evalPlanSubtab === 'grade') {
      document.getElementById('main').innerHTML = renderGradeCalc();
    } else {
      document.getElementById('main').innerHTML = renderLessonPlan();
    }
    return;
  }
  if (query) { renderGlobalSearch(); return; }
  setAccent(s);
  renderDomainFilter();
  const q = query.toLowerCase();
  const collectedSet = new Set(collected.map(c => c.code));
  let totalAll = 0, totalVis = 0;  
  const filtered = s.domains.map(d => {    
    const domainMatch = domainFilter === null || d.name === domainFilter;    
    if (domainMatch) totalAll += d.items.length;    
    if (!domainMatch) return {...d, items: []};    
    const items = d.items.filter(it => !q || it.code.toLowerCase().includes(q) || it.text.toLowerCase().includes(q));    
    totalVis += items.length;    
    return {...d, items};  
  }).filter(d => d.items.length > 0);  
  const hasAchv = s.domains.some(d => ACHIEVEMENTS[getAchvKey(s.id, d.name)]);
  let html = searchScopeHtml() + `<div class="subject-meta">
    <span class="level-badge" style="background:${s.aLight};color:${s.accent}">${s.level}</span>
    <span class="count-info">${(q||domainFilter)?`<strong>${totalVis}</strong> / ${totalAll}개 성취기준`:`총 <strong>${totalAll}</strong>개 성취기준`}</span>
    <span class="meta-actions">
      ${hasAchv ? `<button class="dl-btn" data-onclick="app:semAchv" data-args="${esc(JSON.stringify([s.id, s.accent]))}">${kubaiIcon('chart-column-stacked')}학기 단위 성취수준</button>` : ''}
      <button class="dl-btn" data-onclick="app:downloadTxt">${kubaiIcon('file-down')}전체 저장 (.txt)</button>
    </span>
  </div>`;
  if (!filtered.length) {
    html += noResHtml(query || domainFilter || '');
  } else {
    filtered.forEach(d => { html += domainSectionHtml(s, d, collectedSet); });  
  }  
  document.getElementById('main').innerHTML = html;
}

// --- Copy ---
// 내용 체계 표 복사 — 한글(HWP)·워드에 표로 붙도록 HTML 표(색은 리터럴 hex, 규칙 5) + 탭 구분 일반 텍스트를 함께 쓴다.
const CS_ROWS = [['핵심 아이디어', 'idea'], ['지식·이해', 'know'], ['과정·기능', 'skill'], ['가치·태도', 'value']];
function csCopyPayload(key) {
  const cs = CONTENT_SYS[key];
  if (!cs) return null;
  const th = 'border:1px solid #000;padding:6px 10px;background:#E5E7EB;text-align:center;vertical-align:middle;font-weight:bold;white-space:nowrap';
  const td = 'border:1px solid #000;padding:6px 10px;text-align:left;vertical-align:middle';
  const row = ([label, k]) => `<tr><td style="${th}">${label}</td><td style="${td}">${cs[k].map(t => '· ' + esc(t)).join('<br>')}</td></tr>`;
  const html = `<table style="border-collapse:collapse"><tbody>${row(CS_ROWS[0])}<tr><td style="${th}">범주</td><td style="${th}">내용 요소</td></tr>${CS_ROWS.slice(1).map(row).join('')}</tbody></table>`;
  const plain = CS_ROWS.map(([label, k]) => cs[k].map((t, i) => (i ? '' : label) + '\t' + t).join('\n')).join('\n');
  return { html, plain };
}
async function copyCs(key, el) {
  const p = csCopyPayload(key);
  if (!p) return;
  if (!await clipboardWriteHTML(p.html, p.plain)) { uiToast('복사하지 못했습니다. 다시 시도하거나 표를 직접 선택해 복사하세요.', { isErr: true }); return; }
  showCopied(el);
}

async function copyDomain(sectionId, el) {
  const section = document.getElementById(sectionId);
  if (!section) return;
  const cards = section.querySelectorAll('.card-chk');
  if (!cards.length) return;
  const text = Array.from(cards).map(c => c.dataset.code + ' ' + c.dataset.text).join('\n');
  if (!await clipboardWriteText(text)) { uiToast('복사하지 못했습니다. 다시 시도하거나 텍스트를 직접 선택해 복사하세요.', { isErr: true }); return; }
  showCopied(el);
}

async function doCopy(btn) {
  const text = btn.dataset.mode === 'code'    
    ? btn.dataset.code    
    : btn.dataset.code + ' ' + btn.dataset.text;  
  if (!await clipboardWriteText(text)) { uiToast('복사하지 못했습니다. 다시 시도하거나 텍스트를 직접 선택해 복사하세요.', { isErr: true }); return; }
  if (btn.dataset.mode === 'code') uiToast(text + ' 코드를 복사했습니다.', { duration: 1400 });
  else showCopied(btn);
}

// --- Collect: collect.js로 분리 (2026-07-08 F2) — collected는 라이브 바인딩 import ---


function overviewSelectSubtab(key) {
  overviewSubtab = key;
  announce(OV_SUBTABS.find(t => t.key === key)?.label || key);
  pushHash();
  renderTabs();
  renderWithFade();
}

function compareSelectSubtab(key) {  
  compareSubtab = key;  
  render();
}

// --- Download TXT ---
function downloadTxt(btn) {
  const s = S();  
  const lines = [];  
  s.domains.forEach((d, i) => {    
    if (i > 0) lines.push('');    
    lines.push(`[${d.name}]`);    
    d.items.forEach(it => lines.push(`${it.code} ${it.text}`));  
  });  
  downloadStandards(lines.join('\n'), `${s.name.replace(/\s/g,'_')}_성취기준.txt`, btn);
}


// 검색창 타자 애니메이션 — searchfx.js로 분리 (homeMode는 isIdle 콜백으로 주입)
initTypedPlaceholder(document.getElementById('searchInput'), () => homeMode);

// --- Window registrations (for onclick handlers in dynamically generated HTML) ---
function lpSelectSubtab(key) {
  setEvalPlanSubtab(key);
  pushHash();
  renderTabs();
  renderWithFade();
}

function openSuggest() {
  window.open('https://naver.me/50BcPxbO', '_blank', 'noopener,noreferrer');
}
function goPlan(key) {
  clearTimeout(_searchTimer);
  homeMode = false;
  curIdx = SUBJECTS.findIndex(s => s.id === 'evalplan');
  query = ''; domainFilter = null;
  syncSearchInput();
  lpSelectSubtab(key);
  updateSearchVisibility();
  closeMobileNav();
}
function goAi(key) {
  clearTimeout(_searchTimer);
  homeMode = false;
  curIdx = SUBJECTS.findIndex(s => s.id === 'aitools');
  query = ''; domainFilter = null;
  syncSearchInput();
  aiSubtab = key === 'idea' ? 'idea' : 'codevar';
  pushHash(); renderTabs(); updateSearchVisibility(); renderWithFade();
}
async function startWithStandards(tool, items) {
  if (!items.length) return;
  const subjectId = items[0].sid;
  if (tool === 'idea') {
    if (document.getElementById('aiideaTopic')?.value.trim() &&
        !await uiConfirm('입력한 수업 주제를 선택한 성취기준으로 바꿀까요?', {okLabel:'바꾸기'})) return;
    closePanel();
    goAi('idea');
    prepareIdea(items);
    return;
  }
  closePanel();
  planCtx.set({subjectId});
  goPlan(tool);
  if (tool === 'rubric') {
    document.querySelector('[data-onclick="rubric:openModal"]')?.focus({preventScroll:true});
    rubricOpenModal(items.map(it => it.code));
  } else {
    const btn = document.querySelector('[data-onclick="lp:generateCollected"],[data-onclick="lp:fillCollected"]');
    btn?.focus({preventScroll:true});
    btn?.scrollIntoView({block:'center'});
  }
}
// 크로스 모듈 참조 (overview.js의 비교 토글 액션이 순환 import 회피를 위해 window 경유) — 유지
window.compareSelectSubtab = compareSelectSubtab;

// ── 이벤트 위임 등록 (동적 템플릿 인라인 핸들러 대체) ──
registerActions('click', {
  'app:jumpRelated': (el, e) => {
    e.preventDefault();
    const heading = document.getElementById('relatedResults');
    heading?.focus({preventScroll:true});
    heading?.scrollIntoView({block:'start'});
  },
  'app:study': el => {
    const panel = toggleDisclosure(el);
    if (panel && !panel.childElementCount) panel.innerHTML = relatedHtml(el.dataset.code);
  },
  'app:relatedStd': el => {
    const item = relatedFor(el.dataset.code)?.item;
    if (!item) return;
    clearTimeout(_searchTimer);
    curIdx = SUBJECTS.findIndex(s => s.id === item.sid);
    query = item.code; searchScope = 'subject'; domainFilter = null; collapsed.clear();
    syncSearchInput(); pushHash(); renderTabs(); renderWithFade();
    document.querySelector('.study-toggle')?.focus({preventScroll:true});
  },
  'app:stdIdea': el => {
    const item = relatedFor(el.dataset.code)?.item;
    if (item) startWithStandards('idea', [item]);
  },
  'app:collectedTool': el => {
    const {sid, tool} = el.dataset;
    const subject = SUBJECTS.find(s => s.id === sid);
    const valid = new Map(subject?.domains.flatMap(d => d.items.map(it => [it.code, it])) || []);
    const items = collected.filter(c => c.sid === sid && valid.has(c.code)).map(c => ({...valid.get(c.code), sid}));
    if (items.length) startWithStandards(tool, items);
    else uiToast('이 과목의 성취기준을 다시 담아 주세요.', {isErr:true});
  },
  'app:searchScope': function(el) { searchScope = el.dataset.scope === 'all' ? 'all' : 'subject'; render(); pushHash(); document.querySelector('.std-search-scope [data-scope="' + searchScope + '"]')?.focus(); },
  'app:domainFilter':   function(el, e, name) { setDomainFilter(name); },
  'app:subject':        function(el, e, idx) { selectSubject(idx); },
  'app:skip': (el, e) => {
    // href="#main"은 JS가 없을 때의 대안이다. SPA에서는 해시를 바꾸면 현재 작업을 잃는다.
    e.preventDefault();
    const main = document.getElementById('main');
    main.focus({ preventScroll:true });
    main.scrollIntoView({ block:'start', behavior:'instant' });
  },
  'app:homeNav': () => { closeMobileNav(); goHome(); },
  'app:aiNav': (el, e, key) => { closeMobileNav(); goAi(key); },
  'app:subjectNav':     function(el, e, idx) { selectSubject(idx); closeMobileNav(); },
  'app:libraryToggle': () => setLibraryOpen(document.getElementById('libraryLinks').hidden),
  'app:libraryItem': (el, e, idx) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (isPage(SUBJECTS[idx].id)) {
      setLibraryOpen(false);
      document.getElementById('libraryToggle').focus();
    } else selectSubject(idx);
  },
  'app:hsGroup':        function() { selectHSGroup(); },
  'app:hsGroupNav':     function() { selectHSGroup(); closeMobileNav(); },
  'app:suggest':        function() { openSuggest(); },
  'app:theme':          function() { toggleDarkMode(); },
  'app:ovSubtabSel':    function(el, e, key) { overviewSelectSubtab(key); },
  'app:ovSubtab':       function(el, e, key) { goToOverviewSubtab(key); },
  'app:epSubtab':       function(el, e, key) { lpSelectSubtab(key); },
  'app:epSubtabNav':    function(el, e, key) { goPlan(key); },
  'app:aiGo':           function(el, e, key) { goAi(key); },
  'app:aiSubtab':       function(el, e, key) { aiSubtab = key === 'idea' ? 'idea' : 'codevar'; pushHash(); renderTabs(); renderWithFade(); },
  'app:copy':           function(el) { doCopy(el); },
  'app:toggleDomain':   function(el) { toggleDomain(el.dataset.key); },
  'app:toggleDomainExpl': el => {
    const section = el.closest('.domain-section');
    if (section.classList.contains('collapsed')) toggleDomain(section.querySelector('.domain-toggle').dataset.key);
    toggleDisclosure(el);
  },
  'app:copyDomain':     function(el, e, secId) { copyDomain(secId, el); },
  'app:copyCs':         function(el, e, key) { copyCs(key, el); },
  'app:achv':           function(el, e, key, accent, label) { openAchvModal(key, accent, label); },
  'app:semAchv':        function(el, e, subjId, accent) { openSemesterAchvPicker(subjId, accent); },
  'app:focusSearch':    function() { focusSearch(); },
  'app:suggestQuery':   function(el) { query = el.dataset.query || ''; domainFilter = null; document.getElementById('searchInput').value = query; document.getElementById('searchClear').classList.toggle('on', !!query); render(); pushHash(); announce(query + ' 검색'); },
  'app:openCollected':  function() { togglePanel(); },
  'app:retryAll':       function() { searchScope = 'all'; render(); pushHash(); document.querySelector('.std-search-scope [data-scope="all"]')?.focus(); },
  'app:exampleSearch': function(el) { onHomeSearch(el.dataset.query); },
  'app:lucky':          function() { luckyJump(); },
  'app:downloadTxt':    downloadTxt,
});
registerActions('keydown', {
  'app:libraryKey': libraryKey,
  // 은하는 새 창 링크다. 화살표로 옮기면 페이지 안의 탭만 순환한다.
  'app:subtabKey': function(el, e) {
    const compact = el.closest('#subtabBar[data-section]');
    if (compact && (e.altKey || e.ctrlKey || e.metaKey)) return;
    const edge = compact && (e.key === 'Home' || e.key === 'End');
    if (!edge && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const tabs = Array.from(el.parentElement.querySelectorAll('button.subtab'));
    const i = tabs.indexOf(el);
    const next = edge ? tabs[e.key === 'Home' ? 0 : tabs.length - 1]
      : tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
    if (!next) return;
    next.click(); // 클릭이 renderTabs를 다시 돌려 DOM이 교체됨 → 새 활성 탭에 포커스 복원
    const fresh = document.querySelector('#subtabBarInner .subtab.active');
    if (fresh) fresh.focus();
  },
});
// 체크박스(app:check)는 collect.js가, 백업/복원은 backup.js가 담당 (2026-07-08 F2)

// --- 정적 요소 이벤트 바인딩 (index.html 인라인 핸들러 대체 — CSP 강화 1단계) ---
function bindStaticHandlers() {
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
  on('headerBrand', 'click', () => goHome());
  on('hamburger', 'click', () => toggleMobileNav());
  on('themeToggle', 'click', () => toggleDarkMode());
  on('searchClear', 'click', () => clearSearch());
  on('fab', 'click', () => togglePanel());
  on('panelHeader', 'click', e => { if (!e.target.closest('button')) togglePanel(); });
  on('clearCollectBtn', 'click', () => clearCollect());
  on('copyAllBtn', 'click', () => copyAll());
  on('downloadCollectedBtn', 'click', () => downloadCollected());
  on('panelCloseBtn', 'click', () => togglePanel());
  on('stdPickerModal', 'click', e => { if (e.target === e.currentTarget) window.stdPickerClose(); });
  on('stdPickerSubjSel', 'change', e => window.stdPickerChangeSubject(e.target.value));
  on('stdPickerCloseX', 'click', () => window.stdPickerClose());
  on('stdPickerCancelBtn', 'click', () => window.stdPickerClose());
  on('stdPickerConfirmBtn', 'click', () => window.stdPickerConfirm());
  on('evalPreviewModal', 'click', e => { if (e.target === e.currentTarget) window.evalClosePreview(); });
  on('evalPreviewCloseX', 'click', () => window.evalClosePreview());
  on('evalCopyBtn', 'click', () => window.evalCopyPreviewTable());
  on('evalPreviewCloseBtn', 'click', () => window.evalClosePreview());
  on('navDrawer', 'click', e => {
    if (e.target === e.currentTarget && e.clientX < e.currentTarget.getBoundingClientRect().left) closeMobileNav();
  });
  on('navDrawer', 'cancel', e => { e.preventDefault(); closeMobileNav(); });
  const dismissLibrary = e => {
    if (!e.target.closest?.('.nav-library')) setLibraryOpen(false);
  };
  document.addEventListener('pointerdown', dismissLibrary);
  document.addEventListener('focusin', dismissLibrary);
  window.matchMedia?.('(min-width: 820px)')?.addEventListener?.('change', e => {
    if (e.matches) closeMobileNav();
    else setLibraryOpen(false);
  });
  on('navDrawerClose', 'click', () => closeMobileNav());
  on('backupExportBtn', 'click', () => backupExport());
  on('backupImportBtn', 'click', () => { const f = document.getElementById('backupImportFile'); if (f) f.click(); });
  on('backupImportFile', 'change', e => { backupImport(e.target.files && e.target.files[0]); e.target.value = ''; });
}

// --- Init ---
if (location.hash && location.hash !== '#home') {
  hashDecode(location.hash);
  canonicalizeHash();
}
bindStaticHandlers();
initBackupNag();
// 공통 기준이 바뀌면(각 도구 모듈이 먼저 슬롯을 갈아끼운 뒤) 지금 화면과 서브탭 상태 점을 다시 그린다
planCtx.subscribe(() => { if (!homeMode && S().type === 'evalplan') { renderTabs(); render(); } });
planCtx.onTouched(() => {
  ['lesson', 'eval'].forEach(key => {
    const lab = [...document.querySelectorAll('#subtabBarInner .subtab')]
      .find(b => b.getAttribute('data-args') === JSON.stringify([key]))?.querySelector('.subtab-label');
    if (!lab) return;
    lab.querySelectorAll('.tab-status, .sr-only').forEach(n => n.remove());
    lab.insertAdjacentHTML('beforeend', planStatusDot(key));
  });
});
document.getElementById('themeToggle').setAttribute('aria-pressed', String(isDark));
bindSubtabArrows();
initScrollFades(document.body);
initDelegation(document.body);
renderTabs();
updateSearchVisibility();
render();
updatePanel();
export const __stdTest = { stdCardHtml, domainSectionHtml, searchResults };
// 정적 셸 동기화·불변식용(홈 모드 기준 상단 메뉴 마크업)
export const __navTest = { desktopTabsHtml };
