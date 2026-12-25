import { esc, loadState, findTextByCode, registerActions, clipboardWriteHTML, pageHead, emptySteps, uiToast, uiConfirm } from './utils.js';
import { evalSubjects, evalPlanSubtab } from './evalplan.js';
import { ALL_ITEMS } from './state.js';
import { openStdPicker } from './stdpicker.js';
import * as planCtx from './planctx.js';

// --- Rubric State ---
// 저장은 planctx의 과목·학기별 독립 키를 사용한다. 백업은 v2 슬롯 형식을 유지한다.
// 과목·학기는 수업/평가계획 공통 컨텍스트가 원천(subjectIdx·semester는 표시·복사용 사본).
function rubricBlank() { return { selectedCodes:[], evalName:'', task:'', totalScore:'', baseScore:'', generated:false, rubricRows:[] }; }
function rubricNormalize(s) {
  if (!('task' in s))       s.task = '';
  if (!('rubricRows' in s)) s.rubricRows = [];
  if (!Array.isArray(s.selectedCodes)) s.selectedCodes = [];
  return s;
}
const rubricStore = planCtx.slotStore('jungle_rubric');
function rubricLoad() {
  const s = rubricNormalize(rubricStore.load() || rubricBlank());
  s.subjectIdx = planCtx.subjectIdx();
  s.semester = planCtx.get().semester;
  return s;
}
let rubricState = rubricLoad();
let rubricImport = null; // 평가계획 수행평가 불러오기 미리보기
planCtx.subscribe(() => { rubricState = rubricLoad(); rubricImport = null; });
function rubricSave() { rubricStore.save(rubricState); }
// 평가계획의 수행평가 항목 → 루브릭 필드(평가 영역명·성취기준·영역만점=반영비율·학기)
function rubricFromPerf(it) {
  return { evalName: it.name || '', selectedCodes: (it.linkedCodes || []).slice(), totalScore: String(Number(it.ratio) || ''), semester: planCtx.get().semester };
}
function rubricPickPerf(i) {
  const perfs = planCtx.consume('evalPerfs') || [];
  rubricImport = perfs[i] ? { idx: +i, next: rubricFromPerf(perfs[i]) } : null;
  rubricRerender();
}
async function rubricApplyImport() {
  if (!rubricImport) return;
  const n = rubricImport.next;
  const filled = rubricState.evalName || rubricState.selectedCodes.length || rubricState.totalScore;
  if (filled && !(await uiConfirm('평가 영역명·성취기준·영역만점을 평가계획 값으로 바꿉니다. 채점기준 행은 남은 성취기준 것만 유지됩니다. 계속할까요?', { okLabel: '바꾸기' }))) return;
  rubricState.evalName = n.evalName;
  rubricState.selectedCodes = n.selectedCodes;
  rubricState.totalScore = n.totalScore;
  rubricState.rubricRows = (rubricState.rubricRows || []).filter(x => n.selectedCodes.includes(x.code));
  rubricImport = null;
  rubricSave(); rubricRerender();
  uiToast('평가계획의 수행평가를 불러왔습니다.');
}
function rubricImportHtml() {
  const perfs = planCtx.consume('evalPerfs') || [];
  if (!perfs.length) return '<p class="rubric-import-none">평가계획에 수행평가 항목을 만들면 여기서 불러올 수 있습니다.</p>';
  const sel = '<label class="rubric-import-label">평가계획의 수행평가에서 불러오기 <select class="eval-select" data-onchange="rubric:pickPerf"><option value="">선택</option>'
    + perfs.map((p, i) => '<option value="' + i + '"' + (rubricImport && rubricImport.idx === i ? ' selected' : '') + '>' + esc(p.name) + ' · ' + (Number(p.ratio) || 0) + '%</option>').join('') + '</select></label>';
  if (!rubricImport) return '<div class="rubric-import">' + sel + '</div>';
  const n = rubricImport.next;
  const line = (k, from, to) => '<li><span>' + k + '</span> ' + (from ? '<s>' + esc(from) + '</s> → ' : '') + '<strong>' + esc(to || '—') + '</strong></li>';
  return '<div class="rubric-import">' + sel
    + '<ul class="rubric-import-diff" aria-label="불러올 값 미리보기">'
    + line('평가 영역명', rubricState.evalName !== n.evalName ? rubricState.evalName : '', n.evalName)
    + line('성취기준', rubricState.selectedCodes.length ? rubricState.selectedCodes.length + '개' : '', n.selectedCodes.length + '개 ' + (n.selectedCodes.length ? '(' + n.selectedCodes.join(', ') + ')' : ''))
    + line('영역만점', rubricState.totalScore && String(rubricState.totalScore) !== n.totalScore ? rubricState.totalScore + '점' : '', (n.totalScore || '—') + '점 (반영 비율 기준)')
    + line('학기', '', n.semester + '학기')
    + '</ul><div class="rubric-import-btns"><button class="pbtn pri" data-onclick="rubric:applyImport">적용</button><button class="pbtn sec" data-onclick="rubric:cancelImport">취소</button></div></div>';
}
function rubricRerender() {
  if (!document.getElementById('main').querySelector('.eval-wrap')) return;
  if (evalPlanSubtab !== 'rubric') return;
  document.getElementById('main').innerHTML = renderRubric();
}
async function rubricReset() {
  if (!(await uiConfirm('루브릭 설정이 초기화됩니다. 계속할까요?'))) return;
  rubricStore.remove();
  rubricState = rubricLoad();
  rubricRerender();
}
export function rubricOpenModal(extraCodes = []) {
  openStdPicker({
    title: '성취기준 선택',
    hint: extraCodes.length ? '담은 기준과 기존 선택을 함께 표시했습니다. 확인을 누르면 적용됩니다.' : '',
    subjectIdx: rubricState.subjectIdx,
    lockSubject: true,
    preselected: [...new Set([...rubricState.selectedCodes, ...extraCodes])],
    selectAll: true,
    onConfirm: async (codes) => {
      const removed = rubricState.rubricRows.filter(row => !codes.includes(row.code));
      if (removed.length && !(await uiConfirm('선택을 해제한 성취기준 ' + removed.length + '개의 채점 행을 삭제할까요?', {okLabel:'삭제하고 적용'}))) return;
      if (removed.length) rubricState.rubricRows = rubricState.rubricRows.filter(row => codes.includes(row.code));
      rubricState.selectedCodes = codes;
      if (rubricState.generated && codes.length && rubricState.totalScore) {
        rubricGenerate(); // 같은 기준의 기존 채점 행은 유지하고 추가한 기준에만 빈 행을 만든다.
        return;
      }
      rubricSave();
      rubricRerender();
    }
  });
}
function rubricSetEvalName(v)  { rubricState.evalName = v; rubricSave(); rubricUpdateLabel('rubricNameView', v); }
function rubricUpdateLabel(id, value) {
  const output = document.getElementById(id);
  if (output) output.textContent = value || '미입력';
}
function rubricScoreList(entries) {
  return entries.flatMap(entry => entry.rows.map(row => parseInt(row.score)))
    .filter(Number.isFinite).sort((a,b) => b - a).map(s => s + '점').join(' · ') || '미입력';
}
function rubricMaxLabel(entry) {
  const max = entry.rows.reduce((m, row) => Math.max(m, parseInt(row.score) || 0), 0);
  return max ? '최고 ' + max + '점' : '';
}
function refreshRubricPreview() {
  const preview = document.querySelector('.rubric-preview-area');
  if (!preview) return;
  const fragment = document.createElement('template');
  fragment.innerHTML = renderRubric();
  preview.replaceWith(fragment.content.querySelector('.rubric-preview-area'));
}
function rubricSetTotal(v)     { rubricState.totalScore = v; rubricSave(); refreshRubricPreview(); }
function rubricSetBase(v)      { rubricState.baseScore = v; rubricSave(); refreshRubricPreview(); }
function rubricSetTask(v)      { rubricState.task = v; rubricSave(); rubricUpdateLabel('rubricTaskView', v); }
function rubricAddRow(code) {
  const entry = (rubricState.rubricRows || []).find(function(r) { return r.code === code; });
  if (entry) { entry.rows.push({ score: '', text: '' }); rubricSave(); rubricRerender(); }
}
async function rubricRemoveRow(code, idx) {
  const entry = (rubricState.rubricRows || []).find(function(r) { return r.code === code; });
  const row = entry?.rows[idx];
  if (!row || entry.rows.length < 2) return;
  if ((row.score || row.text) && !(await uiConfirm((idx + 1) + '행에 입력한 점수와 채점기준을 삭제할까요?', {okLabel:'행 삭제'}))) return;
  if (entry.rows[idx] !== row || !rubricState.rubricRows.includes(entry)) return;
  entry.rows.splice(idx, 1);
  rubricSave();
  rubricRerender();
}
function rubricSetRowScore(code, idx, v) {
  const entry = (rubricState.rubricRows || []).find(function(r) { return r.code === code; });
  if (!entry?.rows[idx]) return;
  entry.rows[idx].score = v;
  rubricSave();
  const entries = rubricState.rubricRows;
  rubricUpdateLabel('rubricScores', rubricScoreList(entries));
  const label = document.querySelectorAll('.rubric-row-max')[entries.indexOf(entry)];
  if (label) label.textContent = rubricMaxLabel(entry);
}
function rubricSetRowText(code, idx, v) {
  const entry = (rubricState.rubricRows || []).find(function(r) { return r.code === code; });
  if (entry && entry.rows[idx] !== undefined) { entry.rows[idx].text = v; rubricSave(); }
}
function rubricSetBaseText(code, v) {
  const entry = (rubricState.rubricRows || []).find(function(r) { return r.code === code; });
  if (entry) { entry.baseText = v; rubricSave(); }
}
function rubricGenerate() {
  if (!rubricState.selectedCodes.length) { uiToast('성취기준을 먼저 선택해주세요.', { isErr: true }); return; }
  if (!rubricState.totalScore) { uiToast('영역만점을 입력해주세요.', { isErr: true }); return; }
  const existingMap = {};
  (rubricState.rubricRows || []).forEach(function(r) { existingMap[r.code] = r; });
  rubricState.rubricRows = rubricState.selectedCodes.map(function(code) {
    return existingMap[code] || { code: code, baseText: '답안을 작성하였으나 수행 조건을 만족하지 못함.', rows: [{ score: '', text: '' }] };
  });
  rubricState.generated = true;
  rubricSave();
  rubricRerender();
}
function rubricRemoveCode(code) {
  rubricState.selectedCodes = rubricState.selectedCodes.filter(function(c) { return c !== code; });
  rubricState.rubricRows = (rubricState.rubricRows || []).filter(function(r) { return r.code !== code; });
  rubricSave();
  rubricRerender();
}
async function rubricCopyHTML(html, btnId, label) {
  if (!html) return;
  const btn = document.getElementById(btnId);
  const ok = await clipboardWriteHTML(html);
  if (ok) {
    if (btn) { btn.textContent = '복사됨!'; setTimeout(function() { btn.textContent = label; }, 1500); }
  } else {
    uiToast('복사에 실패했습니다. 브라우저 권한을 확인해주세요.', { isErr: true });
  }
}
function rubricCopyTable1() { rubricCopyHTML(rubricBuildTableHTML('table1'), 'rubricCopyBtn1', '① 성취수준표 복사'); }
function rubricCopyTable2() { rubricCopyHTML(rubricBuildTableHTML('table2'), 'rubricCopyBtn2', '② 채점 루브릭 복사'); }

