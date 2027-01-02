// AFTERGLOW：飛んでいるあいだの計器。照準のまわりの目盛り・標的の枠・立体の探知盤・行き先の印を、3Dの上に重ねた1枚の絵に描く。
import * as THREE from './three.module.min.js';

export const INK = '#e4f4ff', CYAN = '#6fd3ff', AMBER = '#ffb45e', RED = '#ff6a5e', GREEN = '#74f7c0', PALE = 'rgba(190,222,245,.8)';
const DIM = 'rgba(120,190,240,.2)', FONT = '"DIN Alternate","Bahnschrift","Roboto Condensed","Hiragino Sans","Noto Sans JP","Yu Gothic",system-ui,sans-serif';
const v = new THREE.Vector3(), q = new THREE.Quaternion();
let canvas, c, W = 0, H = 0, ratio = 1;

export function setup(element) { canvas = element; c = canvas.getContext('2d'); }
export function resize(w, h) { W = w; H = h; ratio = Math.min(2, devicePixelRatio || 1); canvas.width = w * ratio; canvas.height = h * ratio; }
export const clear = () => c.clearRect(0, 0, canvas.width, canvas.height);
const meters = (d) => (d >= 1000 ? `${(d / 1000).toFixed(1)}km` : `${Math.round(d / 10) * 10}m`);

function text(s, x, y, { color = INK, size = 11, align = 'center', weight = 600, alpha = 1 } = {}) {
  c.globalAlpha = alpha; c.font = `${weight} ${size}px ${FONT}`; c.textAlign = align; c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = 'rgba(2,8,16,.8)'; c.strokeText(s, x, y); c.fillStyle = color; c.fillText(s, x, y); c.globalAlpha = 1;
}
const path = (points, close = true) => { c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); };
// 標的の枠：六角形の、左右だけを描く
function hex(x, y, r, color, width = 1.5, open = true) {
  const w = r * 0.56; c.strokeStyle = color; c.lineWidth = width;
  if (!open) { path([[x - r, y], [x - w, y - r], [x + w, y - r], [x + r, y], [x + w, y + r], [x - w, y + r]]); c.stroke(); return; }
  for (const s of [-1, 1]) { path([[x + s * w * 0.55, y - r], [x + s * w, y - r], [x + s * r, y], [x + s * w, y + r], [x + s * w * 0.55, y + r]], false); c.stroke(); }
}
function bar(x, y, w, rate, color, h = 3) { c.fillStyle = 'rgba(4,14,26,.75)'; c.fillRect(x - 1, y - 1, w + 2, h + 2); c.fillStyle = color; c.fillRect(x, y, w * Math.max(0, Math.min(1, rate)), h); }
// 目盛りに分けた弧の計器
function gauge(x, y, r, from, to, rate, color, { cells = 24, long = 7, width = 2.2 } = {}) {
  const on = Math.ceil(Math.max(0, Math.min(1, rate)) * cells - 0.001);
  for (const lit of [false, true]) {
    c.beginPath(); c.strokeStyle = lit ? color : DIM; c.lineWidth = width;
    for (let i = 0; i < cells; i += 1) { if ((i < on) !== lit) continue; const a = from + ((to - from) * (i + 0.5)) / cells, s = Math.sin(a), k = Math.cos(a); c.moveTo(x + k * r, y + s * r); c.lineTo(x + k * (r + long), y + s * (r + long)); }
    c.stroke();
  }
}
function line(x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }

