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
import { clamp, smooth, isMobile, reduceMotion } from '../util.js?v=mxu0yvoa';
import { SEQ, COUNT, LOOP, F } from './sequence.js?v=mxu0yvoa';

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

export function createRenderer(canvas, seq) {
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
