// AFTERGLOW：五つの星人。星系・産物・船・装備・乗り手と、たがいの仲。
// 星人を足すときは、ここに書き足し、forms.js に船（F 戦う船・H 運ぶ船）と港の形、icons.js に紋章、faces.js に顔を足す。

// ─────────────────────────────── 星人

// base はじめの好感（−100〜100）。friends と foes は、たがいの仲（片方に書けば、もう片方にも効く）
export const PEOPLES = {
  golm: {
    en: 'GOLM', name: 'ゴルム星人', color: '#e8a860', home: 'golma', base: 5, friends: ['vras'], foes: ['lume', 'fiol'], face: 'golm',
    line: '岩の体で、千年を生きる。話は遅いが、約束は山より動かない。光る石を掘ったことで、ルーメン星人に恨まれている。',
    hail: '……客か。座れ。急ぐ話なら、百年後に聞く。', cold: '……おまえの名は、もう石に刻んである。悪いほうの石だ。', help: '……友に、石を投げるな。', rob: '……覚えたぞ。岩は、忘れない。', spill: '……持っていけ。重いものから、手を放すだけだ。', plea: '……助けは、いるか？　いる。たぶん、いますぐ。', thanks: '……この恩は、孫の孫まで語る。',
  },
  selk: {
    en: 'SELKA', name: 'セルカ星人', color: '#56dcea', home: 'selka', base: 15, friends: ['fiol'], foes: ['vras'], face: 'selk',
    line: '水で満たした船に乗り、歌で話す。傷を治すことでは、辺境でならぶ者がない。海をひとつ、ヴラスクに焼かれた。',
    hail: 'ようこそ、乾いた友よ。ここの潮は、だれも追い返しません。', cold: 'あなたの船が来ると、歌がやみます。', help: '潮が満ちました。あなたを、ひとりにはしません。', rob: 'なぜ。わたしたちは、歌っていただけなのに。', spill: '真珠ならあげます。子どもたちの水だけは、抜かないで。', plea: '水がもれています。だれか、だれか聞こえますか。', thanks: 'あなたの名前で、歌をひとつ作ります。',
  },
  vras: {
    en: 'VRASK', name: 'ヴラスク星人', color: '#ff6a5e', home: 'vrask', base: -45, friends: ['golm'], foes: ['selk'], face: 'vras',
    line: '甲殻の戦士。強いものだけが名を持つ。弱さを憎み、借りを返さぬことをもっと憎む。人間のことは、まだ認めていない。',
    hail: '名のれ、軟らかいもの。……よし。今日は殺さない。', cold: '牙のないものが、われらの空を飛ぶな。', help: '借りを返しにきた。その首は、われらの獲物だ。', rob: 'いい牙だ。抜いてやる。', spill: '荷は負けた者のものではない。取れ。次は、おまえの番だ。', plea: '助けなど呼ばぬ。……だが、見ているだけなら、恥を知れ。', thanks: '名を覚えた。われらが名を覚えるのは、めずらしいことだ。',
  },
  fiol: {
    en: 'FIOLE', name: 'フィオル星人', color: '#a6e26a', home: 'fiole', base: 8, friends: ['selk', 'lume'], foes: ['golm'], face: 'fiol',
    line: 'ひとつの根でつながる、森そのものの人びと。ひとりが知れば、みなが知る。ゴルムの坑道に、根を切られた。',
    hail: 'あなたの足音を、根が聞いていました。お茶がはいっています。', cold: '根が、あなたを覚えています。土が、あなたを拒みます。', help: 'ひとりを刺せば、森がふりむきます。', rob: 'いま、みなが痛がりました。みなが、です。', spill: '種は持っていってください。どこでも、芽は出ますから。', plea: '枝が折れます。風より速いかた、いませんか。', thanks: '森のいちばん日あたりのいい場所に、あなたの木を植えます。',
  },
  lume: {
    en: 'LUMEN', name: 'ルーメン星人', color: '#dcb4ff', home: 'lumen', base: -10, friends: ['fiol'], foes: ['golm'], face: 'lume',
    line: '結晶の体に、光で考えを宿す。死ねば石になり、その石をゴルムが掘って売った。帝星の光が消えた夜のことを、いちばんよく知っている。',
    hail: 'あなたの影は、まっすぐですね。入港を許します。', cold: 'あなたは、光をさえぎる。', help: '屈折角、確定。あなたへ向かう影を、消します。', rob: '割れた音を、記録しました。', spill: 'それは荷ではない。だが、光を失うよりはいい。', plea: '光が散る。ひとつでもいい、受けとめて。', thanks: 'あなたを、明るいほうの名で記録します。',
  },
};
// 好感の区切り。attack 以下で襲ってくる。friend 以上で守ってくれて、船を売ってくれる。ally では、よその星系へも駆けつける
export const BOND = { attack: -40, cold: -15, friend: 30, ally: 70, easy: 60, cheap: 0.14, dear: 0.22, shop: 0.15 };
// 好感の上がり下がり。ripple は、仲間と敵に伝わる割合
export const DEEDS = { provoke: -8, rob: -7, sink: -10, guard: -6, foe: 4, pirate: 1, rescue: 10, job: 5, gift: 9, trade: 1500, tradeMax: 3, ripple: 0.35 };

