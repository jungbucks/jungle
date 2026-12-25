import { esc, registerActions } from './utils.js';
import { CORE_ELEMENTS } from './state.js';

function dacInit() {
  const acc = document.querySelector('#ds-ai-compare .dac-acc');
  if (!acc) return;
  acc.addEventListener('click', function(e) {
    const head = e.target.closest('.dac-head');
    if (!head) return;
    const item = head.closest('.dac-item');
    const opening = !item.classList.contains('open');
    item.classList.toggle('open');
    head.setAttribute('aria-expanded', opening ? 'true' : 'false');
  });
}

function renderDsAiCompare() {
  return `<div id="ds-ai-compare">
  <header class="ov-head">
    <h2 class="ov-h2">데이터 과학 vs 인공지능 기초</h2>
    <p class="ov-sub">같은 데이터로 한쪽은 현상을 분석하고 다른 쪽은 모델을 학습시킵니다. 수업의 결과물은 어떻게 달라질까요?</p>
  </header>

  <section class="dac-block dac-opening">
    <div class="dac-defs">
      <div class="dac-def is-ds">
        <div class="tag"><span class="dot dot-ds"></span>데이터 과학</div>
        <div class="line">데이터로 세상을 읽는 법</div>
      </div>
      <div class="dac-def is-ai">
        <div class="tag"><span class="dot dot-ai"></span>인공지능 기초</div>
        <div class="line">데이터로 기계를 가르치는 법</div>
      </div>
    </div>
  </section>

  <section class="dac-block">
    <span class="dac-eyebrow">핵심 차이</span>
    <h3 class="dac-h2">관점별 비교</h3>
    <p class="dac-sub">같은 데이터를 다루지만 목적과 결과물이 다릅니다.</p>
    <div class="dac-table">
      <div class="dac-trow head">
        <div class="dac-th metric">관점</div>
        <div class="dac-th ds-col"><span class="dot dot-ds"></span>데이터 과학</div>
        <div class="dac-th"><span class="dot dot-ai"></span>인공지능 기초</div>
      </div>
      <div class="dac-trow">
        <div class="dac-tc metric">중심 질문</div>
        <div class="dac-tc ds" data-label="데이터 과학">데이터에서 의미를 찾는다</div>
        <div class="dac-tc ai" data-label="인공지능 기초">데이터로 모델을 학습시킨다</div>
      </div>
      <div class="dac-trow">
        <div class="dac-tc metric">다루는 모델</div>
        <div class="dac-tc ds" data-label="데이터 과학">통계·회귀 모델 중심</div>
        <div class="dac-tc ai" data-label="인공지능 기초">기계학습·신경망 중심</div>
      </div>
      <div class="dac-trow">
        <div class="dac-tc metric">결과물</div>
        <div class="dac-tc ds" data-label="데이터 과학">분석 보고서·시각화</div>
        <div class="dac-tc ai" data-label="인공지능 기초">동작하는 AI 모델</div>
      </div>
      <div class="dac-trow">
        <div class="dac-tc metric">코딩 비중</div>
        <div class="dac-tc ds" data-label="데이터 과학">분석 도구 활용</div>
        <div class="dac-tc ai" data-label="인공지능 기초">학습·구현 직접 수행</div>
      </div>
    </div>
  </section>

  <section class="dac-block">
    <span class="dac-eyebrow">성취기준 비교</span>
    <h3 class="dac-h2">교육과정 기준으로 본 차이</h3>
    <p class="dac-sub">항목을 눌러 두 과목의 성취기준과 목적이 어떻게 다른지 확인하세요.</p>
    <div class="dac-acc">
      <div class="dac-item">
        <button class="dac-head" type="button" aria-expanded="false">
          <span class="dac-num">①</span>
          <span class="dac-heading-text"><span class="dac-title">데이터 처리</span><span class="dac-preview">품질을 위한 전처리와 학습 준비를 위한 데이터 가공</span></span>
          <svg class="dac-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </button>
        <div class="dac-panel"><div class="dac-panel-inner"><div class="dac-body">
          <div class="dac-pair">
            <div class="dac-card is-ds">
              <div class="who"><span class="dot dot-ds"></span>데이터 과학</div>
              <div class="desc"><span class="dac-code">12데과02-02</span>이상치·결측치·정규화 → 데이터 품질 확보</div>
            </div>
            <div class="dac-card is-ai">
              <div class="who"><span class="dot dot-ai"></span>인공지능 기초</div>
              <div class="desc"><span class="dac-code">12인기02-02</span>데이터 가공·핵심 속성 추출 → 기계학습에 쓸 데이터 준비</div>
            </div>
          </div>
        </div></div></div>
      </div>
      <div class="dac-item">
        <button class="dac-head" type="button" aria-expanded="false">
          <span class="dac-num">②</span>
          <span class="dac-heading-text"><span class="dac-title">데이터 수집</span><span class="dac-preview">편향을 고려한 수집과 학습에 적합한 데이터 선정</span></span>
          <svg class="dac-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </button>
        <div class="dac-panel"><div class="dac-panel-inner"><div class="dac-body">
          <div class="dac-pair">
            <div class="dac-card is-ds">
              <div class="who"><span class="dot dot-ds"></span>데이터 과학</div>
              <div class="desc"><span class="dac-code">12데과02-01</span>편향 방지에 집중</div>
            </div>
            <div class="dac-card is-ai">
              <div class="who"><span class="dot dot-ai"></span>인공지능 기초</div>
              <div class="desc"><span class="dac-code">12인기02-01</span>기계학습에 맞는 데이터 선정</div>
            </div>
          </div>
        </div></div></div>
      </div>
      <div class="dac-item">
        <button class="dac-head" type="button" aria-expanded="false">
          <span class="dac-num">③</span>
          <span class="dac-heading-text"><span class="dac-title">분석·모델링</span><span class="dac-preview">모델의 비교·해석과 학습·성능 평가</span></span>
          <svg class="dac-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </button>
        <div class="dac-panel"><div class="dac-panel-inner"><div class="dac-body">
          <div class="dac-pair">
            <div class="dac-card is-ds">
              <div class="who"><span class="dot dot-ds"></span>데이터 과학</div>
              <div class="desc"><span class="dac-code">12데과03</span>통계 모델 vs 기계학습 모델 비교·해석</div>
            </div>
            <div class="dac-card is-ai">
              <div class="who"><span class="dot dot-ai"></span>인공지능 기초</div>
              <div class="desc"><span class="dac-code">12인기02-03~04</span>모델 선정 후 직접 학습·성능 평가</div>
            </div>
          </div>
        </div></div></div>
      </div>
      <div class="dac-item">
        <button class="dac-head" type="button" aria-expanded="false">
          <span class="dac-num">④</span>
          <span class="dac-heading-text"><span class="dac-title">AI 심화 <span style="font-weight:600;color:var(--g500);font-size:13px;">· 인공지능 기초 고유 영역</span></span><span class="dac-preview">탐색부터 딥러닝까지, AI 세부 내용 살펴보기</span></span>
          <svg class="dac-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </button>
        <div class="dac-panel"><div class="dac-panel-inner"><div class="dac-body">
          <div class="dac-pair">
            <div class="dac-card is-ds">
              <div class="who"><span class="dot dot-ds"></span>데이터 과학</div>
              <div class="desc">분석·모델링 관점은 위 항목에서 비교합니다. 이 항목에서는 인공지능 기초의 AI 세부 내용을 살펴봅니다.</div>
            </div>
            <div class="dac-card is-ai">
              <div class="who"><span class="dot dot-ai"></span>인공지능 기초</div>
              <div class="desc"><span class="dac-code">12인기01</span>지능적 판단·탐색 (전통적 AI)<br><br><span class="dac-code">12인기02-05~06</span>딥러닝·컴퓨터비전·음성인식·자연어처리</div>
            </div>
          </div>
        </div></div></div>
      </div>
      <div class="dac-item">
        <button class="dac-head" type="button" aria-expanded="false">
          <span class="dac-num">⑤</span>
          <span class="dac-heading-text"><span class="dac-title">윤리</span><span class="dac-preview">데이터 활용 결과와 AI 윤리적 딜레마</span></span>
          <svg class="dac-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </button>
        <div class="dac-panel"><div class="dac-panel-inner"><div class="dac-body">
          <div class="dac-pair">
            <div class="dac-card is-ds">
              <div class="who"><span class="dot dot-ds"></span>데이터 과학</div>
              <div class="desc"><span class="dac-code">12데과04-05</span>데이터 활용 결과의 윤리</div>
            </div>
            <div class="dac-card is-ai">
              <div class="who"><span class="dot dot-ai"></span>인공지능 기초</div>
              <div class="desc"><span class="dac-code">12인기03-04</span>AI 활용 사례와 윤리적 딜레마 분석</div>
            </div>
          </div>
        </div></div></div>
      </div>
    </div>
  </section>

  <section class="dac-block">
    <span class="dac-eyebrow">수강 권장 흐름</span>
    <h3 class="dac-h2">이 순서를 추천합니다</h3>
    <p class="dac-sub">기초 → 분석 → 구현 순으로 단계를 밟습니다.</p>
    <div class="dac-flow">
      <div class="dac-step">
        <div class="order">STEP 1</div>
        <div class="name">고등학교 정보</div>
      </div>
      <div class="dac-arrow">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
      </div>
      <div class="dac-step hl">
        <div class="order">STEP 2 · 선행</div>
        <div class="name">데이터 과학</div>
      </div>
      <div class="dac-arrow">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
      </div>
      <div class="dac-step hl">
        <div class="order">STEP 3</div>
        <div class="name">인공지능 기초</div>
      </div>
    </div>
    <div class="dac-flow-note">
      <strong>데이터 과학이 선행인 이유 —</strong> 데이터 과학의 전처리·정규화 개념을 인공지능 기초에서 학습 데이터를 준비할 때 그대로 씁니다.
    </div>
  </section>

  <section class="dac-block">
    <span class="dac-eyebrow">학생 유형</span>
    <h3 class="dac-h2">나에게 맞는 과목은?</h3>
    <p class="dac-sub">관심사와 강점에 따라 어떤 과목이 잘 맞는지 확인해 보세요.</p>
    <div class="dac-types">
      <div class="dac-type is-ds">
        <div class="dac-ico">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
        </div>
        <div class="t-name">데이터 과학이 맞는 학생</div>
        <div class="t-desc">수학·통계를 좋아하고 데이터를 분석·해석하는 데 흥미가 있는 학생.</div>
      </div>
      <div class="dac-type is-ai">
        <div class="dac-ico">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="8" width="16" height="12" rx="2"></rect><path d="M12 8V5a2 2 0 1 0-2 2"></path><line x1="9" y1="14" x2="9" y2="14"></line><line x1="15" y1="14" x2="15" y2="14"></line></svg>
        </div>
        <div class="t-name">인공지능 기초가 맞는 학생</div>
        <div class="t-desc">AI를 직접 만들어보고 싶은 학생. 코딩 경험이 있으면 더 유리합니다.</div>
      </div>
      <div class="dac-together">
        <div class="dac-ico">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
        </div>
        <div>
          <div class="t-name">함께 수강하면</div>
          <div class="t-desc">데이터 준비 → 모델 학습까지, AI 파이프라인 전체를 직접 경험할 수 있습니다.</div>
        </div>
      </div>
    </div>
  </section>
</div>`;
}

