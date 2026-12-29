// 畑の勇者：ゲームの数値と文章。強さや値段を変えたいときは、まずこのファイルを直す。

// 属性。日は水に強く、水は土に強く、土は日に強い（三すくみ）
export const ELEMENTS = {
  sun: { name: '日', beats: 'water', color: '#ff8a3c' },
  water: { name: '水', beats: 'soil', color: '#4aa8ff' },
  soil: { name: '土', beats: 'sun', color: '#c08a4a' },
};

// わざ。
//   type … attack（攻撃） / heal（回復） / buff（強化）
//   target … one（1体） / all（全体） / random（ランダムに hits 回） / self（自分）
export const SKILLS = {
  attack: { name: 'こうげき', type: 'attack', target: 'one', power: 1, cost: 0, elem: null },

  sunPunch: { name: '日だまりパンチ', type: 'attack', target: 'one', power: 1.55, cost: 4, elem: 'sun', desc: '日の力で1体を攻撃' },
  splash: { name: 'トマトしぶき', type: 'attack', target: 'all', power: 1.0, cost: 8, elem: 'sun', desc: '日の力で全体を攻撃' },
  redSpirit: { name: '真っ赤な闘志', type: 'buff', target: 'all', stat: 'atk', cost: 7, desc: '味方全体の攻撃を3ターン上げる' },
  sunDrop: { name: '太陽落とし', type: 'attack', target: 'one', power: 2.7, cost: 14, elem: 'sun', desc: '日の力で1体に大きな一撃' },

  dewBlade: { name: '夜露の刃', type: 'attack', target: 'one', power: 1.55, cost: 4, elem: 'water', desc: '水の力で1体を攻撃' },
  gloss: { name: 'つやつやの守り', type: 'buff', target: 'all', stat: 'def', cost: 6, desc: '味方全体の守りを3ターン上げる' },
  rain: { name: 'むらさき雨', type: 'attack', target: 'all', power: 1.15, cost: 9, elem: 'water', desc: '水の力で全体を攻撃' },
  flash: { name: '茄子紺一閃', type: 'attack', target: 'one', power: 2.7, cost: 14, elem: 'water', desc: '水の力で1体に大きな一撃' },

  rootJab: { name: '根っこ突き', type: 'attack', target: 'one', power: 1.55, cost: 4, elem: 'soil', desc: '土の力で1体を攻撃' },
  soilWall: { name: '土の壁', type: 'buff', target: 'all', stat: 'def', cost: 6, desc: '味方全体の守りを3ターン上げる' },
  quake: { name: '地ならし', type: 'attack', target: 'all', power: 1.15, cost: 9, elem: 'soil', desc: '土の力で全体を攻撃' },
  deepRoot: { name: '千年の根', type: 'attack', target: 'one', power: 2.7, cost: 14, elem: 'soil', desc: '土の力で1体に大きな一撃' },

  care: { name: '森の手当て', type: 'heal', target: 'one', power: 1.9, cost: 5, desc: '味方1体を回復' },
  canopy: { name: '木もれ日', type: 'heal', target: 'all', power: 1.35, cost: 11, desc: '味方全体を回復' },
  forestFist: { name: 'こぶしの森', type: 'attack', target: 'one', power: 1.9, cost: 7, elem: 'soil', desc: '土の力で1体を攻撃' },
  sprout: { name: '森の息吹', type: 'heal', target: 'all', power: 2.4, cost: 18, desc: '味方全体を大きく回復' },

  kernels: { name: 'つぶ連射', type: 'attack', target: 'random', hits: 4, power: 0.5, cost: 5, elem: 'sun', desc: 'ランダムに4回攻撃' },
  popcorn: { name: 'はじける黄金', type: 'attack', target: 'all', power: 1.3, cost: 10, elem: 'sun', desc: '日の力で全体を攻撃' },
  goldRain: { name: '実りの雨', type: 'attack', target: 'random', hits: 6, power: 0.75, cost: 16, elem: 'sun', desc: 'ランダムに6回攻撃' },

  slam: { name: 'どっしり体当たり', type: 'attack', target: 'one', power: 1.6, cost: 5, elem: 'soil', desc: '土の力で1体を攻撃' },
  shell: { name: 'かたい皮', type: 'buff', target: 'all', stat: 'def', cost: 6, desc: '味方全体の守りを3ターン上げる' },
  lantern: { name: 'おばけの灯', type: 'attack', target: 'all', power: 1.25, cost: 10, elem: 'sun', desc: '日の力で全体を攻撃' },

  crisp: { name: 'みずみずしい一撃', type: 'attack', target: 'one', power: 1.55, cost: 4, elem: 'water', desc: '水の力で1体を攻撃' },
  grated: { name: 'おろし雪', type: 'attack', target: 'all', power: 1.15, cost: 9, elem: 'water', desc: '水の力で全体を攻撃' },
  soothe: { name: 'ほっこり煮込み', type: 'heal', target: 'all', power: 1.1, cost: 11, desc: '味方全体を回復' },

  // 敵の大技。1度「ためて」から放つ。弱点をつけば崩せて、まもれば大きく減らせる
  smash: { name: '渾身の一撃', type: 'attack', target: 'one', power: 2.5, cost: 0, elem: null, heavy: true },
  ravage: { name: '大暴れ', type: 'attack', target: 'all', power: 1.7, cost: 0, elem: null, heavy: true },

  // 敵のわざ（敵は水気を使わないので cost は 0）
  bite: { name: 'かじりつく', type: 'attack', target: 'one', power: 1.4, cost: 0, elem: 'soil' },
  slime: { name: 'ぬめりの波', type: 'attack', target: 'all', power: 0.75, cost: 0, elem: 'water' },
  stink: { name: 'いやなにおい', type: 'attack', target: 'all', power: 0.6, cost: 0, elem: 'soil' },
  scorch: { name: '日照りの羽音', type: 'attack', target: 'one', power: 1.45, cost: 0, elem: 'sun' },
  spore: { name: '胞子まき', type: 'attack', target: 'all', power: 0.65, cost: 0, elem: 'water' },
  dig: { name: '地中からの一撃', type: 'attack', target: 'one', power: 1.6, cost: 0, elem: 'soil' },
  dive: { name: '急降下', type: 'attack', target: 'one', power: 1.6, cost: 0, elem: 'sun' },
  gale: { name: '黒い羽ばたき', type: 'attack', target: 'all', power: 0.95, cost: 0, elem: 'sun' },
  crush: { name: 'のしかかり', type: 'attack', target: 'one', power: 1.6, cost: 0, elem: null },
};