// ─────────────────────────────── 星系（書き方は data.js の SYSTEMS と同じ）

// perk は、その星系だけの性質。rich 良い岩が多い / graves 信号が多い / storm 防壁が戻らない / mend 船体が直る / swift 巡航が速い / haven 海賊なし / fog 積荷で狙われない / bazaar 店が大きい / bounty 懸賞金2倍 / relay 跳躍がただ / gale 加速が減らない
export const PERKS = {
  rich: { en: 'RICH ORE', text: '鉄をふくむ岩が多い' }, graves: { en: 'WRECKS', text: '信号が倍ある' }, storm: { en: 'ION STORM', text: '防壁が回復しない' }, mend: { en: 'SPORE MIST', text: '船体がゆっくり直る' }, swift: { en: 'CLEAR LANE', text: '巡航が速い' },
  haven: { en: 'SAFE HAVEN', text: '海賊が来ない' }, fog: { en: 'DARK FOG', text: '積荷を見られない' }, bazaar: { en: 'GRAND BAZAAR', text: '品ぞろえが多い' }, bounty: { en: 'BLOOD MONEY', text: '海賊の懸賞金が2倍' }, relay: { en: 'RELAY GATE', text: '跳躍がただ' }, gale: { en: 'SOLAR WIND', text: 'BOOST が減らない' },
};
export const STARS = {
  golma: {
    en: 'GOLMA', name: 'ゴルマ', people: 'golm', line: '割れた惑星のかけらの上に、岩の人びとが街を彫った。', links: ['kantera', 'marea', 'kharn'],
    law: 0, pirates: 0.3, level: 3, sky: { a: '#1c120a', b: '#8a5a26', c: '#3a2c22', density: 0.7, seed: 101 }, sun: { dir: [0.6, 0.24, -0.6], color: '#ffc98a', power: 3, size: 2900 },
    planet: { kind: 'rock', dir: [-0.6, -0.3, -0.75], size: 6400, colors: ['#8a6844', '#4a3424', '#d8a468'], rim: '#ffc47a', ring: '#a88460' },
    station: { en: 'GOLMA DEEP', name: 'ゴルマ大坑都', model: 'golm1', pos: [0, 100, -4200] }, gate: [500, 0, 900], belt: [2600, 0, -2400], rocks: 1.3,
  },
  kharn: {
    en: 'KHARN', name: 'カーン', people: 'golm', line: '星が一つ、まるごと砕けた跡。岩の人びとの墓地で、いちばん豊かな鉱床。', links: ['golma', 'kurose', 'gorah'], perk: 'rich',
    law: 0, pirates: 0.6, level: 4, sky: { a: '#0c0e10', b: '#4a4a44', c: '#6a3a1c', density: 0.6, seed: 107 }, sun: { dir: [-0.7, 0.2, -0.5], color: '#ffb070', power: 2.6, size: 1300 },
    planet: { kind: 'rock', dir: [0.5, 0.1, -0.85], size: 3600, colors: ['#3c3834', '#1c1a1a', '#ff8a3c'], rim: '#ff9a50' },
    station: { en: 'KHARN QUARRY', name: 'カーン石切場', model: 'golm2', pos: [-200, 0, -3900] }, gate: [-400, 100, 900], belt: [1500, 0, -2500], rocks: 1.3,
  },
  selka: {
    en: 'SELKA', name: 'セルカ', people: 'selk', line: '陸のない星。歌う人びとの灯りが、海の底からのぼってくる。', links: ['halba', 'marea'],
    law: 0, pirates: 0.3, level: 2, sky: { a: '#04182a', b: '#1a7a9a', c: '#2c3c7a', density: 0.62, seed: 113 }, sun: { dir: [0.5, 0.5, 0.55], color: '#e8fbff', power: 3.2, size: 1500 },
    planet: { kind: 'ocean', dir: [0.5, -0.45, -0.78], size: 7000, colors: ['#0c4f8a', '#1c7fa4', '#9ff0e8'], rim: '#7ff4ff' },
    station: { en: 'SELKA TIDE', name: '潮の都セルカ', model: 'selk1', pos: [0, 0, -4100] }, gate: [-500, 100, 900], belt: [-2900, -100, -2100], rocks: 0.7,
  },
  marea: {
    en: 'MAREA', name: 'マレア', people: 'selk', line: 'ヴラスクに焼かれた海。沈んだ艦隊が、いまも輪になって回っている。', links: ['selka', 'golma'], perk: 'graves',
    law: 0, pirates: 0.7, level: 3, sky: { a: '#0a0e1c', b: '#345a7c', c: '#7a3c3c', density: 0.75, seed: 127 }, sun: { dir: [-0.4, 0.3, -0.8], color: '#ffd8c8', power: 2.7, size: 2400 },
    planet: { kind: 'ice', dir: [-0.75, -0.2, -0.55], size: 4800, colors: ['#6a8ca4', '#3c4c5c', '#c8dce4'], rim: '#9fd4ff', ring: '#7c8c9c' },
    station: { en: 'MAREA WARD', name: 'マレア療養所', model: 'selk2', pos: [200, 100, -3900] }, gate: [400, -50, 900], belt: [2700, 200, -2000],
  },
  fiole: {
    en: 'FIOLE', name: 'フィオレ', people: 'fiol', line: '宇宙に枝をのばす、一本の大きな木。港は、その花のひとつにすぎない。', links: ['mizuho', 'sylva'],
    law: 0, pirates: 0.25, level: 2, sky: { a: '#0c1a10', b: '#4a8a3a', c: '#8a5a7a', density: 0.64, seed: 131 }, sun: { dir: [0.7, 0.4, 0.3], color: '#fff6c8', power: 3.3, size: 2200 },
    planet: { kind: 'ocean', dir: [-0.5, -0.45, -0.75], size: 6600, colors: ['#2c6a4a', '#7ab04a', '#f0d8e8'], rim: '#c8ff9a' },
    station: { en: 'FIOLE BLOOM', name: 'フィオレの花', model: 'fiol1', pos: [0, 0, -4200] }, gate: [500, 150, 900], belt: [3000, 100, -2200], rocks: 0.8,
  },
  sylva: {
    en: 'SYLVA', name: 'シルヴァ', people: 'fiol', line: '胞子の霧につつまれた若い森。傷ついた船が、ここで眠る。', links: ['fiole'], perk: 'mend',
    law: 0, pirates: 0.5, level: 3, sky: { a: '#121a14', b: '#7a8a3c', c: '#3c6a5a', density: 0.88, seed: 137 }, sun: { dir: [-0.3, 0.35, 0.8], color: '#f4ffcc', power: 2.8, size: 1800 },
    planet: { kind: 'gas', dir: [0.7, -0.15, -0.6], size: 4200, colors: ['#8aa44c', '#4c6a34', '#e0eca0'], rim: '#dcff8a' },
    station: { en: 'SYLVA NURSERY', name: 'シルヴァの苗床', model: 'fiol2', pos: [-200, 0, -3800] }, gate: [-300, 0, 900], belt: [-2600, 0, -2300],
  },
  lumen: {
    en: 'LUMEN', name: 'ルーメン', people: 'lume', line: '結晶の塔が、遠い恒星の光を一日じゅう折り曲げている。', links: ['ordona', 'prisma'],
    law: 0, pirates: 0.3, level: 4, sky: { a: '#120c22', b: '#7a5ab4', c: '#3a7a9a', density: 0.5, seed: 149 }, sun: { dir: [-0.6, 0.45, -0.5], color: '#f4e8ff', power: 3.5, size: 1600 },
    planet: { kind: 'ice', dir: [0.65, -0.35, -0.65], size: 5600, colors: ['#b49cdc', '#6a5a9a', '#f4ecff'], rim: '#e4c8ff', ring: '#c8b4e8' },
    station: { en: 'LUMEN PRISM', name: '光の塔ルーメン', model: 'lume1', pos: [0, 0, -4200] }, gate: [-400, 100, 900], belt: [-3000, 200, -2200], rocks: 0.8,
  },
  prisma: {
    en: 'PRISMA', name: 'プリズマ', people: 'lume', line: '光の道がまっすぐに通る空。結晶の人びとは、ここで死者を星に返す。', links: ['lumen'], perk: 'swift',
    law: 0, pirates: 0.45, level: 5, sky: { a: '#0a0a1c', b: '#9a4c9a', c: '#3c8aa0', density: 0.42, seed: 151 }, sun: { dir: [0.35, 0.6, -0.7], color: '#ffe8fb', power: 3.4, size: 2600 },
    planet: { kind: 'gas', dir: [-0.7, -0.3, -0.6], size: 5200, colors: ['#c88ad0', '#6a4c9c', '#b8f0f4'], rim: '#ffc8f4', ring: '#d8a8e4' },
    station: { en: 'PRISMA CHOIR', name: 'プリズマ聖堂', model: 'lume2', pos: [100, 50, -4000] }, gate: [300, 100, 900], belt: [2700, -200, -2500],
  },
  vrask: {
    en: 'VRASK', name: 'ヴラスク', people: 'vras', line: '赤い空の下の、甲殻の要塞。門をくぐるだけで、値ぶみをされる。', links: ['kurose', 'gorah'],
    law: 0, pirates: 0.1, level: 4, sky: { a: '#1c0606', b: '#9a2c1c', c: '#4c1c3a', density: 0.78, seed: 163 }, sun: { dir: [0.5, 0.2, 0.7], color: '#ffb8a0', power: 3, size: 3200 },
    planet: { kind: 'city', dir: [-0.55, -0.4, -0.75], size: 6000, colors: ['#5a2420', '#2c1214', '#ff6a3c'], rim: '#ff7a5a' },
    station: { en: 'VRASK HIVE', name: 'ヴラスク砦', model: 'vras1', pos: [0, 0, -4200] }, gate: [400, 0, 900], belt: [-2800, 100, -2400],
  },
  gorah: {
    en: 'GORAH', name: 'ゴラ', people: 'vras', line: '若い戦士が名を得るための、嵐の空。帰ってきたものだけが数えられる。', links: ['vrask', 'kharn'], perk: 'storm',
    law: 0, pirates: 0.5, level: 6, sky: { a: '#100a14', b: '#5c3c7c', c: '#8a2c1c', density: 0.92, seed: 167 }, sun: { dir: [-0.6, 0.15, -0.7], color: '#ff9a7a', power: 2.6, size: 2000 },
    planet: { kind: 'gas', dir: [0.7, -0.2, -0.6], size: 5400, colors: ['#8a3c2c', '#3c1c2c', '#ffb07a'], rim: '#ff8a6a' },
    station: { en: 'GORAH PIT', name: 'ゴラ闘技場', model: 'vras2', pos: [150, 0, -3900] }, gate: [-400, 50, 900], belt: [2500, 0, -2600], rocks: 1.3,
  },
};

