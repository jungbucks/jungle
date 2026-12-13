// --- Shared Utilities (ES Module) ---

export function esc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

// index.html의 Kubai Line Duo 도형을 공유한다. 접근 가능한 이름은 버튼의 글자/aria-label이 맡는다.
export function kubaiIcon(name) {
  const shape = name === 'file-down'
    ? '<use href="#ki-file"/><use class="ki-soft ki-arrow" href="#ki-arrow"/>'
    : `<use href="#ki-${esc(name)}"/>`;
  return `<svg class="ki" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`;
}

// CSV/TSV의 사용자 텍스트: 셀 경계를 제거하고 수식 시작 문자는 텍스트로 표시한다.
export function spreadsheetText(value) {
  const s = String(value ?? '').replace(/[\t\r\n]/g, ' ');
  return /^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(s) ? "'" + s : s;
}

export function safeUrl(url) {
  return (typeof url === 'string' && /^https?:\/\//i.test(url)) ? esc(url) : '#';
}

export function hi(s, q) {
  if (!q) return esc(s);
  const r = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'), 'gi');
  return esc(s).replace(r, m => `<mark>${m}</mark>`);
}

// 받침에 따라 조사를 고른다: particle('파이썬','은/는') → '은', josa('AI','은/는') → 'AI는'
// pair = '받침 있을 때/없을 때' (은/는·이/가·을/를·과/와·으로/로). 끝 글자가 한글이 아니면 읽는 소리로 판단한다.
export function particle(word, pair) {
  const [withB, withoutB] = pair.split('/');
  const ch = String(word).trim().replace(/["'”’)\]]+$/, '').slice(-1);
  const code = ch.charCodeAt(0);
  let jong = -1; // -1: 받침 없음, 0: 받침 있음(ㄹ 아님), 8: ㄹ 받침
  if (code >= 0xAC00 && code <= 0xD7A3) { const j = (code - 0xAC00) % 28; jong = j === 0 ? -1 : j === 8 ? 8 : 0; }
  else if (/[0-9]/.test(ch)) jong = '178'.includes(ch) ? 8 : '036'.includes(ch) ? 0 : -1;   // 일·칠·팔(ㄹ) / 영·삼·육 / 이·사·오·구
  else if (/[a-z]/i.test(ch)) jong = 'lr'.includes(ch.toLowerCase()) ? 8 : 'mn'.includes(ch.toLowerCase()) ? 0 : -1; // 엘·알(ㄹ) / 엠·엔
  if (pair === '으로/로') return jong === 0 ? withB : withoutB; // ㄹ 받침은 '로'
  return jong === -1 ? withoutB : withB;
}
export function josa(word, pair) { return String(word) + particle(word, pair); }

export function cid(code) { return code.replace(/[\[\]-]/g,'_'); }

export function announce(msg) {
  const r = document.getElementById('liveRegion');
  if (!r) return;
  r.textContent = '';
  requestAnimationFrame(() => { r.textContent = msg; });
}

// 공용 토스트 (chasiToast 승격 — 백로그 'alert/confirm 대체' 1단계).
// opts: { isErr, actionLabel, onAction, duration } — actionLabel이 있으면 '되돌리기' 등 액션 버튼 표시.
// 주의: alert 대체 전용(비차단). confirm 대체는 비동기 전환이 필요한 별도 단계 — CLAUDE.md 백로그 참조.
let _uiToastEl = null;
export function uiToast(msg, opts = {}) {
  if (_uiToastEl) { _uiToastEl.remove(); _uiToastEl = null; }
  const t = document.createElement('div');
  t.className = 'ui-toast' + (opts.isErr ? ' err' : '');
  t.setAttribute('role', 'status');
  const span = document.createElement('span');
  span.textContent = msg;
  t.appendChild(span);
  if (opts.actionLabel && opts.onAction) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ui-toast-action';
    b.textContent = opts.actionLabel;
    b.addEventListener('click', () => {
      t.remove();
      if (_uiToastEl === t) _uiToastEl = null;
      opts.onAction();
    });
    t.appendChild(b);
  }
  document.body.appendChild(t);
  _uiToastEl = t;
  const dur = opts.duration || (opts.actionLabel ? 6000 : 2800);
  setTimeout(() => { t.remove(); if (_uiToastEl === t) _uiToastEl = null; }, dur);
}

// 공용 컨펌 (native confirm 대체 — 백로그 'alert/confirm 대체' 2단계).
// Promise<boolean> 반환: 호출부는 `if (!(await uiConfirm('...'))) return;` 패턴으로 전환한다.
// 위임 핸들러(registerActions)는 async 함수를 그대로 받는다(반환 Promise는 무시됨) — 안전.
let _confirmEl = null;
export function uiConfirm(msg, opts = {}) {
  return new Promise(resolve => {
    if (_confirmEl) { _confirmEl.remove(); _confirmEl = null; } // 중첩 호출 방어
    const overlay = document.createElement('div');
    overlay.className = 'ui-confirm-overlay';
    const box = document.createElement('div');
    box.className = 'ui-confirm';
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-modal', 'true');
    const p = document.createElement('p');
    p.className = 'ui-confirm-msg';
    p.textContent = msg;
    const row = document.createElement('div');
    row.className = 'ui-confirm-btns';
    const done = val => {
      releaseFocus(overlay);
      overlay.remove();
      if (_confirmEl === overlay) _confirmEl = null;
      resolve(val);
    };
    const mk = (label, cls, val) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pbtn ' + cls;
      b.textContent = label;
      b.addEventListener('click', () => done(val));
      return b;
    };
    row.appendChild(mk(opts.cancelLabel || '취소', 'sec', false));
    row.appendChild(mk(opts.okLabel || '확인', 'pri', true));
    box.appendChild(p);
    box.appendChild(row);
    overlay.appendChild(box);
    overlay.addEventListener('click', e => { if (e.target === overlay) done(false); });
    // Escape는 여기서 소비 — app.js의 문서 레벨 Escape 핸들러(모바일 드로어 등)로 전파 금지
    overlay.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } });
    document.body.appendChild(overlay);
    _confirmEl = overlay;
    trapFocus(overlay); // 첫 포커스 = 취소 버튼 (파괴적 동작의 안전 기본값)
  });
}

