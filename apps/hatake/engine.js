// 畑の勇者：ゲームの計算だけを行う部分。画面や3Dのことは何も知らない。
// ブラウザでも Node でも動く（scripts/hatake-balance.mjs が強さの釣り合いの確認に使う）。
import { ELEMENTS, SKILLS, VEGGIES, STAGES, FOES, AREAS, CROPS, RULES } from './data.js';

let random = Math.random;
export function setRandom(fn) { random = fn; }
const pick = (list) => list[Math.floor(random() * list.length)];
const between = (a, b) => a + Math.floor(random() * (b - a + 1));

// ─────────────────────────────── はじめの状態

export function newGame(starter) {
  const state = {
    version: 1,
    points: 0,            // 養分（戦闘で得て、野菜か畑に使う）
    dew: 3,               // 朝露（回復の道具）
    roster: [],           // 仲間になった野菜ぜんぶ
    party: [],            // 戦う野菜（roster の番号。先頭が主人公として歩く）
    farm: {
      soil: 1,
      plots: Array.from({ length: RULES.startPlots }, () => null),
      boons: { hp: 0, atk: 0, def: 0 },   // 畑の恵み（％）。全員にずっと効く
    },
    starter,
    cleared: 0,           // 主を倒した場所の数
    depth: 0,             // 底なしの畑の深さ
    battles: 0,
    chests: [],
    seen: {},
    savedAt: Date.now(),
  };
  addMember(state, starter, 1);
  return state;
}

export function addMember(state, kind, level) {
  const member = { kind, lv: level, hp: 0, mp: 0 };
  state.roster.push(member);
  if (state.party.length < RULES.partySize) state.party.push(state.roster.length - 1);
  const max = memberStats(state, member);
  member.hp = max.hp;
  member.mp = max.mp;
  return member;
}

// ─────────────────────────────── 強さ

export function stageOf(level) {
  let index = 0;
  STAGES.forEach((stage, i) => { if (level >= stage.from) index = i; });
  return index;
}

export function memberStats(state, member, level = member.lv) {
  const { base } = VEGGIES[member.kind];
  const grow = (1 + RULES.growth * (level - 1)) * STAGES[stageOf(level)].bonus;
  const boon = state.farm.boons;
  return {
    hp: Math.round(base.hp * grow * (1 + boon.hp / 100)),
    mp: Math.round(base.mp * (1 + 0.07 * (level - 1))),
    atk: Math.round(base.atk * grow * (1 + boon.atk / 100)),
    def: Math.round(base.def * grow * (1 + boon.def / 100)),
    spd: Math.round(base.spd * (1 + 0.05 * (level - 1))),
  };
}

export function skillsOf(member, level = member.lv) {
  return Object.entries(VEGGIES[member.kind].skills)
    .filter(([need]) => level >= Number(need))
    .map(([, id]) => id);
}

export function restAll(state) {
  for (const member of state.roster) {
    const max = memberStats(state, member);
    member.hp = max.hp;
    member.mp = max.mp;
  }
}

// ─────────────────────────────── 養分の使い道 1：野菜に使う（すぐ強くなる）

export function levelCost(level) {
  return Math.round(6 + 5 * Math.pow(level, 1.72));
}

export function levelUp(state, member) {
  const cost = levelCost(member.lv);
  if (state.points < cost || member.lv >= RULES.maxLevel) return null;
  const before = memberStats(state, member);
  const oldSkills = skillsOf(member);
  const oldStage = stageOf(member.lv);
  state.points -= cost;
  member.lv += 1;
  const after = memberStats(state, member);
  if (member.hp > 0) member.hp += after.hp - before.hp;
  member.mp += after.mp - before.mp;
  return {
    before,
    after,
    learned: skillsOf(member).filter((id) => !oldSkills.includes(id)),
    evolved: stageOf(member.lv) > oldStage ? STAGES[stageOf(member.lv)].name : null,
  };
}

// ─────────────────────────────── 養分の使い道 2：畑に使う（ゆっくり、ずっと強くなる）

