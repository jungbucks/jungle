import { esc, safeUrl, registerActions, clipboardWriteText, showCopied, uiToast, kubaiIcon } from './utils.js';

// 은하의 개념으로 다른 과목을 찾고, 원문·URL은 정글의 현재 자료를 쓴다.
// 교사가 따라가기 좋은 연결은 공통 태그 수보다 먼저 보여 준다.
const studyPaths = {
  '[12정03-02]': ['[9정03-03]', '[12정과03-06]', '[프그01-03]'],
  '[12정03-03]': ['[9정03-04]', '[12정과03-01]', '[12인기01-04]'],
  '[9정03-03]': ['[12정03-02]', '[12정과03-06]'],
  '[12정과03-06]': ['[9정03-03]', '[12정03-02]'],
};
const studyTools = [
  [/정렬/, ['한눈에 보는 정렬 실험실'], ['Python Tutor', 'Google Colab']],
  [/암호|정보보호|보안/, ['암호의 세계'], ['소프트웨어야 놀자', 'code.org']],
  [/피지컬|사물인터넷|센서/, [], ['마이크로비트', 'Wokwi']],
  [/기계학습|인공지능|딥러닝/, [], ['Teachable Machine', 'TensorFlow Playground']],
  [/데이터|시각화/, ['데이터 과학 학습 시리즈'], ['Orange3', 'Google Colab']],
  [/프로그램|프로그래밍|알고리즘|자료구조|디버깅|추상화|개발 절차/, ['파이썬 개념 시각화'], ['Python Tutor', 'Replit']],
  [/윤리|디지털 문화|사회 영향|진로/, ['소프트웨어와 생활 학습 시리즈'], ['커리어넷', '에듀넷']],
  [/협력|프로젝트|사례 탐구/, ['마크다운 연습장'], ['Padlet', 'Miro']],
];
const stdIndex = new Map(SUBJECTS.flatMap(s => (s.domains || []).flatMap(d =>
  d.items.map(item => [item.code, { ...item, sid:s.id, name:s.name }]))));
export function relatedFor(code) {
  const item = stdIndex.get(code);
  if (!item) return null;
  const nodes = window.STD_GRAPH?.nodes || [];
  const tags = nodes.find(n => n.id === code)?.tags || [];
  const related = [];
  const candidates = nodes.filter(n => n.type === 'std' && stdIndex.has(n.id))
    .map(n => ({ id:n.id, score:n.tags.filter(t => tags.includes(t)).length }))
    .filter(n => n.score).sort((a,b) => b.score - a.score);
  for (const id of [...(studyPaths[code] || []), ...candidates.map(n => n.id)]) {
    const other = stdIndex.get(id);
    if (other && other.sid !== item.sid && !related.some(r => r.sid === other.sid)) related.push(other);
    if (related.length === 3) break;
  }
  const [, apps, sites] = studyTools.find(([pattern]) => pattern.test(item.text + ' ' + tags.join(' ')))
    || [null, [], ['에듀넷', '소프트웨어야 놀자']];
  const catalog = [...APPSTORE_APPS, ...RECOMMENDED_SITES.flatMap(g => g.items)];
  const links = [...apps, ...sites].map(name => catalog.find(t => t.name === name)).filter(Boolean);
  return { item, tags, related, links };
}

