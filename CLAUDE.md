# 정글(JunGLE) — 하위 모델 개발 플레이북

> 정보 교사용 올인원 웹앱 · 배포 **https://jgle.kr** (GitHub Pages, git 저장소 있음) · 순수 정적 SPA(빌드도구·npm 없음, 바닐라 ES 모듈 + CSS 1파일).
> **이 문서가 진입점.** 깊은 이력/백로그는 `ROADMAP.md`, 디자인 규칙은 `DESIGN.md`, 애매할 때 판단은 `DECISIONS.md`, 옛 상세 규칙 원본은 `CLAUDE.archive.md`.
> **🔥 현재 최우선(2026-07-12): E-BOOK 만료 링크 정리(ROADMAP §5-2 = §0 U4).** 단, 48개 전수 점검서 하드 다운(404) 0건 — "소프트 로트"(200인데 특정 책만 내려감)만 남아 응급은 아니며, 확인·교체는 사용자 몫. 나머지 최우선 2개(성적 산출기 v2·계산 단위 테스트)는 ✅ 완료. 상세·다음 순위는 ROADMAP §5(**2026-07-14에 3개월 실행 로드맵으로 갱신** — §4·§7과 충돌 시 §5 우선).
> 이 프로젝트는 최근 JS가 다수 파일로 분화됨. **아래 매핑 표를 믿되, 수정 전 실제 파일을 한 번 더 열어 확인**(추측 금지).

## 구조 (2026-12-26 갱신)