// ─────────────────────────────── 産物と市場

export const SPECIALS = {
  spore: { name: '胞子茶', base: 110, depth: 125, by: 'fiol' },
  blade: { name: '甲殻鋼', base: 180, depth: 100, by: 'vras' },
  geode: { name: '晶洞石', base: 200, depth: 95, by: 'golm' },
  pearl: { name: '深海真珠', base: 240, depth: 85, by: 'selk' },
  prism: { name: '光晶', base: 300, depth: 70, by: 'lume' },
};
// 仲の悪い星どうしは、じかに取り引きしない。だから敵の星の産物は高く売れ、あいだに立つ人間がもうかる
export const PORTS = {
  golma: { water: 1.2, ore: 0.5, food: 1.45, metal: 0.62, medicine: 1.45, wine: 1.3, spore: 1.55, blade: 1.3, geode: 0.66, prism: 1.5 },
  kharn: { ore: 0.45, food: 1.5, metal: 0.6, wares: 1.45, parts: 1.45, blade: 1.25, geode: 0.58, pearl: 1.3 },
  selka: { water: 0.5, food: 1.25, metal: 1.4, wares: 1.3, parts: 1.35, medicine: 0.72, spore: 1.4, blade: 1.5, pearl: 0.66 },
  marea: { water: 0.5, ore: 1.45, food: 1.35, metal: 1.35, medicine: 0.85, wares: 1.4, geode: 1.3, pearl: 0.58 },
  fiole: { water: 1.3, food: 0.6, metal: 1.25, parts: 1.4, wine: 0.72, spore: 0.66, geode: 1.5, pearl: 1.3, prism: 1.3 },
  sylva: { water: 1.45, ore: 1.3, food: 0.6, wares: 1.45, medicine: 0.82, spore: 0.56, prism: 1.35 },
  lumen: { water: 1.2, ore: 1.45, metal: 1.3, parts: 0.72, wine: 1.3, relic: 1.6, spore: 1.35, geode: 1.5, prism: 0.66 },
  prisma: { metal: 1.4, wares: 0.8, parts: 0.75, medicine: 1.35, wine: 1.4, blade: 1.3, pearl: 1.25, prism: 0.58 },
  vrask: { ore: 1.4, food: 1.5, metal: 1.45, parts: 1.2, medicine: 1.45, arms: 0.55, geode: 1.3, blade: 0.66, pearl: 1.5 },
  gorah: { water: 1.5, food: 1.6, wine: 1.5, medicine: 1.5, arms: 0.5, relic: 0.7, blade: 0.56, geode: 1.35 },
};
// 人間の港でも、星人の産物を買ってくれる
export const IMPORTS = { halba: { spore: 1.35, geode: 1.2 }, kantera: { blade: 1.3, pearl: 1.25 }, mizuho: { pearl: 1.3, prism: 1.2 }, ordona: { pearl: 1.35, prism: 1.35, spore: 1.2 }, kurose: { geode: 1.3, blade: 1.35, prism: 1.2 } };
export const PORT_TIER = { golma: 3, kharn: 3, selka: 3, marea: 2, fiole: 3, sylva: 2, lumen: 4, prisma: 4, vrask: 4, gorah: 3 };
export const PORT_SHARES = {
  golma: { golm: 46, eisenbruch: 34, holloway: 20 }, kharn: { golm: 48, eisenbruch: 32, nordhav: 20 },
  selka: { selk: 46, hayate: 28, holloway: 26 }, marea: { selk: 48, nordhav: 30, hayate: 22 },
  fiole: { fiol: 46, hayate: 30, jinglan: 24 }, sylva: { fiol: 48, holloway: 28, hayate: 24 },
  lumen: { lume: 46, jinglan: 38, hayate: 16 }, prisma: { lume: 48, jinglan: 36, nordhav: 16 },
  vrask: { vras: 50, eisenbruch: 28, nordhav: 22 }, gorah: { vras: 52, nordhav: 28, eisenbruch: 20 },
};

