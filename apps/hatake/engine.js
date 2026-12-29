// 畑の勇者：ゲームの計算だけを行う部分。画面や3Dのことは何も知らない。
// ブラウザでも Node でも動く（scripts/hatake-balance.mjs が強さの釣り合いの確認に使う）。
import { ELEMENTS, SKILLS, VEGGIES, STAGES, FOES, AREAS, GENES, TRAITS, NAMES, LAST_WORDS, RULES } from './data.js';

let random = Math.random;
export function setRandom(fn) { random = fn; }
const pick = (list) => list[Math.floor(random() * list.length)];
const between = (a, b) => a + Math.floor(random() * (b - a + 1));

// ─────────────────────────────── はじめの状態

export function newGame(starter) {
  const state = {
    version: 3,
    points: 0,            // 養分（戦闘で得て、野菜か畑に使う）
    dew: 3,               // 朝露（回復の道具）
    roster: [],           // 生きている野菜ぜんぶ
    party: [],            // 戦う野菜（roster の番号。先頭が主人公として歩く）
    spoiled: [],          // 土にかえるのを待つ野菜（傷んだもの・寿命をまっとうしたもの）
    known: [starter],     // 種をまける野菜の種類（仲間にすると増える）
    tree: [],             // 家系の記録（これまでの全員）
    nextId: 1,
    farm: { soil: 1, plots: Array.from({ length: RULES.startPlots }, () => null) },
    starter,
    cleared: 0,           // 主を倒した場所の数
    depth: 0,             // 底なしの畑の深さ
    battles: 0,
    streak: 0,            // 村に帰らずに勝ち続けた数
    chests: [],
    savedAt: Date.now(),
  };
  const first = addMember(state, { kind: starter, lv: 1, genes: rollGenes(26) });
  // 畑には、はじめから相棒の弟か妹が植わっている
  sow(state, 0, { a: first }, true);
  state.farm.plots[0].grow = RULES.growBattles - 3;
  return state;
}

// 前の版の記録を、いまの形に直す
export function upgradeSave(old) {
  let state = old;
  if (state.version === 1) {
    // 畑で全員の強さを上げる仕組みだったころ。使えなくなった恵みと作物は、養分にして返す
    const { boons, soil, plots } = state.farm;
    state = {
      ...state, version: 2, spoiled: [], known: [...new Set([state.starter, ...state.roster.map((member) => member.kind)])],
      points: state.points + Math.round((boons.hp + boons.atk + boons.def) * 12) + plots.filter(Boolean).length * 25,
      farm: { soil, plots: plots.map(() => null) },
    };
  }
  if (state.version === 2) {
    // 素質・性質・家系がなかったころ
    const { roster, spoiled, farm } = state;
    state = { ...newGame(state.starter), ...state, version: 3, roster: [], party: [], spoiled: [], tree: [], nextId: 1, farm: { soil: farm.soil, plots: farm.plots.map(() => null) } };
    const gifts = (one) => (one.gift ? [one.gift] : []);
    const order = [...old.party, ...roster.map((_, i) => i).filter((i) => !old.party.includes(i))];
    for (const i of order) if (roster[i]) addMember(state, { ...basic(roster[i]), gifts: gifts(roster[i]) });
    for (const one of spoiled) {
      const member = addMember(state, { ...basic(one), gifts: [] }, false);
      bury(state, member, 'spoiled');
    }
    farm.plots.forEach((plot, i) => {
      if (!plot) return;
      sow(state, i, { a: seedParent(plot.kind) }, true);
      Object.assign(state.farm.plots[i], { lv: plot.lv, grow: Math.round((plot.grow / plot.need) * RULES.growBattles), gifts: gifts(plot) });
    });
    restAll(state);
  }
  return state;
}
const basic = ({ kind, lv, gen = 1 }) => ({ kind, lv, gen, genes: rollGenes(Math.min(60, 26 + lv)) });

// ─────────────────────────────── 生まれる・去る

