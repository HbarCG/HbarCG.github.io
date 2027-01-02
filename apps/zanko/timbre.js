// AFTERGLOW：音色の部品。楽器と効果音を、波形の足し算で作る「つくりかた」の一覧。
// 音のファイルは使わない。audio.js が裏で一度だけ焼いて（OfflineAudioContext）、あとはそれを鳴らすだけなので軽い。
// 曲そのものは score.js、鳴らすしくみは audio.js。

// 焼くときの作業台。b.osc / b.hiss / b.fm に、[[時刻, 値], …] の折れ線で音の高さと大きさを渡す
const noises = new Map();
function noiseBuffer(c) {
  if (!noises.has(c.sampleRate)) { const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1; noises.set(c.sampleRate, b); }
  return noises.get(c.sampleRate);
}
const line = (param, points, curve) => {
  if (typeof points === 'number') { param.value = points; return; }
  points.forEach(([t, v], i) => { const w = curve ? Math.max(0.0001, v) : v; if (!i) param.setValueAtTime(w, t); else if (curve === 'amp' && v > points[i - 1][1]) param.linearRampToValueAtTime(w, t); else if (curve) param.exponentialRampToValueAtTime(w, t); else param.linearRampToValueAtTime(w, t); });
};
const ends = (points) => (typeof points === 'number' ? [0, 99] : [points[0][0], points[points.length - 1][0]]);

export function bench(c) {
  const out = c.destination;
  const gain = (amp, to = out) => { const g = c.createGain(); line(g.gain, amp, 'amp'); g.connect(to); return g; };
  return {
    c, out, gain,
    osc(type, f, amp, { to = out, det = 0, vib } = {}) {
      const o = c.createOscillator(), [a, z] = ends(amp); o.type = type; o.detune.value = det; line(o.frequency, f, 'freq'); o.connect(gain(amp, to));
      if (vib) { const [rate, cents, late = 0] = vib, l = c.createOscillator(), g = c.createGain(); l.frequency.value = rate; line(g.gain, [[0, 0], [late + 0.01, late ? 0 : cents], [late + 0.4, cents]]); l.connect(g).connect(o.detune); l.start(0); }
      o.start(a); o.stop(z + 0.01); return o;
    },
    // type はフィルターの種類、f はその高さ
    hiss(amp, type, f, { q = 0.7, to = out } = {}) { const s = c.createBufferSource(), [a, z] = ends(amp), w = c.createBiquadFilter(); s.buffer = noiseBuffer(c); s.loop = true; w.type = type; w.Q.value = q; line(w.frequency, f, 'freq'); s.connect(w).connect(gain(amp, to)); s.start(a, Math.random() * 2.5); s.stop(z + 0.01); },
    // 鐘や金属の音。ratio は倍音のずれ、index は響きの派手さ
    fm(f, ratio, index, amp, { to = out } = {}) { const o = c.createOscillator(), m = c.createOscillator(), g = c.createGain(), [a, z] = ends(amp), base = typeof f === 'number' ? f : f[0][1]; line(o.frequency, f, 'freq'); m.frequency.value = base * ratio; line(g.gain, typeof index === 'number' ? index * base : index.map(([t, v]) => [t, v * base]), 'freq'); m.connect(g).connect(o.frequency); o.connect(gain(amp, to)); for (const n of [o, m]) { n.start(a); n.stop(z + 0.01); } },
    filter(type, f, { q = 0.7, db = 0, to = out } = {}) { const w = c.createBiquadFilter(); w.type = type; w.Q.value = q; w.gain.value = db; line(w.frequency, f, 'freq'); w.connect(to); return w; },
    pan(x, to = out) { const p = c.createStereoPanner(); p.pan.value = x; p.connect(to); return p; },
    drive(k, to = out) { const w = c.createWaveShaper(), v = new Float32Array(513); for (let i = 0; i < 513; i += 1) v[i] = Math.tanh((i / 256 - 1) * k); w.curve = v; w.oversample = '2x'; w.connect(to); return w; },
    lfo(rate, depth, param) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(param); o.start(0); },
  };
}

// ─────────────────────────────── 楽器
// roots：焼いておく高さ（あいだの音は速さを変えて鳴らす）。loop：のばす音。くりかえす長さ（秒）
// vol：曲の中での基準の大きさ。rel：離したあとの余韻

const rows = (a, b, step) => { const list = []; for (let n = a; n <= b; n += step) list.push(n); return list; };
// 人数のいる弦：少しずつずれた鋸波を左右に並べる
function crowd(b, f, n, { spread = 9, to, vib = 0, type = 'sawtooth' }) { for (let i = 0; i < n; i += 1) { const x = n > 1 ? (i / (n - 1)) * 2 - 1 : 0; b.osc(type, f, 0.3, { det: x * spread + (Math.random() - 0.5) * 3, to: b.pan(x * 0.8, to), vib: vib && [4.6 + Math.random() * 1.4, vib * (0.6 + Math.random() * 0.8)] }); } }
// はじいた弦（カープラス・ストロング）。bright は爪の固さ、damp は響きの長さ
function string(rate, seconds, f, bright, damp) {
  const out = new Float32Array(rate * seconds), n = Math.round(rate / f + 0.5), ring = new Float32Array(n); let last = 0;
  for (let i = 0; i < n; i += 1) { last += (Math.random() * 2 - 1 - last) * bright; ring[i] = last; }
  const pick = Math.round(n * 0.18), shaped = ring.map((v, i) => v - ring[(i + pick) % n] * 0.7);
  for (let i = 0, k = 0; i < out.length; i += 1) { const j = (k + 1) % n, v = shaped[k]; out[i] = v; shaped[k] = (v * 0.5 + shaped[j] * 0.5) * damp; k = j; }
  return { data: out, hz: rate / (n - 0.5) };   // 弦の長さは整数なので、実際の高さも返して、鳴らすときに合わせる
}
const partials = (b, f, list, to) => list.forEach(([ratio, amp, length, at = 0.002]) => f * ratio < 11000 && b.osc('sine', f * ratio, [[0, 0], [at, amp], [length, 0]], { to }));