// 野菜。base はレベル1の強さ。skills は「覚えるレベル: わざ」
export const VEGGIES = {
  tomato: {
    name: 'トマト', color: '#f0502e', elem: 'sun', base: { hp: 44, mp: 18, atk: 15, def: 10, spd: 11 },
    skills: { 1: 'sunPunch', 5: 'splash', 10: 'redSpirit', 16: 'sunDrop' },
    line: '攻めが得意。日の力で水の敵を焼く',
  },
  eggplant: {
    name: 'ナス', color: '#7a4fc0', elem: 'water', base: { hp: 42, mp: 20, atk: 14, def: 10, spd: 14 },
    skills: { 1: 'dewBlade', 5: 'gloss', 10: 'rain', 16: 'flash' },
    line: 'すばやい。水の力で土の敵を流す',
  },
  carrot: {
    name: 'ニンジン', color: '#ff8a2c', elem: 'soil', base: { hp: 48, mp: 17, atk: 14, def: 12, spd: 9 },
    skills: { 1: 'rootJab', 5: 'soilWall', 10: 'quake', 16: 'deepRoot' },
    line: '打たれ強い。土の力で日の敵をさえぎる',
  },
  daikon: {
    name: 'ダイコン', color: '#cfe3a4', elem: 'water', base: { hp: 50, mp: 19, atk: 13, def: 11, spd: 9 },
    skills: { 1: 'crisp', 8: 'grated', 13: 'soothe', 18: 'flash' },
    line: '体力があり、あとで回復も覚える',
  },
  broccoli: {
    name: 'ブロッコリー', color: '#5cb84c', elem: 'soil', base: { hp: 45, mp: 26, atk: 11, def: 11, spd: 10 },
    skills: { 1: 'care', 6: 'forestFist', 9: 'canopy', 15: 'sprout' },
    line: '仲間の手当てが得意な森の医者',
  },
  pumpkin: {
    name: 'カボチャ', color: '#f09028', elem: 'soil', base: { hp: 60, mp: 15, atk: 13, def: 15, spd: 6 },
    skills: { 1: 'slam', 8: 'shell', 13: 'lantern', 18: 'deepRoot' },
    line: 'とにかくかたい。足はおそい',
  },
  corn: {
    name: 'トウモロコシ', color: '#ffd84a', elem: 'sun', base: { hp: 43, mp: 22, atk: 15, def: 9, spd: 13 },
    skills: { 1: 'kernels', 8: 'popcorn', 13: 'redSpirit', 18: 'goldRain' },
    line: 'つぶの連射で手数をかせぐ',
  },
};
export const STARTERS = ['tomato', 'eggplant', 'carrot'];