- **로드 순서**: `<head>`의 `theme-init.js`(classic, 첫 페인트 전 다크 테마 결정 — modulepreload 대상 아님) → index.html 하단 `data.js`(classic) → `boot.js`(classic) → `app.js`(`type=module`). 나머지 assets/*.js는 app.js가 import하는 ES 모듈. index.html의 modulepreload 목록이 프리로드를 관리한다.
- **데이터**: 전부 `assets/data.js`(classic script, `const` 전역). ACHIEVEMENTS·SUBJECTS·CONTENT_SYS(내용 체계, 키 "과목id||영역명")·HS_SUBJECTS·RECOMMENDED_SITES·SW_DATA·APPSTORE_APPS 등. `boot.js`가 이 전역들을 `window.*`로 브리지.
- **CSP**: `script-src 'self'`(인라인 전면 차단). connect-src = self + generativelanguage.googleapis.com(Gemini) + date.nager.at(공휴일).

## 기능 → 파일 매핑 (가장 중요 — "무엇을 고치려면 어디를 여는가")

| 고치려는 것 | 파일 |
|---|---|
| 성취기준·과목·사이트·앱 **데이터** | `assets/data.js` (+ 새 키는 boot.js 브리지 확인) |
| 홈 표지·도구 목록·최근 작업 | `assets/home.js`와 `assets/state.js`의 NAV·OV_SUBTABS·PLAN_TOOLS·AI_TOOLS. 표지와 업무 바로가기는 `index.html`에 두고 메뉴와 목록은 `node tools/shell.mjs`로 동기화한다. 이어서 작업하기는 planctx의 lesson·evalProgress를 읽는다. |
| 성취기준 관련 기준·수업 자료 | `assets/resources.js`의 relatedFor·studyPaths·studyTools, `std-map/data/graph-data.js`의 개념 태그, `std-map/index.html#code=…`로 선택 |
| 라우터·탭·검색·모바일 메뉴·브라우저 제목·초기화 | `assets/app.js`. 자료실만 펼치고 820px 미만에서 모바일 메뉴로 전환한다. 도구 탭과 서랍은 `short`, 홈과 문서 제목은 `label`을 우선한다. 성취기준 탭은 `SUBJECTS`의 과목명과 선택 유형을 사용한다. |
| 교육과정 개요·과목 비교·선택과목 가이드 | `assets/overview.js`. 영역과 개수는 SUBJECTS에서 읽고, 난이도와 수강 순서는 참고 의견으로 구분한다. |
| 편성 시뮬레이터 | `assets/simulator.js` |
| 성취기준 다중선택 공용 모달 | `assets/stdpicker.js` |
| 담은 성취기준 패널 | `assets/collect.js` |
| 성취수준 모달 | `assets/achv.js` |
| 수업/평가계획 공통 기준(과목·학기·학년도)·(과목:학기) 슬롯 저장소·도구 간 데이터 제공자 | `assets/planctx.js` (2026-10 — 각 도구는 `slotStore`로 저장, 서로는 `provide`/`consume`로 읽음, 가져오기는 미리보기+확인) |
| 수업계획 / 평가계획 | `assets/lessonplan.js` / `assets/evalplan.js`(서브탭 상태 `evalPlanSubtab` 원천) |
| 루브릭 / 정기시험 출제 | `assets/rubric.js` / `assets/regexam.js` |
| 성적 산출기 / 차시 계산기 | `assets/gradecalc.js` / `assets/chasi.js` |
| 코드 변형 생성기 / AI 수업 아이디어 (메인 메뉴 "AI 도구", 해시 `#ai:codevar`·`#ai:idea` — `#ai` 단독은 인공지능 기초 과목) | `assets/codevar.js` / `assets/aiidea.js` (키 입력은 gemini.js `geminiKeyPanelHtml` 공용) |
| 두 AI 도구의 요청문 미리보기·복사 및 선택형 Gemini 직접 생성 | `assets/gemini.js`. 입력과 예시, 복사에는 키와 네트워크가 필요 없다. |
| 교과서 / 앱스토어 / 자료실(사이트·도구) | `assets/textbook.js` / `assets/appstore.js` / `assets/resources.js` |
| 백업·복원 | `assets/backup.js` (BACKUP_KEYS 화이트리스트) |
| 검색창 타자 애니메이션 | `assets/searchfx.js` |
| 공용 유틸(esc·클립보드·registerActions·uiToast·uiConfirm·setAccent) | `assets/utils.js` |
| 파생 상수 | `assets/state.js` |
| 데이터 전역 브리지 + SW 등록 | `assets/boot.js` |
| 정글 스타일과 적용 범위 | `assets/style.css`의 `:root`, 다크 토큰, 표지, `#main.workspace`. 검색 화면은 별도 범위다. 은하는 `std-map/map.css`를 쓴다. |
| 캐시 전략·CSP·정적 셸 | `sw.js` / `index.html` / `tools/shell.mjs` |
| 브라우저 검사 | `tools/site-ui-tests.mjs`, `tools/standards-ui-tests.mjs`, `tools/resources-ui-tests.mjs`. 실행 환경은 [검증 안내](tools/README.md)를 따른다. |
| 배포 전 검증기 | `tools/verify.mjs`([1]~[4] 정적 + [5]·[6] 호출) + `tools/test.mjs`(계산 단위 테스트, verify [5]가 호출) + `tools/render.mjs`(화면 카탈로그) + `tools/invariants.mjs`(렌더 불변식 규칙, verify [6]이 호출) |

## 선생님 웹앱 썸네일 다시 찍기 (2026-11)

앱 목록 = `assets/data.js`의 `APPSTORE_APPS`(url·thumb), 이미지 = `images/apps/<id>.png`(1120×630 PNG, 16:9). 손으로 찍지 말고 `tools/app-shots.mjs`(로컬 전용 — 사이트엔 안 들어감)로 실제 앱을 헤드리스 Edge로 찍는다.

1. `node tools/app-shots.mjs --list` → id·대상 파일·앱별 설정 확인
2. `node tools/app-shots.mjs --out .app-shots` → 미리보기(사이트 이미지 안 건드림) + `.app-shots/_sheet.png` 모아보기를 **눈으로 확인**(빈 화면·안내창·로딩 표시)
3. 이상하면 파일 위쪽 `SHOTS`에 앱별 설정(scroll·click·hide·storage·viewport·wait·skip)을 넣고 2번 반복
4. `node tools/app-shots.mjs`(일부만: `--only sort-lab,cipher`) → `images/apps/` 덮어쓰기 → verify → 캐시 +1 → 커밋

- 새 앱을 등재할 때 thumb은 `images/apps/<id>.png`로 적고 sw.js ASSETS에도 넣는다(먼저 찍고 등록).
- Playwright·sharp는 정글에 없으므로 다른 폴더에서 빌려 쓴다(기본 `D:/Works/token_economy`·`D:/Works/sih26`의 node_modules, 바꾸려면 `JUNGLE_PLAYWRIGHT`·`JUNGLE_SHARP`). 브라우저는 1개만 띄우고 끝나면 닫는다.

## 절대 규칙 (하위 모델이 자주 실수하는 곳)

1. **모든 수정 후 `node tools/verify.mjs`** — ⚙️ **2026-07-17부터 git pre-commit 훅이 자동 강제**(원본 `tools/pre-commit` → `.git/hooks/`에 설치됨. 새 클론이면 복사 필요. `--no-verify` 우회 금지 — 5a69e3f가 verify 생략 커밋이었던 재발 방지). 6항목(import 정합성/문법/그래프 로드+init/SW 프리캐시 존재/**[5] 계산 단위 테스트**/**[6] 렌더 불변식**) 통과 못 하면 배포 금지. 새 DOM API를 쓰면 verify.mjs의 DOM 스텁에도 추가. **계산 로직(gradecalc·chasi·evalplan)을 고치면 `tools/test.mjs`에 케이스를 먼저/함께 추가**할 것 — 실무 사고 방지선. 테스트용 export는 `__gcTest`/`__chasiTest`/`__evalTest`(앱은 render 함수만 씀). chasi는 로컬 날짜 키를 사용한다. `tools/workflow-tests.mjs`에서 한국·UTC·미국 시간대의 월 경계·제외일과 CSV·복사·과목 선택 흐름도 검증한다(verify [5] 자동 실행).
2. **배포 묶음마다 `sw.js`의 `CACHE = 'jungle-vNN'` +1** (한 묶음이면 한 번만). 이후 `node tools/shell.mjs`로 index.html의 스타일시트 주소도 동기화한다. 구 서비스 워커가 이전 CSS를 반환하지 않도록 버전별 주소를 쓴다.
3. **파일 추가/이름변경 시 두 곳 동시 갱신**: `sw.js`의 ASSETS 배열 + `index.html`의 modulepreload 목록. 빠뜨리면 verify가 잡거나 로딩 워터폴 부활.
4. **ACHIEVEMENTS 키 접미사 체계**: 고등 `_고`, 정보과학 `_cs`(utils.js `cid` 헬퍼가 `domainName+'_고'/'_cs'` 생성, 현재 line 252). 새 과목 추가 시 **키 충돌부터 확인**. 데이터는 data.js.
5. **색상 hex 하드코딩 금지 → `:root` 토큰만.** 예외: 클립보드로 한글(HWP)/워드에 붙여넣는 HTML을 만드는 코드(`achv.js`, `rubric.js`, `evalplan.js` 표 미리보기)는 CSS 변수가 해석 안 되므로 **리터럴 hex 유지**. data.js의 과목별 색 데이터도 그대로.
6. **복사 기능은 한글 붙여넣기 호환 최우선**: 탭 구분값(TSV)·빈 줄 제거, 필요 시 clipboardWriteHTML(스타일 인라인).
7. **새 화면 글자 크기**는 보조 문구 13px 이상, 본문 15~16px, 작은 화면 입력 16px 이상을 쓴다. 조작 영역은 44px를 기본으로 한다.
8. **인라인 이벤트 핸들러(onclick=) 금지** — CSP에 조용히 차단됨. `data-onclick`/`-oninput`/`-onchange` + utils `registerActions()` 위임. 인라인 `<script>`도 금지(외부 파일 + ASSETS + modulepreload 등록).
9. **첫 페인트 = 최종 레이아웃**(규칙 10): index.html 정적 셸(탭·홈 상단)이 renderTabs()/renderHome() 출력과 동일. **메뉴 순서·묶음의 원천은 `state.js` NAV 하나** — 바꾼 뒤 `node tools/shell.mjs`로 정적 셸을 다시 만든다(불변식 static-shell-matches-render가 어긋남을 잡는다, 2026-10).
10. **브랜드**: 'JunGLE'(Jun 소문자+GLE 대문자)·잎 로고 = `--brand` 딥그린. 구글 패러디(무지개 4색·"행운을 믿어요") 복원 금지. 새 아이콘은 이모지 대신 stroke SVG(lucide 계열).
11. **용어**: 정보교과서에 검정교과서 없음 → "인정교과서"가 올바름.
12. **파일 임의 통합/재구성 금지.** 위 매핑의 분리 기준(도구 1개 = 파일 1개, 공용은 utils/state)을 따라 배치. app.js·evalplan.js는 상태 결합이 깊어 더 쪼개지 말 것.
13. **결함을 고치면 그 결함을 잡았을 규칙을 함께 추가한다** → `tools/invariants.mjs`. 규칙에는 한글 `왜`와 **일부러 깨진 `가짜` 화면**을 반드시 붙인다(가짜가 없으면 규칙이 죽어도 알 수 없다). 화면 종류를 새로 만들면 `tools/render.mjs`의 `EXPECTED_MIN`에 최소 장수를 등록한다. 이 순환이 없으면 규칙 수는 첫날 이후 늘지 않는다. ⚠️ **한계**: 이 하네스는 아직 렌더 함수를 *부르는 쪽*(`app.js`의 `data-args`/호출부 표현식)까지는 못 지킨다 — `render.mjs`가 그 표현식을 베껴 직접 넘기는 1단계 구조라, 호출부 자체가 깨지는 재발은 2단계 `domainHeader`가 렌더할 때까지 못 잡는다(상세: `docs/superpowers/specs/2026-08-08-update-workflow-design.md`).

