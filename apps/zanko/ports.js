// AFTERGLOW：あとから広げた星系の、港の形（worlds.js の station.model と同じ名前）。半径はおよそ 200〜240。上は +Y。
import { SURF, TAU, seeded } from './kit.js';
import { ring, column, bubble, crystal, ROCK, MAGMA, TEAL, FOAM, GLOWSEA, SHELL, HORN, BLOOD, BONEY, LEAF, STEM, PETAL, SEED, GLASS, DAWN } from './forms.js';

const FLAT = [Math.PI / 2, 0, 0];
const hoop = (k, r, thick, color, y, rest = {}) => k.ring(r, thick, color, [0, y, 0], { rot: FLAT, sides: 64, ...rest });
const mast = (k, r0, r1, h, color, at, rest = {}) => k.tube(r1, r0, h, color, at, { axis: 'y', sides: 10, ...rest });
const spoke = (k, a, from, to, y, w, h, color) => k.box(to - from, h, w, color, [Math.cos(a) * (from + to) / 2, y, Math.sin(a) * (from + to) / 2], { rot: [0, -a, 0] });
// 岩の柱・刃・結晶を、立てて置く
const spire = (k, at, r, up, down, tone) => { k.tube(0.1, r, up, tone, [at[0], at[1] + up / 2, at[2]], { axis: 'y', sides: 6, facet: true, surf: [0.1, 0.3, 0] }); k.tube(r, 0.1, down, tone, [at[0], at[1] - down / 2, at[2]], { axis: 'y', sides: 6, facet: true, surf: [0.1, 0.3, 0] }); };
const horn = (k, a, b, c, w, tone = HORN) => { k.wing(a, b, w, w * 0.6, tone, { thick: w * 0.34, end: w * 0.2 }); k.wing(b, c, w * 0.6, 2, tone, { thick: w * 0.2, end: 1 }); };
const WOOD = '#8a5c34', CREAM = '#e8dfc8', BRICK = '#a4563c', SLATE = '#4c5a68', BRASS = '#d2a748', WARM = '#ffcf7a';

