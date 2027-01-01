// 無音潜航：平面に描く表示（海図・小さな海図・方位の帯・ソナーの記録・艦の損傷図・画面上の目印）。
import { ZONES, RULES, TORPEDOES } from './data.js';
import { wrap, bearingTo, flat, hearing, trackError, intercept, clamp, waterLimit, watchers, fate, broken, mendable } from './engine.js';
import { project } from './view.js';
import { pathOf } from './icons.js';
import { surfaceProject, shipHigh } from './surface.js';

const FONT = '"Hiragino Sans", "Noto Sans JP", "Yu Gothic", system-ui, sans-serif';
export const COLORS = { me: '#f4fbfa', ally: '#62c4ff', foe: '#ff6b57', warn: '#ffb648', calm: '#8fd6cf', dim: 'rgba(190, 225, 225, .55)' };
export const GOAL = '#ffd873';
// 海域の色：味方が青、敵が赤、取り合っているあいだは黄
const toneOf = (area) => (area.contested ? COLORS.warn : area.holder === 0 ? COLORS.ally : area.holder === 1 ? COLORS.foe : '#d6efec');
// 両軍の戦艦の [軍, 場所]。味方はいまの場所、敵は知らされた場所
const flagsOf = ({ mode }) => (mode && mode.seen ? mode.flags.map((ship, team) => [team, team ? mode.seen[1] : ship]) : []);
// 敵があとどれくらいで沈むか（目安）
export const fateText = (sub) => { const { soon, hits } = fate(sub); return soon ? 'まもなく沈む' : `あと約${hits}発`; };
export const degrees = (angle) => String((Math.round((angle * 180) / Math.PI) + 360) % 360).padStart(3, '0');
export const range = (m) => (m < 1000 ? `${Math.round(m / 50) * 50}m` : `${(m / 1000).toFixed(1)}km`);
// 目の印。こちらに気づいている敵に付ける。赤は正確につかまれている、黄色は気づかれかけている
const EYE = new Path2D('M2 12c5-8 15-8 20 0-5 8-15 8-20 0z');
const WATCH = { true: '#ff5a42', false: '#ffc44d' };
function eye(c, x, y, size, sure) {
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  c.fillStyle = WATCH[sure]; c.fill(EYE);
  c.strokeStyle = 'rgba(2, 18, 24, .85)'; c.lineWidth = 2; c.stroke(EYE);
  c.fillStyle = '#06222b'; c.beginPath(); c.arc(12, 12, 4, 0, 7); c.fill();
  c.restore();
}
// 気づいている敵の方角。こちらがまだ見つけていない敵は、30°きざみの大まかな方角だけにする
export function watchBearing(me, sub) {
  const track = me.tracks.get(sub.id);
  return track ? track.bearing : Math.round(bearingTo(me, sub) / (Math.PI / 6)) * (Math.PI / 6);
}
const watchOf = (battle, me) => new Map((me.dead ? [] : watchers(battle, me)).map((one) => [one.sub.id, one]));
// 照準がまとまるにつれて、相手のことがわかってくる
export const nameOf = (track) => (track.q > 0.6 ? track.target.spec.name : track.target.ship ? (track.q > 0.38 ? '水上艦' : '不明音') : track.q > 0.38 ? (track.target.spec.battery ? '通常動力艦' : '原子力艦') : '不明音');

// 画面の細かさに合わせて canvas の大きさをそろえる
export function fit(canvas) {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
  const c = canvas.getContext('2d');
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { c, w, h };
}

// ─────────────────────────────── 海図

let sheet = null;
export function drawSheet(ocean, light) { sheet = terrain(ocean, light ? 560 : 900); }

// 通信対戦のあとの答え合わせ：2人がたどった道と、沈んだ場所
export function drawWakes(canvas, ocean, { paths, lost }) {
  const c = canvas.getContext('2d');
  const size = canvas.width;
  const half = RULES.half + 100;
  const ground = terrain(ocean, 260);
  const cut = (260 * (ocean.reach - half)) / (ocean.reach * 2);
  c.drawImage(ground, cut, cut, 260 - cut * 2, 260 - cut * 2, 0, 0, size, size);
  const at = (v) => ((v + half) / (half * 2)) * size;
  c.strokeStyle = 'rgba(255, 255, 255, .5)'; c.lineWidth = 2;
  c.beginPath(); c.arc(at(0), at(0), (RULES.zoneRadius / (half * 2)) * size, 0, 7); c.stroke();
  c.lineWidth = 4;
  for (const [x, z, team] of lost) { const [a, b] = [at(x), at(z)]; c.strokeStyle = team ? COLORS.foe : COLORS.ally; c.globalAlpha = 0.75; c.beginPath(); c.moveTo(a - 7, b - 7); c.lineTo(a + 7, b + 7); c.moveTo(a + 7, b - 7); c.lineTo(a - 7, b + 7); c.stroke(); }
  c.globalAlpha = 1; c.lineCap = c.lineJoin = 'round';
  paths.forEach((path, team) => {
    if (path.length < 4) return;
    for (const [color, width] of [['rgba(2, 18, 24, .7)', 9], [team ? COLORS.foe : COLORS.ally, 5]]) {
      c.strokeStyle = color; c.lineWidth = width;
      c.beginPath(); for (let i = 0; i < path.length; i += 2) c.lineTo(at(path[i]), at(path[i + 1])); c.stroke();
    }
    c.fillStyle = '#fff'; c.beginPath(); c.arc(at(path[0]), at(path[1]), 6, 0, 7); c.fill();
    const n = path.length;
    boat(c, at(path[n - 2]), at(path[n - 1]), Math.atan2(path[n - 2] - path[n - 4], path[n - 3] - path[n - 1]), 15, team ? COLORS.foe : COLORS.ally, true);
  });
}