// 立体の探知盤。円盤が自分の水平面で、棒の長さが上下の高さ
function radar(world, marks, x, y, r) {
  const p = world.player, range = 2400, flat = 0.46;
  c.save(); c.translate(x, y);
  const shade = c.createRadialGradient(0, 0, 0, 0, 0, r); shade.addColorStop(0, 'rgba(30,110,170,.34)'); shade.addColorStop(1, 'rgba(6,24,44,.5)');
  c.save(); c.scale(1, flat); c.fillStyle = shade; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.restore();
  for (const [k, a] of [[1, 0.75], [0.66, 0.3], [0.33, 0.3]]) { c.globalAlpha = a; c.strokeStyle = CYAN; c.lineWidth = k === 1 ? 1.3 : 0.8; c.beginPath(); c.ellipse(0, 0, r * k, r * k * flat, 0, 0, 7); c.stroke(); }
  c.globalAlpha = 0.22; line(-r, 0, r, 0); line(0, -r * flat, 0, r * flat); path([[0, 0], [-r * 0.62, -r * flat * 0.79], [r * 0.62, -r * flat * 0.79]]); c.fillStyle = CYAN; c.globalAlpha = 0.1; c.fill(); c.globalAlpha = 1;
  c.fillStyle = INK; path([[0, -5], [3.6, 3.4], [0, 1.6], [-3.6, 3.4]]); c.fill();
  q.copy(p.q).invert();
  const blip = (at, color, size, always) => {
    v.copy(at).sub(p.pos).applyQuaternion(q); const far = v.length(); if (far > range && !always) return; const k = Math.min(1, far / range) ** 0.7 / (far || 1) * r;
    const bx = v.x * k, by = v.z * k * flat, lift = -v.y * k * 0.72; c.strokeStyle = c.fillStyle = color; c.globalAlpha = 0.5; c.lineWidth = 1; line(bx, by, bx, by + lift); c.globalAlpha = far > range ? 0.55 : 1; c.beginPath(); c.arc(bx, by + lift, size, 0, 7); c.fill(); c.globalAlpha = 1;
  };
  for (const m of marks) if (!m.craft) blip(m.pos.pos || m.pos, m.color || AMBER, 2.2, true);
  for (const o of world.crafts) { if (o === p || o.dead || o.hidden) continue; const foe = world.foe('you', o.side) && !o.safe; blip(o.pos, o === world.target ? AMBER : foe ? RED : stranger(world, o) ? PALE : GREEN, o.capital && !o.fixed ? 4 : o.wasp ? 1.5 : 2.4, false); }
  c.restore();
}

// 敵でも味方でもない船（民間の船と、まだ親しくない星人）
const stranger = (world, c) => c.side === 'civil' || (c.people && !world.pals.has(c.people));

