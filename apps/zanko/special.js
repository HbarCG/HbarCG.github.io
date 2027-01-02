// AFTERGLOW：設計図からしか造れない、特別な船の形。人と星人の作りを混ぜてある。目録は catalog.js、設計図は growth.js。
import { SURF, TAU } from './kit.js';
import { ring, column, bubble, crystal, ROCK, MAGMA, TEAL, FOAM, GLOWSEA, GLASS, DAWN } from './forms.js';

const PORCELAIN = '#f3f5f4', GOLD = '#d9ab4c', JADE = '#8ff0cf', COBALT = '#2354a8', NIGHT = '#26324f', AURORA = '#a98bff', OCHRE = '#edb012', IRON = '#34363c', ANCIENT = '#d8d2c4', SUN = '#ffd98a';

export const SPECIAL_SHIPS = {
  // 白磁の鶴の翼に、光晶の羽根
  aether(k) {
    k.surf = SURF.gloss; k.body([[-10.4, 0.16, 0.14, 0, -0.3], [-7, 1, 0.9, 0, -0.1], [-2, 1.9, 1.6], [2.4, 2.3, 1.8], [5.4, 1.3, 1]], PORCELAIN, { n: 26, power: 2.1 }); k.canopy(0.95, 0.8, 2.8, [0, 1, -2.6], '#7a5cb0');
    k.both((s) => {
      k.wing([s * 1.2, 0.2, 1.2], [s * 5.2, 1.2, 3.4], 4.6, 2.6, PORCELAIN, { thick: 0.44, end: 0.24 }); k.wing([s * 1.2, 0.44, -0.6], [s * 5.1, 1.36, 2.3], 0.4, 0.3, GOLD, { thick: 0.2, end: 0.14, surf: SURF.gold });
      for (let i = 0; i < 4; i += 1) crystal(k, [s * (5.2 + i * 1.1), 1.2 - i * 0.62, 2.6 + i * 1.3], 0.52 - i * 0.05, 4.8 - i * 0.7, 2.8, GLASS[i]);
      k.wing([s * 0.8, -0.5, 3], [s * 3, -2.6, 5.6], 2.4, 0.5, COBALT, { thick: 0.22, end: 0.06 }); k.nozzle(0.7, [s * 1, 0.1, 5.6], '#d8b8ff'); k.gun([s * 2.2, -0.4, -2], 3, '#8a78b0'); k.gun([s * 5.2, 0.8, -1.6], 2.2, '#8a78b0');
    });
    k.ring(2.7, 0.14, DAWN, [0, 0.2, 3.4], { sides: 44, glow: 1.8 }); k.ball(0.5, DAWN, [0, 1.3, 1.6], { glow: 1.8, squash: [0.7, 0.8, 2.6] });
  },
  // 北の海の胴に、水の玉と、八本の腕
  kraken(k) {
    k.surf = SURF.gloss; k.body([[-10, 0.9, 0.7, 0, -0.2], [-8, 3.2, 2.4], [-3, 4.4, 3.4, 0, 0.3], [3, 3.6, 2.8, 0, 0.2], [8, 2, 1.8]], NIGHT, { n: 28 }); k.body([[-9, 2.4, 0.8, 0, -1.6], [-3, 3.8, 1.5, 0, -2], [4, 2.8, 1.2, 0, -1.6]], TEAL, { n: 22 });
    bubble(k, [0, 2.2, -4.6], 2.1, [0.9, 0.9, 1.5]);
    ring(8, (c, s, a, i) => {
      const at = (t, r) => [c * r, s * r * 0.8, 5 + t]; k.wing(at(0, 2.2), at(4.6, 5.6), 1.7, 1.2, i % 2 ? TEAL : NIGHT, { thick: 1, end: 0.6 }); k.wing(at(4.6, 5.6), at(11, 5 - (i % 2) * 1.6), 1.2, 0.5, i % 2 ? NIGHT : TEAL, { thick: 0.6, end: 0.2 }); k.lamp(0.26, i % 2 ? GLOWSEA : AURORA, at(4.4, 6), 2.6); k.lamp(0.2, GLOWSEA, at(11, 5 - (i % 2) * 1.6), 2.6);
    }, TAU / 16);
    k.both((s) => { bubble(k, [s * 4.6, 0, -2], 1.5); k.lamp(0.4, '#ffd23a', [s * 2.7, 0.9, -7.8], 2.6); for (let i = 0; i < 3; i += 1) k.tube(0.42, 0.42, 3.6, FOAM, [s * (3 + i * 0.3), -1.5 + i * 1.1, -6 + i * 0.6], { sides: 10 }); k.nozzle(1.1, [s * 1.2, 0, 8.4], GLOWSEA); k.gun([s * 1.6, -1.8, -9], 3, '#4a8a96', 0.24); });
    k.turret([0, 1.9, 1.6], 0.8, FOAM);
  },
  // 鉄の箱に、岩の柱を束ねた巨砲
  titan(k) {
    k.box(6.4, 5, 15, OCHRE, [0, 0, 1], { nose: [0.7, 0.6], tail: [0.85, 0.85] }); k.box(6.9, 1.1, 13, IRON, [0, -1.8, 1.2], { nose: [0.8, 1], surf: SURF.iron }); k.box(3.2, 1.8, 4.4, IRON, [0, 3, 3.4], { nose: [0.6, 0.5], surf: SURF.iron }); k.canopy(1.6, 0.9, 2.2, [0, 3.5, 1.2]);
    column(k, 0, 0.2, -8, 1.7, 13, ROCK[1]); k.tube(0.9, 0.9, 0.5, MAGMA, [0, 0.2, -14.6], { glow: 2.2, sides: 6 }); for (const z of [-12, -9, -6]) k.ring(1.9, 0.24, OCHRE, [0, 0.2, z], { sides: 6 });
    for (let i = 0; i < 8; i += 1) k.block(0.86, 0.2, 2, i % 2 ? '#1c1d20' : OCHRE, [(i - 3.5) * 0.8, 2.62, -2.6]);
    k.both((s) => {
      k.box(3.2, 4.4, 12, IRON, [s * 5, -0.3, 2], { nose: [0.7, 0.6], surf: SURF.iron }); column(k, s * 5.1, 1, -3, 1.2, 9, ROCK[0]); column(k, s * 7.1, -0.4, 0.6, 1.5, 10, ROCK[2]); column(k, s * 6.6, -2.3, 2, 1.1, 8, ROCK[3]); column(k, s * 5, 2.9, 3.6, 1.1, 6, ROCK[1]);
      k.strip(0.24, 0.4, 9, MAGMA, [s * 3.5, 1, 1], 2.4); k.strip(0.2, 0.3, 6, MAGMA, [s * 6.1, 0.6, 0.8], 2.2); k.nozzle(1.5, [s * 2, 0, 8.8], MAGMA); k.nozzle(1.1, [s * 5.2, -0.3, 8.4], MAGMA); k.gun([s * 5.1, 1, -7.4], 3, '#2c2622', 0.36); k.gun([s * 7.1, -0.4, -4.4], 2.8, '#2c2622', 0.3); k.lamp(0.24, '#ff5a3a', [s * 3.2, 2.2, -5], 3);
    });
    k.turret([0, 4.2, 5], 0.9, IRON); k.greeble(24, [0, -2.4, 2, 8, 0.4, 10], 0.9, [IRON, '#4a4d55', '#6b5a3a'], 511);
  },
  // 帝都より古い船。三対の翼と、光の輪
  seraph(k) {
    k.surf = SURF.gloss; k.body([[-13, 0.1, 0.1], [-9, 0.7, 0.9], [-3, 1.3, 1.8], [3, 1.5, 2], [8, 0.9, 1.2], [11, 0.3, 0.4]], ANCIENT, { n: 20, power: 2 }); k.ball(0.95, SUN, [0, 0.9, -3.4], { glow: 1.9, squash: [0.6, 0.7, 2.4] });
    k.both((s) => {
      for (const [y, x, z, w] of [[2.6, 8.6, 8, 3.4], [0, 11, 4.4, 3.8], [-2.4, 7.4, 8.6, 3]]) { k.wing([s * 1, y * 0.24, 2], [s * x * 0.56, y * 0.8, z * 0.44], w, w * 0.74, ANCIENT, { thick: 0.42, end: 0.26 }); k.wing([s * x * 0.56, y * 0.8, z * 0.44], [s * x, y * 1.5, z], w * 0.74, 0.26, GOLD, { thick: 0.26, end: 0.06, surf: SURF.gold }); k.strip(x * 0.5, 0.07, 0.2, SUN, [s * x * 0.34, y * 0.55 + 0.24, z * 0.3 + 0.6], 2.2, { rot: [0, -s * 0.2, s * y * 0.13] }); }
      k.nozzle(0.62, [s * 0.95, 0, 8.6], SUN); k.gun([s * 1.5, -0.8, -5], 2.8, '#a08a5a'); k.lamp(0.2, SUN, [s * 11, 0, 4.4], 3);
    });
    k.ring(4.4, 0.16, SUN, [0, 0, 6.4], { sides: 60, glow: 2 }); k.ring(5, 0.24, GOLD, [0, 0, 6.4], { sides: 60, surf: SURF.gold }); k.nozzle(0.8, [0, 0, 11], JADE); k.turret([0, -2, 2], 0.6, GOLD);
  },
};