export const INSTRUMENTS = {
  // 長くのばす音
  pad: { roots: rows(38, 74, 7), rate: 24000, loop: 4, stereo: true, vol: 0.5, rel: 1.6, make: (b, f) => { const w = b.filter('lowpass', Math.min(2600, 260 + f * 2.2), { q: 0.5 }); b.lfo(0.25, 90, w.frequency); crowd(b, f, 6, { spread: 13, to: w }); b.osc('sine', f / 2, 0.12, { to: w }); } },
  strings: { roots: rows(43, 85, 7), rate: 32000, loop: 3, stereo: true, vol: 0.5, rel: 0.5, make: (b, f) => { const w = b.filter('lowpass', Math.min(6000, 1400 + f * 3), { to: b.filter('highpass', 140) }), body = b.filter('peaking', 900, { db: 4, q: 1, to: w }); crowd(b, f, 7, { spread: 14, to: body, vib: 9 }); b.hiss(0.02, 'bandpass', Math.min(5000, f * 5), { to: w }); } },
  choir: { roots: rows(45, 73, 7), rate: 24000, loop: 3, stereo: true, vol: 0.5, rel: 0.9, make: (b, f) => { for (const [at, g, q] of [[620, 1, 6], [1060, 0.6, 8], [2500, 0.2, 9]]) { const w = b.filter('bandpass', at, { q, to: b.gain(g * 3) }); crowd(b, f, 5, { spread: 16, to: w, vib: 16 }); } b.hiss(0.015, 'bandpass', 2400, { q: 2 }); b.osc('sine', f, 0.14); } },
  brass: { roots: rows(41, 76, 7), rate: 32000, loop: 2, stereo: true, vol: 0.5, rel: 0.16, make: (b, f) => { const w = b.filter('lowpass', Math.min(5200, 700 + f * 4), { q: 1.1, to: b.filter('peaking', 1300, { db: 5, q: 1 }) }); crowd(b, f, 5, { spread: 8, to: w, vib: 5 }); b.osc('square', f / 2, 0.05, { to: w }); } },
  flute: { roots: rows(59, 87, 7), rate: 32000, loop: 2, vol: 0.5, rel: 0.25, make: (b, f) => { const vib = [5.1, 14]; b.osc('sine', f, 0.5, { vib }); b.osc('triangle', f, 0.22, { vib }); b.osc('sine', f * 2, 0.09, { vib }); b.hiss(0.11, 'bandpass', f * 1.5, { q: 2.5 }); b.hiss(0.02, 'highpass', 5000); } },
  reed: { roots: rows(48, 83, 7), rate: 32000, loop: 2, stereo: true, vol: 0.34, rel: 0.14, make: (b, f) => { const w = b.filter('lowpass', 2600 + f, { to: b.filter('peaking', 1100, { db: 5, q: 1.2 }) }); for (const [det, x] of [[-9, -0.5], [0, 0], [9, 0.5]]) { b.osc('sawtooth', f, 0.14, { det, to: b.pan(x, w) }); b.osc('square', f * 2, 0.04, { det: det * 1.4, to: b.pan(-x, w) }); } } },
  whale: { roots: rows(46, 81, 7), rate: 24000, loop: 3, vol: 0.5, rel: 0.9, make: (b, f) => { const w = b.filter('bandpass', f * 2.2, { q: 1.4 }); b.lfo(0.67, f * 0.9, w.frequency); b.osc('sawtooth', f, 0.25, { to: w, vib: [3.3, 26] }); b.osc('sine', f, 0.42, { vib: [3.3, 26] }); b.osc('sine', f * 1.5, 0.05, { vib: [3.3, 20] }); } },
  throat: { roots: rows(33, 61, 7), rate: 24000, loop: 3, vol: 0.5, rel: 0.25, make: (b, f) => { const d = b.drive(2.4), one = b.filter('bandpass', 420, { q: 5, to: d }), two = b.filter('bandpass', 1250, { q: 9, to: d }); b.lfo(1, 160, one.frequency); b.lfo(0.67, 420, two.frequency); for (const det of [-7, 6]) { b.osc('sawtooth', f, 0.5, { det, to: one }); b.osc('sawtooth', f, 0.5, { det, to: two }); } b.osc('sine', f, 0.2, { to: d }); } },
  drone: { roots: rows(33, 61, 7), rate: 24000, loop: 5, stereo: true, vol: 0.5, rel: 2, make: (b, f) => { [[1, 0.3], [1.006, 0.24], [1.5, 0.1], [2.76, 0.07], [3.01, 0.08], [5.4, 0.03]].forEach(([r, a], i) => { const g = b.gain(a, b.pan(i % 2 ? 0.6 : -0.6)); b.lfo(0.2 * (1 + (i % 3)), a * 0.6, g.gain); b.osc(i < 2 ? 'triangle' : 'sine', f * r, 1, { to: g }); }); b.hiss(0.05, 'bandpass', f * 6, { q: 5 }); } },

  // はじく・たたく音
  felt: { roots: rows(40, 88, 6), rate: 32000, len: 4.2, vol: 0.78, rel: 0.5, make: (b, f) => { const k = 2.2 * (220 / f) ** 0.4, w = b.filter('lowpass', [[0, 1100 + f * 3], [1.4, 500 + f * 1.4], [4, 400 + f]]); partials(b, f, [[1, 0.6, Math.min(4, k * 2)], [1.001, 0.3, Math.min(4.1, k * 2.2)], [2.002, 0.3, k], [3.008, 0.14, k * 0.7], [4.02, 0.08, k * 0.45], [5.04, 0.05, k * 0.3], [6.07, 0.03, k * 0.2]], w); b.hiss([[0, 0.12], [0.05, 0]], 'lowpass', 900); b.osc('sine', 92, [[0, 0], [0.002, 0.07], [0.09, 0]]); } },
  guitar: { roots: rows(38, 80, 6), rate: 32000, len: 3.4, vol: 0.9, rel: 0.25, raw: (rate, f) => string(rate, 3.4, f, 0.55, 0.9975) },
  harp: { roots: rows(45, 93, 6), rate: 32000, len: 2.8, vol: 0.85, rel: 0.5, raw: (rate, f) => string(rate, 2.8, f, 0.22, 0.9985) },
  kalimba: { roots: rows(52, 88, 6), rate: 32000, len: 1.7, vol: 0.45, rel: 0.4, make: (b, f) => { partials(b, f, [[1, 0.8, 1.6], [2, 0.06, 0.8], [5.42, 0.16, 0.18], [8.9, 0.05, 0.07]]); b.hiss([[0, 0.2], [0.018, 0]], 'bandpass', 2600); } },
  stone: { roots: rows(40, 82, 6), rate: 32000, len: 1.5, vol: 1, rel: 0.3, make: (b, f) => { partials(b, f, [[1, 0.8, 1.1], [2.76, 0.22, 0.34], [3.93, 0.2, 0.22], [9.2, 0.07, 0.06]]); b.hiss([[0, 0.5], [0.03, 0]], 'bandpass', 1500, { q: 1.5 }); } },
  glass: { roots: rows(52, 94, 6), rate: 32000, len: 3.6, stereo: true, vol: 0.36, rel: 0.8, make: (b, f) => { b.fm(f, 3.51, [[0, 1.6], [0.5, 0.25], [3, 0.02]], [[0, 0], [0.002, 0.4], [3.4, 0]], { to: b.pan(-0.35) }); b.fm(f * 1.003, 2.01, [[0, 0.7], [1, 0.1], [3, 0.02]], [[0, 0], [0.003, 0.35], [3.2, 0]], { to: b.pan(0.35) }); } },
  bass: { roots: rows(26, 50, 6), rate: 24000, len: 2.2, vol: 0.6, rel: 0.12, make: (b, f) => { const w = b.filter('lowpass', [[0, 900], [0.25, 320], [2, 140]], { q: 1 }); b.osc('sawtooth', f, [[0, 0], [0.005, 0.5], [2.1, 0]], { to: w }); b.osc('sine', f, [[0, 0], [0.005, 0.7], [2.1, 0]]); b.osc('triangle', f * 2, [[0, 0], [0.004, 0.2], [0.5, 0]]); } },
  growl: { roots: rows(26, 50, 6), rate: 32000, len: 0.6, vol: 0.5, rel: 0.05, make: (b, f) => { const w = b.filter('lowpass', [[0, 2200], [0.1, 700], [0.5, 200]], { q: 3, to: b.drive(2.2) }); for (const det of [-11, 0, 11]) b.osc('sawtooth', f, [[0, 0], [0.004, 0.3], [0.56, 0]], { det, to: w }); b.osc('sine', f, [[0, 0], [0.004, 0.5], [0.5, 0]]); } },
  spic: { roots: rows(38, 86, 6), rate: 32000, len: 0.42, stereo: true, vol: 0.5, rel: 0.06, make: (b, f) => { const w = b.filter('lowpass', [[0, 2600 + f * 2], [0.25, 700 + f]], { to: b.filter('peaking', 1000, { db: 4 }) }), env = b.gain([[0, 0], [0.012, 1], [0.4, 0]], w); crowd(b, f, 5, { spread: 13, to: env }); b.hiss([[0, 0.3], [0.03, 0]], 'bandpass', 2800, { to: w }); } },
};

