/*
  휴대폰(터치) 전용 오프닝

  PC는 스크롤 위치에 영상을 맞춘다. 휴대폰에서 같은 방식을 쓰면 손가락을 튕길 때 장면이 휙 지나가고 끊긴다.
  그래서 휴대폰은 오프닝 동안 스크롤을 쓰지 않는다:
    - 화면은 고정. 위로 넘기면(또는 아래 안내를 누르면) 다음 장면까지 영상이 제 속도로 재생된다
    - 아래로 넘기면 이전 장면으로 되감긴다
    - 마지막 장면(600m)에서 넘기면 빛이 번지고, 오프닝을 치운 뒤 "오늘의 월드스파"부터 보통 스크롤
  스크롤 위치 대신 쓰는 값이 film.js 의 virtual.y (가상의 스크롤 위치) 이다.

  body 클래스:  m-intro = 오프닝 재생 중,  m-cue = 넘기라는 안내 표시,  m-done = 오프닝 끝 (보통 스크롤)
  스타일은 css/guide.css "휴대폰 전용".
*/
import { clamp, reduceMotion } from './util.js?v=mxu70r4i';
import { marks, virtual } from './intro/film.js?v=mxu70r4i';

const FPS = 24;                    // 재생 속도 (1초에 넘기는 프레임 수). 줄이면 더 천천히
const MIN_MS = 2600, MAX_MS = 5200; // 한 번 넘길 때 걸리는 시간의 범위
const SWIPE = 30;                  // 이만큼(px) 넘게 끌어야 넘어감
const ease = (x) => -(Math.cos(Math.PI * x) - 1) / 2;   // 천천히 출발 → 천천히 멈춤

export function initMobileIntro() {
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

  let idx = 0, playing = false;

  // 동작 줄이기를 켰거나 세부 페이지로 바로 들어온 경우: 오프닝 없이 시작
  if (reduceMotion || (location.hash && location.hash !== '#top')) { done(false); return; }

  body.classList.add('m-intro');
  virtual.on = true;
  virtual.y = 0;
  hint.innerHTML = '<span class="swipe-up" aria-hidden="true"></span><span class="sh-text">위로 넘기기</span>';

  /** 가상의 스크롤 위치를 to 까지 재생. 걸리는 시간은 지나가는 프레임 수로 정함 */
  function play(to, after) {
    const from = virtual.y;
    const ms = clamp(Math.abs(marks.frameOf(to) - marks.frameOf(from)) / FPS * 1000, MIN_MS, MAX_MS);
    const t0 = performance.now();
    playing = true;
    body.classList.remove('m-cue');
    const tick = (now) => {
      if (!playing) return;
      const u = clamp((now - t0) / ms, 0, 1);
      virtual.y = from + (to - from) * ease(u);
      if (u < 1) { requestAnimationFrame(tick); return; }
      playing = false;
      if (after) after(); else body.classList.add('m-cue');
    };
    requestAnimationFrame(tick);
  }

  function step(dir) {
    if (playing || !virtual.on || body.classList.contains('is-loading')) return;
    const s = marks.stops;
    if (dir > 0 && idx >= s.length - 1) { idx = s.length; play(marks.fade, () => done(true)); return; }   // 마지막: 빛이 번지고 끝
    const n = clamp(idx + dir, 0, s.length - 1);
    if (n === idx) return;
    idx = n;
    play(s[n]);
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
    if (idx === 0 && t.dy > 0) return;              // 첫 화면에서 아래로 당기기(새로고침)는 그대로
    if (e.cancelable) e.preventDefault();           // 화면이 따라 움직이지 않게
  }, { passive: false });
  addEventListener('touchend', () => {
    if (!t) return;
    const { dy, dx } = t; t = null;
    if (Math.abs(dy) > SWIPE && Math.abs(dy) > Math.abs(dx)) step(dy < 0 ? 1 : -1);
  }, { passive: true });
  addEventListener('touchcancel', () => { t = null; }, { passive: true });

  hint.addEventListener('click', () => step(1));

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

  // 화면 크기가 바뀌면(가로/세로 전환) 멈추는 자리도 바뀜
  addEventListener('resize', () => { if (virtual.on && !playing && marks.stops[idx] !== undefined) virtual.y = marks.stops[idx]; });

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