export function setAccent(s) {
  const r = document.documentElement.style;
  r.setProperty('--accent', s.accent);
  r.setProperty('--accent-light', s.aLight);
  r.setProperty('--accent-dark', s.aDark);
}

// ── 이벤트 위임 (CSP 'unsafe-inline' 제거 전환용) ──────────────
// 동적 템플릿의 인라인 핸들러를 data-onclick/data-oninput/data-onchange 속성으로 대체.
// 사용: 템플릿에 data-onclick="rubric:generate" data-args='["인자"]'(JSON, esc() 필수),
//       모듈에서 registerActions('click', { 'rubric:generate': (el, e, ...args) => {...} })
const DELEGATED_ACTIONS = {
  click: {}, input: {}, change: {}, keydown: {}, blur: {},
  dragstart: {}, dragend: {}, dragover: {}, drop: {}, dragleave: {},
};
// blur는 버블되지 않으므로 캡처 단계에서 수신
const CAPTURE_TYPES = { blur: true };

export function registerActions(type, map) {
  Object.assign(DELEGATED_ACTIONS[type], map);
}

export function initDelegation(root) {
  Object.keys(DELEGATED_ACTIONS).forEach(type => {
    root.addEventListener(type, e => {
      const attr = 'data-on' + type;
      const el = e.target && e.target.closest ? e.target.closest('[' + attr + ']') : null;
      if (!el) return;
      const fn = DELEGATED_ACTIONS[type][el.getAttribute(attr)];
      if (!fn) return;
      let args = [];
      const raw = el.getAttribute('data-args');
      if (raw) { try { args = JSON.parse(raw); } catch (err) { args = []; } }
      fn(el, e, ...args);
    }, !!CAPTURE_TYPES[type]);
  });
}

// 인라인 오버라이드를 제거해 :root 기본값(브랜드 파랑)으로 복원.
// 과목 페이지를 다녀온 뒤 홈·비과목 페이지의 accent 오염 방지.
export function resetAccent() {
  const r = document.documentElement.style;
  r.removeProperty('--accent');
  r.removeProperty('--accent-light');
  r.removeProperty('--accent-dark');
}