// ─────────────────────────────── 太鼓と鳴りもの

const thud = (b, from, to, t, amp = 1) => b.osc('sine', [[0, from], [t * 0.35, to], [t, to * 0.9]], [[0, 0], [0.003, amp], [t, 0]]);
export const DRUMS = {
  kick: { len: 0.45, vol: 0.85, make: (b) => { thud(b, 170, 48, 0.4); b.hiss([[0, 0.25], [0.012, 0]], 'highpass', 2500); } },
  taiko: { len: 1.3, vol: 0.75, make: (b) => { const d = b.drive(1.6); b.osc('sine', [[0, 125], [0.09, 74], [1.2, 66]], [[0, 0], [0.003, 1], [1.2, 0]], { to: d }); b.osc('sine', [[0, 210], [0.05, 148], [0.4, 140]], [[0, 0], [0.003, 0.4], [0.4, 0]], { to: d }); b.hiss([[0, 0.7], [0.07, 0]], 'lowpass', [[0, 1800], [0.07, 300]], { to: d }); } },
  tom: { len: 0.6, vol: 0.75, make: (b) => { thud(b, 210, 112, 0.5, 0.9); b.osc('triangle', [[0, 320], [0.2, 190]], [[0, 0], [0.002, 0.2], [0.2, 0]]); b.hiss([[0, 0.35], [0.04, 0]], 'bandpass', 900); } },
  snare: { len: 0.4, vol: 0.85, make: (b) => { b.osc('triangle', [[0, 260], [0.06, 185]], [[0, 0], [0.002, 0.6], [0.14, 0]]); b.hiss([[0, 0.8], [0.06, 0.3], [0.32, 0]], 'highpass', 1600); b.hiss([[0, 0.5], [0.1, 0]], 'bandpass', 900); } },
  rim: { len: 0.12, vol: 0.7, make: (b) => { b.osc('triangle', [[0, 980], [0.05, 820]], [[0, 0], [0.001, 0.8], [0.07, 0]]); b.hiss([[0, 0.5], [0.014, 0]], 'bandpass', 3000); } },
  clack: { len: 0.25, vol: 0.8, make: (b) => { for (const [f, a] of [[610, 0.6], [1430, 0.4], [2610, 0.25]]) b.osc('sine', f, [[0, 0], [0.001, a], [0.14, 0]]); b.hiss([[0, 0.9], [0.03, 0]], 'bandpass', 1900, { q: 1.5 }); } },
  hat: { len: 0.09, vol: 0.42, make: (b) => b.hiss([[0, 0.9], [0.07, 0]], 'highpass', 7500) },
  shaker: { len: 0.13, vol: 0.5, make: (b) => b.hiss([[0, 0], [0.035, 0.8], [0.11, 0]], 'bandpass', 6200, { q: 1.2 }) },
  brush: { len: 0.3, vol: 0.5, make: (b) => b.hiss([[0, 0], [0.02, 0.7], [0.27, 0]], 'bandpass', 2900, { q: 0.6 }) },
  clang: { len: 1.5, vol: 0.4, stereo: true, make: (b) => { for (const [f, r, x] of [[310, 1.41, -0.5], [467, 2.76, 0.5], [220, 3.33, 0]]) b.fm(f, r, [[0, 3], [0.4, 0.6], [1.4, 0.1]], [[0, 0], [0.001, 0.4], [1.4, 0]], { to: b.pan(x) }); b.hiss([[0, 0.7], [0.03, 0]], 'highpass', 2500); } },
  crash: { len: 2.8, vol: 0.4, stereo: true, make: (b) => { for (const x of [-0.7, 0.7]) { b.hiss([[0, 0.7], [0.25, 0.3], [2.7, 0]], 'highpass', [[0, 3200], [2.7, 6000]], { to: b.pan(x) }); b.hiss([[0, 0.3], [1, 0]], 'bandpass', 5200, { q: 3, to: b.pan(-x) }); } } },
  swell: { len: 2, vol: 0.4, stereo: true, make: (b) => { for (const x of [-0.6, 0.6]) b.hiss([[0, 0], [1.9, 0.8], [1.98, 0]], 'bandpass', [[0, 900], [1.9, 6500]], { q: 0.8, to: b.pan(x) }); } },
  deep: { len: 3.2, vol: 0.9, stereo: true, make: (b) => { b.osc('sine', [[0, 92], [0.5, 40], [3, 31]], [[0, 0], [0.005, 1], [3.1, 0]]); for (const x of [-0.5, 0.5]) b.hiss([[0, 0.6], [0.12, 0.25], [2, 0]], 'lowpass', [[0, 1900], [2, 90]], { to: b.pan(x) }); } },
};

// ─────────────────────────────── 効果音
// vol：大きさ。many：少しずつちがう音をいくつ焼くか。wet：残響。gap：続けて鳴らせる間隔（秒）。key：いま流れている曲の調に合わせる
// ui：画面の音（宇宙の音とは別に鳴る）。高さは、ニ（D）を主音として書いてある

const D = (n) => 293.66 * 2 ** (n / 12);
const chime = (b, notes, step, length, amp = 0.35) => notes.forEach((n, i) => { const t = i * step, f = D(n); b.fm(f, 2.005, [[t, 0.9], [t + 0.25, 0.12], [t + length, 0.01]], [[t, 0], [t + 0.004, amp], [t + length, 0]], { to: b.pan(((i % 3) - 1) * 0.3) }); b.osc('sine', f * 2, [[t, 0], [t + 0.004, amp * 0.3], [t + length * 0.5, 0]]); });
const clunk = (b, t, f = 130, amp = 0.9) => { b.osc('sine', [[t, f * 1.7], [t + 0.05, f], [t + 0.2, f * 0.8]], [[t, 0], [t + 0.002, amp], [t + 0.2, 0]]); b.hiss([[t, amp], [t + 0.05, 0]], 'bandpass', 1300, { q: 1.2 }); b.fm(f * 5.3, 1.41, [[t, 2], [t + 0.2, 0.2]], [[t, 0], [t + 0.001, amp * 0.22], [t + 0.24, 0]]); };
const servo = (b, t, length, from, to, amp = 0.16) => { const w = b.filter('bandpass', [[t, from * 4], [t + length, to * 4]], { q: 2 }); b.osc('sawtooth', [[t, from], [t + length, to]], [[t, 0], [t + 0.03, amp], [t + length * 0.85, amp * 0.8], [t + length, 0]], { to: w }); b.osc('square', [[t, from * 2.01], [t + length, to * 2.01]], [[t, 0], [t + 0.03, amp * 0.3], [t + length, 0]], { to: w }); };
// 爆発：はじける音・胴・低い圧・ぱらぱら落ちる破片を重ねる
function blast(b, size, { crackle = 10 } = {}) {
  const d = b.drive(1.8), long = 0.7 + size * 0.75;
  b.hiss([[0, 1], [0.05, 0]], 'highpass', 1400, { to: d });
  for (const x of [-0.6, 0, 0.6]) b.hiss([[0, 0], [0.008, 0.8], [0.14, 0.35], [long * (0.8 + Math.random() * 0.3), 0]], 'lowpass', [[0, 3600 - size * 500], [0.2, 900], [long, 90]], { to: b.pan(x, d) });
  b.osc('sine', [[0, 150 - size * 20], [0.25, 46], [long, 28]], [[0, 0], [0.004, 1], [long, 0]], { to: d });
  for (let i = 0; i < crackle; i += 1) { const t = 0.12 + Math.random() ** 1.5 * long * 0.9, a = 0.35 * (1 - t / (long + 0.3)) * Math.random(); b.hiss([[t, 0], [t + 0.002, a + 0.02], [t + 0.03 + Math.random() * 0.08, 0]], 'bandpass', 500 + Math.random() * 3200, { q: 2, to: b.pan(Math.random() * 1.6 - 0.8) }); }
}
const zap = (b, from, to, t, { ratio = 1.5, index = 1.4, amp = 0.7, det = 0 } = {}) => b.fm([[0, from + det], [t * 0.5, to * 1.5], [t, to]], ratio, [[0, index], [t, 0.1]], [[0, 0], [0.002, amp], [t, 0]]);

