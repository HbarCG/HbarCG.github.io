// 無音潜航：訓練航海。標的艦を相手に、見る・走る・潜る・聞く・撃つ・よける・浮くを1つずつ覚える。
// 言葉は短く、触る場所と動かし方は、画面に重ねた「指の絵」で見せる（出し方は main.js が受け持つ）。
import { clamp, fire, wrap, waterLimit, bearingTo } from './engine.js';
import { RULES } from './data.js';

// mods は、はじめての人でも標的を聞きつけやすいように、訓練のあいだだけ足す力
export const DRILL = { mapId: 'seamount', seed: 42, rosters: [['kilo'], ['alfa']], mods: { noise: 2.5, ear: 6 } };

// 指の置き場所：[触る部品, 動き, 横の位置(0〜1), 縦の位置(0〜1)]
// 動き：tap 押す / hold 押さえつづける / swipe 横になぞる / pull 下へ引く
// g は { battle, me, ui, looked, chartOpen }
export function makeDrill(g) {
  const { battle, me } = g;
  const target = battle.subs[1];
  Object.assign(target, { x: -4000, z: -4000, depth: 200, orderDepth: 200, order: 0 });
  let at = 0;
  let since = 0;
  let shown = -1;
  const memo = {};
  const deeper = battle.ocean.map.layer + 15;
  const lever = (i) => ['throttle', 'tap', 0.5, 1 - (i + 0.5) / 7];

  const steps = [
    { icon: 'turn', text: 'なぞって見回す', rate: 1, hand: () => ['stage', 'swipe', 0.5, 0.42], done: () => g.looked > 120 },
    { icon: 'speed', text: '「原速」へ', rate: 4, hand: () => lever(4), done: () => me.order >= 0.49 && me.order < 0.8 && me.speed > 6 },
    {
      icon: 'wheel', text: '押さえて曲がる', rate: 4, hand: () => ['helm', 'hold', 0.92, 0.5],
      start: () => { memo.from = me.heading; }, done: () => Math.abs(wrap(me.heading - memo.from)) > 0.45,
    },
    { icon: 'depth', text: '点線より下は、聞かれにくい', rate: 6, hand: () => ['diver', 'pull', 0.5, 0.68], done: () => me.depth > deeper },
    {
      icon: 'compass', text: '行き先を押す', rate: 4,
      hand: () => (!g.chartOpen() ? ['btn-chart', 'tap', 0.5, 0.5] : g.ui.waypoint ? ['btn-close', 'tap', 0.5, 0.5] : ['map', 'tap', 0.5, 0.4]),
      start: () => { g.ui.waypoint = null; }, done: () => g.ui.waypoint && !g.chartOpen(),
    },
    {
      icon: 'ear', text: '遅いほどよく聞こえる。輪が満ちるまで待つ', rate: 4, hand: () => (me.order > 0.31 ? lever(3) : null),
      start: () => {
        g.ui.waypoint = null;
        const p = open(1700, 0.35);
        Object.assign(target, { x: p.x, z: p.z, depth: me.depth, orderDepth: me.depth, heading: wrap(p.angle + 1.7), course: wrap(p.angle + 1.7), order: 0.2, speed: 8 });
      },
      done: () => [...me.tracks.values()].some((track) => track.q > 0.62),
    },
    { icon: 'torpedo', text: '撃て', rate: 4, hand: () => ['btn-fire', 'tap', 0.5, 0.6], done: () => me.stats.fired > 0 },
    {
      icon: 'guide', text: () => (memo.missed ? '外れた。もう1本' : '魚雷を追いかける'), rate: 4,
      hand: () => (memo.missed ? ['btn-fire', 'tap', 0.5, 0.6] : ['btn-cam', 'tap', 0.5, 0.5]),
      tick: () => {
        // 外れたときは、撃ち直せるように管を満たしておく
        if (me.stats.hits) { memo.missed = false; if (!target.dead) for (const zone of target.zones) zone.breach = Math.max(zone.breach, 1.5); } else if (!battle.torpedoes.length) { for (const tube of me.tubes) tube.ready = true; memo.missed = true; } else memo.missed = false;
      },
      done: () => target.dead && since > 3,
    },
    {
      icon: 'warn', text: () => (me.order < 1 ? '魚雷だ。「最大」で逃げる' : me.decoys === memo.decoys ? '囮を落とす' : '横へ曲がる'), rate: 2,
      hand: () => (me.order < 1 ? lever(6) : me.decoys === memo.decoys ? ['btn-decoy', 'tap', 0.5, 0.6] : ['helm', 'hold', 0.92, 0.5]),
      start: () => {
        const p = open(1600, 1.2);
        const ghost = { ...target, id: 9999, dead: false, surfaced: false, x: p.x, z: p.z, depth: me.depth, heading: bearingTo(p, me), pitch: 0, speed: 10, zones: target.zones.map((zone) => ({ ...zone, flood: 0, breach: 0, down: 0 })), tubes: [{ ready: true, left: 0 }], stats: { fired: 0, hits: 0 }, tracks: new Map(), yaw: 0 };
        const torpedo = fire(battle, ghost, 'fast', { id: me.id, x: me.x, z: me.z, depth: me.depth, vx: 0, vz: 0 });
        torpedo.dummy = true;
        torpedo.wire = false;
        me.decoys = Math.max(2, me.decoys);
        Object.assign(memo, { torpedo, near: Infinity, decoys: me.decoys });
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
      icon: 'pump', text: '浸水。帯が白い印をこえると沈む。浮上！', rate: 4, hand: () => (me.blow ? null : ['btn-blow', 'tap', 0.5, 0.6]),
      start: () => { me.zones[1].flood = me.zones[1].size * 0.9; me.zones[2].flood = clamp(waterLimit(me) * (RULES.autoTrim + 0.12) - me.zones[1].flood, 0, me.zones[2].size * 0.9); me.air = Math.max(1, me.air); },
      done: () => me.blow && me.depth < 25,
    },
    {
      icon: 'wheel', text: '操艦は、副長にまかせてもいい', rate: 4, hand: () => ['btn-auto', 'tap', 0.5, 0.6],
      start: () => { for (const zone of me.zones) Object.assign(zone, { flood: 0, breach: 0, down: 0 }); me.blow = false; me.orderDepth = 80; g.ui.autoSeen = false; },
      done: () => g.ui.autoSeen || g.ui.auto,
    },
    { icon: 'advance', text: '副長への号令', rate: 4, hand: () => ['stances', 'tap', 0.5, 0.6], start: () => { g.ui.stanceSeen = false; }, done: () => g.ui.stanceSeen },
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
    // 毎コマ呼ぶ。show(印, 言葉, 指, 番号) で説明を出し、終わったら true を返す
    update(dt, show, good) {
      if (at >= steps.length) return true;
      const step = steps[at];
      if (shown !== at) { shown = at; since = 0; if (step.start) step.start(); }
      since += dt;
      if (step.tick) step.tick();
      show(step.icon, typeof step.text === 'function' ? step.text() : step.text, step.hand(), at);
      if (since > 0.6 && step.done()) { at += 1; good(); }
      return at >= steps.length;
    },
  };
}
