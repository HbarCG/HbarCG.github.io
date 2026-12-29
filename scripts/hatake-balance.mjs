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
    const skill = unit.skills.find((id) => SKILLS[id].type === 'attack' && SKILLS[id].target !== 'random' && SKILLS[id].cost <= unit.mp && G.affinity(SKILLS[id].elem, foe) > 1);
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

// 養分の使い方。farmShare は、手に入った養分のうち畑に回す割合。
// 肥料（傷んだ野菜）を使った種まきと収穫は、どの遊び方でも行う
function spend(state, purse, farmShare, gained) {
  purse.farm += gained * farmShare;
  state.farm.plots.forEach((plot, i) => { if (G.isRipe(plot)) G.harvest(state, i); });
  state.party = state.roster.map((_, i) => i).sort((a, b) => state.roster[b].lv - state.roster[a].lv).slice(0, RULES.partySize);
  const seed = () => state.known[Math.floor(Math.random() * state.known.length)];
  const pay = (cost, run) => { if (purse.farm >= cost && run()) purse.farm -= cost; };
  state.farm.plots.forEach((plot, i) => {
    if (plot) return;
    if (state.spoiled.length) { const old = [...state.spoiled].sort((a, b) => b.lv - a.lv)[0]; G.sow(state, i, seed(), old, G.giftsOf(old).slice(-1)[0]); }
    else if (state.roster.length < 5 || G.birthLevel(state) > state.roster[state.party[state.party.length - 1]].lv) pay(G.seedCost(state), () => G.sow(state, i, seed()));
  });
  pay(G.soilCost(state), () => G.improveSoil(state));
  for (;;) {
    const member = state.party.map((i) => state.roster[i]).sort((a, b) => a.lv - b.lv)[0];
    if (state.points - purse.farm < G.levelCost(member.lv) || !G.levelUp(state, member)) break;
  }
}

function play(farmShare, think, stay = 3, limit = 200) {
  const state = G.newGame(['tomato', 'eggplant', 'carrot'][Math.floor(Math.random() * 3)]);
  const purse = { farm: 0 };
  const log = [];
  let fights = 0;
  let deaths = 0;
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
    deaths += report.fallen.length;
    purse.farm = Math.min(purse.farm, state.points);
    spend(state, purse, farmShare, report.points);
    if (ready && report.result === 'win') { log.push({ fights, deaths, soil: state.farm.soil }); area += 1; }
  }
  return { log, deaths, state };
}

// 数値を試すとき：HATAKE='foePower=1.3,chargeRate=0.3' のように一時的に上書きできる
for (const pair of (process.env.HATAKE || '').split(',').filter(Boolean)) { const [key, value] = pair.split('='); RULES[key] = Number(value); }
const runs = Number(process.argv[2]) || 60;
const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
function table(title, rows) {
  console.log(`\n${title}\n  主1〜主4を倒すまでの戦闘数（それまでに傷んだ数, 達成した割合） | 200戦での傷んだ数・深さ`);
  for (const [label, ...options] of rows) {
    const results = Array.from({ length: runs }, () => play(...options));
    const cols = [0, 1, 2, 3].map((i) => {
      const logs = results.map((r) => r.log[i]).filter(Boolean);
      return logs.length ? `${middle(logs.map((l) => l.fights))}(${middle(logs.map((l) => l.deaths))},${Math.round((logs.length / runs) * 100)}%)` : '×';
    });
    console.log(`  ${label} | ${cols.join('  ')} | ${middle(results.map((r) => r.deaths))}・${middle(results.map((r) => r.state.depth))}`);
  }
}
table('養分を畑に回す割合（よく考えて戦う人）', [0, 0.3, 0.5, 0.7, 1].map((share) => [`${share * 100}%`, share, careful]));
table('戦い方（畑に3割）', [['おまかせだけ', 0.3, G.autoAction], ['考えて戦う', 0.3, careful]]);
table('村に帰るまでの連戦数（畑に3割・考えて戦う）', [1, 3, 6, 10].map((stay) => [`${stay}戦ごと`, 0.3, careful, stay]));

// いちばん不利な状況：養分0・畑も空・毎回強すぎる敵に挑んで全滅、をくり返しても続けられるか
const worst = G.newGame('tomato');
worst.farm.plots = [null, null];
for (let i = 0; i < 300; i += 1) {
  worst.points = 0;
  if (i % 7 === 0) worst.spoiled = [];
  fight(worst, [{ kind: 'crowking', lv: 60 }], { boss: true, areaIndex: 4 });
}
console.log(`全滅を300回くり返しても継続：はい（いま ${G.nameOf(worst.roster[0])} Lv${worst.roster[0].lv}、養分 ${worst.points}）`);