export const CUES = {
  // 主砲。武器の系統ごとに変える（audio.js の voiceOf）
  'gun-pulse': { len: 0.3, vol: 0.3, many: 3, wet: 0.08, make: (b) => { zap(b, 1250 + Math.random() * 120, 210, 0.16); b.osc('sine', [[0, 260], [0.1, 80]], [[0, 0], [0.002, 0.6], [0.12, 0]]); b.hiss([[0, 0.5], [0.03, 0]], 'highpass', 2200); } },
  'gun-rivet': { len: 0.16, vol: 0.27, many: 4, wet: 0.05, make: (b) => { b.hiss([[0, 1], [0.035, 0]], 'bandpass', 1500 + Math.random() * 500); b.osc('triangle', [[0, 340 + Math.random() * 40], [0.05, 120]], [[0, 0], [0.001, 0.9], [0.08, 0]]); b.fm(1900, 1.7, 1.5, [[0, 0], [0.001, 0.16], [0.05, 0]]); } },
  'gun-scatter': { len: 0.6, vol: 0.4, many: 3, wet: 0.16, make: (b) => { const d = b.drive(2); b.hiss([[0, 1], [0.05, 0.5], [0.3, 0]], 'lowpass', [[0, 5200], [0.3, 300]], { to: d }); b.osc('sine', [[0, 190], [0.09, 62]], [[0, 0], [0.002, 1], [0.3, 0]], { to: d }); for (let i = 0; i < 5; i += 1) { const t = 0.01 + i * 0.012; b.fm(900 + Math.random() * 900, 1.3, 1, [[t, 0], [t + 0.001, 0.12], [t + 0.07, 0]]); } } },
  'gun-cannon': { len: 1.1, vol: 0.48, many: 2, wet: 0.24, make: (b) => { const d = b.drive(2.2); b.osc('sine', [[0, 210], [0.1, 58], [0.7, 38]], [[0, 0], [0.003, 1], [0.8, 0]], { to: d }); b.hiss([[0, 0.9], [0.1, 0.35], [0.9, 0]], 'lowpass', [[0, 3800], [0.9, 120]], { to: d }); zap(b, 620, 90, 0.3, { index: 2.5, amp: 0.4 }); } },
  'gun-rail': { len: 1.6, vol: 0.5, many: 2, wet: 0.4, make: (b) => { b.hiss([[0, 1], [0.02, 0.2], [0.5, 0]], 'highpass', 2600); zap(b, 5200, 130, 0.35, { ratio: 2.3, index: 2, amp: 0.6 }); b.osc('sine', [[0, 180], [0.12, 50], [0.6, 36]], [[0, 0], [0.002, 1], [0.7, 0]]); b.fm(1480, 1.414, [[0, 2], [1.4, 0.1]], [[0, 0], [0.002, 0.14], [1.5, 0]]); } },
  'gun-beam': { len: 0.34, vol: 0.27, many: 3, wet: 0.14, make: (b) => { const w = b.filter('bandpass', [[0, 4200], [0.25, 900]], { q: 1.6 }); for (const det of [-14, 0, 14]) b.osc('sawtooth', [[0, 980], [0.26, 420]], [[0, 0], [0.003, 0.5], [0.28, 0]], { det, to: w }); b.osc('sine', [[0, 490], [0.2, 180]], [[0, 0], [0.003, 0.4], [0.22, 0]]); } },
  'gun-warp': { len: 0.4, vol: 0.28, many: 3, wet: 0.2, make: (b) => { b.osc('square', [[0, 520], [0.3, 170]], [[0, 0], [0.004, 0.3], [0.32, 0]], { vib: [38, 260], to: b.filter('lowpass', 2400) }); b.osc('sine', [[0, 240], [0.25, 90]], [[0, 0], [0.003, 0.6], [0.28, 0]]); b.hiss([[0, 0.3], [0.06, 0]], 'bandpass', 2600, { q: 3 }); } },
  'gun-glass': { len: 0.6, vol: 0.26, many: 3, wet: 0.3, make: (b) => { zap(b, 2900, 1180, 0.1, { ratio: 3.5, index: 0.8, amp: 0.5 }); b.fm(1180, 3.51, [[0, 1.4], [0.5, 0.05]], [[0, 0], [0.002, 0.35], [0.55, 0]]); b.osc('sine', [[0, 300], [0.1, 120]], [[0, 0], [0.002, 0.4], [0.12, 0]]); } },
  'gun-fang': { len: 0.24, vol: 0.3, many: 3, wet: 0.08, make: (b) => { const d = b.drive(4, b.filter('lowpass', 3600)); for (const t of [0, 0.045]) b.osc('sawtooth', [[t, 420 + Math.random() * 60], [t + 0.07, 110]], [[t, 0], [t + 0.002, 0.8], [t + 0.08, 0]], { to: d }); b.hiss([[0, 0.5], [0.05, 0]], 'bandpass', 1800); } },
  // 敵の射撃。遠くで鳴るので、芯だけを残した音
  'far-light': { len: 0.22, vol: 0.24, many: 3, wet: 0.2, gap: 0.05, make: (b) => { zap(b, 760, 190, 0.14, { ratio: 1.01, index: 1.8 }); b.hiss([[0, 0.3], [0.03, 0]], 'bandpass', 1700); } },
  'far-heavy': { len: 0.7, vol: 0.36, many: 2, wet: 0.3, gap: 0.06, make: (b) => { b.osc('sine', [[0, 170], [0.12, 55]], [[0, 0], [0.003, 1], [0.5, 0]]); b.hiss([[0, 0.7], [0.5, 0]], 'lowpass', [[0, 1900], [0.5, 150]]); } },

  // 当たった音：防壁はガラス、船体は鉄
  'tick-shield': { len: 0.2, vol: 0.15, many: 3, gap: 0.04, make: (b) => { b.fm(1750 + Math.random() * 300, 1.5, 0.9, [[0, 0], [0.001, 0.6], [0.14, 0]]); b.hiss([[0, 0.3], [0.03, 0]], 'highpass', 4000); } },
  'tick-hull': { len: 0.22, vol: 0.22, many: 4, gap: 0.04, make: (b) => { b.fm(620 + Math.random() * 260, 1.73, [[0, 2.4], [0.16, 0.2]], [[0, 0], [0.001, 0.6], [0.17, 0]]); b.hiss([[0, 0.8], [0.03, 0]], 'bandpass', 2300); } },
  shield: { len: 0.6, vol: 0.34, many: 3, wet: 0.2, gap: 0.06, make: (b) => { b.fm([[0, 640], [0.3, 380]], 1.26, [[0, 2], [0.4, 0.1]], [[0, 0], [0.002, 0.6], [0.5, 0]], { to: b.pan(-0.3) }); b.osc('sine', [[0, 190], [0.2, 95]], [[0, 0], [0.003, 0.7], [0.25, 0]]); b.hiss([[0, 0.4], [0.3, 0]], 'bandpass', [[0, 3800], [0.3, 1200]], { q: 2, to: b.pan(0.3) }); } },
  hull: { len: 0.8, vol: 0.55, many: 3, wet: 0.14, gap: 0.07, make: (b) => { const d = b.drive(2.4); b.osc('sine', [[0, 140], [0.12, 52]], [[0, 0], [0.002, 1], [0.35, 0]], { to: d }); b.hiss([[0, 1], [0.05, 0.3], [0.3, 0]], 'lowpass', [[0, 2600], [0.3, 200]], { to: d }); for (const f of [233, 391, 617]) b.fm(f * (0.95 + Math.random() * 0.1), 1.41, [[0, 3], [0.5, 0.2]], [[0, 0], [0.001, 0.16], [0.6, 0]]); } },
  down: { len: 1.5, vol: 0.42, wet: 0.2, make: (b) => { const w = b.filter('lowpass', [[0, 3200], [1, 260]], { q: 4 }); for (const det of [-12, 12]) b.osc('sawtooth', [[0, 520], [1, 52]], [[0, 0], [0.005, 0.5], [1.1, 0]], { det, to: w }); b.hiss([[0, 0.9], [0.5, 0]], 'bandpass', [[0, 6000], [0.5, 900]], { q: 1.5 }); for (const t of [0.5, 0.72, 0.94]) b.osc('triangle', 1108, [[t, 0], [t + 0.005, 0.3], [t + 0.11, 0]]); } },
  bump: { len: 1, vol: 0.7, many: 2, wet: 0.16, make: (b) => { const d = b.drive(2.6); b.osc('sine', [[0, 110], [0.2, 42]], [[0, 0], [0.003, 1], [0.6, 0]], { to: d }); b.hiss([[0, 1], [0.5, 0]], 'lowpass', [[0, 1500], [0.5, 90]], { to: d }); b.osc('sawtooth', [[0.05, 190], [0.5, 120]], [[0.05, 0], [0.09, 0.12], [0.6, 0]], { vib: [23, 90], to: b.filter('bandpass', 900, { q: 4 }) }); } },
  crack: { len: 1, vol: 0.5, many: 3, wet: 0.2, gap: 0.06, make: (b) => { b.hiss([[0, 1], [0.06, 0.4], [0.5, 0]], 'lowpass', [[0, 2400], [0.5, 140]]); b.osc('sine', [[0, 120], [0.2, 50]], [[0, 0], [0.003, 0.8], [0.35, 0]]); for (let i = 0; i < 12; i += 1) { const t = 0.05 + Math.random() * 0.7; b.hiss([[t, 0], [t + 0.002, 0.4 * (1 - t)], [t + 0.03, 0]], 'bandpass', 700 + Math.random() * 1800, { q: 3, to: b.pan(Math.random() * 1.4 - 0.7) }); } } },
  boom: { len: 2, vol: 0.75, many: 3, stereo: true, wet: 0.35, make: (b) => blast(b, 1) },
  boomsmall: { len: 1.2, vol: 0.5, many: 2, stereo: true, wet: 0.25, gap: 0.08, make: (b) => blast(b, 0.3, { crackle: 4 }) },
  bigboom: { len: 5.5, vol: 1, many: 2, stereo: true, wet: 0.6, make: (b) => { blast(b, 2.4, { crackle: 30 }); for (const t of [0.28, 0.6, 1.05]) { b.hiss([[t, 0], [t + 0.01, 0.6], [t + 1.4, 0]], 'lowpass', [[t, 1800], [t + 1.4, 70]], { to: b.pan(Math.random() * 1.4 - 0.7) }); b.osc('sine', [[t, 110], [t + 0.3, 38]], [[t, 0], [t + 0.005, 0.5], [t + 0.9, 0]]); } b.osc('sine', [[0, 44], [5, 24]], [[0, 0], [0.3, 0.6], [5.2, 0]]); } },
  kill: { len: 0.7, vol: 0.2, wet: 0.4, key: true, make: (b) => chime(b, [12, 19], 0.07, 0.5) },

  // 誘導弾・強い一撃・回避
  missile: { len: 1.5, vol: 0.45, many: 2, stereo: true, wet: 0.2, make: (b) => { clunk(b, 0, 150, 0.5); for (const x of [-0.4, 0.4]) b.hiss([[0.05, 0], [0.12, 0.8], [1.35, 0]], 'bandpass', [[0.05, 500], [0.35, 2600], [1.35, 700]], { q: 1, to: b.pan(x) }); b.osc('sawtooth', [[0.05, 90], [0.5, 210], [1.2, 120]], [[0.05, 0], [0.14, 0.25], [1.2, 0]], { to: b.filter('lowpass', 900) }); } },
  warn: { len: 1.1, vol: 0.34, wet: 0.14, make: (b) => { const w = b.filter('lowpass', [[0, 700], [1, 4200]], { q: 5 }); for (const det of [-10, 10]) b.osc('sawtooth', [[0, 130], [1.02, 780]], [[0, 0], [0.9, 0.5], [1.05, 0]], { det, to: w }); for (let t = 0, step = 0.2; t < 0.98; t += step, step = Math.max(0.045, step * 0.8)) b.osc('square', 1318, [[t, 0], [t + 0.003, 0.16], [t + 0.035, 0]]); } },
  heavy: { len: 1.4, vol: 0.75, many: 2, wet: 0.34, make: (b) => { const d = b.drive(2.6); zap(b, 2400, 70, 0.5, { ratio: 1.41, index: 3, amp: 0.7 }); b.osc('sine', [[0, 170], [0.2, 44]], [[0, 0], [0.003, 1], [1, 0]], { to: d }); b.hiss([[0, 1], [0.7, 0]], 'lowpass', [[0, 6000], [0.7, 200]], { to: d }); } },
  dodge: { len: 0.7, vol: 0.5, many: 2, stereo: true, wet: 0.14, make: (b) => { b.hiss([[0, 0], [0.13, 1], [0.6, 0]], 'bandpass', [[0, 380], [0.16, 2900], [0.6, 500]], { q: 1.3, to: b.pan(-0.4) }); b.hiss([[0.03, 0], [0.19, 0.8], [0.65, 0]], 'bandpass', [[0.03, 500], [0.22, 3600], [0.65, 600]], { q: 1.6, to: b.pan(0.5) }); b.osc('sine', [[0, 75], [0.14, 155], [0.5, 60]], [[0, 0], [0.06, 0.6], [0.5, 0]]); } },
  perfect: { len: 1.9, vol: 0.5, stereo: true, wet: 0.5, key: true, make: (b) => { b.osc('sine', [[0, 190], [0.5, 42]], [[0, 0], [0.004, 0.9], [1.1, 0]]); b.hiss([[0, 0.5], [0.4, 0]], 'highpass', [[0, 7000], [0.4, 2500]]); chime(b, [12, 19, 24], 0.05, 1.4, 0.26); } },
  aim: { len: 0.09, vol: 0.1, gap: 0.18, make: (b) => { b.osc('sine', 1760, [[0, 0], [0.002, 0.7], [0.05, 0]]); b.hiss([[0, 0.3], [0.006, 0]], 'highpass', 5000); } },
  flyby: { len: 1.2, vol: 0.55, many: 3, wet: 0.2, gap: 0.3, make: (b) => { const f = 150 + Math.random() * 90, w = b.filter('lowpass', [[0, 500], [0.42, 2600], [1.1, 300]], { q: 1.4 }); b.osc('sawtooth', [[0, f * 1.35], [0.38, f * 1.3], [0.6, f * 0.85], [1.1, f * 0.78]], [[0, 0], [0.42, 0.5], [1.15, 0]], { to: w }); b.hiss([[0, 0], [0.42, 0.9], [1.15, 0]], 'bandpass', [[0, 700], [0.42, 1900], [1.1, 420]]); } },
  low: { len: 0.9, vol: 0.34, make: (b) => { for (const [t, a] of [[0, 1], [0.24, 0.7]]) b.osc('sine', [[t, 78], [t + 0.12, 46]], [[t, 0], [t + 0.012, a], [t + 0.26, 0]]); b.osc('triangle', 880, [[0, 0], [0.01, 0.1], [0.14, 0]]); } },

  // 飛ぶ・跳ぶ・港
  ignite: { len: 0.9, vol: 0.36, stereo: true, wet: 0.1, make: (b) => { b.osc('sine', [[0, 52], [0.1, 96], [0.7, 58]], [[0, 0], [0.02, 0.9], [0.8, 0]]); for (const x of [-0.4, 0.4]) b.hiss([[0, 0], [0.05, 0.8], [0.8, 0]], 'bandpass', [[0, 300], [0.12, 1700], [0.8, 420]], { q: 0.9, to: b.pan(x) }); } },
  charge: { len: 1.5, vol: 0.34, stereo: true, wet: 0.3, make: (b) => { const w = b.filter('lowpass', [[0, 300], [1.15, 3800]], { q: 3 }); for (const [m, x] of [[1, 0], [1.5, -0.5], [2.01, 0.5]]) b.osc('sawtooth', [[0, 55 * m], [1.15, 220 * m]], [[0, 0], [1, 0.3], [1.4, 0]], { to: b.pan(x, w) }); b.hiss([[0, 0], [1.1, 0.3], [1.35, 0]], 'bandpass', [[0, 500], [1.1, 5000]]); } },
  cruise: { len: 3, vol: 0.6, stereo: true, wet: 0.5, make: (b) => { b.osc('sine', [[0, 160], [0.4, 46], [2, 36]], [[0, 0], [0.005, 0.9], [2, 0]]); for (const x of [-0.7, 0.7]) b.hiss([[0, 0], [0.06, 0.8], [2.8, 0]], 'bandpass', [[0, 400], [0.5, 4200], [2.8, 900]], { q: 0.8, to: b.pan(x) }); for (const [m, x] of [[1, -0.4], [1.5, 0.4], [2, 0]]) b.osc('triangle', [[0, 110 * m], [0.6, 440 * m], [2.4, 430 * m]], [[0, 0], [0.3, 0.14], [2.6, 0]], { to: b.pan(x) }); } },
  cruiseoff: { len: 1.4, vol: 0.4, stereo: true, wet: 0.3, make: (b) => { for (const x of [-0.5, 0.5]) b.hiss([[0, 0.7], [1.2, 0]], 'bandpass', [[0, 3600], [1.2, 220]], { to: b.pan(x) }); b.osc('triangle', [[0, 420], [1, 62]], [[0, 0], [0.01, 0.4], [1.1, 0]]); } },
  jump: { len: 6, vol: 0.85, stereo: true, wet: 0.7, make: (b) => { const w = b.filter('lowpass', [[0, 200], [1.45, 5200], [5, 300]], { q: 3 }); for (const [m, x] of [[1, 0], [1.006, -0.6], [1.5, 0.6], [2, -0.2], [3.01, 0.3]]) b.osc('sawtooth', [[0, 41 * m], [1.45, 164 * m], [1.6, 82 * m], [5, 41 * m]], [[0, 0], [1.42, 0.26], [1.6, 0.12], [5.2, 0]], { to: b.pan(x, w) }); b.hiss([[0, 0], [1.44, 0.7], [1.5, 0.05]], 'bandpass', [[0, 250], [1.45, 6500]]); b.osc('sine', [[1.48, 130], [1.9, 34], [5, 26]], [[1.48, 0], [1.49, 1], [5, 0]]); for (const x of [-0.8, 0.8]) b.hiss([[1.48, 0], [1.5, 0.9], [5.4, 0]], 'lowpass', [[1.48, 7000], [2.2, 1500], [5.4, 120]], { to: b.pan(x) }); } },
  dockin: { len: 3.2, vol: 0.5, stereo: true, wet: 0.4, make: (b) => { servo(b, 0, 0.5, 150, 92); clunk(b, 0.55, 74, 1); clunk(b, 0.78, 96, 0.6); for (const x of [-0.5, 0.5]) b.hiss([[0.9, 0], [1, 0.55], [2.7, 0]], 'highpass', [[0.9, 1700], [2.7, 4200]], { to: b.pan(x) }); b.osc('sine', [[0, 62], [2.6, 38]], [[0, 0], [0.3, 0.4], [2.8, 0]]); } },
  undock: { len: 2.8, vol: 0.5, stereo: true, wet: 0.4, make: (b) => { clunk(b, 0, 92, 0.9); clunk(b, 0.17, 70, 0.9); b.hiss([[0.15, 0], [0.22, 0.6], [1.1, 0]], 'highpass', 2200, { to: b.pan(-0.4) }); servo(b, 0.25, 0.5, 80, 150); b.osc('sine', [[0.5, 40], [1.4, 84], [2.6, 56]], [[0.5, 0], [1.1, 0.7], [2.6, 0]]); b.hiss([[0.5, 0], [1.2, 0.6], [2.6, 0]], 'lowpass', [[0.5, 200], [1.3, 1500], [2.6, 240]], { to: b.pan(0.3) }); } },
  scoop: { len: 0.6, vol: 0.34, wet: 0.14, key: true, make: (b) => { b.hiss([[0, 0], [0.1, 0.5], [0.17, 0]], 'bandpass', [[0, 500], [0.16, 2600]], { q: 2 }); clunk(b, 0.15, 190, 0.45); b.fm(D(19), 2, 0.5, [[0.15, 0], [0.155, 0.18], [0.5, 0]]); } },

  // 画面
  press: { len: 0.1, vol: 0.16, many: 3, ui: true, make: (b) => { b.osc('sine', [[0, 1500], [0.03, 980]], [[0, 0], [0.001, 0.7], [0.045, 0]]); b.hiss([[0, 0.5], [0.012, 0]], 'bandpass', 3800); } },
  tab: { len: 0.2, vol: 0.17, ui: true, make: (b) => { b.hiss([[0, 0], [0.03, 0.5], [0.14, 0]], 'bandpass', [[0, 1600], [0.13, 5200]], { q: 1.4 }); b.osc('sine', [[0, 620], [0.06, 930]], [[0, 0], [0.004, 0.5], [0.12, 0]]); } },
  open: { len: 0.5, vol: 0.2, ui: true, stereo: true, wet: 0.2, key: true, make: (b) => { b.hiss([[0, 0], [0.1, 0.5], [0.36, 0]], 'bandpass', [[0, 800], [0.28, 5200]], { q: 1 }); chime(b, [0, 7], 0.05, 0.3, 0.22); } },
  close: { len: 0.4, vol: 0.18, ui: true, stereo: true, wet: 0.15, key: true, make: (b) => { b.hiss([[0, 0], [0.03, 0.5], [0.26, 0]], 'bandpass', [[0, 4600], [0.25, 700]], { q: 1 }); chime(b, [7, 0], 0.045, 0.24, 0.18); } },
  page: { len: 0.16, vol: 0.12, many: 3, ui: true, make: (b) => { b.hiss([[0, 0], [0.02, 0.7], [0.12, 0]], 'bandpass', 2400 + Math.random() * 900, { q: 0.8 }); } },
  no: { len: 0.35, vol: 0.24, ui: true, make: (b) => { const w = b.filter('lowpass', 1100); for (const t of [0, 0.12]) { b.osc('square', 146, [[t, 0], [t + 0.004, 0.5], [t + 0.1, 0]], { to: w }); b.osc('square', 155, [[t, 0], [t + 0.004, 0.4], [t + 0.1, 0]], { to: w }); } } },
  ring: { len: 1.9, vol: 0.34, ui: true, stereo: true, wet: 0.5, key: true, make: (b) => chime(b, [0, 7, 12, 19], 0.075, 1.5) },
  loot: { len: 0.7, vol: 0.28, ui: true, wet: 0.2, key: true, make: (b) => { clunk(b, 0, 170, 0.35); chime(b, [7, 12], 0.05, 0.5, 0.28); } },
  coin: { len: 1, vol: 0.28, ui: true, stereo: true, wet: 0.25, key: true, make: (b) => { for (let i = 0; i < 7; i += 1) { const t = i * 0.035 + Math.random() * 0.01; b.fm(D(24 + [0, 7, 12, 7, 12, 19, 12][i]), 2.76, 0.7, [[t, 0], [t + 0.001, 0.2], [t + 0.16, 0]], { to: b.pan(Math.random() - 0.5) }); } chime(b, [12, 19], 0.24, 0.55, 0.16); } },
  fit: { len: 0.9, vol: 0.36, many: 2, ui: true, wet: 0.16, make: (b) => { servo(b, 0, 0.2, 180, 330); clunk(b, 0.22, 140, 0.8); servo(b, 0.34, 0.14, 420, 380, 0.1); clunk(b, 0.5, 210, 0.45); } },
  upgrade: { len: 1.9, vol: 0.38, ui: true, stereo: true, wet: 0.35, key: true, make: (b) => { servo(b, 0, 0.3, 120, 360); clunk(b, 0.32, 120, 0.8); const w = b.filter('lowpass', [[0.3, 500], [0.9, 5000]], { q: 2 }); for (const n of [-12, -5, 0]) b.osc('sawtooth', D(n), [[0.32, 0], [0.5, 0.12], [1.6, 0]], { to: w }); chime(b, [0, 12, 19], 0.42, 0.9, 0); chime(b, [12, 19, 24], 0.1, 1.5, 0.12); } },
  repair: { len: 1.3, vol: 0.32, ui: true, wet: 0.2, make: (b) => { for (const t of [0, 0.16, 0.42]) { b.hiss([[t, 0], [t + 0.01, 0.5], [t + 0.12, 0]], 'highpass', 4200); b.osc('sawtooth', 98, [[t, 0], [t + 0.01, 0.3], [t + 0.12, 0]], { vib: [47, 400], to: b.filter('bandpass', 2200) }); } servo(b, 0.6, 0.3, 200, 300); clunk(b, 0.92, 160, 0.6); } },
  // 仲間・乗りかえ・設計図の完成・章・ライセンスには、主題のはじめの三つの音（5・1・2）を使う
  board: { len: 2.4, vol: 0.36, ui: true, stereo: true, wet: 0.5, key: true, make: (b) => { clunk(b, 0, 84, 0.6); b.osc('sine', [[0.05, 46], [0.9, 92], [2, 60]], [[0.05, 0], [0.5, 0.5], [2, 0]]); chime(b, [-5, 0, 2], 0.14, 1.7, 0.28); } },
  license: { len: 4, vol: 0.44, ui: true, stereo: true, wet: 0.5, key: true, make: (b) => { const w = b.filter('lowpass', [[0, 900], [0.9, 4200], [3.6, 600]]); [[-5, 0, 0.34], [0, 0.34, 0.12], [2, 0.46, 3]].forEach(([n, t, l]) => { for (const [k, x] of [[n, 0], [n - 12, -0.4], [n + 7, 0.4]]) for (const det of [-7, 7]) b.osc('sawtooth', D(k), [[t, 0], [t + 0.03, 0.12], [t + l, 0]], { det, to: b.pan(x, w) }); }); b.osc('sine', [[0.46, 110], [0.8, 48]], [[0.46, 0], [0.465, 0.7], [2, 0]]); chime(b, [14, 19, 26], 0.12, 2.4, 0.14); } },
  made: { len: 5, vol: 0.48, ui: true, stereo: true, wet: 0.5, key: true, make: (b) => { servo(b, 0, 0.4, 90, 260); clunk(b, 0.45, 70, 1); clunk(b, 0.7, 90, 0.8); const w = b.filter('lowpass', [[0.8, 600], [1.8, 4600], [4.6, 500]]); [[-5, 0.9, 0.3], [0, 1.2, 0.14], [2, 1.34, 0.5], [7, 1.84, 2.8]].forEach(([n, t, l]) => { for (const [k, x] of [[n, 0], [n - 12, -0.4], [n + 12, 0.4]]) for (const det of [-8, 8]) b.osc('sawtooth', D(k), [[t, 0], [t + 0.03, 0.1], [t + l, 0]], { det, to: b.pan(x, w) }); }); b.osc('sine', [[1.84, 120], [2.2, 44]], [[1.84, 0], [1.845, 0.8], [3.8, 0]]); } },
  plan: { len: 1.8, vol: 0.34, ui: true, stereo: true, wet: 0.6, key: true, make: (b) => { b.hiss([[0, 0], [0.5, 0.25], [1.4, 0]], 'bandpass', [[0, 1400], [1, 6200]], { q: 3 }); chime(b, [14, 12, 19, 26], 0.11, 1.2, 0.26); } },
  signal: { len: 2.2, vol: 0.26, stereo: true, wet: 0.7, key: true, make: (b) => { for (const [t, a] of [[0, 0.5], [0.5, 0.25], [1, 0.1]]) b.fm(D(12), 1.002, 0.3, [[t, 0], [t + 0.01, a], [t + 0.9, 0]], { to: b.pan(t - 0.5) }); } },
  alarm: { len: 1.5, vol: 0.34, wet: 0.2, gap: 0.8, make: (b) => { const w = b.filter('lowpass', 2400, { q: 2 }); for (const t of [0, 0.42, 0.84]) for (const [f, a] of [[466, 0.4], [311, 0.35]]) b.osc('sawtooth', [[t, f], [t + 0.3, f * 1.19]], [[t, 0], [t + 0.02, a], [t + 0.34, 0]], { to: w }); } },
  // 通信：無線のひらく音。機械の声（セブン）だけは、澄んだ二つの音
  radio: { len: 0.4, vol: 0.2, many: 3, ui: true, make: (b) => { const w = b.filter('bandpass', 1900, { q: 0.9 }); b.hiss([[0, 0.7], [0.05, 0.25], [0.17, 0.3], [0.19, 0]], 'highpass', 900, { to: w }); b.osc('square', 1180, [[0.02, 0], [0.024, 0.1], [0.07, 0]], { to: w }); } },
  seven: { len: 0.8, vol: 0.17, ui: true, wet: 0.35, key: true, make: (b) => { b.osc('sine', D(19), [[0, 0], [0.004, 0.5], [0.2, 0]]); b.osc('sine', D(24), [[0.1, 0], [0.104, 0.5], [0.6, 0]]); b.osc('sine', D(36), [[0.1, 0], [0.104, 0.06], [0.3, 0]]); } },
  chapter: { len: 7, vol: 0.6, stereo: true, wet: 0.8, key: true, make: (b) => { b.osc('sine', [[0, 82], [0.6, 37], [6, 30]], [[0, 0], [0.006, 1], [5, 0]]); b.hiss([[0, 0.5], [1.6, 0]], 'lowpass', [[0, 2200], [1.6, 90]]); const w = b.filter('lowpass', [[0, 300], [1.8, 2400], [6.5, 260]], { q: 1 }); for (const [n, x] of [[-24, 0], [-12, -0.5], [-5, 0.5], [0, -0.2], [2, 0.3]]) for (const det of [-9, 9]) b.osc('sawtooth', D(n), [[0.1, 0], [1.6, 0.12], [6.6, 0]], { det, to: b.pan(x, w) }); } },
  // 帝星が消える：いちど息をのみ、音のない圧だけが来て、すべてが遠くなる
  nova: { len: 15, vol: 0.9, rate: 16000, stereo: true, wet: 0.6, make: (b) => { b.hiss([[0, 0], [2.3, 0.4], [2.42, 0]], 'bandpass', [[0, 200], [2.4, 5200]]); b.osc('sine', [[2.5, 64], [6, 30], [13, 22]], [[2.5, 0], [2.9, 1], [13.5, 0]]); for (const x of [-0.8, 0.8]) b.hiss([[2.5, 0], [3.4, 0.7], [12, 0]], 'lowpass', [[2.5, 90], [3.6, 1700], [12, 60]], { to: b.pan(x) }); for (const [f, x] of [[880, -0.5], [1318, 0.5]]) b.osc('sine', [[3, f], [14, f * 0.94]], [[3, 0], [7, 0.05], [14.5, 0]], { to: b.pan(x), vib: [0.6, 20] }); } },

  // 港や宇宙の遠い物音（audio.js の AMBIENCE が、ときどき鳴らす）
  'at-clank': { len: 1.4, vol: 0.2, many: 3, wet: 1, make: (b) => { const f = 70 + Math.random() * 120; clunk(b, 0, f, 0.8); if (Math.random() < 0.6) clunk(b, 0.2 + Math.random() * 0.3, f * 1.2, 0.5); } },
  'at-servo': { len: 1.8, vol: 0.12, many: 2, wet: 0.9, make: (b) => { servo(b, 0, 1.1, 90 + Math.random() * 60, 150, 0.5); clunk(b, 1.2, 100, 0.5); } },
  'at-pa': { len: 2.2, vol: 0.12, wet: 1, key: true, make: (b) => chime(b, [12, 7, 9, 0].slice(0, 3), 0.34, 1.2) },
  'at-steam': { len: 2, vol: 0.12, many: 2, wet: 0.8, make: (b) => b.hiss([[0, 0], [0.1, 0.6], [1.8, 0]], 'highpass', [[0, 1800], [1.8, 3800]]) },
  'at-drip': { len: 0.7, vol: 0.18, many: 4, wet: 1, make: (b) => { const f = 620 + Math.random() * 700; b.osc('sine', [[0, f], [0.07, f * 1.9]], [[0, 0], [0.003, 0.7], [0.1, 0]]); } },
  'at-hammer': { len: 1.6, vol: 0.18, many: 2, wet: 1, make: (b) => { for (const t of [0, 0.5, 1]) { b.fm(410 + Math.random() * 20, 2.76, [[t, 2], [t + 0.4, 0.1]], [[t, 0], [t + 0.001, 0.5], [t + 0.45, 0]]); b.hiss([[t, 0.5], [t + 0.02, 0]], 'bandpass', 2000); } } },
  'at-bird': { len: 1.3, vol: 0.12, many: 4, wet: 0.9, make: (b) => { for (let i = 0, t = 0; i < 2 + Math.random() * 3; i += 1, t += 0.16 + Math.random() * 0.12) { const f = 1900 + Math.random() * 1500; b.osc('sine', [[t, f], [t + 0.05, f * 1.4], [t + 0.12, f * 0.9]], [[t, 0], [t + 0.02, 0.5], [t + 0.13, 0]]); } } },
  'at-crystal': { len: 3, vol: 0.14, many: 4, stereo: true, wet: 1, key: true, make: (b) => { const n = [12, 19, 24, 26, 31][Math.floor(Math.random() * 5)]; b.fm(D(n), 3.51, [[0, 1.2], [2, 0.05]], [[0, 0], [0.003, 0.5], [2.8, 0]], { to: b.pan(Math.random() - 0.5) }); } },
  'at-growl': { len: 2.2, vol: 0.2, many: 2, wet: 0.9, make: (b) => { const w = b.filter('bandpass', [[0, 300], [0.8, 760], [2, 260]], { q: 3, to: b.drive(3) }), f = 62 + Math.random() * 20; b.osc('sawtooth', [[0, f], [0.7, f * 1.5], [2, f * 0.8]], [[0, 0], [0.5, 0.7], [2, 0]], { vib: [21, 120], to: w }); } },
  'at-spark': { len: 0.9, vol: 0.16, many: 4, wet: 0.5, make: (b) => { for (let i = 0; i < 9; i += 1) { const t = Math.random() ** 2 * 0.7; b.hiss([[t, 0], [t + 0.001, Math.random() * 0.8], [t + 0.02, 0]], 'highpass', 2600, { to: b.pan(Math.random() * 1.6 - 0.8) }); } } },
  'at-groan': { len: 4, vol: 0.2, many: 2, stereo: true, wet: 1, make: (b) => { const f = 48 + Math.random() * 30; for (const [r, x] of [[1, -0.5], [1.06, 0.5], [2.4, 0]]) b.osc('sawtooth', [[0, f * r], [1.8, f * r * 0.8], [3.8, f * r * 1.1]], [[0, 0], [1.4, 0.3], [3.9, 0]], { to: b.pan(x, b.filter('bandpass', 420, { q: 4 })) }); } },
  'at-ping': { len: 2.6, vol: 0.1, many: 2, stereo: true, wet: 1, key: true, make: (b) => { const n = [0, 7, 12][Math.floor(Math.random() * 3)]; for (const t of [0, 0.42, 0.84]) b.osc('sine', D(n + 12), [[t, 0], [t + 0.01, 0.5 * 0.45 ** (t / 0.42)], [t + 0.7, 0]], { to: b.pan(t - 0.4) }); } },
};
