import { esc, clipboardWriteText, registerActions, uiConfirm, showCopied, uiToast, announce } from './utils.js';

let hsGrid = { '1-1':[], '1-2':[], '2-1':[], '2-2':[], '3-1':[], '3-2':[] };
let hsDragId = null;
let hsMobSelId = null;

// 2022 개정: 선택 과목 기본 4학점, 1학점 범위에서 증감(3~5). 배치 카드마다 학점을 따로 가진다.
const CREDIT_CHOICES = [3, 4, 5];
function entryCredit(entry, s) {
  const c = +(entry && entry.credit);
  return CREDIT_CHOICES.includes(c) ? c : s.credit; // credit이 없던 옛 형태({id,mode}·문자열 id)는 과목 기본값
}
// 같은 학년 두 학기에 같은 과목 = 분반(집중이수) 1과목 → 학점은 한 번만 센다
function hsTotals() {
  const pairs = hsSameYearPairs();
  const counted = new Set();
  let total = 0; const yc = {1:0, 2:0, 3:0};
  HS_SEMS.forEach(sem => {
    (hsGrid[sem.key]||[]).forEach(entry => {
      const id = entry.id || entry;
      const s = HS_SUBJECTS.find(x => x.id === id);
      if (!s) return;
      const pKey = `${sem.yr}_${id}`;
      if (pairs.has(id) && pairs.get(id).has(sem.yr)) {
        if (counted.has(pKey)) return;
        counted.add(pKey);
      }
      const c = entryCredit(entry, s);
      total += c; yc[sem.yr] += c;
    });
  });
  return { total, yc };
}

function hsGridCells() {
  const pairs = hsSameYearPairs();
  const selected = HS_SUBJECTS.find(s => s.id === hsMobSelId);
  return HS_SEMS.map(sem => {
    const cards = hsGrid[sem.key].map((entry, idx) => {
      const id = entry.id || entry;
      const s = HS_SUBJECTS.find(x => x.id === id);
      if (!s) return '';
      const mode = entry.mode || 'solo';
      const args = esc(JSON.stringify([sem.key, idx]));
      const label = esc(sem.label + ' ' + s.name);
      const split = pairs.get(id)?.has(sem.yr);
      return `<div class="sim-placed-card">
        <div class="sim-placed-row">
          <span class="sim-placed-name">${esc(s.name)}</span>
          <button type="button" class="sim-rm-btn" data-onclick="sim:remove" data-args="${args}" aria-label="${label} 제거">×</button>
        </div>
        <select class="sim-credit-select" data-onchange="sim:credit" data-args="${args}" aria-label="${label} 학점">
          ${CREDIT_CHOICES.map(c => `<option value="${c}"${entryCredit(entry, s) === c ? ' selected' : ''}>${c}학점</option>`).join('')}
        </select>
        <select class="sim-mode-select" data-onchange="sim:mode" data-args="${args}" aria-label="${label} 운영 방식">
          <option value="solo"${mode==='solo'?' selected':''}>단독</option>
          <option value="A"${mode==='A'?' selected':''}>집중이수 A반</option>
          <option value="B"${mode==='B'?' selected':''}>집중이수 B반</option>
        </select>
        ${split ? '<span class="sim-split-label">분반 운영 · 학점 공유</span>' : ''}
      </div>`;
    }).join('');
    const what = selected ? esc(selected.name) : '과목';
    return `<section class="sim-dropzone" data-sem="${sem.key}" aria-labelledby="sem-${sem.key}"
      data-ondragover="sim:over" data-ondragleave="sim:leave" data-ondrop="sim:drop">
      <h3 id="sem-${sem.key}">${sem.label}</h3>
      ${cards}
      <button type="button" class="sim-add" data-onclick="sim:mobDrop" data-args="${esc(JSON.stringify([sem.key]))}"
        aria-label="${sem.label} ${what} 추가"${selected ? '' : ' aria-haspopup="dialog"'}><span aria-hidden="true">＋</span>${what} 추가</button>
    </section>`;
  }).join('');
}