export function soilCost(state) { return Math.round(45 * Math.pow(1.62, state.farm.soil - 1)); }
export function plotCost(state) { return Math.round(40 * Math.pow(1.7, state.farm.plots.length - RULES.startPlots)); }

export function seedCost(state, crop) {
  const { soil, boons } = state.farm;
  if (crop === 'bean') return 12 + soil * 8;
  if (crop === 'dew') return 15;
  return Math.round(22 + 1.3 * boons[CROPS[crop].boon]);
}

// 実ったときにとれる量。土がよいほど多い
export function cropYield(state, crop) {
  const { soil } = state.farm;
  if (crop === 'bean') return Math.round(seedCost(state, 'bean') * (1.5 + soil * 0.12));
  if (crop === 'dew') return 2;
  return Math.round((2 + soil * 0.5) * 10) / 10;
}

export function improveSoil(state) {
  const cost = soilCost(state);
  if (state.points < cost || state.farm.soil >= RULES.maxSoil) return false;
  state.points -= cost;
  state.farm.soil += 1;
  return true;
}

export function openPlot(state) {
  const cost = plotCost(state);
  if (state.points < cost || state.farm.plots.length >= RULES.maxPlots) return false;
  state.points -= cost;
  state.farm.plots.push(null);
  return true;
}

export function sow(state, index, crop) {
  const cost = seedCost(state, crop);
  if (state.farm.plots[index] || state.points < cost) return false;
  state.points -= cost;
  state.farm.plots[index] = { crop, grow: 0 };
  return true;
}

export const isRipe = (plot) => Boolean(plot) && plot.grow >= CROPS[plot.crop].battles;

export function growFarm(state, ticks = 1) {
  for (const plot of state.farm.plots) {
    if (plot) plot.grow = Math.min(CROPS[plot.crop].battles, plot.grow + ticks);
  }
}

// 遊んでいなかった時間の分だけ畑を育てる。育った回数を返す
export function growWhileAway(state, now = Date.now()) {
  const minutes = (now - state.savedAt) / 60000;
  const ticks = Math.min(RULES.realTickMax, Math.floor(minutes / RULES.realMinutesPerTick));
  if (ticks <= 0) return 0;
  growFarm(state, ticks);
  return ticks;
}

export function harvest(state, index) {
  const plot = state.farm.plots[index];
  if (!isRipe(plot)) return null;
  const amount = cropYield(state, plot.crop);
  const { boon } = CROPS[plot.crop];
  if (plot.crop === 'bean') state.points += amount;
  else if (plot.crop === 'dew') state.dew += amount;
  else {
    const before = state.roster.map((member) => memberStats(state, member).hp);
    state.farm.boons[boon] = Math.round((state.farm.boons[boon] + amount) * 10) / 10;
    state.roster.forEach((member, i) => {
      if (member.hp > 0) member.hp += memberStats(state, member).hp - before[i];
    });
  }
  state.farm.plots[index] = null;
  return { crop: plot.crop, amount };
}

// ─────────────────────────────── 敵

// この場所で仲間にできる、まだ仲間でない野菜
export function wildKinds(state, areaIndex) {
  const owned = state.roster.map((member) => member.kind);
  const others = ['tomato', 'eggplant', 'carrot'].filter((kind) => kind !== state.starter);
  const kinds = [...(AREAS[areaIndex].wild || [])];
  if (areaIndex === 2) kinds.push(others[0]);
  if (areaIndex === 3) kinds.push(others[1]);
  return kinds.filter((kind) => !owned.includes(kind));
}

export function areaLevels(state, areaIndex) {
  const area = AREAS[areaIndex];
  return area.endless ? area.lv.map((lv) => lv + state.depth * 2) : area.lv;
}

