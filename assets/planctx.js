import { esc, loadState, saveState, registerActions, validStoredState, readableSlot, persistChange, markUnreadable } from './utils.js';
import { NON_SUBJECT_TYPES } from './state.js';

// --- 수업/평가계획 공통 컨텍스트 (2026-10) ---
// { year, semester, subjectId } 하나를 수업계획·평가계획·루브릭·정기시험·차시·정의적 영역이 함께 읽는다.
// 각 도구의 저장 데이터는 (subjectId, semester) 슬롯별로 따로 둔다 → 1학기와 2학기 계획이 서로 덮어쓰지 않는다.
// 도구 사이 데이터는 실시간 동기화하지 않고 "가져오기"로만 옮긴다(교사가 고친 값을 함부로 덮지 않기 위해).
const KEY = 'jungle_plan_ctx';
const subscribers = [];

function planSubjects() { return SUBJECTS.filter(s => !NON_SUBJECT_TYPES.includes(s.type) && s.domains && s.domains.length); }

// 첫 실행: 기존 수업계획 → 평가계획 → 차시 계산기 순으로 과목·학기·학년도를 읽어 초기값으로 쓴다
function initialCtx() {
  const lp = loadState('jungle_lesson_plan', null);
  const ep = loadState('jungle_evalplan', null);
  const ch = loadState('jungle_chasi', null);
  const fromOld = s => (s && !s.slots && typeof s.subjectIdx === 'number' && SUBJECTS[s.subjectIdx]) ? s : null;
  const src = fromOld(lp) || fromOld(ep);
  const subj = src ? SUBJECTS[src.subjectIdx] : SUBJECTS.find(s => s.id === 'middle');
  const year = (ch && +ch.year) || new Date().getFullYear();
  return { year, semester: src && src.semester === 2 ? 2 : 1, subjectId: subj ? subj.id : 'middle' };
}
function sane(c) {
  const ok = c && planSubjects().some(s => s.id === c.subjectId);
  return {
    year: (c && +c.year) || new Date().getFullYear(),
    semester: c && +c.semester === 2 ? 2 : 1,
    subjectId: ok ? c.subjectId : (planSubjects()[0] || {}).id || 'middle',
  };
}
let ctx = sane(loadState(KEY, null) || initialCtx());
saveState(KEY, ctx);

export function get() { return { ...ctx }; }
export function set(patch) {
  const next = sane({ ...ctx, ...patch });
  if (next.year === ctx.year && next.semester === ctx.semester && next.subjectId === ctx.subjectId) return;
  const prev = ctx;
  ctx = next;
  saveState(KEY, ctx);
  subscribers.forEach(fn => { try { fn(ctx, prev); } catch (e) { console.error(e); } });
}
export function subscribe(fn) { subscribers.push(fn); }
export function slotKey(c = ctx) { return c.subjectId + ':' + c.semester; }
export function subjectIdx(c = ctx) { return SUBJECTS.findIndex(s => s.id === c.subjectId); }
export function subject(c = ctx) { return SUBJECTS[subjectIdx(c)]; }

// 이전 v2 문서는 읽기 전용으로 남긴다. 변경은 과목·학기별 독립 키에만 기록한다.
// Web Locks로 순서를 정해도 다른 탭의 localStorage에는 직전 쓰기가 늦게 보일 수 있다.
export const PLAN_KEYS = ['jungle_lesson_plan', 'jungle_evalplan', 'jungle_rubric', 'jungle_regexam', 'jungle_chasi'];
const legacySubject = ctx.subjectId;
function oldSlots(key, raw) {
  if (raw === null) return {};
  const doc = JSON.parse(raw);
  if (doc?.v === 2 && doc.slots && typeof doc.slots === 'object' && !Array.isArray(doc.slots)) return doc.slots;
  if (!readableSlot(key, doc)) throw new Error('Unreadable plan');
  // 슬롯 도입 전의 단일 객체. 과목이 없는 자료는 처음 열었을 때의 과목에 고정한다.
  const subjectId = SUBJECTS[doc.subjectIdx]?.id || legacySubject;
  return { [subjectId + ':' + (doc.semester === 2 ? 2 : 1)]: doc };
}
export function slotIds(key) {
  if (!PLAN_KEYS.includes(key)) return [];
  const ids = [];
  for (let i = 0; i < localStorage.length; i++) {
    const id = localStorage.key(i);
    if (id?.startsWith(key + '/') && /^[\w-]+:[12]$/.test(id.slice(key.length + 1))) ids.push(id);
  }
  return ids;
}
// 백업·리마인더는 독립 저장분을 이전과 같은 v2 문서로 읽는다. null은 옛 슬롯의 삭제 표시다.
export function planDocument(key, raw, ids, changes = [], damaged) {
  let slots;
  try { slots = oldSlots(key, raw); }
  catch (e) {
    if (!damaged) throw e;
    damaged(key, raw);
    slots = {};
  }
  function apply(slot, json) {
    if (json === 'null') delete slots[slot];
    else if (json !== null) slots[slot] = JSON.parse(json);
  }
  for (const id of ids) {
    let json;
    try { json = localStorage.getItem(id); apply(id.slice(key.length + 1), json); }
    catch (e) {
      if (!damaged) throw e;
      damaged(id, json);
    }
  }
  for (const { slot, json } of changes) apply(slot, json);
  return { v: 2, slots };
}

