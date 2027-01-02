// AFTERGLOW：五つの星人の船と港の形。目録は peoples.js、組み立てる道具は kit.js。船首は -Z、上は +Y。
import { SURF, TAU, seeded } from './kit.js';

export const ring = (n, fn, from = 0) => { for (let i = 0; i < n; i += 1) { const a = from + (i / n) * TAU; fn(Math.cos(a), Math.sin(a), a, i); } };

// ─────────────────────────────── 部品

// ゴルム：六角の岩の柱。z が柱のまんなか
export const ROCK = ['#6e5a48', '#57483c', '#8a7058', '#4a3e36'], MAGMA = '#ff8a2c';
export const column = (k, x, y, z, r, long, tone, axis = 'z') => k.tube(r * 0.94, r, long, tone, [x, y, z], { sides: 6, axis, facet: true, surf: SURF.iron });
// セルカ：水の入った玉
export const TEAL = '#1f6f86', FOAM = '#d8f4f0', GLOWSEA = '#6ff4ff';
export const bubble = (k, at, r, squash = [1, 1, 1]) => { k.ball(r, '#2f9cb8', at, { detail: 3, squash, surf: [0.06, 0.35, 0] }); k.ball(r * 0.3, GLOWSEA, [at[0], at[1] + r * squash[1] * 0.78, at[2]], { glow: 1.6, squash: [1, 0.4, 1] }); };
// ヴラスク：そり返った刃。root から tip へ、先ほど細い
export const SHELL = '#4a1418', HORN = '#1c1416', BLOOD = '#a8261e', BONEY = '#d8c4a4';
export const claw = (k, a, b, c, width, tone = HORN) => { k.wing(a, b, width, width * 0.7, tone, { thick: width * 0.2, end: width * 0.14 }); k.wing(b, c, width * 0.7, width * 0.06, tone, { thick: width * 0.14, end: 0.04 }); };
// フィオル：花びら。まんなかの軸のまわりに開く
export const LEAF = '#4f8a3a', STEM = '#5c5a30', PETAL = '#e49ac0', SEED = '#c8b26a';
// ルーメン：両方のとがった結晶
export const GLASS = ['#cdb2f6', '#a98ae6', '#f0e4ff', '#9cc0f4'], DAWN = '#ffd8ff', CUT = [0.1, 0.3, 0];
export const crystal = (k, at, r, front, back, tone, rest = {}) => { k.tube(0.01, r, front, tone, [at[0], at[1], at[2] - front / 2], { sides: 6, facet: true, surf: CUT, ...rest }); k.tube(r, 0.01, back, tone, [at[0], at[1], at[2] + back / 2], { sides: 6, facet: true, surf: CUT, ...rest }); k.ring(r * 0.99, r * 0.05, DAWN, at, { sides: 6, tube: 4, glow: 1.7 }); };

// ─────────────────────────────── 船

