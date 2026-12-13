import { uiToast, uiConfirm, validStoredState, readableSlot, pendingChanges, retrySaves, registerActions } from './utils.js';
import { PLAN_KEYS, planDocument, slotIds } from './planctx.js';

// --- 데이터 백업/복원 (localStorage 소실 대비) ---
// Gemini API 키는 보안상 제외. 성적 산출기의 번호·점수는 애초에 비영속(개인정보 방침)이라 백업 대상 아님.
// 새 localStorage 키를 만들면 이 화이트리스트에도 추가할 것.
const BACKUP_KEYS = ['jungle_last_backup', 'jungle_backup_nag', 'jungle_plan_ctx', 'jungle_collected', ...PLAN_KEYS, 'jungle_gradecalc', 'jungle_darkmode'];

function gradeSettings(raw) {
  const { ratios, tieMode } = JSON.parse(raw);
  return JSON.stringify({ ratios: ratios && { e1: ratios.e1, e2: ratios.e2, perf: ratios.perf }, tieMode });
}

// 복원용 data에는 현 탭의 미저장 내용까지 반영한다. 충돌·손상 전 원본은 별도 보존한다.
export function backupSnapshot() {
  const payload = { app: 'jungle-backup', version: 1, exported: new Date().toISOString(), data: {} };
  const originals = {};
  const changes = pendingChanges();
  for (const key of BACKUP_KEYS) {
    let saved = null;
    try { saved = localStorage.getItem(key); } catch { payload.partial = true; }
    const edits = changes.filter(c => c.key === key);
    if (edits.length) payload.recovery = true;
    let raw = edits[0]?.json ?? saved;
    if (PLAN_KEYS.includes(key)) {
      const slots = edits.filter(c => c.slot);
      let ids = [];
      try { ids = slotIds(key); } catch { payload.partial = true; }
      const legacy = edits.find(c => !c.slot)?.json ?? saved;
      if (!ids.length && !slots.length && legacy === null) continue;
      const damaged = (id, json) => {
        payload.partial = true;
        originals[id] = json;
      };
      const doc = planDocument(key, legacy, ids, [], damaged);
      if (!Object.keys(doc.slots).length && !slots.length && Object.hasOwn(originals, key)) continue;
      saved = JSON.stringify(doc);
      raw = slots.length ? JSON.stringify(planDocument(key, saved, [], slots)) : saved;
    }
    if (raw === null) continue;
    if (key === 'jungle_gradecalc') {
      // 구버전 저장소에 학생 정보가 남아 있어도 설정 두 개만 내보낸다.
      try {
        const settings = gradeSettings(raw);
        if (!validStoredState(key, JSON.parse(settings))) throw new Error('settings');
        payload.data[key] = settings;
      } catch { payload.partial = true; }
      continue;
    }
    if (key === 'jungle_darkmode' || key === 'jungle_last_backup') {
      payload.data[key] = raw;
      continue;
    }
    try {
      let value = JSON.parse(raw);
      if (!validStoredState(key, value)) {
        if (value?.v !== 2 || !value.slots || Array.isArray(value.slots)) throw new Error();
        const slots = {};
        for (const [id, slot] of Object.entries(value.slots)) {
          const safe = readableSlot(key, slot);
          if (safe && /^[\w-]+:[12]$/.test(id)) slots[id] = safe;
        }
        value = { v: 2, slots };
        if (!Object.keys(slots).length || !validStoredState(key, value)) throw new Error();
        payload.partial = true;
      }
      payload.data[key] = JSON.stringify(value);
    } catch { payload.partial = true; }
    if (saved !== null && saved !== payload.data[key]) originals[key] ??= saved;
    if (raw !== saved && raw !== payload.data[key]) (payload.drafts ??= {})[key] = raw;
  }
  if (Object.keys(originals).length) payload.originals = originals;
  return payload;
}
registerActions('click', { 'backup:recover': () => backupExport(), 'backup:retry': retrySaves });

