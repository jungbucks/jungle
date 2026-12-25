import { esc, clipboardWriteText, registerActions, showCopied, uiToast } from './utils.js';
import { geminiGenerateJSON, geminiKeyPanelHtml, readGeminiKey, promptPreviewHtml, updatePrompt, currentPromptCheck } from './gemini.js';
import { collected } from './collect.js';

let aiideaGrade = '중학교';
let aiideaTime  = '1차시';
let aiideaCount = 3;
let _aiideaResults = null;
let _collectedOpen = false;

export function prepareIdea(items) {
  aiideaSetGrade(items[0].sid === 'middle' ? '중학교' : '고등학교');
  const topic = document.getElementById('aiideaTopic');
  topic.value = items.map(it => it.code + ' ' + it.text).join('\n');
  updateIdeaPrompt();
  topic.focus({preventScroll:true});
}

function gradeBtn(g)  { return `<button class="codevar-lang-btn aiidea-opt-btn${aiideaGrade===g?' active':''}" aria-pressed="${aiideaGrade===g}" data-opt="grade" data-value="${g}" data-onclick="ai:grade" data-args="${esc(JSON.stringify([g]))}">${g}</button>`; }
function timeBtn(t)   { return `<button class="codevar-lang-btn aiidea-opt-btn${aiideaTime===t?' active':''}" aria-pressed="${aiideaTime===t}" data-opt="time" data-value="${t}" data-onclick="ai:time" data-args="${esc(JSON.stringify([t]))}">${t}</button>`; }
function countBtn(n)  { return `<button class="codevar-lang-btn aiidea-opt-btn${aiideaCount===n?' active':''}" aria-pressed="${aiideaCount===n}" data-opt="count" data-value="${n}" data-onclick="ai:count" data-args="[${n}]">${n}개</button>`; }

function renderAiIdea() {
  _collectedOpen = false;

  const skelCards = [0,1,2].map(() =>
    `<div class="aiidea-skel-card">
      <div class="aiidea-skel-bar"></div>
      <div class="aiidea-skel-body">
        <div class="aiidea-skel-hd"></div>
        <div class="aiidea-skel-line" style="width:70%"></div>
        <div class="aiidea-skel-line" style="width:55%"></div>
        <div class="aiidea-skel-line" style="width:80%"></div>
      </div>
    </div>`).join('');

  return `<div class="aiidea-wrap">
    <div class="ov-head">
      <span class="ov-eyebrow" style="color:var(--ovr-dark);background:var(--ovr-soft)">AI 도구</span>
      <h2 class="ov-h2">AI 수업 아이디어</h2>
      <p class="ov-sub">수업 주제와 차시를 정하면 활동 방법과 준비물을 묻는 요청문이 만들어집니다.</p>
    </div>
    <div class="ai-workspace">
    <div class="eval-settings ai-compose">

      <div class="eval-settings-row">
        <div class="eval-field">
          <span class="eval-label">학교급</span>
          <div class="codevar-lang-group" role="group" aria-label="학교급">
            ${['중학교','고등학교'].map(gradeBtn).join('')}
          </div>
        </div>
        <div class="eval-field">
          <span class="eval-label">수업 시수</span>
          <div class="codevar-lang-group" role="group" aria-label="수업 시수">
            ${['1차시','2차시','3차시 이상'].map(timeBtn).join('')}
          </div>
        </div>
        <div class="eval-field">
          <span class="eval-label">아이디어 수</span>
          <div class="codevar-lang-group" role="group" aria-label="아이디어 수">
            ${[3,4,5].map(countBtn).join('')}
          </div>
        </div>
      </div>

      <div class="eval-settings-row">
        <div class="eval-field" style="width:100%">
          <div class="aiidea-topic-header">
            <label class="eval-label" for="aiideaTopic">성취기준 코드 또는 수업 주제</label>
            <button class="aiidea-collect-toggle" id="aiideaCollectToggle" data-onclick="ai:collected" aria-controls="aiideaCollectedPanel" aria-expanded="false">
              담은 기준 불러오기 <span id="aiideaCollectArrow">▾</span>
            </button>
          </div>

          <div id="aiideaCollectedPanel" class="aiidea-collected-panel" style="display:none"></div>

          <textarea id="aiideaTopic" class="codevar-textarea" rows="6" data-oninput="ai:input" aria-describedby="aiInputNote"
            placeholder="예를 들어, 카드로 정렬 알고리즘의 비교 횟수 알아보기"></textarea>
          <div class="ai-example"><button id="promptExample" type="button" data-onclick="ai:example">정렬 수업 예시 넣기</button>
            <p id="aiInputNote">학생 이름이나 개인 정보는 제외하세요.</p></div>
        </div>
      </div>
    </div>
    ${promptPreviewHtml('주제를 입력하거나 담은 성취기준을 불러오세요. 학교급과 수업 시수에 맞춰 요청문이 바뀝니다.')}
    </div>
    ${geminiKeyPanelHtml('<button id="aiideaBtn" class="aiidea-gen-btn" data-onclick="ai:generate">아이디어 생성</button>')}
    <div id="aiideaError" class="codevar-error" role="alert" style="display:none"></div>
    <div id="aiideaSkeleton" class="aiidea-skeleton" style="display:none">${skelCards}</div>
    <div id="aiideaResults" class="gemini-results" role="region" aria-label="생성 결과" style="display:none">
      <div id="aiideaCards" class="aiidea-cards"></div>
    </div>
  </div>`;
}