// ─────────────────────────────── 造船所・船・装備（書き方は catalog.js と同じ）

const yard = (id, names, line) => ({ name: PEOPLES[id].en, jp: PEOPLES[id].name, at: PEOPLES[id].home, color: PEOPLES[id].color, roots: PEOPLES[id].name, names, line, people: id });
export const YARDS = {
  golm: yard('golm', '岩の名', '船は造らない。岩の中に眠っている船を、掘り出す。'),
  selk: yard('selk', '海の精の名', '水をつつむ殻を、歌で固めて育てる。'),
  vras: yard('vras', '牙と爪の名', '倒した敵の甲殻を、次の船に貼る。'),
  fiol: yard('fiol', '植物の名', '種をまいて、十年待つ。できた船は、少しずつ自分で直る。'),
  lume: yard('lume', '光の名', '死んだ者の体から磨きだす。乗ることは、弔うこと。'),
};
export const ALIEN_HULLS = {
  golmF: { maker: 'golm', line: 'gun', en: 'BASALT', name: 'バサルト', note: '六角の岩柱を束ねた砲艇。中は、いつも少し暖かい。', hull: 620, shield: 0.8, speed: 72, accel: 0.75, turn: 1.1, cargo: 30, guns: 4, rack: 1.2, turrets: 0, price: 68000, size: 1.35 },
  golmH: { maker: 'golm', line: 'mine', en: 'MONOLITH', name: 'モノリス', note: '掘りながら育つ船。岩を食べて、少し大きくなるという。', hull: 820, shield: 0.9, speed: 54, accel: 0.5, turn: 0.75, cargo: 170, guns: 2, rack: 0.5, turrets: 2, price: 118000, size: 2.2 },
  selkF: { maker: 'selk', line: 'escort', en: 'NEREID', name: 'ネレイド', note: '操縦席は水で満ちている。人間用に、少しだけ抜いてある。', hull: 190, shield: 2, speed: 108, accel: 1.15, turn: 1.8, cargo: 24, guns: 2, rack: 1, turrets: 1, price: 62000, size: 1.1 },
  selkH: { maker: 'selk', line: 'cargo', en: 'LEVIATH', name: 'レヴィアス', note: '鯨の形の水船。積荷は、胃のあたりに入る。', hull: 420, shield: 2, speed: 74, accel: 0.7, turn: 0.9, cargo: 210, guns: 2, rack: 0.5, turrets: 2, price: 112000, size: 2.3 },
  vrasF: { maker: 'vras', line: 'fight', en: 'TALON', name: 'タロン', note: '人間の背には合わない座席。首をすくめて乗る。', hull: 230, shield: 0.9, speed: 142, accel: 1.65, turn: 2.35, cargo: 6, guns: 5, rack: 1, turrets: 0, price: 88000, size: 1 },
  vrasH: { maker: 'vras', line: 'missile', en: 'CARAPACE', name: 'カラペイス', note: '艦隊の腹を運ぶ船。腹の中身は、荷か、兵か、毒針。', hull: 600, shield: 1.1, speed: 82, accel: 0.8, turn: 1.05, cargo: 80, guns: 3, rack: 4.2, turrets: 2, price: 138000, size: 2.1 },
  fiolF: { maker: 'fiol', line: 'carrier', en: 'DANDELION', name: 'ダンデライオン', note: '綿毛のひとつずつが、自分で飛んで敵を刺す。', hull: 260, shield: 1.1, speed: 100, accel: 1, turn: 1.55, cargo: 20, guns: 2, rack: 0.8, turrets: 0, bays: 3, price: 76000, size: 1.15 },
  fiolH: { maker: 'fiol', line: 'cargo', en: 'SEEDPOD', name: 'シードポッド', note: '莢のならぶ、長いつる。冬を越すたびに、莢がひとつ増える。', hull: 380, shield: 1.2, speed: 78, accel: 0.75, turn: 0.95, cargo: 160, guns: 2, rack: 0.5, turrets: 1, price: 74000, size: 2 },
  lumeF: { maker: 'lume', line: 'stealth', en: 'SHARD', name: 'シャード', note: '光を曲げて、自分のうしろの星を見せる。', hull: 170, shield: 1.7, speed: 144, accel: 1.5, turn: 2.1, cargo: 30, guns: 3, rack: 1, turrets: 0, price: 110000, size: 1 },
  lumeH: { maker: 'lume', line: 'fast', en: 'OBELISK', name: 'オベリスク', note: '折れた塔が、そのまま飛んでいる。静かで、速い。', hull: 340, shield: 1.8, speed: 138, accel: 1.2, turn: 1.3, cargo: 110, guns: 2, rack: 0.8, turrets: 2, price: 158000, size: 2 },
};
export const ALIEN_GEAR = {
  magma3: { slot: 'gun', tier: 3, by: 'golm', name: 'MAGMA SPITTER', dmg: 30, rate: 1.5, pellets: 3, range: 620, speed: 620, color: '#ff9a3c', vsHull: 1.3, price: 12500, note: '溶けた岩を三つずつ。船体に強い' },
  strata4: { slot: 'plate', tier: 4, by: 'golm', name: 'STRATA PLATE', hull: 680, heavy: 0.2, price: 25000, note: '岩の層。おそろしく硬く、おそろしく重い' },
  core3: { slot: 'device', tier: 3, by: 'golm', name: 'DEEP CORE', dig: 46, loot: 2, price: 9800, note: '近くの岩を、自動で掘る。荷も引き寄せる' },
  tide3: { slot: 'shield', tier: 3, by: 'selk', name: 'TIDE VEIL', power: 150, regen: 48, price: 12000, note: '満ち引きする防壁。戻りが速い' },
  tide4: { slot: 'shield', tier: 4, by: 'selk', name: 'ABYSS VEIL', power: 280, regen: 66, price: 36000, note: '深い海の防壁。戻りが速い' },
  song3: { slot: 'device', tier: 3, by: 'selk', name: 'MENDING SONG', mend: 0.02, price: 13000, note: '歌が船体を直す' },
  fang3: { slot: 'gun', tier: 3, by: 'vras', name: 'VENOM FANG', dmg: 8.5, rate: 9, speed: 780, slow: 0.7, vsHull: 1.25, color: '#ff5a7a', price: 13000, note: '毒が足を鈍らせる。船体に強い' },
  sting4: { slot: 'launcher', tier: 4, by: 'vras', name: 'STINGER HIVE', dmg: 105, count: 20, salvo: 4, speed: 460, turn: 2.4, price: 31000, note: '4発ずつ。とても速い' },
  wing4: { slot: 'engine', tier: 4, by: 'vras', name: 'RAGE WING', mult: 1.24, boost: 10, twist: 1.2, price: 30000, note: 'よく曲がり、加速も長い' },
  bark3: { slot: 'plate', tier: 3, by: 'fiol', name: 'LIVING BARK', hull: 130, heavy: 0.02, mend: 0.008, price: 11500, note: '生きた樹皮。自分で直る' },
  puff3: { slot: 'launcher', tier: 3, by: 'fiol', name: 'SPORE CLOUD', dmg: 70, count: 10, salvo: 2, speed: 300, turn: 2.6, splash: 110, slow: 3, price: 11000, note: '広がる胞子が、まとめて鈍らせる' },
  seed4: { slot: 'device', tier: 4, by: 'fiol', name: 'SEED NEST', bays: 2, price: 33000, note: '無人機が2機、一緒に戦う' },
  ray3: { slot: 'gun', tier: 3, by: 'lume', name: 'PRISM RAY', dmg: 15, rate: 5, speed: 2200, range: 1300, vsShield: 1.25, color: '#f0c8ff', price: 14000, note: '光の速さで届く。防壁に強い' },
  ray4: { slot: 'gun', tier: 4, by: 'lume', name: 'DAWN RAY', dmg: 27, rate: 5.4, speed: 2600, range: 1500, vsShield: 1.25, pierce: 0.15, color: '#ffe0ff', price: 37000, note: '遠くまで、すぐ届く。防壁に強い' },
  glide4: { slot: 'engine', tier: 4, by: 'lume', name: 'LIGHTSAIL', mult: 1.32, boost: 5, price: 31000, note: '速い。加速は短い' },
};

