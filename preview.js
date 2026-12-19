'use strict';
(()=>{const mods={};
mods["js/util.js"]=(()=>{
const $ = (id) => document.getElementById(id);

const isMobile = matchMedia('(max-width: 860px)').matches;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

const smooth = (x, a, b) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const ease = {
  out: (x) => 1 - Math.pow(1 - x, 3),
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),

  outBack: (x) => {
    const c1 = 1.25, c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  },
};

return {$,isMobile,reduceMotion,clamp,clamp01,smooth,ease};})();
mods["js/inertia.js"]=(()=>{
const { clamp, reduceMotion }=mods["js/util.js"];

const GLIDE = 1200;
const FOLLOW = 8.5;
const enabled = !reduceMotion && matchMedia('(pointer: fine)').matches;

// 상세 화면이 열리면 관성 스크롤 대상을 window에서 해당 패널로 전환.
let box = null;
let goal = 0, pos = 0, running = false, last = 0, setY = -1;
let glide = null;

const inOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;

const outQuart = (x) => 1 - Math.pow(1 - x, 4);
const inOutExpo = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2;

const getY = () => (box ? box.scrollTop : scrollY);
const putY = (y) => (box ? (box.scrollTop = y) : scrollTo(0, y));
const maxY = () => (box ? box.scrollHeight - box.clientHeight : document.documentElement.scrollHeight - innerHeight);

function run() {
  if (running) return;
  running = true;
  last = performance.now() - 16;
}

function inertiaTick(now) {
  if (glide) {
    const u = clamp((now - glide.t0) / glide.ms, 0, 1);
    pos = goal = glide.from + (glide.to - glide.from) * glide.fn(u);
    setY = Math.round(pos);
    putY(setY);
    if (u >= 1) glide = null;
    return;
  }
  if (!running) return;
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  pos += (goal - pos) * (1 - Math.exp(-dt * FOLLOW));
  if (Math.abs(goal - pos) < 0.3) pos = goal;
  setY = Math.round(pos);
  if (setY !== Math.round(getY())) putY(setY);
  if (pos === goal) running = false;
}

function setScroller(el) {
  box = el || null;
  running = false;
  glide = null;
  pos = goal = getY();
  setY = -1;
}

function glideTo(y, ms = 1200, curve = 'expo') {
  if (!enabled || document.body.classList.contains("basic")) { (box || window).scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' }); return; }
  running = false;
  glide = { from: getY(), to: clamp(y, 0, maxY()), t0: performance.now(), ms, fn: curve === 'soft' ? inOutSine : curve === 'out' ? outQuart : inOutExpo };
}

function smoothTo(y) {
  if (!enabled || document.body.classList.contains('basic')) {
    (box || window).scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' });
    return;
  }
  glide = null;
  if (!running) pos = getY();
  goal = clamp(y, 0, maxY());
  run();
}

function initInertia() {
  if (!enabled) return;
  goal = pos = scrollY;

  addEventListener('wheel', (e) => {
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.defaultPrevented || document.body.classList.contains("basic")) return;
    let d = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1);

    if (Math.abs(d) >= 50) d *= clamp(innerHeight / 820, 0.9, 1.35);
    e.preventDefault();
    glide = null;
    if (!running) pos = goal = getY();
    goal = clamp(goal + d, 0, maxY());
    run();
  }, { passive: false });

  document.addEventListener('scroll', () => {
    if (!running && Math.abs(getY() - setY) > 2) pos = goal = getY();
  }, { passive: true, capture: true });
}

return {GLIDE,inertiaTick,setScroller,glideTo,smoothTo,initInertia};})();
mods["js/page/status.js"]=(()=>{
// 한국 현지 시간을 UTC 필드로 읽으면 방문자 기기의 시간대에 영향을 받지 않는다.
function spaStatus(now) {
  const local = new Date(now.getTime() + 9 * 3600000);
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), date = local.getUTCDate();
  const hour = local.getUTCHours();

  function lastWednesday(month) {
    const last = new Date(Date.UTC(y, month + 1, 0));
    last.setUTCDate(last.getUTCDate() - (last.getUTCDay() + 4) % 7);
    return last;
  }

  const rest = lastWednesday(m).getUTCDate();
  const off = date === rest;
  const next = lastWednesday(m + (date >= rest ? 1 : 0));
  const sauna = !off && hour >= 5;
  const gym = sauna && hour < 23;
  const state = off ? '오늘 정기휴무' : !sauna ? '오전 5시 개장' : gym ? '모두 영업 중' : '사우나만 영업 중';
  return {sauna, gym, off, state, next, local};
}

function initStatus() {
  const id = name => document.getElementById(name);
  function refresh() {
    const {sauna,gym,off,state,next} = spaStatus(new Date());
    const key = off ? 'off' : !sauna ? 'closed' : gym ? 'open' : 'soon';
    const status = id('fStatus');
    status.dataset.state = document.body.dataset.state = key;
    status.querySelector('.status-text').textContent = gym ? '영업 중' : state;
    id('todayState').textContent = off ? '오늘은 정기휴무입니다' : !sauna ? '오전 5시에 문을 열어요' : gym ? '지금 영업 중이에요' : '사우나만 영업 중이에요';
    id('todaySub').textContent = off ? '내일 오전 5시부터 이용하실 수 있습니다.' : !sauna ? '사우나와 헬스 모두 오전 5시에 시작합니다.' : gym ? '부산 동구 초량동 · 지하 600m 천연 광천수' : '헬스는 밤 11시에 마감했습니다.'
    id('nextOff').textContent = '다음 휴무 ' + (next.getUTCMonth()+1) + '월 ' + next.getUTCDate() + '일';
  }
  refresh();
  setInterval(refresh,15000);
  document.addEventListener('visibilitychange',refresh);
}

return {initStatus};})();
mods["js/page/page.js"]=(()=>{
function initReveal() {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    }
  }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('.rv').forEach((el) => io.observe(el));
}

// 홈 맨 아래 바닥글: 분야별 페이지와 같은 것을 복사해 넣음
function initHomeFooter() {
  const slot = document.getElementById('homeFooter'), tpl = document.getElementById('pgFooter');
  if (!slot || !tpl) return;
  const foot = tpl.content.cloneNode(true);
  foot.querySelectorAll('.js-year').forEach((el) => { el.textContent = new Date().getFullYear(); });
  slot.append(foot);
}

function initPage() {
  initHomeFooter();
  initReveal();
  const $ = s => document.querySelector(s);
  const all = s => [...document.querySelectorAll(s)];
  const groups = all('.priceGroup'), tabs = all('#types button');
  function showRates(n) {
    tabs.forEach((tab,i) => {
      tab.setAttribute('aria-pressed',String(i===n));
      groups[i].hidden = i!==n;
    });
  }
  tabs.forEach((button,n) => button.onclick = () => showRates(n));
  showRates(0);
  $('.charges').classList.add('ready');
  const sheet = $('#rateSheet');
  $('.original').onclick = e => {
    if(!sheet.showModal) return;
    e.preventDefault();
    $('#rateSheet img').src=e.currentTarget.href;
    sheet.classList.remove('zoomed');
    $('#rateSheet .zoom').textContent='확대';
    sheet.showModal();
    $('#rateSheet section').scrollTo(0,0);
  };
  $('#rateSheet .close').onclick=()=>sheet.close();
  $('#rateSheet .zoom').onclick=function(){
    this.textContent=sheet.classList.toggle('zoomed')?'축소':'확대';
  };
  sheet.addEventListener('wheel', e => e.stopPropagation(), {passive:true});
}

