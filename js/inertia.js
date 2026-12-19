import { clamp, reduceMotion } from './util.js';

export const GLIDE = 1200;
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

export function inertiaTick(now) {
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

export function setScroller(el) {
  box = el || null;
  running = false;
  glide = null;
  pos = goal = getY();
  setY = -1;
}

export function glideTo(y, ms = 1200, curve = 'expo') {
  if (!enabled || document.body.classList.contains("basic")) { (box || window).scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' }); return; }
  running = false;
  glide = { from: getY(), to: clamp(y, 0, maxY()), t0: performance.now(), ms, fn: curve === 'soft' ? inOutSine : curve === 'out' ? outQuart : inOutExpo };
}

// 터치 기기용 (js/touch-steps.js): 관성 스크롤이 꺼져 있어도 정해진 시간 동안 흘러가게 함
export function glideNow(y, ms, curve) {
  running = false;
  glide = { from: getY(), to: clamp(y, 0, maxY()), t0: performance.now(), ms, fn: curve === 'soft' ? inOutSine : curve === 'out' ? outQuart : inOutExpo };
}
export function isGliding() { return !!glide; }
// 흘러가는 시간(ms): 한 화면 거리 1.9초, 멀수록 길게, 최대 4.6초. 숫자를 키우면 더 천천히 넘어감
export function paceMs(dist) { return clamp(1100 + 800 * dist / innerHeight, 1500, 4600); }

export function smoothTo(y) {
  if (!enabled || document.body.classList.contains('basic')) {
    (box || window).scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' });
    return;
  }
  glide = null;
  if (!running) pos = getY();
  goal = clamp(y, 0, maxY());
  run();
}

export function initInertia() {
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
