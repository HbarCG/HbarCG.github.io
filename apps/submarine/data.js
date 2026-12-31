// 無音潜航：艦・兵器・装備・海域の数値と文章。強さの調整はまずここ。
//
// 艦の寸法・排水量・速力・発射管の数は、広く公表されている値をもとにしている。
// 静粛性・ソナー性能・圧壊深度は各国とも非公開なので、公開文献での評価をもとにした推定値。
//
// 単位：長さ m、速力 kn（ノット）、排水量 t、深度 m、音は dB、時間は秒（ゲームの中の時間）

export const KNOT = 0.5144;        // 1ノット = 0.5144 m/s
export const SOUND_SPEED = 1500;   // 海中の音速 m/s

// noise     … 5ノットで静かに走るときに出す音
// ear       … 艦首ソナーの聞く力（大きいほど遠くを聞ける）
// towed     … 曳航ソナーの聞く力。真後ろの死角もなくなる（無い艦は 0）
// test/crush… 試験深度（安全に潜れる深さ）と圧壊深度
// reserve   … 予備浮力（排水量に対する割合）。浸水にどれだけ耐えられるか
// hull      … 外殻の守り。複殻の艦は、爆発が耐圧殻に届くまでに弱まる
// tubes/stock… 発射管の数と、管に入っている分を含む魚雷の数
// reload    … 魚雷1本を管に込める時間
// pump      … 排水の力 m³/s
// battery   … 20ノットで走り続けたとき電池が尽きるまでの時間（0 は原子力＝尽きない）
// gift      … 頂点の艦だけの、生まれつきの持ち味（強化と同じ項目）
// stalk     … 自動の艦長が、目標を追うときの速さ（書いていない艦は、原子力なら8、通常動力なら5ノット）
export const SUBS = {
  kilo: {
    name: 'キロ型', full: '877型潜水艦（キロ型）', nation: 'ソ連', kind: '通常動力', role: '待ち伏せ', line: '', cost: 0,
    length: 73, beam: 9.9, disp: 3076, vmax: 17, noise: 104, ear: 19, towed: 0, test: 240, crush: 360, reserve: 0.32, hull: 0.55,
    tubes: 6, stock: 18, shkval: 0, reload: 105, decoys: 5, pump: 0.35, battery: 2200, echo: 13,
    text: '「海のブラックホール」と呼ばれた静かな艦。二重の船殻と大きな予備浮力で、1発の命中には耐えやすい。足は遅いので、先に静かに待つのがこつ。',
    shape: { bow: 'blunt', sail: 0.40, sailLen: 0.17, sailH: 0.42, planes: 'hull', tail: 'cross', prop: 6, casing: 0.2, color: '#15191b' },
  },
  t209: {
    name: '209型', full: '209型1200潜水艦', nation: '西ドイツ', kind: '通常動力', role: '軽', line: 'quiet', cost: 500,
    length: 56, beam: 6.2, disp: 1285, vmax: 22, noise: 103, ear: 20, towed: 0, test: 250, crush: 500, reserve: 0.12, hull: 1,
    tubes: 8, stock: 14, shkval: 0, reload: 95, decoys: 5, pump: 0.22, battery: 1700, echo: 9,
    text: '世界で最も多く輸出された小さな艦。探信音に映りにくく小回りがきき、8門を一度に撃てる。そのかわり、1発当たればほぼ沈む。',
    shape: { bow: 'round', sail: 0.40, sailLen: 0.15, sailH: 0.55, planes: 'bow', tail: 'cross', prop: 5, casing: 0.14, color: '#23292b' },
  },
  la: {
    name: '改ロス級', full: '改ロサンゼルス級原子力潜水艦', nation: 'アメリカ', kind: '原子力', role: '中', line: 'hunt', cost: 900,
    length: 110, beam: 10.1, disp: 6927, vmax: 32, noise: 109, ear: 24, towed: 27, test: 290, crush: 450, reserve: 0.14, hull: 0.95,
    tubes: 4, stock: 26, shkval: 0, reload: 75, decoys: 7, pump: 0.8, battery: 0, echo: 16,
    text: '攻撃型原潜の標準。耳がよく、足も速く、弱点が少ない。発射管は4門と少なめなので、撃つ相手を選ぶ。',
    shape: { bow: 'ellipse', sail: 0.31, sailLen: 0.075, sailH: 0.48, planes: 'bow', tail: 'cross', prop: 7, casing: 0, color: '#16191c' },
  },
  alfa: {
    name: 'アルファ級', full: '705型原子力潜水艦（アルファ級）', nation: 'ソ連', kind: '原子力', role: '快速', line: 'fast', cost: 1100,
    length: 81.4, beam: 9.5, disp: 3180, vmax: 41, noise: 122, ear: 19, towed: 0, test: 400, crush: 650, reserve: 0.30, hull: 0.6,
    tubes: 6, stock: 18, shkval: 4, reload: 70, decoys: 6, pump: 0.5, battery: 0, echo: 12,
    text: 'チタンの船体で41ノットを出す、史上もっとも速い部類の艦。音は大きく、すぐ見つかる。速さで魚雷を振り切り、相手の陣形を乱す役。',
    shape: { bow: 'round', sail: 0.40, sailLen: 0.24, sailH: 0.42, planes: 'hull', tail: 'cross', prop: 5, casing: 0, blended: 1, color: '#1b2226' },
  },
  soryu: {
    name: 'そうりゅう型', full: 'そうりゅう型潜水艦', nation: '日本', kind: '通常動力（AIP）', role: '待ち伏せ', line: 'quiet', cost: 1500,
    length: 84, beam: 9.1, disp: 4200, vmax: 20, noise: 101, ear: 20, towed: 23, test: 350, crush: 600, reserve: 0.12, hull: 1.2,
    tubes: 6, stock: 18, shkval: 0, reload: 110, decoys: 5, pump: 0.3, battery: 3200, echo: 9,
    text: '吸音タイルに覆われた、とびきり静かな艦。曳航ソナーで先に聞きつけ、気づかれる前に撃つ。X字の舵で小回りもきく。',
    shape: { bow: 'round', sail: 0.33, sailLen: 0.13, sailH: 0.52, planes: 'sail', tail: 'x', prop: 7, casing: 0.12, color: '#14171a' },
  },
  akula: {
    name: 'アクラ級', full: '971型原子力潜水艦（アクラ級）', nation: 'ソ連', kind: '原子力', role: '重', line: 'tough', cost: 1900,
    length: 110, beam: 13.6, disp: 12770, vmax: 33, noise: 108, ear: 23, towed: 26, test: 480, crush: 680, reserve: 0.26, hull: 0.6,
    tubes: 8, stock: 40, shkval: 6, reload: 80, decoys: 8, pump: 1.1, battery: 0, echo: 18,
    text: '深く潜れて打たれ強く、8門の発射管と超高速魚雷シクヴァルを備える。大きな船体は探信音によく映る。',
    shape: { bow: 'round', sail: 0.40, sailLen: 0.22, sailH: 0.36, planes: 'hull', tail: 'cross', prop: 7, casing: 0, blended: 0.7, pod: true, color: '#121618' },
  },
  taigei: {
    name: 'たいげい型', full: 'たいげい型潜水艦', nation: '日本', kind: '通常動力', role: '待ち伏せ', line: 'quiet', top: '静かさ1位', gift: { battery: 60 }, cost: 2800,
    length: 84, beam: 9.1, disp: 4300, vmax: 20, noise: 97.5, ear: 21, towed: 24, test: 350, crush: 600, reserve: 0.13, hull: 1.15,
    tubes: 6, stock: 20, shkval: 0, reload: 105, decoys: 6, pump: 0.35, battery: 4200, echo: 8,
    text: 'リチウムイオン電池で、息つぎなしに長く走れる艦。すぐそばを通っても気づかれないほど静か。足は遅いので、追われたら逃げ切れない。',
    shape: { bow: 'round', sail: 0.33, sailLen: 0.13, sailH: 0.50, planes: 'sail', tail: 'x', prop: 7, casing: 0.12, fillet: true, color: '#101315' },
  },
  papa: {
    name: 'パパ級', full: '661型原子力潜水艦（パパ級）', nation: 'ソ連', kind: '原子力', role: '快速', line: 'fast', top: '速さ1位', gift: { turn: 40, cav: 40, guide: 60 }, stalk: 6, cost: 2800,
    length: 106.9, beam: 11.5, disp: 7000, vmax: 44.7, noise: 111, ear: 25, towed: 0, test: 400, crush: 650, reserve: 0.3, hull: 0.5,
    tubes: 4, stock: 16, shkval: 6, reload: 38, decoys: 10, pump: 0.9, battery: 0, echo: 13,
    text: '44.7ノットという、潜水艦の最速記録を持つチタンの艦。1隻だけ造られた。全速の音は海じゅうに聞こえるが、魚雷でもなかなか追いつけない。',
    shape: { bow: 'round', sail: 0.36, sailLen: 0.20, sailH: 0.38, planes: 'hull', tail: 'cross', prop: 5, shafts: 2, casing: 0, blended: 0.8, color: '#191e21' },
  },
  seawolf: {
    name: 'シーウルフ級', full: 'シーウルフ級原子力潜水艦', nation: 'アメリカ', kind: '原子力', role: '中', line: 'hunt', top: '聴音1位', gift: { guide: 90, wise: 60, warhead: 15 }, stalk: 6, cost: 2800,
    length: 107.6, beam: 12.2, disp: 9138, vmax: 35, noise: 101, ear: 28, towed: 32, test: 490, crush: 730, reserve: 0.18, hull: 0.7,
    tubes: 8, stock: 50, shkval: 0, reload: 42, decoys: 9, pump: 1.1, battery: 0, echo: 13,
    text: '冷戦の終わりに3隻だけ造られた、高価な狩人。だれよりも遠くを聞き、8門の発射管で続けざまに撃つ。静かさでは たいげい型に、打たれ強さではタイフーン級にゆずる。',
    shape: { bow: 'ellipse', sail: 0.30, sailLen: 0.10, sailH: 0.42, planes: 'hull', tail: 'six', prop: 0, casing: 0, fillet: true, color: '#121417' },
  },
  typhoon: {
    name: 'タイフーン級', full: '941型原子力潜水艦（タイフーン級）', nation: 'ソ連', kind: '原子力', role: '超重', line: 'tough', top: '頑丈さ1位', gift: { pump: 60, warhead: 25 }, stalk: 6, cost: 2800,
    length: 175, beam: 23, disp: 48000, vmax: 27, noise: 110, ear: 24, towed: 27, test: 400, crush: 560, reserve: 0.45, hull: 0.23,
    tubes: 6, stock: 22, shkval: 4, reload: 80, decoys: 12, pump: 3, battery: 0, echo: 24,
    text: '史上最大の潜水艦。2本の耐圧殻を並べた巨体は、1発や2発では沈まない。曲がるのも止まるのも遅く、隠れるのは苦手。',
    shape: { bow: 'blunt', sail: 0.62, sailLen: 0.16, sailH: 0.40, planes: 'hull', tail: 'cross', prop: 7, twin: true, casing: 0.1, blended: 0.6, color: '#16191a' },
  },
};
// 系統。それぞれの先に、持ち味のちがう頂点の艦がいる（頂点の艦には top＝その艦だけの一番、がある）
export const LINES = {
  quiet: { name: '静粛', icon: 'noise', color: '#6fd3c4', text: '見つからないことが武器の系統。先に聞き、気づかれる前に撃つ。' },
  hunt: { name: '狩人', icon: 'ear', color: '#7fb8ff', text: '耳と魚雷の系統。遠くから聞きつけ、続けざまに撃つ。' },
  fast: { name: '快速', icon: 'speed', color: '#ffb35c', text: '足の系統。音は大きいが、追ってくる魚雷を走って振り切る。' },
  tough: { name: '不沈', icon: 'hull', color: '#e58f8f', text: '打たれ強さの系統。大きく見つかりやすいが、当たっても戦い続ける。' },
};
export const SUB_ORDER = ['kilo', 't209', 'la', 'alfa', 'soryu', 'akula', 'taigei', 'seawolf', 'papa', 'typhoon'];

