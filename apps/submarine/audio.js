// 無音潜航：音。音のファイルは使わず、ブラウザの Web Audio API でその場で作る。
// はじめは切ってあり、「音」ボタンで入れる（設定はこの端末に覚えさせる）。
const KEY = 'submarine-sound';
let context = null;
let master;
let sea;            // 海の残響を通す入口
let loops = null;
let on = false;
try { on = localStorage.getItem(KEY) === '1'; } catch { on = false; }
export const isOn = () => on;

function noiseBuffer(seconds, shape = () => 1) {
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * shape(i / data.length);
  return buffer;
}

// 人が画面に触れたときに呼ぶ（ブラウザは、触れる前に音を出すことを禁じている）
export function wake() {
  if (!on) return;
  if (!context) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    context = new Context();
    const limit = context.createDynamicsCompressor();
    master = context.createGain();
    master.gain.value = 0.55;
    master.connect(limit).connect(context.destination);
    // 長く尾を引く、こもった残響
    const reverb = context.createConvolver();
    reverb.buffer = noiseBuffer(4.5, (t) => (1 - t) ** 3.2);
    const soft = context.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 1700;
    const wet = context.createGain();
    wet.gain.value = 0.5;
    sea = context.createGain();
    sea.connect(master);
    sea.connect(soft).connect(reverb).connect(wet).connect(master);
    makeLoops();
  }
  if (context.state === 'suspended') context.resume();
}
export function setOn(value) {
  on = value;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* 保存できなくても遊べる */ }
  if (on) wake(); else if (context) context.suspend();
}
export function rest(quiet) { if (context && on) { if (quiet) context.suspend(); else context.resume(); } }

// 鳴りつづける音：自艦の機関・水の流れ・聞いている相手の推進器
function makeLoops() {
  const layer = (type, freq, q) => {
    const source = context.createBufferSource();
    source.buffer = noiseBuffer(3);
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    return { gain: gain.gain, freq: filter.frequency };
  };
  const hum = context.createOscillator();
  hum.type = 'triangle';
  hum.frequency.value = 48;
  const humGain = context.createGain();
  humGain.gain.value = 0;
  hum.connect(humGain).connect(master);
  hum.start();
  loops = { deep: layer('lowpass', 130, 0.7), flow: layer('bandpass', 420, 0.6), cavity: layer('bandpass', 2300, 0.5), other: layer('bandpass', 760, 0.9), hum: { gain: humGain.gain, freq: hum.frequency }, beat: 0 };
}
// 毎コマ呼ぶ。target は選んでいる目標、torpedo はいちばん近い敵魚雷の近さ（0〜1）
export function hearSea(me, target, torpedo, dt) {
  if (!on || !loops || context.state !== 'running') return;
  const now = context.currentTime;
  const v = Math.abs(me.speed);
  const set = (param, value) => param.setTargetAtTime(value, now, 0.15);
  set(loops.deep.gain, 0.28);
  set(loops.hum.gain, me.dead ? 0 : (me.spec.battery ? 0.02 : 0.05) + v * 0.0022);
  set(loops.hum.freq, 42 + v * 1.1);
  set(loops.flow.gain, Math.min(0.16, v * v * 0.00022));
  set(loops.cavity.gain, me.cavitating && !me.dead ? 0.05 : 0);
  loops.beat += dt;
  if (torpedo > 0) {   // 魚雷の甲高いうなり
    set(loops.other.freq, 1900);
    set(loops.other.gain, 0.03 + torpedo * 0.16);
  } else if (target && target.held && !target.shared) {
    const pace = 1.2 + target.target.speed * 0.22;   // 推進器の回る拍子
    set(loops.other.freq, target.target.cavitating ? 1500 : 640);
    loops.other.gain.setTargetAtTime(Math.min(0.12, 0.02 + target.margin * 0.004) * (0.35 + 0.65 * Math.max(0, Math.sin(loops.beat * pace * 6.28)) ** 2), now, 0.02);
  } else set(loops.other.gain, 0);
}
export function hush() { if (loops) for (const one of Object.values(loops)) if (one.gain) one.gain.setTargetAtTime(0, context.currentTime, 0.2); }

