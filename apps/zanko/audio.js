// AFTERGLOW：音を鳴らすしくみ。音のファイルは使わず、ブラウザの Web Audio API でその場で作る。
// timbre.js の「つくりかた」を、裏（OfflineAudioContext）で一度だけ焼いて音の断片にし、ここで並べて鳴らす。
// 曲は score.js。音楽と効果音の大きさは、設定で別々に変えられる（この端末に覚えさせる）。
import { INSTRUMENTS, DRUMS, CUES, bench } from './timbre.js';
import { SONGS, Piece, needs, cadence } from './score.js';

const KEY = 'zanko-sound', MIX_KEY = 'zanko-mix', STEPS = [0, 0.35, 0.68, 1], MUSIC = 0.72;   // MUSIC：効果音に対する音楽の大きさ
let context = null, mix = null, on = true, levels = { music: 3, sfx: 3 };
try { on = localStorage.getItem(KEY) !== '0'; const m = localStorage.getItem(MIX_KEY); if (/^[0-3][0-3]$/.test(m)) levels = { music: +m[0], sfx: +m[1] }; } catch { /* 保存が使えなくても遊べる */ }
const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* 保存できなくても遊べる */ } };
export const isOn = () => on;
export const level = (kind) => (on ? levels[kind] : 0);
export function setLevel(kind, n) { if (!on) levels = { music: 0, sfx: 0 }; levels[kind] = n; keep(MIX_KEY, `${levels.music}${levels.sfx}`); setOn(levels.music + levels.sfx > 0); mix?.volume(levels); }

// ─────────────────────────────── 音の断片を焼く

const bank = new Map(), queue = []; let baking = 0;
const SEAM = 0.3;   // のばす音の、つなぎ目を重ねる長さ（秒）
async function bake(recipe, root) {
  const rate = recipe.rate || 32000, seconds = recipe.loop ? recipe.loop + SEAM * 2 : recipe.len, channels = recipe.stereo ? 2 : 1, hz = root ? 440 * 2 ** ((root - 69) / 12) : 0;
  const offline = new OfflineAudioContext(channels, Math.ceil(seconds * rate), rate); let buffer;
  if (recipe.raw) { buffer = offline.createBuffer(1, Math.ceil(seconds * rate), rate); const made = recipe.raw(rate, hz); buffer.copyToChannel(made.data, 0); buffer.root = 69 + 12 * Math.log2(made.hz / 440); } else { recipe.make(bench(offline), hz); buffer = await offline.startRendering(); }
  let top = 0, sum = 0; const sides = [...Array(buffer.numberOfChannels)].map((_, i) => buffer.getChannelData(i)), n = buffer.length, seam = Math.floor(SEAM * rate);
  // のばす音は、おわりを、はじめの手前と重ねて、切れ目なくくりかえせるようにする
  if (recipe.loop) for (const d of sides) for (let i = 0; i < seam; i += 1) { const x = (i / seam) * Math.PI * 0.5; d[n - seam + i] = d[n - seam + i] * Math.cos(x) + d[seam + i] * Math.sin(x); }
  for (const d of sides) for (let i = 0; i < n; i += 1) { const v = Math.abs(d[i]); if (v > top) top = v; sum += v * v; }
  const gain = recipe.loop ? 0.24 / Math.sqrt(sum / n / sides.length || 1) : 0.95 / (top || 1); for (const d of sides) for (let i = 0; i < n; i += 1) d[i] *= gain;
  return buffer;
}
function pump() {
  while (baking < 2 && queue.length) {
    const item = queue.shift(); baking += 1;
    bake(item.recipe, item.root).then((b) => { item.buffer = b; item.root = b.root || item.root; item.calls.forEach((f) => f()); item.calls = []; }, () => { item.broken = true; }).finally(() => { baking -= 1; pump(); });
  }
}
// 断片をもらう。まだなら焼く順番に入れる（urgent はすぐに）
function ask(key, recipe, root = 0, urgent = false) {
  let item = bank.get(key);
  if (!item) { item = { recipe, root, buffer: null, calls: [] }; bank.set(key, item); queue[urgent ? 'unshift' : 'push'](item); pump(); } else if (urgent && !item.buffer) { const i = queue.indexOf(item); if (i > 0) { queue.splice(i, 1); queue.unshift(item); } }
  return item;
}
const toneOf = (inst, n, urgent) => { const t = INSTRUMENTS[inst], root = t.roots.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)); return ask(`${inst}:${root}`, t, root, urgent); };
const drumOf = (name) => ask(`drum:${name}`, DRUMS[name]);
const cueOf = (name, i, urgent) => ask(`cue:${name}:${i}`, CUES[name], 0, urgent);
function prepare(song, mood, dim) { const list = needs(song, mood, dim); return [...list.drums.map(drumOf), ...list.tones.flatMap((k) => INSTRUMENTS[k].roots.map((n) => toneOf(k, n)))]; }