return {initPage};})();
mods["js/page/pages.js"]=(()=>{
const { $, reduceMotion }=mods["js/util.js"];
const { smoothTo, setScroller }=mods["js/inertia.js"];

const WIPE = 'cubic-bezier(.7, 0, .2, 1)';

// 직접 진입한 해시와 사이트 안에서 연 패널은 닫을 때의 방문 기록 처리가 다름.
function initPages() {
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

return {initPages};})();
mods["js/intro/sequence.js"]=(()=>{
const { clamp, isMobile, reduceMotion }=mods["js/util.js"];

// f: 스크롤로 넘기는 본 영상 300장 (바다 → 잠수 → 수직갱을 따라 지하 600m), h: 첫 화면 반복용 96장. 모바일은 홀수 프레임만 로드.
// 영상은 blender/intro.py 로 만듦 (WorldSpa_Preview_v1/blender)
const SEQ = { dir: 'seq/', first: 1, last: 300, step: isMobile ? 2 : 1 };
const COUNT = Math.floor((SEQ.last - SEQ.first) / SEQ.step) + 1;
const LOOP = { n: 96, fade: 16, fps: 24, step: isMobile ? 2 : 1 };

// Blender 프레임 번호의 주요 지점
const F = {
  seaEnd: 150,    // 수면 아래로
  shaftTop: 195,  // 수직갱 입구
  floor: 285,     // 600m 바닥 도착
  end: 299,       // 바닥의 빛에 다가감 (285 → 299 는 빛이 번지는 스크롤 구간에서 진행)
};

const P2F = [[0, 1], [0.12, 80], [0.205, 150], [0.29, F.shaftTop], [0.455, F.floor]];
function frameAt(p) {
  let i = 0;
  while (i < P2F.length - 2 && p > P2F[i + 1][0]) i++;
  const [p0, f0] = P2F[i], [p1, f1] = P2F[i + 1];
  return f0 + (f1 - f0) * clamp((p - p0) / (p1 - p0), 0, 1);
}

function depthAt(f) {
  if (f < 160) return 0;
  if (f < F.shaftTop) return ((f - 160) / (F.shaftTop - 160)) * 30;
  return Math.min(600, 30 + ((f - F.shaftTop) / (F.floor - F.shaftTop)) * 570);
}

const pad4 = (n) => String(n).padStart(4, '0');
const canBitmap = typeof window.createImageBitmap === 'function';

function loadSequence() {
  const imgs = new Array(COUNT).fill(null);
  const loopImgs = new Array(LOOP.n).fill(null);
  const sources = new Map(), pending = new Set(), failed = new Set();
  const limit = isMobile ? 3 : 5;
  const span = LOOP.n - LOOP.fade;
  let wanted = new Set(), previous = -1, loop = -1;
  let firstDone, ready = false;
  const firstReady = new Promise(resolve => { firstDone = resolve; });
  const timer = setTimeout(firstDone, 3500);

  function slot(key) {
    return key < COUNT ? imgs[key] : loopImgs[key - COUNT];
  }

  function put(key, frame) {
    if (key < COUNT) imgs[key] = frame;
    else loopImgs[key - COUNT] = frame;
  }

  const urlOf = (key) => SEQ.dir + (key < COUNT ? 'f_' + pad4(SEQ.first + key * SEQ.step) : 'h_' + pad4(key - COUNT + 1)) + '.webp';

  // 압축본(blob) 받기. 한 번 받은 것은 sources 에 두고 다시 받지 않는다. 받는 중인 것도 기억해서 두 번 요청하지 않는다.
  const fetching = new Map();
  function getBlob(key, low) {
    if (sources.has(key)) return Promise.resolve(sources.get(key));
    let p = fetching.get(key);
    if (!p) {
      p = fetch(urlOf(key), low ? { priority: 'low' } : undefined)
        .then((r) => { if (!r.ok) throw new Error(urlOf(key)); return r.blob(); })
        .then((b) => { sources.set(key, b); return b; })
        .finally(() => { fetching.delete(key); preload(); });
      fetching.set(key, p);
    }
    return p;
  }

  /*
    미리 받기
    전에는 스크롤이 닿은 프레임만 그때그때 받아서, 인터넷으로 볼 때 받는 동안 화면이 못 따라오고 끊겼다.
    지금은 스크롤 위치보다 앞쪽 프레임의 압축본을 미리 받아 둔다 (닿았을 때는 풀기만 하면 됨).
    오프닝을 벗어나면(홈으로 건너뜀 · 페이지 열림) 멈춘다 → 안 본 영상은 내려받지 않아 데이터를 아낀다.
  */
  // 동시에 미리 받는 개수. 파일 하나에 0.2초쯤 걸리는데 대부분 기다리는 시간이라, 여러 개를 같이 받을수록 빨리 끝난다 (4개일 때 초당 20장 → 10개일 때 초당 약 50장)
  const PRE = location.protocol === 'file:' ? 0 : isMobile ? 6 : 10;
  let preOn = true;
  function nextToFetch() {
    const need = (key) => !sources.has(key) && !fetching.has(key) && !failed.has(key);
    const i = Math.max(previous, 0);
    if (i <= 3 && loop >= 0) {   // 첫 화면에 있을 땐 반복 물결부터
      for (let d = 0; d < LOOP.n; d += LOOP.step) { const key = COUNT + (loop + d) % LOOP.n; if (need(key)) return key; }
    }
    for (let k = i + 1; k < COUNT; k++) if (need(k)) return k;   // 앞쪽(아직 안 본 쪽) 먼저
    for (let k = i - 1; k >= 0; k--) if (need(k)) return k;
    return -1;
  }
  function preload() {
    if (!PRE || !preOn) return;
    while (fetching.size < PRE) {
      const key = nextToFetch();
      if (key < 0) return;
      getBlob(key, true).catch(() => failed.add(key));
    }
  }

  async function decode(key) {
    if (location.protocol === 'file:') {
      const frame = new Image();
      frame.src = urlOf(key);
      await frame.decode();
      return frame;
    }
    const blob = await getBlob(key);
    if (canBitmap) return createImageBitmap(blob);
    const frame = new Image();
    const objectURL = URL.createObjectURL(blob);
    try {
      frame.src = objectURL;
      await frame.decode();
      return frame;
    } finally {
      URL.revokeObjectURL(objectURL);
    }
  }

  async function load(key) {
    pending.add(key);
    try {
      const frame = await decode(key);
      if (!wanted.has(key)) frame.close?.();
      else {
        put(key, frame);
        if (!ready && key < COUNT) {
          ready = true;
          clearTimeout(timer);
          firstDone();
        }
      }
    } catch {
      failed.add(key);
    } finally {
      pending.delete(key);
      pump();
    }
  }

  function pump() {
    for (const key of wanted) {
      if (pending.size >= limit) break;
      if (!pending.has(key) && !slot(key) && !failed.has(key)) load(key);
    }
  }

  function replace(next) {
    for (const key of wanted) {
      if (next.has(key)) continue;
      slot(key)?.close?.();
      put(key, null);
    }
    wanted = next;
    pump();
  }

  function prepare(i, k) {
    const j = reduceMotion || k < 0 ? -1 : k - k % LOOP.step;
    if (previous === i && loop === j) return;
    previous = i;
    loop = j;
    const next = new Set([i, Math.min(i + 1, COUNT - 1)]);
    if (j >= 0) {
      for (const d of [0, 1, -1, 2, 3, 4, 5, 6]) {
        const t = (j + span + d * LOOP.step) % span;
        next.add(COUNT + t);
        if (t < LOOP.fade) next.add(COUNT + span + t);
      }
    }
    const radius = isMobile ? 4 : 8;
    for (let d = 1; d <= radius; d++) {
      if (i + d < COUNT) next.add(i + d);
      if (i >= d) next.add(i - d);
    }
    // 큰 폭으로 이동했을 때 다음 사진이 준비되기 전까지 쓸 기준 프레임.
    if (i > 3) for (let a = 0; a < COUNT; a += 30) next.add(a);
    if (i > 3) next.add(COUNT - 1);
    replace(next);
    preOn = true;
    preload();
  }

  function suspend() {
    preOn = false;
    if (!wanted.size) return;
    previous = loop = -1;
    replace(new Set());
  }

  prepare(0, 0);
  return {
    imgs, firstReady, prepare, suspend,
    progress: () => ready ? 1 : 0.2,

    nearest(i) {
      if (imgs[i]) return i;
      for (let d = 1; d < COUNT; d++) {
        if (imgs[i - d]) return i - d;
        if (imgs[i + d]) return i + d;
      }
      return -1;
    },

    loopAt(j) {
      for (let d = 0; d < LOOP.n; d++) {
        const a = loopImgs[(j - d + LOOP.n) % LOOP.n];
        if (a) return a;
      }
      return null;
    },
  };
}

return {SEQ,COUNT,LOOP,F,frameAt,depthAt,loadSequence};})();
mods["js/intro/renderer.js"]=(()=>{
/*
  오프닝 캔버스 그리기
  - 스크롤 위치에 맞는 프레임을 그림 (두 프레임 사이는 겹쳐서 부드럽게)
  - 첫 화면은 반복 물결 영상을 덮어 그림
  - 살아 있는 화면: 스크롤을 멈춰도 가만히 있지 않게
      떠 있는 느낌  프레임이 앞뒤로 아주 조금 오감 (카메라가 물에 떠 있는 듯)
      물결         수면 부분을 가는 띠로 잘라 위아래·좌우로 살짝 밀어 그림 (일렁임)
      햇빛 반짝임   해가 비친 길 위에서 작은 빛이 깜빡임
      부유물        물속에서는 위로 떠오르고, 수직갱에서는 가운데서 바깥으로 지나감
      바닥의 빛     600m 쪽 빛이 숨 쉬듯 밝아졌다 어두워짐
*/
const { clamp, smooth, isMobile, reduceMotion }=mods["js/util.js"];
const { SEQ, COUNT, LOOP, F }=mods["js/intro/sequence.js"];

const live = !reduceMotion;
const R = Math.random;
const TAU = Math.PI * 2;

/** 가운데가 밝고 가장자리로 사라지는 동그란 빛 (반짝임·부유물·바닥 빛에 같이 씀) */
function glowSprite(size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([at, color]) => gr.addColorStop(at, color));
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return c;
}

function createRenderer(canvas, seq) {
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: false });
  // 프레임은 먼저 안 보이는 캔버스(buf)에 그리고, 화면에는 띠로 잘라 옮김 (물결 효과)
  const buf = document.createElement('canvas');
  const bx = buf.getContext('2d', { alpha: false });
  let W = 0, H = 0, t = 0;

  const dot = glowSprite(32, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']]);
  const warm = glowSprite(32, [[0, 'rgba(255,244,222,1)'], [0.35, 'rgba(255,214,160,.5)'], [1, 'rgba(255,190,120,0)']]);
  const pool = glowSprite(256, [[0, 'rgba(225,250,255,.9)'], [0.4, 'rgba(190,236,250,.35)'], [1, 'rgba(170,225,245,0)']]);

  const glints = Array.from({ length: isMobile ? 22 : 40 }, () => ({ u: R(), v: R(), ph: R() * TAU, sp: 1.4 + R() * 2.6, s: 0.6 + R() * 0.9 }));
  const motes = Array.from({ length: isMobile ? 26 : 46 }, () => ({ x: R(), y: R(), z: R(), ph: R() * TAU }));
  const sparks = Array.from({ length: isMobile ? 22 : 38 }, () => ({ a: R() * TAU, r: R() * 0.7, z: R() }));

  const mouse = { x: 0, y: 0 }, mouseS = { x: 0, y: 0 };
  if (live && !isMobile) {
    addEventListener('pointermove', (e) => {
      mouse.x = e.clientX / innerWidth - 0.5;
      mouse.y = e.clientY / innerHeight - 0.5;
    }, { passive: true });
  }

  let fitW = 0, fitH = 0;
  function fit() {
    const cw = document.documentElement.clientWidth, chh = innerHeight;
    // 휴대폰은 스크롤할 때 주소창이 들어갔다 나오며 높이가 계속 바뀐다. 그때마다 캔버스를 다시 만들면 끊기므로, 폭이 바뀌거나 높이가 크게 바뀔 때만
    if (cw === fitW && Math.abs(chh - fitH) < 160) return;
    fitW = cw; fitH = chh;
    // 프레임 원본(1280x720)보다 크게 그려도 선명해지지 않는다 → 원본이 화면을 덮는 크기까지만 그림
    // (휴대폰 세로 화면: 전에는 585x1266 으로 그렸고 지금은 333x720. 그릴 픽셀이 1/3)
    const r = Math.min(devicePixelRatio || 1, 1 / Math.max(cw / 1280, chh / 720));
    W = canvas.width = buf.width = Math.round(cw * r);
    H = canvas.height = buf.height = Math.round(chh * r);
  }

  function cover(im, alpha, sc, ox, oy) {
    const s = Math.max(W / im.width, H / im.height) * sc;
    const w = im.width * s, h = im.height * s;
    bx.globalAlpha = alpha;
    bx.drawImage(im, (W - w) / 2 + ox, (H - h) / 2 + oy, w, h);
  }

  function drawFrames(f, sc, ox, oy, k) {
    const { imgs } = seq;
    const x = (f - SEQ.first) / SEQ.step;
    const i0 = clamp(Math.floor(x), 0, COUNT - 1), i1 = Math.min(i0 + 1, COUNT - 1);
    seq.prepare(i0, k);
    const a = seq.nearest(i0);
    if (a < 0) return false;
    cover(imgs[a], 1, sc, ox, oy);
    const tt = x - i0;
    if (a === i0 && imgs[i1] && i1 !== a && tt > 0.02) cover(imgs[i1], tt, sc, ox, oy);
    return true;
  }

  function drawLoop(weight, sc, ox, oy) {
    const span = LOOP.n - LOOP.fade, k = Math.floor((t * LOOP.fps) % span);
    const A = seq.loopAt(k);
    if (!A) return;
    cover(A, weight, sc, ox, oy);
    if (k < LOOP.fade) {
      const B = seq.loopAt(span + k);
      if (B && B !== A) cover(B, weight * (1 - k / LOOP.fade), sc, ox, oy);
    }
  }

  /** buf 를 화면에 옮김. 물 부분은 가는 띠로 잘라 조금씩 밀어서 일렁이게 */
  function present(f) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(buf, 0, 0);
    if (!live) return;
    // 수면 위(f < 150): 화면 아래쪽(물)만, 아래로 갈수록 크게. 물속(150~200): 화면 전체가 느리게
    const surf = (1 - smooth(f, 150, 158)) * (0.4 + 0.6 * smooth(f, 6, 26));   // 첫 화면은 반복 영상이 이미 움직이니 약하게
    const under = smooth(f, 150, 158) * (1 - smooth(f, 192, 204));
    if (surf < 0.01 && under < 0.01) return;
    const top = Math.round(H * (surf > 0.5 ? 0.5 - 0.22 * smooth(f, 90, 150) : 0));   // 일렁임이 시작되는 높이 (수평선 아래)
    const step = isMobile ? 6 : 4, k = Math.max(W / 1280, H / 720);   // k: 원본 대비 그려지는 배율
    for (let y = top; y < H; y += step) {
      const d = (y - top) / (H - top);
      // 위아래로 밀기 = 물결이 솟았다 꺼짐, 좌우로 밀기 = 빛줄기가 흔들림
      const dy = (surf * (0.4 + 2.6 * d) * (Math.sin(y * 0.047 - t * 1.5) + 0.6 * Math.sin(y * 0.019 + t * 0.9))
                + under * 1.2 * Math.sin(y * 0.012 - t * 0.7)) * k;
      const dx = (surf * 0.7 * d * Math.sin(y * 0.031 + t * 1.1) + under * 2.2 * Math.sin(y * 0.016 + t * 0.8)) * k;
      const sy = clamp(y + dy, 0, H - step);
      ctx.drawImage(buf, 0, sy, W, step, dx, y, W, step);
    }
  }

  /** 프레임 위에 얹는 살아 있는 것들 */
  function overlays(f, dt) {
    const k = Math.max(W / 1280, H / 720), IW = Math.max(W, H * 16 / 9);   // IW: 화면을 덮은 영상의 폭 (세로 화면에서는 화면보다 넓음)
    ctx.globalCompositeOperation = 'lighter';

    // 햇빛 반짝임 (수면 위): 해가 비친 길을 따라 깜빡임
    const gl = (1 - smooth(f, 126, 150));
    if (gl > 0.01) {
      const hz = 0.52 - 0.2 * smooth(f, 90, 150);   // 수평선 높이
      for (const g of glints) {
        const fl = Math.sin(t * g.sp + g.ph);
        if (fl < 0.55) continue;
        const v = Math.pow(g.v, 1.4);
        const y = (hz + 0.03 + (1 - hz - 0.03) * v) * H;
        const x = W / 2 + (g.u - 0.5) * (0.035 + 0.11 * v) * IW;
        const s = (2.5 + 7 * v) * g.s * k;
        ctx.globalAlpha = gl * (fl - 0.55) * 2 * 0.85;
        ctx.drawImage(warm, x - s, y - s * 0.55, s * 2, s * 1.1);
      }
    }

    // 물속 부유물: 천천히 떠오름
    const uw = smooth(f, 152, 162) * (1 - smooth(f, 194, 208));
    if (uw > 0.01) {
      for (const m of motes) {
        m.y -= dt * (0.012 + 0.03 * m.z);
        if (m.y < -0.03) { m.y = 1.03; m.x = R(); }
        const x = (m.x + Math.sin(t * 0.5 + m.ph) * 0.012) * W, y = m.y * H;
        const s = (1.4 + 3.2 * m.z) * k;
        ctx.globalAlpha = uw * (0.18 + 0.4 * m.z);
        ctx.drawImage(dot, x - s, y - s, s * 2, s * 2);
      }
    }

    // 수직갱: 부유물이 가운데서 바깥으로 지나감 + 바닥의 빛이 숨 쉼
    const sh = smooth(f, 198, 214);
    if (sh > 0.01) {
      for (const p of sparks) {
        p.r *= 1 + dt * (0.1 + 0.25 * p.z);
        if (p.r > 0.8) { p.r = 0.02 + R() * 0.06; p.a = R() * TAU; }
        const x = W / 2 + Math.cos(p.a) * p.r * W, y = H / 2 + Math.sin(p.a) * p.r * W * 0.62;
        const s = (0.8 + 5 * p.r) * (0.6 + p.z) * k;
        ctx.globalAlpha = sh * Math.min(1, p.r * 4) * (0.2 + 0.4 * p.z);
        ctx.drawImage(dot, x - s, y - s, s * 2, s * 2);
      }
      const size = H * (0.3 + 1.1 * smooth(f, 205, F.end));
      ctx.globalAlpha = sh * (0.1 + 0.07 * Math.sin(t * 1.25) + 0.03 * Math.sin(t * 2.9));
      ctx.drawImage(pool, W / 2 - size / 2, H / 2 - size / 2, size, size);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function draw(f, dt) {
    t += dt;
    const km = 1 - Math.pow(0.95, dt * 60);
    mouseS.x += (mouse.x - mouseS.x) * km;
    mouseS.y += (mouse.y - mouseS.y) * km;

    const heroW = live ? 1 - smooth(f, 3, 22) : 0;

    const sc = 1.045 + (live ? Math.sin(t * 0.5) * 0.006 : 0);
    const ox = -mouseS.x * W * 0.02 + (live ? Math.sin(t * 0.31) * W * 0.004 : 0);
    const oy = -mouseS.y * H * 0.02 + (live ? Math.cos(t * 0.23) * H * 0.004 : 0);

    // 떠 있는 느낌: 프레임이 앞뒤로 아주 조금 오감 (첫 화면은 반복 영상이 대신하므로 뺌)
    const bob = live ? smooth(f, 14, 30) * (1.1 * Math.sin(t * 0.52) + 0.45 * Math.sin(t * 1.17)) : 0;

    bx.globalCompositeOperation = 'source-over';
    const k = heroW > 0.003 ? Math.floor((t * LOOP.fps) % (LOOP.n - LOOP.fade)) : -1;
    if (!drawFrames(clamp(f + bob, SEQ.first, SEQ.last), sc, ox, oy, k)) return;
    if (heroW > 0.003) drawLoop(heroW, sc, ox, oy);
    bx.globalAlpha = 1;

    present(f);
    if (live) overlays(f, dt);
  }

  const veil = document.querySelector('.vignette');
  let lastShade = -1;
  function shade(amount) {
    const level = Math.round(amount * 35);
    if (level === lastShade) return;
    lastShade = level;
    veil.style.backgroundColor = 'rgba(10,26,45,' + level / 100 + ')';
  }
  return { fit, draw, shade };
}

return {createRenderer};})();
mods["js/intro/film.js"]=(()=>{
const { $, clamp, clamp01, smooth, ease, isMobile, reduceMotion }=mods["js/util.js"];
const { inertiaTick, smoothTo }=mods["js/inertia.js"];
const { loadSequence, frameAt, depthAt, F }=mods["js/intro/sequence.js"];
const { createRenderer }=mods["js/intro/renderer.js"];

const HOLD = 0.15;
const REST = [0, 0.45, 0.45, 0.6];   // 장면마다 글이 다 나온 자리 (장면 안에서 0~1). 휴대폰은 여기서 멈춤

const marks = { deep: 0, hub: 0, fade: 0, stops: [], frameOf: () => 1 };
// 휴대폰은 오프닝 동안 스크롤하지 않는다. 대신 이 값(가상의 스크롤 위치)을 js/mobile-intro.js 가 움직인다.
const virtual = { on: false, y: 0 };

function initIntro() {
  const seq = loadSequence();
  const renderer = createRenderer($('stage'), seq);

  const blocks = [...document.querySelectorAll('.film')].map((el) => {
    const [a, b] = (el.dataset.cam || '0,0').split(',').map(Number);
    return { el, a, b, parts: [...el.querySelector('.cap').children], top: 0, h: 0 };
  });
  const sheet = document.querySelector('.sheet');
  const spring = $('spring');
  const depthEl = $('depth'), depthNum = $('depthNum'), hint = $('scrollHint');

  const todayPin = document.querySelector('.today-pin');
  const headBits = [...document.querySelectorAll('.today .hub-logo, .today .hub-eyebrow')];
  const todaySub = document.querySelector('.today .hub-sub');
  const titleEl = $('todayTitle');
  const cardParts = [...document.querySelectorAll('.today .hub-hours li, .today .hub-nav')];
  const todayHead = document.querySelector('.today .hub-head');
  Object.assign(todayHead.style, { opacity: '1', filter: 'none', transform: 'none' });

  const L = {
    stops: [],
    fadeStart: 0, fadeEnd: 1,
    capOutA: 0, capOutB: 1,
    revA: 0, revB: 1,
    pinTop: 0, pinH: 0,
  };
  // 글꼴 로드와 화면 회전으로 달라진 실제 높이를 기준으로 구간을 다시 계산.
  function measure() {
    blocks.forEach((k) => { k.top = k.el.offsetTop; k.h = k.el.offsetHeight; });
    const vh = innerHeight, E = sheet.offsetTop;

    L.fadeEnd = E - vh * 0.06;
    L.fadeStart = L.fadeEnd - vh * 0.75;
    L.capOutB = L.fadeStart;
    L.capOutA = L.fadeStart - vh * 0.5;
    L.stops = blocks.map((k) => [k.top, k.a]);
    L.stops.push([L.fadeStart - vh * 0.1, blocks[blocks.length - 1].b]);
    L.revA = E;
    L.revB = E + vh * 1.05;
    L.pinTop = E + todayPin.offsetTop;
    L.pinH = todayPin.offsetHeight;
    marks.deep = L.fadeStart - vh * 0.1;
    marks.hub = L.pinTop + L.pinH - vh;
    marks.fade = L.fadeEnd;
    marks.stops = blocks.map((k, i) => Math.round(k.top + (k.h - vh) * (REST[i] ?? 0.45)));
    lastY = -1;
  }

  // 스크롤 위치 → 영상 프레임. 600m 바닥에 닿은 뒤에도, 빛이 번지는 동안 바닥의 빛 쪽으로 조금 더 다가감
  const frameOf = (y) => frameAt(camAt(y)) + (F.end - F.floor) * smooth(y, L.fadeStart - innerHeight * 0.1, L.fadeEnd);
  marks.frameOf = frameOf;

  function camAt(y) {
    const s = L.stops;
    for (let i = 0; i < s.length - 1; i++) {
      const [y0, p0] = s[i], [y1, p1] = s[i + 1];
      if (y <= y1) {
        let u = clamp((y - y0) / Math.max(1, y1 - y0), 0, 1);
        u += (HOLD / (2 * Math.PI)) * Math.sin(2 * Math.PI * u);
        return p0 + (p1 - p0) * u;
      }
    }
    return s[s.length - 1][1];
  }


  let readyAt = 0;

  function setFx(el, o, dir, drift) {
    const key = o.toFixed(3) + '|' + drift.toFixed(1);
    if (el._o === key) return;
    el._o = key;
    el.style.opacity = o.toFixed(3);
    el.style.transform = `translate3d(0, ${((1 - o) * 28 * dir + drift).toFixed(1)}px, 0)`;
    // 글자 흐림은 휴대폰에서 무거워서 뺌 (투명도와 움직임만)
    el.style.filter = isMobile || o > 0.995 || o < 0.005 ? 'none' : `blur(${((1 - o) * 8).toFixed(1)}px)`;
  }

  function updateCaptions(y, now) {
    const vh = innerHeight;
    blocks.forEach((k, i) => {
      const t = (y - k.top) / Math.max(1, k.h - vh);
      const first = i === 0, last = i === blocks.length - 1;
      const drift = reduceMotion || first ? 0 : clamp(0.45 - t, -0.6, 0.6) * 34;
      k.parts.forEach((el, j) => {
        const d = j * 0.035;
        let inO;
        if (!first) inO = smooth(t, -0.3 + d, -0.04 + d);
        else if (!readyAt) inO = 0;
        else inO = reduceMotion ? 1 : ease.out(clamp01((now - readyAt - j * 100) / 720));
        const outO = last
          ? 1 - smooth(y, L.capOutA + d * vh, L.capOutB + d * vh * 0.5)
          : 1 - smooth(t, 0.88 + d * 0.3, 1.06 + d * 0.2);
        setFx(el, inO * outO, inO < 0.999 ? 1 : -1, drift);
      });
    });
  }

  function focusIn(el, o, blur, grow) {
    el.style.opacity = o.toFixed(3);
    const bl = o > 0.99 ? 'none' : `blur(${((1 - o) * blur * 0.5).toFixed(1)}px)`;
    if (el._bl !== bl) { el.style.filter = bl; el._bl = bl; }
    el.style.transform = grow ? `scale(${(1 + (1 - o) * grow).toFixed(4)})` : '';
  }

  function revealBath(b, r) {
    // 600m 바닥에서 빛이 동그랗게 번져 화면을 채우고(--b), 그 빛이 그대로 이용 안내 바탕이 된다.
    const show = smooth(b, 0, 0.3);
    const paper = smooth(r, 0.03, 0.62);
    spring.style.setProperty('--b', ease.inOut(b).toFixed(3));
    spring.style.opacity = show.toFixed(3);
    spring.style.visibility = show > 0 && r < 1 ? 'visible' : 'hidden';
    todayPin.style.setProperty('--aq', paper.toFixed(3));
    headBits.forEach(el => focusIn(el, smooth(r, 0.22, 0.58), 0, 0));
    focusIn(titleEl, smooth(r, 0.31, 0.64), 0, 0);
    focusIn(todaySub, smooth(r, 0.42, 0.69), 0, 0);
    cardParts.forEach((el, i) => focusIn(el, smooth(r, 0.46 + i * 0.035, 0.74 + i * 0.04), 0, 0));
  }

  const flags = {};
  function flag(el, name, on) {
    const id = name + (el === document.body ? '' : el.id);
    if (flags[id] === on) return;
    flags[id] = on;
    el.classList.toggle(name, on);
  }

  let last = performance.now(), lastY = -1, captionsUntil = 0, depthShown = -1;

  function frame(now) {
    // 간편 화면이거나 휴대폰에서 오프닝이 끝났으면(m-done) 더 그리지 않음
    if (document.body.classList.contains('basic') || document.body.classList.contains('m-done')) { seq.suspend(); return; }
    requestAnimationFrame(frame);
    inertiaTick(now);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;

    const y = virtual.on ? virtual.y : scrollY;
    const cam = camAt(y);
    const b = clamp01((y - L.fadeStart) / Math.max(1, L.fadeEnd - L.fadeStart));
    const r = clamp01((y - L.revA) / Math.max(1, L.revB - L.revA));
    const f = frameOf(y);
    const shade = smooth(f, 32, 112) * (1 - 0.25 * smooth(f, 154, F.shaftTop));
    renderer.shade(shade);

    if (y !== lastY || now < captionsUntil) {
      lastY = y;
      updateCaptions(y, now);
      revealBath(b, r);
      flag(document.body, 'revealed', r >= 1);
      flag(document.body, 'in-content', b > 0.6);
      flag(hint, 'is-off', y > 30); hint.tabIndex=y>30?-1:0;
      flag(document.body, 'scrolled', y > 30);   // 첫 화면을 벗어남 → 위쪽 메뉴에 로고 표시
      const depthOn = cam > 0.25 && b < 0.4;
      flag(depthEl, 'is-on', depthOn);
      const depth = b > 0.01 ? 600 : depthOn ? Math.round(depthAt(f)) : depthShown;
      if (depth !== depthShown) { depthNum.textContent = depth; depthShown = depth; }
    }
    if (document.body.classList.contains('pg-full')) { seq.suspend(); return; }


    if (y >= L.fadeEnd) { seq.suspend(); return; }
    renderer.draw(f, dt);
  }

  function resize() {
    const hold = document.body.classList.contains('revealed') && Math.abs(scrollY - marks.hub) < 4;
    renderer.fit(); measure();
    if (hold) scrollTo(0, marks.hub);
  }
  addEventListener('resize', resize);
  addEventListener('load', measure);
  setTimeout(measure, 1500);
  resize();

  hint.addEventListener('click', () => {
    const next = blocks.find((k) => k.top > scrollY + 10);
    if (virtual.on) return;   // 휴대폰은 js/mobile-intro.js 가 넘김
    smoothTo(next ? next.top + (next.h - innerHeight) * 0.45 : sheet.offsetTop + 1);
  });

  if (!location.hash) { history.scrollRestoration = 'manual'; scrollTo(0, 0); }
  requestAnimationFrame(frame);
  startLoader(seq, () => {
    readyAt = performance.now();
    captionsUntil = readyAt + 2200;
  });
}

function startLoader(seq, onDone) {
  let seen = false;
  try { seen = sessionStorage.getItem('ws_film') === '1'; sessionStorage.setItem('ws_film', '1'); } catch (e) {}
  const MIN_SHOW = reduceMotion || seen ? 0 : 900;
  const t0 = performance.now();
  const bar = $('ldBar');
  bar.style.width = '30%';
  const prog = setInterval(() => { bar.style.width = (20 + 60 * seq.progress()).toFixed(0) + '%'; }, 120);


  seq.firstReady.then(() => {
    if (!seq.imgs.some(Boolean) && document.body.classList.contains('is-loading') && !document.body.classList.contains('pg-open')) {
      document.body.classList.add('basic');
      document.querySelectorAll(".footer a[href='#top']").forEach(a => a.textContent = '첫 화면으로 ↑');
    }
    clearInterval(prog);
    const wait = Math.max(0, MIN_SHOW - (performance.now() - t0));
    bar.style.transition = `width ${Math.max(300, wait)}ms cubic-bezier(.4,0,.2,1)`;
    bar.style.width = '100%';
    setTimeout(() => {
      $('loader').classList.add('is-done');
      document.body.classList.remove('is-loading');
      onDone();
    }, wait);
  });
}

return {marks,virtual,initIntro};})();
mods["js/page/story.js"]=(()=>{
const { clamp, reduceMotion }=mods["js/util.js"];
const { glideTo, GLIDE }=mods["js/inertia.js"];
const { marks }=mods["js/intro/film.js"];

const HOLD = 0.08;
const STEP = 2000;
const LOCK = 900;
const TO_HUB = 1600;

function initStory() {
  const story = document.querySelector('.story');
  if (!story) return;
  const panels = [...story.querySelectorAll('.st-panel')];
  const dots = [...story.querySelectorAll('.st-dots li')];

  const shade = panels.map((p) => p.appendChild(Object.assign(document.createElement('i'), { className: 'st-shade' })));
  const dark = panels.map((p) => !p.classList.contains('st-light'));
  // 스크롤할 때마다 다시 찾지 않게 장마다 한 번만 찾아 둠
  const parts = panels.map((p) => ({ txt: p.querySelector('.st-text'), bg: p.querySelector('.st-bg'), foot: [...p.querySelectorAll('.st-num, .st-facts')] }));
  // 동작 줄이기, 또는 휴대폰(터치): 스크롤에 맞춰 덮이는 효과 없이 한 장씩 차례로 놓음 (보통 스크롤이 가장 부드러움)
  if (reduceMotion || matchMedia('(pointer: coarse)').matches) { story.classList.add('st-static'); panels.forEach((p) => p.classList.add('is-on')); return; }

  const ease = (x) => x * x * (3 - 2 * x);
  let ticking = false;
  function update() {
    ticking = false;
    const r = story.getBoundingClientRect();
    const vh = innerHeight;
    const t = clamp(-r.top / vh, 0, panels.length - 1);
    const now = Math.min(panels.length - 1, Math.floor(t + 1 - (HOLD + (1 - HOLD) / 2)));
    const inView = r.top < vh * 0.5 && r.bottom > vh * 0.5;
    document.body.classList.toggle('on-dark', inView && dark[now]);
    story.classList.toggle('on-light', !dark[now]);
    const away = r.bottom < 0 || r.top > vh;
    if (away !== story.classList.contains('st-away')) story.classList.toggle('st-away', away);
    if (away) return;

    const drain = (i) => clamp((t - i - HOLD) / (1 - HOLD), 0, 1);
    panels.forEach((pn, i) => {
      const out = i === panels.length - 1 ? 0 : ease(drain(i));
      const into = i === 0 ? 1 : ease(drain(i - 1));

      pn.style.clipPath = into < 1 ? `circle(${(into * 77).toFixed(2)}% at 50% 52%)` : '';

      pn.inert = i !== now;
      const { txt, bg, foot } = parts[i];
      txt.style.opacity = clamp(1 - out * 1.6, 0, 1).toFixed(3);
      txt.style.transform = out > 0 ? `scale(${(1 - out * 0.06).toFixed(4)})` : '';
      const footO = clamp(1 - out * 2.5, 0, 1).toFixed(3);
      foot.forEach((el) => { el.style.opacity = footO; });
      bg.style.setProperty('--zoom', (1 + 0.12 * (1 - into) - 0.06 * out).toFixed(4));
      shade[i].style.opacity = (out * 0.55).toFixed(3);

      const on = i === 0 ? r.top < vh * 0.4 && out < 0.5 : drain(i - 1) > 0.45 && out < 0.5;
      pn.classList.toggle('is-on', on);
    });

    dots.forEach((d, i) => d.classList.toggle('on', i === now));
  }
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener('scroll', onScroll, { passive: true });

  let lockUntil = 0;
  addEventListener('wheel', (e) => {
    if (document.querySelector("dialog[open]") || document.body.classList.contains("basic") || e.ctrlKey || document.body.classList.contains('pg-open') || !matchMedia('(pointer: fine)').matches) return;
    const top = story.getBoundingClientRect().top + scrollY;
    const vh = innerHeight, y = scrollY, down = e.deltaY > 0;
    const stops = [marks.deep, marks.hub, ...panels.map((_, i) => top + i * vh)].filter((v, i, a) => v > 0 && (i === 0 || v > a[i - 1]));
    const first = stops[0], last = stops[stops.length - 1];
    let to = null;

    if (down && y > first - vh * 0.5 && y < marks.hub - 2) to = marks.hub;
    else if (!down && y > last + 2 && y < last + vh * 0.4) to = last;
    else if (y >= first - 2 && y <= last + 2) {
      to = down ? stops.find((v) => v > y + 2) : [...stops].reverse().find((v) => v < y - 2);
      if (to === undefined) return;
    } else return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (performance.now() < lockUntil) return;

    const slow = to >= top + vh - 2 || (y >= top + vh - 2 && to >= top - 2);
    const ms = slow ? STEP : Math.abs(to - y) > vh * 1.5 ? TO_HUB : GLIDE;
    glideTo(to, ms, slow ? 'soft' : 'out');
    lockUntil = performance.now() + Math.max(LOCK, ms * (slow ? 1 : 0.7));
  }, { passive: false, capture: true });
  addEventListener('resize', onScroll);
  update();
}

return {initStory};})();
mods["js/mobile-intro.js"]=(()=>{
/*
  휴대폰(터치) 전용 오프닝

  PC는 스크롤 위치에 영상을 맞춘다. 휴대폰에서 같은 방식을 쓰면 손가락을 튕길 때 장면이 휙 지나가고 끊긴다.
  그래서 휴대폰은 오프닝 동안 스크롤을 쓰지 않는다:
    - 화면은 고정. 위로 한 번 넘기면(또는 아래 안내를 누르면) 바다에서 600m 바닥까지 영상처럼 끝까지 재생된다
    - 중간에 멈추지 않는다. 글이 나오는 동안만 읽을 수 있게 살짝 느려진다
    - 끝에서 빛이 번지고, 오프닝을 치운 뒤 "오늘의 월드스파"부터 보통 스크롤
  스크롤 위치 대신 쓰는 값이 film.js 의 virtual.y (가상의 스크롤 위치) 이다.

  body 클래스:  m-intro = 오프닝 재생 중,  m-cue = 넘기라는 안내 표시,  m-done = 오프닝 끝 (보통 스크롤)
  스타일은 css/guide.css "휴대폰 전용".
*/
const { clamp, reduceMotion }=mods["js/util.js"];
const { marks, virtual }=mods["js/intro/film.js"];

const FPS = 28;        // 재생 속도 (1초에 넘기는 프레임 수). 줄이면 전체가 더 천천히
const READ = 2.7;      // 글 한 장면이 다 보이는 시간(초). 이 동안은 영상이 느려짐 (멈추지는 않음)
const BLOOM = 1.5;     // 마지막에 빛이 번지는 시간(초)
const RAMP = 0.9;      // 출발할 때 속도가 붙는 시간(초)
const MAX_PX = 800;    // 가상 스크롤의 최고 속도(px/초). 글이 너무 빨리 지나가지 않게
const BLEND = 240;     // 느린 구간과 보통 구간이 섞이는 길이(px). 속도가 갑자기 바뀌지 않게
const STEP = 6;        // 시간표를 만드는 간격(px)
const SWIPE = 30;      // 이만큼(px) 넘게 끌어야 시작
const smooth = (x, a, b) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

function initMobileIntro() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  const body = document.body;
  const hint = document.getElementById('scrollHint');
  const pin = document.querySelector('.today-pin');
  const hubParts = [...document.querySelectorAll('.today .hub-head, .today .hub-logo, .today .hub-eyebrow, #todayTitle, #todaySub, .today .hub-hours li, .today .hub-nav')];

  /** 오프닝을 치우고 보통 스크롤로. enter: 오늘의 월드스파가 떠오르며 나타남 */
  function done(enter) {
    virtual.on = false;
    playing = false;
    body.classList.remove('m-intro', 'm-cue');
    body.classList.add('m-done', 'revealed', 'in-content');
    if (enter) body.classList.add('m-enter');
    hubParts.forEach((el) => { el.style.opacity = el.style.transform = el.style.filter = ''; });   // film.js 가 넣어 둔 값 지우기
    pin.style.removeProperty('--aq');
    scrollTo(0, 0);
  }

  let playing = false, table = null, elapsed = 0;
  const films = [...document.querySelectorAll('.film')];

  // 동작 줄이기를 켰거나 세부 페이지로 바로 들어온 경우: 오프닝 없이 시작
  if (reduceMotion || (location.hash && location.hash !== '#top')) { done(false); return; }

  body.classList.add('m-intro');
  virtual.on = true;
  virtual.y = 0;
  hint.innerHTML = '<span class="swipe-up" aria-hidden="true"></span><span class="sh-text">위로 넘기기</span>';

  /*
    시간표 만들기: 가상 스크롤 위치(y)마다 "그 자리에 도착하는 시각"을 미리 계산해 둔다.
      보통 구간   영상이 1초에 FPS 프레임씩 넘어가는 속도
      글 구간     글이 다 보이는 길이를 READ 초에 지나는 속도 (보통보다 느림)
      빛 구간     BLOOM 초에 지나는 속도
    구간 사이는 BLEND 만큼 섞어서 속도가 부드럽게 바뀐다.
  */
  function build() {
    const vh = innerHeight, end = marks.fade;
    const bloomA = end - vh * 0.75;                       // 빛이 번지기 시작하는 자리 (film.js 의 fadeStart)
    // 글이 다 보이는 구간 [시작, 끝]. 첫 장면(로고)은 이미 봤으니 뺌
    const wins = films.slice(1).map((el, i, arr) => {
      const top = el.offsetTop, span = el.offsetHeight - vh;
      const b = i === arr.length - 1 ? bloomA - vh * 0.5 : top + span * 0.88;
      return [top - span * 0.04, b];
    });
    const ys = [0], ts = [0];
    for (let y = 0; y < end; y += STEP) {
      const m = y + STEP / 2;
      const fpp = Math.max(1e-4, (marks.frameOf(m + 4) - marks.frameOf(m - 4)) / 8);   // 이 자리에서 1px당 프레임 수
      const fast = Math.min(MAX_PX, FPS / fpp);
      let inv = 1 / fast;                                  // 1px 지나는 데 걸리는 시간
      for (const [a, b] of wins) {
        const w = smooth(m, a - BLEND, a) * (1 - smooth(m, b, b + BLEND));
        if (w > 0) inv += w * (1 / Math.min(fast, (b - a) / READ) - 1 / fast);
      }
      const wb = smooth(m, bloomA - BLEND, bloomA);
      if (wb > 0) inv += wb * (1 / Math.min(fast, (end - bloomA) / BLOOM) - 1 / fast);
      ys.push(Math.min(end, y + STEP));
      ts.push(ts[ts.length - 1] + STEP * inv);
    }
    return { ys, ts, total: ts[ts.length - 1] };
  }

  /** 시각 t(초)에 있어야 할 가상 스크롤 위치 */
  function yAt(t) {
    const { ys, ts } = table;
    let lo = 0, hi = ts.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ts[mid] <= t) lo = mid; else hi = mid; }
    const u = clamp((t - ts[lo]) / Math.max(1e-6, ts[hi] - ts[lo]), 0, 1);
    return ys[lo] + (ys[hi] - ys[lo]) * u;
  }

  /** 처음부터 끝까지 재생 */
  function play() {
    if (playing || !virtual.on || body.classList.contains('is-loading')) return;
    playing = true;
    elapsed = 0;
    table = build();
    body.classList.remove('m-cue');
    let last = performance.now();
    const tick = (now) => {
      if (!playing) return;
      const dt = Math.min((now - last) / 1000, 0.1);       // 탭을 떠났다 돌아와도 건너뛰지 않게
      last = now;
      if (active()) elapsed += dt;                         // 메뉴가 열려 있는 동안은 잠시 멈춤
      if (!table) table = build();
      const t = elapsed < RAMP ? elapsed * elapsed / (2 * RAMP) : elapsed - RAMP / 2;   // 천천히 출발
      if (t >= table.total) { done(true); return; }
      virtual.y = yAt(t);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  const active = () => virtual.on && !body.classList.contains('pg-open') && !body.classList.contains('menu-open') && !document.querySelector('dialog[open]');

  let t = null;
  addEventListener('touchstart', (e) => {
    t = active() && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, dy: 0, dx: 0 } : null;
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!t || !active()) return;
    if (e.touches.length > 1) { t = null; return; }
    t.dy = e.touches[0].clientY - t.y;
    t.dx = e.touches[0].clientX - t.x;
    if (!playing && t.dy > 0) return;               // 시작 전에 아래로 당기기(새로고침)는 그대로
    if (e.cancelable) e.preventDefault();           // 화면이 따라 움직이지 않게
  }, { passive: false });
  addEventListener('touchend', () => {
    if (!t) return;
    const { dy, dx } = t; t = null;
    if (dy < -SWIPE && Math.abs(dy) > Math.abs(dx)) play();
  }, { passive: true });
  addEventListener('touchcancel', () => { t = null; }, { passive: true });

  hint.addEventListener('click', play);

  // "홈 바로가기": 오프닝을 건너뜀
  document.querySelector('.info-go')?.addEventListener('click', (e) => {
    if (!virtual.on) return;
    e.preventDefault();
    done(true);
  });

  // 오프닝 도중에 메뉴에서 상세 페이지를 고르면: 오프닝을 끝내고 연다 (닫았을 때 오늘의 월드스파가 보이게)
  addEventListener('click', (e) => {
    const a = virtual.on && e.target.closest?.('a[href^="#"]');
    if (a && !['#top', '#content'].includes(a.getAttribute('href'))) done(false);
  }, true);

  // 화면 크기가 바뀌면(가로/세로 전환) 구간의 자리도 바뀜 → 시간표를 다시 만듦
  addEventListener('resize', () => { table = null; });

  // 오프닝이 끝난 뒤 "오프닝 다시 보기": 처음부터 다시 열기
  addEventListener('click', (e) => {
    if (virtual.on || !e.target.closest?.('a[href="#top"]')) return;
    e.preventDefault(); e.stopPropagation();
    history.replaceState(null, '', location.pathname + location.search);
    location.reload();
  }, true);

  // 로딩이 끝나고 첫 글자가 나온 뒤에 안내를 띄움
  const wait = setInterval(() => {
    if (body.classList.contains('is-loading')) return;
    clearInterval(wait);
    setTimeout(() => { if (virtual.on && !playing) body.classList.add('m-cue'); }, 1400);
  }, 200);
}