// 育ちの段階（見た目も変わる）
export const STAGES = [
  { from: 1, name: '若葉', scale: 1, bonus: 1 },
  { from: 12, name: '完熟', scale: 1.12, bonus: 1.08 },
  { from: 24, name: '伝説', scale: 1.24, bonus: 1.18 },
];

// 敵。look は models.js の形の名前、tint は色
export const FOES = {
  aphid: { name: 'アブラムシ', elem: 'water', look: 'beetle', tint: '#8fd16a', size: 0.75, base: { hp: 24, atk: 10, def: 7, spd: 12 }, skills: [] },
  caterpillar: { name: 'イモムシ', elem: 'soil', look: 'caterpillar', tint: '#7cc84a', size: 0.9, base: { hp: 34, atk: 11, def: 8, spd: 6 }, skills: ['bite'] },
  ladybug: { name: 'テントウダマシ', elem: 'sun', look: 'beetle', tint: '#e8582c', size: 0.9, base: { hp: 28, atk: 12, def: 9, spd: 10 }, skills: ['scorch'] },
  slug: { name: 'ナメクジ', elem: 'water', look: 'slug', tint: '#b59ad0', size: 1, base: { hp: 40, atk: 11, def: 8, spd: 5 }, skills: ['slime'] },
  stinkbug: { name: 'カメムシ', elem: 'soil', look: 'beetle', tint: '#6f8f3a', size: 1, base: { hp: 32, atk: 12, def: 13, spd: 8 }, skills: ['stink'] },
  mushroom: { name: 'アカカサダケ', elem: 'water', look: 'mushroom', tint: '#d8453c', size: 1, base: { hp: 36, atk: 13, def: 8, spd: 9 }, skills: ['spore'] },
  mole: { name: 'モグラ兵', elem: 'soil', look: 'mole', tint: '#7a5a48', size: 1, base: { hp: 40, atk: 14, def: 11, spd: 9 }, skills: ['dig'] },
  redworm: { name: '日焼けイモムシ', elem: 'sun', look: 'caterpillar', tint: '#e07a3a', size: 1.05, base: { hp: 38, atk: 14, def: 9, spd: 8 }, skills: ['scorch'] },
  dewbug: { name: 'ルリハムシ', elem: 'water', look: 'beetle', tint: '#3f7fd0', size: 0.95, base: { hp: 32, atk: 14, def: 11, spd: 14 }, skills: ['slime'] },
  crow: { name: 'カラス', elem: 'sun', look: 'crow', tint: '#3a3f58', size: 1, base: { hp: 38, atk: 16, def: 10, spd: 15 }, skills: ['dive'] },
  ironbug: { name: 'クロガネムシ', elem: 'soil', look: 'beetle', tint: '#5a6470', size: 1.15, base: { hp: 38, atk: 14, def: 17, spd: 7 }, skills: ['bite'] },
  nightslug: { name: 'ヨルナメクジ', elem: 'water', look: 'slug', tint: '#4a5fa8', size: 1.1, base: { hp: 50, atk: 14, def: 9, spd: 6 }, skills: ['slime'] },

  // 主（ボス）
  kingworm: { name: 'イモムシ大王', elem: 'soil', look: 'caterpillar', tint: '#5fae3c', size: 1.9, boss: true, base: { hp: 150, atk: 13, def: 10, spd: 8 }, skills: ['bite', 'crush'] },
  bigslug: { name: '沼主ヌメリ', elem: 'water', look: 'slug', tint: '#8a5fc0', size: 2.1, boss: true, base: { hp: 215, atk: 13, def: 10, spd: 7 }, skills: ['slime', 'crush'] },
  general: { name: 'モグラ将軍', elem: 'soil', look: 'mole', tint: '#5a4038', size: 2, boss: true, base: { hp: 205, atk: 15, def: 13, spd: 10 }, skills: ['dig', 'stink'] },
  crowking: { name: '大ガラス クロバネ', elem: 'sun', look: 'crow', tint: '#23263c', size: 2.2, boss: true, base: { hp: 235, atk: 17, def: 13, spd: 14 }, skills: ['gale', 'dive'] },
};