export const ALIEN_SHIPS = {
  golmF(k) {
    column(k, 0, 0, 0, 1.9, 11, ROCK[0]); column(k, 0, 1.9, 1.2, 1.3, 7, ROCK[2]); column(k, 0, -1.8, 0.6, 1.4, 8, ROCK[3]);
    k.both((s) => { column(k, s * 2.9, 0.6, 1, 1.6, 9.4, ROCK[1]); column(k, s * 2.7, -1.5, 1.6, 1.2, 7, ROCK[0]); column(k, s * 5.1, -0.3, 2.2, 1.2, 6.4, ROCK[2]); column(k, s * 1.7, 1.9, 2.4, 1, 5, ROCK[3]); k.strip(0.16, 0.3, 7.5, MAGMA, [s * 1.55, 0.9, 0.4], 2.4); k.strip(0.16, 0.24, 5, MAGMA, [s * 4.1, 0.5, 2], 2.2); k.nozzle(1.1, [s * 2.9, 0.6, 5.9], MAGMA); k.gun([s * 5.1, -0.3, -2.2], 3, '#2c2622', 0.3); k.gun([s * 2.9, 0.4, -5], 2.6, '#2c2622', 0.3); });
    k.nozzle(1.3, [0, 0, 5.7], MAGMA); k.ball(0.8, MAGMA, [0, 0, -5.5], { glow: 2, detail: 2 }); k.greeble(16, [0, 1.6, 1, 6, 1.4, 5], 0.9, ROCK, 401);
  },
  golmH(k) {
    k.box(9, 9, 26, ROCK[1], [0, 0, 1], { nose: [0.6, 0.5], tail: [0.8, 0.8], surf: SURF.iron }); column(k, 0, 0, -9, 4.4, 17, ROCK[0]);
    k.both((s) => { for (let i = 0; i < 4; i += 1) { column(k, s * (4.6 + (i % 2) * 1.4), 2.4 - i * 1.6, -4 + i * 4.6, 2.5 - (i % 2) * 0.5, 13 - i, ROCK[(i + 1) % 4]); k.strip(0.3, 0.4, 8, MAGMA, [s * 4.1, 3.4 - i * 2, -2 + i * 3.4], 2.2); } k.nozzle(1.9, [s * 3, 0, 14.6], MAGMA); k.gun([s * 3, -2, -14], 4, '#2c2622', 0.34); });
    for (let i = 0; i < 5; i += 1) column(k, (i - 2) * 1.9, 5.2 + (i % 2) * 0.8, 4 + (i % 3) * 2, 1.3, 6, ROCK[i % 4], 'y');
    k.ball(2.2, MAGMA, [0, 0, -17.4], { glow: 1.6, detail: 2 }); k.turret([0, 9, -1], 1.1, '#3c332c'); k.turret([0, -5.4, 4], 1.1, '#3c332c'); k.greeble(30, [0, 4, 2, 9, 3, 20], 1.5, ROCK, 403);
  },
  selkF(k) {
    k.surf = SURF.gloss; k.body([[-5.6, 0.3, 0.2, 0, -0.1], [-4, 1.7, 0.9], [-1, 2.6, 1.5], [2, 1.7, 1.1], [5, 0.5, 0.4, 0, 0.1]], TEAL, { n: 26 }); bubble(k, [0, 0.8, -1.6], 1.5, [0.9, 0.8, 1.4]);
    k.both((s) => { k.wing([s * 1.6, 0, -0.6], [s * 5.4, 0.9, 1.6], 5, 2.2, FOAM, { thick: 0.5, end: 0.24 }); k.wing([s * 5.4, 0.9, 1.6], [s * 7.6, 0.1, 4.4], 2.2, 0.3, TEAL, { thick: 0.24, end: 0.06 }); k.lamp(0.24, GLOWSEA, [s * 3.5, 0.72, 0.6], 2.6); k.lamp(0.18, GLOWSEA, [s * 5, 1, 1.5], 2.6); k.tube(0.1, 0.03, 7, FOAM, [s * 0.9, -0.2, 7.4], { sides: 6, rot: [0, s * 0.06, 0] }); k.nozzle(0.55, [s * 1, 0, 4], GLOWSEA); k.gun([s * 1.9, -0.5, -3.2], 2, '#4a8a96'); });
    k.nozzle(0.5, [0, 0.1, 5.1], GLOWSEA); k.tube(0.12, 0.03, 9, FOAM, [0, 0, 9], { sides: 6 }); k.turret([0, -1.4, 1], 0.5, FOAM);
  },
  selkH(k) {
    k.surf = SURF.gloss; k.body([[-17, 1.4, 1.2, 0, -0.6], [-14, 5, 3.6, 0, -0.3], [-6, 7, 5.4], [3, 6, 4.6], [11, 2.6, 2.2, 0, 0.4], [18, 0.8, 0.8, 0, 1]], TEAL, { n: 30 }); k.body([[-15, 3.4, 1, 0, -2.6], [-6, 5.8, 1.8, 0, -3.8], [4, 4.6, 1.4, 0, -3.4], [11, 1.4, 0.6, 0, -1.6]], FOAM, { n: 24 });
    for (const z of [-9, -3, 3]) k.ring(6.7 - Math.abs(z + 4) * 0.12, 0.32, FOAM, [0, 0, z], { sides: 40 });
    k.both((s) => { bubble(k, [s * 7, 0.6, -6], 2.9); bubble(k, [s * 6.4, 0.5, 0.4], 2.4); k.wing([s * 1, 1, 16], [s * 8.4, 2.4, 20.5], 4, 1, TEAL, { thick: 0.7, end: 0.2 }); k.wing([s * 5.4, -2, -9], [s * 12, -4.4, -4], 4.4, 0.8, TEAL, { thick: 0.6, end: 0.16 }); k.nozzle(1.1, [s * 2, 0.3, 12.6], GLOWSEA); k.lamp(0.4, GLOWSEA, [s * 3.6, 1.4, -14.6], 2.4); k.gun([s * 2.6, -2.8, -14], 3, '#4a8a96', 0.26); });
    k.nozzle(0.8, [0, 1, 18.2], GLOWSEA); k.turret([0, 5.4, -5], 0.9, FOAM); k.turret([0, -5.4, -3], 0.9, FOAM);
  },
  vrasF(k) {
    k.surf = SURF.gloss; for (const [z, w, h, tone] of [[-2.6, 1, 0.9, BLOOD], [-0.4, 1.7, 1.4, SHELL], [1.9, 1.4, 1.2, SHELL], [3.9, 0.8, 0.8, HORN]]) k.body([[z - 2.2, w * 0.3, h * 0.3], [z - 0.8, w * 0.9, h * 0.9], [z + 0.6, w, h], [z + 1.3, w * 0.6, h * 0.6]], tone, { n: 16 });
    k.both((s) => { claw(k, [s * 0.6, 0, -3.4], [s * 2.1, -0.3, -5.6], [s * 0.7, -0.5, -8.2], 1.1, BONEY); claw(k, [s * 1.1, 0.5, 0.4], [s * 5, 2.5, 0.8], [s * 7.4, 1.2, -3.4], 2.6); claw(k, [s * 1.1, -0.4, 1], [s * 4.4, -2.1, 2.2], [s * 6, -3.4, -1], 2.1, BLOOD); k.ball(0.36, '#ffd23a', [s * 0.55, 0.5, -3.9], { glow: 2.6, squash: [0.7, 0.6, 1.3] }); k.nozzle(0.55, [s * 0.8, 0.1, 4.2], '#ff4a3a'); k.gun([s * 1.3, -0.7, -2.4], 2.6, HORN); });
    for (let i = 0; i < 4; i += 1) k.wing([0, 1 - i * 0.05, i * 1.5 - 1.2], [0, 2.3 - i * 0.2, i * 1.5 + 0.2], 1.3, 0.1, HORN, { thick: 0.3, end: 0.04 });
    claw(k, [0, 0.2, 4.6], [0, 1.9, 7.4], [0, 4.4, 6.6], 1, HORN); k.nozzle(0.5, [0, -0.3, 5], '#ff4a3a');
  },
  vrasH(k) {
    k.surf = SURF.gloss; for (let i = 0; i < 6; i += 1) { const z = -11 + i * 4.8, w = [3, 5, 6.4, 6.6, 5.4, 3.6][i]; k.body([[z - 3.4, w * 0.5, w * 0.4, 0, 0.3], [z, w, w * 0.72, 0, 0.2], [z + 2.6, w * 0.94, w * 0.64], [z + 3, w * 0.6, w * 0.4]], i % 2 ? SHELL : '#5c1a1c', { n: 18 }); if (i) k.wing([0, w * 0.66, z - 1], [0, w * 0.66 + 2.6, z + 2.4], 3, 0.2, HORN, { thick: 0.7, end: 0.08 }); if (i > 0 && i < 5) k.both((s) => claw(k, [s * w * 0.8, -1, z], [s * (w + 3.4), 0.6, z - 0.6], [s * (w + 4.6), -4.4, z - 2.6], 1.7, i % 2 ? HORN : BLOOD)); }
    k.both((s) => { claw(k, [s * 1.8, -0.4, -13], [s * 4.6, -0.8, -17], [s * 1.4, -1.2, -21], 2.2, BONEY); k.ball(0.8, '#ffd23a', [s * 1.6, 1, -13.8], { glow: 2.2, squash: [0.7, 0.6, 1.3] }); k.nozzle(1.5, [s * 2, 0, 15.6], '#ff4a3a'); k.gun([s * 3, -2.4, -11], 3.4, HORN, 0.28); });
    k.turret([0, 5.2, -3], 1, HORN); k.turret([0, -4.6, 2], 1, HORN);
  },
  fiolF(k) {
    k.surf = SURF.organic; k.body([[-4.4, 0.3, 0.3], [-3, 1.2, 1.2], [-0.4, 1.9, 1.9], [2.2, 1.1, 1.1], [5, 0.4, 0.4]], LEAF, { n: 18 }); k.canopy(0.9, 0.8, 1.8, [0, 1.2, -1.8], '#8a6a1c');
    ring(6, (c, s, a, i) => { k.wing([c * 1, s * 1, 0.6], [c * 4.4, s * 4.4, -0.6], 2.8, 2.6, i % 2 ? PETAL : '#f0c8dc', { thick: 0.3, end: 0.14, surf: SURF.organic }); k.wing([c * 4.4, s * 4.4, -0.6], [c * 5.9, s * 5.9, -2.6], 2.6, 0.3, PETAL, { thick: 0.14, end: 0.05, surf: SURF.organic }); k.lamp(0.2, '#fff29a', [c * 3, s * 3, -1], 2.4); }, 0.52);
    k.ball(1, '#fff29a', [0, 0, -4.2], { glow: 1.5, detail: 2 }); k.nozzle(0.8, [0, 0, 5.1], '#d8ff8a'); k.both((s) => { k.gun([s * 1.3, -0.9, -2.8], 2, STEM); k.tube(0.16, 0.05, 5, STEM, [s * 0.8, 0.4, 6.4], { sides: 6, rot: [0.1, s * 0.16, 0] }); });
  },
  fiolH(k) {
    k.surf = SURF.organic; k.body([[-16, 0.5, 0.5, 0, -0.8], [-10, 1.4, 1.4, 0, 0.4], [-2, 1.7, 1.7, 0, -0.3], [8, 1.5, 1.5, 0, 0.5], [16, 0.9, 0.9]], STEM, { n: 12 });
    for (let i = 0; i < 5; i += 1) k.both((s) => { const z = -9 + i * 5, r = 3 - Math.abs(i - 2) * 0.36, up = i % 2 ? 1.4 : -1.2; k.body([[z - 3.4, 0.2, 0.2, s * 2.4, up], [z - 1.6, r * 0.8, r * 0.7, s * (1.4 + r), up], [z + 0.8, r, r * 0.86, s * (1.5 + r), up], [z + 3, 0.3, 0.3, s * (1.8 + r), up]], i % 2 ? '#6a9a44' : LEAF, { n: 16 }); k.ball(r * 0.34, SEED, [s * (2 + r * 1.8), up + 0.6, z], { detail: 2, glow: 0.9 }); k.wing([s * 1, up + 0.6, z - 2], [s * 5.4, up + 3.6, z - 0.6], 1.9, 0.3, '#7ab04a', { thick: 0.16, end: 0.05 }); });
    k.ball(2.2, PETAL, [0, 0, -16], { detail: 3, squash: [1, 1, 1.3] }); k.ball(1, '#fff29a', [0, 0, -18.4], { glow: 1.5 }); k.nozzle(1.3, [0, 0, 16.4], '#d8ff8a'); k.both((s) => { k.nozzle(0.8, [s * 2, 0, 13.6], '#d8ff8a'); k.gun([s * 1.6, -1.6, -13], 2.6, STEM, 0.24); }); k.turret([0, 3, 2], 0.8, SEED);
  },
  lumeF(k) {
    crystal(k, [0, 0, 0], 1.5, 7.6, 4.4, GLASS[0]); crystal(k, [0, 0.9, 1.4], 0.8, 3.4, 3.8, GLASS[2]); k.ball(0.8, DAWN, [0, 0, 0.3], { glow: 1.5, squash: [0.6, 1.9, 1.4] });
    k.both((s) => { crystal(k, [s * 2.6, -0.2, 1.4], 0.8, 5.2, 3.2, GLASS[1]); crystal(k, [s * 4.3, 0.3, 2.4], 0.5, 3.4, 2.4, GLASS[3]); crystal(k, [s * 1.6, -1.3, 1.8], 0.46, 2.6, 2.4, GLASS[2]); k.strip(3.6, 0.07, 0.16, DAWN, [s * 2.3, 0, 1.4], 2); k.nozzle(0.42, [s * 2.6, -0.2, 4], '#eac4ff'); k.gun([s * 2.6, -0.5, -2.6], 1.6, '#8a78b0'); });
    k.nozzle(0.55, [0, 0, 4], '#eac4ff'); k.gun([0, -1, -4], 2, '#8a78b0');
  },
  lumeH(k) {
    crystal(k, [0, 0, 2], 3.6, 20, 13, GLASS[1]); crystal(k, [0, 2.4, 4], 1.9, 11, 9, GLASS[2]); k.ball(2, DAWN, [0, 0, 1], { glow: 1.3, squash: [0.6, 2, 2.4] });
    for (const [z, r] of [[-5, 5.4], [2, 7.4], [8, 5.6]]) { k.ring(r, 0.26, '#e8dcff', [0, 0, z], { sides: 48, surf: SURF.gloss }); k.ring(r - 0.5, 0.08, DAWN, [0, 0, z], { sides: 48, glow: 1.8 }); ring(4, (c, s) => crystal(k, [c * r, s * r, z], 0.7, 3, 2.6, GLASS[3]), 0.785); }
    k.both((s) => { crystal(k, [s * 4.4, -1.6, 5], 1.5, 8, 7, GLASS[0]); k.nozzle(1, [s * 4.4, -1.6, 10.6], '#eac4ff'); k.gun([s * 2.2, -1.6, -8], 3, '#8a78b0', 0.24); }); k.nozzle(1.4, [0, 0, 13.4], '#eac4ff'); k.turret([0, 4.6, 2], 0.8, '#b8a4dc'); k.turret([0, -3.9, 2], 0.8, '#b8a4dc');
  },
};

