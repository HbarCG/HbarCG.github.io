// AFTERGLOW：曲。8つの星団の旋律と、場面（探索・港・戦い・物語）ごとの編曲。
// 1つの曲に旋律は4つ：1・2が表の旋律、3は影のある中間、4は主題を大きくうたい直すところ。
// 音符は「度数:拍」で書く。1 がその曲の主音、8 はひとつ上の主音、. は休み、| は小節の区切り。
// 主題（frontier の1つめの旋律）は、辺境の探索・戦い・物語の節目・終わりに、形を変えて何度も戻ってくる。

const MODES = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], dominant: [0, 1, 4, 5, 7, 8, 10], acoustic: [0, 2, 4, 6, 7, 9, 10], broken: [0, 1, 3, 5, 6, 8, 10] };
const tune = (text) => text.split('|').map((bar) => { let at = 0; return bar.trim().split(/\s+/).map((w) => { const [n, l] = w.split(':'), o = { n: n === '.' ? null : +n, at, l: +l }; at += o.l; return o; }); });
const part = (chords, text) => ({ chords: chords.split(' ').map(Number), tune: tune(text) });

// root：主音（MIDI の番号）。beats：1小節の拍。groups：16分音符の区切り（戦いの拍の形）
// lead・dock：旋律の楽器（宇宙・港）。arp：分散和音。pad：下地。kit：太鼓
export const SONGS = {
  // 辺境：主題。五度をのぼり、とどかずに降りてくる
  frontier: {
    root: 50, mode: 'minor', bpm: 72, beats: 4, groups: [4, 4, 4, 4], fight: 136, lead: 'guitar', dock: 'felt', arp: 'guitar', pad: 'pad', kit: 'steel',
    parts: [
      part('1 6 3 7 4 1 6 7', '5:1.5 8:.5 9:2 | 10:3 9:.5 8:.5 | 5:2 7:1 5:1 | 9:4 | 8:1.5 9:.5 11:2 | 10:1.5 9:.5 5:2 | 6:1.5 8:.5 10:1 9:1 | 9:2 7:2'),
      part('3 7 6 1 4 6 7 1', '12:2 11:1 10:1 | 11:3 9:1 | 10:2 8:1 9:1 | 5:4 | 6:1.5 8:.5 11:2 | 10:1.5 9:.5 8:2 | 9:3 7:1 | 8:4'),
      part('4 1 4 5 6 3 4 5', '8:3 6:1 | 5:4 | 11:3 10:1 | 9:4 | 10:2 13:2 | 12:3 10:1 | 11:1 10:1 8:2 | 9:4'),
      part('1 6 3 7 4 1 5 1', '5:1 8:1 12:2 | 13:1.5 12:.5 10:2 | 12:2 14:1 12:1 | 11:4 | 13:1.5 12:.5 11:2 | 12:1.5 10:.5 8:2 | 9:1.5 10:.5 9:1 7:1 | 8:4'),
    ],
  },
  // 開拓星団：風車の下の三拍子
  home: {
    root: 55, mode: 'major', bpm: 92, beats: 3, groups: [6, 6], fight: 126, lead: 'reed', dock: 'reed', arp: 'guitar', pad: 'strings', kit: 'wood',
    parts: [
      part('1 4 1 5 6 4 5 1', '3:1 5:1 5:1 | 6:2 5:1 | 3:1 2:1 1:1 | 2:3 | 1:1 3:1 5:1 | 8:2 6:1 | 5:1 3:1 2:1 | 1:3'),
      part('6 3 4 1 4 1 2 5', '8:1 7:1 6:1 | 7:2 5:1 | 6:1 5:1 4:1 | 3:3 | 4:1 6:1 8:1 | 10:2 8:1 | 9:1 8:1 6:1 | 7:3'),
      part('4 1 5 6 4 1 5 5', '6:2 8:1 | 5:3 | 9:2 7:1 | 8:3 | 11:2 10:1 | 10:1 8:1 5:1 | 9:1 8:1 7:1 | 5:3'),
      part('1 6 4 5 3 6 5 1', '5:1 8:1 10:1 | 10:2 8:1 | 11:1 10:1 8:1 | 9:3 | 12:1 10:1 7:1 | 8:2 10:1 | 9:1 7:1 9:1 | 8:3'),
    ],
  },
  // ゴルム：岩をたたく。低い合唱
  golm: {
    root: 45, mode: 'phrygian', bpm: 60, beats: 4, groups: [4, 4, 4, 4], fight: 112, lead: 'stone', dock: 'stone', arp: 'stone', pad: 'choir', kit: 'rock',
    parts: [
      part('1 1 3 2 1 1 2 1', '8:2 9:1 8:1 | 12:3 11:1 | 10:2 11:1 10:1 | 9:4 | 8:2 9:1 8:1 | 12:2 13:1 12:1 | 11:1 10:1 9:2 | 8:4'),
      part('6 6 1 1 7 6 2 1', '10:1.5 8:.5 6:2 | 8:1 10:1 13:2 | 12:3 10:1 | 8:4 | 9:1.5 11:.5 9:2 | 10:2 8:2 | 9:2 6:2 | 8:4'),
      part('4 4 3 3 2 2 7 1', '11:3 13:1 | 11:4 | 10:3 12:1 | 10:4 | 9:2 13:2 | 11:2 9:2 | 7:1 9:1 11:2 | 8:4'),
      part('1 2 1 6 4 3 2 1', '8:1 8:1 12:2 | 13:3 11:1 | 12:2 10:1 8:1 | 10:4 | 11:1 11:1 13:2 | 12:2 10:2 | 9:1 11:1 9:2 | 8:4'),
    ],
  },
  // セルカ：海の下の長い声。終わらずに、はじめへ流れる
  selk: {
    root: 53, mode: 'lydian', bpm: 58, beats: 4, groups: [6, 6, 4], fight: 122, lead: 'whale', dock: 'whale', arp: 'harp', pad: 'pad', kit: 'water',
    parts: [
      part('1 1 2 2 3 6 1 2', '5:3 4:1 | 3:4 | 2:2 3:1 5:1 | 4:4 | 5:2 7:2 | 8:3 7:1 | 5:2 4:1 3:1 | 2:4'),
      part('6 6 2 1 3 3 2 2', '8:3 9:1 | 10:4 | 9:2 8:1 6:1 | 5:4 | 7:2 5:2 | 3:4 | 4:3 3:1 | 2:4'),
      part('3 6 2 1 3 6 2 1', '7:4 | 10:3 8:1 | 9:4 | 8:2 5:2 | 10:3 9:1 | 8:4 | 6:2 4:2 | 5:4'),
      part('1 2 1 5 6 2 5 1', '1:2 5:2 | 6:4 | 8:3 5:1 | 7:4 | 10:2 8:2 | 11:4 | 9:2 7:2 | 8:4'),
    ],
  },
  // ヴラスク：3・3・2 の行進。のどを鳴らす歌
  vras: {
    root: 48, mode: 'dominant', bpm: 92, beats: 4, groups: [6, 6, 4], fight: 140, lead: 'throat', dock: 'reed', arp: 'harp', pad: 'choir', kit: 'war',
    parts: [
      part('1 1 6 1 1 7 2 1', '8:1.5 9:1.5 10:1 | 9:1.5 8:2.5 | 12:1.5 13:1.5 12:1 | 11:1.5 10:2.5 | 8:.5 10:.5 12:2 13:1 | 14:1.5 13:1.5 12:1 | 11:1 10:1 9:2 | 8:4'),
      part('4 1 2 1 4 6 2 1', '11:1.5 12:1.5 13:1 | 12:3 10:1 | 11:1.5 10:1.5 9:1 | 10:4 | 8:1 11:1 13:2 | 13:1.5 12:1.5 10:1 | 9:1.5 11:1.5 9:1 | 8:4'),
      part('2 2 1 1 7 7 2 1', '13:1.5 11:1.5 9:1 | 11:3 9:1 | 12:1.5 10:1.5 8:1 | 10:4 | 14:1.5 13:1.5 11:1 | 9:3 11:1 | 13:.5 11:.5 9:1 11:2 | 8:4'),
      part('1 6 4 1 6 7 2 1', '8:1.5 12:1.5 15:1 | 13:3 10:1 | 11:1.5 13:1.5 15:1 | 12:4 | 15:1.5 13:1.5 10:1 | 14:1.5 11:1.5 9:1 | 13:1 11:1 9:2 | 8:4'),
    ],
  },
  // フィオル：森の親指ピアノと笛
  fiol: {
    root: 52, mode: 'major', bpm: 100, beats: 4, groups: [4, 4, 4, 4], fight: 132, lead: 'flute', dock: 'flute', arp: 'kalimba', pad: 'pad', kit: 'seed',
    parts: [
      part('1 4 1 5 6 1 2 1', '12:1 13:1 15:2 | 16:1 15:1 13:2 | 12:1 10:1 12:2 | 9:4 | 10:1 12:1 13:2 | 15:1.5 16:.5 17:2 | 16:1 15:1 13:1 12:1 | 15:4'),
      part('6 6 4 1 2 4 5 5', '13:1.5 15:.5 17:2 | 16:1 15:1 13:2 | 15:1 13:1 11:2 | 12:4 | 13:1 11:1 9:2 | 11:1 13:1 15:2 | 16:3 14:1 | 12:4'),
      part('4 1 4 5 6 3 4 5', '13:2 11:1 13:1 | 12:3 10:1 | 11:1 13:1 15:2 | 14:4 | 17:1 15:1 13:2 | 14:2 12:1 10:1 | 11:1 13:1 15:1 13:1 | 12:4'),
      part('1 5 6 4 1 5 4 1', '15:1 17:1 19:2 | 18:1 16:1 14:2 | 15:1.5 17:.5 15:2 | 13:4 | 12:1 15:1 17:2 | 16:1 14:1 12:2 | 13:1 15:1 13:1 11:1 | 12:4'),
    ],
  },
  // ルーメン：五拍子の結晶
  lume: {
    root: 54, mode: 'acoustic', bpm: 108, beats: 5, groups: [6, 4, 6, 4], fight: 138, lead: 'glass', dock: 'glass', arp: 'glass', pad: 'strings', kit: 'light',
    parts: [
      part('1 2 1 2 1 5 7 5', '8:2 7:1 5:2 | 4:3 6:2 | 6:2 5:1 3:2 | 2:5 | 3:2 4:1 5:2 | 7:3 9:2 | 9:2 7:1 4:2 | 5:5'),
      part('6 6 2 2 1 1 7 5', '10:3 8:2 | 6:2 8:1 10:2 | 11:3 9:2 | 6:5 | 10:2 12:1 10:2 | 8:3 5:2 | 9:2 11:1 9:2 | 7:5'),
      part('4 4 1 1 7 7 5 5', '11:3 8:2 | 13:3 11:2 | 12:2 10:1 8:2 | 10:5 | 9:3 11:2 | 14:2 13:1 11:2 | 9:3 7:2 | 5:5'),
      part('1 6 2 5 1 6 7 1', '5:2 8:1 10:2 | 10:3 13:2 | 11:2 9:1 6:2 | 9:5 | 12:2 10:1 12:2 | 13:3 10:2 | 11:2 9:1 7:2 | 8:5'),
    ],
  },
  // 漂流帯：こわれた調べ。とぎれとぎれの鍵盤
  drift: {
    root: 49, mode: 'broken', bpm: 50, beats: 4, groups: [6, 4, 6], fight: 126, lead: 'felt', dock: 'felt', arp: 'glass', pad: 'drone', kit: 'scrap',
    parts: [
      part('1 1 6 6 1 7 2 1', '12:3 .:1 | 11:2 10:2 | 8:4 | .:4 | 15:2 14:2 | 12:3 11:1 | 9:2 10:2 | 8:4'),
      part('6 6 1 1 4 4 7 1', '13:1 .:1 13:2 | 10:4 | .:2 12:2 | 8:4 | 11:3 10:1 | 8:4 | 9:1 .:1 7:2 | 8:4'),
      part('4 4 1 1 6 6 2 2', '.:2 11:2 | 13:3 .:1 | 12:4 | .:4 | 10:1 .:1 13:2 | 15:4 | 13:2 11:1 .:1 | 9:4'),
      part('1 6 4 1 7 6 2 1', '15:3 .:1 | 13:2 10:2 | 11:3 .:1 | 12:4 | 14:2 .:1 11:1 | 10:4 | .:1 9:1 11:2 | 8:4'),
    ],
  },
};
// 太鼓の組み合わせ。low：拍の頭、mid：裏、hi：きざみ、big：山場
const KITS = {
  steel: { low: 'kick', mid: 'snare', hi: 'hat', big: 'taiko', soft: 'brush' }, wood: { low: 'tom', mid: 'rim', hi: 'shaker', big: 'taiko', soft: 'shaker' }, rock: { low: 'taiko', mid: 'clack', hi: 'shaker', big: 'clang', soft: 'clack' }, water: { low: 'taiko', mid: 'rim', hi: 'shaker', big: 'taiko', soft: 'shaker' },
  war: { low: 'taiko', mid: 'clang', hi: 'clack', big: 'taiko', soft: 'tom' }, seed: { low: 'tom', mid: 'rim', hi: 'shaker', big: 'taiko', soft: 'shaker' }, light: { low: 'kick', mid: 'snare', hi: 'hat', big: 'clang', soft: 'rim' }, scrap: { low: 'kick', mid: 'clang', hi: 'hat', big: 'taiko', soft: 'rim' },
};