// 아래 난이도와 순서는 제작자의 참고 의견. 영역별 개수와 분류는 교육과정 데이터에서 직접 읽는다.
const guideSubjects = [
  { id:'high', step:1, score:2, level:'입문', desc:'정보의 기초 개념과 디지털 소양을 두루 다룹니다.' },
  { id:'sw', step:2, score:2, level:'입문', desc:'일상 속 소프트웨어를 활용해 창작하고 문제를 해결합니다.' },
  { id:'prog', step:2, score:2.5, level:'기초', desc:'기초 문법부터 프로그램을 설계하고 구현하는 실습까지 이어집니다.' },
  { id:'ds', step:3, score:3, level:'중급', desc:'데이터를 모으고 분석하고 시각화하며 통계적 사고를 기릅니다.' },
  { id:'ai', step:4, score:4, level:'고급', desc:'인공지능과 기계학습의 원리를 익히고 프로젝트에 적용합니다.' },
  { id:'cs', step:5, score:5, level:'최고난도', desc:'자료 구조와 알고리즘을 깊이 다뤄 프로그래밍 경험이 도움이 됩니다.' },
];

function guideCourses() {
  return guideSubjects.map(entry => {
    const subject = SUBJECTS.find(s => s.id === entry.id);
    const total = subject.domains.reduce((n,d) => n + d.items.length, 0);
    return {...entry, name:subject.name, category:subject.level, domains:subject.domains, total};
  });
}