// ─────────────────────────────── 港（半径はおよそ 200〜250）

export const pillars = (k, n, spread, r, high, seed) => { const d = seeded(seed); for (let i = 0; i < n; i += 1) { const a = i * 2.4, at = spread * Math.sqrt(i / n), h = high * (1 - at / spread * 0.6) * (0.6 + d() * 0.6); column(k, Math.cos(a) * at, (d() - 0.5) * 40, Math.sin(a) * at, r, h, ROCK[i % 4], 'y'); if (i % 3 === 0) k.ring(r * 1.02, 1.8, MAGMA, [Math.cos(a) * at, h * 0.3, Math.sin(a) * at], { sides: 6, rot: [Math.PI / 2, 0, 0], glow: 1.5 }); } };
export const ALIEN_PORTS = {
  golm1(k) { pillars(k, 46, 205, 27, 360, 421); k.ring(228, 9, ROCK[3], [0, -10, 0], { rot: [Math.PI / 2, 0, 0], sides: 6, tube: 6 }); ring(6, (c, s) => k.ball(7, MAGMA, [c * 228, -10, s * 228], { glow: 1.6 })); k.greeble(70, [0, 20, 0, 190, 120, 190], 18, ROCK, 423); },
  golm2(k) { const r = seeded(425); for (let i = 0; i < 15; i += 1) { const a = i * 0.9, d = 60 + i * 11, s = 34 + r() * 46; k.box(s * 1.3, s, s * 1.5, ROCK[i % 4], [Math.cos(a) * d, (i - 7) * 20, Math.sin(a) * d], { rot: [r(), a, r() * 0.5], nose: [0.7, 0.8], surf: SURF.iron }); k.ball(4, MAGMA, [Math.cos(a) * (d + s), (i - 7) * 20, Math.sin(a) * (d + s)], { glow: 1.6 }); } column(k, 0, 0, 0, 46, 340, ROCK[1], 'y'); for (const y of [-90, 0, 90]) k.ring(49, 3, MAGMA, [0, y, 0], { sides: 6, rot: [Math.PI / 2, 0, 0], glow: 1.5 }); k.greeble(60, [0, 0, 0, 120, 160, 120], 14, ROCK, 427); },
  selk1(k) { k.surf = SURF.gloss; bubble(k, [0, 0, 0], 120); for (const [y, r] of [[-70, 150], [0, 196], [70, 150]]) { k.ring(r, 8, FOAM, [0, y, 0], { rot: [Math.PI / 2, 0, 0], sides: 72, tube: 8 }); k.ring(r, 2, GLOWSEA, [0, y + 9, 0], { rot: [Math.PI / 2, 0, 0], sides: 72, glow: 1.3 }); ring(8, (c, s, a, i) => { if (i % 2) bubble(k, [c * r, y, s * r], 24); else k.box(r - 100, 7, 10, TEAL, [c * (r + 100) / 2, y, s * (r + 100) / 2], { rot: [0, -a, 0] }); }, y * 0.01); } ring(9, (c, s, a, i) => k.tube(5, 1, 150 + (i % 3) * 40, FOAM, [c * 60, -180 - (i % 3) * 20, s * 60], { axis: 'y', sides: 6 })); },
  selk2(k) { k.surf = SURF.gloss; k.lathe([[4, -150], [70, -110], [150, -40], [196, 40], [200, 56], [150, 50], [60, 20], [2, 10]], TEAL, [0, 30, 0], { sides: 48, rot: [-Math.PI / 2, 0, 0] }); k.ring(199, 5, GLOWSEA, [0, 88, 0], { rot: [Math.PI / 2, 0, 0], sides: 72, glow: 1.2 }); bubble(k, [0, 110, 0], 62); ring(7, (c, s) => bubble(k, [c * 128, 92, s * 128], 26)); ring(12, (c, s, a, i) => k.tube(4, 1, 130 + (i % 4) * 34, FOAM, [c * 110, -60 - (i % 4) * 17, s * 110], { axis: 'y', sides: 6 })); },
  vras1(k) { k.surf = SURF.gloss; for (let i = 0; i < 6; i += 1) { const y = -150 + i * 62, r = [70, 120, 150, 138, 100, 56][i]; k.ball(r, i % 2 ? SHELL : '#5c1a1c', [0, y, 0], { detail: 3, squash: [1, 0.44, 1] }); ring(7, (c, s) => { k.wing([c * r * 0.9, y, s * r * 0.9], [c * (r + 58), y + 30, s * (r + 58)], 34, 20, HORN, { thick: 11, end: 7 }); k.wing([c * (r + 58), y + 30, s * (r + 58)], [c * (r + 62), y + 96, s * (r + 62)], 20, 2, HORN, { thick: 7, end: 1 }); k.ball(4, '#ff5a3a', [c * r * 1.0, y + 10, s * r * 1.0], { glow: 1.8 }); }, i * 0.45); } k.wing([0, 180, 0], [0, 290, 20], 50, 4, BONEY, { thick: 20, end: 2 }); },
  vras2(k) { k.surf = SURF.gloss; k.ring(168, 26, SHELL, [0, 0, 0], { rot: [Math.PI / 2, 0, 0], sides: 48, tube: 10 }); k.ring(168, 4, '#ff5a3a', [0, 27, 0], { rot: [Math.PI / 2, 0, 0], sides: 48, glow: 1.4 }); k.ring(118, 7, BLOOD, [0, -40, 0], { rot: [Math.PI / 2, 0, 0], sides: 48 }); ring(12, (c, s, a, i) => { const up = i % 2 ? 1 : -1; k.wing([c * 176, 0, s * 176], [c * 220, up * 70, s * 220], 40, 24, HORN, { thick: 12, end: 8 }); k.wing([c * 220, up * 70, s * 220], [c * 176, up * 160, s * 176], 24, 2, i % 3 ? HORN : BONEY, { thick: 8, end: 1 }); k.ball(5, '#ffd23a', [c * 196, 0, s * 196], { glow: 1.5 }); }); ring(3, (c, s) => k.tube(5, 5, 120, HORN, [c * 60, -40, s * 60], { rot: [0, Math.atan2(c, s), 0] })); k.ball(34, BLOOD, [0, -40, 0], { detail: 3 }); },
  fiol1(k) { k.surf = SURF.organic; k.tube(12, 34, 300, STEM, [0, -130, 0], { axis: 'y', sides: 12 }); k.ball(62, SEED, [0, 30, 0], { detail: 3, squash: [1, 0.6, 1] }); ring(40, (c, s, a, i) => k.ball(4, '#fff29a', [c * (14 + i), 60 - i * 0.3, s * (14 + i)], { glow: 1.1 }), 0); for (const [n, r, lift, tone, turn] of [[9, 205, 60, PETAL, 0], [9, 150, 120, '#f4d4e4', 0.35]]) ring(n, (c, s) => { k.wing([c * 48, 24, s * 48], [c * r * 0.66, 30 + lift * 0.5, s * r * 0.66], 54, 92, tone, { thick: 7, end: 4 }); k.wing([c * r * 0.66, 30 + lift * 0.5, s * r * 0.66], [c * r, 30 + lift, s * r], 92, 12, tone, { thick: 4, end: 1.4 }); k.ball(4, '#fff29a', [c * r, 32 + lift, s * r], { glow: 1.5 }); }, turn); ring(6, (c, s, a, i) => { k.wing([c * 20, -100 - i * 22, s * 20], [c * 150, -70 - i * 22, s * 150], 30, 60, LEAF, { thick: 6, end: 3 }); k.ball(20, '#3f7a3a', [c * 160, -70 - i * 22, s * 160], { detail: 2 }); k.ball(4, '#d8ff8a', [c * 160, -46 - i * 22, s * 160], { glow: 1.5 }); }); },
  fiol2(k) { k.surf = SURF.organic; const r = seeded(431); for (let i = 0; i < 3; i += 1) k.ring(110 + i * 34, 9 - i * 2, STEM, [0, 0, 0], { rot: [1.2 + i * 0.5, i * 0.9, 0], sides: 60, tube: 7 }); for (let i = 0; i < 26; i += 1) { const a = i * 2.4, y = 1 - (i / 25) * 2, d = Math.sqrt(1 - y * y), R = 120 + r() * 60, at = [Math.cos(a) * d * R, y * R, Math.sin(a) * d * R]; k.ball(20 + r() * 20, i % 4 ? (i % 2 ? LEAF : '#6a9a44') : PETAL, at, { detail: 2, squash: [1, 1.25, 1] }); k.ball(4, i % 3 ? '#d8ff8a' : '#fff29a', at.map((v) => v * 1.22), { glow: 1.5 }); } k.ball(58, '#3a5a2a', [0, 0, 0], { detail: 3 }); },
  lume1(k) { const up = (at, R, h, tone) => { k.tube(0.1, R, h, tone, [at[0], at[1] + h / 2, at[2]], { axis: 'y', sides: 6, facet: true, surf: CUT }); k.tube(R, 0.1, h * 0.6, tone, [at[0], at[1] - h * 0.3, at[2]], { axis: 'y', sides: 6, facet: true, surf: CUT }); }; up([0, 0, 0], 62, 330, GLASS[1]); ring(6, (c, s, a, i) => up([c * 84, -20, s * 84], 32, 190 + (i % 2) * 60, GLASS[i % 4])); ring(10, (c, s, a, i) => up([c * 150, -30 - (i % 2) * 24, s * 150], 18, 110 + (i % 3) * 26, GLASS[(i + 1) % 4])); for (const [y, R] of [[-10, 196], [70, 120], [150, 74]]) { k.ring(R, 3, '#e8dcff', [0, y, 0], { rot: [Math.PI / 2, 0, 0], sides: 72 }); k.ring(R - 5, 1.3, DAWN, [0, y, 0], { rot: [Math.PI / 2, 0, 0], sides: 72, glow: 1.6 }); } k.ball(9, DAWN, [0, 338, 0], { glow: 1.8 }); },
  lume2(k) { for (const [R, rot] of [[200, [0, 0, 0]], [170, [0.9, 0.3, 0]], [140, [1.7, 0.8, 0]]]) { k.ring(R, 5, '#d8c8f4', [0, 0, 0], { rot, sides: 6, tube: 6, surf: SURF.gloss }); k.ring(R - 8, 1.6, DAWN, [0, 0, 0], { rot, sides: 6, glow: 1.5 }); } crystal(k, [0, 0, 0], 52, 120, 120, GLASS[0]); ring(9, (c, s, a, i) => crystal(k, [c * 96, s * 96, (i % 3 - 1) * 40], 14, 58, 58, GLASS[i % 4])); ring(6, (c, s) => { crystal(k, [c * 200, s * 200, 0], 15, 46, 46, GLASS[2]); k.ball(6, DAWN, [c * 222, s * 222, 0], { glow: 1.6 }); }); },
};
