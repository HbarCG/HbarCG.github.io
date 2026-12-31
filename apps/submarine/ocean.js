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
  // 海溝：ふつうの深さの海を、深い裂け目が蛇のように横切る。まんなかは広く、両わきに棚が残る
  trench(seed) {
    return (x, z) => {
      const bend = Math.sin(z / 1500) * 700;
      const off = Math.abs(x - bend) + fbm(x / 800, z / 800, seed, 4) * 620;
      const branch = Math.abs(z - Math.sin(x / 1100) * 500) + fbm(x / 600, z / 600, seed + 2, 4) * 420;
      const cut = Math.max(1 - smooth(450, 1900, off), (1 - smooth(260, 1100, branch)) * 0.75);
      return Math.max(140, 380 + cut * 800 + fbm(x / 900, z / 900, seed + 4) * 90 + fbm(x / 240, z / 240, seed + 9, 4) * 44);
    };
  },
  // ここから下は物語の海域。深さが負のところは陸（-80 なら高さ80mの丘）になる
  ocean(seed) {
    return (x, z) => Math.max(120, 430 + fbm(x / 1500, z / 1500, seed) * 260 + fbm(x / 260, z / 260, seed + 9, 4) * 34);
  },
  coast(seed) {
    return (x, z) => {
      const shore = -2900 + fbm(x / 1500, 0.5, seed, 3) * 1500 + fbm(x / 420, 3.5, seed + 3, 3) * 380;
      const off = z - shore;   // 岸から沖への距離。負なら陸
      const rough = fbm(x / 330, z / 330, seed + 9, 5);
      if (off < 0) return -(2 + smooth(0, 1700, -off) * 300 * (0.75 + rough * 0.9) + Math.min(1, -off / 160) * 7);
      return Math.max(1.5, smooth(0, 700, off) * 62 + smooth(500, 3300, off) * 190 + rough * 26 * smooth(100, 900, off));
    };
  },
  fjord(seed) {
    return (x, z) => {
      const mid = Math.sin(z / 1150 + 0.6) * 780 * smooth(3400, 1200, z);
      const wide = 520 + smooth(700, 3300, z) * 3400 + smooth(-2300, -3300, z) * 620 + fbm(x / 600, z / 600, seed, 4) * 240;
      const off = wide - Math.abs(x - mid) - smooth(-3700, -4500, z) * 2400;   // 岸から水面側への距離
      const rough = fbm(x / 300, z / 300, seed + 9, 5);
      if (off < 0) return -(3 + smooth(0, 1100, -off) * 430 * (0.7 + rough) + Math.min(1, -off / 90) * 14);
      return Math.max(1.5, smooth(0, 330, off) * 150 + smooth(200, 900, off) * 110 + smooth(1200, 3400, z) * 60 + rough * 24 * smooth(60, 500, off));
    };
  },
};

// 海底の深さを、あらかじめ格子で計算しておく。
// slowly にすると、格子は空のまま返る。fill(行数) を呼ぶたびに少しずつ埋まり、全部できると true を返す
// （対戦サーバーは1度に使える計算の量が限られているので、部屋で待つあいだに少しずつ作る）
export function makeOcean(mapId, seed, slowly = false) {
  const map = MAPS[mapId];
  const size = 225;                       // 格子の数
  const reach = RULES.half + 1400;        // 海域の外側も少し作る
  const cell = (reach * 2) / (size - 1);
  const shape = SHAPES[mapId](seed);
  const grid = new Float32Array(size * size);
  let next = 0;   // つぎに計算する行
  const fill = (rows) => {
    for (const end = Math.min(size, next + rows); next < end; next += 1) {
      for (let i = 0; i < size; i += 1) {
        const d = shape(i * cell - reach, next * cell - reach);
        grid[next * size + i] = d;
        if (d > ocean.deepest) ocean.deepest = d;
      }
    }
    return next === size;
  };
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
  // 浅瀬と陸をよけて、a から b へ行く道すじの、少し先の1点を返す（まっすぐ行けるなら b をそのまま返す）
  const clear = (a, b, need) => { const far = Math.hypot(b.x - a.x, b.z - a.z); const n = Math.ceil(far / 90); for (let i = 1; i < n; i += 1) if (floor(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n) < need) return false; return true; };
  const way = (a, b, need) => {
    if (clear(a, b, need)) return b;
    const n = 72;
    const wide = (reach * 2) / n;
    const at = (v) => Math.min(n - 1, Math.max(0, Math.floor((v + reach) / wide)));
    const mid = (k) => ({ x: ((k % n) + 0.5) * wide - reach, z: (Math.floor(k / n) + 0.5) * wide - reach });
    const from = at(a.z) * n + at(a.x);
    const to = at(b.z) * n + at(b.x);
    // 目的地から逆向きに、近い順にます目を広げていく
    const cost = new Float32Array(n * n).fill(1e9);
    const back = new Int32Array(n * n).fill(-1);
    const open = [to];
    cost[to] = 0;
    while (open.length) {
      let best = 0;
      for (let i = 1; i < open.length; i += 1) if (cost[open[i]] < cost[open[best]]) best = i;
      const k = open.splice(best, 1)[0];
      if (k === from) break;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const i = (k % n) + dx;
        const j = Math.floor(k / n) + dz;
        if (i < 0 || j < 0 || i >= n || j >= n) continue;
        const next = j * n + i;
        const p = mid(next);
        const deep = floor(p.x, p.z);
        const c = cost[k] + Math.hypot(dx, dz) * (deep < need * 0.6 ? 60 : deep < need ? 9 : deep < need * 1.6 ? 1.6 : 1);
        if (c < cost[next] - 0.001) { cost[next] = c; back[next] = k; if (!open.includes(next)) open.push(next); }
      }
    }
    // まっすぐ見通せる、いちばん先の点まで進む
    let point = null;
    for (let k = back[from], i = 0; k >= 0 && i < 60; k = back[k], i += 1) { const p = mid(k); if (point && !clear(a, p, need * 0.7)) break; point = p; }
    return point || b;
  };
  const ocean = { map, mapId, seed, size, reach, cell, grid, deepest: 0, floor, blocked, way, fill };
  if (!slowly) fill(size);
  return ocean;
}