// 野外の1組の敵を決める。near は入口からの遠さ（0〜1）で、奥ほど強い
export function rollGroup(state, areaIndex, near) {
  const area = AREAS[areaIndex];
  const [low, high] = areaLevels(state, areaIndex);
  const lv = Math.max(1, Math.round(low + (high - low) * near));
  const wild = wildKinds(state, areaIndex);
  if (wild.length && random() < 0.3) return [{ kind: pick(wild), lv, wild: true }];
  let count = between(area.group[0], area.group[1]);
  if (state.battles < 2) count = 1;
  return Array.from({ length: count }, () => ({ kind: pick(area.foes), lv }));
}

function foeUnit({ kind, lv, wild }, index) {
  const source = wild ? VEGGIES[kind] : FOES[kind];
  const grow = 1 + RULES.growth * (lv - 1);
  const base = source.base;
  const hp = Math.round(base.hp * grow * (wild ? 0.9 : 1));
  return {
    id: `foe${index}`, side: 'foe', kind, wild: Boolean(wild), boss: Boolean(source.boss),
    name: wild ? `野良の${source.name}` : source.name,
    elem: source.elem, lv, hp, maxHp: hp, mp: 999, maxMp: 999,
    atk: Math.round(base.atk * grow * 0.92), def: Math.round(base.def * grow * 0.92), spd: Math.round(base.spd * (1 + 0.05 * (lv - 1))),
    skills: wild ? [source.skills[1]].filter((id) => SKILLS[id].type === 'attack') : source.skills,
    buffs: {}, guard: false,
  };
}

const rewardOf = (unit) => Math.round((7 + 3.2 * Math.pow(unit.lv, 1.25)) * (unit.boss ? 7 : 1));

// ─────────────────────────────── 戦闘

export function createBattle(state, group, { boss = false, areaIndex = 1 } = {}) {
  const allies = state.party.map((rosterIndex, i) => {
    const member = state.roster[rosterIndex];
    const max = memberStats(state, member);
    return {
      id: `ally${i}`, side: 'ally', kind: member.kind, rosterIndex, name: VEGGIES[member.kind].name,
      elem: VEGGIES[member.kind].elem, lv: member.lv,
      hp: member.hp, maxHp: max.hp, mp: member.mp, maxMp: max.mp, atk: max.atk, def: max.def, spd: max.spd,
      skills: skillsOf(member), buffs: {}, guard: false,
    };
  });
  const foes = group.map(foeUnit);
  // 同じ名前が並ぶときは A・B・C を付ける
  foes.forEach((foe) => {
    const same = foes.filter((other) => other.kind === foe.kind);
    if (same.length > 1) foe.label = foe.name + 'ABC'[same.indexOf(foe)];
  });
  return { state, units: [...allies, ...foes], boss, areaIndex, round: 0, queue: [], result: null, joined: null };
}

export const alive = (battle, side) => battle.units.filter((unit) => unit.side === side && unit.hp > 0);
const otherSide = (side) => (side === 'ally' ? 'foe' : 'ally');

// 次に動く者を返す。素早い順に1回ずつ動き、全員が動いたら次の周へ
export function nextActor(battle) {
  if (battle.result) return null;
  for (;;) {
    if (!battle.queue.length) {
      battle.round += 1;
      battle.queue = battle.units.filter((unit) => unit.hp > 0)
        .map((unit) => ({ unit, order: unit.spd * (0.85 + random() * 0.3) }))
        .sort((a, b) => b.order - a.order).map(({ unit }) => unit);
    }
    const unit = battle.queue.shift();
    if (unit.hp <= 0) continue;
    unit.guard = false;
    for (const stat of Object.keys(unit.buffs)) {
      unit.buffs[stat] -= 1;
      if (unit.buffs[stat] <= 0) delete unit.buffs[stat];
    }
    return unit;
  }
}

export function affinity(elem, target) {
  if (!elem) return 1;
  if (ELEMENTS[elem].beats === target.elem) return 1.5;
  if (ELEMENTS[target.elem].beats === elem) return 0.7;
  return 1;
}

const effective = (unit, stat) => unit[stat] * (unit.buffs[stat] ? 1.35 : 1);

