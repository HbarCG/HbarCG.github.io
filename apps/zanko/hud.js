// 残光航路：飛んでいるあいだの計器。標的の枠・照準・目印・体力を、3Dの上に重ねた1枚の絵に描く。
import * as THREE from './three.module.min.js';

const INK = '#efe7d6', AMBER = '#f0b95a', RED = '#ff6a48', ICE = '#a9d8ff', GREEN = '#a9f0b0';
const v = new THREE.Vector3();
let canvas, c, W = 0, H = 0, ratio = 1;

export function setup(element) { canvas = element; c = canvas.getContext('2d'); }
export function resize(w, h) { W = w; H = h; ratio = Math.min(2, devicePixelRatio || 1); canvas.width = w * ratio; canvas.height = h * ratio; }
export const clear = () => c.clearRect(0, 0, canvas.width, canvas.height);
const meters = (d) => (d >= 1000 ? `${(d / 1000).toFixed(1)}km` : `${Math.round(d / 10) * 10}m`);

function text(s, x, y, { color = INK, size = 11, align = 'center', weight = 600, alpha = 1 } = {}) {
  c.globalAlpha = alpha; c.font = `${weight} ${size}px "Hiragino Sans","Noto Sans JP","Yu Gothic",system-ui,sans-serif`; c.textAlign = align; c.lineWidth = 3; c.strokeStyle = 'rgba(8,7,10,.75)'; c.strokeText(s, x, y); c.fillStyle = color; c.fillText(s, x, y); c.globalAlpha = 1;
}
function corners(x, y, r, color, width = 1.6) { const k = r * 0.42; c.strokeStyle = color; c.lineWidth = width; c.beginPath(); for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(x + sx * r, y + sy * (r - k)); c.lineTo(x + sx * r, y + sy * r); c.lineTo(x + sx * (r - k), y + sy * r); } c.stroke(); }
function bar(x, y, w, rate, color, h = 3) { c.fillStyle = 'rgba(10,9,12,.65)'; c.fillRect(x - 1, y - 1, w + 2, h + 2); c.fillStyle = color; c.fillRect(x, y, w * Math.max(0, Math.min(1, rate)), h); }
function arc(x, y, r, from, to, rate, color, width) { c.lineWidth = width; c.lineCap = 'butt'; c.strokeStyle = 'rgba(239,231,214,.16)'; c.beginPath(); c.arc(x, y, r, from, to, to < from); c.stroke(); if (rate <= 0) return; c.strokeStyle = color; c.beginPath(); c.arc(x, y, r, from, from + (to - from) * Math.min(1, rate), to < from); c.stroke(); }

