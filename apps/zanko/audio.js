// AFTERGLOW：音。音のファイルは使わず、ブラウザの Web Audio API でその場で作る。
// 題の画面の「音」で入れる・切るを選べる（設定はこの端末に覚えさせる）。
const KEY = 'zanko-sound';
let context = null, master, hall, engine = null, on = true, mood = 'calm', bar = 0, nextBar = 0, hush = false;
try { on = localStorage.getItem(KEY) !== '0'; } catch { on = true; }
export const isOn = () => on;

function noise(seconds, shape = () => 1) {
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * shape(i / data.length);
  return buffer;
}
// 人が画面に触れたときに呼ぶ（ブラウザは、触れる前に音を出すことを禁じている）
export function wake() {
  if (!on) return;
  if (!context) {
    const Context = window.AudioContext || window.webkitAudioContext; if (!Context) return;
    context = new Context();
    const limit = context.createDynamicsCompressor(); master = context.createGain(); master.gain.value = 0.5; master.connect(limit).connect(context.destination);
    const reverb = context.createConvolver(); reverb.buffer = noise(3.6, (t) => (1 - t) ** 3); hall = context.createGain(); hall.gain.value = 0.5; hall.connect(reverb).connect(master);
    const source = context.createBufferSource(); source.buffer = noise(2); source.loop = true;
    const low = context.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 180; const volume = context.createGain(); volume.gain.value = 0;
    const hum = context.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 46; const humGain = context.createGain(); humGain.gain.value = 0.16;
    source.connect(low); hum.connect(humGain).connect(low); low.connect(volume).connect(master); source.start(); hum.start(); engine = { low, volume, hum };
    setInterval(compose, 200);
  }
  if (context.state === 'suspended') context.resume();
}
export function setOn(value) { on = value; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* 保存できなくても遊べる */ } if (on) wake(); else context?.suspend(); }

// 機関の音。power は0〜2
export function drive(power) { if (!engine || !on) return; const t = context.currentTime; engine.volume.gain.setTargetAtTime(hush ? 0 : power * 0.13, t, 0.15); engine.low.frequency.setTargetAtTime(110 + power * 330, t, 0.2); engine.hum.frequency.setTargetAtTime(38 + power * 26, t, 0.2); }

function tone(freq, t, length, { type = 'sine', volume = 0.2, slide = 1, wet = 0, attack = 0.005 } = {}) {
  const o = context.createOscillator(), g = context.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + length);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(volume, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + length); o.connect(g); g.connect(master); if (wet) { const w = context.createGain(); w.gain.value = wet; g.connect(w).connect(hall); } o.start(t); o.stop(t + length + 0.05);
}
function hiss(t, length, volume, from, to = from, { type = 'lowpass', wet = 0 } = {}) {
  const s = context.createBufferSource(), f = context.createBiquadFilter(), g = context.createGain(); s.buffer = noise(length, (x) => (1 - x) ** 2); f.type = type; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + length); g.gain.value = volume; s.connect(f).connect(g); g.connect(master); if (wet) { const w = context.createGain(); w.gain.value = wet; g.connect(w).connect(hall); } s.start(t);
}
const CUES = {
  shot: (t, v, tier) => { tone(900 - tier * 60, t, 0.13, { type: 'sawtooth', volume: 0.07 * v, slide: 0.2 }); hiss(t, 0.06, 0.1 * v, 3000, 900); },
  far: (t, v) => tone(620, t, 0.12, { type: 'square', volume: 0.035 * v, slide: 0.25 }),
  tick: (t) => tone(2100, t, 0.035, { type: 'triangle', volume: 0.06 }),
  shield: (t) => { tone(520, t, 0.16, { type: 'triangle', volume: 0.13, slide: 0.5 }); hiss(t, 0.1, 0.12, 2400, 600); },
  hull: (t) => { hiss(t, 0.25, 0.55, 900, 120); tone(110, t, 0.2, { type: 'square', volume: 0.14, slide: 0.5 }); },
  down: (t) => { for (let i = 0; i < 3; i += 1) tone(740, t + i * 0.16, 0.1, { type: 'square', volume: 0.07 }); tone(300, t, 0.6, { type: 'sawtooth', volume: 0.1, slide: 0.25 }); },
  bump: (t) => { hiss(t, 0.35, 0.8, 500, 70); tone(70, t, 0.3, { volume: 0.4, slide: 0.5 }); },
  boom: (t, v) => { hiss(t, 1.1, 1 * v, 1800, 60, { wet: 0.5 }); tone(95, t, 0.7, { volume: 0.5 * v, slide: 0.3 }); },
  bigboom: (t, v) => { for (let i = 0; i < 5; i += 1) hiss(t + i * 0.22, 1.8, 0.8 * v, 1200, 45, { wet: 0.8 }); tone(60, t, 2.4, { volume: 0.7 * v, slide: 0.35, wet: 0.6 }); },
  crack: (t, v) => hiss(t, 0.5, 0.7 * v, 700, 90),
  missile: (t) => { hiss(t, 0.8, 0.4, 600, 2600, { type: 'bandpass' }); tone(160, t, 0.5, { type: 'sawtooth', volume: 0.08, slide: 1.8 }); },
  charge: (t) => { tone(90, t, 1.1, { type: 'sawtooth', volume: 0.1, slide: 4 }); tone(180, t, 1.1, { volume: 0.12, slide: 4 }); },
  cruise: (t) => hiss(t, 1.4, 0.5, 200, 2400, { type: 'bandpass', wet: 0.5 }),
  jump: (t) => { hiss(t, 3, 0.9, 120, 3800, { type: 'bandpass', wet: 0.9 }); tone(55, t, 2.6, { type: 'sawtooth', volume: 0.16, slide: 6, wet: 0.5 }); },
  ring: (t) => [659, 880, 1318].forEach((f, i) => tone(f, t + i * 0.07, 0.6, { volume: 0.12, wet: 0.6 })),
  loot: (t) => [784, 1175].forEach((f, i) => tone(f, t + i * 0.05, 0.16, { type: 'triangle', volume: 0.1 })),
  coin: (t) => [988, 1318, 1568].forEach((f, i) => tone(f, t + i * 0.06, 0.25, { type: 'triangle', volume: 0.09, wet: 0.3 })),
  press: (t) => tone(1200, t, 0.03, { type: 'triangle', volume: 0.05 }),
  no: (t) => tone(190, t, 0.14, { type: 'square', volume: 0.05 }),
  comm: (t) => { tone(1400, t, 0.05, { type: 'square', volume: 0.025 }); tone(1750, t + 0.06, 0.05, { type: 'square', volume: 0.025 }); },
  dodge: (t) => hiss(t, 0.45, 0.55, 500, 3200, { type: 'bandpass' }),
  warn: (t) => { tone(740, t, 0.9, { type: 'square', volume: 0.045, slide: 1.9 }); tone(370, t, 0.9, { type: 'sawtooth', volume: 0.05, slide: 1.9 }); },
  heavy: (t, v) => { hiss(t, 0.4, 0.7 * v, 3000, 200); tone(120, t, 0.4, { type: 'sawtooth', volume: 0.2 * v, slide: 0.4 }); },
  alarm: (t) => [0, 0.3, 0.6].forEach((d) => tone(560, t + d, 0.22, { type: 'square', volume: 0.06, slide: 0.75 })),
  chapter: (t) => [110, 165, 220, 277].forEach((f, i) => tone(f, t + i * 0.28, 4, { type: 'triangle', volume: 0.14, wet: 0.9, attack: 0.4 })),
  nova: (t) => { tone(36, t + 2.5, 9, { volume: 0.6, slide: 0.7, attack: 3, wet: 0.5 }); [1318, 988, 880, 659, 440].forEach((f, i) => tone(f, t + 8 + i * 1.5, 5, { volume: 0.09, wet: 1, attack: 0.3 })); },
};
// loud は0〜1。遠くの音ほど小さく
export function cue(name, loud = 1, extra = 1) { if (on && context?.state === 'running' && loud > 0.02) CUES[name]?.(context.currentTime + 0.005, loud, extra); }