// 場所。lv は出てくる敵のレベルの幅、wild は仲間にできる野良の野菜
export const AREAS = [
  {
    id: 'village', name: 'はじまりの畑', safe: true,
    colors: { ground: '#83b45a', ground2: '#5f9a48', path: '#d9b98a', sky: '#7cc4f2', haze: '#dff1f7', leaf: '#5fae45', sun: '#fff1d0' },
  },
  {
    id: 'meadow', name: 'みどりの草原', lv: [1, 5], foes: ['aphid', 'caterpillar', 'ladybug'], wild: ['broccoli', 'daikon'], boss: 'kingworm', bossLv: 7, group: [1, 2],
    colors: { ground: '#88b95c', ground2: '#5a9a4a', path: '#dcc08c', sky: '#74c2f5', haze: '#e4f4f6', leaf: '#6abb48', sun: '#fff0cc' },
    intro: '風のとおる草原。葉を食べる虫がふえている。',
  },
  {
    id: 'forest', name: 'しめりの森', lv: [7, 12], foes: ['slug', 'stinkbug', 'mushroom'], wild: ['pumpkin'], boss: 'bigslug', bossLv: 14, group: [2, 3],
    colors: { ground: '#5c9a58', ground2: '#3f7a4c', path: '#9a8a68', sky: '#86b8b4', haze: '#bcd9cc', leaf: '#3f8a4e', sun: '#e6f5d6' },
    intro: '朝露のかわかない森。奥の沼に、ぬめる影。',
  },
  {
    id: 'waste', name: 'かわきの荒れ地', lv: [14, 19], foes: ['mole', 'redworm', 'dewbug'], wild: ['corn'], boss: 'general', bossLv: 21, group: [2, 3],
    colors: { ground: '#d9b070', ground2: '#c0905a', path: '#efd6a4', sky: '#f0b878', haze: '#f8e0b8', leaf: '#a8a850', sun: '#ffe0b0' },
    intro: '土のやせた荒れ地。地面の下で、だれかが掘っている。',
  },
  {
    id: 'hill', name: 'カラスの丘', lv: [21, 26], foes: ['crow', 'ironbug', 'nightslug'], wild: [], boss: 'crowking', bossLv: 29, group: [2, 3],
    colors: { ground: '#7f7fa8', ground2: '#5f6090', path: '#b8a8b8', sky: '#6a5a94', haze: '#e8a898', leaf: '#6a6098', sun: '#ffc8a8' },
    intro: '夕やみの丘。黒い羽が、空をおおっている。',
  },
  {
    // クリア後の場所。1回勝つごとに深くなり、敵が強くなり続ける
    id: 'deep', name: '底なしの畑', endless: true, lv: [28, 30], foes: ['mole', 'crow', 'ironbug', 'nightslug', 'mushroom', 'redworm', 'dewbug'], wild: [], group: [3, 3],
    colors: { ground: '#4a7a88', ground2: '#335a70', path: '#88b0a8', sky: '#24325c', haze: '#5a80a0', leaf: '#4aa090', sun: '#c8e0ff' },
    intro: '畑の下の、もうひとつの畑。勝つたびに深くなる。',
  },
];

export const RULES = {
  maxLevel: 99,
  maxPlots: 9,
  startPlots: 2,
  maxSoil: 20,
  partySize: 3,
  growth: 0.14,              // レベルが1上がるごとの強さの伸び
  growBattles: 5,            // 種が育ちきるまでの戦闘回数
  growBattlesFed: 3,         // 傷んだ野菜を肥料にしたときの戦闘回数
  soilLevel: 1.8,            // 土の力が1上がるごとに、とれる野菜のレベルがどれだけ上がるか
  inherit: 0.4,              // 肥料にした野菜のレベルを、次の野菜がどれだけ受けつぐか
  realMinutesPerTick: 20,    // 遊んでいない間も、この分数ごとに戦闘1回分だけ畑が育つ
  realTickMax: 12,           // 1回の留守で育つ上限
  battleRecover: 0.2,        // 戦闘に勝ったあとに戻る体力・水気の割合
  foePower: 1.15,            // 敵の攻撃の強さ（全体にかかる倍率）
  foeHp: 1.2,                // 敵の体力（全体にかかる倍率）
  soilCost: 60,              // 土を肥やす最初の値段と、1段ごとの値上がり
  soilCostUp: 1.65,
  chargeRate: 0.22,          // 敵が大技をためはじめる見込み（主は chargeRateBoss）
  chargeRateBoss: 0.42,
  guardHeavy: 0.3,           // まもっているとき、大技のダメージがこの割合になる
  streakStep: 0.1,           // 村に帰らず勝ち続けると、1勝ごとに養分がこの割合ずつふえる
  streakMax: 10,             // 連戦ボーナスが上がりきる勝ち数
  dewChance: 0.2,            // 勝ったときに朝露を拾う見込み
};
