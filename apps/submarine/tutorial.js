// 無音潜航：訓練航海。標的艦を相手に、見る・走る・潜る・聞く・撃つ・よける・浮くを1つずつ覚える。
// 文章と、できたかどうかの条件だけをここに書く。画面への出し方は main.js が受け持つ。
import { clamp, fire, wrap, waterLimit, bearingTo } from './engine.js';
import { RULES } from './data.js';

export const DRILL = { mapId: 'seamount', seed: 42, rosters: [['kilo'], ['alfa']] };

// g は { battle, me, ui, view, looked, chartOpen }
export function makeDrill(g) {
  const { battle, me } = g;
  const target = battle.subs[1];
  Object.assign(target, { x: -4000, z: -4000, depth: 200, orderDepth: 200, order: 0 });
  let at = 0;
  let since = 0;
  let shown = -1;
  let memo = {};
  const deeper = battle.ocean.map.layer + 15;

  const steps = [
    {
      text: '海の上を指でなぞって、まわりを見回す。', rate: 1,
      done: () => g.looked > 120,
    },
    {
      text: '「速力」のレバーを<b>原速</b>にする。黄色い印の付いた速さは、泡が出て敵に聞こえやすい。', focus: 'throttle', rate: 4,
      done: () => me.order >= 0.49 && me.order < 0.8 && me.speed > 6,
    },
    {
      text: '「舵」の金のつまみを<b>横へ押さえて</b>、艦の向きを変える。放すと、その向きのまま進む。', focus: 'helm', rate: 4,
      start: () => { memo.from = me.heading; },
      done: () => Math.abs(wrap(me.heading - memo.from)) > 0.45,
    },
    {
      text: '深度計の点線は水温の境目。金の枠を<b>点線より下</b>へ動かして潜る。境目の下では、上の敵に聞かれにくい。', focus: 'diver', rate: 6,
      done: () => me.depth > deeper,
    },
    {
      text: '<b>海図</b>を開き、好きな場所を押す。そこへ艦が向かう。押したら閉じる。', focus: 'btn-chart', rate: 4,
      start: () => { g.ui.waypoint = null; },
      done: () => g.ui.waypoint && !g.chartOpen(),
    },
    {
      text: '音が聞こえた。赤い輪が満ちるほど、相手の位置が正確になる。<b>半速以下</b>に落とすとよく聞こえる。', focus: 'throttle', rate: 4,
      start: () => {
        g.ui.waypoint = null;
        const p = open(1700, 0.35);
        Object.assign(target, { x: p.x, z: p.z, depth: me.depth, orderDepth: me.depth, heading: wrap(p.angle + 1.7), course: wrap(p.angle + 1.7), order: 0.2, speed: 8 });
      },
      done: () => [...me.tracks.values()].some((track) => track.q > 0.62),
    },
    {
      text: '輪が半分をこえた。<b>発射</b>。魚雷は電線でつながり、自動で相手へ向かう。', focus: 'btn-fire', rate: 4,
      done: () => me.stats.fired > 0,
    },
    {
      text: '魚雷が走っている。<b>「魚雷を見る」</b>で追いかけられる。', focus: 'btn-cam', rate: 4,
      tick: () => {
        // 外れたときは、撃ち直せるように管を満たしておく
        if (me.stats.hits) { if (!target.dead) for (const zone of target.zones) zone.breach = Math.max(zone.breach, 1.5); } else if (!battle.torpedoes.length) { for (const tube of me.tubes) tube.ready = true; g.ui.coachText = '外れた。輪が満ちるのを待って、もう一度<b>発射</b>。'; }
      },
      done: () => target.dead && since > 3,
    },
    {
      text: '撃沈。こんどは敵の魚雷が来る。<b>最大</b>まで速め、近づいたら<b>囮</b>を落とし、舵を切って横へ逃げる。', focus: 'btn-decoy', rate: 2,
      start: () => {
        const p = open(1600, 1.2);
        const ghost = { ...target, id: 9999, dead: false, surfaced: false, x: p.x, z: p.z, depth: me.depth, heading: bearingTo(p, me), pitch: 0, speed: 10, zones: target.zones.map((zone) => ({ ...zone, flood: 0, breach: 0, down: 0 })), tubes: [{ ready: true, left: 0 }], stats: { fired: 0, hits: 0 }, tracks: new Map(), yaw: 0 };
        const torpedo = fire(battle, ghost, 'fast', { id: me.id, x: me.x, z: me.z, depth: me.depth, vx: 0, vz: 0 });
        torpedo.dummy = true;
        torpedo.wire = false;
        memo.torpedo = torpedo;
        memo.near = Infinity;
      },
      tick: () => {
        // 横を抜けて遠ざかったら（または長引いたら）、かわしたことにして終わらせる
        const far = Math.hypot(memo.torpedo.x - me.x, memo.torpedo.z - me.z);
        memo.near = Math.min(memo.near, far);
        if ((memo.near < 700 && far > memo.near + 350) || since > 70) memo.torpedo.dead = true;
      },
      done: () => memo.torpedo.dead && since > 4,
    },
    {
      text: () => (memo.torpedo && memo.torpedo.struck ? '当たった（訓練用なので無傷）。' : 'かわした。') + '次は浸水。艦の図の下の帯が<b>白い印</b>をこえると、重くて沈みはじめる。<b>浮上</b>を押し、タンクの水を吹き出す。', focus: 'btn-blow', rate: 4,
      start: () => { me.zones[1].flood = me.zones[1].size * 0.9; me.zones[2].flood = clamp(waterLimit(me) * (RULES.autoTrim + 0.12) - me.zones[1].flood, 0, me.zones[2].size * 0.9); me.air = Math.max(1, me.air); },
      done: () => me.blow && me.depth < 25,
    },
    {
      text: '助かった。全部を自分で操るのが忙しいときは、<b>副長</b>にまかせる。艦長は、標的をえらぶ・撃つ・囮を落とすことに集中できる。', focus: 'btn-auto', rate: 4,
      start: () => { for (const zone of me.zones) Object.assign(zone, { flood: 0, breach: 0, down: 0 }); me.blow = false; me.orderDepth = 80; g.ui.autoSeen = false; },
      done: () => g.ui.autoSeen || g.ui.auto,
    },
    {
      text: '号令は3つ。<b>進撃</b>は敵を追い、<b>待機</b>は静かに聞き、<b>離脱</b>は逃げる。どれかを押してみる。', focus: 'stances', rate: 4,
      start: () => { g.ui.stanceSeen = false; },
      done: () => g.ui.stanceSeen,
    },
  ];

  // 自艦から見て bend だけ横の、海底にさえぎられない場所を探す
  function open(far, bend) {
    let best = null;
    for (const angle of [bend, -bend, 0, bend * 1.6, -bend * 1.6, bend * 2.4, -bend * 2.4, 3]) {
      const to = wrap(me.heading + angle);
      const p = { x: me.x + Math.sin(to) * far, z: me.z - Math.cos(to) * far, angle: to };
      if (Math.abs(p.x) > RULES.half || Math.abs(p.z) > RULES.half) continue;
      if (!battle.ocean.blocked(me.x, me.z, me.depth, p.x, p.z, me.depth) && battle.ocean.floor(p.x, p.z) > me.depth + 40) return p;
      best ||= p;
    }
    return best;
  }

  return {
    count: steps.length,
    get at() { return at; },
    get rate() { return steps[Math.min(at, steps.length - 1)].rate; },
    // 毎コマ呼ぶ。show(text, focus, 番号) で説明を出し、終わったら true を返す
    update(dt, show, good) {
      if (at >= steps.length) return true;
      const step = steps[at];
      if (shown !== at) {
        shown = at; since = 0; g.ui.coachText = null;
        if (step.start) step.start();
        show(typeof step.text === 'function' ? step.text() : step.text, step.focus, at);
      }
      since += dt;
      if (step.tick) step.tick();
      if (g.ui.coachText) { show(g.ui.coachText, 'btn-fire', at); g.ui.coachText = null; }
      if (since > 0.6 && step.done()) { at += 1; good(); }
      return at >= steps.length;
    },
  };
}