function renderSimSummary() {
  const { total, yc } = hsTotals();
  return `<div class="sim-summary">
    <span class="sim-sum-total">총 ${total}학점</span>
    ${[1,2,3].map(yr => `<span class="sim-sum-yr">${yr}학년 <strong>${yc[yr]}학점</strong></span>`).join('')}
    <div class="sim-sum-actions">
      <button type="button" class="pbtn sec" data-onclick="sim:reset"${total ? '' : ' disabled'}>초기화</button>
      <button type="button" class="pbtn pri" data-onclick="sim:copy"${total ? '' : ' disabled'}>편성표 복사</button>
    </div>
  </div>`;
}

function subjectChoices(picking = false) {
  return HS_SUBJECTS.map(s => {
    const attr = picking ? 'data-onclick="sim:pick"' :
      `id="sp_${s.id}" draggable="true" aria-pressed="${hsMobSelId === s.id}" data-ondragstart="sim:dragStart" data-ondragend="sim:dragEnd" data-onclick="sim:select"`;
    return `<button type="button" class="sim-pal-card" ${attr} data-args="${esc(JSON.stringify([s.id]))}">
      <span class="sim-pal-name">${esc(s.name)}</span>
      <span class="sim-pal-meta">${esc(s.type)} · ${s.credit}학점${s.type === '전문교과' ? '*' : ''}</span>
    </button>`;
  }).join('');
}

function renderSimulator() {
  return `<div class="sim-wrap">
    <div class="ov-head">
      <span class="ov-eyebrow">고교학점제</span>
      <h2 class="ov-h2">고교학점제 시뮬레이터</h2>
      <p class="ov-sub">과목을 고른 뒤 학기에 추가하거나 원하는 학기로 끌어 놓으세요. 학년별 학점을 합산해 편성표로 복사할 수 있습니다.</p>
    </div>
    <div class="sim-palette">
      <div class="sim-choices" role="group" aria-label="편성할 과목">${subjectChoices()}</div>
      <p class="sim-credit-note">선택 과목은 기본 4학점이며 3~5학점으로 조정할 수 있습니다. <span>* 프로그래밍 등 전문교과의 학점은 시·도 교육감이 정합니다.</span></p>
    </div>
    <div id="simSummary">${renderSimSummary()}</div>
    <div id="simBody" class="sim-board">${hsGridCells()}</div>
    <p class="sim-credit-note">같은 학년의 두 학기에 같은 과목을 넣으면 분반으로 보고 한 번만 합산합니다. 편성안은 새로고침하면 사라지니 완성한 표를 복사해 두세요.</p>
    <dialog id="simPicker" aria-labelledby="simPickerTitle">
      <div class="sim-placed-row"><h3 id="simPickerTitle"></h3>
        <button type="button" class="sim-rm-btn" aria-label="과목 선택 닫기" data-onclick="sim:close">×</button>
      </div>
      <div class="sim-choices">${subjectChoices(true)}</div>
    </dialog>
  </div>`;
}

function hsSameYearPairs() {  
  // Map<subjectId, Set<year>> — 동일 학년 양 학기에 모두 배치된 경우  
  const m = new Map();  
  [[1,'1-1','1-2'],[2,'2-1','2-2'],[3,'3-1','3-2']].forEach(([yr,s1,s2]) => {    
    const ids1 = new Set((hsGrid[s1]||[]).map(e => e.id||e));    
    const ids2 = new Set((hsGrid[s2]||[]).map(e => e.id||e));    
    ids1.forEach(id => {      
      if (ids2.has(id)) {        
        if (!m.has(id)) m.set(id, new Set());        
        m.get(id).add(yr);      
      }    
    });  
  });  
  return m;
}