const midi = (song, n) => song.root + 12 * Math.floor((n - 1) / 7) + MODES[song.mode][(((n - 1) % 7) + 7) % 7];
const fold = (n, low) => low + ((((n - low) % 12) + 12) % 12);
const soft = (v) => v * (0.86 + Math.random() * 0.28);
const late = (t, by = 0.014) => t + Math.random() * by;

// その曲に要る楽器（鳴らす前に焼いておく）
export function needs(song, mood, dim = false) {
  const kit = Object.values(KITS[song.kit]), base = { calm: [song.pad, song.arp, song.lead, 'strings', 'bass', 'glass', ...(dim ? ['felt'] : [])], dock: [song.pad, song.arp, song.dock, 'bass', 'strings', 'harp'], fight: ['spic', 'growl', 'brass', 'strings', 'choir', song.lead], tale: ['felt', 'strings', 'pad'], reunion: ['felt', 'strings', 'pad', 'choir'], ending: ['felt', 'strings', 'choir', 'brass', 'bass', 'harp'] }[mood];
  return { tones: [...new Set(base)], drums: [...new Set([...(mood === 'fight' ? [...kit, 'crash', 'swell', 'deep'] : mood === 'dock' ? kit : mood === 'ending' ? ['taiko', 'crash', 'swell', 'deep'] : []), ...(mood === 'calm' ? ['swell'] : [])])] };
}

