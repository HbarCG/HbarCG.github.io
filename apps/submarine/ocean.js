// 無音潜航：海底の地形。計算だけで、画面のことは知らない。
// 両軍が不公平にならないよう、大きな地形は中心をはさんで点対称に置く。
import { MAPS, RULES } from './data.js';

// 種から決まる乱数（同じ種なら、いつも同じ海になる）
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const ease = (t) => t * t * (3 - 2 * t);
function noise(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const u = ease(x - ix);
  const v = ease(z - iz);
  const a = hash(ix, iz, seed) * (1 - u) + hash(ix + 1, iz, seed) * u;
  const b = hash(ix, iz + 1, seed) * (1 - u) + hash(ix + 1, iz + 1, seed) * u;
  return a * (1 - v) + b * v;
}
// 何段も重ねたノイズ（-1〜1くらい）
export function fbm(x, z, seed, octaves = 5) {
  let sum = 0;
  let amp = 0.5;
  for (let i = 0; i < octaves; i += 1) {
    sum += (noise(x, z, seed + i * 17) * 2 - 1) * amp;
    x *= 2.03; z *= 2.03; amp *= 0.5;
  }
  return sum;
}
const smooth = (a, b, x) => ease(Math.min(1, Math.max(0, (x - a) / (b - a))));

const SHAPES = {
  seamount(seed) {
    const rand = seeded(seed);
    const peaks = [];
    const add = (x, z, r, top) => peaks.push({ x, z, r, top }, { x: -x, z: -z, r: r * 1.03, top });
    add(1150 + rand() * 300, -350 - rand() * 300, 620, 70);
    add(-500 + rand() * 300, -1500 - rand() * 250, 560, 110);
    for (let i = 0; i < 9; i += 1) {
      const angle = (i / 9) * Math.PI + rand() * 0.25;
      const far = 2100 + rand() * 1900;
      const x = Math.cos(angle) * far;
      const z = Math.sin(angle) * far;
      if (Math.abs(z) > 2700 && Math.abs(x) < 2300) continue;   // 出発する場所はあけておく
      add(x, z, 420 + rand() * 480, 60 + rand() * 170);
    }
    return (x, z) => {
      let depth = 540 + fbm(x / 1700, z / 1700, seed) * 190;
      for (const p of peaks) {
        const wobble = 1 + fbm(x / 420, z / 420, seed + 5, 3) * 0.5;
        const d = Math.hypot(x - p.x, z - p.z) / (p.r * wobble);
        if (d < 2.6) depth = Math.min(depth, depth + (p.top - depth) * Math.exp(-d * d * 1.5));
      }
      return depth + fbm(x / 260, z / 260, seed + 9, 4) * 38;
    };
  },
  strait(seed) {
    const rand = seeded(seed);
    const shoals = [];
    for (let i = 0; i < 4; i += 1) {
      const x = (rand() * 2 - 1) * 1700;
      const z = 700 + i * 560 + rand() * 200;
      shoals.push({ x, z, r: 330 + rand() * 260, top: 55 + rand() * 60 });
      shoals.push({ x: -x, z: -z, r: 330 + rand() * 260, top: 55 + rand() * 60 });
    }
    return (x, z) => {
      const bend = Math.sin(z / 1500) * 520;
      const off = Math.abs(x - bend) + fbm(x / 700, z / 700, seed, 4) * 620;
      let depth = 370 - smooth(1500, 3000, off) * 318;
      depth += fbm(x / 900, z / 900, seed + 3) * 60 * smooth(3000, 1200, off);
      for (const p of shoals) {
        const d = Math.hypot(x - p.x, z - p.z) / (p.r * (1 + fbm(x / 300, z / 300, seed + 5, 3) * 0.6));
        if (d < 2.4) depth += (p.top - depth) * Math.exp(-d * d * 1.4);
      }
      return Math.max(28, depth + fbm(x / 230, z / 230, seed + 9, 4) * 24);
    };
  },
  canyon(seed) {
    return (x, z) => {
      const main = Math.abs(x - Math.sin(z / 1250) * 1250 + fbm(x / 600, z / 600, seed, 4) * 420);
      const side = Math.abs(z + x * 0.35 + Math.sin(x / 900) * 420 + fbm(x / 500, z / 500, seed + 2, 4) * 380);
      const cut = Math.max(1 - smooth(260, 980, main), (1 - smooth(150, 700, side)) * 0.8);
      // 両軍の出発する場所は深くしておく
      const start = smooth(2600, 3500, Math.abs(z));
      const depth = 150 + fbm(x / 1400, z / 1400, seed + 4) * 85;
      return Math.max(45, depth + Math.max(cut, start * 0.75) * 380 + fbm(x / 240, z / 240, seed + 9, 4) * 34);
    };
  },
};

// 海底の深さを、あらかじめ格子で計算しておく
export function makeOcean(mapId, seed) {
  const map = MAPS[mapId];
  const size = 225;                       // 格子の数
  const reach = RULES.half + 1400;        // 海域の外側も少し作る
  const cell = (reach * 2) / (size - 1);
  const shape = SHAPES[mapId](seed);
  const grid = new Float32Array(size * size);
  let deepest = 0;
  for (let j = 0; j < size; j += 1) {
    for (let i = 0; i < size; i += 1) {
      const d = shape(i * cell - reach, j * cell - reach);
      grid[j * size + i] = d;
      if (d > deepest) deepest = d;
    }
  }
  const floor = (x, z) => {
    const fx = Math.min(size - 1.001, Math.max(0, (x + reach) / cell));
    const fz = Math.min(size - 1.001, Math.max(0, (z + reach) / cell));
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const u = fx - i;
    const v = fz - j;
    const k = j * size + i;
    return (grid[k] * (1 - u) + grid[k + 1] * u) * (1 - v) + (grid[k + size] * (1 - u) + grid[k + size + 1] * u) * v;
  };
  // 2点のあいだを海底がさえぎっているか
  const blocked = (ax, az, ad, bx, bz, bd) => {
    const far = Math.hypot(bx - ax, bz - az);
    const n = Math.min(24, Math.ceil(far / 130));
    for (let i = 1; i < n; i += 1) {
      const t = i / n;
      if (floor(ax + (bx - ax) * t, az + (bz - az) * t) < ad + (bd - ad) * t) return true;
    }
    return false;
  };
  return { map, mapId, seed, size, reach, cell, grid, deepest, floor, blocked };
}