## 작업 절차 (모든 기능 추가 시)

1. 매핑 표에서 대상 파일 찾고 → **실제 파일을 열어 확인**(추측 금지).
2. 변경 계획을 **3줄 이내로 요약해 사용자 확인**. 새 파일 vs 기존 확장 판단은 `DECISIONS.md`.
3. 구현은 **파일 단위 최소 diff**(사용자에게 코드 인라인으로 쏟지 말 것) → `node tools/verify.mjs` → 결과 보고.
4. 배포 = **git commit 후 push까지 바로 한다**(원격 연결됨 — 홈 결정 로그 2026-07-24 "원격이 연결된 프로젝트는 push 자동 OK", 2026-11-02 이 줄도 그에 맞춤). verify(pre-commit)가 통과한 커밋만 올린다. **부분 업로드 절대 금지**(JS·index.html·sw.js는 한 묶음 — 2026-07-07 부분배포 사고 전력).

## localStorage 키 (신규 추가 시 backup.js BACKUP_KEYS도 갱신)

수업/평가계획 도구 키(`jungle_lesson_plan`·`jungle_evalplan`·`jungle_rubric`·`jungle_regexam`·`jungle_chasi`)는 v102부터 `<도구 키>/<과목id>:<학기>`에 변경분만 독립 저장한다. 값 `null`은 삭제 표시다. 옛 단일 객체는 v2로 한 번 옮긴다. 기존 `{ v:2, slots: { "<과목id>:<학기>": 데이터 } }` 문서에서 변경분이 없는 과목을 읽고 백업도 이 형식으로 합친다. 복원 시 대상 도구의 독립 키도 함께 교체·롤백한다. 공통 기준은 `jungle_plan_ctx`.