let _lastFocused = null;
export function trapFocus(modalEl) {
  // 모달 안에서 모달을 다시 그리는 경우(성취수준 모드 전환 등) 지금 포커스는 곧 사라질 모달 안 버튼이다.
  // 원래 연 버튼이 살아 있으면 그대로 둬야 닫을 때 그 버튼으로 돌아간다.
  // (innerHTML로 갈아끼우면 그 버튼이 떨어져 나가 activeElement가 body가 되기도 한다)
  const a = document.activeElement;
  const transient = !a || a === document.body || (a.closest && a.closest('[aria-modal="true"]'));
  if (!(transient && _lastFocused && _lastFocused.isConnected)) _lastFocused = a;
  const sel = 'button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  const nodes = Array.from(modalEl.querySelectorAll(sel));
  if (nodes.length) nodes[0].focus();
  modalEl._trap = function(e) {
    if (e.key !== 'Tab') return;
    const fi = nodes[0], la = nodes[nodes.length - 1];
    if (e.shiftKey ? document.activeElement === fi : document.activeElement === la) {
      e.preventDefault(); (e.shiftKey ? la : fi).focus();
    }
  };
  modalEl.addEventListener('keydown', modalEl._trap);
}

export function releaseFocus(modalEl) {
  if (modalEl && modalEl._trap) { modalEl.removeEventListener('keydown', modalEl._trap); delete modalEl._trap; }
  if (_lastFocused) { _lastFocused.focus(); _lastFocused = null; }
}

// 도구 페이지 표준 헤더 — 눈썹 배지 + 제목 + 한 줄 설명 (규칙 9: 페이지 시작 표준)
export function pageHead(eyebrow, title, sub, fam = 'plan') {
  return `<div class="ov-head">
    <span class="ov-eyebrow" style="color:var(--${fam});background:var(--${fam}-soft)">${eyebrow}</span>
    <h2 class="ov-h2">${title}</h2>
    <p class="ov-sub">${sub}</p>
  </div>`;
}

// 생성형 도구의 빈 상태 — 사용 순서 3단계 안내
export function emptySteps(steps) {
  return `<div class="eval-empty"><div class="tool-steps">` +
    steps.map((s, i) =>
      `${i ? '<span class="tool-step-arrow">→</span>' : ''}<span class="tool-step"><span class="tool-step-num">${i + 1}</span>${s}</span>`
    ).join('') +
    `</div></div>`;
}

// 서식(HTML) 클립보드 복사 — 한글/워드 붙여넣기용.
// 선택-복사(동기, 클릭 제스처 안에서 확실, 서식+일반텍스트 동시 기록)를 우선하고
// 실패 시에만 ClipboardItem 폴백. 성공 여부를 반환하므로 호출부가 실패 안내를 담당.
export async function clipboardWriteHTML(html, plain) {
  const div = document.createElement('div');
  div.innerHTML = html;
  div.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.appendChild(div);
  const plainText = plain || div.textContent || '';
  let ok = false;
  try {
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(div);
    sel.removeAllRanges();
    sel.addRange(range);
    ok = document.execCommand('copy');
    sel.removeAllRanges();
  } catch (e) { ok = false; }
  div.remove();
  if (ok) return true;
  try {
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html':  new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plainText], { type: 'text/plain' }),
      })]);
      return true;
    }
  } catch (e) {}
  return false;
}

export async function clipboardWriteText(text) {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch {}
  const focused = document.activeElement;
  const ta = Object.assign(document.createElement('textarea'), {value:text, style:'position:fixed;opacity:0'});
  try {
    document.body.appendChild(ta); ta.select();
    return Boolean(document.execCommand('copy'));
  } catch { return false; }
  finally { ta.remove(); focused?.focus?.(); }
}

// 연속 복사해도 최초 레이블과 아이콘을 복구한다. 클립보드 쓰기가 성공한 뒤에만 호출한다.
const copyTimers = new WeakMap();
export function showCopied(btn) {
  const state = copyTimers.get(btn) || { original: [...btn.childNodes] };
  clearTimeout(state.timer);
  btn.innerHTML = `${kubaiIcon('check')}<span>복사됨!</span>`;
  btn.classList.add('ok');
  announce('복사됨');
  state.timer = setTimeout(() => {
    btn.replaceChildren(...state.original);
    btn.classList.remove('ok');
    copyTimers.delete(btn);
  }, 1400);
  copyTimers.set(btn, state);
}

