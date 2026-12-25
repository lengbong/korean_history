/*
 * 범이의 역사 탐험대 — 한국사 세부 연표 화면
 * 주소: #/chron (전체 연표), #/era/<시대> (그 시대의 세부 연표), #/era/<시대>/story (예전 시대 이야기), #/chron/<시대>/<항목> (자세한 글)
 * 데이터: js/chron/<파일>.js (시대별 항목), js/chron/figs.js·basemap.js (도해), js/chron/images.js (사진과 출처) — 처음 볼 때만 불러와요.
 * 읽은 항목은 대원별로 player.chron = ['<시대>/<항목>', …] 에 저장해요.
 */
(() => {
  'use strict';

  const A = window.HistoryApp;
  if (!A || typeof ERAS === 'undefined') return;
  const esc = A.esc;
  const $app = document.getElementById('app');
  // 시대 id → 데이터 파일 (js/chron/ 아래). 여기 없는 시대는 예전처럼 시대 이야기만 나와요
  const FILES = {
    prehistoric: ['prehistoric'], gojoseon: ['gojoseon'], three: ['three'], nambuk: ['nambuk'], goryeo: ['goryeo'],
    joseon: ['joseon-1', 'joseon-2'], modern: ['modern'], japan: ['japan'], korea: ['korea'],
  };
  const LIST = ERAS.filter(e => FILES[e.id]);
  const KINDS = {
    king: ['👑', '왕·지도자'], event: ['📌', '사건'], war: ['⚔️', '전쟁·항쟁'],
    system: ['⚖️', '제도·경제'], culture: ['🎨', '문화·과학'], person: ['🙋', '인물'],
  };

  // ---------- 불러오기 ----------
  const loads = {};
  function script(name) {
    if (!loads[name]) {
      loads[name] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = `js/chron/${name}.js`;
        s.onload = resolve;
        s.onerror = () => { delete loads[name]; s.remove(); reject(new Error(name)); };
        document.head.appendChild(s);
      });
    }
    return loads[name];
  }
  const data = {};   // 시대 id → { overview, parts, items, roll, byId }
  let pics = null;   // 사진 id → 사진
  let figs = null;   // '<시대>/<항목>' → 도해 목록
  let figById = {};
  function build(id) {
    if (data[id]) return;
    const d = { overview: '', parts: [], items: [], roll: null };
    (window.CHRON_PARTS || []).filter(p => p.era === id).forEach(p => {
      d.overview = d.overview || p.overview || '';
      d.parts.push(...p.parts);
      d.items.push(...p.items);
      d.roll = d.roll || p.roll || null;
    });
    const at = Object.fromEntries(d.parts.map((p, i) => [p.id, i]));
    d.items = d.items.map((it, i) => [it, i]).sort(([a, i], [b, j]) => at[a.part] - at[b.part] || a.y - b.y || i - j).map(([it]) => it);
    d.byId = Object.fromEntries(d.items.map(it => [it.id, it]));
    data[id] = d;
  }
  function buildShared() {
    if (pics) return;
    pics = {};
    [typeof EXAM_IMAGES !== 'undefined' ? EXAM_IMAGES : [], typeof ERA_PHOTOS !== 'undefined' ? ERA_PHOTOS : [], window.CHRON_IMAGES || []]
      .forEach(list => list.forEach(m => { pics[m.id] = m; }));
    figs = {};
    (window.CHRON_FIGS || []).forEach(f => {
      figById[f.id] = f;
      f.at.forEach(k => (figs[k] = figs[k] || []).push(f));
    });
  }
  // 도해나 사진 목록을 못 불러와도 글은 보여 줘요
  function load(ids) {
    const soft = ['images', 'basemap', 'figs'].map(n => script(n).catch(() => null));
    const hard = ids.flatMap(id => FILES[id].map(script));
    return Promise.all([Promise.all(hard), Promise.all(soft)]).then(() => { buildShared(); ids.forEach(build); });
  }
  const eraOf = id => LIST.find(e => e.id === id);
  const picsOf = (eraId, it) => {
    const extra = (window.CHRON_PICS || {})[`${eraId}/${it.id}`] || [];
    return [...new Set([...(it.photo || []), ...extra])].map(id => pics[id]).filter(Boolean);
  };

  // ---------- 읽은 기록 ----------
  const readSet = () => new Set([].concat((A.me() || {}).chron || []));
  function markRead(key) {
    const p = A.me();
    if (!p) return;
    p.chron = Array.isArray(p.chron) ? p.chron : [];
    if (!p.chron.includes(key)) { p.chron.push(key); A.save(); }
  }

  // ---------- 공통 조각 ----------
  const bold = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const plain = s => String(s).replace(/\*\*/g, '');
  const kindTag = k => `<span class="ck-tag ck-${esc(k)}"><span aria-hidden="true">${KINDS[k][0]}</span> ${KINDS[k][1]}</span>`;
  const link = (href, text) => href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>` : esc(text);
  const credit = m => `사진: ${esc(m.author)} · ${link(m.license_url, m.license)} · ${link(m.source, '위키미디어 공용')}`;
  const picFig = m => `<figure class="chron-pic">
      <button type="button" class="photo-zoom" data-chron-pic="${esc(m.id)}" aria-label="${esc(m.caption)} 크게 보기"><img src="${esc(m.file)}" alt="${esc(m.caption)}" loading="lazy" decoding="async"></button>
      <figcaption>${esc(m.caption)}<small>${credit(m)}</small></figcaption>
    </figure>`;
  // 공용에서 바로 불러오는 사진이 안 열리면(인터넷 끊김 등) 빈 칸을 남기지 않아요
  document.addEventListener('error', ev => {
    const img = ev.target;
    if (!(img instanceof HTMLImageElement)) return;
    if (img.classList.contains('ci-thumb')) img.hidden = true;
    else { const fig = img.closest('.chron-pic'); if (fig) fig.hidden = true; }
  }, true);
  const loadingHtml = '<section class="panel"><p class="hint">연표를 불러오는 중…</p></section>';
  const failHtml = '<section class="panel"><p>연표를 불러오지 못했어요. 인터넷 연결을 확인한 뒤 다시 열어 주세요.</p><button type="button" class="btn btn-blue" data-chron-retry>다시 불러오기</button></section>';

  const tabs = (e, active) => FILES[e.id] ? `<nav class="seg chron-tabs" aria-label="보는 방법 고르기">
      <a href="#/era/${e.id}" ${active === 'chron' ? 'aria-current="page"' : ''}>📜 세부 연표</a>
      <a href="#/era/${e.id}/story" ${active === 'story' ? 'aria-current="page"' : ''}>📖 핵심 이야기</a>
    </nav>` : '';

  function row(e, it, read) {
    const key = `${e.id}/${it.id}`;
    const pic = picsOf(e.id, it)[0];
    const done = read.has(key);
    return `<li class="ci ck-${esc(it.kind)}${it.major ? ' major' : ''}" data-kind="${esc(it.kind)}" id="ci-${e.id}-${esc(it.id)}">
      <a class="ci-link" href="#/chron/${key}">
        <span class="ci-text">
          <span class="ci-when">${esc(it.when)}</span>
          <span class="ci-title"><span aria-hidden="true">${KINDS[it.kind][0]}</span> ${esc(it.title)}</span>
          ${it.sub ? `<span class="ci-sub">${esc(it.sub)}</span>` : ''}
          <span class="ci-sum">${esc(plain(it.sum))}</span>
          ${done ? '<span class="ci-read">✓ 읽음</span>' : ''}
        </span>
        ${pic ? `<img class="ci-thumb" src="${esc(pic.file.replace('/960px-', '/250px-'))}" alt="" loading="lazy" decoding="async">` : ''}
      </a>
    </li>`;
  }

  function filterBar(items) {
    const n = k => items.filter(it => it.kind === k).length;
    return `<div class="chron-filter" role="group" aria-label="종류별로 보기">
      <button type="button" data-chron-kind="" aria-pressed="true">전체 ${items.length}</button>
      <button type="button" data-chron-kind="major" aria-pressed="false">⭐ 뼈대만 ${items.filter(it => it.major).length}</button>
      ${Object.entries(KINDS).filter(([k]) => n(k)).map(([k, [icon, name]]) => `<button type="button" data-chron-kind="${k}" aria-pressed="false">${icon} ${name} ${n(k)}</button>`).join('')}
    </div>`;
  }
  function applyFilter() {
    const root = $app.querySelector('.chron');
    if (!root) return;
    const on = root.querySelector('[data-chron-kind][aria-pressed="true"]');
    const kind = on ? on.dataset.chronKind : '';
    const box = root.querySelector('[data-chron-q]');
    const q = box ? box.value.replace(/\s/g, '').toLowerCase() : '';
    let shown = 0;
    root.querySelectorAll('.ci').forEach(li => {
      // 찾는 말이 있으면 뼈대 항목이 아니어도 모두 찾아요
      const okKind = q || !kind || (kind === 'major' ? li.classList.contains('major') : li.dataset.kind === kind);
      const ok = okKind && (!q || li.textContent.replace(/\s/g, '').toLowerCase().includes(q));
      li.hidden = !ok;
      if (ok) shown++;
    });
    root.querySelectorAll('.chron-part').forEach(s => { s.hidden = !s.querySelector('.ci:not([hidden])'); });
    const none = root.querySelector('.chron-none');
    if (none) none.hidden = shown > 0;
  }

  // ---------- 시대별 세부 연표 ----------
  let lastItem = null; // 자세한 글에서 돌아오면 보던 자리로 가요
  let view = 0;        // 늦게 도착한 불러오기가 다른 화면을 덮지 않게 해요
  function whenLoaded(ids, render) {
    const mine = ++view;
    const hash = location.hash;
    const same = () => mine === view && location.hash === hash;
    if (pics && ids.every(id => data[id])) { render(); return; }
    load(ids).then(() => { if (same()) { render(); A.focusHeading(); } },
      () => { const b = $app.querySelector('#chron-body'); if (same() && b) b.innerHTML = failHtml; });
  }
  let kept = null;     // 글을 열기 전의 거르기·찾는 말
  function backToItem() {
    const id = lastItem;
    lastItem = null;
    if (id && kept && kept.hash === location.hash) {
      const q = $app.querySelector('[data-chron-q]');
      if (q) q.value = kept.q;
      const b = $app.querySelector(`[data-chron-kind="${kept.kind}"]`);
      if (b) pickKind(b);
    }
    kept = null;
    if (id) setTimeout(() => { const li = document.getElementById(id); if (li) li.scrollIntoView({ block: 'center' }); }, 0);
  }

  function viewEra(arg) {
    const e = eraOf(arg);
    if (!e || location.hash.split('/')[3] === 'story') { view++; A.viewEra(arg); return; }
    A.setTrack('kr');
    const next = ERAS[ERAS.indexOf(e) + 1];
    $app.innerHTML = `
      <a class="back" href="#/timeline/kr">← 한국사 연표로 돌아가기</a>
      <header class="era-banner" style="--era:${e.color}">
        <span class="era-emoji" aria-hidden="true">${e.emoji}</span>
        <div><p class="era-track">🗺️ 한국사</p><h1>${esc(e.name)}</h1><p>${esc(e.period)}</p></div>
      </header>
      ${tabs(e, 'chron')}
      <div id="chron-body" class="chron" style="--era:${e.color}">${loadingHtml}</div>`;
    whenLoaded([e.id], () => {
      const d = data[e.id];
      const read = readSet();
      const got = d.items.filter(it => read.has(`${e.id}/${it.id}`)).length;
      const kingFig = e.id === 'joseon' ? figById['kings-joseon'] : null;
      document.getElementById('chron-body').innerHTML = `
        <section class="panel chron-over">
          <h2>🧭 한눈에 보는 흐름</h2>
          <p>${bold(d.overview)}</p>
          <ol class="chron-flow">${d.parts.map((p, i) => `<li><button type="button" data-chron-part="${esc(p.id)}">
            <span class="cf-when">${esc(p.when || '')}</span><b>${i + 1}. ${esc(p.name)}</b><span class="cf-gist">${esc(plain(p.gist))}</span></button></li>`).join('')}</ol>
          <p class="hint">항목을 누르면 자세한 글과 사진이 나옵니다. 읽은 글 ${got} / ${d.items.length}</p>
        </section>
        ${d.roll ? `<details class="panel chron-roll"><summary>👑 ${esc(d.roll.title)} <small>펼쳐 보기</small></summary>
          ${kingFig ? figHtml(kingFig) : ''}
          <ol class="roll">${d.roll.rows.map(([no, name, when, line, id]) => {
            const inner = `<span class="roll-no">${esc(no)}</span><span class="roll-main"><b>${esc(name)}</b> <small>${esc(when)}</small><span>${esc(plain(line))}</span></span>`;
            return `<li>${id && d.byId[id] ? `<a href="#/chron/${e.id}/${esc(id)}">${inner}</a>` : `<div>${inner}</div>`}</li>`;
          }).join('')}</ol></details>` : ''}
        ${filterBar(d.items)}
        ${d.parts.map((p, i) => `<section class="chron-part" id="cp-${esc(p.id)}">
          <header><h2>${i + 1}. ${esc(p.name)} <small>${esc(p.when || '')}</small></h2><p>${esc(plain(p.gist))}</p></header>
          <ol class="clist">${d.items.filter(it => it.part === p.id).map(it => row(e, it, read)).join('')}</ol>
        </section>`).join('')}
        <div class="cta-row">
          <a class="btn btn-blue" href="#/quiz/${e.id}">❓ ${esc(e.short)} 퀴즈 풀기</a>
          <a class="btn btn-ghost" href="#/chron">📜 전체 연표</a>
          ${next ? `<a class="btn btn-ghost" href="#/era/${next.id}">다음 시대: ${esc(next.short)} ▶</a>` : ''}
        </div>`;
      backToItem();
    });
  }

  // ---------- 전체 연표 / 자세한 글 ----------
  function viewChron(arg) {
    const sub = location.hash.split('/')[3];
    if (arg && eraOf(arg)) { if (sub) viewItem(eraOf(arg), decodeURIComponent(sub)); else location.replace(`#/era/${arg}`); return; }
    A.setTrack('kr');
    $app.innerHTML = `
      <a class="back" href="#/timeline/kr">← 한국사 시대 고르기</a>
      <header class="page-head"><h1>📜 한눈에 보는 한국사 전체 연표</h1>
        <p>처음에는 흐름을 잡는 <b>뼈대 항목</b>만 보여 줍니다. ‘전체’를 누르면 모두 펼쳐지고, 찾기에 인물·사건 이름을 넣으면 모든 시대에서 찾아 줘요.</p></header>
      <div id="chron-body" class="chron chron-all">${loadingHtml}</div>`;
    whenLoaded(LIST.map(e => e.id), () => {
      const read = readSet();
      const all = LIST.flatMap(e => data[e.id].items);
      document.getElementById('chron-body').innerHTML = `
        <label class="dict-search"><span aria-hidden="true">🔎</span><span class="visually-hidden">연표에서 찾기</span><input type="search" data-chron-q placeholder="예: 세종, 임진왜란, 대동법" autocomplete="off"></label>
        <nav class="chron-eras" aria-label="시대로 바로 가기">${LIST.map(e => `<button type="button" data-chron-part="era-${e.id}" style="--era:${e.color}">${e.emoji} ${esc(e.short)}</button>`).join('')}</nav>
        ${filterBar(all)}
        <p class="panel chron-none" hidden>찾는 항목이 없어요. 다른 말로 찾아보세요.</p>
        ${LIST.map(e => `<section class="chron-part" id="cp-era-${e.id}" style="--era:${e.color}">
          <header><h2>${e.emoji} ${esc(e.name)} <small>${esc(e.period)}</small></h2><p>${bold(data[e.id].overview)}</p>
            <a class="mini" href="#/era/${e.id}">${esc(e.short)} 세부 연표 ${data[e.id].items.length}개 모두 보기 ›</a></header>
          <ol class="clist">${data[e.id].items.map(it => row(e, it, read)).join('')}</ol>
        </section>`).join('')}`;
      const major = $app.querySelector('[data-chron-kind="major"]');
      if (major) pickKind(major);
      backToItem();
    });
  }

  let fromAll = false; // 전체 연표에서 들어온 글은 전체 연표로 돌아가요
  function viewItem(e, id) {
    A.setTrack('kr');
    $app.innerHTML = `<div id="chron-body" class="chron" style="--era:${e.color}">${loadingHtml}</div>`;
    whenLoaded([e.id], () => {
      const d = data[e.id];
      const i = d.items.findIndex(it => it.id === id);
      const it = d.items[i];
      if (!it) { location.replace(`#/era/${e.id}`); return; }
      const key = `${e.id}/${it.id}`;
      const part = d.parts.find(p => p.id === it.part);
      const photos = picsOf(e.id, it);
      const prev = d.items[i - 1], next = d.items[i + 1];
      const n = it.body.length;
      // 첫 사진은 글 앞, 나머지는 문단 사이에 고르게 넣어요
      const at = photos.map((_, k) => k === 0 ? 0 : Math.min(n - 1, Math.max(1, Math.round((n * k) / photos.length))));
      const body = it.body.map((t, k) => photos.filter((_, j) => at[j] === k).map(picFig).join('') + `<p>${bold(t)}</p>`).join('');
      const dict = (it.dict || []).filter(w => typeof EXAM_DICT !== 'undefined' && EXAM_DICT.some(x => x.id === w));
      const related = (it.related || []).map(r => d.byId[r]).filter(Boolean);
      const side = (x, label) => x ? `<a class="chron-step" href="#/chron/${e.id}/${esc(x.id)}"><small>${label} · ${esc(x.when)}</small><b>${esc(x.title)}</b></a>` : '<span></span>';
      document.getElementById('chron-body').innerHTML = `
        <a class="back" href="${fromAll ? '#/chron' : `#/era/${e.id}`}">← ${fromAll ? '전체 연표' : `${esc(e.name)} 연표`}로 돌아가기</a>
        <article class="panel chron-item">
          <p class="chron-kicker">${kindTag(it.kind)} <span>${esc(e.name)} · ${esc(part ? part.name : '')}</span></p>
          <h1>${esc(it.title)}</h1>
          <p class="chron-when">${esc(it.when)}${it.sub ? ` · ${esc(it.sub)}` : ''}</p>
          <p class="deep-lead">${esc(plain(it.sum))}</p>
          <div class="deep-body chron-text">${body}</div>
          ${(figs[key] || []).map(figHtml).join('')}
          ${it.facts && it.facts.length ? `<section class="chron-facts"><h2>${it.kind === 'king' ? '🗓️ 재위 중 주요 일' : '🗓️ 차례로 보기'}</h2>
            <dl>${it.facts.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${bold(b)}</dd></div>`).join('')}</dl></section>` : ''}
          ${it.note ? `<aside class="chron-note"><h2>🔍 함께 생각하기</h2><p>${bold(it.note)}</p></aside>` : ''}
          ${A.speakBtn(`${it.title}. ${it.body.map(plain).join(' ')}`)}
          ${dict.length ? `<p class="chron-dict"><b>📖 역사 사전</b> ${dict.map(w => `<button type="button" class="term full" data-term-id="${esc(w)}">${esc(EXAM_DICT.find(x => x.id === w).term)}</button>`).join(' ')}</p>` : ''}
        </article>
        ${related.length ? `<section class="panel"><h2>🔗 이어서 보면 좋은 글</h2><ul class="chron-rel">${related.map(r => `<li><a href="#/chron/${e.id}/${esc(r.id)}"><b>${KINDS[r.kind][0]} ${esc(r.title)}</b><small>${esc(r.when)}</small></a></li>`).join('')}</ul></section>` : ''}
        <nav class="chron-steps" aria-label="앞뒤 항목">${side(prev, '◀ 앞 항목')}${side(next, '다음 항목 ▶')}</nav>`;
      markRead(key);
      lastItem = `ci-${e.id}-${it.id}`;
    });
  }

  // ---------- 도해 ----------
  const figBody = { map: mapFig, steps: stepsFig, table: tableFig, tree: treeFig, bars: barsFig, kings: kingsFig };
  function figHtml(f) {
    let inner = '';
    try { inner = figBody[f.type](f); } catch (err) { inner = ''; }
    return inner ? `<figure class="chron-fig fig-${f.type}"><p class="fig-title">🧩 ${esc(f.title)}</p>${inner}<figcaption>${esc(f.cap)}</figcaption></figure>` : '';
  }
  const PT = { cap: '도읍·중심지', win: '승리', bat: '싸움·사건', dot: '' };
  function mapFig(f) {
    const base = (window.CHRON_BASEMAP || {})[f.base];
    if (!base) return '';
    const [w, s, e, n] = f.box;
    const k = Math.cos(((s + n) / 2) * Math.PI / 180);
    const W = 640, sc = W / ((e - w) * k), H = Math.round((n - s) * sc);
    const xy = (lon, lat) => [+((lon - w) * k * sc).toFixed(1), +((n - lat) * sc).toFixed(1)];
    const land = base.map(r => 'M' + r.split(' ').map(p => xy(...p.split(',').map(Number)).join(' ')).join('L') + 'Z').join('');
    const rivers = ((window.CHRON_BASEMAP || {}).rivers || []).map(r => 'M' + r.split(' ').map(p => xy(...p.split(',').map(Number)).join(' ')).join('L')).join('');
    const curve = pts => {
      const q = pts.map(p => xy(...p));
      if (q.length < 3) return 'M' + q.map(p => p.join(' ')).join('L');
      let out = 'M' + q[0].join(' ');
      for (let i = 1; i < q.length - 1; i++) {
        const end = i === q.length - 2 ? q[i + 1] : [(q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2];
        out += `Q${q[i].join(' ')} ${end.map(v => +v.toFixed(1)).join(' ')}`;
      }
      return out;
    };
    const ways = (f.ways || []).map(y => `<path class="mw mw-${y.c}${y.dash ? ' dash' : ''}" d="${curve(y.p)}"${y.line ? '' : ` marker-end="url(#ah-${f.id}-${y.c})"`}/>`).join('');
    const mark = { cap: (x, y) => `<rect class="mp-cap" x="${x - 6}" y="${y - 6}" width="12" height="12" rx="2"/>`, win: (x, y) => `<circle class="mp-win" cx="${x}" cy="${y}" r="7"/>`, bat: (x, y) => `<path class="mp-bat" d="M${x - 6} ${y - 6}L${x + 6} ${y + 6}M${x + 6} ${y - 6}L${x - 6} ${y + 6}"/>`, dot: (x, y) => `<circle class="mp-dot" cx="${x}" cy="${y}" r="4.5"/>`, area: () => '' };
    const place = { l: [-12, 7, 'end'], r: [12, 7, 'start'], t: [0, -13, 'middle'], b: [0, 26, 'middle'] };
    const pts = f.pts.map(([name, lon, lat, kind, side]) => {
      const [x, y] = xy(lon, lat);
      const [dx, dy, anchor] = kind === 'area' ? [0, 7, 'middle'] : place[side || 'r'];
      return `${mark[kind](x, y)}<text class="mt${kind === 'area' ? ' mt-area' : ''}" x="${x + dx}" y="${y + dy}" text-anchor="${anchor}">${esc(name)}</text>`;
    }).join('');
    const icon = { cap: '<i class="lg lg-cap"></i>', win: '<i class="lg lg-win"></i>', bat: '<i class="lg lg-bat">✕</i>' };
    const kinds = f.key || ['cap', 'win', 'bat'].filter(t => f.pts.some(p => p[3] === t)).map(t => [t, PT[t]]);
    const legend = [...(f.ways || []).filter(y => y.name).map(y => `<li><i class="lg lg-way mw-${y.c}${y.dash ? ' dash' : ''}"></i>${esc(y.name)}</li>`), ...kinds.map(([t, name]) => `<li>${icon[t]}${esc(name)}</li>`)].join('');
    const heads = ['a', 'b', 'c', 'd'].map(c => `<marker id="ah-${f.id}-${c}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path class="mh mw-${c}" d="M0 0L10 5L0 10z"/></marker>`).join('');
    return `<svg class="cmap" style="max-width:${Math.min(700, Math.round(640 * W / H))}px" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(f.title)}: ${esc(f.pts.map(p => p[0]).join(', '))}"><defs>${heads}</defs><rect class="sea" width="${W}" height="${H}"/><path class="land" d="${land}"/><path class="river" d="${rivers}"/>${ways}${pts}</svg><ul class="map-key">${legend}</ul>`;
  }
  function stepsFig(f) {
    return `<ol class="fsteps">${f.steps.map(([when, name, text]) => `<li><span class="fs-when">${esc(when)}</span><b>${esc(name)}</b><span>${esc(text)}</span></li>`).join('')}</ol>`;
  }
  function tableFig(f) {
    return `<div class="ftable" tabindex="0" role="region" aria-label="${esc(f.title)} 표"><table><thead><tr>${f.head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${f.rows.map(r => `<tr>${r.map((c, i) => i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function treeFig(f) {
    const node = ([name, text, kids]) => `<li><div class="ft-node"><b>${esc(name)}</b>${text ? `<span>${esc(text)}</span>` : ''}</div>${kids && kids.length ? `<ul>${kids.map(node).join('')}</ul>` : ''}</li>`;
    return `<ul class="ftree">${node(f.tree)}</ul>`;
  }
  function barsFig(f) {
    return `<ul class="fbars">${f.rows.map(([name, v, text]) => `<li><b>${esc(name)}</b><span class="fb-track"><i style="width:${v}%"></i></span><small>${esc(text)}</small></li>`).join('')}</ul>`;
  }
  function kingsFig(f) {
    const CW = 150, RH = 74, X = c => (c - 2) * CW + CW / 2 + 5, Y = r => r * RH + 30;
    const pos = Object.fromEntries(f.nodes.map(nd => [nd[0], nd]));
    const H = Y(Math.max(...f.nodes.map(nd => nd[3]))) + 34;
    const lines = f.nodes.filter(nd => nd[4]).map(nd => {
      const p = pos[nd[4]], x1 = X(p[2]), y1 = Y(p[3]) + 21, x2 = X(nd[2]), y2 = Y(nd[3]) - 21, m = (y1 + y2) / 2;
      return `<path class="kl${nd[6] ? ' dash' : ''}" d="M${x1} ${y1}V${m}H${x2}V${y2}"/>`;
    }).join('');
    const boxes = f.nodes.map(([name, no, c, r, , id, tag]) => {
      const x = X(c), y = Y(r);
      const g = `<rect class="${no ? 'kb' : 'kb kb-no'}" x="${x - 62}" y="${y - 21}" width="124" height="42" rx="10"/><text class="${no ? 'kt' : 'kt kt-no'}" x="${x}" y="${y + 7}" text-anchor="middle">${no ? `${no}. ` : ''}${esc(name)}${tag ? `(${esc(tag)})` : ''}</text>`;
      return id ? `<a href="#/chron/joseon/${id}" aria-label="${no}대 ${esc(name)}">${g}</a>` : `<g>${g}</g>`;
    }).join('');
    return `<svg class="ckings" viewBox="0 0 460 ${H}" role="group" aria-label="${esc(f.title)}">${lines}${boxes}</svg>`;
  }

  // ---------- 이벤트 ----------
  function pickKind(btn) {
    btn.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    applyFilter();
  }
  document.addEventListener('input', ev => { if (ev.target.matches('[data-chron-q]')) applyFilter(); });
  document.addEventListener('click', ev => {
    const t = ev.target;
    const kind = t.closest('[data-chron-kind]');
    if (kind) { pickKind(kind); A.sfx.tap(); return; }
    const part = t.closest('[data-chron-part]');
    if (part) {
      let el = document.getElementById(`cp-${part.dataset.chronPart}`);
      if (el && el.hidden) { // 거르기 때문에 숨은 단락이면 전체로 되돌려요
        const q = $app.querySelector('[data-chron-q]');
        if (q) q.value = '';
        pickKind($app.querySelector('[data-chron-kind=""]'));
      }
      if (el) el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    const pic = t.closest('[data-chron-pic]');
    if (pic && pics) {
      const m = pics[pic.dataset.chronPic];
      if (m) A.openModal(`<figure class="zoom-fig"><img src="${esc(m.file)}" alt="${esc(m.caption)}"><figcaption><b>${esc(m.caption)}</b><small>${credit(m)}</small></figcaption></figure>`, m.caption);
      return;
    }
    if (t.closest('[data-chron-retry]')) { window.dispatchEvent(new HashChangeEvent('hashchange')); return; }
    const item = t.closest('.ci-link');
    if (item) {
      fromAll = !!item.closest('.chron-all');
      const q = $app.querySelector('[data-chron-q]');
      const on = $app.querySelector('[data-chron-kind][aria-pressed="true"]');
      kept = { hash: location.hash, q: q ? q.value : '', kind: on ? on.dataset.chronKind : '' };
    }
  });

  A.registerView('era', viewEra);
  A.registerView('chron', viewChron);
  A.registerHook('eraTabs', tabs);
  const banner = `<a class="chron-banner" href="#/chron"><span aria-hidden="true">📜</span><span><b>한눈에 보는 한국사 전체 연표</b><small>왕·사건·전쟁·제도·문화를 시간순으로 훑고, 눌러서 자세히 읽기</small></span><span aria-hidden="true">›</span></a>`;
  const prevHook = A.getHook('timeline');
  A.registerHook('timeline', track => (track === 'kr' ? banner : '') + (prevHook ? prevHook(track) : ''));
  const prevHome = A.getHook('home');
  A.registerHook('home', () => banner + (prevHome ? prevHome() : ''));
})();
