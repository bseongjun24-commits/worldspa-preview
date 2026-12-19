import { clamp, reduceMotion } from '../util.js?v=mxu0yvoa';
import { glideTo, GLIDE } from '../inertia.js?v=mxu0yvoa';
import { marks } from '../intro/film.js?v=mxu0yvoa';

const HOLD = 0.08;
const STEP = 2000;
const LOCK = 900;
const TO_HUB = 1600;

export function initStory() {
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