// 브라우저에 다운로드를 요청한 시점에만 화살표를 움직인다. 디스크 저장 여부는 알 수 없다.
export function downloadStandards(text, filename, btn) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  try {
    document.body.appendChild(a);
    a.click();
  } finally {
    a.remove();
    URL.revokeObjectURL(url);
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    btn.querySelector('.ki-arrow')?.animate(
      [{ transform: 'translateY(-2px)', opacity: 0.35 }, { transform: 'translateY(0)', opacity: 1 }],
      { duration: 230, easing: 'ease-out' }
    );
  }
}

// 가로로 넘치는 영역(.scroll-fade)에 '더 있음' 페이드를 켠다: 스크롤 위치에 따라 .fade-l/.fade-r,
// 넘치면 .is-scrollable(앞의 .scroll-hint 문구가 CSS :has로 이걸 보고 나타난다). 화면이 바뀌면 다시 잰다.
export function initScrollFades(root) {
  if (!root || typeof MutationObserver === 'undefined') return;
  const update = el => {
    const max = el.scrollWidth - el.clientWidth;
    el.classList.toggle('is-scrollable', max > 2);
    el.classList.toggle('fade-l', el.scrollLeft > 2);
    el.classList.toggle('fade-r', max > 2 && el.scrollLeft < max - 2);
  };
  let raf = 0;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; root.querySelectorAll('.scroll-fade').forEach(update); }); };
  new MutationObserver(schedule).observe(root, { childList: true, subtree: true });
  root.addEventListener('scroll', e => { const t = e.target; if (t && t.classList && t.classList.contains('scroll-fade')) update(t); }, true);
  window.addEventListener('resize', schedule);
  schedule();
}

export function openModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.style.display = 'flex';
  trapFocus(m);
}

export function closeModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  releaseFocus(m);
  m.style.display = 'none';
}

export function loadState(key, def) {
  try { const s = JSON.parse(localStorage.getItem(key)); if (s && validStoredState(key, s)) return s; } catch(e) {}
  return def;
}

const isDecimal = v => typeof v === 'number' || (typeof v === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v));
export function validPercent(v) {
  return isDecimal(v) && Number.isFinite(+v) && +v >= 0 && +v <= 100;
}