// 場面ごとの、8小節ずつの展開。tune：旋律、duet：弦がもうひとつの旋律をそえる、solo：ほとんど旋律だけ、rest：何も弾かない間、
// hold（戦い）：太鼓がいったん引いて、また積みあがる、peak（戦い）：1音高くなって、もう一度
const ORDER = { calm: ['arp', 'tune', 'air', 'duet', 'rest', 'solo', 'arp', 'tune', 'air', 'rest'], dock: ['tune', 'groove', 'duet', 'break', 'solo', 'groove'], fight: ['drive', 'tune', 'tune', 'hold', 'peak', 'drive', 'tune', 'hold'], tale: ['solo', 'duet'], reunion: ['solo', 'duet', 'full'], ending: ['solo', 'duet', 'full', 'full'] };
// 旋律の番。主題（0）が、ほかの旋律のあとに何度も戻ってくる
const FORM = [0, 1, 2, 0, 3, 1], STORY = [0, 1, 2, 0], SINGS = ['tune', 'duet', 'solo', 'full', 'peak'];
// 8小節の中での、速さのゆれ（1より大きいと、ゆっくり）。句の終わりで、ひと息つく
const BREATH = [1, 1, 0.99, 1.015, 1, 0.985, 1.01, 1.07];
const memory = { part: {}, turn: {} };   // 戦いなどで曲がとぎれても、つづきの旋律から戻る