function guideChart(course, side) {
  return `<section class="guide-chart" aria-labelledby="guideName_${side}" data-course="${course.id}">
    <header>
      <span>${esc(course.category)}</span>
      <h3 id="guideName_${side}">${esc(course.name)}</h3>
      <p>${course.domains.length}개 영역 · 성취기준 <strong>${course.total}개</strong></p>
    </header>
    <ul>${course.domains.map(d => `<li>
      <span>${esc(d.name)}</span>
      <span class="guide-dots" aria-hidden="true">${'<i></i>'.repeat(d.items.length)}</span>
      <strong>${d.items.length}개</strong>
    </li>`).join('')}</ul>
    <p>${esc(course.desc)}</p>
  </section>`;
}

function guideComparison(courses, first, second) {
  const [a,b] = [first,second].map(id => courses.find(c => c.id === id));
  const count = a.total === b.total
    ? `두 과목 모두 성취기준이 ${a.total}개입니다.`
    : `성취기준 수는 ${esc(a.name)} ${a.total}개, ${esc(b.name)} ${b.total}개입니다.`;
  return `<p class="guide-status" role="status">${count} <span><i aria-hidden="true"></i> 점 하나에 성취기준 1개</span></p>
    <div class="guide-pair">${guideChart(a,'a')}${guideChart(b,'b')}</div>`;
}

