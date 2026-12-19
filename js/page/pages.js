import { $, reduceMotion } from '../util.js?v=mxu8g2j1';
import { smoothTo, setScroller } from '../inertia.js?v=mxu8g2j1';

const WIPE = 'cubic-bezier(.7, 0, .2, 1)';

// 직접 진입한 해시와 사이트 안에서 연 패널은 닫을 때의 방문 기록 처리가 다름.
export function initPages() {
  const layer = $('pages');
  const pages = [...layer.querySelectorAll('.pg')];
  const hub = document.querySelector('.today');
  let current = null, previousFocus = null;
  const behind = [...document.querySelectorAll(".skip,.site-head,.sheet,.opening,#scrollHint")];

  pages.forEach(decorate);

  function wipe(el, x, y, opening, instant) {
    if (reduceMotion || instant || document.body.classList.contains("basic")) return Promise.resolve();
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const small = `circle(0px at ${x}px ${y}px)`, big = `circle(${r}px at ${x}px ${y}px)`;
    const duration = opening ? 900 : 700;
    const anim = el.animate({ clipPath: opening ? [small, big] : [big, small] }, { duration, easing: WIPE });

    const timeout = new Promise((res) => setTimeout(res, duration + 250));
    return Promise.race([anim.finished.catch(() => {}), timeout]).then(() => anim.cancel());
  }

  const toHub = () => scrollTo(0, document.querySelector('.today-pin').getBoundingClientRect().bottom + scrollY - innerHeight);
  let back = null;

  const offsetIn = (pg, el) => {
    const target = el.id === 'visit' ? el.querySelector('#locTitle') : el;
    return target.getBoundingClientRect().top - pg.getBoundingClientRect().top + pg.scrollTop - 120;
  };

  async function open(pg, { x = innerWidth / 2, y = innerHeight / 2, target = null, history: h = 'push', instant = false } = {}) {
    const url = '#' + (target?.id || pg.id);
    if (pg === current) {
      if (h !== 'none') history.replaceState(history.state, '', url);
      smoothTo(target ? offsetIn(pg, target) : 0);
      return;
    }
    const wasOpen = !!current;
    if (!wasOpen) previousFocus=document.activeElement;
    behind.forEach(el=>{el.inert=true});
    if (!wasOpen && h !== 'load') back = { y: scrollY, x, yy: y };
    current = pg;
    document.body.dataset.pg = pg.id;

    layer.hidden = false;
    document.body.classList.add('pg-open');
    pages.forEach((p) => { p.style.zIndex = p === pg ? 2 : 1; });
    pages.forEach(p=>{p.inert=p!==pg}); pg.hidden = false;
    pg.scrollTop = target ? offsetIn(pg, target) : 0;
    setScroller(pg);
    pg.focus({ preventScroll: true });

    if (h === 'push' && !wasOpen) history.pushState({ pg: pg.id, pushed: true }, '', url);
    else if (h !== 'none') history.replaceState({ pg: pg.id, pushed: !!(history.state && history.state.pushed) }, '', url);

    await wipe(pg, x, y, true, instant);
    if (current !== pg) return;
    pages.forEach((p) => { if (p !== pg) p.hidden = true; });
    pg.style.zIndex = '';
    document.body.classList.add('pg-full');
  }

  async function close({ x, y, history: h = 'replace' } = {}) {
    const pg = current;
    if (!pg) return;
    current = null;
    document.body.classList.remove('pg-full', 'pg-open');
    delete document.body.dataset.pg;
    if (back && previousFocus?.closest('.today') && !document.body.classList.contains('basic')) toHub(); else if (back) scrollTo(0, back.y); else if(document.body.classList.contains('basic')) scrollTo(0,0); else toHub();
    setScroller(null);
    if (h === 'replace') history.replaceState(null, '', location.href.split("#")[0]);

    const chip = hub.querySelector(`a[href="#${pg.id}"]`);
    if (x == null && back) { x = back.x; y = back.yy; }
    back = null;
    if (x == null) {
      const r = chip ? chip.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
      x = r.left + r.width / 2;
      y = r.top + r.height / 2;
    }
    await wipe(pg, x, y, false);
    if (current) return;
    pages.forEach((p) => { p.hidden = true; });
    layer.hidden = true;
    behind.forEach(el=>{el.inert=false});
    const target=previousFocus && previousFocus!==document.body ? previousFocus : chip || $("content");
    target.focus({preventScroll:true});previousFocus=null;
  }

  function closeByUser() {
    if (history.state && history.state.pushed) history.back();
    else close();
  }

  const pointOf = (e, el) => {
    if (e && e.detail > 0 && e.clientX + e.clientY > 0) return { x: e.clientX, y: e.clientY };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  function go(id, pt = {}) {
    if (id === 'content') {
      document.body.classList.remove('is-loading');$('loader').classList.add('is-done');
      if(document.body.classList.contains('basic')) scrollTo(0,0);else toHub(); setScroller(null);
      $('content').focus({preventScroll:true});return;
    }
    if (id === 'top') {
      if (document.body.classList.contains('basic') && !matchMedia('(prefers-reduced-motion: reduce)').matches && innerHeight >= 540 && !navigator.connection?.saveData) {
        history.replaceState(null, '', location.href.split('#')[0]); location.reload(); return;
      }
      close().then(() => { scrollTo(0,0); setScroller(null); });
      return;
    }
    const el = document.getElementById(id);
    if (!el) return;
    const pg = el.closest('.pg');
    if (pg) {
      open(pg, { ...pt, target: el === pg ? null : el, history: current ? 'replace' : 'push' });
    } else {
      close();
      requestAnimationFrame(() => smoothTo(el.getBoundingClientRect().top + scrollY - 20));
    }
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    e.preventDefault();
    const id = a.getAttribute('href').slice(1);
    if (id) go(id, pointOf(e, a));
  });

  layer.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.pg-close, .pg-home');
    if (b) closeByUser();
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && current && !document.querySelector('dialog[open]')) closeByUser(); });

  addEventListener('popstate', () => {
    const el = location.hash && document.getElementById(location.hash.slice(1));
    const pg = el && el.closest('.pg');
    if (pg) open(pg, { target: el === pg ? null : el, history: 'none' });
    else if (current) close({ history: 'none' });
  });

  const start = location.hash && document.getElementById(location.hash.slice(1));
  const startPg = start && start.closest('.pg');
  if (startPg) {

    history.scrollRestoration = 'manual';
    if (!document.body.classList.contains("basic")) toHub();
    const ro = new ResizeObserver(() => { if (current && !document.body.classList.contains("basic")) toHub(); else ro.disconnect(); });
    ro.observe(document.body);
    open(startPg, { target: start === startPg ? null : start, history: 'load', instant: true });
    history.replaceState({ pg: startPg.id, pushed: false }, '', location.hash);
  }
}

function decorate(pg) {
  pg.tabIndex = -1;

  const bar = document.createElement('div');
  bar.className = 'pg-bar';
  bar.innerHTML =
    '<button type="button" class="pg-home" aria-label="첫 화면으로 돌아가기">' +
    '<img src="img/logo.webp" alt="" width="611" height="509"></button>' +
    `<p class="pg-bar-name">${pg.dataset.ko}</p>` +
    '<button type="button" class="pg-close" aria-label="닫기">×</button>';
  pg.prepend(bar);

  const foot = $('pgFooter').content.cloneNode(true);
  foot.querySelectorAll('.js-year').forEach((el) => { el.textContent = new Date().getFullYear(); });
  pg.append(foot);
}
