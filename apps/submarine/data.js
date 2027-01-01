// 無音潜航：兵器・海域・水上艦の数値と文章。強さの調整はまずここ。
//
// 単位：長さ m、速力 kn（ノット）、排水量 t、深度 m、音は dB、時間は秒（ゲームの中の時間）

export const KNOT = 0.5144;        // 1ノット = 0.5144 m/s
export const SOUND_SPEED = 1500;   // 海中の音速 m/s

// 潜水艦そのものの数値と系統は subs.js にある
import { SUBS } from './subs.js';
export { SUBS, LINES, TIERS, SUB_ORDER, tierText, inTier } from './subs.js';

// 船体を艦首から5つの区画に分ける。share は長さの割合、water は区画に入る水の割合。part と mark は、故障の知らせに出す名前と印
export const ZONES = [
  { id: 'bow', name: '発射管室', share: 0.2, water: 0.2, mark: 'torpedo', part: '発射管', loss: '魚雷の装填が止まる' },
  { id: 'control', name: '発令所', share: 0.2, water: 0.2, mark: 'ear', part: 'ソナー', loss: 'ソナーと照準が鈍る' },
  { id: 'middle', name: '電池・居住区', share: 0.2, water: 0.22, mark: 'pump', part: 'ポンプ', loss: '排水と応急が遅れる' },
  { id: 'engine', name: '機関室', share: 0.22, water: 0.23, mark: 'speed', part: '機関', loss: '速力が落ちる' },
  { id: 'stern', name: '推進器・舵', share: 0.18, water: 0.15, mark: 'wheel', part: '舵', loss: '速力と舵の効きが落ちる' },
];
export const PERMEABILITY = 0.55;   // 排水量のうち、水が入りうる空間の割合

export const TORPEDOES = {
  fast: { name: '高速魚雷', short: '高速', speed: 50, run: 13000, turn: 9, noise: 138, warhead: 290, seeker: 1150, wire: true, text: '50ノット。発見されやすいが、逃げる時間を与えない' },
  quiet: { name: '静粛魚雷', short: '静粛', speed: 34, run: 17000, turn: 8, noise: 113, warhead: 290, seeker: 1150, wire: true, text: '34ノット。近づくまで気づかれにくいが、速い艦には逃げられる' },
  shkval: { name: 'シクヴァル', short: '超高速', speed: 195, run: 9000, turn: 2, noise: 165, warhead: 210, seeker: 0, wire: false, text: '泡に包まれて195ノットで直進する。誘導はなく、照準の正確さがすべて' },
  // 対潜ミサイル：海面から飛び出し、敵のいそうな場所の真上に drop（短魚雷）を落とす。speed は空を飛ぶ速さ
  rocket: { name: '対潜ミサイル', short: '対潜', speed: 466, run: 9000, near: 500, depth: 220, turn: 0, noise: 160, warhead: 0, seeker: 0, wire: false, text: '空を飛んで、敵の真上に短魚雷を落とす。500mより遠く、深さ220mより浅いところから撃つ。遠くの敵は、探信で見つけてから撃つ' },
  // 対艦ミサイル：海面すれすれを飛び、近くまで来ると自分で船を探して突っこむ。護衛の多い船には撃ち落とされやすい（engine.js の moveMissiles）
  antiship: { name: '対艦ミサイル', short: '対艦', speed: 466, run: 9000, near: 500, depth: 45, knots: 7, turn: 0, noise: 160, warhead: 260, seeker: 2500, wire: false, text: '海面すれすれを飛び、水上艦に当たる。45mより浅く、7ノット以下で撃つ。続けて撃つほど、撃ち落とされにくい' },
  drop: { name: '短魚雷', short: '短', speed: 42, run: 6000, turn: 12, noise: 136, warhead: 170, seeker: 950, wire: false, text: '' },
};
// 深いほど水の圧力で魚雷の足がにぶる。250mより深いところから効きはじめ、1000mで半分ちかくになる
export const deepDrag = (depth) => 1 - Math.min(0.45, Math.max(0, (depth - 250) / 1600));