function rubricBuildTableHTML(target) {
  const codes = rubricState.selectedCodes;
  if (!codes.length) return '';
  const LEVELS = ['A','B','C','D','E'];
  const total = parseInt(rubricState.totalScore) || 0;
  const base  = parseInt(rubricState.baseScore)  || 0;
  const CS = 'border:1px solid #000;padding:6px 8px;font-family:\'Pretendard\',\'맑은 고딕\',sans-serif;font-size:10pt;vertical-align:top';
  const TH = 'border:1px solid #000;padding:6px 8px;font-family:\'Pretendard\',\'맑은 고딕\',sans-serif;font-size:10pt;background:#f5f5f5;font-weight:700;text-align:center;vertical-align:middle';
  const CC = CS + ';text-align:center;vertical-align:middle;font-weight:600';
  const HF = 'font-weight:700;margin-right:6px';

  // 표1
  const t1head = '<tr><td colspan="3" style="' + CS + ';background:#f9f9f9">'
    + '<span style="' + HF + '">평가 영역명</span>' + esc(rubricState.evalName)
    + '&nbsp;&nbsp;<span style="' + HF + '">영역만점</span>' + total + '점'
    + '&nbsp;&nbsp;<span style="' + HF + '">학기</span>' + rubricState.semester + '학기'
    + '</td></tr>'
    + '<tr><td colspan="3" style="' + CS + ';background:#f9f9f9">'
    + '<span style="' + HF + '">수행과제</span>' + esc(rubricState.task)
    + '</td></tr>'
    + '<tr><th style="' + TH + ';width:22%">성취기준</th><th style="' + TH + ';width:4%">등급</th><th style="' + TH + '">성취기준별 성취수준</th></tr>';
  const t1body = codes.map(function(code) {
    const lvls = (ALL_ITEMS[code] || {}).levels || {};
    const txt = findTextByCode(code);
    return LEVELS.map(function(lv, li) {
      const cc = li === 0
        ? '<td rowspan="5" style="' + CC + ';word-break:keep-all;min-width:110px">'
          + esc(code) + (txt ? '<br><span style="font-weight:400;font-size:10.5pt">' + esc(txt) + '</span>' : '') + '</td>'
        : '';
      return '<tr>' + cc
        + '<td style="' + TH + ';width:4%">' + lv + '</td>'
        + '<td style="' + CS + '">' + esc(lvls[lv] || '') + '</td></tr>';
    }).join('');
  }).join('');
  const table1 = '<table style="border-collapse:collapse;width:100%;table-layout:fixed;font-family:\'Pretendard\',\'맑은 고딕\',sans-serif;margin-bottom:20pt">'
    + '<colgroup><col style="width:22%"><col style="width:4%"><col></colgroup>'
    + '<tbody>' + t1head + t1body + '</tbody></table>';

  // 표2
  const rr = rubricState.rubricRows || [];
  const allScores = [];
  rr.forEach(function(e) { e.rows.forEach(function(r) { const s=parseInt(r.score); if (!isNaN(s)) allScores.push(s); }); });
  allScores.sort(function(a,b){ return b-a; });

  const t2body = rr.map(function(entry) {
    const txt = findTextByCode(entry.code);
    const maxS = entry.rows.reduce(function(m,r){ return Math.max(m,parseInt(r.score)||0); },0);
    const label = esc(txt || entry.code) + (maxS > 0 ? '(' + maxS + '점)' : '');
    const span = entry.rows.length + 1;
    const rowsHtml = entry.rows.map(function(row, ri) {
      const cc = ri === 0 ? '<td rowspan="' + span + '" style="' + CC + ';vertical-align:middle;min-width:120px">' + label + '</td>' : '';
      return '<tr>' + cc
        + '<td style="' + CS + ';text-align:center">' + esc(String(row.score)) + (row.score !== '' ? '점' : '') + '</td>'
        + '<td style="' + CS + '">' + esc(row.text) + '</td></tr>';
    }).join('');
    const baseRow = '<tr>'
      + '<td style="' + CS + ';text-align:center;background:#FEF9C3;font-weight:700">' + base + '점</td>'
      + '<td style="' + CS + ';background:#FEF9C3">' + esc(entry.baseText || '') + '</td></tr>';
    return rowsHtml + baseRow;
  }).join('');
  const footerScores = allScores.map(function(s){ return s + '점'; }).join('  ');
  const t2foot = '<tr><td style="' + TH + '">합산 배점</td>'
    + '<td colspan="2" style="' + CS + ';font-size:9pt">'
    + footerScores + (base ? '&nbsp;&nbsp;기본점수: ' + base + '점' : '')
    + '</td></tr>';
  const table2 = '<table style="border-collapse:collapse;width:100%;table-layout:fixed;font-family:\'Pretendard\',\'맑은 고딕\',sans-serif">'
    + '<colgroup><col style="width:22%"><col style="width:10%"><col></colgroup>'
    + '<thead><tr>'
    + '<th style="' + TH + '">평가요소</th>'
    + '<th style="' + TH + '">배점</th>'
    + '<th style="' + TH + '">수행수준 (채점기준)</th>'
    + '</tr></thead><tbody>' + t2body + '</tbody>'
    + '<tfoot>' + t2foot + '</tfoot></table>';

  if (target === 'table1') return table1;
  if (target === 'table2') return table2;
  return table1 + table2;
}