function updateIdeaPrompt() {
  const topic = document.getElementById('aiideaTopic')?.value.trim();
  updatePrompt(topic ? `${aiideaGrade} 정보 수업에서 ${aiideaTime} 동안 진행할 활동을 ${aiideaCount}개 제안해 주세요.

수업 주제 또는 성취기준
${topic}

각 활동마다 학습 목표, 준비물, 학생이 할 일과 예상 소요 시간을 정리해 주세요. 수업 마지막에 배운 내용을 확인할 질문도 하나씩 넣어 주세요. 성취기준 원문이 제공되지 않았다면 임의로 인용하지 마세요.` : '');
  aiideaHideError();
}

function ideaOption(opt, value) {
  document.querySelectorAll('.aiidea-opt-btn[data-opt="' + opt + '"]').forEach(b => {
    const active = b.dataset.value === String(value);
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  updateIdeaPrompt();
}
function aiideaSetGrade(v) { aiideaGrade = v; ideaOption('grade', v); }
function aiideaSetTime(v) { aiideaTime = v; ideaOption('time', v); }
function aiideaSetCount(v) { aiideaCount = v; ideaOption('count', v); }

// ── collected standards picker ────────────────────────────────────────────
function aiideaToggleCollected() {
  _collectedOpen = !_collectedOpen;
  const panel = document.getElementById('aiideaCollectedPanel');
  const arrow = document.getElementById('aiideaCollectArrow');
  if (!panel) return;
  document.getElementById('aiideaCollectToggle').setAttribute('aria-expanded', String(_collectedOpen));
  if (_collectedOpen) {
    panel.style.display = '';
    if (arrow) arrow.textContent = '▴';
    aiideaRenderCollectedPanel(panel);
  } else {
    panel.style.display = 'none';
    if (arrow) arrow.textContent = '▾';
  }
}

function aiideaRenderCollectedPanel(panel) {
  if (!collected.length) {
    panel.innerHTML = `<div class="aiidea-collected-empty">담은 성취기준이 없습니다. 성취기준 검색에서 필요한 기준을 담아보세요.</div>`;
    return;
  }

  // group by subject
  const groups = {};
  collected.forEach(c => {
    if (!groups[c.sid]) groups[c.sid] = [];
    groups[c.sid].push(c);
  });

  const html = Object.entries(groups).map(([sid, items]) => {
    const subj = SUBJECTS.find(s => s.id === sid);
    const name = subj ? subj.name : sid;
    const chips = items.map(it =>
      `<button class="aiidea-std-pick"
        data-onclick="ai:pickStd" data-args="${esc(JSON.stringify([it.code, it.text]))}"
        title="${esc(it.text)}">
        <span class="aiidea-std-pick-code">${esc(it.code)}</span>
        <span class="aiidea-std-pick-text">${esc(it.text.length > 30 ? it.text.slice(0,30)+'…' : it.text)}</span>
      </button>`
    ).join('');
    return `<div class="aiidea-collected-group">
      <div class="aiidea-collected-subj">${esc(name)}</div>
      <div class="aiidea-collected-chips">${chips}</div>
    </div>`;
  }).join('');

  panel.innerHTML = `<div class="aiidea-collected-inner">
    <div class="aiidea-collected-hint">클릭하면 입력창에 추가됩니다</div>
    ${html}
  </div>`;
}

function aiideaPickStd(code, text) {
  const ta = document.getElementById('aiideaTopic');
  if (!ta) return;
  const line = code + ' ' + text;
  ta.value = ta.value ? ta.value.trimEnd() + '\n' + line : line;
  updateIdeaPrompt();
  ta.focus();
}

// ── generate ──────────────────────────────────────────────────────────────
async function aiideaGenerate() {
  const topicEl  = document.getElementById('aiideaTopic');
  if (!topicEl) return;

  const apiKey = readGeminiKey();
  const topic  = topicEl.value.trim();

  if (!apiKey) { aiideaShowError('Gemini API 키를 입력해주세요.'); return; }
  if (!topic)  { aiideaShowError('성취기준 코드나 수업 주제를 입력해주세요.'); return; }

  const current = currentPromptCheck();
  aiideaSetLoading(true);
  aiideaHideError();
  document.getElementById('aiideaResults').style.display = 'none';

  const sysPrompt = `당신은 대한민국 정보 교과 전문 수업 설계 컨설턴트입니다.
교사가 제공하는 성취기준 또는 수업 주제를 바탕으로 실질적이고 창의적인 수업 활동 아이디어를 제안합니다.
각 아이디어는 교사가 바로 수업에 적용할 수 있을 만큼 구체적으로 작성하세요.
반드시 아래 JSON 스키마 형식으로만 응답하세요.`;

  const userPrompt = `성취기준 또는 수업 주제: ${topic}
대상: ${aiideaGrade}
수업 시수: ${aiideaTime}

위 내용을 바탕으로 수업 활동 아이디어 ${aiideaCount}가지를 제안해주세요.

다음 JSON 형식으로만 응답하세요:
{
  "ideas": [
    {
      "title": "활동 이름 (짧고 명확하게)",
      "type": "활동 유형 (개인활동/모둠활동/프로젝트/토의토론/실습 중 택1)",
      "description": "활동 설명 — 학생이 무엇을 어떻게 하는지 2~3문장으로",
      "materials": "필요한 도구나 자료 (없으면 '별도 준비물 없음')",
      "tips": "교사를 위한 수업 운영 팁 1~2문장"
    }
  ]
}`;

  try {
    const parsed = await geminiGenerateJSON({ apiKey, systemPrompt: sysPrompt, userPrompt });
    if (!current()) return;
    if (!Array.isArray(parsed?.ideas) || !parsed.ideas.length || parsed.ideas.some(item => !item?.title)) throw new Error('응답 형식이 올바르지 않습니다. 다시 시도해 주세요.');
    aiideaRenderCards(parsed.ideas);
  } catch(e) {
    if (current()) aiideaShowError(e.name === 'TimeoutError' ? '응답이 늦어 요청을 멈췄습니다. 다시 시도하거나 요청문을 복사해 주세요.' : e.message);
  } finally {
    if (topicEl.isConnected) aiideaSetLoading(false);
  }
}

function aiideaSetLoading(on) {
  const btn  = document.getElementById('aiideaBtn');
  const skel = document.getElementById('aiideaSkeleton');
  if (btn)  { btn.setAttribute('aria-busy', String(on)); btn.disabled = on; btn.textContent = on ? '생성 중...' : '아이디어 생성'; }
  if (skel) skel.style.display = on ? '' : 'none';
}
function aiideaShowError(msg) {
  const el = document.getElementById('aiideaError');
  if (el) { el.textContent = msg; el.style.display = ''; }
}
function aiideaHideError() {
  const el = document.getElementById('aiideaError');
  if (el) el.style.display = 'none';
}

// ── render result cards ───────────────────────────────────────────────────
function aiideaRenderCards(ideas) {
  _aiideaResults = ideas;
  const cardsEl   = document.getElementById('aiideaCards');
  const resultsEl = document.getElementById('aiideaResults');
  if (!cardsEl || !resultsEl) return;

  cardsEl.innerHTML = ideas.map((idea, i) => {
    return `<div class="aiidea-card">
      <div class="aiidea-card-hd">
        <span class="aiidea-card-num">아이디어 ${i + 1}</span>
        <span class="aiidea-card-type">${esc(idea.type || '')}</span>
      </div>
      <div class="aiidea-card-title">${esc(idea.title)}</div>
      <div class="aiidea-card-section">
        <div class="aiidea-section-label">활동 설명</div>
        <div class="aiidea-section-body">${esc(idea.description)}</div>
      </div>
      <div class="aiidea-card-section">
        <div class="aiidea-section-label">필요 자료</div>
        <div class="aiidea-section-body">${esc(idea.materials)}</div>
      </div>
      <div class="aiidea-card-section aiidea-card-tips">
        <div class="aiidea-section-label">교사 팁</div>
        <div class="aiidea-section-body">${esc(idea.tips)}</div>
      </div>
      <div class="aiidea-card-footer">
        <button class="aiidea-copy-btn" aria-label="아이디어 ${i+1} 복사" data-onclick="ai:copyCard" data-args="[${i}]">복사</button>
      </div>
    </div>`;
  }).join('');

  resultsEl.style.display = '';
}

async function aiideaCopyCard(i) {
  if (!_aiideaResults || !_aiideaResults[i]) return;
  const idea = _aiideaResults[i];
  const text = [
    `[${idea.type}] ${idea.title}`,
    '',
    `활동 설명\n${idea.description}`,
    '',
    `🛠 필요 자료\n${idea.materials}`,
    '',
    `교사 팁\n${idea.tips}`,
  ].join('\n');
  const btn = document.querySelectorAll('.aiidea-copy-btn')[i];
  if (await clipboardWriteText(text)) { if (btn) showCopied(btn); }
  else uiToast('복사하지 못했습니다. 내용을 선택해 직접 복사해 주세요.', {isErr:true});
}

export { renderAiIdea };

// ── 이벤트 위임 등록 (인라인 핸들러 대체) ──
registerActions('input', { 'ai:input':updateIdeaPrompt });
registerActions('click', {
  'ai:example': () => {
    const el = document.getElementById('aiideaTopic');
    if (!el.value.trim()) el.value = '숫자 카드 5장을 정렬하는 두 가지 방법을 실습하고, 비교 횟수를 기록해 서로 설명하기';
    updateIdeaPrompt();
    el.focus();
  },
  'ai:grade':     function(el, e, g) { aiideaSetGrade(g); },
  'ai:time':      function(el, e, t) { aiideaSetTime(t); },
  'ai:count':     function(el, e, n) { aiideaSetCount(n); },
  'ai:generate':  function() { aiideaGenerate(); },
  'ai:copyCard':  function(el, e, i) { aiideaCopyCard(i); },
  'ai:collected': function() { aiideaToggleCollected(); },
  'ai:pickStd':   function(el, e, code, text) { aiideaPickStd(code, text); },
});