function renderSubjectGuide() {
  const courses = guideCourses();
  const picker = (label, id, selected) => `<label for="${id}">${label}
    <select id="${id}" data-onchange="ov:guide" aria-controls="guideComparison">
      ${courses.map(c => `<option value="${c.id}"${c.id===selected?' selected':''}>${esc(c.name)}</option>`).join('')}
    </select>
  </label>`;
  const rows = courses.map(c => `<li>
      <span class="guide-step">${c.step}단계</span>
      <div><strong>${esc(c.name)}</strong><p>${esc(c.desc)}</p></div>
      <span class="guide-level">${c.level} <span>${c.score.toFixed(1)} / 5</span></span>
    </li>`).join('');
  return `<div class="sguide-wrap">
    <header class="ov-head">
      <h2 class="ov-h2">고등학교 선택과목 가이드</h2>
      <p class="ov-sub">${courses.length}개 과목 중 두 과목을 골라 어떤 영역을 배우는지 비교해 보세요.</p>
    </header>
    <div class="guide-pickers">
      ${picker('첫 번째 과목', 'guideFirst', 'ds')}
      ${picker('비교할 과목', 'guideSecond', 'ai')}
    </div>
    <div id="guideComparison">${guideComparison(courses, 'ds', 'ai')}</div>
    <p class="guide-note">성취기준 수는 수업 시수나 난이도를 뜻하지 않습니다.</p>
    <section class="guide-path">
      <h3>수강 권장 순서와 난이도</h3>
      <p>정글 제작자가 제안하는 한 가지 순서입니다. 같은 단계의 과목은 관심에 따라 고르세요. 난이도는 5점 만점의 주관적인 평가입니다.</p>
      <ol>${rows}</ol>
      <button type="button" class="guide-action" data-onclick="app:ovSubtab" data-args='["simulator"]'>학기별로 과목 배치하기 <span aria-hidden="true">→</span></button>
    </section>
  </div>`;
}

function updateSubjectGuide(select) {
  const first = document.getElementById('guideFirst');
  const second = document.getElementById('guideSecond');
  const charts = document.getElementById('guideComparison');
  // 이미 반대편에 있는 과목을 고르면 둘의 자리를 맞바꾼다.
  if (first.value === second.value) {
    const side = select === first ? 0 : 1;
    const previous = charts.querySelectorAll('[data-course]')[side].dataset.course;
    (side ? first : second).value = previous;
  }
  charts.innerHTML = guideComparison(guideCourses(), first.value, second.value);
}