// 船体を艦首から5つの区画に分ける。share は長さの割合、water は区画に入る水の割合
export const ZONES = [
  { id: 'bow', name: '発射管室', share: 0.2, water: 0.2, loss: '魚雷の装填が止まる' },
  { id: 'control', name: '発令所', share: 0.2, water: 0.2, loss: 'ソナーと照準が鈍る' },
  { id: 'middle', name: '電池・居住区', share: 0.2, water: 0.22, loss: '排水と応急が遅れる' },
  { id: 'engine', name: '機関室', share: 0.22, water: 0.23, loss: '速力が落ちる' },
  { id: 'stern', name: '推進器・舵', share: 0.18, water: 0.15, loss: '速力と舵の効きが落ちる' },
];
export const PERMEABILITY = 0.55;   // 排水量のうち、水が入りうる空間の割合

export const TORPEDOES = {
  fast: { name: '高速魚雷', short: '高速', speed: 50, run: 13000, turn: 9, noise: 138, warhead: 290, seeker: 1150, wire: true, text: '50ノット。発見されやすいが、逃げる時間を与えない' },
  quiet: { name: '静粛魚雷', short: '静粛', speed: 34, run: 17000, turn: 8, noise: 113, warhead: 290, seeker: 1150, wire: true, text: '34ノット。近づくまで気づかれにくいが、速い艦には逃げられる' },
  shkval: { name: 'シクヴァル', short: '超高速', speed: 195, run: 9000, turn: 2, noise: 165, warhead: 210, seeker: 0, wire: false, text: '泡に包まれて195ノットで直進する。誘導はなく、照準の正確さがすべて' },
};