// 백업과 기존 저장소가 같은 검증 경계를 쓴다. 손상된 원본은 자동 삭제하지 않는다.
// 문자열은 HTML을 포함할 수 있다(수업 내용/코드). 출력 시 esc로 처리한다.
export function validStoredState(key, value) {
  const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const str = v => typeof v === 'string' && v.length <= 100000;
  const bool = v => typeof v === 'boolean';
  const num = v => isDecimal(v) && Number.isFinite(+v) && +v >= 0 && +v <= 1000000;
  const optionalNum = v => v === '' || v === null || num(v);
  const date = v => v === '' || (typeof v === 'string' && /^(19\d\d|20\d\d|21\d\d|2200)-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)));
  const list = check => v => Array.isArray(v) && v.length <= 10000 && v.every(check);
  const strings = list(str);
  const shape = fields => v => obj(v) && Object.entries(fields).every(([k, check]) => !(k in v) || check(v[k]));
  const required = (fields, names) => v => shape(fields)(v) && names.every(k => Object.hasOwn(v, k));
  const safeTree = (v, depth = 0) => depth <= 12 && (v === null || typeof v !== 'object' ||
    (Object.keys(v).length <= 10000 && Object.entries(v).every(([k, x]) => !['__proto__','constructor','prototype'].includes(k) && safeTree(x, depth + 1))));
  if (!safeTree(value)) return false;
  const row = required({num:num,topic:str,stds:strings,std:str,level:v=>['상','중','하'].includes(v),score:optionalNum}, []);
  const evalItem = required({type:v=>['exam','perf'].includes(v),name:str,ratio:v=>v===''||v===null||validPercent(v),scoreChoice:optionalNum,scoreEssay:optionalNum,linkedCodes:strings,elements:str,period:str,isEssay:bool}, ['type','name']);
  const lessonRow = shape({monthWeek:str,kind:v=>['lesson','exam','event','vacation'].includes(v),domain:str,linkedCodes:strings,content:str,methods:strings,evalMethods:strings,method:str,evalMethod:str,mixedDomains:strings,hours:optionalNum});
  const rubricRow = required({code:str,baseText:str,rows:list(required({score:optionalNum,text:str},['score','text']))}, ['code','rows']);
  const common = {subjectIdx:num,semester:v=>v===1||v===2,generated:bool};
  const schemas = {
    jungle_evalplan: shape({...common,examCount:num,perfCount:num,items:list(evalItem),examKind:str,sumOpen:bool}),
    jungle_regexam: shape({...common,rows:list(row),scoreH:optionalNum,scoreM:optionalNum,scoreL:optionalNum,examIdx:num}),
    jungle_lesson_plan: shape({...common,version:num,rows:list(lessonRow),startMW:str,endMW:str,chasiTotal:optionalNum}),
    jungle_rubric: shape({...common,selectedCodes:strings,evalName:str,task:str,totalScore:optionalNum,baseScore:optionalNum,rubricRows:list(rubricRow)}),
    jungle_chasi: shape({...common,year:v=>num(v)&&+v>=1900&&+v<=2200,startDate:date,endDate:date,days:v=>Array.isArray(v)&&v.length===5&&v.every(x=>bool(x)||(num(x)&&+x<=24)),dayHours:list(num),weeklyHours:num,blockTime:bool,exceptions:list(required({id:v=>Number.isSafeInteger(v)&&v>=0,label:str,start:date,end:date},['label','start','end']))}),
  };
  const schema = schemas[key === 'evalplan' ? 'jungle_evalplan' : key];
  if (schema) {
    if (!obj(value)) return false;
    if (!Object.hasOwn(value, 'slots')) return schema(value);
    return value.v === 2 && obj(value.slots) && Object.keys(value.slots).length <= 100 &&
      Object.entries(value.slots).every(([k, v]) => /^[\w-]+:[12]$/.test(k) && schema(v));
  }
  if (key === 'jungle_collected' || key === 'collected') return list(required({code:str,text:str,sid:str},['code','text','sid']))(value);
  if (key === 'jungle_gradecalc') return shape({ratios:required({e1:validPercent,e2:validPercent,perf:validPercent},['e1','e2','perf']),tieMode:v=>['mid','eq'].includes(v),students:list(shape({}))})(value);
  if (key === 'jungle_plan_ctx') return required({year:v=>num(v)&&+v>=1900&&+v<=2200,semester:v=>v===1||v===2,subjectId:str},['year','semester','subjectId'])(value);
  if (key === 'jungle_backup_nag') return shape({since:str,dismissedAt:str})(value);
  return true;
}

// 한 과목에 잘못된 옛 비율이 있어도 나머지 평가명·기준은 살린다.
// 원본은 건드리지 않고 잘못된 숫자만 빈칸으로 돌려 교사가 확인하게 한다.
export function readableSlot(key, slot) {
  if (slot == null || Object.hasOwn(slot, 'slots')) return null;
  if (validStoredState(key, slot)) return slot;
  if (key !== 'jungle_evalplan' || !Array.isArray(slot.items)) return null;
  const items = slot.items.map(it => isDecimal(it?.ratio) && !validPercent(it.ratio) ? { ...it, ratio: '' } : it);
  const recovered = { ...slot, items };
  return validStoredState(key, recovered) ? recovered : null;
}