export function slotStore(storageKey) {
  // 슬롯 이전 형식만 한 번 변환한다. 초기화 때 빈 문서를 쓰거나 손상된 원본을 대체하지 않는다.
  const legacy = loadState(storageKey, null);
  if (legacy && !Object.hasOwn(legacy, 'slots')) {
    const slots = oldSlots(storageKey, JSON.stringify(legacy));
    saveState(storageKey, { v: 2, slots });
  }
  const base = new Map(), drafts = new Map(), edited = new Set();
  // 동시에 같은 항목을 쓴 두 탭이 모두 이전 값을 읽었더라도, 뒤늦게 도착한
  // storage 알림에서 사라진 사본을 다시 미저장 상태로 보관한다.
  window.addEventListener('storage', event => {
    if (!event.key?.startsWith(storageKey + '/')) return;
    const key = event.key.slice(storageKey.length + 1);
    if (!edited.has(key) || drafts.has(key)) return;
    const own = base.get(key) ?? 'null';
    if (event.newValue === own || localStorage.getItem(event.key) === own) return;
    update(key, JSON.parse(own), true);
  });
  function current(key) {
    const raw = localStorage.getItem(storageKey + '/' + key);
    if (raw !== null) return raw === 'null' ? undefined : JSON.parse(raw);
    return oldSlots(storageKey, localStorage.getItem(storageKey))[key];
  }
  function load(key = slotKey()) {
    if (drafts.has(key)) return JSON.parse(drafts.get(key));
    edited.delete(key);
    const id = storageKey + '/' + key;
    try {
      const value = current(key);
      const safe = readableSlot(storageKey, value);
      base.set(key, JSON.stringify(value));
      markUnreadable(id, value !== undefined && !safe);
      return safe;
    } catch {
      base.set(key, undefined);
      markUnreadable(id, true);
      return null;
    }
  }
  function update(key, value, conflict = false) {
    if (!base.has(key)) load(key);
    const json = JSON.stringify(value);
    drafts.set(key, json);
    return persistChange({
      key: storageKey, slot: key, json,
      check() {
        const old = current(key);
        if (old !== undefined && !readableSlot(storageKey, old)) return 'invalid';
        if (json !== 'null' && !validStoredState(storageKey, JSON.parse(json))) return 'invalid';
        const latest = JSON.stringify(old);
        if (latest !== base.get(key) && latest !== json) return 'conflict';
      },
      saved() {
        base.set(key, json === 'null' ? undefined : json);
        edited.add(key);
        drafts.delete(key);
        markUnreadable(storageKey + '/' + key, false);
      },
    }, conflict);
  }
  return {
    load,
    save(data, key = slotKey()) { return update(key, data); },
    remove(key = slotKey()) { return update(key, null); },
    keys() {
      const changes = [...drafts].map(([slot, json]) => ({ slot, json }));
      return Object.keys(planDocument(storageKey, localStorage.getItem(storageKey), slotIds(storageKey), changes).slots);
    },
  };
}

// 그 주 월요일이 속한 달의 첫 월요일부터 1주로 센다.
export function mondayWeek(mon) { return Math.ceil(mon.getDate() / 7); }
export function monthWeeks(year, month) {
  const last = new Date(year, month, 0);
  last.setDate(last.getDate() - (last.getDay() + 6) % 7);
  return mondayWeek(last);
}