function strike(user, target, skill) {
  const atk = effective(user, 'atk');
  const def = effective(target, 'def');
  const match = affinity(skill.elem, target);
  const critical = random() < 0.06;
  let damage = ((atk * atk) / (atk + def)) * 1.25 * skill.power * match * (0.92 + random() * 0.16);
  if (critical) damage *= 1.6;
  if (target.guard) damage *= 0.5;
  damage = Math.max(1, Math.round(damage));
  target.hp = Math.max(0, target.hp - damage);
  return { type: 'hit', target, damage, match, critical, down: target.hp === 0 };
}

function restore(target, amount) {
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + Math.round(amount));
  return { type: 'heal', target, amount: target.hp - before };
}

export const recruitChance = (target) => Math.min(0.95, 0.2 + 0.85 * (1 - target.hp / target.maxHp));

// 1回の行動を計算し、起きたことの一覧を返す（画面はこの一覧を順に見せる）
//   action … { type: 'skill', skill, target } / { type: 'guard' } / { type: 'dew' } / { type: 'recruit', target } / { type: 'flee' }
export function act(battle, user, action) {
  const events = [];
  if (action.type === 'guard') {
    user.guard = true;
    user.mp = Math.min(user.maxMp, user.mp + Math.ceil(user.maxMp * 0.12));
    events.push({ type: 'guard', target: user });
  } else if (action.type === 'dew') {
    battle.state.dew -= 1;
    events.push({ type: 'dew' });
    for (const unit of alive(battle, 'ally')) {
      events.push(restore(unit, unit.maxHp * 0.45));
      unit.mp = Math.min(unit.maxMp, unit.mp + Math.ceil(unit.maxMp * 0.35));
    }
  } else if (action.type === 'flee') {
    const ok = !battle.boss && random() < 0.8;
    events.push({ type: 'flee', ok });
    if (ok) battle.result = 'flee';
  } else if (action.type === 'recruit') {
    const ok = random() < recruitChance(action.target);
    events.push({ type: 'recruit', target: action.target, ok });
    if (ok) {
      battle.joined = { kind: action.target.kind, lv: action.target.lv };
      action.target.hp = 0;
      action.target.left = true;
    }
  } else {
    const skill = SKILLS[action.skill];
    user.mp -= skill.cost;
    if (skill.type === 'attack') {
      let targets;
      if (skill.target === 'all') targets = alive(battle, otherSide(user.side));
      else if (skill.target === 'one') {
        targets = [action.target && action.target.hp > 0 ? action.target : pick(alive(battle, otherSide(user.side)))];
      }
      if (targets) targets.forEach((target) => events.push(strike(user, target, skill)));
      else {
        for (let i = 0; i < skill.hits; i += 1) {
          const left = alive(battle, otherSide(user.side));
          if (left.length) events.push(strike(user, pick(left), skill));
        }
      }
    } else if (skill.type === 'heal') {
      const targets = skill.target === 'all' ? alive(battle, user.side) : [action.target];
      targets.forEach((target) => events.push(restore(target, user.maxHp * 0.12 + user.atk * skill.power)));
    } else if (skill.type === 'revive') {
      action.target.hp = Math.round(action.target.maxHp * 0.5);
      events.push({ type: 'revive', target: action.target });
    } else if (skill.type === 'buff') {
      alive(battle, user.side).forEach((target) => {
        target.buffs[skill.stat] = 4;   // 自分の番が来るたびに1へるので、まる3ターン効く
        events.push({ type: 'buff', target, stat: skill.stat });
      });
    }
  }
  if (!battle.result) {
    if (!alive(battle, 'foe').length) battle.result = 'win';
    else if (!alive(battle, 'ally').length) battle.result = 'lose';
  }
  return events;
}

export function foeAction(battle, user) {
  const targets = alive(battle, 'ally');
  const useSkill = user.skills.length && random() < (user.boss ? 0.55 : 0.35);
  return { type: 'skill', skill: useSkill ? pick(user.skills) : 'attack', target: pick(targets) };
}

