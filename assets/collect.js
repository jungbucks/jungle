import { esc, clipboardWriteText, loadState, saveState, registerActions, uiToast, showCopied, downloadStandards } from './utils.js';

// --- 담은 성취기준 (수집 패널) — app.js에서 분리 (2026-07-08 F2) ---
// collected는 export let 라이브 바인딩: app.js 렌더가 최신 값을 읽는다. 재할당은 이 모듈 안에서만.
// 저장 키: jungle_collected (2026-10 이전엔 접두어 없는 'collected' — 처음 읽을 때 옮기고 지운다)
export let collected = loadCollected();
let panelOpen = false;

function loadCollected() {
  try {
    const legacy = localStorage.getItem('collected');
    if (legacy !== null) {
      if (localStorage.getItem('jungle_collected') === null) localStorage.setItem('jungle_collected', legacy);
      localStorage.removeItem('collected');
    }
  } catch (e) {}
  const list = loadState('jungle_collected', []);
  return Array.isArray(list) ? list : [];
}

function saveCollected() {
  saveState('jungle_collected', collected);
}

function onCheck(chk) {
  const { code, text, sid } = chk.dataset;
  if (!chk.checked) return removeItem(code);
  if (collected.some(c => c.code === code)) return;
  collected.push({ code, text, sid });
  saveCollected(); updatePanel();
  uiToast('성취기준을 담았습니다.', {duration:1400});
  // 새로 담을 때만 두 줄을 쓴다. 화면 전환·저장 목록 복구·선택 해제 시에는 정지한다.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('#fab .ki-line').forEach((line, i) => {
      line.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
        { duration: 170, delay: i * 80, easing: 'ease-out', fill: 'backwards' });
    });
  }
}

function removeItem(code) {
  collected = collected.filter(c => c.code !== code);
  const chk = document.querySelector(`.card-chk[data-code="${CSS.escape(code)}"]`);
  if (chk) chk.checked = false;
  saveCollected(); updatePanel();
}

export function clearCollect() {
  collected = [];
  document.querySelectorAll('.card-chk').forEach(c => c.checked = false);
  saveCollected(); updatePanel();
}

export async function copyAll(items = collected, btn = document.getElementById('copyAllBtn')) {
  if (!items.length) return;
  const text = items.map(c => c.code + ' ' + c.text).join('\n');
  if (!await clipboardWriteText(text)) { uiToast('복사하지 못했습니다. 다시 시도하거나 담은 항목을 파일로 저장하세요.', { isErr: true }); return; }
  showCopied(btn);
}

export function togglePanel() {
  if (!collected.length) { uiToast('성취기준의 체크박스를 눌러 담아 보세요.'); return; }
  panelOpen = !panelOpen;
  const panel = document.getElementById('collectPanel');
  panel.classList.toggle('open', panelOpen);
  panel.setAttribute('aria-hidden', !panelOpen);
  document.getElementById('fab').setAttribute('aria-expanded', panelOpen);
}

// 열려 있으면 닫고 true (app.js Escape 핸들러용)
export function closePanel() {
  if (!panelOpen) return false;
  togglePanel();
  return true;
}

export function updatePanel() {
  const n = collected.length;
  document.getElementById('fabCnt').textContent = n;
  document.getElementById('panelCnt').textContent = n;
  const fab = document.getElementById('fab');
  // index.html의 hidden은 JS 로드 전 깜빡임 방지용. 0개면 .empty(작은 회색)로 두고,
  // 성취기준과 무관한 화면에서 0개일 때만 CSS(body:not(.std-view))가 감춘다.
  fab.hidden = false;
  fab.classList.add('on');
  fab.classList.toggle('empty', n === 0);
  const dlBtn = document.getElementById('downloadCollectedBtn');
  if (dlBtn) dlBtn.disabled = n === 0;
  if (n === 0) panelOpen = false;
  const panel = document.getElementById('collectPanel');
  panel.classList.toggle('open', panelOpen);
  panel.setAttribute('aria-hidden', String(!panelOpen));
  document.getElementById('fab').setAttribute('aria-expanded', String(panelOpen));
  const body = document.getElementById('panelBody');
  if (!n) {
    body.innerHTML = '<div style="text-align:center;padding:24px;color:var(--g600);font-size:14px">담은 성취기준이 없습니다.</div>';
    return;
  }
  const ids = [...new Set(collected.map(c => c.sid))];
  body.innerHTML = ids.map(sid => {
    const group = collected.filter(c => c.sid === sid);
    const subject = SUBJECTS.find(s => s.id === sid);
    const action = (key, label) => `<button type="button" data-onclick="app:collectedTool" data-sid="${esc(sid)}" data-tool="${key}">${label}</button>`;
    return `<section class="collect-subject">
      <div class="collect-heading"><strong>${esc(subject?.name || '기타')} · ${group.length}개</strong>
      <button type="button" data-onclick="collect:copySubject" data-sid="${esc(sid)}" aria-label="${esc(subject?.name || '기타')} 성취기준 복사">이 과목 복사</button></div>
      <div class="collect-tools">${action('lesson', '수업계획 시작')}${action('rubric', '수행평가 설계')}${action('idea', 'AI 수업 아이디어')}</div>
      ${group.map(c => `<div class="p-item">
        <span class="p-item-code" style="background:${subject?.aLight || 'var(--brand-soft)'};color:${subject?.accent || 'var(--brand)'}">${esc(c.code)}</span>
        <span class="p-item-text">${esc(c.text)}</span>
        <button class="p-item-rm" data-rm="${esc(c.code)}" aria-label="${esc(c.code)} 삭제">×</button>
      </div>`).join('')}
    </section>`;
  }).join('');
}

export function downloadCollected() {
  if (!collected.length) return;
  const lines = [];
  SUBJECTS.filter(s => !['overview', 'evalplan'].includes(s.type)).forEach(subj => {
    const items = collected.filter(c => c.sid === subj.id);
    if (!items.length) return;
    if (lines.length) lines.push('');
    lines.push(`[${subj.name}]`);
    items.forEach(it => lines.push(`${it.code} ${it.text}`));
  });
  downloadStandards(lines.join('\n'), '담은_성취기준.txt', document.getElementById('downloadCollectedBtn'));
}

// 패널 내부 삭제 버튼 (동적 항목 — 자체 위임. 모듈은 defer 실행이라 DOM 존재 보장)
document.getElementById('panelBody').addEventListener('click', e => {
  const btn = e.target.closest('.p-item-rm');
  if (btn) removeItem(btn.dataset.rm);
});

// 성취기준 카드 체크박스 (기존 마크업의 data-onchange="app:check" 이름 유지)
registerActions('click', {
  'collect:copySubject': el => copyAll(collected.filter(c => c.sid === el.dataset.sid), el),
});
registerActions('change', {
  'app:check': function(el) { onCheck(el); },
});