// 海域。layer は水温躍層の深さ、layerLoss は層をまたぐ音の弱まり、ambient は海の雑音
export const MAPS = {
  seamount: { name: '海山群', text: '海山が立ち並ぶ深い海。山の陰に入れば音も探信も届かない。', layer: 130, layerLoss: 11, ambient: 63, water: '#0d4a5e' },
  strait: { name: '海峡', text: '東西を浅瀬にはさまれた水道。通る場所は限られ、待ち伏せが強い。', layer: 90, layerLoss: 8, ambient: 67, water: '#12574f' },
  canyon: { name: '大陸斜面', text: '浅い大陸棚を、深い海底谷が切り裂く。谷を通るか、棚の上を行くか。', layer: 110, layerLoss: 10, ambient: 65, water: '#0f4668' },
};
export const MAP_ORDER = ['seamount', 'strait', 'canyon'];

export const RULES = {
  half: 4600,            // 海域の広さ（中心から端まで）
  startZ: 3500,          // 両軍が出発する位置
  team: 7,               // 1チームの隻数
  zoneRadius: 900,       // 中央の管制海域の半径
  zoneRate: 0.42,        // 1隻が1秒に進める確保の量（100で勝ち）
  timeLimit: 2700,       // 制限時間（ゲームの中の45分）
  passive: 27,           // 聞き取りに必要な余裕（大きいほど見つけにくい）
  active: 186,           // 探信音の強さ（音の損失を引いて余れば映る）
  trackRate: 0.0045,     // 照準がまとまっていく速さ
  autoTrim: 0.3,         // 予備浮力のうち、ふだんの釣り合いに自動で使う割合
  strandTime: 80,        // 浮いたまま潜れない艦が、戦いから外れるまでの時間
  pingWait: 18,
  decoyLife: 85,
  reward: { sink: 130, hit: 45, spot: 45, evade: 20, zone: 0.9, win: 150, draw: 60, lose: 40, survive: 40 },
};

