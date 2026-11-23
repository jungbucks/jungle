// --- Gemini API 공용 헬퍼 (ES Module) ---
// codevar.js, aiidea.js 등 AI 기능이 공유하는 호출/키관리 로직
import { registerActions, uiToast } from './utils.js';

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

// AI 도구 공용 키 입력 패널 — 코드 변형 생성기·AI 수업 아이디어가 같은 자리·같은 저장 키(jungle_gemini_api_key)를 쓴다
export function geminiKeyPanelHtml() {
  const k = loadGeminiKey().replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return `<div class="eval-settings gemini-key-panel">
    <div class="codevar-apikey-label-row">
      <label class="eval-label" for="geminiKeyInput">Gemini API Key&nbsp;<span class="codevar-free-badge">무료</span> <span class="gemini-key-shared">AI 도구 두 개가 함께 씁니다</span></label>
      <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" class="codevar-apilink">API 키가 없으신가요? →</a>
    </div>
    <input type="password" id="geminiKeyInput" class="codevar-apikey-input" placeholder="여기에 Gemini API 키를 붙여넣으세요" value="${k}" autocomplete="off" spellcheck="false" data-oninput="gem:key">
    <label><input type="checkbox" id="geminiRememberKey" data-onchange="gem:remember"${rememberKey ? ' checked' : ''}> 이 기기에 키 저장 (개인 PC에서만)</label>
    <div class="codevar-apikey-foot">
      <em class="codevar-apikey-privacy">키와 입력 내용은 요청할 때 Google로 전송됩니다. 기본적으로 키는 이 탭에서만 유지되며 새로고침하면 사라집니다. <strong class="codevar-apikey-warn">공용 PC에서는 기기에 저장하지 마세요.</strong></em>
      <button type="button" class="codevar-key-del" data-onclick="gem:delKey">저장된 키 삭제</button>
    </div>
  </div>`;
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
  }
}

// 공용 PC 대비 — 저장된 키를 완전히 제거 (구 키 포함)
export function clearGeminiKey() {
  saveGeminiKey('', false);
  const checkbox = document.getElementById('geminiRememberKey');
  if (checkbox) checkbox.checked = false;
}

registerActions('input', { 'gem:key': el => saveGeminiKey(el.value.trim(), rememberKey) });
registerActions('change', { 'gem:remember': el => {
  const input = document.getElementById('geminiKeyInput');
  saveGeminiKey(input ? input.value.trim() : loadGeminiKey(), el.checked);
  el.checked = rememberKey;
} });

// JSON 응답을 요구하는 Gemini 호출. 파싱된 객체를 반환하고, 실패 시 사용자용 메시지로 throw.
export async function geminiGenerateJSON({ apiKey, systemPrompt, userPrompt, model = GEMINI_MODEL }) {
  // 키는 URL 쿼리 대신 헤더로 전송 — 프록시/보안장비 로그에 키가 남는 것을 방지
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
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
    console.warn('Gemini raw response:', text);
    throw new Error('응답을 파싱할 수 없습니다. 잠시 후 다시 시도해 주세요.');
  }
}