const clampGene = (value) => Math.max(1, Math.min(100, Math.round(value)));
export function rollGenes(center) {
  return Object.fromEntries(Object.keys(GENES).map((key) => [key, clampGene(center + between(-10, 10))]));
}
export const geneTotal = ({ genes }) => Object.values(genes).reduce((sum, value) => sum + value, 0);
export const randomTrait = () => pick(Object.keys(TRAITS));

function freshName(state) {
  const used = state.roster.map((member) => member.name);
  const recent = state.tree.slice(-24).map((one) => one.name);
  const free = NAMES.filter((name) => !used.includes(name) && !recent.includes(name));
  return pick(free.length ? free : NAMES);
}

export function addMember(state, { kind, lv, genes, trait = randomTrait(), gifts = [], gen = 1, parents = [], shiny = false }, alive = true) {
  const member = { id: state.nextId, name: freshName(state), kind, lv, gen, genes, trait, gifts, shiny, parents, age: 0, hp: 0, mp: 0 };
  state.nextId += 1;
  if (!state.known.includes(kind)) state.known.push(kind);
  state.tree.push({ id: member.id, name: member.name, kind, gen, parents, shiny, trait, lv, age: 0, end: null });
  if (state.tree.length > 300) state.tree.shift();
  if (!alive) return member;
  state.roster.push(member);
  if (state.party.length < RULES.partySize) state.party.push(state.roster.length - 1);
  const max = memberStats(state, member);
  member.hp = max.hp;
  member.mp = max.mp;
  return member;
}

export const nameOf = (member) => member.name;
export const recordOf = (state, id) => state.tree.find((one) => one.id === id);
export function rename(state, member, name) {
  const clean = name.trim().slice(0, 8);
  if (!clean) return;
  member.name = clean;
  const record = recordOf(state, member.id);
  if (record) record.name = clean;
}

export const lifeOf = (member) => RULES.life + (member.trait === 'longlife' ? 12 : 0);
export const lifeLeft = (member) => Math.max(0, lifeOf(member) - member.age);
export const isAdult = (member) => member.age >= RULES.adult;
export const ageName = (member) => (lifeLeft(member) <= RULES.oldAge ? '枯れどき' : isAdult(member) ? '花ざかり' : '若い');

// 家系の記録に最期を書き、肥料として残す
function bury(state, member, end) {
  const words = pick(LAST_WORDS[end]);
  const record = recordOf(state, member.id);
  if (record) Object.assign(record, { lv: member.lv, age: member.age, end, words });
  const { id, name, kind, lv, gen, genes, trait, shiny, parents } = member;
  const rest = { id, name, kind, lv, gen, genes, trait, shiny, parents, end, words, skills: skillsOf(member) };
  state.spoiled.push(rest);
  return rest;
}

// 体力が0になった野菜（傷んだ）と、寿命がきた野菜（枯れた）を見送る。もう生き返らない
function sayGoodbye(state) {
  const gone = [];
  const party = state.party.map((index) => state.roster[index]);
  const leaving = (member) => member.hp <= 0 || lifeLeft(member) <= 0;
  for (const member of state.roster) if (leaving(member)) gone.push(bury(state, member, member.hp <= 0 ? 'spoiled' : 'withered'));
  if (!gone.length) return gone;
  state.roster = state.roster.filter((member) => !leaving(member));
  const next = party.filter((member) => !leaving(member));
  // あいた席には、ひかえの野菜が入る
  for (const member of state.roster) if (next.length < RULES.partySize && !next.includes(member)) next.push(member);
  state.party = next.map((member) => state.roster.indexOf(member));
  return gone;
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
  const gene = (key) => RULES.geneBase + ((member.genes ? member.genes[key] : 25) / 100) * RULES.geneRange;
  return {
    hp: Math.round(base.hp * grow * gene('hp')),
    mp: Math.round(base.mp * (1 + 0.07 * (level - 1))),
    atk: Math.round(base.atk * grow * gene('atk')),
    def: Math.round(base.def * grow * gene('def')),
    spd: Math.round(base.spd * (1 + 0.05 * (level - 1)) * gene('spd') * (member.trait === 'quick' ? 1.25 : 1)),
  };
}

