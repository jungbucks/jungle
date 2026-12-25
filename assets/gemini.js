// --- Gemini API 공용 헬퍼 (ES Module) ---
// codevar.js, aiidea.js 등 AI 기능이 공유하는 호출/키관리 로직
import { esc, kubaiIcon, clipboardWriteText, showCopied, registerActions, uiToast } from './utils.js';

const GEMINI_MODEL = 'gemini-3.8-flash'; // 2.5는 2026-10부터 기존 사용자만 접근 가능 → 새 키도 되는 정식 Flash로
const KEY_STORAGE = 'jungle_gemini_api_key';
const KEY_LEGACY = 'gemini_api_key';
const KEY_OPT_IN = 'jungle_gemini_key_opt_in'; // 키와 함께 백업에서 제외
let memoryKey = '', rememberKey = false, loaded = false;

// 저장된 API 키 로드 (구 키 → 신 키 1회 마이그레이션 포함)
export function loadGeminiKey() {
  if (loaded) return memoryKey;
  loaded = true;
  try {
    memoryKey = localStorage.getItem(KEY_STORAGE) || localStorage.getItem(KEY_LEGACY) || '';
    rememberKey = localStorage.getItem(KEY_OPT_IN) === '1';
    if (!rememberKey) localStorage.removeItem(KEY_STORAGE);
    localStorage.removeItem(KEY_LEGACY);
  } catch(e) { rememberKey = false; }
  return memoryKey;
}

// 두 도구의 요청문은 현재 화면에서만 만든다. 복사와 외부 전송은 별도 동작이다.
export function promptPreviewHtml(hint) {
  return `<section class="prompt-preview" aria-labelledby="promptTitle">
    <div class="prompt-head"><h3 id="promptTitle">요청문 미리보기</h3>
      <button type="button" class="prompt-copy" id="promptCopy" data-onclick="gem:copyPrompt" disabled>${kubaiIcon('copy')}<span>요청문 복사</span></button>
    </div>
    <p id="promptEmpty">${esc(hint)}</p>
    <pre id="promptText" tabindex="0" aria-label="복사할 요청문" hidden></pre>
    <div class="prompt-guide">
      <strong>다른 AI에서 사용하는 방법</strong>
      <p>요청문을 복사해 평소 쓰는 AI에 붙여넣으세요. 복사할 때는 입력 내용이 외부로 전송되지 않습니다.</p>
    </div>
  </section>`;
}

// 같은 탭에서도 입력이나 학교급·언어가 바뀌면 이전 응답은 현재 초안의 결과가 아니다.
export function currentPromptCheck() {
  const preview = document.getElementById('promptText');
  const text = preview?.textContent;
  return () => preview?.isConnected && preview.textContent === text;
}

export function updatePrompt(text) {
  const out = document.getElementById('promptText');
  if (!out) return;
  if (out.textContent !== text) {
    const result = document.querySelector('.gemini-results');
    if (result) result.style.display = 'none';
  }
  out.textContent = text;
  out.hidden = !text;
  document.getElementById('promptEmpty').hidden = !!text;
  document.getElementById('promptCopy').disabled = !text;
  const example = document.getElementById('promptExample');
  if (example) example.hidden = !!text;
}

registerActions('click', { 'gem:copyPrompt': async btn => {
  const out = document.getElementById('promptText');
  if (!out?.textContent) return;
  if (await clipboardWriteText(out.textContent)) showCopied(btn);
  else if (out.isConnected) {
    out.focus();
    window.getSelection()?.selectAllChildren(out);
    uiToast('자동 복사가 차단됐습니다. 선택된 요청문을 직접 복사해 주세요.', { isErr:true });
  }
} });