// 海底の地形を真上から見た絵
export function terrain(ocean, size) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = size;
  sheet.reach = ocean.reach;
  const c = sheet.getContext('2d');
  const image = c.createImageData(size, size);
  const step = (ocean.reach * 2) / size;
  const depth = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) depth[y * size + x] = ocean.floor(x * step - ocean.reach, y * step - ocean.reach);
  const shallow = [118, 154, 138];
  const middle = [26, 82, 96];
  const deep = [7, 28, 44];
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const k = y * size + x;
    const d = depth[k];
    const right = depth[k + (x < size - 1 ? 1 : 0)];
    const below = depth[k + (y < size - 1 ? size : 0)];
    const t = clamp(d / (ocean.deepest > 900 ? 1150 : 560), 0, 1);
    const [a, b, m] = t < 0.35 ? [shallow, middle, t / 0.35] : [middle, deep, (t - 0.35) / 0.65];
    let light = 1 + clamp((d - right + d - below) / step * 0.35, -0.35, 0.35);
    for (const line of [50, 100]) if (Math.floor(d / line) !== Math.floor(right / line) || Math.floor(d / line) !== Math.floor(below / line)) light *= 1.16;
    if (d < 0) {   // 陸
      const high = clamp(-d / 260, 0, 1);
      const shade = 1 + clamp((d - right + d - below) / step * 0.28, -0.3, 0.3);
      for (let i = 0; i < 3; i += 1) image.data[k * 4 + i] = ([188, 172, 128][i] + ([104, 98, 82][i] - [188, 172, 128][i]) * high) * shade;
      image.data[k * 4 + 3] = 255;
      continue;
    }
    for (let i = 0; i < 3; i += 1) image.data[k * 4 + i] = (a[i] + (b[i] - a[i]) * m) * light;
    image.data[k * 4 + 3] = 255;
  }
  c.putImageData(image, 0, 0);
  return sheet;
}

function boat(c, x, y, heading, size, color, solid) {
  c.save();
  c.translate(x, y);
  c.rotate(heading);
  c.beginPath();
  c.moveTo(0, -size);
  c.quadraticCurveTo(size * 0.55, -size * 0.3, size * 0.42, size * 0.8);
  c.lineTo(-size * 0.42, size * 0.8);
  c.quadraticCurveTo(-size * 0.55, -size * 0.3, 0, -size);
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineWidth = 1.6;
  if (solid) c.fill(); else c.stroke();
  c.restore();
}

// 物語の作戦：目的地・報告された敵の位置・基地・機雷・ミサイル
function drawGoal(c, battle, me, X, Y, scale, px, blink) {
  const { goal } = battle;
  for (const base of battle.bases) {
    const x = X(base.x); const y = Y(base.z); const s = 8 * px;
    c.fillStyle = base.hp > 0 ? COLORS.foe : '#6b5a55';
    c.strokeStyle = '#2a0f0a'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(x, y - s * 1.3); c.lineTo(x + s, y + s * 0.8); c.lineTo(x - s, y + s * 0.8); c.closePath(); c.fill(); c.stroke();
    if (goal.kind === 'strike') { c.setLineDash([4, 4]); c.strokeStyle = COLORS.foe; c.beginPath(); c.moveTo(X(goal.x), Y(goal.z)); c.lineTo(x, y); c.stroke(); c.setLineDash([]); }
  }
  c.fillStyle = COLORS.warn;
  for (const mine of battle.mines) if (mine.known) { const x = X(mine.x); const y = Y(mine.z); c.beginPath(); for (let i = 0; i < 16; i += 1) { const r = (i % 2 ? 3 : 6) * px; c.lineTo(x + Math.sin((i * Math.PI) / 8) * r, y + Math.cos((i * Math.PI) / 8) * r); } c.fill(); }
  c.fillStyle = '#fff';
  for (const missile of battle.missiles) if (missile.y > 0) { c.beginPath(); c.arc(X(missile.x), Y(missile.z), 3.5 * px, 0, 7); c.fill(); }
  if (goal.x === undefined) return;
  const x = X(goal.x); const y = Y(goal.z);
  c.strokeStyle = c.fillStyle = GOAL;
  c.lineWidth = 2;
  if (goal.kind === 'sink') {   // 司令部から知らされた、敵のおよその位置と向き
    const ahead = battle.time - goal.told;
    const gx = X(goal.x + goal.vx * ahead); const gy = Y(goal.z + goal.vz * ahead);
    c.setLineDash([5, 4]);
    c.beginPath(); c.arc(gx, gy, Math.max(11, 420 * scale), 0, 7); c.stroke();
    c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + goal.vx * 170 * scale, gy + goal.vz * 170 * scale); c.stroke();
    c.setLineDash([]);
  } else {
    c.globalAlpha = blink ? 0.3 : 0.18;
    c.beginPath(); c.arc(x, y, Math.max(6, goal.r * scale), 0, 7); c.fill();
    c.globalAlpha = 1;
    c.stroke();
    c.beginPath(); c.moveTo(x, y + 4 * px); c.lineTo(x, y - 13 * px); c.lineTo(x + 9 * px, y - 9 * px); c.lineTo(x, y - 5 * px); c.stroke(); c.fill();   // 旗
  }
}

