import { esc, clipboardWriteText, registerActions, showCopied, uiToast } from './utils.js';
import { geminiGenerateJSON, geminiKeyPanelHtml, readGeminiKey, promptPreviewHtml, updatePrompt, currentPromptCheck } from './gemini.js';

// --- Code Variation Generator ---
let codevarLang = 'Python';
let codevarMode = 'variation'; // 'variation' | 'problem'
let _codevarResults = null;

const modeText = {
  variation: {
    intro: '코드 한 편으로 값 변경, 구조 변경, 두 방식을 조합한 변형을 요청할 수 있습니다.',
    label: '소스 코드',
    action: '변형 생성',
  },
  problem: {
    intro: '문제 조건을 적으면 예시 정답과 풀이가 포함된 문제 3개를 요청할 수 있습니다.',
    label: '문제 요구사항',
    action: '문제 생성',
  },
};
function codePlaceholder() {
  return codevarMode === 'variation' ? codevarLang + ' 코드를 여기에 붙여넣으세요.' : '예를 들어, 반복문으로 최댓값을 찾는 중학교 수준의 문제';
}

function renderCodeVar() {
  const isVar = codevarMode === 'variation';
  const mode = modeText[codevarMode];
  const skelCards = [0, 1, 2].map(() =>
    `<div class="codevar-skel-card">
      <div class="codevar-skel-bar"></div>
      <div class="codevar-skel-body">
        <div class="codevar-skel-hd"></div>
        <div class="codevar-skel-line" style="width:72%"></div>
        <div class="codevar-skel-line" style="width:50%"></div>
        <div class="codevar-skel-code"></div>
      </div>
    </div>`
  ).join('');

  return `<div class="codevar-wrap">
    <div class="ov-head">
      <span class="ov-eyebrow" style="color:var(--ovr-dark);background:var(--ovr-soft)">AI 도구</span>
      <h2 class="ov-h2">코드 변형 생성기</h2>
      <p class="ov-sub" id="codevarIntroSub">${mode.intro}</p>
    </div>
    <div class="ai-workspace">
    <div class="eval-settings ai-compose">
      <div class="eval-settings-row codevar-row-opts">
        <div class="eval-field">
          <span class="eval-label">언어</span>
          <div class="codevar-lang-group" role="group" aria-label="언어">
            <button class="codevar-lang-btn${codevarLang === 'Python' ? ' active' : ''}" aria-pressed="${codevarLang === 'Python'}" data-onclick="cv:lang" data-args="[&quot;Python&quot;]">Python</button>
            <button class="codevar-lang-btn${codevarLang === 'C' ? ' active' : ''}" aria-pressed="${codevarLang === 'C'}" data-onclick="cv:lang" data-args="[&quot;C&quot;]">C</button>
          </div>
        </div>
        <div class="eval-field">
          <span class="eval-label">모드</span>
          <div class="codevar-lang-group" role="group" aria-label="모드">
            <button class="codevar-mode-btn codevar-lang-btn${isVar ? ' active' : ''}" data-mode="variation" aria-pressed="${isVar}" data-onclick="cv:mode" data-args="[&quot;variation&quot;]">코드 변형</button>
            <button class="codevar-mode-btn codevar-lang-btn${!isVar ? ' active' : ''}" data-mode="problem" aria-pressed="${!isVar}" data-onclick="cv:mode" data-args="[&quot;problem&quot;]">문제 생성</button>
          </div>
        </div>
      </div>
      <div class="eval-settings-row">
        <div class="eval-field" style="width:100%">
          <label class="eval-label" for="codevarSource" id="codevarSourceLabel">${mode.label}</label>
          <textarea id="codevarSource" class="codevar-textarea" spellcheck="false" rows="8" data-oninput="cv:input"
            placeholder="${codePlaceholder()}" aria-describedby="aiInputNote"></textarea>
          <div class="ai-example"><button type="button" id="promptExample" data-onclick="cv:example">예시 넣기</button>
            <p id="aiInputNote">학생 정보와 비밀번호, API 키는 제외하세요.</p></div>
        </div>
      </div>
    </div>
    ${promptPreviewHtml('코드나 문제 조건을 입력하세요. 언어와 모드에 맞춰 요청문이 바뀝니다.')}
    </div>
    ${geminiKeyPanelHtml(`<button id="codevarBtn" class="codevar-gen-btn" data-onclick="cv:generate">${mode.action}</button>`)}
    <div id="codevarError" class="codevar-error" role="alert" style="display:none"></div>
    <div id="codevarSkeleton" class="codevar-skeleton" style="display:none">${skelCards}</div>
    <div id="codevarResults" class="gemini-results" role="region" aria-label="생성 결과" style="display:none">
      <div class="codevar-cards" id="codevarCards"></div>
    </div>
  </div>`;
}