// play：{ note(役, 楽器, 高さ, 時刻, 長さ, 強さ, {from}), hit(太鼓, 時刻, 強さ) }。1小節ずつ書いていく
export class Piece {
  constructor(play, id, mood, { dim = false } = {}) {
    this.play = play; this.song = SONGS[id] || SONGS.frontier; this.id = id; this.mood = mood; this.dim = dim; this.n = 0; this.level = 1; this.last = null;
    const s = this.song; this.bpm = mood === 'fight' ? s.fight : mood === 'calm' ? s.bpm * (dim ? 0.84 : 1) : mood === 'dock' ? s.bpm * 1.06 : mood === 'ending' ? 69 : 63;
    this.beat = this.pulse = 60 / this.bpm; this.length = this.beat * s.beats; this.up = 0; this.again = {}; this.second = null;
  }
  // 次の小節を時刻 t から書き、その長さを返す
  bar(t) {
    const { song: s, mood } = this, i = this.n % 8, key = `${this.id}-${mood}`;
    if (i === 0) {
      const free = ['calm', 'dock', 'fight'].includes(mood), list = ORDER[mood]; memory.turn[key] = (memory.turn[key] ?? -1) + 1;
      this.part = list[(mood === 'calm' || mood === 'dock' ? memory.turn[key] : this.n / 8) % list.length]; this.up = this.part === 'peak' ? 2 : 0;
      if (SINGS.includes(this.part)) memory.part[this.id] = free ? (memory.part[this.id] ?? -1) + 1 : this.n / 8;
      const form = free ? FORM : STORY, k = form[(memory.part[this.id] || 0) % form.length]; this.music = s.parts[k]; if (SINGS.includes(this.part)) this.again[k] = (this.again[k] || 0) + 1; this.varied = this.again[k] > 1; this.second = null;
    }
    // 戦いと、太鼓のある港は、拍をゆらさない
    this.beat = this.pulse * (mood === 'calm' || (mood === 'dock' && this.part === 'solo') ? BREATH[i] : ['tale', 'reunion', 'ending'].includes(mood) ? 1 + (BREATH[i] - 1) * 1.8 : 1); this.length = this.beat * s.beats;
    this.i = i; this.chord = this.music.chords[i]; this.next = this.music.chords[(i + 1) % 8];
    this[{ calm: 'drift', dock: 'harbor', fight: 'battle', tale: 'story', reunion: 'story', ending: 'story' }[mood]](t);
    this.n += 1; return this.length;
  }
  tone(n) { return midi(this.song, n) + this.up; }
  // 和音を、手のとどく範囲にまとめる
  voicing(low, extra = []) { return [...new Set([0, 2, 4, ...extra].map((d) => fold(this.tone(this.chord + d), low)))].sort((a, b) => a - b); }
  low(at = 33) { return fold(this.tone(this.chord), at); }
  // 旋律。4小節をひと息として、まん中へ向かって強く、終わりへ弱く。高い音ほど、少し強く。2回めからは、音のあいだを埋めたり、前打音をそえたりする
  melody(t, role, inst, { vel = 1, up = 0, glide = false, hold = 1, third = 0, plain = false } = {}) {
    const list = this.music.tune[this.i], after = this.music.tune[(this.i + 1) % 8][0], calm = this.mood !== 'fight', bars = this.song.beats;
    list.forEach((o, k) => {
      if (o.n === null) { this.last = null; return; }
      const n = this.tone(o.n + third) + up, place = ((this.i % 4) + o.at / bars) / 4, arc = calm ? 0.78 + 0.3 * Math.sin(Math.PI * Math.min(1, place * 1.15)) : 1, lean = 1 + (o.n - 10) * 0.014, at = late(t + o.at * this.beat, calm ? 0.02 : 0.004); let l = o.l;
      const go = list[k + 1] || after, gap = go?.n ? go.n - o.n : 0, v = soft(vel) * arc * lean * (o.at ? 0.92 : 1);
      if (!plain && this.varied && calm && l >= 2 && Math.abs(gap) >= 2 && Math.random() < 0.55) { l -= 0.5; this.play.note(role, inst, this.tone(o.n + third + Math.sign(gap)) + up, at + l * this.beat, this.beat * 0.5, v * 0.7); }
      if (!plain && calm && !glide && o.l >= 1.5 && Math.random() < 0.2) this.play.note(role, inst, this.tone(o.n + third + 1) + up, at - Math.min(0.09, this.beat * 0.12), 0.08, v * 0.45);
      this.play.note(role, inst, n, at, l * this.beat * hold, v, { ...(glide && this.last !== null ? { from: this.last } : {}), sway: l >= 1.5 }); this.last = n;
    });
  }
  // もうひとつの旋律：和音の中の音を、なるべく近い音へなめらかにつなぐ。主の旋律がのぼれば下がる
  counter(t, role, inst, { low = 55, vel = 0.6 } = {}) {
    const song = this.music.tune[this.i].filter((o) => o.n !== null), climb = song.length > 1 ? Math.sign(song[song.length - 1].n - song[0].n) : 0, half = this.song.beats > 3 ? [0, Math.ceil(this.song.beats / 2)] : [0];
    half.forEach((at, k) => {
      const near = this.second ?? low + 7, pool = [0, 2, 4].flatMap((d) => [0, 12].map((o) => fold(this.tone(this.chord + d), low) + o)), cost = (n) => Math.abs(n - near) + (n === near && k ? 3 : 0) + (climb && Math.sign(n - near) === climb ? 1.5 : 0) + (n > low + 16 ? 6 : 0), n = pool.reduce((a, b) => (cost(b) < cost(a) ? b : a));
      const long = (half[k + 1] ?? this.song.beats) - at; this.second = n; this.play.note(role, inst, n, late(t + at * this.beat, 0.03), long * this.beat * 1.04, soft(vel) * (0.85 + 0.2 * Math.sin(Math.PI * (this.i % 4) / 3)), { attack: 0.35, sway: true });
    });
  }
  // 旋律がのばす音・はじく音のどちらでも、だいたい同じ高さに来るように
  place(inst) { return { guitar: 0, felt: 12, stone: 0, whale: 0, throat: -12, flute: 0, glass: 12, reed: 0 }[inst] || 0; }