// near が true なら自艦のまわり、false なら海域の全体。画面と海の座標を行き来する関数を返す
export function drawChart(canvas, battle, me, options) {
  const { c, w, h } = fit(canvas);
  const { near, small, target, waypoint, blink } = options;
  const reach = near ? 2300 : RULES.half + 200;
  const scale = Math.min(w, h) / (reach * 2);
  const cx = near ? me.x : 0;
  const cz = near ? me.z : 0;
  const X = (x) => w / 2 + (x - cx) * scale;
  const Y = (z) => h / 2 + (z - cz) * scale;
  c.fillStyle = '#061a28';
  c.fillRect(0, 0, w, h);
  if (sheet) { c.imageSmoothingEnabled = true; c.drawImage(sheet, X(-sheet.reach), Y(-sheet.reach), sheet.reach * 2 * scale, sheet.reach * 2 * scale); }
  const px = small ? 0.62 : 1;

  if (!small) {   // 1kmごとの目盛り
    c.strokeStyle = 'rgba(200, 235, 235, .10)';
    c.lineWidth = 1;
    c.beginPath();
    for (let k = -5000; k <= 5000; k += 1000) { c.moveTo(X(k), 0); c.lineTo(X(k), h); c.moveTo(0, Y(k)); c.lineTo(w, Y(k)); }
    c.stroke();
  }
  const edge = RULES.half;
  c.strokeStyle = 'rgba(255, 180, 90, .45)';
  c.setLineDash([6, 5]);
  c.strokeRect(X(-edge), Y(-edge), edge * 2 * scale, edge * 2 * scale);
  c.setLineDash([]);

  if (battle.goal) drawGoal(c, battle, me, X, Y, scale, px, blink);
  // 管制海域
  if (!battle.goal) for (const zone of battle.areas) {
  const tone = zone.contested ? COLORS.warn : zone.holder === 0 ? COLORS.ally : zone.holder === 1 ? COLORS.foe : '#d6efec';
  c.beginPath();
  c.arc(X(zone.x), Y(zone.z), zone.r * scale, 0, 7);
  c.globalAlpha = 0.12; c.fillStyle = tone; c.fill();
  c.globalAlpha = 0.9; c.strokeStyle = tone; c.lineWidth = 1.5; c.stroke();
  zone.points.forEach((points, team) => {
    if (points <= 0) return;
    c.beginPath();
    c.lineWidth = 4 * px;
    c.strokeStyle = team ? COLORS.foe : COLORS.ally;
    c.arc(X(zone.x), Y(zone.z), zone.r * scale + 4 + team * 5, -Math.PI / 2, -Math.PI / 2 + (points / 100) * Math.PI * 2);
    c.stroke();
  });
  c.globalAlpha = 1;
  if (zone.name) { c.font = `700 ${small ? 11 : 15}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(zone.name, X(zone.x), Y(zone.z)); c.textBaseline = 'alphabetic'; }
  }
  // 守り合い：両軍の戦艦。敵の戦艦は、知らされたおよその場所に描く
  for (const [team, at] of flagsOf(battle)) {
    c.fillStyle = team ? COLORS.foe : COLORS.ally; c.strokeStyle = 'rgba(2, 18, 24, .8)'; c.lineWidth = 1.5;
    c.beginPath(); c.ellipse(X(at.x), Y(at.z), 11 * px, 4.5 * px, 0, 0, 7); c.fill(); c.stroke();
  }

  // 艦首ソナーの死角（真後ろ）
  if (!me.dead) {
    c.beginPath();
    c.moveTo(X(me.x), Y(me.z));
    c.arc(X(me.x), Y(me.z), (small ? 26 : 90), me.heading + Math.PI / 2 - 0.52, me.heading + Math.PI / 2 + 0.52);
    c.closePath();
    c.fillStyle = options.towed ? 'rgba(140, 255, 220, .10)' : 'rgba(0, 0, 0, .33)';
    c.fill();
  }
  if (waypoint && !me.dead) {
    c.setLineDash([3, 5]);
    c.strokeStyle = COLORS.me;
    c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(X(me.x), Y(me.z)); c.lineTo(X(waypoint.x), Y(waypoint.z)); c.stroke();
    c.setLineDash([]);
    c.beginPath(); c.arc(X(waypoint.x), Y(waypoint.z), 5, 0, 7); c.stroke();
  }

  c.font = `600 11px ${FONT}`;
  c.textAlign = 'center';
  // 目標
  const watch = watchOf(battle, me);
  const labels = [];   // 名前は重ならない所に置く。選んだ敵を先に、場所がなければ書かない
  for (const track of [...me.tracks.values()].sort((a, b) => (b.id === target) - (a.id === target))) {
    const x = X(track.x);
    const y = Y(track.z);
    const chosen = track.id === target;
    c.strokeStyle = COLORS.foe;
    c.globalAlpha = track.held ? 0.7 : 0.35;
    c.lineWidth = 1;
    if (track.held && !track.shared) {   // 聞こえている方位の線
      c.beginPath();
      c.moveTo(X(me.x), Y(me.z));
      const far = track.q < 0.4 ? 9000 : flat(me, track);
      c.lineTo(X(me.x + Math.sin(track.bearing) * far), Y(me.z - Math.cos(track.bearing) * far));
      c.stroke();
    }
    const long = Math.min(small ? 13 : 60, trackError(track, me) * scale);   // 大きすぎると自艦が隠れるので、上限をつける
    c.save();
    c.translate(x, y);
    c.rotate(track.bearing);
    c.beginPath();
    c.ellipse(0, 0, Math.max(5 * px, long * 0.4), Math.max(6 * px, long), 0, 0, 7);
    c.fillStyle = 'rgba(255, 100, 80, .1)';
    c.fill();
    c.stroke();
    c.restore();
    c.globalAlpha = track.held || track.shared ? 1 : 0.6;
    if (track.q > 0.35) boat(c, x, y, Math.atan2(track.vx, -track.vz), (small ? 4 : 8) * (track.target.ship ? 1.25 : 1), COLORS.foe, track.held);
    else { c.fillStyle = COLORS.foe; c.beginPath(); c.arc(x, y, 3 * px, 0, 7); c.fill(); }
    if (chosen) {
      c.strokeStyle = '#fff';
      c.lineWidth = 1.5;
      c.strokeRect(x - 11 * px, y - 11 * px, 22 * px, 22 * px);
      if (!small && track.q > 0.4) {
        const lead = intercept(me, track, TORPEDOES.fast.speed);
        c.setLineDash([2, 4]); c.beginPath(); c.moveTo(x, y); c.lineTo(X(lead.x), Y(lead.z)); c.stroke(); c.setLineDash([]);
        c.beginPath(); c.arc(X(lead.x), Y(lead.z), 4, 0, 7); c.stroke();
      }
    }
    if (watch.has(track.id)) eye(c, x + (small ? 8 : 17), y - (small ? 7 : 4), small ? 11 : 20, watch.get(track.id).sure);
    if (!small) {
      const words = `${nameOf(track)} ${range(flat(me, track))}`;
      const half = c.measureText(words).width / 2;
      const spot = [[0, -16], [0, 25], [half + 32, 4], [-half - 16, 4], [0, -30], [0, 39]].map(([dx, dy]) => ({ x: x + dx, y: y + dy, half })).find((one) => labels.every((old) => Math.abs(old.x - one.x) > old.half + half + 4 || Math.abs(old.y - one.y) > 13));
      if (spot) { labels.push(spot); c.fillStyle = '#ffd9d2'; c.fillText(words, spot.x, spot.y); }
    }
    c.globalAlpha = 1;
  }
  // 味方と自艦
  for (const sub of battle.subs) {
    if (sub.team !== me.team || sub === me) continue;
    if (sub.dead) { if (small) continue; c.strokeStyle = 'rgba(160, 190, 200, .6)'; c.lineWidth = 1.5; const x = X(sub.x); const y = Y(sub.z); c.beginPath(); c.moveTo(x - 4, y - 4); c.lineTo(x + 4, y + 4); c.moveTo(x + 4, y - 4); c.lineTo(x - 4, y + 4); c.stroke(); continue; }
    boat(c, X(sub.x), Y(sub.z), sub.heading, small ? 5 : 8, COLORS.ally, true);
    if (near) { c.fillStyle = '#cfeaff'; c.fillText(`${sub.name} ${sub.spec.name}`, X(sub.x), Y(sub.z) + 21); }
  }
  // 魚雷
  for (const torpedo of battle.torpedoes) {
    const mine = torpedo.team === me.team;
    if (!mine && !me.threats.has(torpedo.id)) continue;
    const x = X(torpedo.x);
    const y = Y(torpedo.z);
    c.strokeStyle = c.fillStyle = mine ? '#9ff3ff' : blink ? '#ffe08a' : COLORS.warn;
    if (torpedo.owner === me && torpedo.wire) { c.globalAlpha = 0.35; c.lineWidth = 1; c.beginPath(); c.moveTo(X(me.x), Y(me.z)); c.lineTo(x, y); c.stroke(); c.globalAlpha = 1; }
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x - Math.sin(torpedo.heading) * 11 * px, y + Math.cos(torpedo.heading) * 11 * px); c.stroke();
    c.beginPath(); c.arc(x, y, mine ? 2 : 3.5 * px + 1, 0, 7); c.fill();
  }
  // 味方の対潜ミサイルと、その落ちる場所
  c.strokeStyle = c.fillStyle = '#fff'; c.lineWidth = 1.5;
  for (const rocket of battle.rockets) if (rocket.team === me.team) {
    const x = X(rocket.aim.x); const y = Y(rocket.aim.z);
    c.globalAlpha = 0.6; c.beginPath(); c.arc(x, y, 6 * px, 0, 7); c.moveTo(x - 9 * px, y); c.lineTo(x + 9 * px, y); c.moveTo(x, y - 9 * px); c.lineTo(x, y + 9 * px); c.stroke(); c.globalAlpha = 1;
    c.beginPath(); c.arc(X(rocket.x), Y(rocket.z), 3 * px, 0, 7); c.fill();
  }
  c.fillStyle = '#d9fffa';
  for (const decoy of battle.decoys) if (decoy.team === me.team) { c.beginPath(); c.arc(X(decoy.x), Y(decoy.z), 2.4, 0, 7); c.fill(); }
  // 探信音の波面
  for (const wave of battle.pings) {
    if (wave.team !== me.team) continue;
    c.strokeStyle = `rgba(150, 240, 255, ${Math.max(0, 0.7 - wave.r / 9000)})`;
    c.lineWidth = 1.5;
    c.beginPath(); c.arc(X(wave.x), Y(wave.z), wave.r * scale, 0, 7); c.stroke();
  }
  // 自艦はいちばん上に、暗いふちを付けて描く。敵と重なっても見失わない
  boat(c, X(me.x), Y(me.z), me.heading, small ? 11 : 15, 'rgba(2, 18, 24, .85)', true);
  boat(c, X(me.x), Y(me.z), me.heading, small ? 8 : 12, me.dead ? '#8a9a9a' : COLORS.me, true);
  if (small && options.view !== undefined) {   // 見ている向き
    c.strokeStyle = 'rgba(255, 255, 255, .6)'; c.lineWidth = 1;
    c.beginPath();
    for (const off of [-0.5, 0.5]) { c.moveTo(X(me.x), Y(me.z)); c.lineTo(X(me.x) + Math.sin(options.view + off) * 32, Y(me.z) - Math.cos(options.view + off) * 32); }
    c.stroke();
  }
  return { sea: (x, y) => ({ x: (x - w / 2) / scale + cx, z: (y - h / 2) / scale + cz }), screen: (p) => ({ x: X(p.x), y: Y(p.z) }) };
}

// ─────────────────────────────── ソナーの記録
// 横が音のする方向（まんなかが艦の前、両はしが後ろ）、縦が時間（上がいま）。
// 音の筋は、正体で色を分ける：赤＝敵、青＝味方、黄＝魚雷、白っぽい緑＝まだわからない音

const fall = document.createElement('canvas');   // 横の1点が1°（北が左はし）。縦の1行が0.2秒
fall.width = 360;
fall.height = 150;
export function clearFall() { const c = fall.getContext('2d'); c.fillStyle = '#02100d'; c.fillRect(0, 0, 360, 150); heard = []; }
const TONES = { foe: [255, 84, 66], ally: [38, 98, 160], torpedo: [255, 206, 70], unknown: [170, 255, 205] };
let heard = [];   // いま聞こえているもの { kind, bearing, name }
let loud = 0;     // 自艦の音が、どれだけじゃましているか
export function feedFall(battle, me) {
  const c = fall.getContext('2d');
  c.drawImage(fall, 0, 1);
  const row = new Float32Array(360 * 3);
  loud = clamp((me.selfNoise - 58) / 40, 0, 0.5);
  const base = loud + (battle.din > 0 ? 0.35 : 0);
  for (let i = 0; i < 360; i += 1) { const hiss = base * (0.5 + Math.random() * 0.5) + Math.random() * 0.24; row.set([hiss * 20, 22 + hiss * 150, 18 + hiss * 105], i * 3); }
  heard = [];
  const add = (thing, noise, kind, name, track) => {
    // 通信対戦では、敵の本当の場所は届かない（veiled）。聞こえた方角と強さだけを使う
    if (thing.veiled && !(track && track.held)) return;
    const margin = thing.veiled ? track.margin : hearing(battle, me, thing, noise);
    if (margin < -5) return;
    const bearing = thing.veiled ? track.bearing : bearingTo(me, thing);
    if (margin > -2) heard.push({ kind, bearing, name });
    const at = Math.round((bearing * 180) / Math.PI + 360);
    const wide = 1.1 + clamp(margin / 12, 0, 3);
    for (let k = -9; k <= 9; k += 1) {
      const v = clamp((margin + 7) / 16, 0, 1.1) * Math.exp(-((k / wide) ** 2));
      for (let j = 0; j < 3; j += 1) row[((at + k + 360) % 360) * 3 + j] += TONES[kind][j] * v;
    }
  };
  if (!me.dead) {
    for (const sub of battle.subs) {
      if (sub === me || sub.dead) continue;
      const track = me.tracks.get(sub.id);
      if (sub.team === me.team) add(sub, sub.noise, 'ally', '味方');
      else add(sub, sub.noise, track ? 'foe' : 'unknown', track ? (track.q > 0.6 ? sub.spec.name : '敵') : '？', track);
    }
    for (const torpedo of battle.torpedoes) if (torpedo.owner !== me || torpedo.run > 300) add(torpedo, torpedo.noise, torpedo.team === me.team ? 'ally' : 'torpedo', torpedo.team === me.team ? '' : '魚雷');
  }
  const image = c.createImageData(360, 1);
  for (let i = 0; i < 360; i += 1) image.data.set([row[i * 3], row[i * 3 + 1], row[i * 3 + 2], 255].map((v) => Math.min(255, v)), i * 4);
  c.putImageData(image, 0, 0);
}
export function drawFall(canvas, me, target, towed) {
  const { c, w, h } = fit(canvas);
  const top = 20;
  const X = (angle) => (0.5 + wrap(angle - me.heading) / (Math.PI * 2)) * w;
  c.fillStyle = '#04150f';
  c.fillRect(0, 0, w, h);
  // 記録は北が左はしなので、艦の前がまんなかに来るように、2つに切ってつなぐ
  c.imageSmoothingEnabled = true;
  const cut = (((me.heading * 180) / Math.PI) + 180 + 720) % 360;
  c.drawImage(fall, cut, 0, 360 - cut, fall.height, 0, top, ((360 - cut) / 360) * w, h - top);
  if (cut > 0) c.drawImage(fall, 0, 0, cut, fall.height, ((360 - cut) / 360) * w, top, (cut / 360) * w, h - top);
  const text = (value, x, y, color, size, align = 'center') => { c.font = `700 ${size}px ${FONT}`; c.textAlign = align; c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = 'rgba(0, 14, 10, .85)'; c.strokeText(value, x, y); c.fillStyle = color; c.fillText(value, x, y); };
  c.textBaseline = 'middle';
  // 真後ろは聞こえない
  if (!towed) { c.fillStyle = 'rgba(0, 0, 0, .5)'; for (const x of [0, w * (1 - 30 / 360)]) c.fillRect(x, top, (w * 30) / 360, h - top); }
  c.strokeStyle = 'rgba(200, 255, 235, .28)'; c.lineWidth = 1; c.setLineDash([3, 5]);
  c.beginPath(); for (const at of [0.25, 0.5, 0.75]) { c.moveTo(w * at, top); c.lineTo(w * at, h); } c.stroke(); c.setLineDash([]);
  text('← 後ろ', 5, 10, '#9fd9c8', 12, 'left'); text('左', w * 0.25, 10, '#d7fff2', 13); text('▲ 前', w * 0.5, 10, '#fff', 13); text('右', w * 0.75, 10, '#d7fff2', 13); text('後ろ →', w - 5, 10, '#9fd9c8', 12, 'right');
  text('いま', 5, top + 10, '#9fd9c8', 11, 'left'); text('30秒前', 5, h - 9, '#9fd9c8', 11, 'left');
  // 筋の正体。重なるときは、大事なものを先に書く
  const order = ['torpedo', 'foe', 'unknown', 'ally'];
  const used = [];
  for (const one of [...heard].sort((p, q) => order.indexOf(p.kind) - order.indexOf(q.kind))) {
    const x = X(one.bearing);
    const color = one.kind === 'ally' ? COLORS.ally : `rgb(${TONES[one.kind].join()})`;
    c.fillStyle = color; c.beginPath(); c.moveTo(x - 5, top); c.lineTo(x + 5, top); c.lineTo(x, top + 8); c.fill();
    c.font = `700 12px ${FONT}`;
    const half = c.measureText(one.name).width / 2 + 5;
    const at = clamp(x, half, w - half);
    const line = [0, 1, 2].find((n) => used.every((old) => old.line !== n || Math.abs(old.at - at) > old.half + half));
    if (line === undefined || !one.name || (one.kind === 'ally' && line > 0)) continue;
    used.push({ at, half, line });
    text(one.name, at, top + 17 + line * 15, color, 12);
  }
  if (target) { const x = X(target.bearing); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(x - 7, top - 1, 14, 11); }
  if (loud > 0.4) text('自分の音で、聞こえにくい', w / 2, h - 12, COLORS.warn, 12);
}

// ─────────────────────────────── 上の方位の帯

export function drawCompass(canvas, battle, me, bearing, target, blink) {
  const { c, w, h } = fit(canvas);
  c.clearRect(0, 0, w, h);
  const span = Math.min(2.6, w / 170);
  const X = (angle) => w / 2 + (wrap(angle - bearing) / span) * w;
  c.textAlign = 'center';
  c.fillStyle = c.strokeStyle = 'rgba(220, 245, 242, .85)';
  c.lineWidth = 1;
  for (let a = 0; a < 360; a += 5) {
    const x = X((a * Math.PI) / 180);
    if (x < 4 || x > w - 4) continue;
    const big = a % 30 === 0;
    c.globalAlpha = Math.min(1, Math.min(x, w - x) / 40);
    c.beginPath(); c.moveTo(x, h - 13); c.lineTo(x, h - 13 - (big ? 8 : a % 10 ? 3 : 5)); c.stroke();
    if (big) { c.font = `600 11px ${FONT}`; c.fillText({ 0: '北', 90: '東', 180: '南', 270: '西' }[a] || String(a).padStart(3, '0'), x, h - 25); }
  }
  c.globalAlpha = 1;
  const pip = (angle, color, size = 5) => {
    const off = wrap(angle - bearing) / span;
    const x = clamp(w / 2 + off * w, 6, w - 6);
    c.fillStyle = color;
    c.beginPath();
    if (Math.abs(off) > 0.49) { const s = Math.sign(off); c.moveTo(x + s * 5, h - 7); c.lineTo(x - s * 4, h - 12); c.lineTo(x - s * 4, h - 2); } else { c.moveTo(x, h - 12); c.lineTo(x - size, h - 2); c.lineTo(x + size, h - 2); }
    c.fill();
  };
  for (const [team, at] of flagsOf(battle)) pip(bearingTo(me, at), team ? GOAL : COLORS.ally, team ? 7 : 5);
  if (!battle.goal) for (const area of battle.areas) pip(bearingTo(me, area), toneOf(area), area.name ? 5 : 4);
  else if (battle.goal.x !== undefined) pip(bearingTo(me, battle.goal), GOAL, 7);
  const watch = watchOf(battle, me);
  for (const track of me.tracks.values()) if (track.held || track.shared) pip(track.bearing, COLORS.foe, track === target ? 7 : 4);
  for (const { sub, sure } of watch.values()) eye(c, clamp(w / 2 + (wrap(watchBearing(me, sub) - bearing) / span) * w, 9, w - 9), h - 7, 15, sure);
  for (const { torpedo } of me.threats.values()) pip(bearingTo(me, torpedo), blink ? '#fff0b8' : COLORS.warn, 7);
  c.strokeStyle = COLORS.me;
  c.lineWidth = 2;
  const x = X(me.heading);
  if (x > 0 && x < w) { c.beginPath(); c.moveTo(x, h - 22); c.lineTo(x, h - 12); c.stroke(); }
  c.fillStyle = '#fff';
  c.beginPath(); c.moveTo(w / 2 - 4, 0); c.lineTo(w / 2 + 4, 0); c.lineTo(w / 2, 5); c.fill();
}

// ─────────────────────────────── 艦の損傷図

// 海の断面：自艦の深さ・真下と前の海底・潜れる限界を、横から見る。bottom は図のいちばん下の深さ
const SLICE = { back: 250, ahead: 1250 };   // 後ろと前に、何mまで映すか
// 縦の画面では、深さのレバーの中に描く。せまいので、後ろを多めにとって艦を収める
export function drawSlice(canvas, battle, me, bottom) {
  const { c, w, h } = fit(canvas);
  const { ocean } = battle;
  const lever = w < 100;
  const back = lever ? 330 : SLICE.back;
  const top = lever ? 0 : 5;
  const y = (depth) => top + (depth / bottom) * (h - top);
  const x = (ahead) => ((ahead + back) / (back + SLICE.ahead)) * w;
  const bed = ocean.floor(me.x, me.z);
  const line = (depth, color, dash) => { c.strokeStyle = color; c.lineWidth = 1.5; c.setLineDash(dash); c.beginPath(); c.moveTo(0, y(depth)); c.lineTo(w, y(depth)); c.stroke(); c.setLineDash([]); };
  const text = (value, tx, ty, color, align) => {
    c.font = `700 11px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const at = clamp(ty, 8, h - 7);
    c.lineWidth = 3; c.strokeStyle = 'rgba(2, 18, 24, .85)'; c.strokeText(value, tx, at); c.fillStyle = color; c.fillText(value, tx, at);
  };
  // 海
  const sea = c.createLinearGradient(0, 0, 0, h);
  sea.addColorStop(0, '#2f9db0'); sea.addColorStop(0.35, '#14607a'); sea.addColorStop(1, '#082c40');
  c.fillStyle = '#b9dfe6'; c.fillRect(0, 0, w, h);
  c.fillStyle = sea; c.fillRect(0, y(0), w, h);
  // つぶれる深さ
  c.fillStyle = 'rgba(225, 60, 42, .42)'; c.fillRect(0, y(me.spec.test), w, h);
  // 海底
  c.beginPath(); c.moveTo(0, h + 2);
  for (let px = 0; px <= w; px += 3) {
    const ahead = (px / w) * (back + SLICE.ahead) - back;
    c.lineTo(px, y(ocean.floor(me.x + Math.sin(me.heading) * ahead, me.z - Math.cos(me.heading) * ahead)));
  }
  c.lineTo(w + 3, h + 2); c.closePath();
  c.fillStyle = '#8a7a55'; c.fill();
  c.strokeStyle = '#e3cf98'; c.lineWidth = 1.5; c.stroke();
  line(ocean.map.layer, 'rgba(130, 235, 225, .8)', [4, 4]);
  line(me.spec.test, COLORS.foe, []);
  // 艦と、これから向かう深さ
  const sx = x(0);
  const sy = y(me.depth);
  c.strokeStyle = 'rgba(255, 255, 255, .6)'; c.lineWidth = 1; c.setLineDash([2, 3]);
  c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx, Math.min(h, y(bed))); c.stroke(); c.setLineDash([]);
  c.strokeStyle = '#f2c14e'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + 26, y(me.targetDepth ?? me.depth)); c.lineTo(sx + 44, y(me.targetDepth ?? me.depth)); c.stroke();
  c.save(); c.translate(sx, sy); c.rotate(-(me.pitch || 0));
  c.fillStyle = '#fff'; c.strokeStyle = '#04202a'; c.lineWidth = 1;
  c.beginPath(); c.ellipse(0, 0, 11, 3.2, 0, 0, 7); c.rect(-1, -6, 5, 4); c.fill(); c.stroke();
  c.restore();
  // 数字：右に限界、艦の下に海底
  // 縦の画面では、深さのレバーのつまみが右にある。重なるときは、つまみの下（入らなければ上）へよける
  const limit = y(me.spec.test);
  const knob = y(me.orderDepth);
  const under = knob + 19 < h - 20 ? knob + 19 : knob - 19;
  text(`限界${Math.round(me.spec.test)}`, w - 4, lever && Math.abs(limit - 8 - knob) < 17 ? under : limit - 8, '#ffb4a6', 'right');
  const shown = y(bed) < h - 4;
  text(shown ? `海底${Math.round(bed)}` : `海底${Math.round(bed)}↓`, 4, shown ? y(bed) + 9 : h - 7, '#ffe9b0', 'left');
}