return {initMobileIntro};})();
mods["js/page/header.js"]=(()=>{
// 위쪽 메뉴 막대: 휴대폰 메뉴 열고 닫기 (막대의 색·숨김은 css/guide.css 가 body 클래스를 보고 정함)
function initHeader() {
  const body = document.body, btn = document.querySelector('.sh-menu'), menu = document.getElementById('siteMenu');
  if (!btn || !menu) return;
  const set = (open) => {
    body.classList.toggle('menu-open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    menu.inert = !open;   // 닫혀 있을 땐 키보드로도 들어가지 않게
  };
  set(false);
  btn.addEventListener('click', () => set(!body.classList.contains('menu-open')));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });   // 메뉴를 고르면 닫힘
  addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  matchMedia('(min-width: 861px)').addEventListener('change', (e) => { if (e.matches) set(false); });
}

return {initHeader};})();
mods["js/main.js"]=(()=>{
const { initInertia }=mods["js/inertia.js"];
const { initStatus }=mods["js/page/status.js"];
const { initPage }=mods["js/page/page.js"];
const { initPages }=mods["js/page/pages.js"];
const { initStory }=mods["js/page/story.js"];
const { initIntro }=mods["js/intro/film.js"];
const { initMobileIntro }=mods["js/mobile-intro.js"];
const { initHeader }=mods["js/page/header.js"];

const body=document.body;
// 연결 상태나 모션 설정에 따라 오프닝 없이 이용 안내부터 표시.
function simpleView(){body.classList.remove('is-loading');body.classList.add('basic');document.querySelectorAll('.footer a[href="#top"]').forEach(a=>a.textContent='첫 화면으로 ↑');}
try{
 if (innerHeight < 540 || (navigator.connection && navigator.connection.saveData)) simpleView();
 initHeader();
 initStatus();
 initPage();
 initPages();
 body.classList.add('active-site');
 if(body.classList.contains('basic')) simpleView();
 else {initIntro();initStory();initInertia();initMobileIntro();}
}catch(e){simpleView();console.warn('간편 화면으로 전환',e.message)}

return {};})();
})();