export const skillCost = (unit, id) => Math.ceil(SKILLS[id].cost * (unit.trait === 'thrifty' ? 0.75 : 1));

export function skillsOf(member, level = member.lv) {
  const own = Object.entries(VEGGIES[member.kind].skills)
    .filter(([need]) => level >= Number(need))
    .map(([, id]) => id);
  return [...new Set([...own, ...(member.gifts || [])])];
}

// 村に帰って休む。連戦ボーナスはここで終わる
export function goHome(state) {
  state.streak = 0;
  restAll(state);
}
export const streakBonus = (state) => 1 + Math.min(RULES.streakMax, state.streak || 0) * RULES.streakStep;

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

// ─────────────────────────────── 養分の使い道 2：畑に使う（次の野菜を育てる）

export function soilCost(state) { return Math.round(RULES.soilCost * Math.pow(RULES.soilCostUp, state.farm.soil - 1)); }
export function plotCost(state) { return Math.round(40 * Math.pow(1.7, state.farm.plots.length - RULES.startPlots)); }

// そのレベルまで育てるのにかかる養分の合計
function totalCost(level) {
  let sum = 0;
  for (let lv = 1; lv < level; lv += 1) sum += levelCost(lv);
  return sum;
}

// ── 交配。親は次の3通りから選ぶ
//   生きている大人の野菜 ／ 土にかえる野菜（肥料になって消える。養分はいらない） ／ 野の種（素質は低い）
export function seedParent(kind) {
  return { seed: true, kind, lv: 0, gen: 0, parents: [], trait: null, skills: [], genes: Object.fromEntries(Object.keys(GENES).map((key) => [key, 22])) };
}
export const isDead = (parent) => Boolean(parent && parent.end);
export const giftsOf = (parent) => (parent.seed ? [] : parent.skills || skillsOf(parent));

// 親子・きょうだいどうしは「血が近い」。素質が伸びにくい
export function isKin(a, b) {
  if (!a || !b || a.seed || b.seed) return false;
  return a.parents.includes(b.id) || b.parents.includes(a.id) || a.parents.some((id) => b.parents.includes(id));
}

export function birthLevel(state, { a = null, b = null } = {}) {
  const parent = Math.max(a ? a.lv : 0, b ? b.lv : 0);
  return Math.min(RULES.maxLevel, Math.floor(1 + (state.farm.soil - 1) * RULES.soilLevel + parent * RULES.inherit));
}

export function seedCost(state, { a = null, b = null } = {}) {
  return isDead(a) || isDead(b) ? 0 : Math.round(15 + totalCost(birthLevel(state, { a, b })) * 0.12);
}

// 子の素質がとりうる幅（世話で伸びる前）。画面の見込み表示にも使う
export function geneRange(state, { a, b = null }, key) {
  const [low, high] = b ? [Math.min(a.genes[key], b.genes[key]), Math.max(a.genes[key], b.genes[key])] : [a.genes[key], a.genes[key]];
  const [down, up] = !b ? [-5, 5] : isKin(a, b) ? [-9, 3] : [-3, 8];
  const soil = state.farm.soil * 0.3;
  return { low, high, down: down + soil, up: up + soil };
}

const canParent = (state, parent) => (parent.seed ? state.known.includes(parent.kind)
  : isDead(parent) ? state.spoiled.includes(parent) : state.roster.includes(parent) && isAdult(parent));