function tone(freq, start, length, { type = 'sine', volume = 0.3, slide = 1, to = sea } = {}) {
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slide !== 1) osc.frequency.exponentialRampToValueAtTime(freq * slide, start + length);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(to);
  osc.start(start);
  osc.stop(start + length + 0.05);
}
function hiss(start, length, volume, cutoff, type = 'lowpass', fall = 0.4) {
  const source = context.createBufferSource();
  source.buffer = noiseBuffer(length, (t) => (1 - t) ** 2);
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(cutoff, start);
  filter.frequency.exponentialRampToValueAtTime(cutoff * fall, start + length);
  const gain = context.createGain();
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(sea);
  source.start(start);
}

const CUES = {
  tap: (t) => tone(1300, t, 0.05, { volume: 0.06, to: master }),
  bell: (t) => { tone(1480, t, 0.5, { volume: 0.1, to: master }); tone(2220, t, 0.3, { volume: 0.04, to: master }); },
  ping: (t) => { tone(1950, t, 0.9, { volume: 0.4 }); tone(1956, t, 1.5, { volume: 0.18 }); },
  echo: (t) => tone(1950, t, 0.6, { volume: 0.14 }),
  pinged: (t) => { tone(2500, t, 0.55, { volume: 0.5 }); tone(2512, t, 1.2, { volume: 0.2 }); },
  contact: (t) => { tone(620, t, 0.14, { volume: 0.13, to: master }); tone(830, t + 0.13, 0.18, { volume: 0.13, to: master }); },
  fire: (t) => { hiss(t, 1.1, 0.8, 900); tone(75, t, 0.4, { type: 'triangle', volume: 0.5, slide: 0.5 }); },
  shkval: (t) => { hiss(t, 2.4, 1, 3200); tone(60, t, 1, { type: 'sawtooth', volume: 0.3, slide: 0.6 }); },
  decoy: (t) => hiss(t, 1.6, 0.35, 3400, 'bandpass', 0.7),
  alarm: (t) => { for (let i = 0; i < 4; i += 1) tone(i % 2 ? 640 : 860, t + i * 0.16, 0.15, { type: 'square', volume: 0.09, to: master }); },
  locked: (t) => { for (let i = 0; i < 6; i += 1) tone(3100, t + i * 0.13, 0.06, { volume: 0.25 }); },
  boom: (t) => { hiss(t, 3.4, 1.6, 420, 'lowpass', 0.25); tone(52, t, 1.6, { type: 'triangle', volume: 0.9, slide: 0.45 }); },
  far: (t) => { hiss(t, 3, 0.45, 200, 'lowpass', 0.4); tone(44, t, 1.2, { volume: 0.3, slide: 0.6 }); },
  implode: (t) => { hiss(t, 1.2, 1.1, 2200, 'lowpass', 0.1); tone(130, t, 1, { type: 'sawtooth', volume: 0.4, slide: 0.2 }); },
  creak: (t) => { const f = 90 + Math.random() * 90; tone(f, t, 1.1, { type: 'sawtooth', volume: 0.12, slide: 0.72 + Math.random() * 0.5 }); tone(f * 2.76, t + 0.1, 0.7, { type: 'triangle', volume: 0.07, slide: 1.2 }); },
  ground: (t) => { hiss(t, 1.4, 0.9, 700); tone(70, t, 0.8, { type: 'sawtooth', volume: 0.35, slide: 0.7 }); },
  shoal: (t) => { for (const at of [0, 0.22]) tone(880, t + at, 0.14, { type: 'square', volume: 0.12 }); },   // 海底が近い
  blow: (t) => hiss(t, 4, 0.7, 2600, 'bandpass', 0.5),
  splash: (t) => { hiss(t, 0.9, 0.5, 2400, 'bandpass', 0.5); tone(150, t, 0.3, { type: 'triangle', volume: 0.2, slide: 0.5 }); },
  launch: (t) => { hiss(t, 3.6, 1.1, 1500, 'lowpass', 2); tone(58, t, 2.2, { type: 'sawtooth', volume: 0.3, slide: 1.6 }); },
  strike: (t) => { hiss(t, 4, 1.7, 900, 'lowpass', 0.15); tone(46, t, 2.2, { type: 'triangle', volume: 1, slide: 0.4 }); hiss(t + 0.25, 1.6, 0.5, 4200, 'bandpass', 0.3); },
  shutter: (t) => { hiss(t, 0.07, 0.5, 5200, 'highpass', 0.8); hiss(t + 0.13, 0.08, 0.4, 4200, 'highpass', 0.8); },
  spotted: (t) => { for (let i = 0; i < 3; i += 1) { tone(196, t + i * 0.34, 0.3, { type: 'sawtooth', volume: 0.13, to: master }); tone(233, t + i * 0.34 + 0.02, 0.28, { type: 'sawtooth', volume: 0.1, to: master }); } },
  scope: (t) => { hiss(t, 0.8, 0.25, 700, 'bandpass', 1.6); tone(120, t, 0.7, { type: 'triangle', volume: 0.12, slide: 1.5 }); },
  tick: (t) => tone(1700 + Math.random() * 60, t, 0.035, { volume: 0.05, to: master }),
  gain: (t) => [76, 83].forEach((n, i) => tone(440 * 2 ** ((n - 69) / 12), t + i * 0.07, 0.25, { type: 'triangle', volume: 0.14, to: master })),
  level: (t) => [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(440 * 2 ** ((n - 69) / 12), t + i * 0.06, 0.5, { type: 'triangle', volume: 0.16 })),
  latch: (t) => { hiss(t, 0.25, 0.5, 900); tone(110, t, 0.2, { type: 'square', volume: 0.16, slide: 0.6 }); },
  drop0: (t) => tone(520, t, 0.2, { type: 'triangle', volume: 0.12 }),
  drop1: (t) => [67, 74].forEach((n, i) => tone(440 * 2 ** ((n - 69) / 12), t + i * 0.06, 0.3, { type: 'triangle', volume: 0.14 })),
  drop2: (t) => [67, 74, 79].forEach((n, i) => tone(440 * 2 ** ((n - 69) / 12), t + i * 0.07, 0.5, { type: 'triangle', volume: 0.16 })),
  drop3: (t) => { hiss(t, 1.2, 0.3, 5200, 'bandpass', 0.5); [64, 71, 76, 80, 83].forEach((n, i) => tone(440 * 2 ** ((n - 69) / 12), t + i * 0.08, 1, { type: 'triangle', volume: 0.17 })); },
  drop4: (t) => { hiss(t, 2, 0.5, 6500, 'bandpass', 0.4); tone(55, t, 1.4, { type: 'triangle', volume: 0.5, slide: 0.8 }); [60, 67, 72, 76, 79, 84, 88, 91].forEach((n, i) => tone(440 * 2 ** ((n - 69) / 12), t + 0.1 + i * 0.09, 1.6, { type: 'triangle', volume: 0.17 })); },
  win: (t) => [57, 64, 69, 73].forEach((n, i) => tone(440 * 2 ** ((n - 69) / 12), t + i * 0.16, 1.6, { type: 'triangle', volume: 0.16 })),
  lose: (t) => [57, 56, 52, 45].forEach((n, i) => tone(440 * 2 ** ((n - 69) / 12), t + i * 0.3, 1.8, { type: 'triangle', volume: 0.16 })),
};
export function cue(name) { if (on && context && context.state === 'running') CUES[name](context.currentTime + 0.01); }
