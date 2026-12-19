import { clamp, isMobile, reduceMotion } from '../util.js';

// f: 스크롤로 넘기는 본 영상 300장 (바다 → 잠수 → 수직갱을 따라 지하 600m), h: 첫 화면 반복용 96장. 모바일은 홀수 프레임만 로드.
// 영상은 blender/intro.py 로 만듦 (WorldSpa_Preview_v1/blender)
export const SEQ = { dir: 'seq/', first: 1, last: 300, step: isMobile ? 2 : 1 };
export const COUNT = Math.floor((SEQ.last - SEQ.first) / SEQ.step) + 1;
export const LOOP = { n: 96, fade: 16, fps: 24, step: isMobile ? 2 : 1 };

// Blender 프레임 번호의 주요 지점
export const F = {
  seaEnd: 150,    // 수면 아래로
  shaftTop: 195,  // 수직갱 입구
  floor: 285,     // 600m 바닥 도착
  end: 299,       // 바닥의 빛에 다가감 (285 → 299 는 빛이 번지는 스크롤 구간에서 진행)
};

const P2F = [[0, 1], [0.12, 80], [0.205, 150], [0.29, F.shaftTop], [0.455, F.floor]];
export function frameAt(p) {
  let i = 0;
  while (i < P2F.length - 2 && p > P2F[i + 1][0]) i++;
  const [p0, f0] = P2F[i], [p1, f1] = P2F[i + 1];
  return f0 + (f1 - f0) * clamp((p - p0) / (p1 - p0), 0, 1);
}

export function depthAt(f) {
  if (f < 160) return 0;
  if (f < F.shaftTop) return ((f - 160) / (F.shaftTop - 160)) * 30;
  return Math.min(600, 30 + ((f - F.shaftTop) / (F.floor - F.shaftTop)) * 570);
}

const pad4 = (n) => String(n).padStart(4, '0');
const canBitmap = typeof window.createImageBitmap === 'function';

export function loadSequence() {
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

  // 반복 재생 때 같은 파일을 다시 받지 않도록 압축본만 보관한다.
  async function decode(key) {
    const name = key < COUNT ? 'f_' + pad4(SEQ.first + key * SEQ.step) : 'h_' + pad4(key - COUNT + 1);
    const url = SEQ.dir + name + '.webp';
    if (location.protocol === 'file:') {
      const frame = new Image();
      frame.src = url;
      await frame.decode();
      return frame;
    }
    if (!sources.has(key)) {
      const r = await fetch(url);
      if (!r.ok) throw new Error(url);
      sources.set(key, await r.blob());
    }
    const blob = sources.get(key);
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
  }

  function suspend() {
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