// 種をまく。子の種類は親A。わざは、それぞれの親から1つずつ受けつげる
export function sow(state, index, { a, b = null, giftA = null, giftB = null }, free = false) {
  const cost = free ? 0 : seedCost(state, { a, b });
  if (state.farm.plots[index] || state.points < cost || a === b) return false;
  if (!free && ![a, b].filter(Boolean).every((parent) => canParent(state, parent))) return false;
  const genes = {};
  for (const key of Object.keys(GENES)) {
    const { low, high, down, up } = geneRange(state, { a, b }, key);
    const leap = random() < 0.06 ? 12 : 0;   // まれに大きく伸びる
    genes[key] = clampGene((random() < 0.65 ? high : low) + down + random() * (up - down) + leap);
  }
  const dice = random();
  const trait = (dice < 0.45 && a.trait) || (dice < 0.8 && b && b.trait) || randomTrait();
  const gifts = [[a, giftA], [b, giftB]].filter(([parent, gift]) => parent && giftsOf(parent).includes(gift)).map(([, gift]) => gift);
  state.farm.plots[index] = {
    kind: a.kind, lv: birthLevel(state, { a, b }), grow: 0, need: RULES.growBattles,
    genes, trait, gifts: [...new Set(gifts)], gen: Math.max(a.gen, b ? b.gen : 0) + 1,
    parents: [a, b].filter((parent) => parent && !parent.seed).map((parent) => parent.id),
    shiny: random() < (a.shiny || (b && b.shiny) ? 0.3 : RULES.shiny),
    want: pick(Object.keys(GENES)), cared: -1,
  };
  state.points -= cost;
  state.spoiled = state.spoiled.filter((one) => one !== a && one !== b);
  return true;
}