export const WORLD_PORTS = {
  // ── 開拓星団
  // 風車の港：白い塔に、四枚羽根の風車が三つ
  home1(k) {
    mast(k, 60, 34, 300, CREAM, [0, 0, 0]); k.ball(40, BRICK, [0, 160, 0], { detail: 2, squash: [1, 0.8, 1] }); for (const y of [-120, -30, 60]) hoop(k, 62 - y * 0.06, 5, BRICK, y); k.tube(190, 150, 18, '#6a8a4a', [0, -130, 0], { axis: 'y', sides: 28 }); k.tube(150, 40, 70, WOOD, [0, -174, 0], { axis: 'y', sides: 12 });
    ring(3, (c, s, a) => { const x = c * 120, z = s * 120; mast(k, 20, 12, 150, CREAM, [x, -40, z]); k.ball(16, BRICK, [x, 40, z], { detail: 1 }); for (let i = 0; i < 4; i += 1) { const b = i * Math.PI / 2 + 0.4, ux = -s * Math.cos(b), uy = Math.sin(b), uz = c * Math.cos(b), at = (d) => [x + c * 20 + ux * d, 40 + uy * d, z + s * 20 + uz * d]; k.wing(at(12), at(104), 10, 30, CREAM, { thick: 3, end: 2 }); k.ball(3, WARM, at(106), { glow: 1.5 }); } }, 0.5);
    k.ball(6, WARM, [0, 200, 0], { glow: 1.6 }); k.greeble(50, [0, -112, 0, 260, 16, 260], 14, [WOOD, CREAM, BRICK], 501);
  },
  // 夜市：提灯をつるした、ねじれた桟橋
  home2(k) {
    const r = seeded(503); mast(k, 26, 20, 360, '#3c3440', [0, 0, 0]); for (let i = 0; i < 54; i += 1) { const a = i * 0.42, d = 90 + (i % 3) * 44, y = 160 - i * 6, tone = ['#b83c34', '#3c6a8a', BRASS, '#6a4a7a', CREAM][i % 5]; k.box(34, 16 + r() * 16, 28, '#4a4048', [Math.cos(a) * d, y, Math.sin(a) * d], { rot: [0, -a, 0] }); k.box(40, 5, 36, tone, [Math.cos(a) * d, y + 17, Math.sin(a) * d], { rot: [0.12, -a, 0] }); if (i % 2) k.ball(6, i % 4 === 1 ? '#ff8a4a' : WARM, [Math.cos(a) * (d + 30), y - 4, Math.sin(a) * (d + 30)], { glow: 1.4, squash: [1, 1.3, 1] }); }
    for (const [y, R] of [[150, 90], [0, 196], [-150, 120]]) hoop(k, R, 4, '#2c2630', y); mast(k, 30, 2, 60, '#b83c34', [0, 208, 0]);
  },
  // 灯台：一本の高い塔と、帆の形の翼
  home3(k) {
    for (let i = 0; i < 7; i += 1) mast(k, 52 - i * 5, 48 - i * 5, 62, i % 2 ? '#c43c34' : '#f0ece0', [0, -170 + i * 62, 0], { sides: 20 }); k.ball(30, '#fff4c8', [0, 262, 0], { glow: 1.6, detail: 2 }); mast(k, 44, 44, 8, SLATE, [0, 236, 0]); mast(k, 42, 4, 34, SLATE, [0, 306, 0]);
    ring(5, (c, s, a) => { k.wing([c * 50, -150, s * 50], [c * 205, -40, s * 205], 18, 110, '#dfe8ee', { thick: 5, end: 2 }); k.tube(2, 2, 190, BRASS, [c * 205, -60, s * 205], { axis: 'y', sides: 6 }); k.ball(4, '#9fe8ff', [c * 205, 40, s * 205], { glow: 1.6 }); }); k.tube(120, 70, 40, SLATE, [0, -200, 0], { axis: 'y', sides: 16 }); k.greeble(40, [0, -180, 0, 180, 20, 180], 14, [SLATE, CREAM], 505);
  },
  // 製錬所：大きな日よけの盾と、そのかげの炉
  home4(k) {
    k.surf = SURF.iron; k.tube(224, 224, 14, '#2c2a2c', [0, 0, -90], { sides: 32 }); k.tube(196, 196, 6, '#ff8a3c', [0, 0, -99], { sides: 32, glow: 0.9 }); k.tube(180, 180, 8, '#3c3634', [0, 0, -103], { sides: 32 });
    ring(6, (c, s, a, i) => { k.tube(22, 26, 190, i % 2 ? '#6a4a3a' : '#4c4642', [c * 110, s * 110, 30], { sides: 10 }); k.tube(15, 15, 8, '#ffb04a', [c * 110, s * 110, 128], { sides: 10, glow: 1.6 }); k.box(90, 12, 12, '#edb012', [c * 60, s * 60, -20 + i * 14], { rot: [0, 0, a] }); }); k.tube(52, 64, 240, '#57504a', [0, 0, 40], { sides: 12 }); k.ball(40, '#ffb04a', [0, 0, 166], { glow: 1.1, detail: 2 }); k.greeble(90, [0, 0, 0, 260, 260, 120], 20, ['#57504a', '#edb012', '#3c3634'], 507);
  },
  // 浮き町：気球の群れ
  home5(k) {
    const r = seeded(509); for (let i = 0; i < 15; i += 1) { const a = i * 2.4, d = 40 + i * 12, R = 28 + r() * 26, y = 70 + Math.sin(i * 1.7) * 90, x = Math.cos(a) * d, z = Math.sin(a) * d, tone = ['#e8a05a', '#d8d0c0', '#7a8ab8', '#c85a4a', '#a8c0a0'][i % 5]; k.ball(R, tone, [x, y, z], { detail: 3, squash: [1, 1.15, 1] }); k.ring(R * 1.01, 2, CREAM, [x, y, z], { rot: FLAT, sides: 24 }); for (const q of [-1, 1]) k.tube(0.8, 0.8, 50, WOOD, [x + q * R * 0.3, y - R - 20, z], { axis: 'y', sides: 4 }); k.box(R * 1.1, 14, R * 0.9, WOOD, [x, y - R - 50, z]); k.ball(3, WARM, [x, y - R - 38, z + R * 0.5], { glow: 1.6 }); if (i) k.tube(1.4, 1.4, 60, '#6a5a4a', [x * 0.86, y - R - 52, z * 0.86], { rot: [0, Math.atan2(x, z), 0], sides: 4 }); }
    k.tube(70, 30, 30, WOOD, [0, -90, 0], { axis: 'y', sides: 16 }); k.tube(16, 2, 120, BRASS, [0, -160, 0], { axis: 'y', sides: 8 });
  },
  // 写本院：積みあげた石の板と、回廊
  home6(k) {
    for (let i = 0; i < 9; i += 1) k.box(190 - i * 15, 22, 130 - i * 8, i % 2 ? '#c8bca0' : '#8a8070', [0, -150 + i * 34, 0], { rot: [0, i * 0.2, 0] }); mast(k, 20, 8, 130, '#dcd2b8', [0, 190, 0], { sides: 4 }); k.ball(7, '#ffe8b0', [0, 262, 0], { glow: 1.6 });
    ring(14, (c, s, a, i) => { mast(k, 7, 7, 120, '#c8bca0', [c * 200, -60, s * 200], { sides: 8 }); k.box(12, 10, 96, '#8a8070', [c * 200, 6, s * 200], { rot: [0, -a, 0] }); if (i % 2) k.ball(3, WARM, [c * 200, -8, s * 200], { glow: 1.4 }); }); hoop(k, 200, 9, '#8a8070', -122, { sides: 14, tube: 4 }); spoke(k, 0, 60, 200, -120, 30, 8, '#8a8070'); spoke(k, Math.PI, 60, 200, -120, 30, 8, '#8a8070');
  },
  // ── ゴルム：割れた晶洞の中の町 / 大炉 / 輪に立つ石
  golm3(k) {
    k.surf = SURF.iron; for (const [s, turn] of [[1, 0.5], [-1, -0.5]]) for (let i = 0; i < 16; i += 1) { const u = (i / 15 - 0.5) * 2.6, v = s * (1.15 + (i % 3) * 0.3); k.ball(52, ROCK[i % 4], [Math.cos(v) * Math.cos(u) * 170 * 1, Math.sin(u) * 180, Math.sin(v) * Math.cos(u) * 170], { detail: 0, facet: true, squash: [1.2, 1.2, 0.9], rot: [u, v, i] }); } const r = seeded(521); for (let i = 0; i < 26; i += 1) { const a = i * 2.4, d = 96 * Math.sqrt(r()); spire(k, [Math.cos(a) * d, -30 + r() * 60, Math.sin(a) * d], 10 + r() * 10, 40 + r() * 70, 30 + r() * 60, ['#ffb06a', '#ffd8a0', '#e88a4a'][i % 3]); } k.ball(30, MAGMA, [0, 0, 0], { glow: 1.1, detail: 2 });
  },
  golm4(k) {
    k.surf = SURF.iron; for (let i = 0; i < 12; i += 1) { const a = i * TAU / 12, h = 190 + (i % 3) * 60; column(k, Math.cos(a) * 130, -20, Math.sin(a) * 130, 38, h, ROCK[i % 4], 'y'); column(k, Math.cos(a + 0.26) * 190, -60, Math.sin(a + 0.26) * 190, 26, h * 0.6, ROCK[(i + 2) % 4], 'y'); } k.tube(104, 104, 20, MAGMA, [0, 40, 0], { axis: 'y', sides: 24, glow: 1.2 }); hoop(k, 108, 7, '#2c2420', 54); ring(3, (c, s, a) => { spoke(k, a, 10, 190, 190, 26, 26, '#3c332c'); k.box(60, 90, 60, ROCK[3], [c * 60, 130, s * 60], { rot: [0, -a, 0], surf: SURF.iron }); k.tube(5, 5, 60, MAGMA, [c * 130, 110, s * 130], { axis: 'y', sides: 6, glow: 1.8 }); }); mast(k, 40, 30, 60, '#3c332c', [0, 210, 0], { sides: 6 });
  },
  golm5(k) {
    k.surf = SURF.iron; ring(11, (c, s, a, i) => { const h = 250 + (i % 3) * 40; k.box(44, h, 30, ['#8a8c84', '#6a6c66', '#9a9c92'][i % 3], [c * 190, 0, s * 190], { rot: [0.05, -a + Math.PI / 2, (i % 2 - 0.5) * 0.1], nose: [0.9, 0.9], surf: SURF.iron }); if (i % 2) k.box(120, 24, 34, '#7a7c74', [Math.cos(a + 0.28) * 184, 140, Math.sin(a + 0.28) * 184], { rot: [0, -a - 0.28 + Math.PI / 2, 0], surf: SURF.iron }); k.ball(4, '#d8ffe8', [c * 168, -60, s * 168], { glow: 1.6 }); }); hoop(k, 90, 3, '#d8ffe8', 0, { glow: 1.1 }); k.box(46, 150, 46, '#5a5c58', [0, -20, 0], { rot: [0, 0.5, 0], surf: SURF.iron }); k.ball(14, '#d8ffe8', [0, 84, 0], { glow: 1.4, detail: 2 });
  },
  // ── セルカ：開いた貝 / ねじれた歌台 / 深海の提灯
  selk3(k) {
    k.surf = SURF.gloss; for (const up of [1, -1]) ring(11, (c, s, a, i) => { if (s < -0.5) return; const y = up * (70 + s * 46); k.wing([c * 20, up * 12, s * 20 - 80], [c * 200, y, s * 200 - 60], 30, 84, i % 2 ? FOAM : '#e8c8d4', { thick: 9, end: 4 }); k.ball(4, GLOWSEA, [c * 204, y, s * 204 - 60], { glow: 1.5 }); }); k.ball(66, '#fff0f4', [0, 0, 20], { detail: 4, surf: [0.05, 0.25, 0] }); k.ring(84, 4, GLOWSEA, [0, 0, 20], { rot: FLAT, sides: 48, glow: 1.2 }); ring(8, (c, s, a) => bubble(k, [c * 120, 0, s * 70 + 40], 13)); k.box(60, 30, 60, TEAL, [0, 0, -100]);
  },
  selk4(k) {
    k.surf = SURF.gloss; for (let i = 0; i < 46; i += 1) for (const q of [0, Math.PI]) { const a = i * 0.24 + q, R = 70 + 60 * Math.sin(i / 45 * Math.PI), y = -210 + i * 9.4; k.ball(11, i % 6 ? (q ? TEAL : FOAM) : GLOWSEA, [Math.cos(a) * R, y, Math.sin(a) * R], { detail: 1, ...(i % 6 ? {} : { glow: 1.3 }) }); if (i % 5 === 2 && !q) k.tube(2.4, 2.4, R * 2, FOAM, [0, y, 0], { rot: [0, Math.PI / 2 - a, 0], sides: 6 }); } for (const [y, R] of [[-90, 190], [90, 170]]) { hoop(k, R, 6, FOAM, y); ring(6, (c, s, a) => { bubble(k, [c * R, y, s * R], 20); spoke(k, a, 110, R, y, 6, 4, TEAL); }, y); } bubble(k, [0, 238, 0], 34);
  },
  selk5(k) {
    k.surf = SURF.gloss; k.body([[-150, 30, 20, 0, 40], [-110, 190, 110, 0, 30], [-20, 260, 170], [80, 170, 120, 0, -10], [170, 50, 50, 0, -20]], '#0c3444', { n: 30 }); k.both((s) => { k.ball(16, '#9fffe8', [s * 62, 66, -116], { glow: 1.5 }); k.wing([s * 110, 0, 10], [s * 226, -40, 70], 110, 20, '#0f4a58', { thick: 12, end: 3 }); for (let i = 0; i < 6; i += 1) k.ball(5, GLOWSEA, [s * (122 - i * 9), 16, -50 + i * 34], { glow: 1.7 }); }); k.tube(3, 5, 150, '#1c5a68', [0, 150, -120], { rot: [0.9, 0, 0], sides: 6 }); k.ball(20, '#d8fff4', [0, 200, -186], { glow: 1.6, detail: 2 }); ring(9, (c, s, a, i) => k.tube(5, 1, 130 + (i % 3) * 40, '#1c5a68', [c * 80, -130 - (i % 3) * 20, s * 90], { axis: 'y', sides: 6 })); ring(13, (c, s) => k.tube(0.4, 5, 30, FOAM, [c * 84, 22 + s * 30, -148], { sides: 5 }));
  },
  // ── ヴラスク：砲身の束 / 抜け殻の谷 / 棘の要塞
  vras3(k) {
    k.surf = SURF.gloss; ring(5, (c, s, a, i) => { const x = c * 110, y = s * 110; k.tube(26, 34, 330, i % 2 ? SHELL : '#2c1c20', [x, y, 0], { sides: 14 }); k.ring(30, 6, BLOOD, [x, y, -150], { sides: 20 }); k.tube(18, 18, 6, '#ffae3c', [x, y, -166], { sides: 14, glow: 1.5 }); horn(k, [x * 1.2, y * 1.2, 60], [x * 1.9, y * 1.9, 30], [x * 2.1, y * 2.1, -90], 44, i % 2 ? HORN : BONEY); }); for (const z of [-60, 40, 130]) k.ring(120, 14, '#5c1a1c', [0, 0, z], { sides: 40 }); k.ball(64, BLOOD, [0, 0, 60], { detail: 3 }); k.ball(20, '#ffae3c', [0, 0, -14], { glow: 1.4 });
  },
  vras4(k) {
    k.surf = SURF.organic; for (let i = 0; i < 9; i += 1) { const x = -190 + i * 47, R = 62 + Math.sin(i / 8 * Math.PI) * 76; k.ring(R, 9, i % 2 ? BONEY : '#b8a080', [x, 0, 0], { rot: [0, Math.PI / 2, 0], arc: 4.4, sides: 26 }); k.wing([x, R, 0], [x + 30, R + 46, 0], 30, 4, BONEY, { thick: 8, end: 2 }); k.ball(4, '#ffb04a', [x, -R * 0.7, R * 0.6], { glow: 1.5 }); } k.tube(12, 12, 410, '#a08a6c', [0, -74, 0], { axis: 'x', sides: 8 }); k.both((s) => horn(k, [200, 20, s * 30], [262, 50, s * 60], [300, 0, s * 12], 30, BONEY)); for (let i = 0; i < 8; i += 1) k.box(34, 24, 30, '#4a2c24', [-150 + i * 42, -60, (i % 2 - 0.5) * 50]); k.ball(44, SHELL, [0, -30, 0], { detail: 2, squash: [2, 0.7, 1] });
  },
  vras5(k) {
    k.surf = SURF.gloss; const n = 22; for (let i = 0; i < n; i += 1) { const y = 1 - (i / (n - 1)) * 2, d = Math.sqrt(1 - y * y), a = i * 2.4, v = [Math.cos(a) * d, y, Math.sin(a) * d], L = 170 + (i % 3) * 36; k.wing(v.map((c) => c * 80), v.map((c) => c * L), 40, 4, i % 4 ? HORN : BONEY, { thick: 20, end: 2 }); if (i % 2) k.ball(5, '#ff4a6a', v.map((c) => c * (L + 3)), { glow: 1.7 }); } k.ball(104, SHELL, [0, 0, 0], { detail: 2 }); k.ring(112, 8, BLOOD, [0, 0, 0], { rot: FLAT, sides: 40 }); k.ring(112, 8, BLOOD, [0, 0, 0], { sides: 40 }); k.ball(30, '#ff5a7a', [0, 0, -92], { glow: 1.2, detail: 2 });
  },
  // ── フィオル：傘の市 / いばらの輪 / 月をつかむ根
  fiol3(k) {
    k.surf = SURF.organic; const r = seeded(541); for (let i = 0; i < 17; i += 1) { const a = i * 2.4, d = 30 + 42 * Math.sqrt(i), R = 30 + r() * 30, y = -40 + r() * 120, x = Math.cos(a) * d, z = Math.sin(a) * d; k.tube(4, 7, y + 170, STEM, [x * 0.9, (y - 170) / 2, z * 0.9], { axis: 'y', sides: 7 }); k.ball(R, ['#f0a83c', PETAL, '#e8d05a', '#c86a8a'][i % 4], [x, y, z], { detail: 2, squash: [1, 0.46, 1] }); k.ring(R * 0.94, 2, '#fff29a', [x, y - 4, z], { rot: FLAT, sides: 20, glow: 1.1 }); } k.ball(90, '#6a5a34', [0, -180, 0], { detail: 2, squash: [1.9, 0.4, 1.9] }); for (let i = 0; i < 40; i += 1) k.ball(2.4, '#fff29a', [(r() - 0.5) * 420, r() * 260 - 60, (r() - 0.5) * 420], { glow: 1.4, detail: 0 });
  },
  fiol4(k) {
    k.surf = SURF.organic; for (const [R, rot, tone] of [[200, [1.3, 0.2, 0], STEM], [180, [1.9, 0.5, 0], '#3c5a2c'], [164, [0.4, 0.3, 0], '#6a3c3c']]) k.ring(R, 12, tone, [0, 0, 0], { rot, sides: 60, tube: 7 }); ring(20, (c, s, a, i) => { const y = Math.sin(a * 2) * 40; k.tube(0.3, 7, 46, i % 3 ? '#8a3c44' : BONEY, [c * 212, y, s * 212], { rot: [0, Math.atan2(-c, -s), 0], sides: 6 }); if (i % 2) k.ball(9, '#c83c64', [c * 190, y + 18, s * 190], { detail: 1 }); else k.ball(3.4, '#d8ff8a', [c * 198, y - 14, s * 198], { glow: 1.6 }); }); k.ball(70, LEAF, [0, 0, 0], { detail: 2, squash: [1, 1.2, 1] }); ring(6, (c, s) => k.wing([c * 40, 50, s * 40], [c * 120, 110, s * 120], 30, 46, '#c83c64', { thick: 4, end: 2 })); k.ball(20, '#fff29a', [0, 92, 0], { glow: 1.3 });
  },
  fiol5(k) {
    k.surf = SURF.organic; k.ball(120, '#7a7468', [0, -40, 0], { detail: 3, surf: SURF.iron }); k.ball(60, '#8a8478', [150, -110, 60], { detail: 2, surf: SURF.iron }); const r = seeded(547); for (let i = 0; i < 9; i += 1) { const a = i * 0.7; let last = [Math.cos(a) * 30, 190, Math.sin(a) * 30]; for (let j = 1; j < 8; j += 1) { const b = a + j * 0.2 * (i % 2 ? 1 : -1), y = 190 - j * 52, d = Math.sqrt(Math.max(0, 132 ** 2 - (y + 40) ** 2)) + 6 + (j === 1 ? 34 : 0), at = [Math.cos(b) * d, y, Math.sin(b) * d]; k.wing(last, at, 26 - j * 2, 24 - j * 2, j % 2 ? STEM : '#6a6440', { thick: 20 - j * 2, end: 18 - j * 2 }); if (r() < 0.4) k.ball(4, '#d8ff8a', at.map((v) => v * 1.06), { glow: 1.6 }); last = at; } } ring(7, (c, s, a, i) => k.ball(40, i % 2 ? LEAF : '#7ab04a', [c * 74, 226 + (i % 2) * 20, s * 74], { detail: 2, squash: [1, 0.7, 1] })); k.ball(46, '#6a9a44', [0, 250, 0], { detail: 2 });
  },
  // ── ルーメン：鏡の野 / 集光環 / 終灯
  lume3(k) {
    k.surf = [0.04, 0.15, 0]; for (let y = -3; y <= 3; y += 1) ring(9, (c, s, a, i) => { const t = a + y * 0.35, R = 190 - Math.abs(y) * 24, x = Math.cos(t) * R, z = Math.sin(t) * R; k.box(54, 46, 4, (i + y) % 2 ? '#dce8ff' : '#a8bcf0', [x, y * 54, z], { rot: [y * 0.16, Math.PI / 2 - t, 0], surf: [0.04, 0.15, 0] }); if (i % 3 === 0) k.ball(3, DAWN, [x * 1.05, y * 54 + 28, z * 1.05], { glow: 1.5 }); }); spire(k, [0, 0, 0], 50, 210, 210, GLASS[3]); hoop(k, 60, 2.4, DAWN, 0, { glow: 1.5 });
  },
  lume4(k) {
    for (const [R, t, tone] of [[224, 12, '#e8dcff'], [196, 3, DAWN], [120, 7, '#c8b4ec']]) k.ring(R, t, tone, [0, 0, 0], { sides: 90, ...(t === 3 ? { glow: 1.5 } : { surf: SURF.gloss }) }); ring(12, (c, s, a, i) => { k.box(72, 3, 8, '#b8a4dc', [c * 160, s * 160, 0], { rot: [0, 0, a] }); crystal(k, [c * 224, s * 224, 0], 11, 40, 40, GLASS[i % 4]); }); k.tube(110, 110, 5, '#ffe8c8', [0, 0, 0], { sides: 48, surf: [0.02, 0.1, 0] }); k.ball(26, '#fff4e0', [0, 0, 90], { glow: 1.5, detail: 2 }); ring(3, (c, s) => k.tube(3, 3, 130, '#b8a4dc', [c * 60, s * 60, 50], { rot: [s * 0.8, -c * 0.8, 0], sides: 6 }));
  },
  lume5(k) {
    spire(k, [0, -60, 0], 46, 120, 190, GLASS[1]); ring(6, (c, s, a, i) => { spire(k, [c * 62, -70, s * 62], 20, 80 + (i % 2) * 40, 110, GLASS[i % 4]); k.tube(3, 3, 190, '#c8b4ec', [c * 74, 110, s * 74], { axis: 'y', sides: 6 }); }); hoop(k, 76, 5, '#e8dcff', 204); hoop(k, 76, 5, '#e8dcff', 20); k.ball(44, '#fff0d8', [0, 112, 0], { glow: 1.5, detail: 3 }); mast(k, 84, 4, 60, '#c8b4ec', [0, 238, 0], { sides: 6 }); const r = seeded(557); for (let i = 0; i < 44; i += 1) { const a = i * 2.4, d = 120 + r() * 90; k.ball(2.6, i % 3 ? DAWN : '#9fd0ff', [Math.cos(a) * d, (r() - 0.5) * 160, Math.sin(a) * d], { glow: 1.5, detail: 0 }); } hoop(k, 200, 2, '#8a90c0', 0);
  },
  // ── 漂流帯
  // 海賊の都：鎖でつないだ、大きな船の残骸
  drift1(k) {
    k.surf = SURF.iron; const tones = ['#5b4a3d', '#3c4448', '#6d3c29', '#4a4038']; ring(5, (c, s, a, i) => { const x = c * 140, z = s * 140, y = (i % 2 - 0.5) * 90, rot = [0.1 * (i - 2), -a + 0.6, 0.12 * i]; k.box(70, 54, 210, tones[i % 4], [x, y, z], { rot, nose: [0.4, 0.6], tail: [0.8, 0.9], surf: SURF.iron }); k.box(34, 46, 60, tones[(i + 1) % 4], [x, y + 46, z], { rot, surf: SURF.iron }); for (let j = 1; j < 7; j += 1) k.ring(9, 2.6, '#8a7a6a', [x * j / 7, y * j / 7, z * j / 7], { rot: [j * 1.57, -a, 0], sides: 10, tube: 5 }); k.ball(6, i % 2 ? '#ff5a3a' : '#9affb0', [x, y + 78, z], { glow: 1.7 }); }); k.ball(64, '#3c3634', [0, 0, 0], { detail: 1 }); hoop(k, 74, 6, '#ff7a3c', 0, { glow: 1 }); mast(k, 6, 2, 190, '#2c2a2a', [0, 130, 0]); k.wing([0, 214, 0], [0, 150, 70], 6, 6, '#a8261e', { thick: 50, end: 40 }); k.greeble(110, [0, 0, 0, 330, 120, 330], 20, tones, 561);
  },
  // 惑星の皮：割れた球のかけらと、内側の灯り
  drift2(k) {
    k.surf = SURF.iron; const r = seeded(563); for (let i = 0; i < 70; i += 1) { const y = 1 - (i / 69) * 2, d = Math.sqrt(1 - y * y), a = i * 2.4; if (r() < 0.26 || (Math.cos(a) * d > 0.5 && y > -0.1)) continue; const v = [Math.cos(a) * d, y, Math.sin(a) * d]; k.ball(34 + r() * 10, ['#4a5058', '#383c44', '#5a5650'][i % 3], v.map((c) => c * 196), { detail: 0, facet: true, squash: [1.35, 1.35, 1.1], rot: [a, y, 0] }); k.ball(18, '#2a2420', v.map((c) => c * 168), { detail: 0, facet: true }); if (i % 3 === 0) k.ball(4, '#ffb05a', v.map((c) => c * 146), { glow: 1.8 }); } k.ball(46, '#ffb05a', [0, 0, 0], { glow: 0.9, detail: 3 }); for (const rot of [FLAT, [0, 0, 0], [0, Math.PI / 2, 0]]) k.ring(66, 4, '#8a7a5a', [0, 0, 0], { rot, sides: 40 }); mast(k, 6, 6, 330, '#6a6050', [0, 0, 0]);
  },
  // 艦の墓場の門：ならんで立つ艦
  drift3(k) {
    k.surf = SURF.dark; ring(9, (c, s, a, i) => { const x = c * 180, z = s * 180, h = 300 + (i % 3) * 50; k.box(40, h, 54, i % 2 ? '#5a666a' : '#444e54', [x, 0, z], { rot: [0, -a, 0], surf: SURF.iron }); k.box(20, 70, 30, '#39424a', [x * 0.9, h * 0.2, z * 0.9], { rot: [0, -a, 0] }); k.tube(0.5, 22, 60, '#5a666a', [x, h / 2 + 28, z], { axis: 'y', sides: 4 }); k.ball(4, '#a8d8ff', [x * 0.86, -40, z * 0.86], { glow: 1.7 }); }); hoop(k, 180, 8, '#39424a', -90, { sides: 9, tube: 4 }); k.box(90, 60, 90, '#6a767a', [0, -60, 0]); k.box(50, 40, 50, '#4a5458', [0, -12, 0]); k.ball(14, '#cfeaff', [0, 30, 0], { glow: 1.5, detail: 2 }); k.greeble(40, [0, -60, 0, 110, 60, 110], 12, ['#6a767a', '#4a5458'], 567);
  },
  // 観測所：長い綱の先の、輪と皿
  drift4(k) {
    mast(k, 5, 5, 460, '#b8b0a0', [0, 0, 0]); hoop(k, 150, 10, '#d8d0c0', 60); hoop(k, 142, 2.4, '#ffb45a', 60, { glow: 1.4 }); ring(4, (c, s, a) => { spoke(k, a, 6, 150, 60, 8, 6, '#8a8478'); k.box(40, 30, 40, '#6a665e', [c * 150, 60, s * 150], { rot: [0, -a, 0] }); k.box(120, 3, 46, '#31405e', [c * 190, 60, s * 190], { rot: [0.4, -a, 0] }); }); k.lathe([[4, 30], [60, 18], [104, -14], [110, -20], [104, -10], [58, 26], [4, 38]], '#d8d0c0', [0, -150, -20], { sides: 32 }); k.tube(1.6, 1.6, 90, '#8a8478', [0, -150, -50], { sides: 6 }); k.ball(6, '#9fe8ff', [0, -150, -96], { glow: 1.7 }); k.ball(34, '#8a8478', [0, 190, 0], { detail: 2 }); k.ball(5, '#ff5a3a', [0, 236, 0], { glow: 1.7 }); k.greeble(36, [0, 190, 0, 60, 50, 60], 12, ['#8a8478', '#d8d0c0'], 571);
  },
  // 針：継ぎ目のない一本の針と、止まった輪
  drift5(k) {
    k.surf = [0.12, 0.2, 0]; k.tube(0.4, 26, 520, '#1c3034', [0, 200, 0], { axis: 'y', sides: 4, facet: true }); k.tube(26, 0.4, 420, '#1c3034', [0, -270, 0], { axis: 'y', sides: 4, facet: true }); for (const [y, R, rot] of [[40, 200, 0.14], [0, 150, -0.2], [-50, 96, 0.3]]) { k.ring(R, 7, '#2c484c', [0, y, 0], { rot: [Math.PI / 2 + rot, rot, 0], sides: 4 + Math.round(R / 24), tube: 4 }); k.ring(R - 9, 1.6, '#8affe8', [0, y, 0], { rot: [Math.PI / 2 + rot, rot, 0], sides: 4 + Math.round(R / 24), glow: 1.7 }); } for (let i = 0; i < 9; i += 1) k.box(3, 20, 54, '#8affe8', [0, -170 + i * 46, 0], { rot: [0, i * 0.35, 0], glow: 1.5 }); ring(4, (c, s) => k.box(18, 60, 18, '#2c484c', [c * 60, -10, s * 60], { rot: [0, 0.78, 0] }));
  },
};