`jungle_last_backup`(마지막 백업 시각) · `jungle_backup_nag`(백업 권유 배너 since·dismissedAt) · `jungle_collected`(2026-10 이전 `collected` — collect.js가 첫 로드 때 옮기고 삭제, 옛 백업 파일의 `collected`도 복원 시 변환) · `jungle_rubric` · `jungle_lesson_plan`(v2 행 형식 — lessonplan.js `lpMigrate`) · `jungle_evalplan` · `jungle_regexam` · `jungle_gradecalc`(반영비율·동점자 설정만 — **학생 점수·번호는 비영속**) · `jungle_chasi` · `jungle_darkmode` · `jungle_visited` · `jungle_last_used` · Gemini 키(gemini.js, 기본 탭 메모리·기기 저장은 명시적 선택·삭제버튼·헤더 전송). Gemini 키와 저장 선택 플래그는 백업 제외. 백업/저장소 형식은 utils.js validStoredState로 검증하며, tools/security-tests.mjs를 verify가 실행한다.

## 형제 프로젝트 (별도 폴더·별도 배포 — 정글 규칙 끌어오지 말 것, **각 폴더의 CLAUDE.md가 그 프로젝트의 진입점**)

| 폴더 | 내용 | 상태 (2026-07-11) |
|---|---|---|
| `code-drop` | Python 타이핑 게임 (비기너~고급 4난이도, v1.2 점진 패치 중) | 완성·rAF 심 프로브 보유 |
| `data-science` | 데이터 과학 4단원 학습 시리즈 | **라이브** jungbucks.github.io/data-science + 앱스토어 등록 |
| `sw-life` | 소프트웨어와 생활 5단원 시리즈 (데과의 형제, 웜 무드) | **라이브** jungbucks.github.io/sw-life (07-15 확인) |
| `sort-lab` | 한눈에 보는 정렬 실험실 (카드 5장 스텝 시각화) | **라이브** jungbucks.github.io/sort-lab (07-15 확인) |
| `cipher` | 암호의 세계 — 암호학 시각화 단일 HTML (6탭·브루트포스·해시) | 로컬 커밋 완료·**GitHub 저장소 생성 대기**(리모트 설정됨), 앱스토어 v29 등록 |
| `poke-ethics` | 포케 딜레마 (AI 윤리, Moral Machine 무해화) + **연구 트랙**(논문) | v1.0 + 연구 문서 6종·파일럿 도구, 배포 보류 |
| `lightcal` | 바탕화면 반투명 캘린더 위젯 (PS+WinForms) | v0.1, 실사용 검증 대기 |
| `info-kachu` | 정보카츄 개인 서랍 (팔레트는 해당 프로젝트의 CLAUDE.md 참고) | 재구축 완료 |
| 홈 폴더 | `python-tutorial.html`·`info_science_master.html` 단일 교육 페이지 | 완성 |
| 참고 | `ml-lecture`(src→dist 빌드)·`markdown`(Obsidian 가이드) | 자체 CLAUDE.md 보유 |

## 문서 상호 참조

- **CLAUDE.md**(이 문서): 구조·매핑·절대 규칙·절차 — 최우선 진입점.
- **[DESIGN.md 2판](DESIGN.md)**은 화면을 만들거나 바꾸기 전에 읽는다. 교사의 첫 조작과 최종 결과를 먼저 정하고 화면 유형별 구성, 색과 글자, 상태·데이터 보호, 출고 조건을 적용한다.
- **DECISIONS.md**: 새 파일 vs 확장, storage 선택, 접근성 최소선, "물어볼 조건" 등 애매할 때의 판단 기준.
- **ROADMAP.md**: 6개월 계획·백로그·기술부채·완료 이력.
- **CLAUDE.archive.md**: 이 문서로 압축되기 전 상세 규칙·이력 원본(참고용).