// ─────────────────────────────── 飛んでいる船・乗り手

const crew = (id, hull, shield, speed, turn, dmg, rate, size) => ({ name: `${PEOPLES[id].en}の護り手`, model: `${id}F`, hull, shield, grow: 0.42, speed, turn, dmg, dmgUp: 1.1, rate, size, color: { golm: '#ffae5a', selk: '#7ff0ff', vras: '#ff5a5a', fiol: '#c8ff7a', lume: '#eac4ff' }[id], people: id });
const haul = (id, hull, shield, speed) => ({ name: `${PEOPLES[id].en}の貨物船`, model: `${id}H`, hull, shield, grow: 0.3, speed, turn: 0.5, dmg: 0, dmgUp: 0, rate: 0, size: 2, color: '#ffffff', people: id, meek: true });
export const ALIEN_CRAFT = {
  golmF: crew('golm', 130, 40, 74, 1.3, 7, 2, 1.35), selkF: crew('selk', 60, 100, 100, 1.9, 4, 3, 1.1), vrasF: crew('vras', 80, 40, 124, 2.3, 4.6, 3.6, 1), fiolF: crew('fiol', 90, 50, 96, 1.8, 4, 3, 1.15), lumeF: crew('lume', 46, 90, 130, 2.2, 5.4, 2.4, 1),
  golmH: haul('golm', 420, 60, 40), selkH: haul('selk', 240, 180, 48), vrasH: haul('vras', 360, 100, 52), fiolH: haul('fiol', 280, 80, 48), lumeH: haul('lume', 200, 180, 60),
};
// bond は、雇うのに要る好感
export const ALIEN_PILOTS = {
  tholm: { name: 'トルム', from: 'ゴルム星人の石工', at: 'golma', fight: 4, trade: 2, fly: 2, fee: 6500, learn: 0.6, face: 'golm', bond: 30, line: '……三百年、石を割った。船も、割れる。', kill: '……割れた。', hit: '……かゆい。', join: '……行こう。支度は、四十年前にすませた。' },
  neris: { name: 'ネリス', from: 'セルカ星人の癒し手', at: 'selka', fight: 2, trade: 3, fly: 4, fee: 5200, learn: 1.3, face: 'selk', bond: 30, line: '海を焼かれた日から、わたしは空を泳いでいます。', kill: 'おやすみなさい。', hit: '水が、少しこぼれました。', join: 'あなたの船に、歌を積んでいきます。' },
  szarr: { name: 'スザール', from: 'ヴラスク星人の名なし', at: 'vrask', fight: 5, trade: 1, fly: 4, fee: 11000, learn: 1.1, face: 'vras', bond: 30, line: 'わたしには、まだ名がない。おまえの戦で、それを得る。', kill: '数えろ！', hit: 'いい牙だ！', join: 'わたしの背を撃つな。腹も撃つな。' },
  ivy: { name: 'イヴィ', from: 'フィオル星人の若い枝', at: 'fiole', fight: 2, trade: 4, fly: 3, fee: 4800, learn: 1.5, face: 'fiol', bond: 30, line: '根から離れると、静かです。……静かすぎて、よく話します。', kill: '枯れました。', hit: '葉が一枚！', join: '森のみんなが、あなたによろしくと言っています。いま、全員が。' },
  lucen: { name: 'ルセン', from: 'ルーメン星人の記録官', at: 'lumen', fight: 3, trade: 5, fly: 5, fee: 14000, learn: 0.9, face: 'lume', bond: 30, line: '帝星が消えた夜の光を、わたしはまだ持っています。', kill: '消灯。', hit: 'ひびは、光をよく曲げます。', join: 'あなたの旅を、記録に値すると判定しました。' },
};
