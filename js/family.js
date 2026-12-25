/*
 * 범이의 역사 탐험대 — 오늘의 탐험과 가족 놀이터
 *  - 오늘의 탐험(홈): 오늘의 역사, 하루 세 가지 할 일, 연속 탐험 일수
 *  - 오늘의 퀴즈(#/daily): 날마다 바뀌는 3문제
 *  - 가족 놀이터(#/play): 가족 대결 퀴즈(#/battle), 짝 맞추기(#/match), 사진 보고 맞히기(#/photo)
 * 기록은 대원마다 daily에 남아요: { days: { 'YYYY-MM-DD': { m: ['read','quiz','play'], bonus, q } }, best }
 */
(() => {
  'use strict';
  const A = window.HistoryApp;
  if (!A) return;
  const { esc, shuffle, pick, sfx } = A;
  const $app = document.getElementById('app');
  const here = id => document.getElementById(id);
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 날짜와 날마다 같은 뽑기 ----------
  const pad = n => String(n).padStart(2, '0');
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  // 같은 씨앗이면 늘 같은 순서가 나오는 난수 (가족 모두 같은 날 같은 카드를 보게 돼요)
  const rng = seed => {
    let a = seed;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const seededShuffle = (arr, r) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };

  // ---------- 오늘의 역사: 날짜가 분명한 사건만 모았어요 (양력 기준) ----------
  // [월, 일, 연도, 제목, 한 줄 이야기, 시대 id]
  const ANNIV = [
    [1, 1, 1896, '태양력을 쓰기 시작한 날', '조선이 이날부터 지금과 같은 양력 달력을 쓰기 시작했어요.', 'modern'],
    [1, 8, 1932, '이봉창 의거', '이봉창 의사가 도쿄에서 일본 국왕을 향해 폭탄을 던졌어요.', 'japan'],
    [1, 14, 1987, '박종철 사건', '대학생 박종철이 경찰 조사를 받다 숨졌고, 이 일은 6월 민주 항쟁의 불씨가 되었어요.', 'korea'],
    [1, 27, 1945, '아우슈비츠 수용소 해방', '수많은 사람이 희생된 아우슈비츠 수용소가 해방되었어요. 지금은 희생자를 기억하는 날이에요.', 'w-wars'],
    [2, 8, 1919, '2·8 독립 선언', '도쿄의 한국인 유학생들이 독립을 선언했고, 이것이 3·1 운동으로 이어졌어요.', 'japan'],
    [2, 11, 1896, '아관 파천', '고종이 일본의 위협을 피해 러시아 공사관으로 거처를 옮겼어요.', 'modern'],
    [2, 11, 1990, '넬슨 만델라 석방', '인종 차별에 맞서다 27년 동안 갇혀 있던 만델라가 풀려났어요.', 'w-modern'],
    [2, 15, 1564, '갈릴레이가 태어난 날', '망원경으로 하늘을 살펴 지구가 태양 둘레를 돈다는 것을 밝힌 갈릴레이가 태어났어요.', 'w-renaissance'],
    [2, 27, 1876, '강화도 조약', '조선이 일본과 강화도 조약을 맺고 항구를 열었어요. 조선에 불리한 조약이었어요.', 'modern'],
    [2, 28, 1960, '2·28 대구 학생 의거', '대구의 고등학생들이 독재와 부정에 맞서 거리로 나섰어요.', 'korea'],
    [3, 1, 1919, '3·1 운동', '온 겨레가 “대한 독립 만세!”를 외치며 일제에 맞섰어요.', 'japan'],
    [3, 10, 1876, '전화로 처음 말을 전한 날', '벨이 전화기로 조수에게 처음 말을 전하는 데 성공했어요.', 'w-industrial'],
    [3, 14, 1879, '아인슈타인이 태어난 날', '상대성 이론을 세운 과학자 아인슈타인이 태어났어요.', 'w-wars'],
    [3, 15, 1960, '3·15 부정 선거와 마산 의거', '부정 선거에 화난 마산 시민과 학생들이 들고일어났어요.', 'korea'],
    [3, 26, 1910, '안중근 의사 순국', '안중근 의사가 뤼순 감옥에서 순국했어요.', 'japan'],
    [4, 7, 1896, '독립신문 창간', '서재필이 한글로 쓴 우리나라 최초의 민간 신문 독립신문을 펴냈어요.', 'modern'],
    [4, 11, 1919, '대한민국 임시 정부 수립', '중국 상하이에 대한민국 임시 정부가 세워졌어요.', 'japan'],
    [4, 12, 1961, '사람이 처음 우주로 간 날', '소련의 가가린이 인류 최초로 우주 비행에 성공했어요.', 'w-modern'],
    [4, 15, 1452, '레오나르도 다빈치가 태어난 날', '모나리자를 그린 화가이자 발명가 다빈치가 태어났어요.', 'w-renaissance'],
    [4, 19, 1960, '4·19 혁명', '학생과 시민들이 부정 선거와 독재에 맞서 민주주의를 지켜 냈어요.', 'korea'],
    [4, 27, 2018, '판문점 선언', '남북 정상이 판문점에서 만나 평화를 약속했어요.', 'korea'],
    [4, 28, 1545, '이순신 장군이 태어난 날', '임진왜란에서 나라를 구한 이순신 장군이 태어났어요.', 'joseon'],
    [4, 29, 1932, '윤봉길 의거', '윤봉길 의사가 상하이 훙커우 공원에서 일본군 장성들에게 폭탄을 던졌어요.', 'japan'],
    [5, 5, 1923, '어린이날', '방정환과 색동회가 1923년에 어린이날을 만들었어요. 처음에는 5월 1일이었어요.', 'japan'],
    [5, 8, 1945, '유럽에서 제2차 세계 대전이 끝난 날', '독일이 항복하면서 유럽의 전쟁이 끝났어요.', 'w-wars'],
    [5, 10, 1948, '5·10 총선거', '우리나라 최초의 보통 선거로 국회 의원을 뽑았어요.', 'korea'],
    [5, 15, 1397, '세종 대왕이 태어난 날', '한글을 만든 세종 대왕이 태어났어요. 그래서 이날이 스승의 날이 되었어요.', 'joseon'],
    [5, 16, 1961, '5·16 군사 정변', '박정희를 중심으로 한 군인들이 정변을 일으켜 권력을 잡았어요.', 'korea'],
    [5, 18, 1980, '5·18 민주화 운동', '광주 시민들이 군사 독재에 맞서 민주주의를 외쳤어요.', 'korea'],
    [5, 29, 1453, '콘스탄티노폴리스 함락', '오스만 제국이 콘스탄티노폴리스를 차지하면서 천 년을 이어 온 비잔티움 제국이 막을 내렸어요.', 'w-medieval'],
    [5, 31, 2002, '한일 월드컵 개막', '우리나라와 일본이 함께 연 월드컵이 시작되었어요. 우리나라는 4강에 올랐어요.', 'korea'],
    [6, 7, 1920, '봉오동 전투', '홍범도 장군이 이끈 독립군이 봉오동에서 일본군을 크게 이겼어요.', 'japan'],
    [6, 10, 1987, '6월 민주 항쟁', '시민들이 대통령을 직접 뽑게 해 달라며 전국에서 거리로 나왔어요. 1926년 이날에는 6·10 만세 운동도 있었어요.', 'korea'],
    [6, 15, 2000, '6·15 남북 공동 선언', '분단 뒤 처음으로 남북 정상이 평양에서 만나 공동 선언을 발표했어요.', 'korea'],
    [6, 15, 1215, '마그나 카르타', '영국 왕이 귀족들의 요구로 왕의 권한을 제한하는 문서에 도장을 찍었어요.', 'w-medieval'],
    [6, 25, 1950, '6·25 전쟁', '북한의 남침으로 6·25 전쟁이 시작되었어요.', 'korea'],
    [6, 28, 1914, '사라예보 사건', '오스트리아 황태자 부부가 사라예보에서 암살당했고, 이 일이 제1차 세계 대전으로 번졌어요.', 'w-wars'],
    [6, 29, 1987, '6·29 선언', '시민들의 요구가 받아들여져 대통령을 국민이 직접 뽑게 되었어요.', 'korea'],
    [7, 4, 1776, '미국 독립 선언', '북아메리카의 13개 식민지가 영국으로부터 독립을 선언했어요.', 'w-revolution'],
    [7, 4, 1972, '7·4 남북 공동 성명', '남과 북이 자주·평화·민족 대단결이라는 통일의 3대 원칙에 합의했어요.', 'korea'],
    [7, 14, 1789, '바스티유 습격', '파리 시민들이 바스티유 감옥을 습격하면서 프랑스 혁명이 시작되었어요.', 'w-revolution'],
    [7, 17, 1948, '제헌절', '대한민국의 첫 헌법을 널리 알린 날이에요.', 'korea'],
    [7, 20, 1969, '사람이 처음 달에 내린 날', '아폴로 11호의 암스트롱이 달에 첫발을 디뎠어요. 우리나라 시각으로는 7월 21일이었어요.', 'w-modern'],
    [7, 27, 1953, '정전 협정', '판문점에서 정전 협정을 맺어 6·25 전쟁의 총소리가 멈췄어요.', 'korea'],
    [8, 9, 1936, '손기정 선수의 마라톤 우승', '손기정 선수가 베를린 올림픽 마라톤에서 금메달을 땄어요. 가슴에는 일장기를 달아야 했어요.', 'japan'],
    [8, 15, 1945, '광복절', '일제의 지배에서 벗어나 빛을 되찾았어요. 1948년 이날에는 대한민국 정부가 세워졌어요.', 'korea'],
    [8, 28, 1963, '“나에게는 꿈이 있습니다”', '마틴 루서 킹 목사가 워싱턴에서 인종 차별 없는 세상을 꿈꾸는 연설을 했어요.', 'w-modern'],
    [8, 29, 1910, '경술국치', '일제에 나라를 빼앗긴 슬픈 날이에요.', 'japan'],
    [9, 1, 1939, '제2차 세계 대전 시작', '독일이 폴란드를 침공하면서 제2차 세계 대전이 시작되었어요.', 'w-wars'],
    [9, 2, 1945, '제2차 세계 대전이 끝난 날', '일본이 항복 문서에 서명하면서 제2차 세계 대전이 완전히 끝났어요.', 'w-wars'],
    [9, 15, 1950, '인천 상륙 작전', '국군과 유엔군이 인천에 상륙해 전쟁의 흐름을 바꾸었어요.', 'korea'],
    [9, 17, 1940, '한국광복군 창설', '대한민국 임시 정부가 충칭에서 한국광복군을 만들었어요.', 'japan'],
    [9, 17, 1988, '서울 올림픽 개막', '서울에서 올림픽이 열렸어요. 마스코트는 호랑이 호돌이였어요.', 'korea'],
    [10, 1, 1964, '신칸센 개통', '일본에서 세계 최초의 고속 철도 신칸센이 달리기 시작했어요.', 'w-modern'],
    [10, 3, -2333, '개천절', '단군왕검이 고조선을 세운 것을 기념하는 날이에요.', 'gojoseon'],
    [10, 4, 1957, '첫 인공위성 스푸트니크', '소련이 인류 최초의 인공위성을 쏘아 올렸어요.', 'w-modern'],
    [10, 8, 1895, '을미사변', '일본이 보낸 무리가 경복궁에 쳐들어와 명성 황후를 시해했어요.', 'modern'],
    [10, 9, 1446, '한글날', '세종 대왕이 훈민정음을 세상에 알린 것을 기념하는 날이에요.', 'joseon'],
    [10, 12, 1897, '대한 제국 선포', '고종이 황제 자리에 오르고 나라 이름을 대한 제국으로 바꾸었어요.', 'modern'],
    [10, 12, 1492, '콜럼버스의 아메리카 도착', '콜럼버스의 배가 대서양을 건너 아메리카의 섬에 닿았어요.', 'w-renaissance'],
    [10, 21, 1920, '청산리 대첩', '김좌진·홍범도 장군의 독립군이 청산리에서 일본군을 크게 무찔렀어요.', 'japan'],
    [10, 24, 1945, '국제 연합(UN) 출범', '전쟁을 막고 평화를 지키려고 국제 연합이 만들어졌어요.', 'w-wars'],
    [10, 25, 1900, '독도의 날', '대한 제국이 칙령 제41호로 독도가 울릉도에 딸린 우리 땅임을 분명히 했어요.', 'modern'],
    [10, 26, 1909, '안중근 의거', '안중근 의사가 하얼빈역에서 이토 히로부미를 처단했어요.', 'japan'],
    [10, 31, 1517, '루터의 95개조 반박문', '루터가 교회의 잘못을 비판하는 글을 내걸면서 종교 개혁이 시작되었어요.', 'w-renaissance'],
    [11, 3, 1929, '광주 학생 항일 운동', '광주의 학생들이 일제의 차별에 맞서 일어났어요. 지금은 학생 독립운동 기념일이에요.', 'japan'],
    [11, 7, 1867, '마리 퀴리가 태어난 날', '노벨상을 두 번 받은 과학자 마리 퀴리가 태어났어요.', 'w-industrial'],
    [11, 9, 1989, '베를린 장벽이 무너진 날', '독일을 동서로 가르던 베를린 장벽이 열렸어요.', 'w-modern'],
    [11, 11, 1918, '제1차 세계 대전이 끝난 날', '4년 넘게 이어진 제1차 세계 대전이 휴전으로 끝났어요.', 'w-wars'],
    [11, 13, 1970, '전태일 열사', '청년 노동자 전태일이 “근로 기준법을 지켜라”라고 외치며 스스로를 희생했어요.', 'korea'],
    [11, 17, 1905, '을사늑약', '일제가 강제로 조약을 맺어 우리나라의 외교권을 빼앗았어요. 지금은 순국선열의 날이에요.', 'modern'],
    [12, 4, 1884, '갑신정변', '김옥균 등 개화파가 새 나라를 만들려고 정변을 일으켰지만 3일 만에 실패했어요.', 'modern'],
    [12, 10, 1948, '세계 인권 선언', '국제 연합이 모든 사람은 존엄하고 평등하다는 세계 인권 선언을 발표했어요.', 'w-wars'],
    [12, 10, 2000, '김대중 대통령 노벨 평화상 수상', '김대중 대통령이 우리나라 사람으로는 처음으로 노벨상을 받았어요. 2024년 같은 날에는 한강 작가가 노벨 문학상을 받았어요.', 'korea'],
    [12, 12, 1979, '12·12 군사 반란', '전두환 등 신군부가 군대를 움직여 권력을 잡았어요.', 'korea'],
    [12, 17, 1903, '첫 동력 비행', '라이트 형제가 엔진을 단 비행기로 처음 하늘을 날았어요.', 'w-industrial'],
  ].map(([m, d, y, title, text, era]) => ({ m, d, y, title, text, era }));

  const yearText = y => (y < 0 ? `기원전 ${-y}년` : `${y}년`);
  // 오늘의 사건이 있으면 그것을, 없으면 가장 가까운 다가오는 사건 하나를 돌려줘요
  function annivFor(now) {
    const todays = ANNIV.filter(a => a.m === now.getMonth() + 1 && a.d === now.getDate());
    if (todays.length) return { today: todays };
    for (let i = 1; i <= 366; i++) {
      const d = addDays(now, i);
      const hit = ANNIV.filter(a => a.m === d.getMonth() + 1 && a.d === d.getDate());
      if (hit.length) return { soon: hit[0], inDays: i };
    }
    return {};
  }

  // ---------- 대원별 기록 ----------
  const MISSIONS = ['read', 'quiz', 'play'];
  const BONUS_STARS = 3;
  function dd(p) {
    if (!p.daily || typeof p.daily !== 'object' || Array.isArray(p.daily)) p.daily = {};
    if (!p.daily.days || typeof p.daily.days !== 'object' || Array.isArray(p.daily.days)) p.daily.days = {};
    return p.daily;
  }
  function dayOf(p, key) {
    const day = dd(p).days[key];
    return day && Array.isArray(day.m) ? day : null;
  }
  const didToday = (p, m) => { const day = dayOf(p, dayKey()); return !!day && day.m.includes(m); };
  const activeOn = (p, key) => { const day = dayOf(p, key); return !!day && day.m.length > 0; };
  function streak(p) {
    let d = new Date();
    if (!activeOn(p, dayKey(d))) d = addDays(d, -1); // 오늘 아직 안 했어도 어제까지의 기록은 이어져요
    let n = 0;
    while (activeOn(p, dayKey(d))) { n++; d = addDays(d, -1); }
    return n;
  }
  // 오늘 한 일을 적어요. 세 가지를 다 하면 보너스 별을 줘요. (저장은 부르는 쪽에서)
  function mark(p, m) {
    if (!p) return;
    const store = dd(p);
    const key = dayKey();
    const day = dayOf(p, key) || (store.days[key] = { m: [] });
    if (!day.m.includes(m)) day.m.push(m);
    const keys = Object.keys(store.days).sort();
    keys.slice(0, Math.max(0, keys.length - 120)).forEach(k => { delete store.days[k]; }); // 넉 달 치만 남겨요
    store.best = Math.max(Number(store.best) || 0, streak(p));
    if (!day.bonus && MISSIONS.every(x => day.m.includes(x))) {
      day.bonus = 1;
      p.stars += BONUS_STARS;
      if (p === A.me()) {
        toast(`🎁 오늘의 탐험 세 가지 완료! 보너스 별 ${BONUS_STARS}개를 받았어요.`);
        sfx.win();
        A.confetti();
      }
    }
  }
  // 이야기 읽기·퀴즈·놀이를 마치면 js/app.js의 award가 여기로 알려 줘요
  A.registerHook('activity', p => { mark(p, 'play'); return ''; });

  function toast(text) {
    const old = here('toast');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }

  // ---------- 오늘의 카드 ----------
  function dailyCard(now = new Date()) {
    const r = rng(hash('card' + dayKey(now)));
    return A.ALL_CARDS[Math.floor(r() * A.ALL_CARDS.length)];
  }
  const cardThumb = c => {
    const ph = A.cardPhoto(c);
    return ph ? `<img src="${esc(ph.file)}" alt="" decoding="async">` : `<span aria-hidden="true">${c.emoji || '🃏'}</span>`;
  };
  function openDailyCard() {
    const p = A.me();
    const c = dailyCard();
    const era = A.eraById[c.era];
    const ph = A.cardPhoto(c);
    const done = didToday(p, 'read');
    A.openModal(`<article class="bigcard" style="--era:${era.color}">
      <div class="bigcard-top"><span class="badge">📅 오늘의 카드</span><span class="badge">${era.emoji} ${esc(era.short)}</span></div>
      ${ph ? `<figure class="bigcard-photo"><img src="${esc(ph.file)}" alt="${esc(ph.caption)}" decoding="async"><figcaption>${esc(ph.caption)}<small>${A.photoCredit(ph)}</small></figcaption></figure>` : `<div class="bigcard-art"><span aria-hidden="true">${c.emoji || '🃏'}</span></div>`}
      <h2 class="bigcard-name">${esc(c.name)}</h2>
      <p class="bigcard-nick">“${esc(c.nick)}”</p>
      <p class="bigcard-desc">${esc(c.desc)}</p>
      <p class="bigcard-fact"><b>💡 ${A.grown() ? '덧붙이면' : '알고 있니?'}</b> ${esc(c.fact)}</p>
      ${A.speakBtn(`${c.name}. ${c.nick}. ${c.desc} ${c.fact}`)}
      <div class="cta-row">
        ${done ? '<button class="btn btn-ghost" type="button" data-close>닫기</button>'
          : '<button class="btn btn-green" type="button" data-fam="read-done">✅ 다 읽었어요 (별 1개)</button>'}
        <a class="btn btn-ghost" href="#/era/${era.id}">📖 ${esc(era.short)} 이야기</a>
      </div>
    </article>`, '오늘의 카드');
  }
  function readDone() {
    const p = A.me();
    if (!didToday(p, 'read')) {
      p.stars += 1;
      mark(p, 'read');
      A.save();
      A.renderHud();
      sfx.good();
    }
    A.closeModal();
    refreshToday();
  }

  // ---------- 홈: 오늘의 탐험 ----------
  function todayPanel() {
    const p = A.me();
    if (!p) return '';
    const now = new Date();
    const g = A.grown();
    const n = streak(p);
    const best = Math.max(Number(dd(p).best) || 0, n);
    const doneCount = MISSIONS.filter(m => didToday(p, m)).length;
    const day = dayOf(p, dayKey(now));
    const c = dailyCard(now);
    const an = annivFor(now);

    const week = [6, 5, 4, 3, 2, 1, 0].map(back => {
      const d = addDays(now, -back);
      const on = activeOn(p, dayKey(d));
      return `<li class="${on ? 'wk-on' : ''}${back === 0 ? ' wk-now' : ''}"><span class="wk-day">${WEEK[d.getDay()]}</span><span class="wk-dot" aria-hidden="true">${on ? '🐾' : ''}</span><span class="visually-hidden">${on ? '탐험함' : '쉬었음'}</span></li>`;
    }).join('');

    const annivBox = an.today
      ? `<div class="anniv">${an.today.map(a => `<p><b>📌 ${a.y > 0 ? `${now.getFullYear() - a.y}년 전 오늘` : '오늘'} · ${esc(a.title)}</b> <small>(${yearText(a.y)})</small><br>${esc(a.text)} <a href="#/era/${a.era}">이야기 보러 가기 ›</a></p>`).join('')}</div>`
      : an.soon
        ? `<div class="anniv soon"><p><b>🗓️ ${an.inDays === 1 ? '내일' : `${an.inDays}일 뒤`}(${an.soon.m}월 ${an.soon.d}일) · ${esc(an.soon.title)}</b><br>${esc(an.soon.text)} <a href="#/era/${an.soon.era}">미리 읽어 보기 ›</a></p></div>`
        : '';

    const row = (m, icon, title, sub, action) => {
      const done = didToday(p, m);
      return `<li class="mission${done ? ' done' : ''}">
        <span class="mission-check" aria-hidden="true">${done ? '✅' : icon}</span>
        <span class="mission-text"><b>${title}</b><small>${sub}</small></span>
        ${action}
        <span class="visually-hidden">${done ? '완료' : '아직 안 함'}</span>
      </li>`;
    };
    const quizSub = day && day.q != null ? `오늘 ${day.q}문제를 맞혔어요` : '날마다 새로운 문제가 나와요';

    const family = A.players().length > 1
      ? `<div class="fam-streaks" aria-label="가족 탐험 기록">${A.players().map(x => {
          const cnt = MISSIONS.filter(m => didToday(x, m)).length;
          return `<span class="fam-chip${x.id === p.id ? ' me' : ''}"><span aria-hidden="true">${x.avatar}</span> ${esc(x.name)} <b>🔥${streak(x)}</b> <small>오늘 ${cnt}/3</small></span>`;
        }).join('')}</div>`
      : '';

    return `<section class="panel today" id="today-panel">
      <div class="today-head">
        <h2>📅 오늘의 탐험 <small>${now.getMonth() + 1}월 ${now.getDate()}일 ${WEEK[now.getDay()]}요일</small></h2>
        <span class="streak${n ? ' on' : ''}">${n ? `🔥 <b>${n}일</b> 연속` : (g ? '오늘 첫 기록을 남겨 보세요' : '오늘 첫 발자국을 찍어 봐요!')}</span>
      </div>
      <ol class="week" aria-label="지난 7일 탐험 기록">${week}</ol>
      ${annivBox}
      <ul class="missions">
        ${row('read', '📖', '오늘의 카드 읽기', `${esc(c.name)} — ${esc(c.nick)}`,
          `<button class="mission-go" type="button" data-fam="open-card"><span class="mission-thumb">${cardThumb(c)}</span><span>${didToday(p, 'read') ? '다시 보기' : '읽기'}</span></button>`)}
        ${row('quiz', '❓', '오늘의 퀴즈 3문제', quizSub, `<a class="mission-go" href="#/daily">${didToday(p, 'quiz') ? '다시 풀기' : '풀기'}</a>`)}
        ${row('play', '🎮', g ? '이야기·퀴즈·놀이 가운데 하나' : '탐험이나 놀이 한 가지', '시대 이야기 읽기, 퀴즈, 순서 맞추기, 가족 놀이터 무엇이든 좋아요', `<a class="mission-go" href="#/play">놀이터</a>`)}
      </ul>
      <p class="hint today-foot">${doneCount === 3
        ? `🎉 오늘의 탐험을 모두 마쳤어요!${best > 1 ? ` 가장 길게 이어 간 기록은 ${best}일이에요.` : ''}`
        : `세 가지를 모두 하면 보너스 별 ${BONUS_STARS}개! (${doneCount}/3)${best > n ? ` · 최고 기록 ${best}일` : ''}`}</p>
      ${family}
    </section>`;
  }
  function refreshToday() {
    const el = here('today-panel');
    if (el) el.outerHTML = todayPanel();
  }
  A.registerHook('homeTop', todayPanel);

  const GAMES = [
    { href: '#/battle', icon: '⚔️', name: '가족 대결 퀴즈', sub: '기기를 돌려 가며 겨뤄요. 문제는 각자 난이도에 맞게!', color: '#e04848' },
    { href: '#/match', icon: '🧩', name: '짝 맞추기', sub: '사진과 설명이 짝이 되도록 카드를 뒤집어요', color: '#8a5cc7' },
    { href: '#/photo', icon: '📷', name: '사진 보고 맞히기', sub: '사진 속 인물과 문화유산은 누구, 무엇일까요?', color: '#1f8a8a' },
  ];
  const gameTiles = list => `<div class="play-grid">${list.map(t =>
    `<a class="play-tile" href="${t.href}" style="--tile:${t.color}"><span class="play-emoji" aria-hidden="true">${t.icon}</span><span class="play-text"><b>${t.name}</b><small>${t.sub}</small></span></a>`).join('')}</div>`;
  const prevHome = A.getHook('home');
  A.registerHook('home', () => `<section class="panel playground"><h2>🎮 가족 놀이터</h2>${gameTiles(GAMES)}</section>${prevHome ? prevHome() : ''}`);

  function viewPlay() {
    $app.innerHTML = `
      <header class="page-head">
        <h1>🎮 가족 놀이터</h1>
        <p>${A.grown() ? '가족이 함께 즐기는 놀이입니다. 한 판을 마치면 오늘의 탐험에도 기록돼요.' : '가족이 함께 즐기는 놀이예요. 한 판을 마치면 오늘의 탐험 도장도 찍혀요!'}</p>
      </header>
      ${gameTiles(GAMES.concat([{ href: '#/order', icon: '🔢', name: '순서 맞추기', sub: '역사 사건을 옛날 일부터 차례대로 놓아요', color: '#f08a24' }]))}`;
  }

  // ---------- 문제 고르기와 문제 화면 (오늘의 퀴즈·가족 대결이 함께 써요) ----------
  const prep = q => (q.type === 'mc'
    ? Object.assign({}, q, { opts: shuffle(q.choices), right: q.choices[0] })
    : Object.assign({}, q, { opts: ['O', 'X'], right: q.answer ? 'O' : 'X' }));
  const trackOfQ = q => A.eraById[q.era].track;
  // 난이도에 맞는 문제 모음: 쉬움은 쉬운 문제만, 보통은 어려운 문제 위주, 심화는 불러온 어른용 문제 위주
  function poolFor(level, track) {
    const inTrack = q => track === 'mix' || trackOfQ(q) === track;
    const base = A.ALL_QUESTIONS.filter(inTrack);
    if (level <= 1) return base.filter(q => q.level === 1);
    if (level === 2) return base;
    const deep = A.ALL_ERAS.filter(e => track === 'mix' || e.track === track)
      .flatMap(e => { const d = A.deepOf(e.id); return d && Array.isArray(d.quiz) ? d.quiz : []; });
    return deep.length >= 6 ? deep : deep.concat(base.filter(q => q.level === 2));
  }

  // 지금 화면에 떠 있는 문제 (글쇠로 답할 때 써요)
  let live = null;
  function questionHtml(q, picked, { level, top, nextLabel }) {
    const answered = picked !== null;
    const correct = answered && picked === q.right;
    const era = A.eraById[q.era];
    const formal = level >= 3;
    const cls = o => !answered ? '' : o === q.right ? 'right' : o === picked ? 'wrong' : 'dim';
    const options = q.type === 'ox'
      ? `<div class="ox">${['O', 'X'].map(o => `
          <button type="button" class="ox-btn ${o === 'O' ? 'o' : 'x'} ${cls(o)}" data-fq="${o}" ${answered ? 'disabled' : ''}>
            <span class="ox-mark" aria-hidden="true">${o === 'O' ? '⭕' : '❌'}</span><span>${o === 'O' ? '맞아요' : '틀려요'}</span>
          </button>`).join('')}</div>`
      : `<div class="choices">${q.opts.map((o, i) => `
          <button type="button" class="choice ${cls(o)}" data-fq="${esc(o)}" ${answered ? 'disabled' : ''}>
            <span class="choice-no" aria-hidden="true">${i + 1}</span>${esc(o)}
          </button>`).join('')}</div>`;
    const readText = q.type === 'mc'
      ? `${q.q} 보기. ${q.opts.map((o, i) => `${i + 1}번, ${o}`).join('. ')}`
      : `${q.q} 맞으면 오, 틀리면 엑스.`;
    const good = formal ? '정답입니다.' : pick(['딩동댕! 정답이야! 🎉', '맞았어! 최고야! 👍', '정답! 역시 우리 대원! ✨']);
    const bad = q.type === 'ox'
      ? `아쉬워요. 이 문장은 ${q.right === 'O' ? '⭕ 맞는' : '❌ 틀린'} 설명이에요.`
      : `아쉬워요. 정답은 ‘${esc(q.right)}’${formal ? '입니다' : '예요'}.`;
    return `${top}
      <section class="qcard ${answered ? '' : 'enter'}">
        <span class="qtype">${A.eraChip(era, true)} ${q.deep ? '🎓 어른용 · ' : ''}${q.type === 'ox' ? '⭕❌ OX 퀴즈' : '골라 맞히기'}</span>
        <h1 class="qtext">${esc(q.q)}</h1>
        ${A.speakBtn(readText)}
        ${options}
      </section>
      ${answered ? `<section class="feedback ${correct ? 'good' : 'bad'}" role="status">
        <div class="fb-head"><span class="fb-mascot" aria-hidden="true">🐯</span><strong>${correct ? good : bad}</strong></div>
        <p>${esc(q.explain)}</p>
        <button class="btn btn-blue" type="button" data-fam="q-next">${nextLabel}</button>
      </section>` : ''}`;
  }
  function afterRender(box, answered) {
    if (!answered) return;
    const next = box.querySelector('[data-fam="q-next"]');
    if (!next) return;
    next.focus({ preventScroll: true });
    next.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
  }
  const top = () => { window.scrollTo(0, 0); A.focusHeading(); };

  // ---------- 오늘의 퀴즈 ----------
  const DAILY_LEN = 3;
  let dq = null;

  function viewDaily() {
    const p = A.me();
    $app.innerHTML = '<a class="back" href="#/home">← 홈으로</a><div id="daily"></div>';
    dq = null;
    live = null;
    const key = dayKey();
    const r = rng(hash(`quiz${key}L${p.level}`));
    const start = picked => {
      if (!here('daily')) return;
      dq = { key, qs: picked.map(prep), i: 0, score: 0, picked: null, first: !didToday(p, 'quiz') };
      renderDaily();
      top();
    };
    const base = seededShuffle(poolFor(Math.min(p.level, 2), 'mix').filter(q => p.level === 1 || q.level === 2), r);
    if (p.level < 3) { start(base.slice(0, DAILY_LEN)); return; }
    // 심화 대원: 그날의 시대 세 곳에서 어른용 문제를 하나씩 (못 불러오면 보통 문제로)
    const eras = seededShuffle(A.ALL_ERAS, r).slice(0, DAILY_LEN);
    here('daily').innerHTML = '<p class="panel hint">🎓 오늘의 문제를 불러오는 중…</p>';
    const token = location.hash;
    Promise.all(eras.map(e => A.loadDeep(e.id))).then(list => {
      if (location.hash !== token) return;
      start(list.map((d, i) => (d && Array.isArray(d.quiz) && d.quiz.length) ? seededShuffle(d.quiz, r)[0] : base[i]));
    });
  }
  function renderDaily() {
    const box = here('daily');
    if (!box || !dq) return;
    const q = dq.qs[dq.i];
    const total = dq.qs.length;
    const answered = dq.picked !== null;
    const done = dq.i + (answered ? 1 : 0);
    box.innerHTML = questionHtml(q, dq.picked, {
      level: A.me().level,
      nextLabel: dq.i + 1 < total ? '다음 문제 ▶' : '결과 보기 🏆',
      top: `<div class="quiz-top"><span>📅 오늘의 퀴즈</span><span>${dq.i + 1} / ${total}</span><span>⭐ ${dq.score}</span></div>
        <div class="bar" role="progressbar" aria-label="진행" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${(done / total) * 100}%"></i></div>`,
    });
    live = answered ? null : { q, answer: answerDaily };
    afterRender(box, answered);
  }
  function answerDaily(value) {
    if (!dq || dq.picked !== null) return;
    dq.picked = value;
    if (value === dq.qs[dq.i].right) { dq.score++; sfx.good(); A.confetti(30); } else sfx.bad();
    renderDaily();
  }
  function nextDaily() {
    A.stopSpeak();
    if (dq.i + 1 < dq.qs.length) { dq.i++; dq.picked = null; renderDaily(); top(); return; }
    const p = A.me();
    const { score, first } = dq;
    const total = dq.qs.length;
    if (first && dq.key === dayKey()) {
      p.stars += score;
      mark(p, 'quiz');
      dayOf(p, dayKey()).q = score;
      A.save();
      A.renderHud();
    }
    sfx.win();
    if (score >= 2) A.confetti();
    const n = streak(p);
    live = null;
    $app.innerHTML = `<section class="panel result">
      <div class="mascot" aria-hidden="true">${score === total ? '🥳' : score >= 2 ? '😺' : '🐯'}</div>
      <h1 class="result-score">오늘의 퀴즈 ${total}문제 중 ${score}문제 정답!</h1>
      <div class="result-stars" aria-hidden="true">${'⭐'.repeat(score)}${'☆'.repeat(total - score)}</div>
      <p>${first ? `별 <b>${score}개</b>를 받았어요.` : '오늘의 퀴즈 별은 하루에 한 번만 받아요. 연습으로 다시 풀었어요.'}</p>
      <p class="result-msg">${n ? `🔥 ${n}일 연속 탐험 중!` : ''}</p>
      <div class="cta-row">
        <a class="btn btn-green" href="#/home">🏠 오늘의 탐험 보기</a>
        <a class="btn btn-ghost" href="#/play">🎮 가족 놀이터</a>
      </div>
    </section>`;
    top();
  }

  // ---------- 가족 대결 퀴즈 ----------
  const BT_TRACKS = { kr: '🐯 한국사', world: '🌍 세계사', mix: '🔀 섞어서' };
  const BT_ROUNDS = [3, 5, 7];
  let bt = null;
  let btSetup = null;

  function viewBattle() {
    const players = A.players();
    live = null;
    bt = null;
    if (!btSetup) btSetup = { ids: players.map(p => p.id), track: 'mix', rounds: 3 };
    btSetup.ids = btSetup.ids.filter(id => players.some(p => p.id === id));
    $app.innerHTML = '<a class="back" href="#/play">← 가족 놀이터</a><div id="battle"></div>';
    renderBattleSetup();
  }
  function renderBattleSetup() {
    const box = here('battle');
    if (!box) return;
    const players = A.players();
    const s = btSetup;
    const few = players.length < 2;
    const seg = (name, value, opts) => `<div class="set-opts" role="group">${opts.map(([v, label]) =>
      `<button type="button" data-bt-set="${name}" data-value="${v}" aria-pressed="${String(v) === String(value)}">${label}</button>`).join('')}</div>`;
    box.innerHTML = `
      <header class="page-head">
        <h1>⚔️ 가족 대결 퀴즈</h1>
        <p>기기 하나를 돌려 가며 차례대로 문제를 풀어요. 문제는 <b>각자 난이도에 맞게</b> 나오니까 동생과 어른도 공평하게 겨룰 수 있어요.</p>
      </header>
      <section class="panel">
        <h2>누가 겨룰까요?</h2>
        ${few ? `<p>대결하려면 대원이 두 명 이상 있어야 해요.</p><div class="cta-row"><a class="btn btn-green" href="#/players">👨‍👩‍👧 대원 등록하러 가기</a></div>`
          : `<div class="bt-players">${players.map(p => `
            <button type="button" class="bt-player" data-bt-player="${p.id}" aria-pressed="${s.ids.includes(p.id)}">
              <span class="bt-avatar" aria-hidden="true">${p.avatar}</span><b>${esc(p.name)}</b><small>${A.LEVELS[p.level].icon} ${A.LEVELS[p.level].name}</small>
            </button>`).join('')}</div>
          <p class="hint">대원을 눌러 넣거나 뺄 수 있어요. 난이도는 <a href="#/players">대원 화면</a>에서 바꿔요.</p>
          <div class="set-row"><h3>문제 범위</h3>${seg('track', s.track, Object.entries(BT_TRACKS))}</div>
          <div class="set-row"><h3>한 사람당 문제 수</h3>${seg('rounds', s.rounds, BT_ROUNDS.map(n => [n, `${n}문제`]))}</div>
          <div class="cta-row"><button class="btn btn-red" type="button" data-fam="bt-start" ${s.ids.length < 2 ? 'disabled' : ''}>⚔️ 대결 시작!</button></div>
          ${s.ids.length < 2 ? '<p class="hint" role="status">두 명 이상 골라 주세요.</p>' : ''}`}
      </section>`;
  }
  function startBattle() {
    const s = btSetup;
    const players = A.players().filter(p => s.ids.includes(p.id));
    if (players.length < 2) return;
    const box = here('battle');
    const build = () => {
      if (!here('battle')) return;
      const used = new Set();
      const qs = {};
      players.forEach(p => {
        const pool = shuffle(poolFor(p.level, s.track));
        const fresh = pool.filter(q => !used.has(q));
        const mine = fresh.concat(pool.filter(q => used.has(q))).slice(0, s.rounds);
        mine.forEach(q => used.add(q));
        qs[p.id] = mine.map(prep);
      });
      bt = { players, qs, rounds: s.rounds, round: 0, turn: 0, phase: 'handoff', picked: null, scores: Object.fromEntries(players.map(p => [p.id, 0])) };
      renderBattle();
      top();
    };
    if (!players.some(p => p.level >= 3)) { build(); return; }
    // 심화 대원이 있으면 어른용 문제를 몇 시대 불러와요 (못 불러오면 보통 문제로)
    box.innerHTML = '<p class="panel hint">🎓 어른용 문제를 불러오는 중…</p>';
    const eras = shuffle(A.ALL_ERAS.filter(e => s.track === 'mix' || e.track === s.track)).slice(0, 4);
    Promise.all(eras.map(e => A.loadDeep(e.id))).then(build);
  }
  const btBoard = current => `<div class="bt-board" aria-label="점수판">${bt.players.map(p =>
    `<span class="bt-score${p.id === current ? ' now' : ''}"><span aria-hidden="true">${p.avatar}</span> ${esc(p.name)} <b>${bt.scores[p.id]}</b></span>`).join('')}</div>`;
  function renderBattle() {
    const box = here('battle');
    if (!box || !bt) return;
    const p = bt.players[bt.turn];
    if (bt.phase === 'handoff') {
      live = null;
      box.innerHTML = `${btBoard(p.id)}
        <section class="panel bt-handoff">
          <p class="bt-round">${bt.round + 1} / ${bt.rounds} 번째 문제</p>
          <div class="bt-big" aria-hidden="true">${p.avatar}</div>
          <h1>${esc(p.name)} 차례!</h1>
          <p>기기를 <b>${esc(p.name)}</b>에게 넘겨 주세요. <small>(${A.LEVELS[p.level].icon} ${A.LEVELS[p.level].name} 문제)</small></p>
          <div class="cta-row"><button class="btn btn-green" type="button" data-fam="bt-ready">준비됐어요! ▶</button></div>
        </section>`;
      const b = box.querySelector('[data-fam="bt-ready"]');
      if (b) b.focus({ preventScroll: true });
      return;
    }
    const q = bt.qs[p.id][bt.round];
    const answered = bt.picked !== null;
    const last = bt.round + 1 === bt.rounds && bt.turn + 1 === bt.players.length;
    box.innerHTML = questionHtml(q, bt.picked, {
      level: p.level,
      nextLabel: last ? '결과 보기 🏆' : '다음 차례 ▶',
      top: `${btBoard(p.id)}<div class="quiz-top"><span>${p.avatar} ${esc(p.name)}</span><span>${bt.round + 1} / ${bt.rounds}</span></div>`,
    });
    live = answered ? null : { q, answer: answerBattle };
    afterRender(box, answered);
  }
  function answerBattle(value) {
    if (!bt || bt.phase !== 'q' || bt.picked !== null) return;
    const p = bt.players[bt.turn];
    bt.picked = value;
    if (value === bt.qs[p.id][bt.round].right) { bt.scores[p.id]++; sfx.good(); A.confetti(30); } else sfx.bad();
    renderBattle();
  }
  function nextBattle() {
    A.stopSpeak();
    bt.picked = null;
    bt.turn++;
    if (bt.turn >= bt.players.length) { bt.turn = 0; bt.round++; }
    if (bt.round >= bt.rounds) { finishBattle(); return; }
    bt.phase = 'handoff';
    renderBattle();
    top();
  }
  function finishBattle() {
    const box = here('battle');
    const ranked = bt.players.slice().sort((a, b) => bt.scores[b.id] - bt.scores[a.id]);
    const topScore = bt.scores[ranked[0].id];
    const winners = ranked.filter(p => bt.scores[p.id] === topScore);
    const WIN_BONUS = 2;
    // 맞힌 만큼 별을 받고, 1등은 별 2개를 더 받아요
    bt.players.forEach(p => {
      p.stars += bt.scores[p.id] + (winners.includes(p) && topScore > 0 ? WIN_BONUS : 0);
      mark(p, 'play');
    });
    A.save();
    A.renderHud();
    sfx.win();
    A.confetti(90);
    live = null;
    const medals = ['🥇', '🥈', '🥉'];
    let rank = 0;
    const rows = ranked.map((p, i) => {
      if (i > 0 && bt.scores[p.id] < bt.scores[ranked[i - 1].id]) rank = i;
      return `<li class="${rank === 0 ? 'win' : ''}"><span class="bt-medal" aria-hidden="true">${medals[rank] || '🎖️'}</span><span class="bt-avatar" aria-hidden="true">${p.avatar}</span><b>${esc(p.name)}</b><span class="bt-pts">${bt.scores[p.id]} / ${bt.rounds}</span></li>`;
    }).join('');
    box.innerHTML = `<section class="panel result">
      <div class="mascot" aria-hidden="true">🏆</div>
      <h1 class="result-score">${winners.length > 1 ? `${winners.map(p => esc(p.name)).join(' · ')} 공동 우승!` : `${esc(winners[0].name)} 우승!`}</h1>
      <ol class="bt-rank">${rows}</ol>
      <p class="hint">모두 맞힌 문제 수만큼 별을 받았어요.${topScore > 0 ? ` 1등은 별 ${WIN_BONUS}개를 더 받아요.` : ''}</p>
      <div class="cta-row">
        <button class="btn btn-red" type="button" data-fam="bt-again">🔄 다시 대결</button>
        <a class="btn btn-ghost" href="#/play">🎮 가족 놀이터</a>
      </div>
    </section>`;
    bt = null;
    top();
  }

  // ---------- 짝 맞추기 ----------
  const MATCH_PAIRS = { 1: 4, 2: 6, 3: 8 };
  let mg = null;

  function viewMatch() {
    live = null;
    $app.innerHTML = `<a class="back" href="#/play">← 가족 놀이터</a>
      <header class="page-head">
        <h1>🧩 짝 맞추기</h1>
        <p>카드를 두 장씩 뒤집어 <b>사진</b>과 <b>설명</b>이 짝이 되게 맞춰요. 적게 뒤집을수록 잘한 거예요!</p>
      </header>
      <div id="match"></div>`;
    newMatch();
  }
  function newMatch() {
    const p = A.me();
    const pairs = MATCH_PAIRS[p.level] || 6;
    // 설명만 보고 짝을 찾을 수 있게, 한 판에는 설명이 서로 다른 카드만 나와요
    const seen = new Set();
    const cards = shuffle(A.ALL_CARDS).filter(c => A.cardPhoto(c) && !seen.has(c.nick) && seen.add(c.nick)).slice(0, pairs);
    const tiles = shuffle(cards.flatMap(c => [{ c, kind: 'pic' }, { c, kind: 'txt' }]));
    mg = { tiles, open: [], found: new Set(), moves: 0, busy: false, last: null, done: false, pairs };
    renderMatch();
  }
  function matchFace(t) {
    return t.kind === 'pic'
      ? `<span class="mt-pic">${cardThumb(t.c)}</span><span class="mt-name">${esc(t.c.name)}</span>`
      : `<span class="mt-txt">${esc(t.c.nick)}</span>`;
  }
  function renderMatch() {
    const box = here('match');
    if (!box || !mg) return;
    box.innerHTML = `
      <div class="quiz-top"><span>🧩 찾은 짝 <b id="mt-found">${mg.found.size}</b> / ${mg.pairs}</span><span>뒤집은 횟수 <b id="mt-moves">${mg.moves}</b></span></div>
      <div class="match-grid n${mg.tiles.length}">${mg.tiles.map((t, i) => {
        const up = mg.open.includes(i) || mg.found.has(t.c.id);
        return `<button type="button" class="mtile${up ? ' up' : ''}${mg.found.has(t.c.id) ? ' found' : ''}" data-mt="${i}" ${up ? `aria-label="${esc(t.kind === 'pic' ? t.c.name : t.c.nick)}"` : `aria-label="뒤집힌 카드 ${i + 1}"`}>
          <span class="mt-back" aria-hidden="true">🐯</span><span class="mt-front">${up ? matchFace(t) : ''}</span></button>`;
      }).join('')}</div>
      <div id="mt-msg" class="match-msg" role="status">${mg.last ? `✅ <b>${esc(mg.last.name)}</b> — ${esc(mg.last.nick)}` : '카드를 눌러 뒤집어 보세요.'}</div>
      <div id="mt-end"></div>`;
  }
  // 한 장만 고쳐 그려요 (뒤집는 움직임이 보이도록 전체를 다시 그리지 않아요)
  function paintTile(i) {
    const el = document.querySelector(`#match [data-mt="${i}"]`);
    if (!el) return;
    const t = mg.tiles[i];
    const up = mg.open.includes(i) || mg.found.has(t.c.id);
    el.classList.toggle('up', up);
    el.classList.toggle('found', mg.found.has(t.c.id));
    el.setAttribute('aria-label', up ? (t.kind === 'pic' ? t.c.name : t.c.nick) : `뒤집힌 카드 ${i + 1}`);
    if (up) el.querySelector('.mt-front').innerHTML = matchFace(t);
  }
  function flipTile(i) {
    if (!mg || mg.busy || mg.done || !here('match')) return;
    const t = mg.tiles[i];
    if (!t || mg.found.has(t.c.id) || mg.open.includes(i)) return;
    mg.open.push(i);
    paintTile(i);
    sfx.tap();
    if (mg.open.length < 2) return;
    mg.moves++;
    here('mt-moves').textContent = mg.moves;
    const [a, b] = mg.open;
    const ta = mg.tiles[a];
    const tb = mg.tiles[b];
    if (ta.c === tb.c) {
      mg.found.add(ta.c.id);
      mg.open = [];
      mg.last = ta.c;
      paintTile(a); paintTile(b);
      here('mt-found').textContent = mg.found.size;
      here('mt-msg').innerHTML = `✅ <b>${esc(ta.c.name)}</b> — ${esc(ta.c.nick)}`;
      sfx.good();
      if (mg.found.size === mg.pairs) finishMatch();
      return;
    }
    mg.busy = true;
    here('mt-msg').textContent = '아쉬워요, 짝이 아니에요. 어디 있었는지 기억해 두세요!';
    const game = mg;
    setTimeout(() => {
      if (mg !== game) return;
      mg.open = [];
      mg.busy = false;
      paintTile(a); paintTile(b);
    }, reduceMotion ? 900 : 1300);
  }
  function finishMatch() {
    mg.done = true;
    const stars = Math.ceil(mg.pairs / 2) + (mg.moves <= mg.pairs * 2 ? 1 : 0);
    const got = A.takeLocked({}, 1);
    const bonus = got.length ? 0 : 2;
    A.award(stars + bonus, got);
    sfx.win();
    A.confetti();
    const end = here('mt-end');
    end.innerHTML = `<section class="feedback good" role="status">
      <div class="fb-head"><span class="fb-mascot" aria-hidden="true">🐯</span><strong>${mg.pairs}쌍을 ${mg.moves}번 만에 모두 찾았어요! 🎉</strong></div>
      <p>별 <b>${stars + bonus}개</b>를 받았어요.${bonus ? ' (카드를 모두 모아서 보너스 별 포함!)' : ''}</p>
      ${got.length ? `<h2>🎁 새 카드 획득!</h2>${A.rewardCards(got)}` : ''}
      <div class="cta-row"><button class="btn btn-blue" type="button" data-fam="mt-new">🔄 한 판 더</button><a class="btn btn-ghost" href="#/play">🎮 가족 놀이터</a></div>
    </section>`;
    end.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
    if (got.length) setTimeout(sfx.card, 700);
  }

  // ---------- 사진 보고 맞히기 ----------
  const PHOTO_LEN = 5;
  let pg = null;

  function viewPhoto() {
    $app.innerHTML = '<a class="back" href="#/play">← 가족 놀이터</a><div id="photo"></div>';
    const p = A.me();
    const pool = A.ALL_CARDS.filter(c => A.cardPhoto(c));
    const nOpts = p.level === 1 ? 3 : 4;
    const qs = shuffle(pool).slice(0, PHOTO_LEN).map(c => {
      const sameType = pool.filter(x => x !== c && x.type === c.type && x.name !== c.name);
      // 보통·심화는 같은 시대나 같은 쪽(한국사·세계사)의 비슷한 카드를 보기로 내서 더 헷갈리게 해요
      const near = sameType.filter(x => x.era === c.era);
      const sameTrack = sameType.filter(x => x.era !== c.era && A.eraById[x.era].track === A.eraById[c.era].track);
      const others = sameType.filter(x => A.eraById[x.era].track !== A.eraById[c.era].track);
      const ordered = p.level === 1 ? shuffle(sameType) : shuffle(near).concat(shuffle(sameTrack), shuffle(others));
      const names = [...new Set(ordered.map(x => x.name))].slice(0, nOpts - 1);
      return { c, opts: shuffle([c.name].concat(names)), right: c.name };
    });
    pg = { qs, i: 0, score: 0, picked: null };
    renderPhoto();
  }
  function renderPhoto() {
    const box = here('photo');
    if (!box || !pg) return;
    const q = pg.qs[pg.i];
    const c = q.c;
    const ph = A.cardPhoto(c);
    const era = A.eraById[c.era];
    const total = pg.qs.length;
    const answered = pg.picked !== null;
    const correct = answered && pg.picked === q.right;
    const done = pg.i + (answered ? 1 : 0);
    const cls = o => !answered ? '' : o === q.right ? 'right' : o === pg.picked ? 'wrong' : 'dim';
    const ask = c.type === 'person' ? '이 사진과 관계있는 인물은 누구일까요?' : '이 사진은 무엇일까요?';
    box.innerHTML = `
      <div class="quiz-top"><span>📷 사진 보고 맞히기</span><span>${pg.i + 1} / ${total}</span><span>⭐ ${pg.score}</span></div>
      <div class="bar" role="progressbar" aria-label="진행" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${(done / total) * 100}%"></i></div>
      <section class="qcard ${answered ? '' : 'enter'}">
        <figure class="pq-photo"><img src="${esc(ph.file)}" alt="${answered ? esc(ph.caption) : '문제 사진'}" decoding="async">
          ${answered ? `<figcaption>${esc(ph.caption)}<small>${A.photoCredit(ph)}</small></figcaption>` : ''}</figure>
        <h1 class="qtext">${ask}</h1>
        <p class="hint">힌트: ${A.eraChip(era, true)} “${esc(c.nick)}”</p>
        <div class="choices">${q.opts.map((o, i) => `
          <button type="button" class="choice ${cls(o)}" data-fq="${esc(o)}" ${answered ? 'disabled' : ''}>
            <span class="choice-no" aria-hidden="true">${i + 1}</span>${esc(o)}
          </button>`).join('')}</div>
      </section>
      ${answered ? `<section class="feedback ${correct ? 'good' : 'bad'}" role="status">
        <div class="fb-head"><span class="fb-mascot" aria-hidden="true">🐯</span><strong>${correct ? '딩동댕! 정답이에요! 🎉' : `아쉬워요. 정답은 ‘${esc(q.right)}’예요.`}</strong></div>
        <p><b>${esc(c.name)}</b> — ${esc(c.desc)}</p>
        ${A.speakBtn(`${c.name}. ${c.desc}`)}
        <button class="btn btn-blue" type="button" data-fam="q-next">${pg.i + 1 < total ? '다음 사진 ▶' : '결과 보기 🏆'}</button>
      </section>` : ''}`;
    live = answered ? null : { q: { type: 'mc', opts: q.opts }, answer: answerPhoto };
    afterRender(box, answered);
  }
  function answerPhoto(value) {
    if (!pg || pg.picked !== null) return;
    pg.picked = value;
    if (value === pg.qs[pg.i].right) { pg.score++; sfx.good(); A.confetti(30); } else sfx.bad();
    renderPhoto();
  }
  function nextPhoto() {
    A.stopSpeak();
    if (pg.i + 1 < pg.qs.length) { pg.i++; pg.picked = null; renderPhoto(); top(); return; }
    const { score } = pg;
    const total = pg.qs.length;
    const want = score >= 4 ? 1 : 0;
    const got = A.takeLocked({}, want);
    const bonus = (want - got.length) * 2;
    A.award(score + bonus, got);
    sfx.win();
    if (score >= 3) A.confetti();
    live = null;
    $app.innerHTML = `<section class="panel result">
      <div class="mascot" aria-hidden="true">${score === total ? '🥳' : score >= 3 ? '😺' : '🐯'}</div>
      <h1 class="result-score">사진 ${total}장 중 ${score}장 정답!</h1>
      <div class="result-stars" aria-hidden="true">${'⭐'.repeat(score)}${'☆'.repeat(total - score)}</div>
      <p>별 <b>${score + bonus}개</b>를 받았어요.${bonus ? ' (카드를 모두 모아서 보너스 별 포함!)' : ''}</p>
      ${got.length ? `<h2>🎁 새 카드 획득!</h2>${A.rewardCards(got)}` : '<p class="hint">4장 이상 맞히면 카드를 받을 수 있어요!</p>'}
      <div class="cta-row">
        <a class="btn btn-blue" href="#/photo">🔄 한 판 더</a>
        <a class="btn btn-ghost" href="#/play">🎮 가족 놀이터</a>
      </div>
    </section>`;
    top();
    if (got.length) setTimeout(sfx.card, 700);
  }

  // ---------- 화면 등록과 이벤트 ----------
  A.registerView('daily', viewDaily);
  A.registerView('play', viewPlay);
  A.registerView('battle', viewBattle);
  A.registerView('match', viewMatch);
  A.registerView('photo', viewPhoto);

  // 지금 어느 놀이 화면인지에 따라 ‘다음’ 단추가 하는 일이 달라요
  function nextStep() {
    if (here('daily') && dq) nextDaily();
    else if (here('battle') && bt) nextBattle();
    else if (here('photo') && pg) nextPhoto();
  }

  document.addEventListener('click', e => {
    const t = e.target;
    const ans = t.closest('[data-fq]');
    if (ans && !ans.disabled && live) { live.answer(ans.dataset.fq); return; }
    const tile = t.closest('[data-mt]');
    if (tile) { flipTile(Number(tile.dataset.mt)); return; }
    const pl = t.closest('[data-bt-player]');
    if (pl && btSetup && here('battle')) {
      const id = pl.dataset.btPlayer;
      btSetup.ids = btSetup.ids.includes(id) ? btSetup.ids.filter(x => x !== id) : btSetup.ids.concat(id);
      renderBattleSetup();
      const again = document.querySelector(`[data-bt-player="${id}"]`);
      if (again) again.focus({ preventScroll: true });
      sfx.tap();
      return;
    }
    const set = t.closest('[data-bt-set]');
    if (set && btSetup && here('battle')) {
      const name = set.dataset.btSet;
      if (name === 'track' && BT_TRACKS[set.dataset.value]) btSetup.track = set.dataset.value;
      if (name === 'rounds' && BT_ROUNDS.includes(Number(set.dataset.value))) btSetup.rounds = Number(set.dataset.value);
      renderBattleSetup();
      const again = document.querySelector(`[data-bt-set="${name}"][aria-pressed="true"]`);
      if (again) again.focus({ preventScroll: true });
      sfx.tap();
      return;
    }
    const act = t.closest('[data-fam]');
    if (!act || act.disabled) return;
    switch (act.dataset.fam) {
      case 'open-card': openDailyCard(); sfx.tap(); break;
      case 'read-done': readDone(); break;
      case 'q-next': nextStep(); break;
      case 'bt-start': startBattle(); sfx.tap(); break;
      case 'bt-ready': if (bt && here('battle')) { bt.phase = 'q'; renderBattle(); top(); sfx.tap(); } break;
      case 'bt-again': viewBattle(); top(); sfx.tap(); break;
      case 'mt-new': newMatch(); top(); sfx.tap(); break;
    }
  });

  // 숫자 글쇠(1~4)나 O/X 글쇠로 답하기
  document.addEventListener('keydown', e => {
    if (!live || document.getElementById('modal') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!here('daily') && !here('battle') && !here('photo')) return;
    const key = e.key.toLowerCase();
    const q = live.q;
    if (q.type === 'mc' && /^[1-4]$/.test(key) && q.opts[Number(key) - 1] != null) live.answer(q.opts[Number(key) - 1]);
    else if (q.type === 'ox' && (key === 'o' || key === 'x')) live.answer(key.toUpperCase());
  });
})();
