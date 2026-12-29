// 「畑の勇者」の強さの釣り合いを確かめる。養分の使い方だけを変えて自動で遊ばせ、
// 各地の主を倒すまでに何回戦い、何体の野菜が傷んだかを比べる。
// あわせて、どんな遊び方をしても「戦える野菜がいない」まま止まらないことも確かめる。
// 使い方: node scripts/hatake-balance.mjs [回数]
import * as G from '../apps/hatake/engine.js';
import { AREAS, RULES, SKILLS } from '../apps/hatake/data.js';

// 敵の「ため」に備える人の動き：弱点で崩せるなら崩し、ねらわれていればまもる
function careful(battle, unit) {
  const foe = G.alive(battle, 'foe').find((one) => one.charge);
  if (foe) {
    const skill = unit.skills.find((id) => SKILLS[id].type === 'attack' && SKILLS[id].target !== 'random' && G.skillCost(unit, id) <= unit.mp && G.affinity(SKILLS[id].elem, foe) > 1);
    if (skill) return { type: 'skill', skill, target: foe };
    if (foe.charge.skill === 'ravage' || foe.charge.target === unit) return { type: 'guard' };
  }
  return G.autoAction(battle, unit);
}

function fight(state, group, options, think = G.autoAction) {
  const battle = G.createBattle(state, group, options);
  for (let i = 0; i < 600 && !battle.result; i += 1) {
    const unit = G.nextActor(battle);
    let action = unit.side === 'foe' ? G.foeAction(battle, unit) : think(battle, unit);
    const wild = G.alive(battle, 'foe').find((foe) => foe.wild);
    if (unit.side === 'ally' && wild && G.recruitChance(wild) > 0.55) action = { type: 'recruit', target: wild };
    G.act(battle, unit, action);
  }
  if (!battle.result) battle.result = 'flee';
  const report = G.finishBattle(battle);
  G.rebirth(state);
  if (!state.party.length || state.party.some((i) => !state.roster[i] || state.roster[i].hp <= 0)) throw new Error('戦える野菜がいないまま止まった');
  return report;
}

// 養分の使い方。farmShare は、手に入った養分のうち畑に回す割合。breed が false なら、親を選ばず野の種だけをまく
function spend(state, purse, farmShare, gained, breed) {
  purse.farm += gained * farmShare;
  state.farm.plots.forEach((plot, i) => {
    if (G.isRipe(plot)) G.harvest(state, i);
    else if (G.canCare(plot)) G.care(state, i, plot.want);
  });
  const power = (i) => { const m = G.memberStats(state, state.roster[i]); return m.hp / 4 + m.atk + m.def; };
  state.party = state.roster.map((_, i) => i).sort((a, b) => power(b) - power(a)).slice(0, RULES.partySize);
  const young = state.roster.filter((member) => G.lifeLeft(member) > 12).length + state.farm.plots.filter(Boolean).length;
  let need = 4 - young;
  state.farm.plots.forEach((plot, i) => {
    if (plot || need <= 0) return;
    const pool = [...state.roster.filter(G.isAdult), ...state.spoiled].sort((a, b) => G.geneTotal(b) + (G.isDead(b) ? 25 : 0) - G.geneTotal(a) - (G.isDead(a) ? 25 : 0));
    const a = breed && pool[0] ? pool[0] : state.spoiled[0] || G.seedParent(state.known[Math.floor(Math.random() * state.known.length)]);
    const b = breed ? pool.find((one) => one !== a && !G.isKin(a, one)) || null : null;
    const pair = { a, b, giftA: G.giftsOf(a).slice(-1)[0], giftB: b && G.giftsOf(b).slice(-1)[0] };
    const cost = G.seedCost(state, pair);
    if (state.points >= cost && G.sow(state, i, pair)) { purse.farm = Math.max(0, purse.farm - cost); need -= 1; }
  });
  if (purse.farm >= G.soilCost(state) && G.improveSoil(state)) purse.farm = Math.max(0, Math.min(state.points, purse.farm - G.soilCost(state) / RULES.soilCostUp));
  for (;;) {
    const member = state.party.map((i) => state.roster[i]).filter((one) => G.lifeLeft(one) > 6).sort((a, b) => a.lv - b.lv)[0];
    if (!member || state.points - purse.farm < G.levelCost(member.lv) || !G.levelUp(state, member)) break;
  }
}