export function relatedHtml(code) {
  const data = relatedFor(code);
  if (!data) return '';
  const { item, tags, related, links } = data;
  const jump = r => `<button type="button" data-onclick="app:relatedStd" data-code="${esc(r.code)}"><strong>${esc(r.name)} ${esc(r.code)}</strong> ${esc(r.text)}</button>`;
  const external = (url, name) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${esc(name)} <span aria-hidden="true">↗</span><span class="sr-only">새 탭에서 열기</span></a>`;
  return `<div class="study-links">
    <div class="study-heading">관련 개념 <strong>${esc(tags.join(' · ') || item.name)}</strong></div>
    ${related.length ? `<div class="study-standards">${related.map(jump).join('')}</div>` : ''}
    <div class="study-tools">
      ${external('std-map/index.html#code=' + encodeURIComponent(code), '성취기준 은하에서 보기')}
      ${links.map(t => external(safeUrl(t.url), t.name)).join('')}
      <button type="button" data-onclick="app:stdIdea" data-code="${esc(code)}">AI 수업 아이디어 만들기</button>
    </div>
  </div>`;
}

// resources.js — 수업 사이트(fav) · 추천 SW(swrec) 렌더링
// 자료실 공통 문법: ov-head 표준 헤더 + rs-sec-hd 섹션 헤더 + rs-tile 이니셜/아이콘 타일

// 카테고리 색 패밀리 — 섹션 단위 custom prop(--rs-*)으로 주입, 토큰만 사용
const RS_FAMS = [
  /* 자료실=딥그린 계열 재정리(2026-07-10): 메뉴색과 겹치는 plan(수업·평가)·accent(전역)·ovr(퇴역) 제거 */
  { base: 'var(--brand)',  soft: 'var(--brand-soft)',  dark: 'var(--brand-dark)' },
  { base: 'var(--teal)',   soft: 'var(--teal-soft)',   dark: 'var(--teal-dark)' },
  { base: 'var(--warn)',   soft: 'var(--warn-soft)',   dark: 'var(--warn-dark)' },
  { base: 'var(--book)',   soft: 'var(--book-soft)',   dark: 'var(--book-dark)' },
  { base: 'var(--danger)', soft: 'var(--danger-soft)', dark: 'var(--danger-dark)' },
];
const famAt = i => RS_FAMS[i % RS_FAMS.length];
const famProps = f => `--rs-base:${f.base};--rs-soft:${f.soft};--rs-dark:${f.dark}`;
// 데이터의 카테고리명 앞 이모지는 렌더 시 제거 (아이콘은 stroke SVG 원칙)
const catLabel = raw => raw.replace(/^[^A-Za-z0-9가-힣]+/, '');

const ICO = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  monitor: ICO('<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>'),
  laptop:  ICO('<path d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16"/>'),
  tablet:  ICO('<rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><line x1="12" x2="12.01" y1="18" y2="18"/>'),
  image:   ICO('<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>'),
  search:  ICO('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>'),
  wrench:  ICO('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>'),
  zap:     ICO('<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>'),
  pencil:  ICO('<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>'),
  video:   ICO('<path d="m22 8-6 4 6 4V8Z"/><rect width="14" height="12" x="2" y="6" rx="2" ry="2"/>'),
  grid:    ICO('<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>'),
  arrow:   ICO('<path d="M7 7h10v10"/><path d="M7 17 17 7"/>'),
};

// 페이지 표준 헤더 — 눈썹 배지 색은 data.js의 과목 accent를 그대로 사용
function rsHead(id, h2, sub) {
  const s = SUBJECTS.find(x => x.id === id) || {};
  return `<div class="ov-head">
    <span class="ov-eyebrow" style="color:${s.accent};background:${s.aLight}">${esc(s.name || '')}</span>
    <h2 class="ov-h2">${h2}</h2>
    <p class="ov-sub">${sub}</p>
  </div>`;
}

// 수업 자료의 원본 주소를 복사한다. 카드의 링크와 복사 버튼은 키보드로 따로 선택할 수 있다.
export function resourceCopy(item, compact = false) {
  if (safeUrl(item.url) === '#') return '';
  return `<button class="rs-copy${compact ? ' rs-copy-icon' : ''}" type="button" data-onclick="rs:copyLink" data-url="${safeUrl(item.url)}"
    title="주소 복사" aria-label="${esc(item.name)} 주소 복사">${kubaiIcon('copy')}<span>주소 복사</span></button>`;
}

// ── 수업 사이트 ──────────────────────────────────────
let siteQuery = '';
let siteCategory = null;
const normalizeSite = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
function matchesSite(site, category, query) {
  const text = normalizeSite(site.name + ' ' + site.desc + ' ' + catLabel(category));
  return query.trim().split(/\s+/).filter(Boolean).every(word => text.includes(normalizeSite(word)));
}
function filterSites(query, category) {
  return RECOMMENDED_SITES.map((cat,i) => ({...cat,index:i,items:cat.items.filter(site => (category === null || category === i) && matchesSite(site,cat.category,query))})).filter(cat=>cat.items.length);
}
function updateSiteResults() {
  const results=document.getElementById('siteResults');
  if (!results) return;
  results.innerHTML=siteResultsHtml();
  document.querySelectorAll('[data-onclick="rs:category"]').forEach(btn=>{
    const active=btn.dataset.category === String(siteCategory);
    btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',String(active));
  });
  document.getElementById('siteResultCount').textContent=filterSites(siteQuery,siteCategory).reduce((sum,cat)=>sum+cat.items.length,0)+'개 사이트';
}
function renderFav() {
  const chip=(label,value) => `<button type="button" class="rs-chip${siteCategory===value?' active':''}" data-onclick="rs:category" data-category="${value}" aria-pressed="${siteCategory===value}">${esc(label)}</button>`;
  const chips=chip('전체',null)+RECOMMENDED_SITES.map((cat,i)=>chip(catLabel(cat.category),i)).join('');
  const count=filterSites(siteQuery,siteCategory).reduce((sum,cat)=>sum+cat.items.length,0);
  return `<div class="fav-wrap">
    ${rsHead('fav','추천 사이트 모음','사이트를 열거나 주소를 복사해 수업 자료에 붙여넣으세요.')}
    <div class="rs-search"><label for="siteSearch">사이트 검색</label><div class="rs-search-row"><input id="siteSearch" type="search" value="${esc(siteQuery)}" placeholder="이름, 주제, 분류" data-oninput="rs:search"><button type="button" class="rs-chip" data-onclick="rs:reset">초기화</button></div></div>
    <div class="rs-chips" role="group" aria-label="사이트 분류">${chips}</div>
    <p id="siteResultCount" class="rs-result-count" role="status">${count}개 사이트</p>
    <div id="siteResults">${siteResultsHtml()}</div></div>`;
}
function siteResultsHtml() {
  const cats = filterSites(siteQuery,siteCategory).map(cat => {
    const i=cat.index;
    const f = famAt(i);
    const cards = cat.items.map(site => `
      <div class="site-entry"><a class="fav-card site-card" href="${safeUrl(site.url)}" target="_blank" rel="noopener noreferrer">
        <span class="fav-card-body">
          <span class="fav-card-top">
            <span class="site-card-heading"><span class="rs-tile" aria-hidden="true">${esc([...site.name.trim()][0])}</span><span class="fav-card-name">${esc(site.name)}</span></span>
            <span class="fav-visit">${ICONS.arrow}<span class="sr-only">새 탭에서 열기</span></span>
          </span>
          <span class="fav-card-desc">${esc(site.desc)}</span>
        </span>
      </a>${resourceCopy(site, true)}</div>`).join('');
    return `<section class="fav-category" id="favSec${i}" style="${famProps(f)}">
      <div class="rs-sec-hd">
        <span class="rs-sec-title">${esc(catLabel(cat.category))}</span>
        <span class="rs-sec-cnt">${cat.items.length}</span>
      </div>
      <div class="fav-grid">${cards}</div>
    </section>`;
  }).join('');

  return cats || '<div class="rs-empty">조건에 맞는 사이트가 없습니다. 검색어를 줄이거나 전체 분류를 선택해 보세요.</div>';
}

// 자료실에서만 쓰는 필터. 카드를 숨기므로 이미 로드한 앱 썸네일과 입력 초점이 유지된다.
export function catalogControls(id, label, placeholder, count, chips = '') {
  return `<div class="rs-search"><label for="${id}">${label} 검색</label>
    <div class="rs-search-row"><input id="${id}" type="search" placeholder="${placeholder}" data-oninput="rs:filter">
    <button type="button" class="rs-chip" data-onclick="rs:clear">초기화</button></div>
    </div>${chips}
    <p class="rs-result-count" role="status">${label} ${count}개</p>
    <p class="rs-empty" hidden>조건에 맞는 자료가 없습니다. 검색어를 줄이거나 초기화해 보세요.</p>`;
}

function updateCatalog(root, os) {
  const input = root.querySelector('input[type="search"]');
  const words = input.value.trim().split(/\s+/).filter(Boolean).map(normalizeSite);
  if (os !== undefined) root.dataset.osFilter = os || '';
  const active = root.dataset.osFilter || '';
  root.querySelectorAll('[data-onclick="rs:os"]').forEach(btn => {
    const selected = btn.dataset.filter === active;
    btn.classList.toggle('active', selected);
    btn.setAttribute('aria-pressed', String(selected));
  });
  let count = 0;
  root.querySelectorAll('[data-words]').forEach(card => {
    const text = normalizeSite(card.dataset.words);
    card.hidden = !!(active && card.closest('[data-os]')?.dataset.os !== active) || !words.every(word => text.includes(word));
    if (!card.hidden) count++;
  });
  root.querySelectorAll('[data-os]').forEach(group => {
    const n = group.querySelectorAll('[data-words]:not([hidden])').length;
    group.querySelector('.rs-sec-cnt').textContent = n;
    group.hidden = !n;
  });
  root.querySelector('.rs-result-count').textContent = root.dataset.catalog + ' ' + count + '개';
  root.querySelector('.rs-empty').hidden = !!count;
  const add = root.querySelector('.astore-add-card');
  if (add) add.hidden = words.length > 0;
}

// ── 추천 SW(swrec) ────────────────────────────────────────
const SW_CAT_ICON = {
  '이미지': 'image', '이미지 뷰어': 'image', '검색': 'search', '유틸리티': 'wrench',
  '생산성': 'zap', '필기': 'pencil', '영상편집': 'video',
};
const OS_SECTIONS = [
  { key: 'windows', label: 'Windows', icon: 'monitor' },
  { key: 'mac',     label: 'Mac',     icon: 'laptop' },
  { key: 'ipad',    label: 'iPad',    icon: 'tablet' },
];

function renderSWRec() {
  const s = SUBJECTS.find(x => x.id === 'swrec') || {};
  const fam = `--rs-base:${s.accent};--rs-soft:${s.aLight};--rs-dark:${s.aDark}`;

  const chips = [`<button type="button" class="rs-chip active" aria-pressed="true" data-filter="" data-onclick="rs:os" data-args="[null]">전체</button>`]
    .concat(OS_SECTIONS.map(os =>
      `<button type="button" class="rs-chip" aria-pressed="false" data-filter="${os.key}" data-onclick="rs:os" data-args="${esc(JSON.stringify([os.key]))}">${os.label}</button>`
    )).join('');

  const sections = OS_SECTIONS.map(os => {
    const items = SW_DATA[os.key] || [];
    if (!items.length) return '';
    const cards = items.map(sw => {
      const freeBadge = sw.free
        ? `<span class="sw-badge sw-badge-free">무료</span>`
        : `<span class="sw-badge sw-badge-paid">유료</span>`;
      const urlBtn  = sw.url     ? `<a class="sw-btn" aria-label="${esc(sw.name)} 공식 사이트 (새 탭)" href="${safeUrl(sw.url)}" target="_blank" rel="noopener noreferrer">공식 사이트</a>` : '';
      const blogBtn = sw.blogUrl ? `<a class="sw-btn sw-btn-blog" href="${safeUrl(sw.blogUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.pencil} 직접 써본 후기</a>` : '';
      const btns = (urlBtn || blogBtn) ? `<div class="sw-card-btns">${urlBtn}${blogBtn}</div>` : '';
      return `<div class="fav-card sw-card" data-words="${esc([sw.name, sw.desc, sw.category, os.label, sw.free ? '무료' : '유료'].join(' '))}">
        <span class="fav-card-body">
          <span class="sw-card-top">
            <span class="sw-card-heading"><span class="rs-tile">${ICONS[SW_CAT_ICON[sw.category] || 'grid']}</span><span class="sw-card-name">${esc(sw.name)}</span></span>
          </span>
          <span class="sw-badges"><span class="sw-badge sw-badge-cat">${esc(sw.category)}</span>${freeBadge}</span>
          <span class="fav-card-desc">${esc(sw.desc)}</span>
          ${btns}
        </span>
      </div>`;
    }).join('');
    return `<section class="fav-category" data-os="${os.key}" style="${fam}">
      <div class="rs-sec-hd">
        ${ICONS[os.icon]}
        <span class="rs-sec-title">${os.label}</span>
        <span class="rs-sec-cnt">${items.length}</span>
      </div>
      <div class="fav-grid sw-grid">${cards}</div>
    </section>`;
  }).join('');

  const filters = `<div class="rs-chips" role="group" aria-label="사용 기기">${chips}</div>`;
  const count = OS_SECTIONS.reduce((n,os) => n + (SW_DATA[os.key]?.length || 0), 0);
  return `<div class="fav-wrap" data-catalog="소프트웨어">
    ${rsHead('swrec', '추천 소프트웨어', '사용하는 기기를 선택하고 수업이나 업무에 필요한 프로그램을 찾아보세요.')}
    ${catalogControls('softwareSearch', '소프트웨어', '이름, 용도, 무료·유료', count, filters)}
    ${sections}</div>`;
}

registerActions('click', {
  'rs:category': (el) => {siteCategory=el.dataset.category==='null'?null:Number(el.dataset.category);updateSiteResults();},
  'rs:reset': () => {siteQuery='';siteCategory=null;const input=document.getElementById('siteSearch');input.value='';updateSiteResults();input.focus();},
  'rs:os': (el, e, key) => updateCatalog(el.closest('[data-catalog]'), key),
  'rs:clear': el => {
    const root = el.closest('[data-catalog]');
    const input = root.querySelector('input[type="search"]');
    input.value = '';
    updateCatalog(root, null);
    input.focus();
  },
  'rs:copyLink': async el => {
    const url = el.dataset.url;
    if (safeUrl(url) !== '#' && await clipboardWriteText(url)) showCopied(el);
    else uiToast('주소를 복사하지 못했습니다. 링크 메뉴에서 주소 복사를 선택하세요.', { isErr:true });
  },
});

export { renderFav, renderSWRec };

registerActions('input', {'rs:filter': el => updateCatalog(el.closest('[data-catalog]')), 'rs:search': el => {siteQuery=el.value;updateSiteResults();}});
export const __rsTest = {matchesSite,filterSites};