registerActions('change', {'ov:guide': updateSubjectGuide});

function renderCompare(compareSubtab = 'standards') {
  const mid  = SUBJECTS.find(s => s.id === 'middle');
  const high = SUBJECTS.find(s => s.id === 'high');
  const domains = mid.domains.map(d => d.name);
  const summaries = {
    '컴퓨팅 시스템': '중학교는 컴퓨팅 시스템의 동작 원리와 피지컬 컴퓨팅을 다룹니다. 고등학교는 네트워크 구성과 사물인터넷 시스템 설계로 확장합니다.',
    '데이터': '중학교는 데이터의 표현·수집·구조화·해석을 다룹니다. 고등학교는 압축·암호화와 빅데이터 분석으로 확장합니다.',
    '알고리즘과 프로그래밍': '중학교는 문제 추상화와 제어 구조·함수 등 프로그래밍 기초를 다룹니다. 고등학교는 문제 분해·모델링, 정렬·탐색, 다차원 데이터와 클래스로 확장합니다.',
    '인공지능': '중학교는 인공지능의 특성을 이해하고 데이터를 활용해 시스템을 구성·적용합니다. 고등학교는 지능 에이전트와 기계학습 유형을 분석하고 문제 해결에 적용합니다.',
    '디지털 문화': '중학교는 디지털 사회의 규칙과 개인 정보·저작권 보호를 다룹니다. 고등학교는 기술의 영향 분석과 진로 설계, 정보 보호·보안 기술 활용으로 확장합니다.',
  };
  const domainHeader = (domainName, index) => `
    <h3 class="cmp-domain-title" id="cmp-domain-${index}" tabindex="-1"><span class="cmp-domain-dot" aria-hidden="true"></span>${esc(domainName)}</h3>
    <p class="cmp-summary"><strong>핵심 차이</strong>${esc(summaries[domainName] || '')}</p>`;
  const domainNav = `<nav class="cmp-domain-nav" aria-label="비교 영역 바로가기">
    <span class="cmp-domain-nav-label">영역 바로가기</span>
    <div class="cmp-domain-links">${domains.map((name, index) => `<button type="button" data-onclick="ov:jumpDomain" data-args="[${index}]" aria-controls="cmp-domain-${index}">${esc(name)}</button>`).join('')}</div>
  </nav>`;
  const TOGGLE_BTNS = [
    { key: 'standards', label: '성취기준별 비교' },
    { key: 'elements',  label: '핵심요소별 비교' },
  ];
  const toggleHtml = `<div class="ov-head">
    <h2 class="ov-h2">중·고 정보 교육과정 비교</h2>
    <p class="ov-sub">같은 영역을 중학교 정보·고등학교 정보의 성취기준과 핵심요소로 나란히 대조합니다.</p>
  </div>
  <div class="cmp-toggle">
    ${TOGGLE_BTNS.map(({ key, label }) => `
      <button class="cmp-toggle-btn${compareSubtab === key ? ' active' : ''}"
        aria-pressed="${compareSubtab === key}" data-onclick="ov:cmpSubtab" data-args="${esc(JSON.stringify([key]))}">${label}</button>`).join('')}
  </div>`;
  if (compareSubtab === 'standards') {
    let body = '';
    domains.forEach((domainName, index) => {
      const mItems = (mid.domains.find(d => d.name === domainName) || { items: [] }).items;
      const hItems = (high.domains.find(d => d.name === domainName) || { items: [] }).items;
      body += `<div class="cmp-domain-block">
        ${domainHeader(domainName, index)}
        <div class="cmp-cols">
          <div class="cmp-col">
            <div class="cmp-col-hd">
              중학교 정보
              <span class="cmp-col-cnt">총 ${mItems.length}개</span>
            </div>
            <div class="cmp-col-body">
              ${mItems.length ? mItems.map(it => `
                <div class="cmp-std-item">
                  <span class="code-badge">${esc(it.code)}</span>
                  <span class="cmp-std-text">${esc(it.text)}</span>
                </div>`).join('') : `<div class="cmp-empty">해당 없음</div>`}
            </div>
          </div>
          <div class="cmp-col">
            <div class="cmp-col-hd">
              고등학교 정보
              <span class="cmp-col-cnt">총 ${hItems.length}개</span>
            </div>
            <div class="cmp-col-body">
              ${hItems.length ? hItems.map(it => `
                <div class="cmp-std-item">
                  <span class="code-badge">${esc(it.code)}</span>
                  <span class="cmp-std-text">${esc(it.text)}</span>
                </div>`).join('') : `<div class="cmp-empty">해당 없음</div>`}
            </div>
          </div>
        </div>
      </div>`;
    });
    return `<div class="cmp-wrap">${toggleHtml}${domainNav}${body}</div>`;
  }
  const elemItem = (e, accent) =>
    `<div class="cmp-elem-item"><span class="cmp-elem-dot" style="background:${accent}"></span>${esc(e)}</div>`;
  let body = '';
  CORE_ELEMENTS.forEach(({ domain, mid: mElems, high: hElems }) => {
    body += `<div class="cmp-domain-block">
      ${domainHeader(domain, domains.indexOf(domain))}
      <div class="cmp-cols">
        <div class="cmp-col">
          <div class="cmp-col-hd">
            중학교 정보 <span class="cmp-col-cnt">${mElems.length}개</span>
          </div>
          <div class="cmp-col-body">${mElems.map(e => elemItem(e, mid.accent)).join('')}</div>
        </div>
        <div class="cmp-col">
          <div class="cmp-col-hd">
            고등학교 정보 <span class="cmp-col-cnt">${hElems.length}개</span>
          </div>
          <div class="cmp-col-body">${hElems.map(e => elemItem(e, high.accent)).join('')}</div>
        </div>
      </div>
    </div>`;
  });
  return `<div class="cmp-wrap">${toggleHtml}${domainNav}${body}</div>`;
}