function hsSetMode(sem, idx, mode) {  
  if (hsGrid[sem] && hsGrid[sem][idx]) {    
    hsGrid[sem][idx].mode = mode;    
    hsRefresh();  
  }
}

// 분반 짝(같은 학년 다른 학기의 같은 과목)은 한 과목이라 학점도 함께 바꾼다
function hsSetCredit(sem, idx, credit) {
  const c = +credit;
  if (!hsGrid[sem] || hsGrid[sem][idx] == null || !CREDIT_CHOICES.includes(c)) return;
  const toObj = (list, i) => { if (typeof list[i] !== 'object') list[i] = { id: list[i], mode: 'solo' }; return list[i]; };
  const entry = toObj(hsGrid[sem], idx);
  entry.credit = c;
  const [yr, half] = sem.split('-');
  const partner = hsGrid[yr + '-' + (half === '1' ? '2' : '1')] || [];
  partner.forEach((e, i) => { if ((e.id || e) === entry.id) toObj(partner, i).credit = c; });
  hsRefresh();
}

function hsRefresh(focusSem) {
  const body = document.getElementById('simBody');
  if (!body) return;
  const active = document.activeElement;
  const selects = [...body.querySelectorAll('select')];
  const index = selects.indexOf(active);
  body.innerHTML = hsGridCells();
  const sum = document.getElementById('simSummary');
  if (sum) sum.innerHTML = renderSimSummary();
  if (focusSem) body.querySelector('[data-sem="' + focusSem + '"] .sim-add')?.focus();
  else if (index >= 0) body.querySelectorAll('select')[index]?.focus({ preventScroll:true });
}

// 같은 학년의 분반을 뒤늦게 추가해도 먼저 편성한 학기의 조정 학점을 따른다.
function hsPlace(sem, id) {
  const s = HS_SUBJECTS.find(x => x.id === id);
  if (!s || !HS_SEMS.some(t => t.key === sem)) return;
  const [year, term] = sem.split('-');
  const partner = hsGrid[year + '-' + (term === '1' ? '2' : '1')].find(e => (e.id || e) === id);
  hsGrid[sem].push({ id, mode:'solo', credit:entryCredit(partner, s) });
}

function setSelection(id) {
  if (hsMobSelId) document.getElementById('sp_' + hsMobSelId)?.setAttribute('aria-pressed', 'false');
  hsMobSelId = id;
  if (id) document.getElementById('sp_' + id)?.setAttribute('aria-pressed', 'true');
}

function placeAndRefresh(sem, id) {
  hsPlace(sem, id);
  setSelection(null);
  hsRefresh(sem);
  announce(HS_SEMS.find(t => t.key === sem).label + '에 ' + HS_SUBJECTS.find(s => s.id === id).name + ' 추가. 총 ' + hsTotals().total + '학점');
}

function hsDragStart(el, e) {
  hsDragId = el.id.replace(/^sp_/, '');
  e.dataTransfer.effectAllowed = 'copy';
  e.dataTransfer.setDragImage(el, e.offsetX || 0, e.offsetY || 0);
  el.classList.add('dragging');
}

function hsDragEnd(el) {
  el.classList.remove('dragging');
  hsDragId = null;
}

function hsDragOver(e, el) {  
  e.preventDefault();  
  e.dataTransfer.dropEffect = 'copy';  
  if (hsDragId) el.classList.add('drag-over');
}

function hsDragLeave(el) {
  el.classList.remove('drag-over');
}

function hsDrop(e, el) {
  e.preventDefault();
  hsDragLeave(el);
  if (hsDragId && el.dataset.sem) placeAndRefresh(el.dataset.sem, hsDragId);
  hsDragId = null;
}

function hsMobSelect(id) {
  setSelection(hsMobSelId === id ? null : id);
  hsRefresh();
  announce(hsMobSelId ? '추가할 학기를 선택하세요.' : '과목 선택 해제');
}

