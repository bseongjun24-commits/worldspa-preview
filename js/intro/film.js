import { $, clamp, clamp01, smooth, ease, isMobile, reduceMotion } from '../util.js?v=mxu70r4i';
import { inertiaTick, smoothTo } from '../inertia.js?v=mxu70r4i';
import { loadSequence, frameAt, depthAt, F } from './sequence.js?v=mxu70r4i';
import { createRenderer } from './renderer.js?v=mxu70r4i';

const HOLD = 0.15;
const REST = [0, 0.45, 0.45, 0.6];   // 장면마다 글이 다 나온 자리 (장면 안에서 0~1). 휴대폰은 여기서 멈춤

export const marks = { deep: 0, hub: 0, fade: 0, stops: [], frameOf: () => 1 };
// 휴대폰은 오프닝 동안 스크롤하지 않는다. 대신 이 값(가상의 스크롤 위치)을 js/mobile-intro.js 가 움직인다.
export const virtual = { on: false, y: 0 };

export function initIntro() {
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