// 作戦の段階。勝つと次の段階へ進める。進むほど敵の艦長は手ごわく、艦も鍛えられ、得るものも増える
export const STAGES = ['沿岸の訓練海域', '近海哨戒', '外洋哨戒', '海峡封鎖', '船団をめぐる戦い', '狼群', '対潜網', '深海の檻', '精鋭艦隊', '沈黙の海'];
export function captainOf(stage) {
  const k = Math.min(1, Math.max(0, (stage - 1) / 9));
  return {
    react: 27 - k * 24,        // 魚雷の音を聞いてから動きだすまでの秒数
    aim: 0.88 - k * 0.27,      // 撃ってよいと考える照準のまとまり
    decoy: 0.4 + k * 0.6,      // 囮をためらわず使う度合い
    nerve: 0.5 + k * 0.5,      // 思いきりのよさ
  };
}
export const ALLY_STAGE = 4;   // 味方の艦長の腕（いつも同じ）
export const stagePay = (stage) => 0.8 + stage * 0.2;

// 艦の格。編成を組むとき、選んだ艦と近い格の艦を集める
export const TIERS = { kilo: 1, t209: 1, la: 2, alfa: 2, soryu: 2, akula: 3, taigei: 4, seawolf: 4, papa: 4, typhoon: 4 };

