/*
 * 범이의 역사 탐험대 — 오프라인으로 쓰기
 *  - 서비스 워커(sw.js)를 등록해요. 한 번 본 글과 사진은 인터넷이 없어도 다시 볼 수 있어요.
 *  - 설정 창에 ‘전체 내려받기’ 단추를 넣어요. offline-files.json에 적힌 파일을 모두 저장해요.
 * 저장소 이름(SHELL·IMG)은 sw.js와 같아야 해요.
 */
(() => {
  'use strict';
  const A = window.HistoryApp;
  const SHELL = 'beomi-shell-v1';
  const IMG = 'beomi-img-v1';
  const DONE_KEY = 'beomi-offline-all';
  const supported = 'serviceWorker' in navigator && 'caches' in window && /^https?:$/.test(location.protocol);

  if (supported) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* 등록 실패: 그냥 온라인으로 써요 */ }); });
  }
  if (!A) return;

  // 내려받기 상태: idle(안 함) · run(받는 중) · done(끝) · fail(일부 실패)
  let job = { state: 'idle', done: 0, total: 0, failed: 0 };
  let list = null;
  const getDone = () => { try { return localStorage.getItem(DONE_KEY); } catch (e) { return null; } };
  const setDone = v => { try { if (v) localStorage.setItem(DONE_KEY, v); else localStorage.removeItem(DONE_KEY); } catch (e) { /* 저장이 막힌 브라우저 */ } };
  const mb = n => `${Math.round(n / 1048576)}MB`;

  function rowHtml() {
    if (!supported) {
      return `<h3>📴 오프라인으로 쓰기</h3>
        <p class="hint">이 브라우저(또는 파일을 직접 연 경우)에서는 오프라인 저장을 쓸 수 없어요. 웹 주소(https)로 열면 쓸 수 있어요.</p>`;
    }
    const online = navigator.onLine !== false;
    let state;
    if (job.state === 'run') state = `⬇️ 내려받는 중… ${job.done} / ${job.total}`;
    else if (job.state === 'fail') state = `⚠️ ${job.failed}개를 받지 못했어요. 인터넷을 확인하고 다시 눌러 주세요. (${job.done - job.failed} / ${job.total} 저장됨)`;
    else if (getDone()) state = '✅ 전체를 내려받았어요. 인터넷 없이도 모든 이야기와 사진을 볼 수 있어요.';
    else state = '한 번 본 이야기와 사진은 자동으로 저장돼서 인터넷이 없어도 다시 볼 수 있어요.';
    const bar = job.state === 'run'
      ? `<div class="bar off-bar" role="progressbar" aria-label="내려받기 진행" aria-valuemin="0" aria-valuemax="${job.total}" aria-valuenow="${job.done}"><i style="width:${job.total ? (job.done / job.total) * 100 : 0}%"></i></div>` : '';
    return `<h3>📴 오프라인으로 쓰기</h3>
      <p class="hint off-state" role="status">${state}${online ? '' : ' <b>(지금은 인터넷에 연결되어 있지 않아요)</b>'}</p>
      ${bar}
      <div class="row-gap">
        <button class="btn btn-ghost" type="button" data-off="all" ${job.state === 'run' || !online ? 'disabled' : ''}>⬇️ ${getDone() ? '다시 내려받기' : '전체 내려받기'}${list ? ` (약 ${mb(list.bytes)})` : ''}</button>
        ${getDone() || job.state === 'fail' ? `<button class="btn btn-ghost" type="button" data-off="clear" ${job.state === 'run' ? 'disabled' : ''}>🗑️ 저장한 파일 지우기</button>` : ''}
      </div>
      <p class="hint">전체 내려받기는 여행 가기 전처럼 미리 모두 받아 둘 때 써요. 와이파이에서 하기를 권해요. 유튜브 영상과 세부 연표의 일부 사진(위키미디어에서 바로 불러오는 사진)은 인터넷이 있어야 보여요.</p>`;
  }
  function paint() {
    const el = document.getElementById('offline-row');
    if (el) el.innerHTML = rowHtml();
  }
  async function loadList() {
    if (list) return list;
    const res = await fetch('offline-files.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('목록 없음');
    list = await res.json();
    return list;
  }

  async function downloadAll() {
    if (job.state === 'run') return;
    job = { state: 'run', done: 0, total: 0, failed: 0 };
    paint();
    try {
      const l = await loadList();
      const shell = await caches.open(SHELL);
      const img = await caches.open(IMG);
      const todo = ['./'].concat(l.core, l.more).map(u => [u, shell]).concat(l.images.map(u => [u, img]));
      job.total = todo.length;
      paint();
      let next = 0;
      const worker = async () => {
        while (next < todo.length) {
          const [url, cache] = todo[next++];
          try {
            // 사진은 이미 저장돼 있으면 건너뛰고, 글 파일은 새 것으로 바꿔요
            if (cache === img && await cache.match(url)) { job.done++; continue; }
            const res = await fetch(url, { cache: 'no-cache' });
            if (!res.ok) throw new Error(String(res.status));
            await cache.put(url, res);
          } catch (e) { job.failed++; }
          job.done++;
          if (job.done % 5 === 0) paint();
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
      job.state = job.failed ? 'fail' : 'done';
      setDone(job.failed ? '' : new Date().toISOString());
    } catch (e) {
      job = { state: 'fail', done: 0, total: 0, failed: 1 };
    }
    paint();
  }

  async function clearAll() {
    if (!window.confirm('저장해 둔 이야기와 사진을 지울까요? 학습 기록은 지워지지 않아요.')) return;
    try {
      const names = await caches.keys();
      await Promise.all(names.filter(n => n.startsWith('beomi-')).map(n => caches.delete(n)));
    } catch (e) { /* 무시 */ }
    setDone('');
    job = { state: 'idle', done: 0, total: 0, failed: 0 };
    paint();
  }

  A.registerHook('settings', () => {
    if (supported && !list) loadList().then(paint, () => {});
    return `<div class="set-row" id="offline-row">${rowHtml()}</div>`;
  });

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-off]');
    if (!b || b.disabled) return;
    if (b.dataset.off === 'all') downloadAll();
    else if (b.dataset.off === 'clear') clearAll();
  });
  window.addEventListener('online', paint);
  window.addEventListener('offline', paint);
})();