// ── 정기시험 출제 계획 ──────────────────────────────────────

function renderRubric() {
  const codes  = rubricState.selectedCodes;
  const LEVELS = ['A','B','C','D','E'];
  const selectedBadges = codes.length
    ? codes.map(function(c) {
        return '<span class="lp-code-badge rubric-code-badge">' + esc(c)
          + '<button class="lp-code-del" data-onclick="rubric:removeCode" data-args="' + esc(JSON.stringify([c])) + '" aria-label="' + esc(c) + ' 제거">×</button></span>';
      }).join('')
    : '<span class="eval-std-empty-hint">선택된 성취기준이 없습니다</span>';


  const settingsHtml = '<div class="eval-settings">'
    + '<div class="eval-settings-title">루브릭 설정 <span class="eval-settings-sub">과목·학기는 위 기준을 따릅니다</span></div>'
    + rubricImportHtml()
    + '<div class="eval-settings-row">'
    + '<div class="eval-field"><span class="eval-label">성취기준</span>'
    + '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">'
    + '<button class="pbtn sec" data-onclick="rubric:openModal">성취기준 선택</button>'
    + '<div style="display:flex;flex-wrap:wrap;gap:4px">' + selectedBadges + '</div>'
    + '</div></div>'
    + '</div>'
    + '<div class="eval-settings-row">'
    + '<div class="eval-field"><label class="eval-label" for="rubricName">평가 영역명</label>'
    + '<input class="eval-input-text" id="rubricName" type="text" value="' + esc(rubricState.evalName) + '" data-oninput="rubric:evalName" placeholder="예: 알고리즘 설계 프로젝트"></div>'
    + '<div class="eval-field"><label class="eval-label" for="rubricTotal">영역만점</label>'
    + '<input class="eval-number" id="rubricTotal" type="number" min="1" value="' + esc(String(rubricState.totalScore)) + '" data-oninput="rubric:total" placeholder="예: 20"></div>'
    + '<div class="eval-field"><label class="eval-label" for="rubricBase">기본점수</label>'
    + '<input class="eval-number" id="rubricBase" type="number" min="0" value="' + esc(String(rubricState.baseScore)) + '" data-oninput="rubric:base" placeholder="예: 5"></div>'
    + '</div>'
    + '<div class="eval-settings-row">'
    + '<div class="eval-field" style="flex:1"><label class="eval-label" for="rubricTask">수행과제</label>'
    + '<textarea class="eval-element-textarea" id="rubricTask" style="height:56px" data-oninput="rubric:task" placeholder="수행과제를 입력하세요">' + esc(rubricState.task) + '</textarea></div>'
    + '</div>'
    + '<div class="eval-settings-row">'
    + '<button class="eval-gen-btn" data-onclick="rubric:generate">루브릭 생성</button>'
    + '<button class="pbtn sec" data-onclick="rubric:reset">초기화</button>'
    + '</div>'
    + '</div>';

  let contentSection;
  if (!rubricState.generated || !codes.length) {
    contentSection = codes.length
      ? '<div class="eval-empty">영역만점을 입력하고 "루브릭 생성" 버튼을 눌러주세요.</div>'
      : emptySteps(['성취기준 선택', '루브릭 생성', '채점기준 작성 후 표 복사']);
  } else {
    const total = parseInt(rubricState.totalScore) || 0;
    const base  = parseInt(rubricState.baseScore)  || 0;

    // 화면은 기준별로 읽고 편집한다. 문서 붙여넣기는 rubricBuildTableHTML의 독립 표를 사용한다.
    const table1 = `<section class="rubric-table-wrap" aria-labelledby="rubricLevelsTitle">
      <h3 id="rubricLevelsTitle" class="rubric-table-title">성취기준별 성취수준</h3>
      <dl class="rubric-meta">
        <div><dt>평가 영역명</dt><dd id="rubricNameView">${esc(rubricState.evalName || '미입력')}</dd></div>
        <div><dt>영역 만점</dt><dd>${total}점</dd></div>
        <div><dt>학기</dt><dd>${esc(rubricState.semester)}학기</dd></div>
        <div><dt>수행과제</dt><dd id="rubricTaskView">${esc(rubricState.task || '미입력')}</dd></div>
      </dl>
      ${codes.map(code => {
        const levels = ALL_ITEMS[code]?.levels || {};
        return `<details class="rubric-levels" open>
          <summary><strong>${esc(code)}</strong> ${esc(findTextByCode(code))}</summary>
          <dl>${LEVELS.map(lv => `<div><dt>${lv}</dt><dd>${esc(levels[lv] || '—')}</dd></div>`).join('')}</dl>
        </details>`;
      }).join('')}
    </section>`;

    const rr = rubricState.rubricRows || [];
    const table2 = `<section class="rubric-table-wrap" aria-labelledby="rubricEditTitle">
      <h3 id="rubricEditTitle" class="rubric-table-title">세부 채점 루브릭</h3>
      ${rr.map((entry, index) => {
        const aCode = esc(JSON.stringify([entry.code]));
        const name = esc(entry.code);
        return `<section class="rubric-edit" aria-labelledby="rubricEntry_${index}">
          <h4 id="rubricEntry_${index}"><strong>${name}</strong> ${esc(findTextByCode(entry.code) || '')}
            <span class="rubric-row-max">${rubricMaxLabel(entry)}</span>
          </h4>
          ${entry.rows.map((row, ri) => {
            const aRow = esc(JSON.stringify([entry.code, ri]));
            const prefix = name + ' ' + (ri + 1) + '행 ';
            return `<div class="rubric-edit-row">
              <label>배점(점)
                <input type="number" class="rubric-score-input" min="0" value="${esc(String(row.score))}"
                  aria-label="${prefix}배점(점)" data-oninput="rubric:rowScore" data-args="${aRow}">
              </label>
              <label>채점기준
                <textarea rows="2" class="rubric-text-input" aria-label="${prefix}채점기준"
                  data-oninput="rubric:rowText" data-args="${aRow}">${esc(String(row.text))}</textarea>
              </label>
              ${entry.rows.length > 1 ? `<button class="rubric-remove" data-onclick="rubric:removeRow" data-args="${aRow}" aria-label="${prefix}삭제">삭제</button>` : ''}
            </div>`;
          }).join('')}
          <button class="pbtn sec" data-onclick="rubric:addRow" data-args="${aCode}" aria-label="${name} 행 추가">+ 행 추가</button>
          <label class="rubric-base-label">기본점수 ${base}점
            <textarea rows="2" class="rubric-text-input" aria-label="${name} 기본점수 기준" data-oninput="rubric:baseText" data-args="${aCode}">${esc(entry.baseText || '')}</textarea>
          </label>
        </section>`;
      }).join('')}
      <p class="rubric-breakdown">합산 배점 <span id="rubricScores" role="status">${rubricScoreList(rr)}</span> · 기본점수 ${base}점</p>
    </section>`;

    const t1block = '<div class="rubric-table-block">'
      + table1
      + '<div class="rubric-block-actions">'
      + '<button class="pbtn pri" id="rubricCopyBtn1" data-onclick="rubric:copy1">① 성취수준표 복사</button>'
      + '</div>'
      + '</div>';
    const t2block = '<div class="rubric-table-block">'
      + table2
      + '<div class="rubric-block-actions">'
      + '<button class="pbtn pri" id="rubricCopyBtn2" data-onclick="rubric:copy2">② 채점 루브릭 복사</button>'
      + '</div>'
      + '</div>';
    contentSection = '<div class="rubric-preview-area">'
      + '<div class="rubric-preview-cols">' + t1block + t2block + '</div>'
      + '</div>';
  }

  return '<div class="eval-wrap plan-page">'
    + pageHead('수업/평가계획', '수행평가 루브릭 설계', '성취기준별 성취수준표와 세부 채점 루브릭을 만들어 한글/워드로 복사합니다.')
    + settingsHtml + contentSection + '</div>';
}