// 한 탭의 미저장 변경만 관리한다. 비동기 잠금 대기 중에도 백업·탭 이동에서 최신 입력을 쓴다.
const pending = new Map();
const unreadable = new Set();
export function pendingChanges() { return [...pending.values()]; }
export function markUnreadable(id, failed) {
  if (failed === unreadable.has(id)) return;
  if (failed) unreadable.add(id); else unreadable.delete(id);
  showStorageWarning();
}
function showStorageWarning() {
  const banner = document.getElementById('storageWarning');
  if (!banner) return;
  const errors = pendingChanges().map(c => c.error).filter(Boolean);
  const reason = errors.includes('conflict') ? '다른 탭에서 같은 계획을 변경했습니다.'
    : errors.includes('invalid') ? '저장할 수 없는 값이 있습니다. 입력 내용을 확인하세요.'
    : unreadable.size ? '일부 계획을 읽지 못해 원본을 보호하고 있습니다.'
    : errors.length ? '저장 공간이나 브라우저 권한을 확인하세요.' : '';
  banner.hidden = !reason;
  if (!reason) return;
  const msg = document.getElementById('storageMessage');
  const retry = document.getElementById('storageRetry');
  if (retry) retry.hidden = !errors.includes('storage');
  const text = reason + (errors.length ? ' 이 탭의 수정본은 저장되지 않았습니다. 새로고침 전에 백업하세요.' : ' 백업 파일에 원본을 함께 담습니다.');
  if (msg && msg.textContent !== text) msg.textContent = text;
}
export function retrySaves() {
  for (const change of pendingChanges()) if (change.error) persistChange(change);
}
export function persistChange(change, conflict = false) {
  const { key, slot } = change;
  const id = slot ? key + '/' + slot : key;
  pending.set(id, change);
  function fail(error) {
    if (pending.get(id) === change) {
      change.error = error === 'conflict' || error === 'invalid' ? error : 'storage';
      showStorageWarning();
    }
    return false;
  }
  if (conflict) return fail('conflict');
  function commit() {
    if (pending.get(id) !== change) return false; // 잠금 대기 중 더 최근 입력이 왔다
    try {
      const error = change.check?.();
      if (error) return fail(error);
      localStorage.setItem(id, change.json);
      change.saved?.();
      pending.delete(id);
      showStorageWarning();
      return true;
    } catch (e) { return fail(e); }
  }
  // 같은 계획의 읽기·비교·쓰기를 탭 간 직렬화한다.
  if (slot && window.navigator?.locks) {
    try { return window.navigator.locks.request(key, commit).catch(fail); }
    catch (e) { return fail(e); }
  }
  return commit();
}
export function saveState(key, val) {
  return persistChange({ key, json: JSON.stringify(val) });
}
window.addEventListener('beforeunload', e => {
  if (pending.size) { e.preventDefault(); e.returnValue = ''; }
});

export function getAchvKey(subjId, domainName) {
  return subjId === 'high' ? domainName + '_고' : subjId === 'cs' ? domainName + '_cs' : domainName;
}

export function findTextByCode(code) {
  for (const s of SUBJECTS) {
    if (!s.domains) continue;
    for (const d of s.domains)
      for (const it of d.items) if (it.code === code) return it.text;
  }
  return '';
}

// 검색용 문자열만 정규화한다. 원문과 복사 데이터는 변경하지 않는다.
function searchNormalized(value) {
  // 코드 구분 기호를 생략해도 원문과 같은 범위로 강조한다.
  return value.normalize('NFKC').toLowerCase().replace(/[\s\[\]‐‑‒–—−-]/g, '');
}
function searchTokens(query) {
  return query.trim().split(/\s+/).map(searchNormalized).filter(Boolean);
}
export function matchesStandard(item, query) {
  const fields = [searchNormalized(item.code), searchNormalized(item.text)];
  const phrase = searchNormalized(query);
  const tokens = searchTokens(query);
  return !phrase || fields.some(field => field.includes(phrase)) || tokens.every(token => fields.some(field => field.includes(token)));
}
export function highlightStandard(text, query) {
  if (!query.trim()) return esc(text);
  let normalized = '', offsets = [], position = 0;
  for (const char of text) {
    const part = searchNormalized(char);
    for (let i = 0; i < part.length; i++) offsets.push([position, position + char.length]);
    normalized += part;
    position += char.length;
  }
  const phrase = searchNormalized(query);
  const needles = phrase && normalized.includes(phrase) ? [phrase] : searchTokens(query);
  const marked = new Array(text.length).fill(false);
  for (const needle of needles) {
    let from = 0, at;
    while (needle && (at = normalized.indexOf(needle, from)) !== -1) {
      for (let i = offsets[at][0]; i < offsets[at + needle.length - 1][1]; i++) marked[i] = true;
      from = at + 1;
    }
  }
  let html = '', start = 0;
  while (start < text.length) {
    let end = start + 1;
    while (end < text.length && marked[end] === marked[start]) end++;
    const chunk = esc(text.slice(start, end));
    html += marked[start] ? '<mark>' + chunk + '</mark>' : chunk;
    start = end;
  }
  return html;
}