// 艦の図の、触れた場所（0が左端、1が右端）にいちばん近い、直せる区画の番号（なければ -1）
export function brokenAt(me, place) {
  let best = -1, gap = 9, x = 0;
  me.zones.forEach((zone, i) => {
    const off = Math.abs(place - (x + ZONES[i].share / 2));
    if (mendable(me, zone) && off < gap) { best = i; gap = off; }
    x += ZONES[i].share;
  });
  return best;
}
export function drawDamage(canvas, me) {
  const { c, w, h } = fit(canvas);
  c.clearRect(0, 0, w, h);
  const x0 = 5;
  const long = w - 10;
  const tall = Math.min(24, h * 0.4);
  const y0 = h * 0.42;
  const { shape } = me.spec;
  const outline = () => {
    c.beginPath();
    c.moveTo(x0, y0 + tall / 2);
    c.bezierCurveTo(x0, y0, x0 + long * 0.08, y0, x0 + long * 0.16, y0);
    c.lineTo(x0 + long * (shape.sail - 0.07), y0);
    c.lineTo(x0 + long * (shape.sail - 0.055), y0 - tall * 0.42);
    c.lineTo(x0 + long * (shape.sail + 0.075), y0 - tall * 0.42);
    c.lineTo(x0 + long * (shape.sail + 0.09), y0);
    c.lineTo(x0 + long * 0.72, y0);
    c.lineTo(x0 + long * 0.95, y0 + tall * 0.42);
    c.lineTo(x0 + long, y0 + tall * 0.42);
    c.lineTo(x0 + long, y0 + tall * 0.58);
    c.lineTo(x0 + long * 0.95, y0 + tall * 0.58);
    c.lineTo(x0 + long * 0.72, y0 + tall);
    c.lineTo(x0 + long * 0.14, y0 + tall);
    c.bezierCurveTo(x0 + long * 0.07, y0 + tall, x0, y0 + tall, x0, y0 + tall / 2);
    c.closePath();
  };
  c.save();
  outline();
  c.fillStyle = 'rgba(150, 195, 195, .20)';
  c.fill();
  c.clip();
  let x = x0;
  me.zones.forEach((zone, i) => {
    const wide = long * ZONES[i].share;
    const wet = zone.flood / zone.size;
    if (zone.down > 0) { c.fillStyle = 'rgba(255, 170, 60, .4)'; c.fillRect(x, y0 - tall, wide, tall * 2); }
    if (zone.breach > 0.003) { c.fillStyle = 'rgba(255, 90, 70, .55)'; c.fillRect(x, y0 - tall, wide, tall * 2); }
    c.fillStyle = '#3ea4e8';
    c.fillRect(x, y0 + tall * (1 - wet), wide, tall * wet);
    x += wide;
    if (i < 4) { c.fillStyle = 'rgba(5, 25, 30, .8)'; c.fillRect(x - 0.75, y0, 1.5, tall); }
  });
  c.restore();
  outline();
  c.strokeStyle = 'rgba(214, 240, 236, .85)';
  c.lineWidth = 1.2;
  c.stroke();
  // 故障した部署の印。乗員が直しているところは、黄色の枠で囲む
  const high = Math.min(y0 + tall / 2, h - 21);   // 下の帯に重ならない高さ
  x = x0;
  me.zones.forEach((zone, i) => {
    const wide = long * ZONES[i].share;
    if (broken(zone)) {
      const size = Math.min(17, wide - 4);
      const busy = i === me.mending;
      c.fillStyle = 'rgba(3, 20, 27, .8)'; c.fillRect(x + 1, high - size / 2 - 2, wide - 2, size + 4);
      c.strokeStyle = COLORS.warn; c.lineWidth = 1.6;
      if (busy) c.strokeRect(x + 1, high - size / 2 - 2, wide - 2, size + 4);
      c.save();
      c.translate(x + wide / 2 - size / 2, high - size / 2);
      c.scale(size / 24, size / 24);
      c.strokeStyle = busy ? COLORS.warn : COLORS.foe; c.lineWidth = 2.4; c.lineCap = 'round'; c.lineJoin = 'round';
      c.stroke(new Path2D(pathOf(ZONES[i].mark)));
      c.restore();
    }
    x += wide;
  });
  // 浸水の合計（右端まで来たら沈む）。中の印は、ふだんの釣り合いで支えられる限界
  const y = h - 8;
  const share = clamp(me.water / waterLimit(me), 0, 1);
  c.fillStyle = 'rgba(255, 255, 255, .16)';
  c.fillRect(x0, y, long, 5);
  c.fillStyle = share > 0.7 ? COLORS.foe : share > RULES.autoTrim ? COLORS.warn : '#3ea4e8';
  c.fillRect(x0, y, long * share, 5);
  c.fillStyle = '#fff';
  c.fillRect(x0 + long * RULES.autoTrim, y - 2, 1.5, 9);
}