export function backupExport() {
  const payload = backupSnapshot();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `정글_${payload.recovery || payload.partial ? '복구' : '백업'}_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  if (payload.partial || payload.recovery) {
    uiToast(payload.partial
      ? '일부 자료는 자동 복원할 수 없습니다. 복구 파일의 원본을 확인하세요.'
      : '이 탭의 수정본을 복구 파일에 담았습니다. 브라우저에는 아직 저장되지 않았습니다.', { isErr: !!payload.partial });
    return;
  }
  try { localStorage.setItem('jungle_last_backup', new Date().toISOString()); } catch (e) {}
  const nag = document.getElementById('backupNag');
  if (nag) nag.hidden = true;
  uiToast('백업 파일을 내려받았습니다. 다른 PC의 정글에서 복원할 수 있습니다.');
}

// --- 백업 리마인더 (2026-10) ---
// 수업/평가 데이터가 있는데 14일 넘게 백업하지 않았으면 닫을 수 있는 배너로 권한다.
// 한 번도 백업하지 않았다면 데이터를 처음 본 날(jungle_backup_nag.since)부터 센다. 닫으면 14일 뒤 다시.
const NAG_DAYS = 14, DAY = 86400000;
function readJSON(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
export function hasPlanData() {
  return ['jungle_lesson_plan', 'jungle_evalplan', 'jungle_rubric'].some(k => {
    let d;
    try { d = planDocument(k, localStorage.getItem(k), slotIds(k)); } catch { return false; }
    return d && d.slots && Object.values(d.slots).some(s => s && s.generated);
  });
}
export function backupNagState(now = Date.now()) {
  if (!hasPlanData()) return { show: false };
  const nag = readJSON('jungle_backup_nag') || {};
  let last = null;
  try { last = localStorage.getItem('jungle_last_backup'); } catch (e) {}
  const lastMs = last ? Date.parse(last) : NaN;
  if (!last && !nag.since) { nag.since = new Date(now).toISOString(); try { localStorage.setItem('jungle_backup_nag', JSON.stringify(nag)); } catch (e) {} }
  const ref = !isNaN(lastMs) ? lastMs : Date.parse(nag.since);
  const dismissed = nag.dismissedAt ? Date.parse(nag.dismissedAt) : 0;
  const days = Math.floor((now - ref) / DAY);
  return { show: now - ref > NAG_DAYS * DAY && now - dismissed > NAG_DAYS * DAY, days, never: isNaN(lastMs) };
}
export function initBackupNag() {
  const el = document.getElementById('backupNag');
  if (!el) return;
  const st = backupNagState();
  el.hidden = !st.show;
  if (!st.show) return;
  el.innerHTML = '<p><strong>백업해 두세요.</strong> 수업·평가 데이터는 이 브라우저에만 저장됩니다. '
    + (st.never ? '아직 한 번도 백업하지 않았습니다.' : '마지막 백업이 ' + st.days + '일 전입니다.') + '</p>'
    + '<button type="button" class="pbtn pri" id="backupNagNow">지금 백업</button>'
    + '<button type="button" class="backup-nag-close" id="backupNagClose" aria-label="백업 안내 닫기">닫기</button>';
  el.querySelector('#backupNagNow').addEventListener('click', () => backupExport());
  el.querySelector('#backupNagClose').addEventListener('click', () => {
    const nag = readJSON('jungle_backup_nag') || {};
    nag.dismissedAt = new Date().toISOString();
    try { localStorage.setItem('jungle_backup_nag', JSON.stringify(nag)); } catch (e) {}
    el.hidden = true;
  });
}

export function backupImport(file) {
  if (!file) return;
  // 한글 UTF-8과 수정본·원본을 함께 담은 복구 파일도 읽을 수 있게 한다.
  if (file.size > 32 * 1024 * 1024) { uiToast('백업 파일은 32MB 이하여야 합니다.', { isErr: true }); return; }
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const obj = JSON.parse(String(reader.result));
      if (!obj || obj.app !== 'jungle-backup' || obj.version !== 1 || !obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) throw new Error('format');
      // 2026-10 이전 백업 파일은 담은 성취기준을 'collected' 키로 담고 있다
      if (typeof obj.data.collected === 'string' && typeof obj.data.jungle_collected !== 'string') obj.data.jungle_collected = obj.data.collected;
      const keys = BACKUP_KEYS.filter(k => Object.hasOwn(obj.data, k)); // 화이트리스트 밖 키는 무시
      if (!keys.length) throw new Error('empty');
      let recoveredRatios = false;
      for (const k of keys) {
        const raw = obj.data[k];
        if (typeof raw !== 'string') throw new Error('type');
        if (k === 'jungle_darkmode') { if (!['0','1'].includes(raw)) throw new Error('theme'); }
        else if (k === 'jungle_last_backup') { if (!Number.isFinite(Date.parse(raw))) throw new Error('date'); }
        else if (!validStoredState(k, JSON.parse(raw))) {
          // v101 이전 백업도 잘못된 숫자 비율만 비우고 다시 전체 검증한다.
          // 구조가 깨진 슬롯을 빼고 복원하면 현재 자료까지 잃을 수 있다.
          if (k !== 'jungle_evalplan') throw new Error('schema');
          let plan = JSON.parse(raw);
          if (plan?.v === 2 && plan.slots && !Array.isArray(plan.slots)) {
            for (const [id, slot] of Object.entries(plan.slots)) plan.slots[id] = readableSlot(k, slot);
          } else plan = readableSlot(k, plan);
          if (!validStoredState(k, plan)) throw new Error('schema');
          obj.data[k] = JSON.stringify(plan);
          recoveredRatios = true;
        }
      }
      // 옛 버전 백업에 남은 학생 번호·점수는 복원하지 않는다.
      if (keys.includes('jungle_gradecalc')) obj.data.jungle_gradecalc = gradeSettings(obj.data.jungle_gradecalc);
      const when = typeof obj.exported === 'string' ? obj.exported.slice(0, 10) : '날짜 미상';
      const note = recoveredRatios ? '0~100% 범위를 벗어난 평가 비율은 빈칸으로 복원합니다. ' : obj.partial ? '자동 복원할 수 있는 자료만 적용됩니다. ' : obj.recovery ? '복구 파일에 담긴 수정본을 적용합니다. ' : '';
      if (!(await uiConfirm(`${note}백업 파일(${when})의 데이터 ${keys.length}종으로 현재 데이터를 덮어씁니다. 계속할까요?`, { okLabel: '덮어쓰기' }))) return;
      // 복원한 v2 값 위에 기존의 과목별 수정본이 다시 나타나지 않게 함께 교체·롤백한다.
      const parts = keys.flatMap(slotIds);
      const before = [...keys, ...parts].map(k => [k, localStorage.getItem(k)]);
      try {
        parts.forEach(k => localStorage.removeItem(k));
        keys.forEach(k => localStorage.setItem(k, obj.data[k]));
      }
      catch (e) {
        // 부분 복원 금지. 원본 복원도 실패하면 새로고침하지 않고 명시적으로 알린다.
        let restored = true;
        for (const [k] of before) { try { localStorage.removeItem(k); } catch { restored = false; } }
        for (const [k, v] of before) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { restored = false; } }
        uiToast(restored ? '저장 공간이 부족하거나 저장이 차단되어 복원하지 않았습니다. 기존 데이터를 유지했습니다.' : '복원을 완료하지 못했고 일부 데이터의 원상 복구도 실패했습니다. 새로고침 전에 기존 백업을 확인해 주세요.', { isErr: true });
        return;
      }
      location.reload(); // 모듈 상태를 통째로 다시 읽는 가장 확실한 방법
    } catch (e) {
      uiToast('백업 파일을 읽지 못했습니다. 정글에서 내려받은 JSON 파일인지 확인해 주세요.', { isErr: true });
    }
  };
  reader.onerror = () => uiToast('파일을 읽지 못했습니다.', { isErr: true });
  reader.readAsText(file, 'utf-8');
}
