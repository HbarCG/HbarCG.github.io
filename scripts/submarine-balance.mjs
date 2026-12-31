// 「無音潜航」の釣り合いを確かめる。全艦を自動の艦長にまかせて何度も戦わせ、
// 戦いの長さ・勝ち方・魚雷の命中率・艦ごとの成績を数える。
// 使い方: node scripts/submarine-balance.mjs [回数] [作戦の段階] [艦,艦…（省くと全艦）] [mix（書いた艦だけを混ぜる）]（CPUの数だけ手分けして計算する）
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { SUBS, SUB_ORDER, MAP_ORDER, RULES } from '../apps/submarine/data.js';
import { createBattle, step } from '../apps/submarine/engine.js';
import { think } from '../apps/submarine/ai.js';
import { stageMods } from '../apps/submarine/growth.js';
import { makeRosters } from '../apps/submarine/roster.js';
import { seeded } from '../apps/submarine/ocean.js';

const blank = () => ({
  boats: Object.fromEntries(SUB_ORDER.map((id) => [id, { n: 0, fired: 0, hits: 0, sinks: 0, alive: 0 }])),
  count: { win: [0, 0], draw: 0, why: {}, cause: {}, time: 0, fired: 0, hits: 0, sunk: 0, first: 0 },
});

function mixed(ids, rand) {
  const one = Array.from({ length: RULES.team }, () => ids[Math.floor(rand() * ids.length)]);
  return [one, [...one].reverse()];
}

// from 番目から stride おきに戦わせる
// mix なら、編成の決まりを使わず、ids の艦だけをでたらめに混ぜる（系統の中で、強くなっていくかを見る）
function run(rounds, from, stride, stage, ids, mix) {
  const { boats, count } = blank();
  for (let i = from; i < rounds; i += stride) {
    const mine = ids[i % ids.length];
    const battle = createBattle({ stage, player: { mods: stageMods(stage, 0.6) }, mapId: MAP_ORDER[i % MAP_ORDER.length], seed: 1000 + i * 77, rosters: mix ? mixed(ids, seeded(500 + i)) : makeRosters(mine, seeded(500 + i)) });
    let first = 0;
    while (!battle.result && battle.time < RULES.timeLimit + 5) {
      for (const sub of battle.subs) if (!sub.dead) think(battle, sub, 0.2, stage);
      step(battle, 0.2);
      for (const event of battle.events) {
        if (event.type === 'fire' && !first) first = battle.time;
        if (event.type === 'sunk') count.cause[event.cause] = (count.cause[event.cause] || 0) + 1;
      }
      battle.events.length = 0;
      for (const sub of battle.subs) if (!Number.isFinite(sub.x + sub.depth + sub.heading + sub.noise)) throw new Error(`計算がこわれた: ${sub.name}`);
    }
    const { winner, why } = battle.result;
    if (winner < 0) count.draw += 1; else count.win[winner] += 1;
    count.why[why] = (count.why[why] || 0) + 1;
    count.time += battle.time;
    count.first += first;
    for (const sub of battle.subs) {
      const row = boats[sub.type];
      row.n += 1; row.fired += sub.stats.fired; row.hits += sub.stats.hits; row.sinks += sub.stats.sinks; row.alive += sub.dead ? 0 : 1;
      count.fired += sub.stats.fired; count.hits += sub.stats.hits; count.sunk += sub.dead ? 1 : 0;
    }
  }
  return { boats, count };
}

// 手分けした結果を足し合わせる
function add(to, from) {
  for (const [key, value] of Object.entries(from)) {
    if (typeof value === 'object') add(to[key] ??= {}, value); else to[key] = (to[key] || 0) + value;
  }
}

if (isMainThread) {
  const rounds = Number(process.argv[2]) || 48;
  const hands = Math.min(rounds, availableParallelism());
  const total = blank();
  const parts = await Promise.all(Array.from({ length: hands }, (_, i) => new Promise((done, fail) => {
    new Worker(new URL(import.meta.url), { workerData: [rounds, i, hands, Number(process.argv[3]) || 4, process.argv[4] ? process.argv[4].split(',') : SUB_ORDER, process.argv[5] === 'mix'] }).on('message', done).on('error', fail);
  })));
  parts.forEach((part) => add(total, part));
  report(rounds, total);
} else parentPort.postMessage(run(...workerData));

function report(rounds, { boats, count }) {
  console.log(`${rounds}戦　アオ勝ち ${count.win[0]}　アカ勝ち ${count.win[1]}　引き分け ${count.draw}`);
  console.log(`平均の長さ ${(count.time / rounds / 60).toFixed(1)} 分（4倍速で実際の ${(count.time / rounds / 240).toFixed(1)} 分）　初弾 ${(count.first / rounds / 60).toFixed(1)} 分`);
  console.log(`魚雷 ${(count.fired / rounds).toFixed(1)} 本/戦　命中率 ${((count.hits / count.fired) * 100).toFixed(0)}%　沈没 ${(count.sunk / rounds).toFixed(1)} 隻/戦　1隻あたり ${(count.hits / count.sunk).toFixed(2)} 発`);
  console.log(count.why, count.cause);
  console.table(Object.fromEntries(Object.entries(boats).map(([id, r]) => [SUBS[id].name, { 出場: r.n, 発射: +(r.fired / r.n).toFixed(1), 命中: +(r.hits / r.n).toFixed(2), 撃沈: +(r.sinks / r.n).toFixed(2), 生還率: +(r.alive / r.n).toFixed(2) }])));
}