function hsMobDrop(sem) {
  if (hsMobSelId) return placeAndRefresh(sem, hsMobSelId);
  const picker = document.getElementById('simPicker');
  picker.dataset.sem = sem;
  document.getElementById('simPickerTitle').textContent = HS_SEMS.find(t => t.key === sem).label + ' 과목 추가';
  picker.showModal();
}

function hsRemove(sem, idx) {
  hsGrid[sem].splice(idx, 1);
  hsRefresh(sem);
  announce('과목 제거. 총 ' + hsTotals().total + '학점');
}

async function hsReset() {
  if (!await uiConfirm('편성한 과목을 모두 지울까요?', { okLabel:'초기화' })) return;
  Object.keys(hsGrid).forEach(k => hsGrid[k] = []);
  setSelection(null);
  hsRefresh();
  document.querySelector('.sim-pal-card')?.focus();
  announce('편성표를 초기화했습니다.');
}

function hsCopyText() {
  const lines = [];
  HS_SEMS.forEach(sem => {
    (hsGrid[sem.key]||[]).forEach(entry => {
      const id = entry.id || entry;
      const mode = entry.mode || 'solo';
      const s = HS_SUBJECTS.find(x => x.id === id);
      if (!s) return;
      const modeLabel = mode === 'A' ? ' A반' : mode === 'B' ? ' B반' : '';
      lines.push(`[${sem.label}] ${s.name}${modeLabel}(${entryCredit(entry, s)}학점)`);
    });
  });
  const { total, yc } = hsTotals();
  if (lines.length) lines.push('');
  lines.push(`총 ${total}학점 (1학년 ${yc[1]} · 2학년 ${yc[2]} · 3학년 ${yc[3]})`);
  return lines.join('\n');
}

async function hsCopy(btn) {
  if (await clipboardWriteText(hsCopyText())) showCopied(btn);
  else uiToast('표를 복사하지 못했습니다. 브라우저에서 클립보드 권한을 확인하세요.', { isErr:true });
}

export { renderSimulator };
// 테스트 전용: 편성 상태 주입 + 합계·복사 텍스트 (tools/test.mjs)
export const __simTest = { setGrid(g) { Object.keys(hsGrid).forEach(k => hsGrid[k] = (g[k] || []).slice()); }, hsTotals, hsCopyText, hsSetCredit, hsPlace, grid: () => hsGrid };

// ── 이벤트 위임 등록 (인라인 핸들러 대체 — 드래그 이벤트 포함) ──
registerActions('click', {
  'sim:pick': (el, e, id) => {
    const dialog = el.closest('dialog');
    dialog.close();
    placeAndRefresh(dialog.dataset.sem, id);
  },
  'sim:close': el => el.closest('dialog').close(),
  'sim:remove':   function(el, e, sem, idx) { e.stopPropagation(); hsRemove(sem, idx); },
  'sim:mobDrop':  function(el, e, sem) { hsMobDrop(sem); },
  'sim:select':   function(el, e, id) { hsMobSelect(id); },
  'sim:reset':    function() { hsReset(); },
  'sim:copy':     function(el) { hsCopy(el); },
});
registerActions('change', {
  'sim:mode': function(el, e, sem, idx) { hsSetMode(sem, idx, el.value); },
  'sim:credit': function(el, e, sem, idx) {
    hsSetCredit(sem, idx, el.value);
    announce('총 ' + hsTotals().total + '학점');
  },
});
registerActions('dragstart', { 'sim:dragStart': function(el, e) { hsDragStart(el, e); } });
registerActions('dragend',   { 'sim:dragEnd':   function(el) { hsDragEnd(el); } });
registerActions('dragover',  { 'sim:over':      function(el, e) { hsDragOver(e, el); } });
registerActions('dragleave', { 'sim:leave':     function(el) { hsDragLeave(el); } });
registerActions('drop',      { 'sim:drop':      function(el, e) { hsDrop(e, el); } });