// marks は [{ pos, label, color, radius }]。いまの目的地や依頼の標的
export function draw(world, marks, { pointer, hits, dt, sides }) {
  c.setTransform(ratio, 0, 0, ratio, 0, 0); c.clearRect(0, 0, W, H);
  const p = world.player; if (!p || p.dead || world.view !== 'chase') return;
  const cx = W / 2, cy = H / 2;
  const place = (at) => { world.project(at, v); return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, behind: v.behind }; };
  const pxOf = (r, d) => (r / Math.max(1, d)) * (H / 2) / Math.tan((world.camera.fov * Math.PI) / 360);
  const written = [];
  // 画面の外にあるものは、ふちに矢印で示す
  const edge = (s, color, label, size = 7) => {
    let dx = s.x - cx, dy = s.y - cy; if (s.behind) { dx = -dx; dy = -dy; } const a = Math.atan2(dy, dx), rx = W / 2 - 30, ry = H / 2 - sides; const k = Math.min(rx / Math.abs(Math.cos(a) || 1e-6), ry / Math.abs(Math.sin(a) || 1e-6)), x = cx + Math.cos(a) * k, y = cy + Math.sin(a) * k;
    c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = color; c.beginPath(); c.moveTo(size, 0); c.lineTo(-size * 0.7, -size * 0.75); c.lineTo(-size * 0.25, 0); c.lineTo(-size * 0.7, size * 0.75); c.fill(); c.restore();
    if (!label) return;
    // 同じ向きの目印が重なるときは、字を上か下へずらす
    const tx = Math.min(W - 50, Math.max(50, x)), step = y > cy ? -14 : 14; let ty = y + (y > cy ? -12 : 20);
    while (written.some((o) => Math.abs(o.x - tx) < 100 && Math.abs(o.y - ty) < 13)) ty += step;
    written.push({ x: tx, y: ty }); text(label, tx, ty, { color, size: 10 });
  };
  const inside = (s, m = 24) => !s.behind && s.x > m && s.x < W - m && s.y > m && s.y < H - m;

  const named = new Set();
  for (const m of marks) {
    const at = m.pos.pos || m.pos, d = at.distanceTo(p.pos), s = place(at);
    if (m.craft) named.add(m.craft);
    if (!inside(s)) { edge(s, m.color || AMBER, `${m.label} ${meters(d)}`, 8); continue; }
    if (m.craft) continue;
    c.strokeStyle = m.color || AMBER; c.lineWidth = 1.6; c.beginPath(); c.moveTo(s.x, s.y - 8); c.lineTo(s.x + 8, s.y); c.lineTo(s.x, s.y + 8); c.lineTo(s.x - 8, s.y); c.closePath(); c.stroke();
    text(m.label, s.x, s.y - 15, { color: m.color || AMBER, size: 12 }); text(meters(d), s.x, s.y + 22, { color: INK, size: 10, alpha: 0.85 });
  }

  for (const craft of world.crafts) {
    if (craft === p || craft.dead || craft.hidden) continue;
    const d = craft.pos.distanceTo(p.pos); if (d > 3200 && !named.has(craft)) continue;
    const foe = world.foe('you', craft.side) && !craft.safe, aimed = craft === world.target, goal = named.has(craft);
    const s = place(craft.pos), color = foe ? RED : craft.side === 'civil' ? 'rgba(239,231,214,.7)' : GREEN;
    if (!inside(s, 10)) { if (foe && !craft.asleep && d < 1900 && !goal) edge(s, aimed ? AMBER : RED, '', aimed ? 9 : 6); continue; }
    const r = craft.capital && !craft.fixed ? 16 : Math.max(9, Math.min(60, pxOf(craft.radius * 1.15, d)));
    if (foe) {
      if (aimed) {
        corners(s.x, s.y, r + 5, AMBER, 2);
        text(craft.name, s.x, s.y - r - 20, { color: INK, size: 12 }); text(craft.proof ? '防壁に守られている' : meters(d), s.x, s.y + r + 22, { size: 10, alpha: 0.9 });
        const w = Math.max(46, r * 1.7); bar(s.x - w / 2, s.y - r - 15, w, craft.maxSh ? craft.sh / craft.maxSh : 0, ICE, 2); bar(s.x - w / 2, s.y - r - 10, w, craft.hpRate, RED, 3);
        if (d < 1100 + craft.radius && !craft.proof) { const l = place(world.lead(p.pos, craft, p.gun.speed)); const lock = world.focus?.craft === craft && world.focus.near; c.strokeStyle = lock ? '#fff' : AMBER; c.fillStyle = c.strokeStyle; c.lineWidth = lock ? 2.4 : 1.5; c.beginPath(); c.arc(l.x, l.y, lock ? 9 : 7, 0, 7); c.stroke(); c.beginPath(); c.arc(l.x, l.y, 1.8, 0, 7); c.fill(); c.globalAlpha = 0.35; c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(l.x, l.y); c.stroke(); c.globalAlpha = 1; }
      } else { corners(s.x, s.y, r, goal ? AMBER : color, 1.3); if (d < 1300) { bar(s.x - 13, s.y - r - 7, 26, (craft.sh + craft.hp) / (craft.maxSh + craft.maxHp), color, 2); } if (goal) text(craft.name, s.x, s.y - r - 12, { color: AMBER, size: 11 }); }
    } else { c.fillStyle = color; c.beginPath(); c.arc(s.x, s.y - r - 4, 2, 0, 7); c.fill(); if (d < 900 || craft.mate || goal) text(craft.name, s.x, s.y - r - 10, { color, size: 10, alpha: 0.85 }); if (craft.mate) bar(s.x - 12, s.y - r - 7, 24, craft.hpRate, color, 2); }
  }

  // 照準。船首のむく先と、まわりの弧：左が防壁、右が船体、下が加速の残り
  const nose = place(v.copy(p.fwd).multiplyScalar(700).add(p.pos).clone());
  if (!world.cruise) {
    c.strokeStyle = INK; c.globalAlpha = 0.9; c.lineWidth = 1.5; c.beginPath(); for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { c.moveTo(nose.x + Math.cos(a) * 6, nose.y + Math.sin(a) * 6); c.lineTo(nose.x + Math.cos(a) * 13, nose.y + Math.sin(a) * 13); } c.stroke(); c.globalAlpha = 1;
    if (pointer) { const r = Math.min(W, H) * 0.42, x = cx + pointer.x * r, y = cy - pointer.y * r; c.strokeStyle = 'rgba(239,231,214,.55)'; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, 5, 0, 7); c.stroke(); c.globalAlpha = 0.25; c.beginPath(); c.moveTo(nose.x, nose.y); c.lineTo(x, y); c.stroke(); c.globalAlpha = 1; }
  }
  const R = Math.min(118, Math.min(W, H) * 0.27), gy = cy, deg = Math.PI / 180;
  const shield = p.maxSh ? p.sh / p.maxSh : 0;
  arc(cx, gy, R, 128 * deg, 232 * deg, shield, shield > 0.25 ? ICE : '#ff9d7a', 4);
  arc(cx, gy, R, 52 * deg, -52 * deg, p.hpRate, p.hpRate > 0.5 ? INK : p.hpRate > 0.25 ? AMBER : RED, 4);
  arc(cx, gy, R, 112 * deg, 68 * deg, p.fuel, p.spent ? RED : AMBER, 3);
  text(`${Math.round(p.sh)}`, cx - R * 0.66 - 8, gy + R * 0.86 + 4, { color: ICE, size: 11, align: 'right' }); text(`${Math.ceil(p.hp)}`, cx + R * 0.66 + 8, gy + R * 0.86 + 4, { size: 11, align: 'left' });
  text(`${Math.round(p.vel.length())}`, cx, gy + R + 20, { size: 13 }); if (p.stats.launcher?.dmg) text(`弾 ${p.missiles}`, cx, gy + R + 35, { size: 10, color: p.missiles ? AMBER : 'rgba(239,231,214,.5)' });

  // 攻撃を受けた向き
  for (const h of hits) { h.age += dt; const s = place(h.from); let dx = s.x - cx, dy = s.y - cy; if (s.behind) { dx = -dx; dy = -dy; } const a = Math.atan2(dy, dx); c.globalAlpha = Math.max(0, 1 - h.age / 0.9); c.strokeStyle = h.shield ? ICE : RED; c.lineWidth = 6; c.beginPath(); c.arc(cx, cy, R + 16, a - 0.22, a + 0.22); c.stroke(); c.globalAlpha = 1; }
}