// 星団を移ったら、もう使わない楽器を捨てる（メモリを食わないように）
function tidy(song) { const use = new Set(['calm', 'dock', 'fight', 'tale'].flatMap((m) => needs(song, m, true).tones)); for (const [key, o] of bank) { const k = key.split(':')[0]; if (INSTRUMENTS[k] && !use.has(k) && o.buffer) bank.delete(key); } }

// ─────────────────────────────── つなぎかた：音楽と効果音の2本の道と、共通の残響

// 役ごとの置き場所 [大きさ, 左右, 残響, こだま]
const SEATS = { pad: [0.27, 0, 0.45, 0], bass: [0.5, 0, 0.05, 0], arp: [0.48, -0.28, 0.35, 0.28], lead: [0.82, 0.1, 0.45, 0.22], strings: [0.42, 0.05, 0.5, 0], spark: [0.5, 0.45, 0.9, 0.5], brass: [0.74, 0.12, 0.35, 0], choir: [0.5, 0, 0.6, 0], ostinato: [0.72, -0.2, 0.16, 0], tremolo: [0.5, 0.35, 0.3, 0], drive: [0.42, 0, 0.05, 0], left: [0.7, -0.12, 0.35, 0], high: [0.4, 0.2, 0.55, 0], drums: [0.5, 0, 0.16, 0] };

