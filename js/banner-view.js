(() => {
  'use strict';
  const config = window.WORLDSPA_BANNER;
  if (config?.enabled !== true) return;
  const text = key => typeof config[key] === 'string' ? config[key].trim() : '';
  const title = text('title');
  const start = text('start'), end = text('end');
  const byId = id => document.getElementById(id);
  const bar = byId('notice'), dialog = byId('noticeDialog');
  if (!title || !dialog?.showModal) return;

  // 잘못 입력한 기간은 무기한 게시로 처리하지 않는다.
  function validDay(day) {
    if (!day) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
    const value = new Date(day + 'T00:00:00Z');
    return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === day;
  }
  if (!validDay(start) || !validDay(end) || (end && start > end)) {
    console.warn('banner.js의 게시 시작일과 종료일을 확인하세요.');
    return;
  }

  const storageKey = 'worldspa.notice.hidden';
  const signature = JSON.stringify(config);
  const dayMs = 86400000;
  const kstNow = () => Date.now() + 9 * 3600000;
  const today = () => new Date(kstNow()).toISOString().slice(0, 10);
  let closed = false, hiddenDay = '', timer;

  function refresh() {
    clearTimeout(timer);
    const day = today();
    let dismissed = hiddenDay === day;
    try {
      dismissed ||= localStorage.getItem(storageKey) === day + signature;
    } catch { /* 저장소가 차단된 경우 이 탭에만 적용 */ }
    bar.hidden = closed || dismissed || day < start || !!(end && day > end);
    if (bar.hidden && dialog.open) dialog.close();
    if (!closed && (!end || day <= end)) {
      timer = setTimeout(refresh, dayMs - kstNow() % dayMs + 50);
    }
  }

  byId('noticeTitle').textContent = byId('noticeHeading').textContent = title;
  byId('noticeMessage').textContent = text('message');
  const image = byId('noticeImage'), file = text('image');
  const hasImage = /^[\p{L}\p{N}_ -][\p{L}\p{N}_. -]*\.(?:jpe?g|png|webp)$/iu.test(file);
  image.alt = text('imageAlt') || title;
  image.addEventListener('load', () => { image.hidden = false; });
  image.addEventListener('error', () => { image.hidden = true; });

  function setLink(url) {
    const link = byId('noticeLink');
    const internal = ['#visit','#priceTitle','#fitness','#about','#content'].includes(url);
    if (!internal) {
      if (!/^https:\/\//i.test(url)) return;
      try {
        const dest = new URL(url);
        if (dest.username || dest.password || dest.protocol !== 'https:') return;
        url = dest.href;
      } catch { return; }
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    link.href = url;
    link.textContent = (text('button') || '자세히 보기') + (internal ? ' →' : ' ↗');
    link.hidden = false;
    link.addEventListener('click', () => dialog.close());
  }
  setLink(text('link'));

  bar.querySelector('.notice-open').addEventListener('click', () => {
    refresh();
    if (bar.hidden) return;
    if (hasImage && !image.hasAttribute('src')) image.src = 'img/' + encodeURIComponent(file);
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  bar.querySelector('.notice-x').addEventListener('click', () => {
    closed = true;
    refresh();
  });
  dialog.querySelector('.notice-x').addEventListener('click', () => dialog.close());
  byId('noticeToday').addEventListener('click', () => {
    hiddenDay = today();
    try { localStorage.setItem(storageKey, hiddenDay + signature); } catch {}
    refresh();
  });
  // 상세창 안의 휠 입력을 오프닝의 관성 스크롤로 전달하지 않는다.
  dialog.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
  addEventListener('pageshow', refresh);
  addEventListener('storage', e => { if (e.key === storageKey) refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  refresh();
})();