// marks は [{ pos, label, color, radius }]。いまの目的地や依頼の標的
export function draw(world, marks, { pointer, hits, dt, sides, touch }) {
  c.setTransform(ratio, 0, 0, ratio, 0, 0); c.clearRect(0, 0, W, H);
  const p = world.player; if (!p || p.dead || world.view !== 'chase') return;
  const cx = W / 2, cy = H / 2;
  const place = (at) => { world.project(at, v); return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, behind: v.behind }; };
  const pxOf = (r, d) => (r / Math.max(1, d)) * (H / 2) / Math.tan((world.camera.fov * Math.PI) / 360);
  const written = [];
  // 画面の外にあるものは、ふちに矢印で示す
  const edge = (s, color, label, size = 7) => {
    let dx = s.x - cx, dy = s.y - cy; if (s.behind) { dx = -dx; dy = -dy; } const a = Math.atan2(dy, dx), rx = W / 2 - 30, ry = H / 2 - sides; const k = Math.min(rx / Math.abs(Math.cos(a) || 1e-6), ry / Math.abs(Math.sin(a) || 1e-6)); let x = cx + Math.cos(a) * k; const y = cy + Math.sin(a) * k;
    if (!touch && x < 290 && y > H - 130) x = 290;            // 左下の探知盤をよける
    c.save(); c.translate(x, y); c.rotate(a); c.strokeStyle = color; c.lineWidth = 2; path([[-size * 0.6, -size * 0.9], [size * 0.5, 0], [-size * 0.6, size * 0.9]], false); c.stroke(); c.restore();
    if (!label) return;
    // 同じ向きの目印が重なるときは、字を上か下へずらす
    const half = label.length * 3.2 + 6, tx = Math.min(W - half, Math.max(half, x)), step = y > cy ? -14 : 14; let ty = y + (y > cy ? -13 : 21);
    while (written.some((o) => Math.abs(o.x - tx) < 120 && Math.abs(o.y - ty) < 13)) ty += step;
    written.push({ x: tx, y: ty }); text(label, tx, ty, { color, size: 10.5 });
  };
  const inside = (s, m = 24) => !s.behind && s.x > m && s.x < W - m && s.y > m && s.y < H - m;

  const named = new Set();
  for (const m of marks) {
    const at = m.pos.pos || m.pos, d = at.distanceTo(p.pos), s = place(at), color = m.color || AMBER;
    if (m.craft) named.add(m.craft);
    if (!inside(s)) { if (!m.quiet) edge(s, color, m.label, 8); continue; }
    if (m.craft) continue;
    // 行き先：ひし形から線を引き、その先に名前と距離
    c.strokeStyle = color; c.lineWidth = 1.5; path([[s.x, s.y - 7], [s.x + 7, s.y], [s.x, s.y + 7], [s.x - 7, s.y]]); c.stroke(); c.fillStyle = color; c.fillRect(s.x - 1.2, s.y - 1.2, 2.4, 2.4);
    const side = s.x > W - 130 ? -1 : 1, lx = s.x + side * 22, ly = s.y - 22; c.globalAlpha = 0.65; c.lineWidth = 1; path([[s.x + side * 6, s.y - 6], [lx, ly], [lx + side * 54, ly]], false); c.stroke(); c.globalAlpha = 1;
    text(m.label, lx + side * 2, ly - 5, { color, size: 12, align: side > 0 ? 'left' : 'right' }); text(meters(d), lx + side * 2, ly + 13, { size: 11, align: side > 0 ? 'left' : 'right', alpha: 0.9 });
  }

  for (const craft of world.crafts) {
    if (craft === p || craft.dead || craft.hidden) continue;
    const d = craft.pos.distanceTo(p.pos); if (d > 3200 && !named.has(craft)) continue;
    const foe = world.foe('you', craft.side) && !craft.safe, aimed = craft === world.target, goal = named.has(craft);
    const s = place(craft.pos), color = foe ? RED : stranger(world, craft) ? PALE : GREEN;
    if (!inside(s, 10)) { if (foe && !craft.asleep && d < 1900 && !goal) edge(s, aimed ? AMBER : RED, '', aimed ? 9 : 6); continue; }
    const r = craft.capital && !craft.fixed ? 18 : Math.max(10, Math.min(64, pxOf(craft.radius * 1.2, d)));
    if (foe) {
      if (aimed) {
        hex(s.x, s.y, r + 7, AMBER, 2); text(craft.name, s.x, s.y - r - 25, { size: 12.5 }); text(craft.proof ? '防壁に守られている' : meters(d), s.x, s.y + r + 24, { size: 11, alpha: 0.9 });
        const w = Math.max(54, r * 1.7); bar(s.x - w / 2, s.y - r - 19, w, craft.maxSh ? craft.sh / craft.maxSh : 0, CYAN, 2.5); bar(s.x - w / 2, s.y - r - 14, w, craft.hpRate, RED, 3.5);
        if (d < 1100 + craft.radius && !craft.proof) {
          // 弾が届くころの位置。船首を重ねると、色が変わる
          const l = place(world.lead(p.pos, craft, p.gun.speed)), lock = world.focus?.craft === craft && world.focus.near; c.strokeStyle = c.fillStyle = lock ? GREEN : AMBER; c.lineWidth = lock ? 2.4 : 1.5; c.beginPath(); c.arc(l.x, l.y, lock ? 9 : 7, 0, 7); c.stroke(); c.beginPath(); c.arc(l.x, l.y, 1.8, 0, 7); c.fill();
          if (lock) for (let i = 0; i < 4; i += 1) { const a = world.time * 2 + (i * Math.PI) / 2; line(l.x + Math.cos(a) * 12, l.y + Math.sin(a) * 12, l.x + Math.cos(a) * 17, l.y + Math.sin(a) * 17); }
          c.globalAlpha = 0.35; line(s.x, s.y, l.x, l.y); c.globalAlpha = 1;
        }
      } else { hex(s.x, s.y, r, goal ? AMBER : color, 1.3); if (d < 1300) { bar(s.x - 14, s.y - r - 8, 28, (craft.sh + craft.hp) / (craft.maxSh + craft.maxHp), color, 2); } if (goal) text(craft.name, s.x, s.y - r - 13, { color: AMBER, size: 11 }); }
    } else if (aimed && craft.people) {
      // まだ敵ではない星人の船
      hex(s.x, s.y, r + 7, color, 2); text(craft.name, s.x, s.y - r - 16, { size: 12.5, color }); text(meters(d), s.x, s.y + r + 24, { size: 11, alpha: 0.9 });
    } else if (craft.wasp) { c.fillStyle = color; c.fillRect(s.x - 1.5, s.y - r - 5, 3, 3); } else { c.strokeStyle = color; c.lineWidth = 1.4; path([[s.x - 5, s.y - r - 9], [s.x, s.y - r - 4], [s.x + 5, s.y - r - 9]], false); c.stroke(); if (d < 900 || craft.mate || goal) text(craft.name, s.x, s.y - r - 15, { color, size: 10.5, alpha: 0.9 }); if (craft.mate) bar(s.x - 12, s.y - r - 12, 24, craft.hpRate, color, 2); }
  }

  // 照準：船首のむく先。まわりの目盛りは、左が防壁、右が船体、下が加速の残り
  const nose = place(world.aimPoint(p).clone()), deg = Math.PI / 180;
  const away = world.glancing, bare = away && !world.hostiles(1500).length;   // 見回しているあいだは照準を消し、平和なら計器も消す
  if (!world.cruise && !away) {
    c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); for (const a of [90, 210, 330]) { const k = Math.cos(a * deg), s = Math.sin(a * deg); c.moveTo(nose.x + k * 6, nose.y + s * 6); c.lineTo(nose.x + k * 15, nose.y + s * 15); } c.stroke(); c.fillStyle = INK; c.beginPath(); c.arc(nose.x, nose.y, 1.4, 0, 7); c.fill();
    if (pointer) { const r = Math.min(W, H) * 0.42, x = cx + pointer.x * r, y = cy - pointer.y * r; c.strokeStyle = CYAN; c.globalAlpha = 0.7; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, 5, 0, 7); c.stroke(); c.globalAlpha = 0.25; line(nose.x, nose.y, x, y); c.globalAlpha = 1; }
  }
  const R = Math.min(126, Math.min(W, H) * 0.29), shield = p.maxSh ? p.sh / p.maxSh : 0, hull = p.hpRate > 0.5 ? INK : p.hpRate > 0.25 ? AMBER : RED;
  if (!bare) {
  gauge(cx, cy, R, 142 * deg, 218 * deg, shield, shield > 0.25 ? CYAN : RED); gauge(cx, cy, R, 38 * deg, -38 * deg, p.hpRate, hull); gauge(cx, cy, R, 106 * deg, 74 * deg, p.fuel, p.spent ? RED : AMBER, { cells: 16, long: 5 });
  c.strokeStyle = CYAN; c.globalAlpha = 0.35; c.lineWidth = 1; for (const [a, b] of [[140, 220], [-40, 40]]) { c.beginPath(); c.arc(cx, cy, R + 12, a * deg, b * deg); c.stroke(); } c.globalAlpha = 1;
  const gx = R * 0.8 + 12, gy = cy + R * 0.66 + 14;
  text(`${Math.round(p.sh)}`, cx - gx, gy, { color: CYAN, size: 15 }); text(`${Math.ceil(p.hp)}`, cx + gx, gy, { color: hull, size: 15 });
  if (p.stats.launcher?.dmg && !touch) text(`MSL ${p.missiles}`, cx, cy + R + 26, { size: 11, color: p.missiles ? AMBER : PALE });
  }

  // 強い一撃の予告：縮む赤い輪。かわした直後は、主砲が強い印
  if (world.charge) { const k = Math.max(0, world.charge.t / 1.05), s = place(world.charge.by.pos); c.strokeStyle = RED; c.lineWidth = 3; c.globalAlpha = 0.95 - k * 0.4; c.beginPath(); c.arc(cx, cy, 24 + k * R, 0, 7); c.stroke(); c.globalAlpha = 1; if (!inside(s)) edge(s, RED, 'EVADE', 10); text('EVADE', cx, cy - R - 20, { color: RED, size: 16 }); } else if (p.over > 0) { text(p.over > 2.8 ? 'PERFECT' : 'OVERDRIVE', cx, cy - R - 20, { color: AMBER, size: 15 }); c.strokeStyle = AMBER; c.lineWidth = 3; c.beginPath(); if (!away) c.arc(nose.x, nose.y, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.over / 4); c.stroke(); }

  // 攻撃を受けた向き
  for (const h of hits) { h.age += dt; const s = place(h.from); let dx = s.x - cx, dy = s.y - cy; if (s.behind) { dx = -dx; dy = -dy; } const a = Math.atan2(dy, dx); c.globalAlpha = Math.max(0, 1 - h.age / 0.9); c.strokeStyle = h.shield ? CYAN : RED; c.lineWidth = 6; c.beginPath(); c.arc(cx, cy, R + 21, a - 0.2, a + 0.2); c.stroke(); c.globalAlpha = 1; }

  // 探知盤：PCは左下、スマホは右上の所持金の下
  if (touch) radar(world, marks, W - 62, H > W ? 112 : 104, 46); else radar(world, marks, 112, H - 66, 92);
}