// ─────────────────────────────── 3Dの景色に重ねる目印

let marks = [];
const rests = new Map();   // 敵の印を、前のコマではどこに描いたか。印が上下に跳ねないように使う
export const marksNow = () => marks;
export const markAt = (x, y) => marks.filter((one) => Math.hypot(one.x - x, one.y - y) < 40).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];

// above は、潜望鏡で海の上を見ているとき。目標の印を、見えている船の上に置く
export function drawMarks(canvas, battle, me, target, blink, aimSpeed, above) {
  const { c, w, h } = fit(canvas);
  c.clearRect(0, 0, w, h);
  marks = [];
  const now = performance.now();
  const watch = watchOf(battle, me);
  for (const [id, rest] of rests) if (now - rest.seen > 500) rests.delete(id);
  c.textAlign = 'center';
  c.lineJoin = 'round';
  // 文字は画面のはしで切れないように寄せる。縦の画面では、小さな海図と知らせに重なるものは書かない
  const text = (value, x, y, color, size = 12) => {
    c.font = `600 ${size}px ${FONT}`;
    const half = c.measureText(value).width / 2 + 4;
    if (x < 0 || x > w || (!above && h > w && y > 104 && y < 218 && (x + half > w - 112 || (x - half < 84 && y < 160))) || (!above && h > w && watch.size && x - half < 132 && y > 150 && y < 246)) return;
    x = clamp(x, half, w - half);
    c.lineWidth = 3; c.strokeStyle = 'rgba(2, 18, 24, .75)'; c.strokeText(value, x, y); c.fillStyle = color; c.fillText(value, x, y);
  };
  for (const sub of battle.subs) {
    if (sub.team !== me.team || sub === me || sub.dead) continue;
    if (above) continue;
    const p = project(sub.x, sub.z, sub.depth - sub.spec.beam);
    if (!p) continue;
    const far = flat(me, sub);
    c.globalAlpha = far > 2500 ? 0.45 : 0.9;
    c.fillStyle = COLORS.ally;
    c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - 5, p.y - 8); c.lineTo(p.x + 5, p.y - 8); c.fill();
    if (far < 2500) text(`${sub.name} ${sub.spec.name}`, p.x, p.y - 13, '#cfeaff', 11);
  }
  c.globalAlpha = 1;
  // 敵の印は、船体に重ねず、少し上に浮かべて線でつなぐ。船も自艦も隠さないため
  const own = above || me.dead ? [] : [-0.5, 0, 0.5].map((at) => project(me.x + Math.sin(me.heading) * me.spec.length * at, me.z - Math.cos(me.heading) * me.spec.length * at, me.depth - me.spec.beam * 0.8)).filter(Boolean);
  for (const track of me.tracks.values()) {
    if (above && !track.target.ship && !track.target.surfaced) continue;
    const at = above && track.q > 0.9 ? track.target : track;
    const p = above ? surfaceProject(at.x, shipHigh(track.target.type) * 1.05, at.z) : project(track.x, track.z, track.depth - track.target.spec.beam);
    if (!p) continue;
    const chosen = track === target;
    const r = chosen ? 11 : 7;
    let y = p.y - r - 12;
    if (own.length && p.x > Math.min(...own.map((q) => q.x)) - 24 && p.x < Math.max(...own.map((q) => q.x)) + 24) {   // 自艦と重なるなら、自艦の上まで持ち上げる
      const top = Math.min(...own.map((q) => q.y));
      if (y + r > top - 14 && y - r < Math.max(...own.map((q) => q.y)) + 30) y = top - 20 - r;
    }
    // 上の計器に隠れるときは、船の下にぶら下げる
    let up = y - r - (chosen ? 28 : 18) > (w > h ? 54 : 106) ? 1 : -1;
    // 上と下は、0.8秒つづけて変わったときだけ入れかえる
    const rest = rests.get(track.id) || { up, y: null, since: now };
    if (up === rest.up) rest.since = now; else if (now - rest.since > 800) { rest.up = up; rest.since = now; } else up = rest.up;
    if (up < 0) {
      y = Math.max(p.y + 26, w > h ? 62 : 112) + r;
      // ぶら下げた先が自艦に重なるなら、自艦の下まで下げる
      if (own.length && p.x > Math.min(...own.map((q) => q.x)) - 24 && p.x < Math.max(...own.map((q) => q.x)) + 24) {
        const keel = project(me.x, me.z, me.depth + me.spec.beam * 0.6);
        const low = Math.max(keel ? keel.y : 0, ...own.map((q) => q.y)) + 12;
        if (y + r + 30 > Math.min(...own.map((q) => q.y)) - 6 && y - r < low) y = low + r;
      }
    }
    // 高さは、ゆっくり追いかける。小さなゆれでは動かさない
    if (rest.y === null) rest.y = y;
    else if (Math.abs(y - rest.y) > 5) rest.y += (y - rest.y - 5 * Math.sign(y - rest.y)) * (1 - Math.exp(-(now - rest.seen) / 220));
    rest.seen = now;
    rests.set(track.id, rest);
    y = rest.y = Math.max(rest.y, (w > h ? 62 : 112) + r + (up > 0 ? (chosen ? 28 : 18) : 0));   // 上の計器には入れない
    marks.push({ x: p.x, y, track });
    c.globalAlpha = track.held || track.shared ? 1 : 0.5;
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(255, 120, 100, .6)';
    if (track.q >= 0.35) { c.beginPath(); c.moveTo(p.x, y + r * up); c.lineTo(p.x, up > 0 ? p.y - 2 : Math.min(p.y + 14, y - r)); c.stroke(); }
    else {   // 方位だけがわかっている：上下にのびる、あわい線
      const g = c.createLinearGradient(0, y + r, 0, y + r + 60);
      g.addColorStop(0, 'rgba(255, 107, 87, .7)'); g.addColorStop(1, 'rgba(255, 107, 87, 0)');
      c.fillStyle = g; c.fillRect(p.x - 1, y + r, 2, 60);
    }
    c.strokeStyle = 'rgba(255, 120, 100, .35)';
    c.lineWidth = chosen ? 3.5 : 2.5;
    c.beginPath(); c.arc(p.x, y, r, 0, 7); c.stroke();
    // 輪の満ち具合が、照準のまとまり
    c.strokeStyle = COLORS.foe;
    c.beginPath(); c.arc(p.x, y, r, -Math.PI / 2, -Math.PI / 2 + track.q * Math.PI * 2); c.stroke();
    const seen = watch.get(track.id);
    if (seen) { c.globalAlpha = 1; eye(c, p.x + r + 14, y, 22, seen.sure); }
    // 言葉は距離だけ。艦の名前と「あと約◯発」は、下の標的のボタンで見られる
    text(`${range(flat(me, track))}`, p.x, up > 0 ? y - r - 6 : y + r + 15, '#ffd9d2', 11);
    // 沈むまでの残り。帯がなくなると沈む。沈みはじめた敵には、そう書く
    const { wet, soon } = fate(track.target);
    if (track.q > 0.35 && p.x >= 0 && p.x <= w && (chosen || wet > 0.04 || soon)) {
      const by = up > 0 ? y - r - 24 : y + r + 22;
      const bx = clamp(p.x, 27, w - 27);
      c.globalAlpha = 1;
      c.fillStyle = 'rgba(2, 18, 24, .8)'; c.fillRect(bx - 25, by - 1, 50, 7);
      c.fillStyle = soon || wet > 0.7 ? COLORS.foe : wet > 0.35 ? COLORS.warn : '#7fe3a1'; c.fillRect(bx - 24, by, 48 * (1 - wet), 5);
      if (soon) text(fateText(track.target), p.x, up > 0 ? by - 6 : by + 19, '#ffd873', 12);
    }
    c.globalAlpha = 1;
    if (chosen && track.q > 0.4 && !above) {   // 魚雷が着くころの予想位置
      const lead = intercept(me, track, aimSpeed);
      const q = project(lead.x, lead.z, lead.depth);
      if (q) { c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(q.x - 8, q.y); c.lineTo(q.x + 8, q.y); c.moveTo(q.x, q.y - 8); c.lineTo(q.x, q.y + 8); c.stroke(); c.setLineDash([3, 4]); c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke(); c.setLineDash([]); }
    }
  }
  if (above) return;
  for (const torpedo of battle.torpedoes) {
    const mine = torpedo.team === me.team;
    if (mine ? torpedo.owner !== me : !me.threats.has(torpedo.id)) continue;
    const p = project(torpedo.x, torpedo.z, torpedo.depth);
    if (!p) continue;
    c.fillStyle = mine ? '#9ff3ff' : blink ? '#fff0b8' : COLORS.warn;
    c.save(); c.translate(p.x, p.y); c.rotate(Math.PI / 4); const s = mine ? 5 : 8; c.fillRect(-s / 2, -s / 2, s, s); c.restore();
    if (!mine) text(`魚雷 ${range(flat(me, torpedo))}`, p.x, p.y - 12, '#ffdf9e', 12);
    else if (torpedo.mode === 'home') text(torpedo.onDecoy ? '囮？' : '捕捉', p.x, p.y - 9, '#9ff3ff', 11);
  }
  for (const mine of battle.mines) {
    if (!mine.known || flat(me, mine) > 900) continue;
    const q = project(mine.x, mine.z, mine.depth);
    if (q) { c.strokeStyle = COLORS.warn; c.lineWidth = 2; c.beginPath(); c.moveTo(q.x, q.y - 11); c.lineTo(q.x + 11, q.y); c.lineTo(q.x, q.y + 11); c.lineTo(q.x - 11, q.y); c.closePath(); c.stroke(); text(range(flat(me, mine)), q.x, q.y + 24, '#ffdf9e', 11); }
  }
  if (battle.goal) {
    const { goal } = battle;
    const q = goal.r > 0 && flat(me, goal) > goal.r && project(goal.x, goal.z, goal.depth || 60);
    if (q) { c.fillStyle = GOAL; c.strokeStyle = 'rgba(2, 18, 24, .8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q.x - 9, q.y - 14); c.lineTo(q.x + 9, q.y - 14); c.closePath(); c.stroke(); c.fill(); text(range(flat(me, goal)), q.x, q.y - 20, GOAL, 13); }
    return;
  }
  for (const area of battle.areas) {
    const p = project(area.x, area.z, 120);
    if (p && flat(me, area) > area.r) text(`${area.name || '管制海域'} ${range(flat(me, area))}`, p.x, p.y, toneOf(area), area.name ? 15 : 11);
  }
  for (const [team, at] of flagsOf(battle)) {
    if (team && [...me.tracks.values()].some((track) => track.target === battle.mode.flags[1] && track.q > 0.35)) continue;   // 聞こえている敵の戦艦には、もう赤い輪がある
    const p = project(at.x, at.z, 0);
    if (p) text(`${team ? '敵' : '味方'}の戦艦 ${range(flat(me, at))}`, p.x, p.y, team ? GOAL : COLORS.ally, 12);
  }
}
