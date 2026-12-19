/*
  휴대폰(터치) 전용 스크롤

  휴대폰은 손가락을 튕기면 스크롤이 멀리 날아가서 장면이 휙휙 지나간다.
  그래서 오프닝 ~ 큰 화면 3장까지는 브라우저 스크롤을 쓰지 않고 직접 움직인다:
    - 끄는 동안: 화면이 손가락을 조금만 따라옴 (당겨지는 느낌)
    - 손을 떼면: 다음 장면(멈추는 자리)까지 정해진 속도로 천천히 흘러감. 조금만 끌었으면 제자리로
  홈 마무리(오시는 길)부터 바닥글까지는 보통 스크롤.

  PC(마우스 휠)는 js/inertia.js · js/page/story.js 가 맡는다.
  속도는 js/inertia.js 의 paceMs, 멈추는 자리는 아래 STOP.
*/
import { clamp, reduceMotion } from './util.js';
import { glideNow, isGliding, paceMs } from './inertia.js';
import { marks } from './intro/film.js';

const STOP = [0, 0.45, 0.45, 0.6];   // 오프닝 장면마다 멈추는 자리 (장면 안에서 0~1). 글이 다 나온 곳
const PULL = 0.4;                    // 끄는 동안 화면이 손가락을 따라오는 비율
const PULL_MAX = 0.22;               // 따라오는 최대 거리 (화면 높이의 비율)
const SWIPE = 34;                    // 이만큼(px) 넘게 끌면 다음 장면으로
const FLICK = 0.45;                  // 짧게 튕겨도(px/ms) 다음 장면으로. 단, FLICK_MIN 이상은 움직였을 때만
const FLICK_MIN = 14;

export function initTouchSteps() {
  if (reduceMotion || !matchMedia('(pointer: coarse)').matches) return;
  const films = [...document.querySelectorAll('.film')];
  const story = document.getElementById('story'), end = document.querySelector('.home-end');
  if (!films.length || !story || !end) return;
  const panels = story.querySelectorAll('.st-panel').length;
  const topOf = (el) => el.getBoundingClientRect().top + scrollY;
  const busy = () => document.body.classList.contains('basic') || document.body.classList.contains('pg-open') || !!document.querySelector('dialog[open]');

  /** 멈추는 자리 목록 (위에서부터). 마지막은 홈 마무리의 시작 = 여기부터 보통 스크롤 */
  function stops() {
    const vh = innerHeight;
    const s = films.map((el, i) => Math.round(topOf(el) + (el.offsetHeight - vh) * (STOP[i] ?? 0.45)));
    s.push(Math.round(marks.hub));
    const st = topOf(story);
    for (let i = 0; i < panels; i++) s.push(Math.round(st + i * vh));
    s.push(Math.round(topOf(end)));
    return s;
  }
  const nearest = (list, y) => list.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a));

  let t = null;   // 지금 닿아 있는 손가락

  addEventListener('touchstart', (e) => {
    if (busy() || e.touches.length > 1) { t = null; return; }
    const p = e.touches[0];
    t = { x0: p.clientX, y0: p.clientY, y: p.clientY, at: e.timeStamp, v: 0, s0: scrollY, list: stops(), mode: isGliding() ? 'wait' : null };
  }, { passive: true });

  addEventListener('touchmove', (e) => {
    if (!t) return;
    if (e.touches.length > 1) { t = null; return; }   // 두 손가락(확대)은 그대로 둠
    const p = e.touches[0], dy = p.clientY - t.y0, dx = p.clientX - t.x0;
    const dt = e.timeStamp - t.at;
    if (dt > 0) t.v = t.v * 0.6 + ((p.clientY - t.y) / dt) * 0.4;
    t.y = p.clientY; t.at = e.timeStamp;

    if (t.mode === null) {
      if (Math.abs(dy) < 5 && Math.abs(dx) < 5) return;
      const last = t.list[t.list.length - 1];
      const free = Math.abs(dx) > Math.abs(dy)   // 옆으로 넘기기 (뒤로 가기 등)
        || t.s0 > last + 2                        // 홈 마무리 ~ 바닥글: 보통 스크롤
        || (t.s0 >= last - 2 && dy < 0)           // 홈 마무리에서 더 아래로
        || (t.s0 <= 2 && dy > 0);                 // 맨 위에서 당기기 (새로고침)
      t.mode = free ? 'free' : 'step';
    }
    if (t.mode === 'free') return;
    if (e.cancelable) e.preventDefault();          // 브라우저 스크롤 막기
    if (t.mode === 'wait') return;                 // 흘러가는 중에는 기다림
    const lim = innerHeight * PULL_MAX;
    scrollTo(0, t.s0 + clamp(-dy * PULL, -lim, lim));
  }, { passive: false });

  function release() {
    if (!t) return;
    const g = t; t = null;
    if (g.mode !== 'step') return;
    const dy = g.y - g.y0;
    const flick = Math.abs(dy) >= FLICK_MIN ? g.v : 0;
    const dir = (-dy > SWIPE || flick < -FLICK) ? 1 : (dy > SWIPE || flick > FLICK) ? -1 : 0;
    let to;
    if (dir > 0) to = g.list.find((v) => v > g.s0 + 2);
    else if (dir < 0) to = [...g.list].reverse().find((v) => v < g.s0 - 2);
    if (to === undefined) { glideNow(nearest(g.list, g.s0), 420, 'soft'); return; }   // 제자리로
    glideNow(to, paceMs(Math.abs(to - scrollY)), 'soft');
  }
  addEventListener('touchend', release, { passive: true });
  addEventListener('touchcancel', release, { passive: true });

  // 버튼으로 이동했거나 아래에서 튕겨 올라와 장면 사이에 멈췄으면, 가까운 자리로 마저 흘러감
  let idle = 0;
  addEventListener('scroll', () => {
    clearTimeout(idle);
    idle = setTimeout(() => {
      if (t || isGliding() || busy()) return;
      const list = stops(), y = scrollY;
      if (y >= list[list.length - 1] - 2) return;
      const to = nearest(list, y);
      if (Math.abs(to - y) > 2) glideNow(to, clamp(paceMs(Math.abs(to - y)) * 0.6, 420, 2000), 'soft');
    }, 170);
  }, { passive: true });
}
