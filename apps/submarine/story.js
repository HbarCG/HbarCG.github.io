// 無音潜航：物語の作戦。文章は1行ずつ、あとは絵と海図で見せる。
// ヴェルナは架空の国。座標は x が東、z が南（m）。北が上。
//
// steps 目的の並び
//   reach 指定の場所へ / photo 潜望鏡で写す / hold 浅いところで止まって待つ / strike ミサイルで基地を撃つ
//   sink 目標（tag）を n 隻沈める / guard 味方を目的地まで守る
// units 敵や味方。lead は守る相手（units の何番目か）、post はその右・前へ何m、sweep は探信の間隔（秒）
// stars 2つめと3つめの星の条件（1つめは、任務を果たせばもらえる）
// tiers 出られる艦のTier（いちばん下といちばん上）
// hide が true なら、見つかりつづけると失敗になる

export const STARS = {
  unseen: { icon: 'wise', text: '一度も見つからない' },
  unhurt: { icon: 'hull', text: '傷つかない' },
  all: { icon: 'sunk', text: '目標を全部沈める' },
  time: { icon: 'reload', text: '時間内に' },
  shots: { icon: 'torpedo', text: '魚雷の数をおさえる' },
};

export const MISSIONS = [
  {
    id: 'convoy', tiers: [1, 1], name: '補給線', brief: ['ヴェルナが海峡を閉ざした。', '輸送船を沈め、補給を断て。'], after: '敵の港の灯が、ひとつ消えた。',
    map: 'ocean', seed: 11, sky: 'day', stage: 1, start: [500, 2500, 0], hero: 'cargo',
    units: [
      { type: 'cargo', tag: 'mark', at: [-2600, -300], route: [[4300, -700]], pace: 8 },
      { type: 'cargo', tag: 'mark', at: [-3000, 150], route: [[4300, -250]], pace: 8 },
      { type: 'cargo', tag: 'mark', at: [-3300, -500], route: [[4300, -1000]], pace: 8 },
      { type: 'frigate', at: [-1900, 300], lead: 0, post: [600, 700], sweep: 95 },
    ],
    steps: [{ kind: 'sink', tag: 'mark', n: 2 }], stars: ['all', 'unhurt'], pay: 115, box: 'naval',
  },
  {
    id: 'photo', tiers: [1, 2], name: '巨艦の影', brief: ['入り江の奥に、見なれぬ巨艦。', '潜望鏡で写せ。見つかるな。'], after: '写っていたのは、戦艦「グランツ」。',
    map: 'fjord', seed: 5, sky: 'dawn', stage: 2, start: [100, 2300, 0], hero: 'battleship', hide: true,
    units: [
      { type: 'battleship', tag: 'mark', at: [-657, -3150], moored: true, heading: 1.35 },
      { type: 'frigate', at: [260, -300], route: [[766, 900], [-505, -1500]], loop: true, pace: 9, sweep: 80 },
    ],
    steps: [{ kind: 'photo', tag: 'mark', x: -640, z: -1850, r: 420, depth: 16 }], stars: ['unseen', 'time'], limit: 1500, pay: 1150, box: 'naval',
  },
  {
    id: 'hunter', tiers: [1, 2], name: '狩人を狩る', brief: ['対潜部隊が、こちらを捜している。', '先に見つけて、沈めろ。'], after: '追う者と追われる者が、入れかわる。',
    map: 'ocean', seed: 23, sky: 'storm', stage: 3, start: [-400, 3000, 0], hero: 'frigate',
    units: [
      { type: 'frigate', tag: 'mark', at: [-1700, -900], route: [[1500, 500], [1800, -1500], [-1900, -1700], [-1700, 700]], loop: true, pace: 11, sweep: 75 },
      { type: 'frigate', tag: 'mark', at: [1900, -1900], route: [[-1500, -600], [-900, 1100], [1700, 900], [1900, -1500]], loop: true, pace: 11, sweep: 75 },
    ],
    steps: [{ kind: 'sink', tag: 'mark', n: 2 }], stars: ['unhurt', 'shots'], shots: 5, pay: 245, box: 'naval',
  },
  {
    id: 'arrow', tiers: [1, 3], name: '無音の矢', brief: ['沿岸のレーダーが、味方を見張る。', '忍びより、ミサイルで壊せ。'], after: 'ヴェルナは、片目を失った。',
    map: 'coast', seed: 8, sky: 'dawn', stage: 3, start: [-1400, 3400, 0], hero: 'radar', hide: true,
    base: { kind: 'radar', at: [700, -3650], hp: 3 }, missiles: 6,
    units: [
      { type: 'frigate', at: [-1700, 300], route: [[2300, 100], [-2100, 500]], loop: true, pace: 10, sweep: 85 },
      { type: 'frigate', at: [1900, -1500], route: [[-1500, -1300], [2100, -1500]], loop: true, pace: 9, sweep: 85 },
    ],
    steps: [{ kind: 'reach', x: 500, z: -500, r: 650 }, { kind: 'strike', x: 500, z: -500, r: 900, depth: 35 }, { kind: 'reach', x: -800, z: 2000, r: 700, away: true }],
    stars: ['unseen', 'unhurt'], pay: 1110, box: 'secret',
  },
  {
    id: 'glanz', tiers: [2, 3], name: '戦艦グランツ', brief: ['グランツが、外洋へ出た。', '護衛をかわし、巨艦を沈めろ。'], after: '4万トンの鉄が、海へ還った。',
    map: 'ocean', seed: 31, sky: 'dusk', stage: 4, start: [900, 2600, 0], hero: 'battleship',
    units: [
      { type: 'battleship', tag: 'mark', at: [-3000, -700], route: [[1200, -300], [4300, -900]], pace: 10 },
      { type: 'destroyer', at: [-2200, 0], lead: 0, post: [800, 600], sweep: 90 },
      { type: 'frigate', at: [-2300, -1500], lead: 0, post: [-800, 500], sweep: 90 },
      { type: 'frigate', at: [-3900, 100], lead: 0, post: [600, -700], sweep: 90 },
    ],
    steps: [{ kind: 'sink', tag: 'mark', n: 1 }], stars: ['unhurt', 'shots'], shots: 12, pay: 330, box: 'secret',
  },
  {
    id: 'shore', tiers: [1, 2], name: '黒い渚', brief: ['特殊部隊を、敵の岸へ送る。', '岸の近くで止まり、待て。'], after: 'ゴムボートが、闇にとけた。',
    map: 'coast', seed: 19, sky: 'night', stage: 4, start: [1500, 2900, 0], hero: 'frigate', hide: true,
    units: [
      { type: 'frigate', at: [2300, -500], route: [[-100, -500], [2500, -500]], loop: true, pace: 9, sweep: 90 },
      { type: 'destroyer', at: [900, 1300], route: [[-2600, 900], [900, 1300]], loop: true, pace: 11, sweep: 90 },
    ],
    steps: [{ kind: 'hold', x: -700, z: -1650, r: 330, depth: 16, time: 90, icon: 'landing' }, { kind: 'hold', x: -1900, z: -1350, r: 330, depth: 16, time: 60, icon: 'life' }, { kind: 'reach', x: 0, z: 1600, r: 800, away: true }],
    stars: ['unseen', 'time'], limit: 2400, pay: 1750, box: 'secret',
  },
  {
    id: 'mines', tiers: [1, 3], name: '機雷の海峡', brief: ['近道には、機雷がしずむ。', '抜けた先で、潜水艦が待つ。'], after: '触れれば終わりの、静かな門を抜けた。',
    map: 'strait', seed: 14, sky: 'day', stage: 4, start: [350, 3500, 0], hero: 'mine', mines: { from: 1500, to: 100, n: 46 },
    units: [{ type: 't209', tag: 'mark', at: [-200, -2500], route: [[-300, -1900], [300, -2700]], depth: 130 }],
    steps: [{ kind: 'reach', x: -100, z: -700, r: 600 }, { kind: 'sink', tag: 'mark', n: 1 }], stars: ['unhurt', 'shots'], shots: 6, pay: 1230, box: 'secret',
  },
  {
    id: 'carrier', tiers: [2, 4], name: '動く飛行場', brief: ['空母が、全速で海をわたる。', '機会は一度。前へ回りこめ。'], after: '空から、敵の翼が消えた。',
    map: 'ocean', seed: 47, sky: 'dawn', stage: 5, start: [700, 2300, 0], hero: 'carrier',
    units: [
      { type: 'carrier', tag: 'mark', at: [-4200, -900], route: [[0, -200], [4400, -900]], pace: 13 },
      { type: 'destroyer', at: [-3300, -100], lead: 0, post: [900, 800], sweep: 90 },
      { type: 'destroyer', at: [-3300, -1700], lead: 0, post: [-900, 800], sweep: 90 },
      { type: 'frigate', at: [-4300, 300], lead: 0, post: [700, -900], sweep: 90 },
    ],
    steps: [{ kind: 'sink', tag: 'mark', n: 1 }], stars: ['unhurt', 'unseen'], pay: 365, box: 'secret',
  },
  {
    id: 'escort', tiers: [3, 5], name: '老いた鯨', brief: ['味方のミサイル原潜が行く。', '忍びよる狼から、守りぬけ。'], after: '鯨は、氷の下へ消えていった。',
    map: 'seamount', seed: 7, sky: 'storm', stage: 2, start: [-100, 2100, 0], hero: 'typhoon',
    units: [
      { type: 'typhoon', team: 0, tag: 'friend', at: [-300, 3500], route: [[-300, 1400], [300, -600], [0, -2900]], depth: 110, passive: true },
      { type: 't209', tag: 'wolf', at: [-1900, -1900], route: [[-700, -200]], depth: 160 },
      { type: 'kilo', tag: 'wolf', at: [3600, -3800], route: [[900, -900]], depth: 150 },
      { type: 'soryu', team: 0, at: [-1000, 2300], route: [[-900, 700], [-700, -900]], depth: 120 },
    ],
    steps: [{ kind: 'guard', tag: 'friend', x: 0, z: -2900, r: 700 }], stars: ['all', 'unhurt'], allTag: 'wolf', pay: 1650, box: 'secret',
  },
  {
    id: 'final', tiers: [3, 5], name: '沈黙の朝', brief: ['ヴェルナが、弾道弾に火を入れる。', '撃たれる前に、発射場を壊せ。'], after: '夜が明ける。どの空にも、火は上がらなかった。',
    map: 'coast', seed: 40, sky: 'dusk', stage: 5, start: [1200, 3300, 0], hero: 'launch', base: { kind: 'launch', at: [-500, -3700], hp: 3 }, missiles: 7,
    units: [
      { type: 'frigate', at: [-1500, 500], route: [[1900, 300], [-1900, 700]], loop: true, pace: 11, sweep: 80 },
      { type: 'frigate', at: [1500, -1300], route: [[-1700, -1100], [1700, -1300]], loop: true, pace: 9, sweep: 85 },
      { type: 'battleship', tag: 'mark', step: 1, at: [-4400, 3300], route: [[-200, 1300], [4300, 900]], pace: 11 },
      { type: 'destroyer', step: 1, at: [-3700, 3900], lead: 2, post: [700, 700], sweep: 90 },
      { type: 'soryu', team: 0, step: 1, at: [2000, 1900], route: [[300, 900]], depth: 110 },   // 味方が駆けつける
    ],
    steps: [{ kind: 'strike', x: -300, z: -300, r: 1000, depth: 35, limit: 1700 }, { kind: 'sink', tag: 'mark', n: 1, text: '旗艦が来た' }], stars: ['unhurt', 'time'], limit: 2100, pay: 1255, box: 'secret', paint: 'dawn',
  },
];