function renderOverview() {
  return `<div class="ov-wrap">
  <div class="ov-head">
    <h2 class="ov-h2">정보과 교육과정 한눈에 보기</h2>
    <p class="ov-sub">2022 개정 교육과정에서 정보 교과의 세 가지 역량은 총론과 어떻게 이어질까요?</p>
  </div>
  <nav class="ov-index" aria-label="교육과정 본문 바로가기">
    <button data-onclick="ov:jumpSection" aria-controls="ovLinks">교과 역량 연계</button>
    <button data-onclick="ov:jumpSection" aria-controls="ovMiddle">중학교 정보</button>
    <button data-onclick="ov:jumpSection" aria-controls="ovHigh">고등학교 과목별 구성</button>
  </nav>
  <details class="ov-intro"><summary>정보 교과 교육과정의 설계 방향 읽기</summary>
  <p class="ov-desc">
    정보 교과 교육과정은 그 범위를 확장해 가고 있는 학문적 정체성과 디지털 대전환 시대의 국가·사회적 요구사항 반영, 미래 사회 변화에 적극적으로 대응할 수 있는 역량을 강화하기 위한 방향으로 설계하였다. 2022 개정 교육과정 총론 주요사항에서 제시된 핵심역량 중 '지식정보처리', '창의적 사고', '협력적 소통', '공동체 역량'과 연계하여 '컴퓨팅 사고력', '디지털 문화 소양', '인공지능 소양'을 정보 교과의 역량으로 설정하였고, 하위 역량을 상위 역량이 포괄하는 형태로 구성하였다.
  </p></details>
  <div class="ov-diagram">
    <div class="ov-row">
      <div class="ov-row-label"><span class="ov-row-sublabel">(총론)</span>인간상</div>
      <div class="ov-row-content">
        <div class="ov-circles">
          <div class="ov-circle">자기주도적인<br>사람</div>
          <div class="ov-circle">창의적인<br>사람</div>
          <div class="ov-circle">교양 있는<br>사람</div>
          <div class="ov-circle">더불어<br>사는 사람</div>
        </div>
      </div>
    </div>
    <div class="ov-arrow-row"><div class="ov-arrow-spacer"></div><div class="ov-arrow"></div></div>
    <div class="ov-row">
      <div class="ov-row-label"><span class="ov-row-sublabel">(총론)</span>핵심역량</div>
      <div class="ov-row-content">
        <div class="ov-hex-section">
          <div class="ov-hex-row">
            <div class="ov-hex dim">자기관리</div>
            <div class="ov-hex dim">심미적 감성</div>
          </div>
          <div class="ov-hex-row">
            <div class="ov-hex hi">지식정보처리</div>
            <div class="ov-hex hi">창의적 사고</div>
            <div class="ov-hex hi">협력적 소통</div>
            <div class="ov-hex hi">공동체 역량</div>
          </div>
        </div>
      </div>
    </div>
    <div class="ov-arrow-row"><div class="ov-arrow-spacer"></div><div class="ov-arrow"></div></div>
    <div class="ov-row">
      <div class="ov-row-label"><span class="ov-row-sublabel">정보</span>교과 역량</div>
      <div class="ov-row-content">
        <div class="ov-comp-row">
          <div class="ov-comp">
            <div class="ov-comp-title">컴퓨팅 사고력</div>
            <ul class="ov-comp-list">
              <li>추상화 능력</li>
              <li>자동화 능력</li>
              <li>창의·융합 능력</li>
            </ul>
          </div>
          <div class="ov-comp">
            <div class="ov-comp-title">디지털 문화 소양</div>
            <ul class="ov-comp-list">
              <li>디지털 의사소통·협업 능력</li>
              <li>디지털 윤리의식</li>
              <li>디지털 기술 활용 능력</li>
            </ul>
          </div>
          <div class="ov-comp">
            <div class="ov-comp-title">인공지능 소양</div>
            <ul class="ov-comp-list">
              <li>인공지능 문제 해결력</li>
              <li>데이터 문해력</li>
              <li>인공지능 윤리의식</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
  <div class="ov-section">
    <h3 class="ov-sec-head" tabindex="-1" id="ovLinks"><span class="ov-sec-dot"></span><span class="ov-sec-title">교과 역량 연계</span></h3>
    <div class="ov-table-box">
      <table class="ov-table">
        <thead><tr><th>교과 역량</th><th>역량 정의</th><th>총론 핵심역량 연계</th></tr></thead>
        <tbody>
          <tr>
            <td><span class="comp-badge cbadge-teal">컴퓨팅 사고력</span></td>
            <td>컴퓨팅을 활용한 문제 해결을 전제로 문제를 발견·분석하여 실생활과 다양한 학문 분야의 문제를 해결하는 데 새로운 방법론을 제시할 수 있는 능력</td>
            <td>지식정보처리, 창의적 사고</td>
          </tr>
          <tr>
            <td><span class="comp-badge cbadge-blue">인공지능 소양</span></td>
            <td>인간과 인공지능의 공존을 모색하는 사람 중심의 인공지능 윤리의식과 데이터에 대한 이해를 기반으로 인공지능을 통해 문제를 해결할 수 있는 능력</td>
            <td>지식정보처리, 창의적 사고, 협력적 소통, 공동체 역량</td>
          </tr>
          <tr>
            <td><span class="comp-badge cbadge-purple">디지털 문화 소양</span></td>
            <td>디지털 사회의 구성원으로서의 윤리의식과 시민성을 갖추고 디지털 기술을 기반으로 의사 소통하고 협업하는 능력</td>
            <td>협력적 소통, 공동체 역량</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
  <div class="ov-section">
    <h3 class="ov-sec-head" tabindex="-1" id="ovMiddle"><span class="ov-sec-dot"></span><span class="ov-sec-title">중학교 정보</span></h3>
    <div class="ov-table-box" style="padding:16px 20px;font-size:14px;line-height:1.85;color:var(--g700)">
      정보 교과의 영역은 '컴퓨팅 시스템', '데이터', '알고리즘과 프로그래밍', '인공지능', '디지털 문화'로, 5개의 영역은 교과의 핵심역량과 목표를 달성하기 위한 형태로 제시되었다. 초등학교 5~6학년 실과(정보)는 '디지털 사회와 인공지능' 영역으로 구성되었고, 중학교 정보와 연계성을 갖도록 하였다. '컴퓨팅 시스템'을 구성하는 기본적인 요소에 대한 이해와 인공지능의 기초가 되는 '데이터'에 대한 문해력 형성을 기반으로 '알고리즘과 프로그래밍', '인공지능'을 통해 문제를 해결하도록 한다. 그리고 이러한 전 과정에서 '디지털 문화'를 누리는 사회의 구성원으로서 갖추어야 할 지식⋅이해, 과정⋅기능, 가치⋅태도가 함양될 수 있도록 하였다.
    </div>
  </div>
  <div class="ov-section">
    <h3 class="ov-sec-head" tabindex="-1" id="ovHigh"><span class="ov-sec-dot"></span><span class="ov-sec-title">고등학교 과목별 구성</span></h3>
    <div class="ov-table-box">
      <table class="ov-table">
        <thead><tr><th style="width:76px">구분</th><th style="width:160px">과목명</th><th>내용 구성 방향</th></tr></thead>
        <tbody>
          <tr>
            <td class="ov-cat-cell">일반선택</td>
            <td><span class="ov-subj-badge" style="background:var(--sbj-info)">정보</span></td>
            <td>중학교 '정보'와 동일한 영역으로 구성하여 일관성을 유지하면서, 진로선택 과목의 기초 공통이 되도록 내용을 구성</td>
          </tr>
          <tr>
            <td class="ov-cat-cell">진로선택</td>
            <td><span class="ov-subj-badge" style="background:var(--sbj-ai)">인공지능 기초</span></td>
            <td>컴퓨터과학, 데이터 과학, 정보시스템 분야의 지식으로 구성하여 해당 진로와 연계</td>
          </tr>
          <tr>
            <td class="ov-cat-cell">진로선택</td>
            <td><span class="ov-subj-badge" style="background:var(--sbj-ds)">데이터 과학</span></td>
            <td>컴퓨터과학, 데이터 과학 분야의 기초 지식으로 구성하여 해당 진로와 연계</td>
          </tr>
          <tr>
            <td class="ov-cat-cell">진로선택</td>
            <td><span class="ov-subj-badge" style="background:var(--sbj-cs)">정보과학</span></td>
            <td>컴퓨터과학과 소프트웨어 공학 분야에 관한 지식으로 구성하여 해당 진로와 연계</td>
          </tr>
          <tr>
            <td class="ov-cat-cell">융합선택</td>
            <td><span class="ov-subj-badge" style="background:var(--sbj-sw)">소프트웨어와 생활</span></td>
            <td>다양한 학문 분야와의 융합을 통해 문제 해결을 경험할 수 있는 프로젝트 형태로 각 영역을 구성</td>
          </tr>
          <tr>
            <td class="ov-cat-cell">전문교과</td>
            <td><span class="ov-subj-badge" style="background:var(--sbj-pg)">프로그래밍</span></td>
            <td>프로그래밍 언어, 기초 문법, 프로그램 설계와 구현 전 과정을 다루며 산업 현장과 연계된 실무 중심으로 구성</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="ov-note">각 과목은 하나의 학문적 뿌리에서 분야와 지식의 깊이를 달리하여 병렬적으로 연계되면서도 각 과목을 통해 추구하는 능력이나 목표 역량은 차별성을 두었다.</p>
  </div></div>`;
}

export { dacInit, renderDsAiCompare, renderSubjectGuide, renderCompare, renderOverview };

// ── 이벤트 위임 등록 — compareSelectSubtab은 app.js 소유(순환 import 회피 위해 window 경유)
registerActions('click', {
  'ov:jumpSection': el => {
    const target = document.getElementById(el.getAttribute('aria-controls'));
    target?.focus({ preventScroll:true });
    target?.scrollIntoView({ block:'start', behavior:'instant' });
  },
  'ov:jumpDomain': function(el, e, index) {
    const target = document.getElementById('cmp-domain-' + index);
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
  },
  'ov:cmpSubtab': function(el, e, key) { window.compareSelectSubtab(key); },
});