  // ── 探索：下地の和音に、分散和音と旋律が出たり入ったりする
  drift(t) {
    const { song: s, play, part, i, beat, length: L, dim } = this, chord = this.voicing(50, i % 2 ? [6] : [8]);
    if (part !== 'rest' || i % 4 === 0) { const l = part === 'rest' ? L * 3.6 : L * 1.02; chord.slice(0, part === 'rest' ? 2 : 4).forEach((n) => play.note('pad', s.pad, n, late(t, 0.1), l, part === 'air' ? 1 : part === 'solo' ? 0.5 : 0.8, { attack: Math.min(2, L * 0.45) })); play.note('bass', 'bass', this.low(), t, L * 0.9, part === 'rest' || part === 'solo' ? 0.5 : 0.75, { attack: 0.05 }); }
    if (part === 'arp' || ((part === 'tune' || part === 'duet') && !dim)) {
      const run = [...this.voicing(57), ...this.voicing(69)], steps = s.beats * 2, shape = [0, 2, 4, 3, 5, 4, 2, 1, 3, 2];
      for (let k = 0; k < steps; k += 1) { if (dim && k % 2) continue; if (part !== 'arp' && k % 3 === 2) continue; if (Math.random() < 0.1) continue; play.note('arp', s.arp, run[(shape[k % shape.length] + (i % 2)) % run.length], late(t + k * beat * 0.5), beat * 1.6, soft(part === 'arp' ? 0.5 + i * 0.026 : 0.42) * (k ? 0.85 : 1)); }
    }
    if (part === 'duet') this.counter(t, 'strings', 'strings', { vel: 0.62 });
    if (part === 'tune' || part === 'duet' || part === 'solo') { this.melody(t, 'lead', dim ? 'felt' : s.lead, { up: this.place(dim ? 'felt' : s.lead), glide: s.lead === 'whale', hold: 1.05 }); if (part === 'tune' && i >= 4 && !dim) play.note('strings', 'strings', fold(this.tone(this.chord + 2), 62), t, L, 0.4, { attack: L * 0.4 }); }
    if (part === 'air' || part === 'arp') { const high = this.voicing(76, [8]); for (let k = 0; k < 3; k += 1) if (Math.random() < 0.42) play.note('spark', 'glass', high[Math.floor(Math.random() * high.length)], t + Math.random() * L, 2.4, soft(0.5)); }
    if (i === 7 && (part === 'arp' || part === 'air')) play.hit('swell', t + L - 1.9, 0.16);
  }
  // ── 港：はずむ低音と、やわらかい太鼓
  harbor(t) {
    const { song: s, play, part, i, beat, length: L } = this, unit = beat / 4, kit = KITS[s.kit], chord = this.voicing(53, [6]), root = this.low(36), starts = this.starts();
    chord.forEach((n) => play.note('pad', s.pad, n, late(t, 0.06), L, 0.6, { attack: 0.5 }));
    if (part !== 'break' && part !== 'solo') {
      starts.forEach((at, k) => { play.note('bass', 'bass', k % 2 ? fold(this.tone(this.chord + 4), root - 5) : root, t + at * unit, beat * 0.8, k ? 0.66 : 0.85); });
      for (let k = 0; k < s.beats * 2; k += 1) { const swing = k % 2 ? beat * 0.07 : 0; play.hit(kit.soft, t + k * beat * 0.5 + swing, soft(k % 2 ? 0.95 : 0.5)); } starts.forEach((at, k) => { if (k % 2 === 0) play.hit(kit.low, t + at * unit, 0.3); });
    } else if (i % 2 === 0) play.note('bass', 'bass', root, t, L * 1.8, 0.7);
    // 三拍子は、うしろの二拍で和音をはじく
    if (s.beats === 3) { for (const k of [1, 2]) chord.forEach((n, m) => play.note('arp', s.arp, n, t + k * beat + m * 0.012, beat * 0.7, soft(0.38))); } else if (part === 'groove' || part === 'break' || i % 2) { const run = [...chord, ...this.voicing(65)], shape = [0, 3, 2, 4, 1, 5, 3, 2, 4, 1]; for (let k = 0; k < s.beats * 2; k += 1) if (k % 4 !== 3) play.note('arp', s.arp, run[shape[k % 10] % run.length], late(t + k * beat * 0.5 + (k % 2 ? beat * 0.07 : 0)), beat, soft(0.46)); }
    if (part === 'duet') this.counter(t, 'strings', 'strings', { vel: 0.55 });
    if (part === 'tune' || part === 'duet' || part === 'solo') this.melody(t, 'lead', s.dock, { up: this.place(s.dock), vel: 0.9, glide: s.dock === 'whale', hold: 0.98 });
  }
  starts() { let at = 0; return this.song.groups.map((g) => { const k = at; at += g; return k; }); }
  // ── 戦い：level 1〜3 で、太鼓・金管・合唱がふえる
  battle(t) {
    const { song: s, play, part, i, n, beat, length: L } = this, unit = beat / 4, steps = s.beats * 4, kit = KITS[s.kit], starts = this.starts(), hold = part === 'hold', sing = part === 'tune' || part === 'peak', thin = hold && i < 4, rise = hold ? 0.45 + i * 0.08 : 1, lv = hold ? (i < 6 ? 1 : this.level) : part === 'peak' ? Math.max(2, this.level) : this.level, root = this.low(33), cell = [0, 0, 7, 0, 4, 0, 7, 2];
    if (n === 0) { play.hit('deep', t, 0.9); play.hit('crash', t, 0.5); }
    else if (i === 0 || (lv > 2 && i === 4)) { play.hit('crash', t, 0.5); play.hit(kit.big, t, 0.9); }
    for (let k = 0; k < steps; k += 1) {
      const at = t + k * unit, head = starts.indexOf(k), inGroup = k - starts.filter((v) => v <= k).pop();
      // きざむ弦
      if (lv > 1 || k % 2 === 0 || inGroup === 3) play.note('ostinato', 'spic', fold(this.tone(this.chord), 50) + [0, 0, 12, 0, 7, 0, 12, 0][k % 8], at, unit, soft(head >= 0 ? 0.95 : 0.55) * rise);
      if (lv > 2 && k % 2 === 0) play.note('tremolo', 'spic', fold(this.tone(this.chord + cell[(k / 2) % 8]), 74), at, unit, soft(0.4));
      if (thin) { if (k === 0) { play.hit('deep', at, 0.5); play.note('drive', 'growl', root, at, L * 0.95, 0.5); } if (k === starts[starts.length - 1]) play.hit(kit.mid, at, 0.3); continue; }
      if (head >= 0) { play.hit(kit.low, at, (head ? 0.8 : 1) * rise); if (head % 2 && lv > 0) play.hit(kit.mid, at, lv > 1 ? 0.75 : 0.45); }
      else if (inGroup === 2 && lv > 1 && (k + i) % 3 === 0) play.hit(kit.low, at, 0.5);
      if (inGroup % 2 === 0 || lv > 2) play.hit(kit.hi, at, soft(inGroup === 2 ? 0.75 : 0.42));
      if (head >= 0 || (lv > 1 && inGroup === 3)) play.note('drive', 'growl', root, at, head >= 0 ? beat * 0.9 : unit, head >= 0 ? 0.85 : 0.6);
    }
    // 小節のおわりの駆けあがり
    if (i % 4 === 3 && !thin) { const from = steps - (lv > 1 ? 6 : 4); for (let k = from; k < steps; k += 1) play.hit(k % 2 ? 'taiko' : kit.big === 'clang' ? 'tom' : kit.big, t + k * unit, 0.45 + (k - from) * 0.09); if (i === 7) play.hit('swell', t + L - 1.95, 0.42); }
    this.voicing(50).forEach((m) => play.note('strings', 'strings', m, t, L, hold ? 0.36 + i * 0.05 : 0.5, { attack: hold ? L * 0.5 : 0.12 }));
    if (hold) { this.counter(t, 'brass', 'brass', { low: 50, vel: 0.4 + i * 0.05 }); if (i === 6) play.hit('swell', t + L - 1.95, 0.3); }
    if (lv > 2) this.voicing(57, [8]).forEach((m) => play.note('choir', 'choir', m, t, L, 0.4, { attack: 0.2 }));
    if (sing && lv > 1) { this.melody(t, 'brass', 'brass', { up: s.root > 50 || s.parts[0].tune[0][0].n > 7 ? -12 : 0, hold: 0.94 }); if (lv > 2) this.melody(t, 'brass', 'brass', { up: -12, hold: 0.94, vel: 0.7 }); if (part === 'peak') this.counter(t, 'high', 'strings', { low: 67, vel: 0.8 }); }
    else if (sing) this.melody(t, 'lead', s.lead, { up: this.place(s.lead), vel: 0.8, hold: 0.95 });
    else if (!hold && lv > 1 && i % 2 === 1) for (const at of starts.slice(-2)) this.voicing(53).forEach((m) => play.note('brass', 'brass', m, t + at * unit, unit * 2.4, 0.62));
  }
  // ── 物語：鍵盤ひとつで主題を弾き、少しずつ人がふえる
  story(t) {
    const { play, part, i, n, beat, length: L } = this, full = part === 'full', root = this.low(38), last = this.mood === 'ending' && n >= 31;
    const left = [root, root + 7, this.voicing(root + 12)[1] ?? root + 15, root + 19]; for (let k = 0; k < 8; k += 1) play.note('left', full ? 'harp' : 'felt', [left[0], left[1], left[2], left[3], left[2], left[1], left[2], left[1]][k], late(t + k * beat * 0.5), beat * 1.8, soft(k ? 0.34 : 0.5) * (part === 'solo' && i < 2 && n < 8 ? 0.7 : 1));
    this.melody(t, 'lead', 'felt', { up: 12, vel: full ? 0.9 : 0.8, hold: 1.2 });
    if (part === 'duet') this.counter(t, 'high', 'strings', { low: 62, vel: 0.5 });
    if (part !== 'solo') { this.voicing(50, [8]).forEach((m) => play.note('strings', 'strings', m, late(t, 0.05), L * 1.02, full ? 0.72 : 0.5, { attack: 0.9 })); play.note('strings', 'strings', this.low(33) + 5 > 40 ? this.low(33) : this.low(33) + 12, t, L, 0.6, { attack: 0.6 }); } else if (i >= 4) play.note('pad', 'pad', this.voicing(50)[0], t, L, 0.5, { attack: 1.4 });
    if (full) { this.melody(t, 'high', 'strings', { up: 12, vel: 0.62, hold: 1.02, plain: true }); this.voicing(57).forEach((m) => play.note('choir', 'choir', m, t, L, 0.6, { attack: 0.8 })); if (this.mood === 'ending') { if (n >= 24) this.melody(t, 'brass', 'brass', { vel: 0.6, plain: true }); play.note('bass', 'bass', this.low(28), t, L, 0.7); play.hit('taiko', t, i ? 0.4 : 0.7); if (i % 2) play.hit('taiko', t + beat * 3, 0.3); if (i === 0) play.hit('crash', t, 0.4); } }
    if (i === 7 && !last) play.hit('swell', t + L - 1.9, 0.22);
  }
}
// 戦いに勝ったあとの、みじかい結び。四度から主音へ
export function cadence(play, id, t) {
  const s = SONGS[id] || SONGS.frontier, n = (d) => midi(s, d);
  play.hit('deep', t, 0.5); [[4, 0, 1.1], [1, 1.1, 3.4]].forEach(([c, at, l]) => { for (const d of [0, 2, 4]) play.note('strings', 'strings', fold(n(c + d), 52), t + at, l, 0.72, { attack: 0.08 }); play.note('drive', 'bass', fold(n(c), 33), t + at, l, 0.8); });
  [[5, 0, 0.5], [8, 0.55, 0.5], [9, 1.1, 0.9], [8, 2, 2]].forEach(([d, at, l]) => play.note('brass', 'brass', fold(n(d), 57) , t + at, l, 0.5)); play.hit('crash', t + 1.1, 0.3);
}