// 速力の号令。値は最大速力に対する割合
export const TELEGRAPH = [
  { name: '後進', v: -0.25 }, { name: '停止', v: 0 }, { name: '微速', v: 0.15 }, { name: '半速', v: 0.3 },
  { name: '原速', v: 0.5 }, { name: '強速', v: 0.75 }, { name: '最大', v: 1 },
];

// ─────────────────────────────── 水上艦（物語の作戦に出てくる）
// draft 喫水。sonar 探信の弱さ。guns 砲の数。charges 爆雷の数。
// tough 重魚雷を何本受けると沈むかの目安。noise は5ノットのときの音の強さ。
// 大きさ・速力・兵装は実在の艦種の公表値に近づけた、架空の国ヴェルナの艦
export const SHIPS = {
  cargo: { name: '輸送船', kind: '商船', length: 178, beam: 26, draft: 9, vmax: 16, noise: 128, tough: 1.5, echo: 22, ear: 0, tubes: 0, stock: 0, decoys: 0, charges: 0, guns: 0, reload: 100, worth: 90 },
  frigate: { name: 'フリゲート', kind: '哨戒', length: 124, beam: 14, draft: 4.8, vmax: 29, noise: 116, tough: 0.9, echo: 17, ear: 17, tubes: 4, stock: 8, decoys: 2, charges: 40, guns: 1, sonar: -22, reload: 90, worth: 130 },
  destroyer: { name: '駆逐艦', kind: '対潜', length: 163, beam: 17, draft: 6.2, vmax: 32, noise: 115, tough: 1.2, echo: 18, ear: 20, tubes: 6, stock: 12, decoys: 3, charges: 60, guns: 2, sonar: -19, reload: 75, worth: 170 },
  battleship: { name: '戦艦', kind: '主力', length: 262, beam: 33, draft: 10.8, vmax: 28, noise: 131, tough: 6.6, echo: 26, ear: 6, tubes: 0, stock: 0, decoys: 3, charges: 0, guns: 3, reload: 100, worth: 600 },
  carrier: { name: '空母', kind: '主力', length: 306, beam: 41, draft: 10.4, vmax: 30, noise: 129, tough: 5.4, echo: 26, ear: 8, tubes: 0, stock: 0, decoys: 2, charges: 0, guns: 0, reload: 100, worth: 650 },
};
// 計算（engine.js）が艦と同じように扱えるよう、使わない項目もそろえておく
for (const ship of Object.values(SHIPS)) Object.assign(ship, { towed: 0, disp: ship.length * ship.beam * ship.draft * 0.6, reserve: 1, hull: 1, pump: 1, test: 9999, crush: 9999, battery: 0, shkval: 0, shape: { tail: 'cross' } });
export const SHIP_ORDER = Object.keys(SHIPS);
export const specOf = (type) => SUBS[type] || SHIPS[type];

// 水上艦が使う、対潜用の軽い魚雷
TORPEDOES.light = { name: '短魚雷', short: '短', speed: 40, run: 5000, turn: 10, noise: 136, warhead: 60, seeker: 700, wire: false, text: '' };
// 潜水艦の発射管から撃つ、対地巡航ミサイル（速さは秒速240m＝音速の7割）
export const MISSILE = { name: '巡航ミサイル', speed: 240, high: 45, depth: 45, knots: 7 };

// 物語の作戦だけで使う海域。陸があり、海図でも陸地として描かれる
MAPS.coast = { name: 'ヴェルナ沿岸', layer: 60, layerLoss: 10, ambient: 66, water: '#11546a' };
MAPS.fjord = { name: '氷の入り江', layer: 55, layerLoss: 9, ambient: 64, water: '#1a5666' };
MAPS.ocean = { name: '北の外洋', layer: 120, layerLoss: 11, ambient: 65, water: '#0c4258' };