// 「おまかせ」の行動。回復・全体攻撃・弱点を考えて選ぶ
export function autoAction(battle, user) {
  const friends = alive(battle, 'ally');
  const foes = alive(battle, 'foe');
  const usable = user.skills.filter((id) => SKILLS[id].cost <= user.mp);
  const find = (test) => usable.find((id) => test(SKILLS[id]));

  const fallen = battle.units.find((unit) => unit.side === 'ally' && unit.hp <= 0);
  const revive = find((skill) => skill.type === 'revive');
  if (fallen && revive) return { type: 'skill', skill: revive, target: fallen };

  const weak = friends.filter((unit) => unit.hp < unit.maxHp * 0.5).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  if (weak.length) {
    const heal = (weak.length > 1 && find((skill) => skill.type === 'heal' && skill.target === 'all')) || find((skill) => skill.type === 'heal');
    if (heal) return { type: 'skill', skill: heal, target: weak[0] };
    const danger = weak.filter((unit) => unit.hp < unit.maxHp * 0.3);
    if (danger.length && battle.state.dew > 0 && battle.boss) return { type: 'dew' };
  }

  const buff = battle.boss && find((skill) => skill.type === 'buff' && !user.buffs[skill.stat]);
  if (buff && random() < 0.7) return { type: 'skill', skill: buff };

  // 与えられそうな合計ダメージがいちばん大きいものを選ぶ
  let best = null;
  for (const id of ['attack', ...usable]) {
    const skill = SKILLS[id];
    if (skill.type !== 'attack') continue;
    const value = (target) => Math.min(target.hp, ((user.atk * user.atk) / (user.atk + target.def)) * 1.25 * skill.power * affinity(skill.elem, target));
    const options = skill.target === 'one'
      ? foes.map((target) => ({ target, score: value(target) }))
      : [{ target: foes[0], score: skill.target === 'all' ? foes.reduce((sum, foe) => sum + value(foe), 0) : value(foes[0]) * skill.hits }];
    for (const option of options) {
      const score = option.score * (1 - skill.cost * 0.012) + (option.target.hp <= option.score ? 5 : 0);
      if (!best || score > best.score) best = { score, skill: id, target: option.target };
    }
  }
  return { type: 'skill', skill: best.skill, target: best.target };
}

// 戦闘のあと始末。結果を state に書き込み、画面に見せる内容を返す
export function finishBattle(battle) {
  const { state } = battle;
  for (const unit of battle.units.filter((one) => one.side === 'ally')) {
    const member = state.roster[unit.rosterIndex];
    member.hp = unit.hp;
    member.mp = unit.mp;
  }
  const report = { result: battle.result, points: 0, joined: null, lost: 0, ripe: 0 };
  if (battle.result === 'win') {
    report.points = battle.units.filter((unit) => unit.side === 'foe').reduce((sum, unit) => sum + rewardOf(unit), 0);
    state.points += report.points;
    state.battles += 1;
    const ripeBefore = state.farm.plots.filter(isRipe).length;
    growFarm(state, 1);
    report.ripe = state.farm.plots.filter(isRipe).length - ripeBefore;
    for (const index of state.party) {
      const member = state.roster[index];
      const max = memberStats(state, member);
      member.hp = Math.min(max.hp, Math.max(1, Math.round(member.hp + max.hp * RULES.battleRecover)));
      member.mp = Math.min(max.mp, Math.round(member.mp + max.mp * RULES.battleRecover));
    }
    if (battle.joined) {
      addMember(state, battle.joined.kind, battle.joined.lv);
      report.joined = battle.joined;
    }
    const area = AREAS[battle.areaIndex];
    if (battle.boss) state.cleared = Math.max(state.cleared, battle.areaIndex);
    if (area.endless) state.depth += 1;
  } else if (battle.result === 'lose') {
    report.lost = Math.floor(state.points * RULES.loseRate);
    state.points -= report.lost;
    restAll(state);
  }
  return report;
}