// 海域。layer は水温躍層の深さ、layerLoss は層をまたぐ音の弱まり、ambient は海の雑音
export const MAPS = {
  seamount: { name: '海山群', text: '海山が立ち並ぶ深い海。山の陰に入れば音も探信も届かない。', layer: 130, layerLoss: 11, ambient: 63, water: '#0d4a5e' },
  strait: { name: '海峡', text: '東西を浅瀬にはさまれた水道。通る場所は限られ、待ち伏せが強い。', layer: 90, layerLoss: 8, ambient: 67, water: '#12574f' },
  canyon: { name: '大陸斜面', text: '浅い大陸棚を、深い海底谷が切り裂く。谷を通るか、棚の上を行くか。', layer: 110, layerLoss: 10, ambient: 65, water: '#0f4668' },
  trench: { name: '海溝', text: '海の底が、深さ1200mまで裂けている。深く潜れる艦だけが、裂け目の底に隠れられる。', layer: 150, layerLoss: 11, ambient: 62, water: '#0a3a5c' },
};
export const MAP_ORDER = ['seamount', 'strait', 'canyon', 'trench'];

// 通信対戦だけの手直し。同じTierでも艦の強さには差があるので、不利な艦は乗員の腕をよく（＋）、有利な艦は控えめ（−）にする。
// 数字は、自動の艦長どうしを何百戦もさせて、勝率が5割に近づくように決めた
export const DUEL_EDGE = {
  kilo: -5, t209: 1.5, sturgeon: 7.5, november: 7, foxtrot: -4.5, walrus: -3.5, juliett: -4,
  gotland: -13, la: 7, skipjack: 12, tango: -15, permit: 7, echo2: 6.5,
  soryu: -2, trafalgar: 6.5, victor: 5, akula: -4.5, sierra: -6, charlie: 2,
  t212: -9, astute: 10.5, alfa: 6.5, delta: -6, yasen: 3.5, oscar: -2,
  taigei: -7, seawolf: 8.5, papa: 3, typhoon: -11, mike: -2.5, ohio: 9,
};
export const duelMods = (id) => { const k = DUEL_EDGE[id] || 0; return { noise: k * 0.5, ear: k * 0.5, hull: k * 2, reload: k * 4 }; };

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
  patches: 2,            // 1回の戦いで、大穴をふさげる数（補修材の数）。人が乗る艦だけが使う。全艦に持たせると、大型艦どうしの戦いが終わらなくなる
  autoTrim: 0.3,         // 予備浮力のうち、ふだんの釣り合いに自動で使う割合
  strandTime: 80,        // 浮いたまま潜れない艦が、戦いから外れるまでの時間
  pingWait: 18,
  decoyLife: 85,
  reward: { sink: 130, hit: 45, spot: 45, evade: 20, zone: 0.9, win: 150, draw: 60, lose: 40, survive: 40 },
  story: 0.4,            // 作戦では、撃沈や命中の戦功をこの割合にする。代わりに、かかる時間に見合った戦功（story.js の pay）が任務で入る
  first: 1.5,            // はじめて果たした作戦は、任務の戦功がこの倍になる
};

// 作戦の段階。勝つと次の段階へ進める。進むほど敵の艦長は手ごわく、艦も鍛えられ、得るものも増える
export const STAGES = ['沿岸の訓練海域', '近海哨戒', '外洋哨戒', '海峡封鎖', '船団をめぐる戦い', '狼群', '対潜網', '深海の檻', '精鋭艦隊', '沈黙の海'];
// 遭遇戦で、敵の強さごとに出られる艦のTier（いちばん下といちばん上）。敵も味方も、この幅の艦だけになる
export const STAGE_TIERS = [[1, 1], [1, 2], [1, 2], [1, 3], [2, 3], [2, 4], [3, 5], [3, 5], [4, 5], [4, 5]];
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