export { renderRubric };
export const __rubricTest = { fromPerf: rubricFromPerf, state: () => rubricState };

// ── 이벤트 위임 등록 (인라인 핸들러 대체 — window 전역 노출 불필요) ──
registerActions('click', {
  'rubric:openModal':  function() { rubricOpenModal(); },
  'rubric:applyImport':  function() { rubricApplyImport(); },
  'rubric:cancelImport': function() { rubricImport = null; rubricRerender(); },
  'rubric:generate':   function() { rubricGenerate(); },
  'rubric:reset':      function() { rubricReset(); },
  'rubric:removeCode': function(el, e, code) { rubricRemoveCode(code); },
  'rubric:addRow':     function(el, e, code) { rubricAddRow(code); },
  'rubric:removeRow':  function(el, e, code, idx) { rubricRemoveRow(code, idx); },
  'rubric:copy1':      function() { rubricCopyTable1(); },
  'rubric:copy2':      function() { rubricCopyTable2(); },
});
registerActions('input', {
  'rubric:evalName': function(el) { rubricSetEvalName(el.value); },
  'rubric:total':    function(el) { rubricSetTotal(el.value); },
  'rubric:base':     function(el) { rubricSetBase(el.value); },
  'rubric:task':     function(el) { rubricSetTask(el.value); },
  'rubric:rowScore': function(el, e, code, idx) { rubricSetRowScore(code, idx, el.value); },
  'rubric:rowText':  function(el, e, code, idx) { rubricSetRowText(code, idx, el.value); },
  'rubric:baseText': function(el, e, code) { rubricSetBaseText(code, el.value); },
});
registerActions('change', {
  'rubric:pickPerf': function(el) { if (el.value === '') { rubricImport = null; rubricRerender(); } else rubricPickPerf(el.value); },
});