class Mix {
  constructor(c) {
    this.c = c; const g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    const limit = c.createDynamicsCompressor(); Object.assign(limit.threshold, { value: -9 }); limit.ratio.value = 12; limit.knee.value = 8; limit.attack.value = 0.004; limit.release.value = 0.2; limit.connect(c.destination);
    this.master = g(0.85, limit); const reverb = c.createConvolver(); reverb.normalize = true; reverb.buffer = this.room(2.8); reverb.connect(g(0.9, this.master));
    this.musicOut = g(MUSIC, this.master); this.sfxOut = g(1, this.master); this.musicHall = g(MUSIC, reverb); this.sfxHall = g(1, reverb); this.duck = g(1, this.musicOut); this.duckHall = g(1, this.musicHall);
  }
  // 残響：はじめは明るく、おわるほどこもる
  room(seconds) { const { c } = this, n = Math.floor(c.sampleRate * seconds), b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k += 1) { const d = b.getChannelData(k); let low = 0; for (let i = 0; i < n; i += 1) { const t = i / n; low += ((Math.random() * 2 - 1) - low) * (0.75 * (1 - t) ** 1.6 + 0.05); d[i] = low * (1 - t) ** 3.2 * Math.min(1, i / (c.sampleRate * 0.012)); } } return b; }
  volume({ music, sfx }) { const t = this.c.currentTime; for (const [n, v] of [[this.musicOut, STEPS[music] * MUSIC], [this.musicHall, STEPS[music] * MUSIC], [this.sfxOut, STEPS[sfx]], [this.sfxHall, STEPS[sfx]]]) n.gain.setTargetAtTime(v, t, 0.05); }
  // 大きな音や通信のあいだ、音楽がすこし退く
  dip(to, seconds) { const t = this.c.currentTime; for (const n of [this.duck, this.duckHall]) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(to, t, 0.06); n.gain.setTargetAtTime(1, t + seconds, 0.6); } }
}
// 曲ひとつぶんの舞台。場面が変わると、舞台ごと消えていく
class Stage {
  constructor(m, beat) {
    const { c } = m; this.m = m; this.c = c; this.seats = {}; this.out = c.createGain(); this.out.connect(m.duck); this.lfo = c.createOscillator(); this.lfo.frequency.value = 5.1; this.lfo.start(); this.hall = c.createGain(); this.hall.connect(m.duckHall);
    this.echo = c.createDelay(2); this.echo.delayTime.value = Math.min(1.9, beat * 0.75); const back = c.createGain(), dark = c.createBiquadFilter(); back.gain.value = 0.36; dark.type = 'lowpass'; dark.frequency.value = 2400; this.echo.connect(dark).connect(back).connect(this.echo); dark.connect(this.out); dark.connect(this.hall);
  }
  seat(role) {
    if (!this.seats[role]) { const [v, x, wet, echo] = SEATS[role], g = this.c.createGain(), p = this.c.createStereoPanner(); g.gain.value = v; p.pan.value = x; g.connect(p).connect(this.out); for (const [n, to] of [[wet, this.hall], [echo, this.echo]]) if (n) { const s = this.c.createGain(); s.gain.value = n; p.connect(s).connect(to); } this.seats[role] = g; }
    return this.seats[role];
  }
  note(role, inst, n, t, length, vel, { attack = 0, from = null, sway = false } = {}) {
    const item = toneOf(inst, n), b = item.buffer, recipe = INSTRUMENTS[inst]; if (!b) return;
    const s = this.c.createBufferSource(), g = this.c.createGain(), rate = (k) => 2 ** ((k - item.root) / 12), top = vel * recipe.vol, rel = recipe.rel, end = t + length; s.buffer = b;
    if (from !== null) { s.playbackRate.setValueAtTime(rate(from), t); s.playbackRate.setTargetAtTime(rate(n), t, 0.09); } else s.playbackRate.value = rate(n);
    // のばす音は、少したってから、弦や息のようにふるわせる
    if (sway && recipe.loop && length > 0.7) { const d = this.c.createGain(), deep = s.playbackRate.value * 0.0045; d.gain.setValueAtTime(0, t); d.gain.setValueAtTime(0, t + 0.3); d.gain.linearRampToValueAtTime(deep, t + Math.min(1.3, length)); this.lfo.connect(d).connect(s.playbackRate); s.onended = () => { try { this.lfo.disconnect(d); } catch { /* もう外れている */ } }; }
    if (recipe.loop) { s.loop = true; s.loopStart = SEAM * 2; s.loopEnd = b.duration; const a = Math.max(0.03, Math.min(attack || 0.05, length * 0.6)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(top, t + a); } else g.gain.setValueAtTime(top, t);
    g.gain.setTargetAtTime(0, end, rel / 3.5); s.connect(g).connect(this.seat(role)); s.start(t, recipe.loop ? SEAM * 2 + Math.random() * (b.duration - SEAM * 2) * 0.9 : 0); s.stop(end + rel * 1.6);
  }
  hit(name, t, vel) { const b = drumOf(name).buffer; if (!b) return; const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.playbackRate.value = 0.98 + Math.random() * 0.04; g.gain.value = vel * DRUMS[name].vol; s.connect(g).connect(this.seat('drums')); s.start(Math.max(0, t)); }
  fade(seconds) { const t = this.c.currentTime; for (const n of [this.out, this.hall]) { n.gain.setValueAtTime(n.gain.value, t); n.gain.setTargetAtTime(0, t, seconds / 3); } setTimeout(() => { this.out.disconnect(); this.hall.disconnect(); this.lfo.stop(); }, seconds * 1000 + 3000); }
}

// 人が画面に触れたときに呼ぶ（ブラウザは、触れる前に音を出すことを禁じている）
export function wake() {
  if (!on) return;
  if (!context) {
    const Context = window.AudioContext || window.webkitAudioContext; if (!Context) return;
    context = new Context(); mix = new Mix(context); mix.volume(levels); motor = new Motor(mix); air = new Air(mix);
    for (const name of ['press', 'page', 'open', 'close', 'radio', 'seven', 'ignite', 'dodge', 'tick-hull', 'tick-shield', 'shield', 'hull', 'boom', 'warn', 'heavy', 'undock', 'chapter', 'ring']) cueOf(name, 0);
    setInterval(compose, 120);
    document.addEventListener('visibilitychange', () => { if (document.hidden) context.suspend(); else if (on) context.resume(); });
  }
  if (context.state !== 'running' && !document.hidden) context.resume();
}
export function setOn(value) { on = value; keep(KEY, on ? '1' : '0'); if (on) { if (!levels.music && !levels.sfx) { levels = { music: 3, sfx: 3 }; keep(MIX_KEY, '33'); mix?.volume(levels); } wake(); } else context?.suspend(); }

// ─────────────────────────────── 場面と曲

let place = { song: 'frontier' }, mood = 'tale', scene = null, hush = false, heat = 1, calmAt = 0, fightAt = 0, stage = null, started = 0, tidied = '';
// where：{ song（星団）, people, perk, dark }。星団が変わると曲も変わる
export function setPlace(where) { place = { song: 'frontier', ...where }; }
export function setMood(name, strength = 1) {
  if (name === 'fight') { heat = strength; calmAt = 0; if (mood !== 'fight') fightAt = performance.now(); mood = name; return; }
  // 敵がいなくなっても、少しのあいだは戦いの曲をのこす
  if (mood === 'fight' && name === 'calm') { calmAt ||= performance.now(); if (performance.now() - calmAt < 2600) return; if (calmAt - fightAt > 9000 && stage?.piece?.n > 2) finish(); }
  mood = name;
}
export function setScene(name) { scene = name; }
export function setHush(value) { hush = value; }
function finish() { const { piece } = stage; stage.fade(1.4); const end = new Stage(mix, piece.beat); cadence(end, piece.id, context.currentTime + 0.15); setTimeout(() => end.fade(3), 5500); stage = null; started = context.currentTime + 4.2; }
function compose() {
  if (!on || context.state !== 'running' || document.hidden) return;
  air.step(place, hush ? 'hush' : scene ? 'scene' : mood);
  const now = context.currentTime, name = scene || mood, want = hush || !levels.music ? null : `${name}:${name === 'tale' || name === 'reunion' || name === 'ending' ? 'frontier' : place.song}:${place.dark && name === 'calm' ? 'dim' : ''}`;
  if (stage && stage.name !== want) { const was = stage.name.split(':')[0]; stage.fade(name === 'fight' ? 0.7 : was === 'fight' ? 2.4 : hush ? 2.5 : 3); stage = null; started = Math.max(started, now + (name === 'fight' ? 0.05 : was === 'fight' ? 1.6 : 1.2)); if (name === 'fight') started = now + 0.05; }
  if (!want) return;
  if (!stage) {
    if (tidied !== place.song) { tidied = place.song; if (!scene) tidy(SONGS[place.song] || SONGS.frontier); }
    const [kind, id, dim] = want.split(':'), piece = new Piece(null, id, kind, { dim: Boolean(dim) }); stage = new Stage(mix, piece.beat); piece.play = stage; Object.assign(stage, { name: want, piece, parts: prepare(piece.song, kind, Boolean(dim)), since: now, next: 0 });
  }
  const { piece } = stage; piece.level = heat;
  if (!stage.next) { if (now < started || (stage.parts.some((o) => !o.buffer && !o.broken) && now - stage.since < 9)) return; stage.next = now + 0.06; if (piece.mood !== 'fight' && !stage.spare) { stage.spare = true; prepare(SONGS[place.song] || SONGS.frontier, 'fight'); } }   // 次の戦いにそなえて、裏で焼いておく
  if (stage.next < now) stage.next = now + 0.05;
  while (stage.next < now + 0.5) stage.next += piece.bar(stage.next);
}

// ─────────────────────────────── 効果音

let voices = 0; const lastAt = {}, turn = {};
// 主砲の声を、性能から選ぶ
export function voiceOf(g) {
  if (!g) return 'pulse'; if (g.pellets > 1 || g.range < 500 || (g.rate < 2.6 && g.dmg < 20)) return 'scatter'; if (g.speed >= 2400 && g.dmg > 80) return 'rail'; if (g.by === 'lume') return 'glass'; if (g.by === 'vras') return 'fang';
  if (g.slow || g.leech) return 'warp'; if (g.rate < 3) return 'cannon'; if (g.speed >= 1250) return 'beam'; return g.rate >= 9 ? 'rivet' : 'pulse';
}
// 曲の調に合わせた速さ
const inKey = () => { const k = (((SONGS[place.song]?.root ?? 50) - 50 + 6) % 12 + 12) % 12 - 6; return 2 ** (k / 12); };
// loud：0〜1。how：{ pan 左右, dull 0〜1 遠くてこもる, rate 速さ }
export function cue(name, loud = 1, how = {}) {
  const r = CUES[name]; if (!r || !on || !levels.sfx || context?.state !== 'running' || loud < 0.03 || voices > 34) return;
  const now = context.currentTime; if (now - (lastAt[name] ?? -9) < (r.gap || 0.03)) return; lastAt[name] = now;
  const many = r.many || 1, i = turn[name] = ((turn[name] ?? -1) + 1) % many, next = cueOf(name, i, true), item = next.buffer ? next : [...Array(many).keys()].map((k) => bank.get(`cue:${name}:${k}`)).find((o) => o?.buffer) || next;
  if (item.buffer) sound(item.buffer, r, loud, how); else item.calls.push(() => { if (context.currentTime - now < (r.len > 2 ? 1.2 : 0.22)) sound(item.buffer, r, loud, how); });
  if (name === 'bigboom' && loud > 0.3) mix.dip(0.45, 1.6); else if (name === 'boom' && loud > 0.6) mix.dip(0.72, 0.4); else if (name === 'radio' || name === 'seven') mix.dip(0.7, 2.4); else if (['chapter', 'license', 'made', 'jump', 'nova', 'perfect'].includes(name)) mix.dip(0.4, r.len * 0.45);
}
function sound(buffer, r, loud, { pan = 0, dull = 0, rate = 1 }) {
  const s = context.createBufferSource(), g = context.createGain(); let end = g; s.buffer = buffer; s.playbackRate.value = rate * (r.key ? inKey() : r.ui ? 1 : 0.96 + Math.random() * 0.08); g.gain.value = loud * r.vol; s.connect(g);
  if (dull > 0.05) { const w = context.createBiquadFilter(); w.type = 'lowpass'; w.frequency.value = 15000 * 0.05 ** Math.min(1, dull); end = end.connect(w); } if (Math.abs(pan) > 0.04) { const p = context.createStereoPanner(); p.pan.value = Math.max(-0.9, Math.min(0.9, pan)); end = end.connect(p); }
  end.connect(mix.sfxOut); if (r.wet) { const w = context.createGain(); w.gain.value = r.wet * (1 + dull); end.connect(w).connect(mix.sfxHall); } voices += 1; s.onended = () => { voices -= 1; }; s.start();
}

// ─────────────────────────────── 機関の音：メーカーごとの声

// [低い音の高さ, 波の形, 高い音の比, 高い音の量, ふるえの速さ, ふるえの深さ, 噴射の量, 明るさ]
const MOTORS = { holloway: [44, 'sawtooth', 3.02, 0.05, 9, 0.3, 1, 1], eisenbruch: [33, 'square', 2, 0.04, 13, 0.4, 1.1, 0.7], hayate: [62, 'sawtooth', 8.1, 0.12, 0.6, 0.06, 0.8, 1.5], jinglan: [52, 'triangle', 5.03, 0.1, 3.2, 0.14, 0.7, 1.2], nordhav: [38, 'sine', 4.01, 0.05, 0.4, 0.2, 0.5, 0.6], arsenale: [47, 'sawtooth', 4, 0.08, 5.5, 0.12, 0.9, 1.1], golm: [29, 'square', 2.7, 0.05, 6, 0.55, 1.2, 0.6], selk: [56, 'sine', 3, 0.16, 1.7, 0.5, 0.6, 0.9], vras: [41, 'sawtooth', 1.51, 0.16, 17, 0.5, 1.1, 1], fiol: [66, 'triangle', 2.99, 0.12, 2.4, 0.35, 0.7, 1], lume: [73, 'sine', 6.02, 0.2, 0.9, 0.25, 0.4, 1.4] };
let motor = null, air = null, hull = { maker: 'holloway', size: 1 };
const loopNoise = (c) => { const s = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate * 2.5, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1; s.buffer = b; s.loop = true; s.start(); return s; };
const wire = (c, type, f, to, q = 0.7) => { const w = c.createBiquadFilter(); w.type = type; w.frequency.value = f; w.Q.value = q; w.connect(to); return w; };
const knob = (c, v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
class Motor {
  constructor(m) {
    const { c } = m; this.c = c; this.out = knob(c, 0, m.sfxOut); this.low = wire(c, 'lowpass', 160, this.out, 1); this.shake = knob(c, 1, this.low); this.a = c.createOscillator(); this.b = c.createOscillator(); this.b.detune.value = 9; this.a.connect(knob(c, 0.2, this.shake)); this.b.connect(knob(c, 0.16, this.shake));
    this.high = knob(c, 0, this.out); this.h = c.createOscillator(); this.h.connect(this.high); this.l = c.createOscillator(); this.depth = knob(c, 0, this.shake.gain); this.l.connect(this.depth); const n = loopNoise(c); this.rush = knob(c, 0.7, this.low); this.jet = wire(c, 'bandpass', 700, this.out, 0.8); this.fire = knob(c, 0, this.jet); n.connect(this.rush); n.connect(this.fire); for (const o of [this.a, this.b, this.h, this.l]) o.start(); this.fit();
  }
  fit() { const v = this.v = MOTORS[hull.maker] || MOTORS.holloway; this.base = v[0] / Math.max(0.8, hull.size) ** 0.35; this.a.type = this.b.type = v[1]; this.l.frequency.value = v[4]; this.depth.gain.value = v[5]; }
  // power 0〜2。boost は加速、cruise は自動航行、bend は曲がりの強さ
  run(power, { boost = false, cruise = false, bend = 0 } = {}) {
    const t = this.c.currentTime, v = this.v, f = this.base * (0.8 + power * 0.55 + bend * 0.08), set = (p, x, s = 0.16) => p.setTargetAtTime(x, t, s), quiet = hush || !power;
    set(this.out.gain, quiet ? 0 : 0.055 + power * 0.085, quiet ? 0.4 : 0.15); set(this.low.frequency, (110 + power * 340 + bend * 90) * v[7]); set(this.a.frequency, f); set(this.b.frequency, f * 1.5); set(this.h.frequency, f * v[2] * (cruise ? 1.5 : 1), 0.3); set(this.high.gain, v[3] * (0.25 + power * 0.5)); set(this.fire.gain, (boost ? 0.75 : cruise ? 0.5 : 0.06 + power * 0.08) * v[6], 0.08); set(this.jet.frequency, boost ? 1250 : cruise ? 1900 : 520 + power * 200, 0.12);
  }
}
export function setShip(maker, size = 1) { if (hull.maker === maker && hull.size === size) return; hull = { maker, size }; motor?.fit(); }
export function drive(power, how) { if (motor && on) motor.run(power, how); }

// ─────────────────────────────── その場の空気：低い空調や風と、ときどき聞こえる遠い物音

// [フィルター, 高さ, 大きさ, ゆれ]、物音の一覧
const PORT = { human: [['lowpass', 260, 0.05, 0.1], ['at-clank', 'at-servo', 'at-pa', 'at-steam', 'at-clank']], golm: [['lowpass', 180, 0.07, 0.15], ['at-hammer', 'at-clank', 'at-hammer', 'at-groan']], selk: [['lowpass', 420, 0.05, 0.5], ['at-drip', 'at-drip', 'at-drip', 'at-groan']], vras: [['bandpass', 240, 0.06, 0.3], ['at-growl', 'at-clank', 'at-hammer', 'at-growl']], fiol: [['bandpass', 1500, 0.014, 0.6], ['at-bird', 'at-bird', 'at-drip']], lume: [['bandpass', 900, 0.014, 0.4], ['at-crystal', 'at-crystal', 'at-ping']] };
const OPEN = { '': [['lowpass', 120, 0.05, 0.3], ['at-ping', 'at-groan']], storm: [['bandpass', 500, 0.035, 0.7], ['at-spark', 'at-spark', 'at-spark', 'at-groan']], gale: [['bandpass', 420, 0.06, 0.9], ['at-groan', 'at-ping']], fog: [['lowpass', 210, 0.09, 0.4], ['at-groan', 'at-ping']], graves: [['lowpass', 130, 0.06, 0.3], ['at-clank', 'at-groan', 'at-groan']] };
class Air {
  constructor(m) { const { c } = m; this.c = c; this.out = knob(c, 0, m.sfxOut); this.w = wire(c, 'lowpass', 200, this.out, 0.8); loopNoise(c).connect(this.w); this.at = 0; this.name = ''; }
  step({ people, perk }, now) {
    const t = this.c.currentTime, port = now === 'dock', set = port ? PORT[people] || PORT.human : OPEN[perk] || OPEN[''], [type, f, v, sway] = set[0], name = `${now}${people}${perk}`, still = now === 'hush' || now === 'tale';
    if (this.name !== name) { this.name = name; this.w.type = type; this.at = t + 2 + Math.random() * 3; }
    this.out.gain.setTargetAtTime(still ? 0 : v * (1 + Math.sin(t * 0.37) * sway * 0.6), t, 0.8); this.w.frequency.setTargetAtTime(f * (1 + Math.sin(t * 0.23) * sway * 0.4), t, 0.8);
    if (still || now === 'scene' || t < this.at) return; this.at = t + (port ? 2.5 + Math.random() * 6 : 7 + Math.random() * 14); if (now !== 'fight') cue(set[1][Math.floor(Math.random() * set[1].length)], 0.5 + Math.random() * 0.5, { pan: Math.random() * 1.6 - 0.8, rate: 0.9 + Math.random() * 0.2 });
  }
}

// 音を耳で聞かずに確かめるための道具（README の「確かめかた」）。曲や効果音を、音の波として書き出す
export const lab = {
  bank, CUES, INSTRUMENTS, DRUMS, get state() { return { name: stage?.name, n: stage?.piece.n, level: stage?.piece.level, waiting: queue.length + baking, voices, context: context?.state }; },
  async song(id, kind, seconds, { strength = 1, dim = false, only = null } = {}) {
    const c = new OfflineAudioContext(2, seconds * 32000, 32000), m = new Mix(c), piece = new Piece(null, id, kind, { dim }), list = prepare(piece.song, kind, dim); while (list.some((o) => !o.buffer && !o.broken)) await new Promise((r) => setTimeout(r, 30));
    const s = new Stage(m, piece.beat); piece.play = only ? { note: (role, ...rest) => { if (role === only) s.note(role, ...rest); }, hit: (...rest) => { if (only === 'drums') s.hit(...rest); } } : s; piece.level = strength; for (let t = 0.05; t < seconds;) t += piece.bar(t); return c.startRendering();
  },
  async effect(name) { const list = [...Array(CUES[name].many || 1).keys()].map((i) => cueOf(name, i)); while (list.some((o) => !o.buffer && !o.broken)) await new Promise((r) => setTimeout(r, 10)); return list.map((o) => o.buffer); },
};