// ── 世話。戦闘2回ごとに1度でき、選んだ素質が伸びる。苗がほしがる世話なら、よく伸びる
export const isRipe = (plot) => Boolean(plot) && plot.grow >= plot.need;
const carePeriod = (plot) => Math.floor(plot.grow / RULES.careEvery);
export const canCare = (plot) => Boolean(plot) && !isRipe(plot) && plot.cared < carePeriod(plot);
export function care(state, index, key) {
  const plot = state.farm.plots[index];
  if (!canCare(plot)) return null;
  const good = plot.want === key;
  const before = plot.genes[key];
  plot.genes[key] = clampGene(before + (good ? RULES.careGood : RULES.carePlain));
  plot.cared = carePeriod(plot);
  plot.want = pick(Object.keys(GENES));
  return { good, amount: plot.genes[key] - before };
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

// 傷んだ野菜を養分にもどす
export const compostValue = (spoiled) => Math.round(6 + totalCost(spoiled.lv) * 0.1);
export function compost(state, spoiled) {
  if (!state.spoiled.includes(spoiled)) return 0;
  const value = compostValue(spoiled);
  state.spoiled = state.spoiled.filter((one) => one !== spoiled);
  state.points += value;
  return value;
}

export function growFarm(state, ticks = 1) {
  for (const plot of state.farm.plots) if (plot) plot.grow = Math.min(plot.need, plot.grow + ticks);
}

// 遊んでいなかった時間の分だけ畑を育てる。育った回数を返す
export function growWhileAway(state, now = Date.now()) {
  const minutes = (now - state.savedAt) / 60000;
  const ticks = Math.min(RULES.realTickMax, Math.floor(minutes / RULES.realMinutesPerTick));
  if (ticks <= 0) return 0;
  growFarm(state, ticks);
  return ticks;
}

// 収穫すると、新しい野菜が仲間になる
export function harvest(state, index) {
  const plot = state.farm.plots[index];
  if (!isRipe(plot)) return null;
  state.farm.plots[index] = null;
  return addMember(state, plot);
}

// 戦える野菜が1体もいなくなったときの立て直し。養分が0でも必ず次の1体が育つ。
//   畑に何か植わっていれば、それが実るまで待つ。なければ、いちばんの素質を残した野菜を土にかえして育てる
export function rebirth(state) {
  if (state.roster.length) return null;
  let parent = null;
  if (!state.farm.plots.some(Boolean)) {
    const best = [...state.spoiled].sort((a, b) => geneTotal(b) + b.lv * 3 - geneTotal(a) - a.lv * 3);
    parent = best[0] || null;
    if (parent) sow(state, 0, { a: parent, giftA: giftsOf(parent).slice(-1)[0] }, true);
    else sow(state, 0, { a: seedParent(state.starter) }, true);
  }
  const waits = state.farm.plots.map((plot) => (plot ? plot.need - plot.grow : Infinity));
  const wait = Math.min(...waits);
  growFarm(state, wait);
  return { parent, member: harvest(state, waits.indexOf(wait)) };
}

// ─────────────────────────────── 敵

// この場所で出会える野良の野菜
export function wildKinds(state, areaIndex) {
  const others = ['tomato', 'eggplant', 'carrot'].filter((kind) => kind !== state.starter);
  const kinds = [...(AREAS[areaIndex].wild || [])];
  if (areaIndex === 2) kinds.push(others[0]);
  if (areaIndex === 3) kinds.push(others[1]);
  return kinds;
}

export function areaLevels(state, areaIndex) {
  const area = AREAS[areaIndex];
  return area.endless ? area.lv.map((lv) => lv + state.depth) : area.lv;
}

// 野外の1組の敵を決める。near は入口からの遠さ（0〜1）で、奥ほど強い
export function rollGroup(state, areaIndex, near) {
  const area = AREAS[areaIndex];
  const [low, high] = areaLevels(state, areaIndex);
  const lv = Math.max(1, Math.round(low + (high - low) * near));
  // まだ種を持っていない野菜には、出会いやすい
  const wild = wildKinds(state, areaIndex);
  const unknown = wild.filter((kind) => !state.known.includes(kind));
  if (unknown.length && random() < 0.3) return [{ kind: pick(unknown), lv, wild: true }];
  if (wild.length && random() < 0.08) return [{ kind: pick(wild), lv, wild: true }];
  // こちらの数が少ないうちは、敵の組も小さくする
  const count = Math.min(between(area.group[0], area.group[1]), state.party.length === 1 ? 1 : 3);
  return Array.from({ length: count }, () => ({ kind: pick(area.foes), lv }));
}

function foeUnit({ kind, lv, wild }, index) {
  const source = wild ? VEGGIES[kind] : FOES[kind];
  const grow = 1 + RULES.growth * (lv - 1);
  const base = source.base;
  const hp = Math.round(base.hp * grow * (wild ? 0.9 : RULES.foeHp));
  return {
    id: `foe${index}`, side: 'foe', kind, wild: Boolean(wild), boss: Boolean(source.boss),
    name: wild ? `野良の${source.name}` : source.name,
    elem: source.elem, lv, hp, maxHp: hp, mp: 999, maxMp: 999,
    atk: Math.round(base.atk * grow * RULES.foePower), def: Math.round(base.def * grow * 0.92), spd: Math.round(base.spd * (1 + 0.05 * (lv - 1))),
    skills: wild ? [source.skills[1]].filter((id) => SKILLS[id].type === 'attack') : source.skills,
    buffs: {}, guard: false,
  };
}

const rewardOf = (unit) => Math.round((10 + 4.2 * Math.pow(unit.lv, 1.25)) * (unit.boss ? 7 : 1));

// ─────────────────────────────── 戦闘

export function createBattle(state, group, { boss = false, areaIndex = 1 } = {}) {
  const allies = state.party.map((rosterIndex, i) => {
    const member = state.roster[rosterIndex];
    const max = memberStats(state, member);
    return {
      id: `ally${i}`, side: 'ally', kind: member.kind, rosterIndex, name: nameOf(member), trait: member.trait, shiny: member.shiny,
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
  const { trait } = target;
  let damage = ((atk * atk) / (atk + def)) * 1.25 * skill.power * match * (0.92 + random() * 0.16);
  if (critical) damage *= 1.6;
  if (target.guard) damage *= skill.heavy ? RULES.guardHeavy : 0.5;
  if (skill.heavy && trait === 'sturdy') damage *= 0.7;
  damage = Math.max(1, Math.round(damage));
  // 根性：1戦に1度だけ踏みとどまる
  const held = trait === 'guts' && !target.held && target.hp > 1 && damage >= target.hp;
  if (held) { target.held = true; damage = target.hp - 1; }
  target.hp = Math.max(0, target.hp - damage);
  // 弱点をつくと、ためている大技を崩せる（主は2回）。崩れた敵は次の番を休む
  let broken = false;
  if (target.charge && match > 1) {
    target.charge.hits -= user.trait === 'breaker' ? 2 : 1;
    if (target.charge.hits <= 0) { target.charge = null; target.stagger = true; broken = true; }
  }
  return { type: 'hit', target, damage, match, critical, broken, held, down: target.hp === 0 };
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
  if (user.side === 'ally') battle.units.forEach((unit) => unit.charge && unit.charge.acted.add(user));
  if (action.type === 'charge') {
    user.charge = { skill: action.skill, target: action.target, hits: user.boss ? 2 : 1, acted: new Set() };
    events.push({ type: 'charge', target: user });
  } else if (action.type === 'stagger') user.stagger = false;
  else if (action.type === 'hold') { /* まだためている */ }
  else if (action.type === 'guard') {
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
    if (skill.heavy) user.charge = null;
    user.mp -= user.side === 'ally' ? skillCost(user, action.skill) : 0;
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
  if (user.stagger) return { type: 'stagger' };
  if (user.charge) {
    // 味方の全員に、備える番が回ってから放つ
    if (!targets.every((unit) => user.charge.acted.has(unit))) return { type: 'hold' };
    return { type: 'skill', skill: user.charge.skill, target: user.charge.target };
  }
  if (random() < (user.boss ? RULES.chargeRateBoss : RULES.chargeRate)) {
    return { type: 'charge', skill: user.boss ? 'ravage' : 'smash', target: pick(targets) };
  }
  const useSkill = user.skills.length && random() < (user.boss ? 0.55 : 0.35);
  return { type: 'skill', skill: useSkill ? pick(user.skills) : 'attack', target: pick(targets) };
}

// 「おまかせ」の行動。回復・全体攻撃・弱点を考えて選ぶ
export function autoAction(battle, user) {
  const friends = alive(battle, 'ally');
  const foes = alive(battle, 'foe');
  const usable = user.skills.filter((id) => skillCost(user, id) <= user.mp);
  const find = (test) => usable.find((id) => test(SKILLS[id]));

  const weak = friends.filter((unit) => unit.hp < unit.maxHp * 0.5).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  if (weak.length) {
    const heal = (weak.length > 1 && find((skill) => skill.type === 'heal' && skill.target === 'all')) || find((skill) => skill.type === 'heal');
    if (heal) return { type: 'skill', skill: heal, target: weak[0] };
    const danger = weak.filter((unit) => unit.hp < unit.maxHp * 0.3);
    if (danger.length && battle.state.dew > 0) return { type: 'dew' };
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
  const report = { result: battle.result, points: 0, joined: null, ripe: 0, dew: 0, gone: [] };
  if (battle.result === 'win') {
    report.bonus = streakBonus(state);
    const winners = state.party.map((index) => state.roster[index]).filter((member) => member.hp > 0);
    if (winners.some((member) => member.trait === 'lucky')) report.bonus += 0.1;
    report.points = Math.round(battle.units.filter((unit) => unit.side === 'foe').reduce((sum, unit) => sum + rewardOf(unit), 0) * report.bonus);
    state.streak = (state.streak || 0) + 1;
    state.points += report.points;
    state.battles += 1;
    const ripeBefore = state.farm.plots.filter(isRipe).length;
    growFarm(state, 1);
    report.ripe = state.farm.plots.filter(isRipe).length - ripeBefore;
    for (const member of winners) {
      const max = memberStats(state, member);
      const recover = RULES.battleRecover + (member.trait === 'dewy' ? 0.15 : 0);
      member.age += 1;
      member.hp = Math.min(max.hp, Math.round(member.hp + max.hp * recover));
      member.mp = Math.min(max.mp, Math.round(member.mp + max.mp * recover));
    }
    if (battle.joined) {
      // 野良の野菜は、奥の場所にいるものほど素質が高い。新しい血になる
      report.joined = addMember(state, { ...battle.joined, genes: rollGenes(24 + battle.areaIndex * 7), shiny: random() < RULES.shiny });
    }
    const area = AREAS[battle.areaIndex];
    if (battle.boss) state.cleared = Math.max(state.cleared, battle.areaIndex);
    if (area.endless) state.depth += 1;
    if (random() < RULES.dewChance) { state.dew += 1; report.dew = 1; }
  }
  report.gone = sayGoodbye(state);
  return report;
}
