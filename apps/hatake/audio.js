// 畑の勇者：音。音のファイルは使わず、ブラウザの Web Audio API でその場で作る。
// はじめは切ってあり、画面右上の「音」ボタンで入れる（設定はこの端末に覚えさせる）。
const KEY = 'hatake-sound';
let context = null;
let master = null;
let on = false;
let song = null;
let nextBeat = 0;
let beat = 0;
try { on = localStorage.getItem(KEY) === '1'; } catch { on = false; }

export const isOn = () => on;

// 人が画面に触れたときに呼ぶ（ブラウザは、触れる前に音を出すことを禁じている）
export function wake() {
  if (!on) return;
  if (!context) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    context = new Context();
    master = context.createGain();
    master.gain.value = 0.3;
    master.connect(context.destination);
    setInterval(playSong, 120);
  }
  if (context.state === 'suspended') context.resume();
}

export function setOn(value) {
  on = value;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* 保存できなくても遊べる */ }
  if (on) { wake(); nextBeat = 0; } else if (context) context.suspend();
}

const hz = (note) => 440 * 2 ** ((note - 69) / 12);

function tone(freq, start, length, { type = 'triangle', volume = 0.3, slide = 0 } = {}) {
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), start + length);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(master);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

function noise(start, length, volume, cutoff) {
  const buffer = context.createBuffer(1, context.sampleRate * length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(master);
  source.start(start);
}

const CUES = {
  tap: (t) => tone(880, t, 0.06, { volume: 0.12 }),
  hit: (t) => { noise(t, 0.16, 0.7, 1500); tone(170, t, 0.13, { type: 'square', volume: 0.16, slide: 0.4 }); },
  strong: (t) => { noise(t, 0.3, 0.9, 2600); tone(240, t, 0.26, { type: 'sawtooth', volume: 0.2, slide: 0.25 }); },
  skill: (t) => [72, 76, 79, 84].forEach((n, i) => tone(hz(n), t + i * 0.05, 0.2, { volume: 0.16 })),
  heal: (t) => [76, 79, 83, 88].forEach((n, i) => tone(hz(n), t + i * 0.08, 0.35, { type: 'sine', volume: 0.2 })),
  encounter: (t) => [60, 66, 63, 69, 66, 72].forEach((n, i) => tone(hz(n), t + i * 0.06, 0.12, { type: 'square', volume: 0.12 })),
  win: (t) => [67, 67, 67, 72, 71, 72, 76].forEach((n, i) => tone(hz(n), t + [0, 0.12, 0.24, 0.36, 0.6, 0.72, 0.9][i], 0.28, { type: 'square', volume: 0.12 })),
  lose: (t) => [64, 62, 60, 55].forEach((n, i) => tone(hz(n), t + i * 0.25, 0.4, { volume: 0.2 })),
  level: (t) => [60, 64, 67, 72, 76, 79].forEach((n, i) => tone(hz(n), t + i * 0.055, 0.22, { type: 'square', volume: 0.1 })),
  evolve: (t) => [60, 64, 67, 72, 67, 72, 76, 79, 84].forEach((n, i) => tone(hz(n), t + i * 0.1, 0.5, { volume: 0.2 })),
  plant: (t) => { noise(t, 0.12, 0.35, 700); tone(330, t + 0.06, 0.14, { slide: 1.5, volume: 0.15 }); },
};
export function cue(name) { if (on && context) CUES[name](context.currentTime + 0.01); }

// 曲。chords は低い音と和音、lead は旋律（0 は休み）。8分音符で進む
const SONGS = {
  village: { tempo: 0.27, type: 'triangle', bass: [48, 45, 41, 43], lead: [72, 0, 76, 79, 0, 76, 74, 0, 72, 0, 69, 72, 0, 74, 76, 0, 77, 0, 76, 74, 0, 72, 69, 0, 71, 0, 74, 79, 0, 0, 74, 0] },
  field: { tempo: 0.23, type: 'triangle', bass: [48, 43, 45, 41], lead: [67, 72, 76, 0, 74, 72, 74, 0, 71, 74, 79, 0, 77, 76, 74, 0, 72, 76, 81, 0, 79, 76, 72, 0, 77, 76, 74, 72, 74, 0, 0, 0] },
  battle: { tempo: 0.165, type: 'square', bass: [45, 45, 41, 43], lead: [69, 0, 69, 72, 76, 0, 74, 72, 71, 0, 71, 74, 77, 0, 76, 74, 72, 76, 81, 0, 79, 77, 76, 74, 76, 0, 71, 0, 74, 72, 71, 0] },
  boss: { tempo: 0.15, type: 'sawtooth', bass: [40, 40, 41, 39], lead: [64, 0, 64, 67, 0, 70, 69, 0, 64, 0, 64, 71, 0, 70, 67, 0, 65, 0, 65, 69, 0, 72, 71, 0, 63, 66, 69, 72, 71, 0, 0, 0] },
};
export function playMusic(name) {
  if (song === SONGS[name]) return;
  song = SONGS[name];
  beat = 0;
  nextBeat = 0;
}
function playSong() {
  if (!on || !song || context.state !== 'running' || document.hidden) return;
  const now = context.currentTime;
  if (nextBeat < now) nextBeat = now + 0.05;
  while (nextBeat < now + 0.3) {
    const step = beat % song.lead.length;
    const root = song.bass[Math.floor(step / 8)];
    if (step % 2 === 0) tone(hz(root + (step % 8 === 4 ? 7 : 0)), nextBeat, song.tempo * 1.7, { volume: 0.17 });
    else tone(hz(root + 12 + [0, 7, 12, 7][Math.floor((step % 8) / 2)]), nextBeat, song.tempo, { type: 'sine', volume: 0.07 });
    if (song.lead[step]) tone(hz(song.lead[step]), nextBeat, song.tempo * 1.6, { type: song.type, volume: song.type === 'triangle' ? 0.13 : 0.045 });
    nextBeat += song.tempo;
    beat += 1;
  }
}