// 주차 표기 공용: '4/3' → '4월 3주' (수업계획·평가계획·정기시험이 같은 말을 쓰게)
export function formatMW(mw) {
  const t = String(mw || '').trim().match(/^(\d{1,2})\s*(?:\/|월)\s*(\d)\s*주?$/);
  return t ? `${+t[1]}월 ${+t[2]}주` : String(mw || '');
}

// --- 도구 사이 데이터 제공자 (순환 import 없이 서로 읽기) ---
// 예: lessonplan이 provide('lesson', () => 현재 슬롯 수업계획) → evalplan이 consume('lesson')
const providers = {};
export function provide(name, fn) { providers[name] = fn; }
// 도구가 저장할 때 알린다 → 앱이 서브탭 상태 점만 제자리에서 갱신
const touchedFns = [];
export function onTouched(fn) { touchedFns.push(fn); }
export function touched() { touchedFns.forEach(fn => { try { fn(); } catch (e) {} }); }
export function consume(name, ...args) { return providers[name] ? providers[name](...args) : null; }

// --- 컨텍스트 바 (서브탭 아래, #main 밖 정적 자리 #planCtxBar) ---
let editing = false;
export function ctxBarHtml() {
  const s = subject();
  const label = `${ctx.year}학년도 · ${ctx.semester}학기 · ${esc(s ? s.name : '')}`;
  if (!editing) {
    return `<div class="ctx-bar-inner"><span class="ctx-bar-label">수업·평가 기준</span><strong class="ctx-bar-value">${label}</strong>
      <button type="button" class="ctx-bar-btn" data-onclick="ctx:edit" aria-expanded="false">변경</button>
      <span class="ctx-bar-note">모든 계획 도구가 이 과목·학기를 함께 씁니다</span></div>`;
  }
  const y0 = new Date().getFullYear();
  const years = [...new Set([y0 - 1, y0, y0 + 1, ctx.year])].sort();
  return `<div class="ctx-bar-inner ctx-bar-edit" role="group" aria-label="수업·평가 기준 변경">
    <label class="ctx-field">학년도 <select class="eval-select" data-onchange="ctx:year">${years.map(y => `<option value="${y}"${y === ctx.year ? ' selected' : ''}>${y}</option>`).join('')}</select></label>
    <span class="ctx-field">학기 <span class="eval-toggle-group">${[1, 2].map(n => `<button type="button" class="eval-toggle${ctx.semester === n ? ' active' : ''}" aria-pressed="${ctx.semester === n}" data-onclick="ctx:semester" data-args="[${n}]">${n}학기</button>`).join('')}</span></span>
    <label class="ctx-field">과목 <select class="eval-select" data-onchange="ctx:subject">${planSubjects().map(s => `<option value="${s.id}"${s.id === ctx.subjectId ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
    <button type="button" class="pbtn pri" data-onclick="ctx:done">완료</button>
  </div>`;
}
export function renderCtxBar(show) {
  const el = document.getElementById('planCtxBar');
  if (!el) return;
  el.hidden = !show;
  if (show) el.innerHTML = ctxBarHtml();
}
function refreshBar() { renderCtxBar(true); }

registerActions('click', {
  'ctx:edit': () => { editing = true; refreshBar(); const f = document.querySelector('#planCtxBar select'); if (f) f.focus(); },
  'ctx:done': () => { editing = false; refreshBar(); const b = document.querySelector('#planCtxBar .ctx-bar-btn'); if (b) b.focus(); },
  'ctx:semester': (el, e, n) => { set({ semester: n }); refreshBar(); refocus(`[data-onclick="ctx:semester"][data-args="[${n}]"]`); },
});
// 값을 바꾸면 바를 다시 그리므로, 방금 만진 컨트롤로 포커스를 되돌린다
function refocus(sel) { const f = document.querySelector('#planCtxBar ' + sel); if (f) f.focus(); }
registerActions('change', {
  'ctx:year': el => { set({ year: +el.value }); refreshBar(); refocus('[data-onchange="ctx:year"]'); },
  'ctx:subject': el => { set({ subjectId: el.value }); refreshBar(); refocus('[data-onchange="ctx:subject"]'); },
});

export const __ctxTest = { reset(c) { ctx = sane(c); saveState(KEY, ctx); }, initialCtx };