// 曲：長い和音の上に、まばらな旋律。戦いでは低い拍を足す
const CHORDS = { calm: [[45, 52, 57, 60, 64], [41, 48, 57, 60, 65], [36, 48, 55, 59, 64], [43, 50, 55, 59, 62]], dock: [[41, 53, 57, 60, 64], [43, 50, 55, 59, 64], [45, 52, 55, 60, 64], [40, 52, 55, 59, 62]], fight: [[38, 50, 53, 57, 60], [34, 46, 53, 58, 62], [36, 48, 51, 55, 60], [33, 45, 52, 57, 61]] };
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
export function setMood(name) { if (mood !== name) { mood = name; if (name === 'fight') nextBar = Math.min(nextBar, (context?.currentTime || 0) + 0.3); } }
export function setHush(value) { hush = value; }
function compose() {
  if (!on || context.state !== 'running' || document.hidden || hush) return;
  const now = context.currentTime; if (nextBar > now + 0.4) return;
  const t = Math.max(now + 0.05, nextBar), fight = mood === 'fight', length = fight ? 3.2 : 7.5, chord = CHORDS[mood][bar % 4];
  chord.forEach((n, i) => { for (const d of [0.997, 1.003]) tone(hz(n) * d, t, length * 1.25, { type: i ? 'triangle' : 'sawtooth', volume: i ? 0.022 : 0.03, attack: fight ? 0.15 : 2, wet: 0.5 }); });
  if (fight) for (let i = 0; i < 16; i += 1) { const at = t + i * 0.2; if (i % 4 === 0 || i % 16 === 10) { tone(78, at, 0.16, { volume: 0.34, slide: 0.45 }); } if (i % 2) hiss(at, 0.05, 0.07, 7000, 5000, { type: 'highpass' }); tone(hz(chord[0] + (i % 8 === 7 ? 3 : i % 4 === 2 ? 7 : 0)), at, 0.17, { type: 'sawtooth', volume: 0.055 }); }
  else for (let i = 0; i < 5; i += 1) if (Math.random() < 0.55) tone(hz(chord[1 + Math.floor(Math.random() * 4)] + 12 * (1 + Math.floor(Math.random() * 2))), t + i * 1.4 + Math.random() * 0.5, 2.6, { volume: 0.045, wet: 0.9, attack: 0.02 });
  nextBar = t + length; bar += 1;
}