// 화면이 살아 있는 동안만 각 모드의 초안을 기억한다. 같은 버튼을 다시 눌러도 글이 지워지지 않는다.
const drafts = new WeakMap();
function updateCodePrompt() {
  const source = document.getElementById('codevarSource').value.trim();
  const variation = codevarMode === 'variation';
  const task = variation
    ? `다음 ${codevarLang} 코드로 정보 수업용 변형 문제 3개를 만들어 주세요.\n\n${source}\n\n첫 번째는 값이나 반복 횟수를, 두 번째는 로직 구조를, 세 번째는 둘 다 바꿔 주세요. 원본에 오류가 있다면 먼저 설명해 주세요.`
    : `다음 조건으로 정보 수업용 ${codevarLang} 문제 3개를 쉬운 순서대로 만들어 주세요.\n\n${source}\n\n각 문제에 학습 목표와 입력·출력 예시를 넣어 주세요.`;
  updatePrompt(source ? task + '\n\n학생용 문제와 교사용 답안을 구분하고, 답안에는 실행 가능한 코드와 풀이, 경계값을 확인할 테스트를 포함해 주세요.' : '');
  codevarHideError();
}
function codevarSetLang(lang) {
  codevarLang = lang;
  document.querySelectorAll('[data-onclick="cv:lang"]').forEach(b => {
    const active = b.textContent.trim() === lang;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  document.getElementById('codevarSource').placeholder = codePlaceholder();
  updateCodePrompt();
}

function codevarSetMode(mode) {
  if (mode === codevarMode) return;
  const ta = document.getElementById('codevarSource');
  const saved = drafts.get(ta) || {};
  saved[codevarMode] = ta.value;
  drafts.set(ta, saved);
  codevarMode = mode;
  document.querySelectorAll('.codevar-mode-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.mode === mode);
    b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  });
  document.getElementById('codevarIntroSub').textContent = modeText[mode].intro;
  document.getElementById('codevarSourceLabel').textContent = modeText[mode].label;
  ta.value = saved[mode] || '';
  ta.placeholder = codePlaceholder();
  const btn = document.getElementById('codevarBtn');
  if (!btn.disabled) btn.textContent = modeText[mode].action;
  document.getElementById('codevarResults').style.display = 'none';
  updateCodePrompt();
}

function codeExample() {
  const ta = document.getElementById('codevarSource');
  if (!ta.value.trim()) ta.value = codevarMode === 'problem'
    ? '반복문과 조건문을 이용해 다섯 정수 중 짝수의 합을 구하기. 음수와 0도 입력할 수 있음.'
    : codevarLang === 'Python'
    ? 'total = 0\nfor n in range(1, 11):\n    if n % 2 == 0:\n        total += n\nprint(total)'
    : '#include <stdio.h>\nint main(void) {\n    int total = 0;\n    for (int n = 1; n <= 10; n++) {\n        if (n % 2 == 0) total += n;\n    }\n    printf("%d", total);\n    return 0;\n}';
  updateCodePrompt();
  ta.focus();
}

async function codevarGenerate() {
  const sourceEl = document.getElementById('codevarSource');
  if (!sourceEl) return;

  const apiKey = readGeminiKey();
  const source = sourceEl.value.trim();
  const isVar = codevarMode === 'variation';

  if (!apiKey) { codevarShowError('API 키를 입력해주세요.'); return; }
  if (!source) { codevarShowError(isVar ? '소스 코드를 입력해주세요.' : '문제 요구사항을 입력해주세요.'); return; }

  const current = currentPromptCheck();
  codevarSetLoading(true);
  codevarHideError();
  document.getElementById('codevarResults').style.display = 'none';

  const sysPrompt = isVar
    ? `당신은 정보 교과 수행평가 및 정기시험 문제를 만드는 전문가입니다.
교사가 제공한 소스 코드를 분석하고, 지정된 변형 방식에 따라 변형된 코드를 생성합니다.
혹시 오타가 있거나 논리적 오류 등이 있으면 적절한 형태로 수정합니다.
반드시 아래 JSON 스키마 형식으로만 응답하세요.`
    : `당신은 정보 교과 수행평가 및 정기시험 문제를 만드는 전문가입니다.
교사가 요청하는 주제와 조건에 맞는 프로그래밍 문제를 생성합니다.
문제 설명은 학생이 읽고 바로 이해할 수 있도록 명확하게 작성하고, 예시 정답 코드는 교육적으로 간결하게 작성합니다.
반드시 아래 JSON 스키마 형식으로만 응답하세요.`;

  const userPrompt = isVar
    ? `다음 ${codevarLang} 코드의 변형 3가지를 생성해주세요.

[원본 코드]
${source}

[변형 규칙]
- 변형1 (값 변경): 코드의 논리 구조는 유지하되, 숫자 리터럴·범위·임계값·반복 횟수 등을 의미 있게 다른 값으로 교체하세요.
- 변형2 (로직 구조 변경): 값은 그대로 두되, 제어 구조를 변경하세요. 예: for↔while, if-else↔삼항연산자, 반복↔재귀, 함수 분리/통합 등.
- 변형3 (복합 변형): 값 변경과 로직 구조 변경을 동시에 적용하세요.

다음 JSON 형식으로만 응답하세요:
{
  "variations": [
    { "title": "변형 1 — 값 변경", "description": "어떤 값을 어떻게 바꿨는지 한 문장", "code": "변형된 전체 소스코드" },
    { "title": "변형 2 — 로직 구조 변경", "description": "어떤 구조를 어떻게 바꿨는지 한 문장", "code": "변형된 전체 소스코드" },
    { "title": "변형 3 — 복합 변형", "description": "값과 구조를 어떻게 바꿨는지 한 문장", "code": "변형된 전체 소스코드" }
  ]
}`
    : `다음 요구사항에 맞는 ${codevarLang} 프로그래밍 문제 3개를 생성해주세요.

[요구사항]
${source}

[생성 규칙]
- 3개의 문제는 쉬운 것부터 어려운 순서로 배치해주세요.
- 문제 설명에는 입력/출력 예시를 포함해주세요.
- 예시 정답 코드는 교육 목적에 맞게 간결하게 작성해주세요.

다음 JSON 형식으로만 응답하세요:
{
  "problems": [
    { "title": "문제 제목", "description": "학생에게 제시할 문제 설명 (입력·출력 예시 포함)", "code": "예시 정답 코드" },
    { "title": "문제 제목", "description": "학생에게 제시할 문제 설명 (입력·출력 예시 포함)", "code": "예시 정답 코드" },
    { "title": "문제 제목", "description": "학생에게 제시할 문제 설명 (입력·출력 예시 포함)", "code": "예시 정답 코드" }
  ]
}`;

  try {
    const parsed = await geminiGenerateJSON({ apiKey, systemPrompt: sysPrompt, userPrompt });
    if (!current()) return;
    if (isVar) {
      if (!Array.isArray(parsed?.variations) || !parsed.variations.length || parsed.variations.some(item => !item?.code)) throw new Error('응답 형식이 올바르지 않습니다. 다시 시도해 주세요.');
      codevarRenderCards(parsed.variations, 'variation');
    } else {
      if (!Array.isArray(parsed?.problems) || !parsed.problems.length || parsed.problems.some(item => !item?.code)) throw new Error('응답 형식이 올바르지 않습니다. 다시 시도해 주세요.');
      codevarRenderCards(parsed.problems, 'problem');
    }
  } catch(e) {
    if (current()) codevarShowError(e.name === 'TimeoutError' ? '응답이 늦어 요청을 멈췄습니다. 다시 시도하거나 요청문을 복사해 주세요.' : e.message);
  } finally {
    if (sourceEl.isConnected) codevarSetLoading(false);
  }
}

function codevarSetLoading(on) {
  const btn = document.getElementById('codevarBtn');
  const isVar = codevarMode === 'variation';
  if (btn) {
    btn.setAttribute('aria-busy', String(on));
    btn.disabled = on;
    btn.textContent = on ? '생성 중...' : (isVar ? '변형 생성' : '문제 생성');
  }
  const skel = document.getElementById('codevarSkeleton');
  if (skel) skel.style.display = on ? '' : 'none';
}

function codevarShowError(msg) {
  const el = document.getElementById('codevarError');
  if (!el) return;
  el.textContent = msg;
  el.style.display = '';
}

function codevarHideError() {
  const el = document.getElementById('codevarError');
  if (el) el.style.display = 'none';
}

function codevarRenderCards(items, mode) {
  const resultsEl = document.getElementById('codevarResults');
  const cardsEl   = document.getElementById('codevarCards');
  if (!resultsEl || !cardsEl) return;
  _codevarResults = items;
  const isVar = mode === 'variation';
  cardsEl.innerHTML = items.map((v, i) => {
    const badge = isVar ? `변형 ${i + 1}` : `문제 ${i + 1}`;
    const descLabel = isVar ? '' : `<div class="codevar-card-desc-label">문제 설명</div>`;
    const codeLabel = isVar ? '' : '<div class="codevar-card-desc-label codevar-answer-label">예시 정답</div>';
    return `<div class="codevar-card">
      <div class="codevar-card-hd">
        <span class="codevar-num-badge">${badge}</span>
        <span class="codevar-card-title">${esc(v.title || '')}</span>
      </div>
      ${descLabel}
      <div class="codevar-card-desc" style="${!isVar ? 'white-space:pre-wrap' : ''}">${esc(v.description || '')}</div>
      <div class="codevar-code-wrap">
        ${codeLabel}
        <div class="codevar-code-hd">
          <span class="codevar-code-lang">${codevarLang}</span>
          <button class="codevar-copy-btn" aria-label="${badge} 코드 복사" data-onclick="cv:copy" data-args="[${i}]">복사</button>
        </div>
        <pre class="codevar-pre"><code>${esc(v.code || '')}</code></pre>
      </div>
    </div>`;
  }).join('');
  resultsEl.style.display = '';
  resultsEl.scrollIntoView({ block: 'nearest' });
}

async function codevarCopy(btn, idx) {
  const code = _codevarResults?.[idx]?.code;
  if (code && await clipboardWriteText(code)) showCopied(btn);
  else uiToast('복사하지 못했습니다. 코드를 선택해 직접 복사해 주세요.', {isErr:true});
}

export { renderCodeVar };

// ── 이벤트 위임 등록 (인라인 핸들러 대체) ──
registerActions('input', { 'cv:input':updateCodePrompt });
registerActions('click', {
  'cv:example':codeExample,
  'cv:lang':     function(el, e, lang) { codevarSetLang(lang); },
  'cv:mode':     function(el, e, mode) { codevarSetMode(mode); },
  'cv:generate': function() { codevarGenerate(); },
  'cv:copy':     function(el, e, i) { codevarCopy(el, i); },

});
