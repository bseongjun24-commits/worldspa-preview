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
import { clamp, reduceMotion } from './util.js?v=mxu77tgh';
import { marks, virtual } from './intro/film.js?v=mxu77tgh';

const FPS = 28;        // 재생 속도 (1초에 넘기는 프레임 수). 줄이면 전체가 더 천천히
const READ = 2.7;      // 글 한 장면이 다 보이는 시간(초). 이 동안은 영상이 느려짐 (멈추지는 않음)
const BLOOM = 1.5;     // 마지막에 빛이 번지는 시간(초)
const RAMP = 0.9;      // 출발할 때 속도가 붙는 시간(초)
const MAX_PX = 800;    // 가상 스크롤의 최고 속도(px/초). 글이 너무 빨리 지나가지 않게
const BLEND = 240;     // 느린 구간과 보통 구간이 섞이는 길이(px). 속도가 갑자기 바뀌지 않게
const STEP = 6;        // 시간표를 만드는 간격(px)
const SWIPE = 30;      // 이만큼(px) 넘게 끌어야 시작
const smooth = (x, a, b) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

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
