// 「畑の勇者」の強さの釣り合いを確かめる。養分の使い方だけを変えて自動で遊ばせ、
// 各地の主を倒すまでに何回戦ったかを比べる。 使い方: node scripts/hatake-balance.mjs [回数]
import * as G from '../apps/hatake/engine.js';
import { AREAS, RULES } from '../apps/hatake/data.js';

function fight(state, group, options) {
  const battle = G.createBattle(state, group, options);
  for (let i = 0; i < 400 && !battle.result; i += 1) {
    const unit = G.nextActor(battle);
    let action = unit.side === 'foe' ? G.foeAction(battle, unit) : G.autoAction(battle, unit);
    const wild = G.alive(battle, 'foe').find((foe) => foe.wild);
    if (unit.side === 'ally' && wild && G.recruitChance(wild) > 0.55) action = { type: 'recruit', target: wild };
    G.act(battle, unit, action);
  }
  if (!battle.result) battle.result = 'lose';
  return G.finishBattle(battle);
}

// 養分の使い方。farmShare は、手に入った養分のうち畑に回す割合
function spend(state, purse, farmShare, gained) {
  purse.farm += gained * farmShare;
  state.farm.plots.forEach((plot, i) => {
    if (G.isRipe(plot)) {
      const got = G.harvest(state, i);
      if (got.crop === 'bean') purse.farm += got.amount * farmShare;
    }
  });
  purse.farm = Math.min(purse.farm, state.points);
  const crops = ['atk', 'hp', 'def'];
  const pay = (cost, run) => {
    if (purse.farm < cost) return false;
    if (!run()) return false;
    purse.farm -= cost;
    return true;
  };
  if (farmShare > 0) {
    state.farm.plots.forEach((plot, i) => {
      if (plot) return;
      const crop = i === 0 ? 'bean' : crops[(purse.turn += 1) % 3];
      pay(G.seedCost(state, crop), () => G.sow(state, i, crop));
    });
    if (G.soilCost(state) < G.plotCost(state) || state.farm.plots.length >= RULES.maxPlots) pay(G.soilCost(state), () => G.improveSoil(state));
    else pay(G.plotCost(state), () => G.openPlot(state));
  }
  for (;;) {
    const member = state.party.map((i) => state.roster[i]).sort((a, b) => a.lv - b.lv)[0];
    if (state.points - purse.farm < G.levelCost(member.lv) || !G.levelUp(state, member)) break;
  }
}

function play(farmShare) {
  const state = G.newGame(['tomato', 'eggplant', 'carrot'][Math.floor(Math.random() * 3)]);
  const purse = { farm: 0, turn: 0 };
  const log = [];
  let losses = 0;
  for (let area = 1; area <= 4; area += 1) {
    let sinceBoss = 0;
    for (;;) {
      if (state.battles > 600) return { log, losses, state };
      const ready = sinceBoss >= 6;
      const group = ready ? [{ kind: AREAS[area].boss, lv: AREAS[area].bossLv }] : G.rollGroup(state, area, Math.min(1, sinceBoss / 6));
      if (ready || sinceBoss % 3 === 0) G.restAll(state);
      const report = fight(state, group, { boss: ready, areaIndex: area });
      sinceBoss = ready ? 2 : sinceBoss + 1;
      if (report.result === 'lose') losses += 1;
      purse.farm = Math.min(purse.farm, state.points);
      spend(state, purse, farmShare, report.points);
      if (ready && report.result === 'win') break;
    }
    log.push({ battles: state.battles, lv: Math.max(...state.party.map((i) => state.roster[i].lv)), boon: state.farm.boons.atk });
  }
  // クリア後：底なしの畑で、合計250戦までにどれだけ深く行けるか
  while (state.battles < 250 && losses < 400) {
    G.restAll(state);
    const report = fight(state, G.rollGroup(state, 5, 0.5), { areaIndex: 5 });
    if (report.result === 'lose') { losses += 1; state.battles += 1; G.growFarm(state); }
    purse.farm = Math.min(purse.farm, state.points);
    spend(state, purse, farmShare, report.points);
  }
  return { log, losses, state };
}

const runs = Number(process.argv[2]) || 60;
const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
console.log('畑に回す割合 | 主1 主2 主3 主4 を倒すまでの戦闘数（そのときのレベル/攻撃の恵み％） | 負け | 250戦での深さ');
for (const share of [0, 0.3, 0.5, 0.7, 0.9]) {
  const results = Array.from({ length: runs }, () => play(share));
  const cols = [0, 1, 2, 3].map((i) => {
    const logs = results.map((r) => r.log[i]).filter(Boolean);
    return logs.length ? `${middle(logs.map((l) => l.battles))}(Lv${middle(logs.map((l) => l.lv))}/${middle(logs.map((l) => l.boon))})` : '×';
  });
  console.log(`${String(share * 100).padStart(3)}% | ${cols.join('  ')} | ${middle(results.map((r) => r.losses))} | ${middle(results.map((r) => r.state.depth))}`);
}