// 직접 생성만 키가 필요하다. API 키는 요청문 미리보기·클립보드에 섞지 않는다.
export function geminiKeyPanelHtml(generateButton) {
  const key = loadGeminiKey();
  return `<details class="gemini-key-panel">
    <summary>Gemini로 바로 생성 <span>개인 API 키 필요</span></summary>
    <div class="gemini-body">
      <div class="codevar-apikey-label-row">
        <label class="eval-label" for="geminiKeyInput">Gemini API 키</label>
        <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" class="codevar-apilink">키 발급 페이지 열기 ↗</a>
      </div>
      <input type="password" id="geminiKeyInput" class="codevar-apikey-input" placeholder="개인 API 키 입력" value="${esc(key)}" autocomplete="off" spellcheck="false" data-oninput="gem:key" aria-describedby="geminiKeyPrivacy">
      <div class="gemini-key-actions">
        <label><input type="checkbox" id="geminiRememberKey" data-onchange="gem:remember"${rememberKey ? ' checked' : ''}> 이 기기에 키 저장 (개인 PC 전용)</label>
        <button type="button" class="codevar-key-del" data-onclick="gem:delKey">저장된 키 삭제</button>
      </div>
      <p id="geminiKeyPrivacy">두 AI 도구가 같은 키를 씁니다. 기본 설정에서는 새로고침하면 키가 사라집니다. <strong>공용 PC에서는 키를 저장하지 마세요.</strong></p>
      <div class="gemini-generate">${generateButton}<p>생성 버튼을 누르면 키와 입력 내용이 Google로 전송됩니다.</p></div>
    </div>
  </details>`;
}
// 생성 버튼을 누를 때 읽는다: 입력칸 값(있으면 저장) → 없으면 저장된 키
export function readGeminiKey() {
  const el = document.getElementById('geminiKeyInput');
  const v = el && el.value ? el.value.trim() : '';
  if (el) { saveGeminiKey(v, rememberKey); return v; }
  return loadGeminiKey();
}

export function saveGeminiKey(key, persist = false) {
  loaded = true; memoryKey = key; rememberKey = persist;
  try {
    localStorage.removeItem(KEY_LEGACY);
    if (persist && key) {
      localStorage.setItem(KEY_STORAGE, key);
      localStorage.setItem(KEY_OPT_IN, '1');
    } else {
      localStorage.removeItem(KEY_STORAGE);
      localStorage.removeItem(KEY_OPT_IN);
    }
  } catch(e) {
    rememberKey = false;
    uiToast('키 저장 상태를 변경하지 못했습니다. 공용 PC라면 브라우저의 사이트 데이터를 삭제해 주세요.', { isErr: true });
    return false;
  }
  return true;
}

// 공용 PC 대비 — 저장된 키를 완전히 제거 (구 키 포함)
export function clearGeminiKey() {
  const removed = saveGeminiKey('', false);
  const checkbox = document.getElementById('geminiRememberKey');
  if (checkbox) checkbox.checked = false;
  return removed;
}

registerActions('input', { 'gem:key': el => saveGeminiKey(el.value.trim(), rememberKey) });
registerActions('change', { 'gem:remember': el => {
  const input = document.getElementById('geminiKeyInput');
  saveGeminiKey(input ? input.value.trim() : loadGeminiKey(), el.checked);
  el.checked = rememberKey;
} });
registerActions('click', { 'gem:delKey': () => {
  const removed = clearGeminiKey();
  const input = document.getElementById('geminiKeyInput');
  if (input) input.value = '';
  if (removed) uiToast('API 키를 지웠습니다.');
} });

// JSON 응답을 요구하는 Gemini 호출. 파싱된 객체를 반환하고, 실패 시 사용자용 메시지로 throw.
export async function geminiGenerateJSON({ apiKey, systemPrompt, userPrompt, model = GEMINI_MODEL }) {
  // 키는 URL 쿼리 대신 헤더로 전송 — 프록시/보안장비 로그에 키가 남는 것을 방지
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      signal: globalThis.AbortSignal?.timeout?.(90000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: userPrompt }] }],
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: { responseMimeType: 'application/json' }
      })
    }
  );
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(`HTTP ${res.status}: ${(errData && errData.error && errData.error.message) || res.statusText}`);
  }
  const data = await res.json();
  const text = data && data.candidates && data.candidates[0] &&
    data.candidates[0].content && data.candidates[0].content.parts &&
    data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
  if (!text) throw new Error('AI 응답이 비어 있습니다. 잠시 후 다시 시도해 주세요.');
  try {
    return JSON.parse(text);
  } catch(e) {
    throw new Error('응답을 파싱할 수 없습니다. 잠시 후 다시 시도해 주세요.');
  }
}
