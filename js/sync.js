/*
 * 범이의 역사 탐험대 — 로그인과 기기 사이 기록 맞추기
 *
 * 로그인해야 쓸 수 있어요(잠금 화면은 js/app.js의 viewGate). 기록은 늘 이 기기에 먼저 저장하고(js/app.js) 서버(Supabase)와 맞춰요.
 * 두 기기에서 따로 공부해도 기록이 사라지지 않도록, 마지막으로 맞춘 기록(base)을 기준으로
 * ‘이 기기에서 바뀐 것’과 ‘서버에서 바뀐 것’을 합쳐요(덮어쓰지 않아요).
 *
 * state.sync = { login, token, owner, base, rev, pending }
 *   token   로그인 표 (없으면 로그아웃 상태)
 *   owner   이 기기의 기록이 이어진 계정
 *   base    마지막으로 서버와 맞춘 대원 기록 (null이면 아직 한 번도 맞추지 않음)
 *   rev     그때 서버 기록의 번호
 *   pending 보냈지만 아직 답을 받지 못한 저장 { op, rev, data }
 *
 * 서버 쪽 코드는 tools/supabase/history-sync.sql에 있어요.
 */
(() => {
  'use strict';
  const A = window.HistoryApp;
  if (!A || !A.syncPort) return; // 저장해 둔 옛 app.js와 섞여 열렸을 때 (다음에 열면 맞춰져요)
  const P = A.syncPort;
  const URL_BASE = 'https://abntaxzhhjezlkbkuxoz.supabase.co/rest/v1/rpc/';
  // 브라우저에 공개해도 되는 열쇠예요. 이 열쇠로는 history_* 함수만 부를 수 있고 표는 볼 수 없어요.
  const KEY = 'sb_publishable_FsIeX1vziFbVK6MeMsQ7iQ_naobxmnN';
  const esc = A.esc;
  const S = () => P.state().sync || null;
  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

  // ---------- 합치기 ----------
  // 서버를 거치면 키 순서가 바뀌므로 순서와 상관없이 비교해요
  const stable = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)
    ? Object.keys(x).sort().reduce((o, key) => { o[key] = x[key]; return o; }, {}) : x));
  const eq = (a, b) => stable(a) === stable(b);
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const arr = v => (Array.isArray(v) ? v : []);
  const num = v => (Number.isFinite(v) ? v : 0);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // 한쪽만 바뀌었으면 바뀐 쪽, 둘 다 바뀌었으면 이 기기 것 (기준이 없으면 서버 것)
  function three(known, b, l, r) {
    if (eq(l, r)) return l;
    if (!known) return r === undefined ? l : r;
    if (eq(l, b)) return r;
    return l;
  }
  // 별·푼 횟수처럼 쌓이는 수: 양쪽에서 늘어난 만큼 더해요 (기준이 없으면 큰 쪽)
  const count = (known, b, l, r) => (known ? Math.max(0, num(l) + num(r) - num(b)) : Math.max(num(l), num(r)));
  const union = (l, r) => [...new Set([...arr(r), ...arr(l)])];
  function mapOf(b, l, r, fn) {
    const out = {};
    new Set([...Object.keys(obj(r)), ...Object.keys(obj(l))]).forEach(k => {
      if (k === '__proto__') return;
      const v = fn(has(obj(b), k) ? b[k] : undefined, has(obj(l), k) ? l[k] : undefined, has(obj(r), k) ? r[k] : undefined);
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  const maxMap = (l, r) => mapOf({}, l, r, (_, x, y) => Math.max(num(x), num(y)));

  function mergeExam(known, b, l, r) {
    const out = mapOf(b, l, r, (x, y, z) => three(known, x, y, z));
    out.stats = mapOf(b.stats, l.stats, r.stats, (x, y, z) => {
      const [bb, ll, rr] = [arr(x), y === undefined ? arr(x) : arr(y), z === undefined ? arr(x) : arr(z)];
      const tries = count(known, bb[0], ll[0], rr[0]);
      return [tries, Math.min(tries, count(known, bb[1], ll[1], rr[1]))];
    });
    ['wrong', 'flashHard'].forEach(k => { out[k] = mapOf(b[k], l[k], r[k], (x, y, z) => three(known, x, y, z)); });
    const seen = new Set();
    out.mocks = [...arr(r.mocks), ...arr(l.mocks)]
      .filter(m => m && !seen.has(m.at) && seen.add(m.at)).sort((x, y) => x.at - y.at);
    return out;
  }

  function mergePlayer(b, l, r) {
    const known = !!b;
    b = obj(b);
    const out = mapOf(b, l, r, (x, y, z) => three(known, x, y, z));
    out.id = r.id;
    out.stars = count(known, b.stars, l.stars, r.stars);
    ['cards', 'stamps', 'chron'].forEach(k => { if (l[k] || r[k]) out[k] = union(l[k], r[k]); });
    out.best = maxMap(l.best, r.best);
    if (l.nations || r.nations) {
      const [bn, ln, rn] = [obj(b.nations), obj(l.nations), obj(r.nations)];
      out.nations = mapOf(bn, ln, rn, (x, y, z) => three(known, x, y, z));
      ['read', 'stamps'].forEach(k => { out.nations[k] = union(ln[k], rn[k]); });
      out.nations.best = maxMap(ln.best, rn.best);
    }
    if (l.exam || r.exam) out.exam = mergeExam(known, obj(b.exam), obj(l.exam), obj(r.exam));
    if (l.daily || r.daily) {
      const [bd, ld, rd] = [obj(b.daily), obj(l.daily), obj(r.daily)];
      out.daily = mapOf(bd, ld, rd, (x, y, z) => three(known, x, y, z));
      out.daily.best = Math.max(num(ld.best), num(rd.best));
      // 같은 날 두 기기에서 한 일은 모두 한 것으로 쳐요
      out.daily.days = mapOf(bd.days, ld.days, rd.days, (x, y, z) => (y && z
        ? Object.assign({}, z, y, { m: union(y.m, z.m) }, y.bonus || z.bonus ? { bonus: 1 } : {})
        : three(known, x, y, z)));
    }
    return out;
  }

  // base가 null이면 처음 맞추는 거라, 어느 쪽 대원도 지우지 않아요
  function mergePlayers(base, local, remote) {
    const by = list => new Map(arr(list).map(p => [p.id, p]));
    const [B, L, R] = [by(base), by(local), by(remote)];
    const out = [];
    new Set([...R.keys(), ...L.keys()]).forEach(id => {
      const [b, l, r] = [B.get(id), L.get(id), R.get(id)];
      if (l && r) { out.push(mergePlayer(b, l, r)); return; }
      const only = l || r;
      // 다른 쪽에서 지운 대원이에요. 그 뒤로 기록이 늘었으면 지우지 않고 남겨요
      if (b && eq(only, b)) return;
      out.push(only);
    });
    return out;
  }

  // 처음 연결할 때: 이름이 같은 대원이 양쪽에 있으면 같은 사람인지 물어보고 하나로 합쳐요
  function joinSameNames(remote) {
    const st = P.state();
    const base = [];
    st.players.forEach(p => {
      if (remote.some(r => r.id === p.id)) return;
      const same = remote.find(r => r.name === p.name && !st.players.some(x => x.id === r.id));
      if (!same) return;
      if (!window.confirm(`계정에도 ‘${p.name}’ 대원이 있어요. 같은 사람인가요?\n\n확인: 두 기록을 하나로 합쳐요.\n취소: 다른 사람으로 보고 따로 두어요.`)) return;
      if (st.currentId === p.id) st.currentId = same.id;
      p.id = same.id;
      base.push({ id: same.id, stars: 0 }); // 따로 쌓은 기록이라 별과 푼 횟수를 더해요
    });
    return base;
  }

  // ---------- 서버와 주고받기 ----------
  class ApiError extends Error { constructor(code) { super(code); this.code = code; } }
  async function rpc(name, body, keepalive) {
    let res;
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 20000);
    try {
      res = await fetch(URL_BASE + name, {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY },
        body: JSON.stringify(body), signal: stop.signal, keepalive: !!keepalive, cache: 'no-store',
      });
      if (!res.ok) throw new ApiError('server');
      const d = await res.json();
      if (!d || !d.ok) throw new ApiError((d && d.error) || 'server');
      return d;
    } catch (e) {
      throw e instanceof ApiError ? e : new ApiError('network');
    } finally { clearTimeout(timer); }
  }

  let status = 'idle'; // idle | busy | ok | error | expired | too_big
  let syncedAt = 0;
  let running = null;
  let again = false;
  let timer = null;
  const setStatus = s => { status = s; paintStatus(); };
  const dirty = s => !s.base || !eq(P.state().players, s.base);
  const newOp = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, '0')).join('');

  function takeRemote(s, data, rev) {
    const remote = arr(data).map(P.cleanPlayer).filter(Boolean);
    const st = P.state();
    const before = stable(st.players);
    let base = s.base;
    if (!base) base = joinSameNames(remote);
    // 가족 대결처럼 대원 객체를 붙잡고 있는 화면이 있어서, 있던 객체는 그대로 두고 내용만 바꿔요
    const held = new Map(st.players.map(p => [p.id, p]));
    st.players = clone(mergePlayers(base, clone(st.players), clone(remote))).map(p => {
      const old = held.get(p.id);
      if (!old) return p;
      Object.keys(old).forEach(k => { if (!has(p, k)) delete old[k]; });
      return Object.assign(old, p);
    });
    s.base = remote;
    s.rev = rev;
    P.persist();
    if (stable(st.players) !== before) P.refresh();
  }

  async function run(pull, leaving) {
    const mine = S();
    for (let i = 0; i < 6; i++) {
      const s = S();
      if (!s || !s.token || s !== mine) return;
      if (!s.base && !s.pending) {
        const d = await rpc('history_load', { p_token: s.token, p_rev: -1 });
        if (S() !== s) return;
        takeRemote(s, d.data, d.rev);
        pull = false;
        continue;
      }
      if (s.pending || dirty(s)) {
        if (!s.pending) { s.pending = { op: newOp(), rev: s.rev, data: clone(P.state().players) }; P.persist(); }
        const sent = s.pending;
        const body = { p_token: s.token, p_rev: sent.rev, p_op: sent.op, p_data: sent.data };
        // 화면을 떠날 때는 작은 자료만 끝까지 보낼 수 있어요(브라우저 제한 64KB)
        const d = await rpc('history_save', body, leaving && new Blob([JSON.stringify(body)]).size < 60000);
        if (S() !== s) return;
        if (d.applied) { s.base = sent.data; s.rev = d.rev; }
        s.pending = null;
        if (d.data) takeRemote(s, d.data, d.rev); else P.persist();
        pull = false;
        continue;
      }
      if (!pull) return;
      const d = await rpc('history_load', { p_token: s.token, p_rev: s.rev });
      if (S() !== s) return;
      if (d.data) takeRemote(s, d.data, d.rev);
      pull = false;
    }
  }

  // 한 번에 하나씩만 맞춰요. 도는 동안 또 부르면 끝난 뒤 한 번 더 돌아요
  function sync({ pull = false, leaving = false } = {}) {
    const s = S();
    if (!s || !s.token) return Promise.resolve(false);
    clearTimeout(timer); timer = null;
    if (running) { again = true; return running; }
    setStatus('busy');
    running = run(pull, leaving).then(() => { syncedAt = Date.now(); setStatus('ok'); return true; }, e => {
      if (e.code === 'session') {
        const now = S();
        if (now) { now.token = null; P.persist(); }
        setStatus('expired');
        P.refresh(); // 잠금 화면으로 돌아가요
      } else {
        setStatus(e.code === 'too_big' ? 'too_big' : 'error');
        if (e.code !== 'too_big') later(60000);
      }
      return false;
    }).finally(() => {
      running = null;
      if (again) { again = false; if (status === 'ok') later(500); }
    });
    return running;
  }
  function later(ms) {
    if (timer) return;
    timer = setTimeout(() => { timer = null; sync(); }, ms);
  }
  // 저장할 때마다 불려요. 잇따른 저장은 모아서 보내요
  P.onSave = () => { const s = S(); if (s && s.token) later(Math.max(2500, 10000 - (Date.now() - syncedAt))); };

  document.addEventListener('visibilitychange', () => {
    const s = S();
    if (!s || !s.token) return;
    if (document.visibilityState === 'visible') sync({ pull: true });
    else if (s.base && dirty(s)) sync({ leaving: true });
  });
  window.addEventListener('online', () => sync({ pull: true }));

  // ---------- 로그인 화면 ----------
  const ERR = {
    network: '인터넷에 연결되지 않았어요. 잠시 뒤 다시 해 주세요.',
    server: '서버가 답하지 않아요. 잠시 뒤 다시 해 주세요.',
    login: '아이디나 비밀번호가 맞지 않아요.',
    too_many: '너무 여러 번 틀렸어요. 15분쯤 뒤에 다시 해 주세요.',
    code: '가족 가입 코드가 맞지 않아요.',
    taken: '이미 있는 아이디예요. 다른 아이디를 골라 주세요.',
    full: '계정을 더 만들 수 없어요.',
    login_format: '아이디는 영어 소문자, 숫자, 밑줄(_)로 3~20자예요.',
    password_format: '비밀번호는 8자 이상이어야 해요. (한글은 24자까지)',
    session: '로그인이 풀렸어요. 다시 로그인해 주세요.',
  };
  const field = (label, name, type, auto, hint) => `<label class="field"><span>${label}</span>
    <input name="${name}" type="${type}" autocomplete="${auto}" autocapitalize="none" spellcheck="false" required maxlength="72">${hint ? `<small class="hint">${hint}</small>` : ''}</label>`;
  const say = text => { const el = document.getElementById('acc-msg'); if (el) el.textContent = text; };

  function openForm(kind) {
    const up = kind === 'signup';
    const pw = kind === 'password';
    const s = S();
    const title = up ? '가족 계정 만들기' : pw ? '비밀번호 바꾸기' : '로그인';
    A.openModal(`<form class="account-form" id="account-form" data-kind="${kind}" novalidate>
      <h2>${pw ? '🔑' : '☁️'} ${title}</h2>
      ${pw ? '' : `<div class="set-opts" role="group" aria-label="로그인 또는 가입">
        <button type="button" data-acc="login" aria-pressed="${!up}">로그인</button>
        <button type="button" data-acc="signup" aria-pressed="${up}">처음이에요 (가입)</button></div>
      <p class="hint">${up ? '계정 하나를 가족이 함께 써요. 대원 여러 명의 기록이 모두 저장돼요.' : '다른 기기에서 만든 계정으로 로그인하면 이어서 공부할 수 있어요.'}</p>`}
      ${pw ? field('지금 비밀번호', 'old', 'password', 'current-password') : field('아이디', 'login', 'text', 'username', up ? '영어 소문자, 숫자, 밑줄(_) 3~20자' : '')}
      ${field(pw ? '새 비밀번호' : '비밀번호', 'password', 'password', up || pw ? 'new-password' : 'current-password', up || pw ? '8자 이상. 다른 곳에서 쓰지 않는 것으로 정해 주세요.' : '')}
      ${up || pw ? field('비밀번호 한 번 더', 'again', 'password', 'new-password') : ''}
      ${up ? field('가족 가입 코드', 'code', 'text', 'off', '사이트를 만든 가족에게 물어보세요.') : ''}
      <label class="acc-show"><input type="checkbox" data-acc-show> 비밀번호 보기</label>
      ${up ? '<p class="hint">⚠️ 이메일을 받지 않아서 비밀번호를 잊으면 스스로 되찾을 수 없어요. 꼭 적어 두세요.</p>' : ''}
      <p class="acc-msg" id="acc-msg" role="alert"></p>
      <button class="btn btn-green" type="submit">${up ? '계정 만들기' : pw ? '바꾸기' : '로그인'}</button>
    </form>`, title);
    const first = document.querySelector('#account-form input');
    if (!pw && s && s.login) first.value = s.login;
    first.focus();
  }

  async function submit(form) {
    const kind = form.dataset.kind;
    const v = name => (form.elements[name] ? form.elements[name].value : '');
    const btn = form.querySelector('[type="submit"]');
    const login = v('login').trim().toLowerCase();
    if (kind === 'signup' && !/^[a-z0-9_]{3,20}$/.test(login)) { say(ERR.login_format); return; }
    if (kind !== 'login') {
      if ([...v('password')].length < 8 || new Blob([v('password')]).size > 72) { say(ERR.password_format); return; }
      if (v('password') !== v('again')) { say('두 비밀번호가 서로 달라요.'); return; }
    } else if (!login || !v('password')) { say('아이디와 비밀번호를 넣어 주세요.'); return; }
    btn.disabled = true;
    say('잠시만 기다려 주세요…');
    try {
      if (kind === 'password') {
        await rpc('history_password', { p_token: S().token, p_old: v('old'), p_new: v('password') });
        A.openModal('<h2>🔑 비밀번호를 바꿨어요</h2><p>다른 기기에서는 새 비밀번호로 다시 로그인해 주세요.</p>', '비밀번호 바꾸기');
        return;
      }
      const d = kind === 'signup'
        ? await rpc('history_signup', { p_code: v('code'), p_login: login, p_password: v('password') })
        : await rpc('history_login', { p_login: login, p_password: v('password') });
      await connect(d.login, d.token);
    } catch (e) {
      say(kind === 'password' && e.code === 'login' ? '지금 비밀번호가 맞지 않아요.' : ERR[e.code] || ERR.server);
      btn.disabled = false;
    }
  }

  async function connect(login, token) {
    const st = P.state();
    const old = st.sync;
    if (old && old.owner && old.owner !== login && st.players.length) {
      if (!window.confirm(`이 기기에는 ‘${old.owner}’ 계정의 기록이 있어요.\n‘${login}’ 계정의 기록으로 바꿀까요?\n\n마지막으로 맞춘 뒤 이 기기에서만 쌓은 기록은 사라져요.`)) {
        rpc('history_logout', { p_token: token }).catch(() => {});
        A.closeModal(false);
        return;
      }
      st.players = [];
      st.currentId = null;
    }
    const keep = old && old.owner === login ? { base: old.base, rev: old.rev, pending: old.pending } : { base: null, rev: -1, pending: null };
    if (running) await running;
    st.sync = Object.assign({ login, token, owner: login }, keep);
    P.persist();
    const ok = await sync({ pull: true });
    P.refresh();
    const n = P.state().players.length;
    A.openModal(`<h2>☁️ ${ok ? '로그인했어요' : '로그인은 됐지만 기록을 아직 못 맞췄어요'}</h2>
      <p>${ok ? (n ? `대원 ${n}명의 기록을 이 기기와 맞췄어요. 이제 다른 기기에서도 이어서 할 수 있어요.` : '이제 대원을 등록해 주세요. 기록은 저절로 계정에 저장돼요.') : '인터넷이 연결되면 저절로 다시 맞춰요.'}</p>
      <div class="cta-row"><button class="btn btn-green" type="button" data-close>${n ? '계속하기' : '대원 등록하기'}</button></div>`, '로그인');
    if (ok) A.sfx.win();
    if (n > 1 && location.hash !== '#/players') location.hash = '#/players';
  }

  async function logout() {
    const s = S();
    if (!s) return;
    const wipe = !!(document.getElementById('acc-wipe') || {}).checked;
    const msg = document.getElementById('acc-status');
    if (msg) msg.textContent = '⏳ 마지막 기록을 저장하는 중…';
    if (running) await running;
    const ok = await sync();
    if (!ok) {
      if (wipe) { if (msg) msg.textContent = '⚠️ 아직 서버에 저장하지 못한 기록이 있어서 지우지 않았어요. 인터넷 연결을 확인해 주세요.'; return; }
      if (s.token && !window.confirm('아직 서버에 저장하지 못한 기록이 있어요. 이 기기에는 남아 있어요.\n그래도 로그아웃할까요?')) { paintStatus(); return; }
    }
    if (s.token) rpc('history_logout', { p_token: s.token }).catch(() => {});
    clearTimeout(timer); timer = null;
    const st = P.state();
    if (wipe) { st.players = []; st.currentId = null; st.sync = undefined; } else s.token = null;
    P.persist();
    status = 'idle';
    A.closeModal(false);
    P.refresh();
  }

  // ---------- 설정 창과 대원 화면에 붙는 조각 ----------
  function statusText() {
    if (status === 'busy') return '⏳ 기록을 맞추는 중…';
    if (status === 'error') return '⚠️ 서버에 연결하지 못했어요. 기록은 이 기기에 있고, 연결되면 저절로 맞춰요.';
    if (status === 'too_big') return '⚠️ 기록이 너무 커서 서버에 저장하지 못했어요. 파일로 백업해 주세요.';
    if (syncedAt) return `✅ ${new Date(syncedAt).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}에 맞췄어요.`;
    return '';
  }
  function paintStatus() {
    const el = document.getElementById('acc-status');
    if (el) el.textContent = statusText();
  }

  A.registerHook('account', () => {
    const s = S();
    if (!s || !s.token) {
      return `<div class="set-row"><h3>☁️ 다른 기기에서 이어 하기</h3>
        <p class="hint">${s && s.owner ? `‘${esc(s.owner)}’ 계정에서 로그아웃된 상태예요. 다시 로그인하면 그동안의 기록을 합쳐요.` : '로그인해야 역사 탐험대를 쓸 수 있어요.'}</p>
        <div class="row-gap"><button class="btn btn-ghost" type="button" data-acc="login">로그인</button>
        ${s && s.owner ? '' : '<button class="btn btn-ghost" type="button" data-acc="signup">가족 계정 만들기</button>'}</div></div>`;
    }
    return `<div class="set-row"><h3>☁️ 계정: ${esc(s.login)}</h3>
      <p class="hint" id="acc-status" role="status">${statusText()}</p>
      <div class="row-gap">
        <button class="btn btn-ghost" type="button" data-acc="sync">🔄 지금 맞추기</button>
        <button class="btn btn-ghost" type="button" data-acc="password">🔑 비밀번호 바꾸기</button>
        <button class="btn btn-ghost" type="button" data-acc="logout">로그아웃</button>
      </div>
      <label class="acc-show"><input type="checkbox" id="acc-wipe"> 로그아웃할 때 이 기기의 기록 지우기 (남의 기기일 때)</label></div>`;
  });
  // 로그인하지 않았을 때 나오는 잠금 화면(js/app.js의 viewGate)에 들어가요
  A.registerHook('gate', () => {
    const s = S();
    const note = status === 'expired' ? ERR.session
      : s && s.owner ? `‘${esc(s.owner)}’ 계정에서 로그아웃된 상태예요.` : '';
    return `${note ? `<p class="gate-note" role="status">${note}</p>` : ''}
      <div class="cta-row"><button class="btn btn-green" type="button" data-acc="login">☁️ 로그인</button>
      <button class="btn btn-ghost" type="button" data-acc="signup">처음이에요 (가족 계정 만들기)</button></div>
      <p class="hint">계정을 만들려면 가족 가입 코드가 필요해요. 한 번 로그인하면 이 기기에서는 로그아웃할 때까지 인터넷 없이도 쓸 수 있어요.</p>`;
  });

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-acc]');
    if (!b) return;
    const act = b.dataset.acc;
    if (act === 'sync') sync({ pull: true });
    else if (act === 'logout') logout();
    else openForm(act);
  });
  document.addEventListener('change', e => {
    if (!e.target.matches('[data-acc-show]')) return;
    ['old', 'password', 'again'].forEach(n => { const i = e.target.form.elements[n]; if (i) i.type = e.target.checked ? 'text' : 'password'; });
  });
  document.addEventListener('submit', e => {
    if (e.target.id === 'account-form') { e.preventDefault(); submit(e.target); }
  });

  window.HistorySync = { mergePlayers, sync }; // 점검용
  document.addEventListener('DOMContentLoaded', () => setTimeout(() => sync({ pull: true }), 0));
})();