function play(farmShare, think, stay = 3, breed = true, limit = 220) {
  const state = G.newGame(['tomato', 'eggplant', 'carrot'][Math.floor(Math.random() * 3)]);
  const purse = { farm: 0 };
  const log = [];
  let fights = 0;
  let deaths = 0;
  let withered = 0;
  const ages = [];
  let area = 1;
  let calm = 0;
  while (fights < limit) {
    const place = Math.min(area, 5);
    const average = state.party.reduce((sum, i) => sum + state.roster[i].lv, 0) / RULES.partySize;
    const ready = place < 5 && average >= AREAS[place].bossLv * 0.62;
    // 力が足りないうちは、前の場所か入口で戦う
    const weak = place > 1 && average < AREAS[place].lv?.[0] * 0.75;
    const at = ready ? place : weak ? place - 1 : place;
    if (ready || calm % stay === 0) G.goHome(state);
    const group = ready ? [{ kind: AREAS[at].boss, lv: AREAS[at].bossLv }] : G.rollGroup(state, at, weak ? 0.6 : 0.4);
    const report = fight(state, group, { boss: ready, areaIndex: at }, think);
    fights += 1;
    calm += 1;
    deaths += report.gone.filter((one) => one.end === 'spoiled').length;
    withered += report.gone.filter((one) => one.end === 'withered').length;
    ages.push(...report.gone.map((one) => G.recordOf(state, one.id).age));
    purse.farm = Math.min(purse.farm, state.points);
    spend(state, purse, farmShare, report.points, breed);
    if (ready && report.result === 'win') { log.push({ fights, deaths, withered, age: ages.reduce((a, b) => a + b, 0) / (ages.length || 1), gen: Math.max(...state.roster.map((m) => m.gen)), gene: Math.max(...state.roster.map(G.geneTotal)) / 4 }); area += 1; }
  }
  return { log, deaths, state };
}

// 数値を試すとき：HATAKE='foePower=1.3,chargeRate=0.3' のように一時的に上書きできる
for (const pair of (process.env.HATAKE || '').split(',').filter(Boolean)) { const [key, value] = pair.split('='); RULES[key] = Number(value); }
const runs = Number(process.argv[2]) || 60;
const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
function table(title, rows) {
  console.log(`\n${title}\n  主1〜主4を倒すまでの戦闘数（傷んだ数+寿命の数, 代, 最高の素質, 達成した割合） | 主4までに去った野菜の平均の年 | 220戦での深さ`);
  for (const [label, ...options] of rows) {
    const results = Array.from({ length: runs }, () => play(...options));
    const cols = [0, 1, 2, 3].map((i) => {
      const logs = results.map((r) => r.log[i]).filter(Boolean);
      const mid = (key) => Math.round(middle(logs.map((l) => l[key])));
      return logs.length ? `${mid('fights')}(${mid('deaths')}+${mid('withered')}, ${mid('gen')}代, ${mid('gene')}, ${Math.round((logs.length / runs) * 100)}%)` : '×';
    });
    const last = results.map((r) => r.log[3]).filter(Boolean);
    console.log(`  ${label} | ${cols.join('  ')} | ${last.length ? Math.round(middle(last.map((l) => l.age))) : '-'} | ${middle(results.map((r) => r.state.depth))}`);
  }
}
table('養分を畑に回す割合（よく考えて戦う人）', [0, 0.3, 0.5, 0.7, 1].map((share) => [`${share * 100}%`, share, careful]));
table('戦い方（畑に3割）', [['おまかせだけ', 0.3, G.autoAction], ['考えて戦う', 0.3, careful]]);
table('世代のつなぎ方（畑に3割・考えて戦う）', [['交配する', 0.3, careful, 3, true], ['野の種だけ', 0.3, careful, 3, false]]);
table('村に帰るまでの連戦数（畑に3割・考えて戦う）', [1, 3, 6, 10].map((stay) => [`${stay}戦ごと`, 0.3, careful, stay]));

// いちばん不利な状況：養分0・畑も空・毎回強すぎる敵に挑んで全滅、をくり返しても続けられるか
const worst = G.newGame('tomato');
worst.farm.plots = [null, null];
for (let i = 0; i < 300; i += 1) {
  worst.points = 0;
  if (i % 7 === 0) worst.spoiled = [];
  fight(worst, [{ kind: 'crowking', lv: 60 }], { boss: true, areaIndex: 4 });
}
console.log(`全滅を300回くり返しても継続：はい（いま ${G.nameOf(worst.roster[0])} ${worst.roster[0].gen}代目 Lv${worst.roster[0].lv}、養分 ${worst.points}）`);
