// 畑の勇者：文字とボタンの画面（野菜・畑・会話など）。3Dは扱わない。
import * as G from './engine.js';
import { ELEMENTS, SKILLS, VEGGIES, STAGES, GENES, TRAITS, RULES } from './data.js';
import { cue } from './audio.js';

export const $ = (id) => document.getElementById(id);

// HTMLの部品を作る。el('button', { class: 'btn', onclick: ... }, '文字', 子要素…)
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'style') Object.assign(node.style, value);
    else if (value === true) node.setAttribute(key, '');
    else if (value !== false && value != null) node.setAttribute(key, value);
  }
  node.append(...children.filter((child) => child != null && child !== false));
  return node;
}

export const elemMark = (elem) => el('span', { class: 'elem', style: { background: ELEMENTS[elem].color } }, ELEMENTS[elem].name);

export function bar(value, max, kind = '') {
  const rate = Math.max(0, Math.min(1, value / max));
  const mood = kind ? kind : rate < 0.25 ? 'danger' : rate < 0.5 ? 'low' : '';
  return el('span', { class: `bar ${mood}` }, el('i', { style: { width: `${rate * 100}%` } }));
}

let toastTimer = 0;
export function toast(text, ms = 2200) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms);
}

// 会話や結果の窓。選んだボタンの value を返す
//   choices … [{ label, note, value, style, disabled }]
export function ask({ title, body, choices = [{ label: 'つづける', value: true }], two = false }) {
  return new Promise((resolve) => {
    const box = $('dialog');
    const content = (Array.isArray(body) ? body : [body]).map((part) => (typeof part === 'string' ? el('p', {}, part) : part));
    box.replaceChildren(el('div', { class: 'dialog-box' },
      title && el('h2', {}, title), ...content,
      el('div', { class: `choices ${two ? 'two' : ''}` }, ...choices.map((choice) => el('button', {
        type: 'button', class: `btn ${choice.style || ''}`, disabled: choice.disabled,
        onclick: () => { cue('tap'); box.hidden = true; resolve(choice.value); },
      }, choice.label, choice.note && el('small', {}, choice.note))))));
    box.hidden = false;
    box.querySelector('button:not(:disabled)').focus({ preventScroll: true });
  });
}

// ─────────────────────────────── 野菜と畑の画面

let game = null;       // { state, thumb(kind, stage), changed() }
let closed = null;
// 畑の画面の行き先。{ page: 'sow', index, a, b, giftA, giftB } / { page: 'care', index } / null（畑の一覧）
let place = null;

export function setupSheet(host) { game = host; }

export function openSheet(tab = 'team') {
  place = null;
  render(tab);
  $('sheet').hidden = false;
  return new Promise((resolve) => { closed = resolve; });
}

function closeSheet() {
  $('sheet').hidden = true;
  if (closed) closed();
  closed = null;
}
export const sheetOpen = () => !$('sheet').hidden;

// 外側（暗いところ）をさわっても閉じる
$('sheet').addEventListener('click', (event) => { if (event.target === $('sheet')) closeSheet(); });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && sheetOpen() && $('dialog').hidden) closeSheet(); });

const pageKey = (tab) => `${tab}${place ? place.page + place.index : ''}`;

function render(tab) {
  const old = $('sheet').querySelector('.sheet-body');
  const scroll = old && old.dataset.tab === pageKey(tab) ? old.scrollTop : 0;
  const tabButton = (id, label, note) => el('button', {
    type: 'button', role: 'tab', 'aria-selected': String(tab === id), onclick: () => { cue('tap'); place = null; render(id); },
  }, label, el('small', {}, note));
  const body = el('div', { class: 'sheet-body', 'data-tab': pageKey(tab) }, ...PAGES[tab === 'farm' && place ? place.page : tab]());
  $('sheet').replaceChildren(el('div', { class: 'sheet-box' },
    el('div', { class: 'sheet-head' },
      el('div', { class: 'tabs', role: 'tablist' }, tabButton('team', '野菜', 'すぐ強くなる'), tabButton('farm', '畑', '次の代を育てる'), tabButton('tree', '家系', 'これまでの代')),
      el('button', { type: 'button', class: 'close', 'aria-label': '閉じる', onclick: closeSheet }, '✕')),
    el('div', { class: 'sheet-purse' }, '使える養分', el('b', {}, String(game.state.points))),
    body));
  body.scrollTop = scroll;
  game.changed();
}

// ── 野菜

function teamPage() {
  const { state } = game;
  const order = [...state.party, ...state.roster.map((_, i) => i).filter((i) => !state.party.includes(i))];
  return [
    el('p', { class: 'note' }, `旅に出るのは${RULES.partySize}体まで。先頭の野菜が歩きます。体力が0になると傷み、寿命がくると枯れて、もう戻りません。`),
    ...order.map((index) => memberCard(index)),
  ];
}

function memberCard(index) {
  const { state } = game;
  const member = state.roster[index];
  const info = VEGGIES[member.kind];
  const now = G.memberStats(state, member);
  const full = member.lv >= RULES.maxLevel;
  const next = full ? now : G.memberStats(state, member, member.lv + 1);
  const cost = G.levelCost(member.lv);
  const inParty = state.party.includes(index);
  const stage = G.stageOf(member.lv);
  const stat = (label, key) => el('span', {}, `${label} ${now[key]}`, next[key] > now[key] && el('em', {}, ` →${next[key]}`));
  const upcoming = Object.entries(info.skills).find(([level]) => Number(level) > member.lv);
  const nextStage = STAGES[stage + 1];

  return el('section', { class: `member ${inParty ? 'active' : ''}` },
    el('img', { src: game.thumb(member.kind, stage, member.shiny), alt: '' }),
    el('div', {},
      el('h3', {}, elemMark(info.elem), G.nameOf(member), el('small', {}, `${info.name} ${member.gen}代目 Lv${member.lv}${member.shiny ? ' ✦色違い' : ''}`)),
      el('div', { class: 'stats' }, stat('体力', 'hp'), stat('攻撃', 'atk'), stat('守り', 'def'), stat('素早さ', 'spd')),
      bar(member.hp, now.hp),
      el('p', { class: `age ${G.lifeLeft(member) <= RULES.oldAge ? 'old' : ''}` }, `${G.ageName(member)}・寿命まであと${G.lifeLeft(member)}戦`)),
    geneBars(member.genes),
    el('p', { class: 'skills' }, el('b', {}, `性質「${TRAITS[member.trait].name}」`), ` ${TRAITS[member.trait].desc}`),
    el('p', { class: 'skills' },
      member.gifts.length > 0 && `受けつぎ「${member.gifts.map((id) => SKILLS[id].name).join('」「')}」 ／ `,
      `わざ：${G.skillsOf(member).map((id) => SKILLS[id].name).join('・')}`,
      upcoming && ` ／ Lv${upcoming[0]}で「${SKILLS[upcoming[1]].name}」`,
      nextStage && ` ／ Lv${nextStage.from}で${nextStage.name}に育つ`),
    el('div', { class: 'row' },
      el('button', {
        type: 'button', class: 'btn btn--grow', disabled: full || state.points < cost,
        onclick: () => {
          const result = G.levelUp(state, member);
          if (!result) return;
          cue(result.evolved ? 'evolve' : 'level');
          const lines = [];
          if (result.evolved) lines.push(`${G.nameOf(member)}は${result.evolved}の姿に育った！`);
          for (const id of result.learned) lines.push(`「${SKILLS[id].name}」を覚えた！`);
          if (lines.length) toast(lines.join('\n'), 3000);
          render('team');
        },
      }, full ? 'これ以上は上がらない' : `養分 ${cost} でレベルを上げる`),
      inParty
        ? el('button', {
          type: 'button', class: 'btn', disabled: state.party.length === 1 && state.party[0] === index,
          onclick: () => {
            if (state.party[0] === index) state.party.shift();
            else { state.party = [index, ...state.party.filter((i) => i !== index)]; }
            render('team');
          },
        }, state.party[0] === index ? 'やすむ' : '先頭に')
        : el('button', {
          type: 'button', class: 'btn', onclick: () => {
            if (state.party.length >= RULES.partySize) state.party.pop();
            state.party.push(index);
            render('team');
          },
        }, state.party.length >= RULES.partySize ? '最後尾と交代' : '加える'),
      el('button', { type: 'button', class: 'btn', onclick: () => askName(member).then(() => render('team')) }, '名前')));
}

// 素質の棒グラフ。range を渡すと、見込みの幅（低い〜高い）を示す
function geneBars(genes, range = null, gained = null) {
  return el('div', { class: 'genes' }, ...Object.entries(GENES).map(([key, info]) => {
    const [from, to] = range ? range[key] : [genes[key], genes[key]];
    return el('div', { class: `gene ${gained === key ? 'up' : ''}` }, el('span', {}, info.name),
      el('i', { class: 'track' }, el('i', { style: { width: `${from}%`, background: info.color } }), range && el('i', { style: { width: `${Math.max(2, to - from)}%`, background: info.color, opacity: 0.4 } })),
      el('b', {}, range ? `${from}〜${to}` : String(genes[key])));
  }));
}

export function askName(member) {
  const input = el('input', { type: 'text', maxlength: '8', value: member.name, 'aria-label': '名前' });
  return ask({ title: '名前を付ける', body: ['8文字まで', input], choices: [{ label: '決める', value: true, style: 'btn--grow' }] })
    .then(() => { G.rename(game.state, member, input.value); });
}

// 生まれた野菜の紹介
export async function introduce(member) {
  const parents = member.parents.map((id) => G.recordOf(game.state, id)).filter(Boolean).map((one) => one.name);
  cue('evolve');
  const named = await ask({
    title: `${member.name}が生まれた！${member.shiny ? ' ✦色違いだ！' : ''}`,
    body: [
      el('img', { class: 'portrait', src: game.thumb(member.kind, G.stageOf(member.lv), member.shiny), alt: '' }),
      el('p', {}, `${VEGGIES[member.kind].name}・${member.gen}代目・Lv${member.lv}${parents.length ? `\n${parents.join('と')}の子` : ''}`),
      geneBars(member.genes),
      el('p', { class: 'note' }, `性質「${TRAITS[member.trait].name}」${TRAITS[member.trait].desc}${member.gifts.length ? `\n受けつぎ「${member.gifts.map((id) => SKILLS[id].name).join('」「')}」` : ''}`),
    ],
    choices: [{ label: '仲間に迎える', value: false, style: 'btn--farm' }, { label: '名前を変える', value: true }],
  });
  if (named) await askName(member);
}

// 去っていく野菜を見送る
export async function farewell(one) {
  const { state } = game;
  const record = G.recordOf(state, one.id);
  const children = state.tree.filter((other) => other.parents.includes(one.id)).map((other) => other.name);
  await ask({
    title: one.end === 'withered' ? `${one.name}、寿命をまっとうする` : `${one.name}、力つきる`,
    body: [
      el('img', { class: `portrait ${one.end}`, src: game.thumb(one.kind, G.stageOf(one.lv), one.shiny), alt: '' }),
      el('p', { class: 'words' }, `「${one.words}」`),
      el('p', { class: 'note' }, `${VEGGIES[one.kind].name}・${one.gen}代目・Lv${one.lv}・${record ? record.age : 0}戦を生きた${children.length ? `\n残した子：${children.join('・')}` : ''}\nその体は畑にかえり、次の代の力になる。`),
    ],
    choices: [{ label: '見送る', value: true }],
  });
}

// ── 畑

const dot = (kind) => el('i', { class: 'dot', style: { background: VEGGIES[kind].color } });
const growthName = (plot) => ['種', '芽', '若い苗', '苗', 'つぼみ'][Math.min(4, Math.floor((plot.grow / plot.need) * 5))];

async function reap(index) {
  const member = G.harvest(game.state, index);
  if (!member) return;
  await introduce(member);
  render('farm');
}

function farmPage() {
  const { state } = game;
  const { farm } = state;
  const full = farm.soil >= RULES.maxSoil;
  const plots = Array.from({ length: RULES.maxPlots }, (_, i) => {
    if (i > farm.plots.length) return el('button', { type: 'button', class: 'plot locked', disabled: true }, '荒れ地');
    if (i === farm.plots.length) {
      const cost = G.plotCost(state);
      return el('button', {
        type: 'button', class: 'plot locked', disabled: state.points < cost,
        onclick: () => { if (G.openPlot(state)) { cue('plant'); toast('新しい区画をたがやした'); render('farm'); } },
      }, 'ひらく', el('br'), `養分 ${cost}`);
    }
    const plot = farm.plots[i];
    if (!plot) return el('button', { type: 'button', class: 'plot', onclick: () => { cue('tap'); place = { page: 'sow', index: i, a: null, b: null }; render('farm'); } }, '＋', el('br'), '種をまく');
    const ready = G.isRipe(plot);
    return el('button', {
      type: 'button', class: `plot ${ready ? 'ripe' : ''}`,
      onclick: () => { if (ready) reap(i); else { cue('tap'); place = { page: 'care', index: i }; render('farm'); } },
    }, dot(plot.kind), VEGGIES[plot.kind].name, el('br'),
    ready ? '生まれそう！' : `${growthName(plot)}・あと${plot.need - plot.grow}勝`, !ready && bar(plot.grow, plot.need, 'grow'),
    G.canCare(plot) && el('i', { class: 'need' }, '世話'));
  });
  const old = state.roster.filter((member) => G.lifeLeft(member) <= RULES.oldAge);
  return [
    old.length > 0 && el('p', { class: 'loss' }, `${old.map((member) => member.name).join('・')}が枯れどきをむかえている。次の代を考えよう。`),
    el('p', { class: 'note' }, '親を選んで種をまくと、素質・性質・わざを受けついだ子が育ちます。育つ間の世話で、伸ばす素質を選べます。'),
    el('h2', {}, `畑（${farm.plots.length}区画）`),
    el('div', { class: 'plots' }, ...plots),
    el('p', { class: 'note', style: { marginTop: '6px' } }, `戦いに1回勝つごとに育ちます。遊んでいない間も、${RULES.realMinutesPerTick}分で1回分ずつ（最大${RULES.realTickMax}回分）育ちます。`),
    el('h2', {}, `土の力 ${farm.soil}`),
    el('div', { class: 'soil-box' },
      el('p', {}, full ? 'これ以上ない、ふかふかの土になった。' : `子が生まれるときのレベル +${Math.floor((farm.soil - 1) * RULES.soilLevel)} → +${Math.floor(farm.soil * RULES.soilLevel)}。素質も少し伸びやすくなる。`),
      !full && el('div', { class: 'row' }, el('button', {
        type: 'button', class: 'btn btn--farm', disabled: state.points < G.soilCost(state),
        onclick: () => { if (G.improveSoil(state)) { cue('plant'); toast(`土の力が${farm.soil}になった`); render('farm'); } },
      }, `養分 ${G.soilCost(state)} で土を肥やす`))),
    el('h2', {}, `土にかえる野菜（${state.spoiled.length}）`),
    el('p', { class: 'note' }, 'この野菜を親に選ぶと、体が肥料になり、養分なしで種をまけます。'),
    ...state.spoiled.map((one) => el('div', { class: 'crop spoiled' }, dot(one.kind),
      el('span', {}, `${one.name}　${VEGGIES[one.kind].name} Lv${one.lv}`, el('small', {}, `${one.end === 'withered' ? '寿命をまっとうした' : '戦いで傷んだ'}・素質の合計 ${G.geneTotal(one)}`)),
      el('button', { type: 'button', class: 'btn', onclick: () => { toast(`養分 +${G.compost(state, one)}`); cue('plant'); render('farm'); } }, `養分 ${G.compostValue(one)} に`))),
  ].filter(Boolean);
}

// 種まき：親A（子の種類を決める）と親B（なくてもよい）を選ぶ
function sowPage() {
  const { state } = game;
  const { a, b, index } = place;
  const adults = [...state.spoiled, ...state.roster.filter(G.isAdult)];
  const seeds = state.known.map((kind) => (a && a.seed && a.kind === kind ? a : b && b.seed && b.kind === kind ? b : G.seedParent(kind)));
  const wait = state.roster.filter((member) => !G.isAdult(member));
  const choose = (role, one) => {
    cue('tap');
    place[role] = place[role] === one ? null : one;
    place[role === 'a' ? 'giftA' : 'giftB'] = place[role] ? G.giftsOf(one).slice(-1)[0] : null;
    if (role === 'a') { place.b = null; place.giftB = null; }
    render('farm');
  };
  const card = (role, one) => el('button', { type: 'button', class: 'parent', 'aria-pressed': String(place[role] === one), onclick: () => choose(role, one) },
    dot(one.kind), el('span', {}, one.seed ? `野の${VEGGIES[one.kind].name}` : one.name,
      el('small', {}, one.seed ? '素質は低い' : `${VEGGIES[one.kind].name} Lv${one.lv}`, el('br'), `素質の合計 ${G.geneTotal(one)}`),
      G.isDead(one) && el('small', { class: 'free' }, '肥料になる・養分0'),
      role === 'b' && G.isKin(a, one) && el('small', { class: 'kin' }, '血が近い')));
  const gifts = (role, one) => {
    const key = role === 'a' ? 'giftA' : 'giftB';
    const list = G.giftsOf(one);
    return list.length ? el('div', {}, el('p', { class: 'note' }, `${one.name}から受けつぐわざ`), el('div', { class: 'gifts' }, ...list.map((id) => el('button', {
      type: 'button', class: 'btn', 'aria-pressed': String(place[key] === id), onclick: () => { cue('tap'); place[key] = id; render('farm'); },
    }, SKILLS[id].name, el('small', {}, SKILLS[id].desc))))) : null;
  };
  const cost = a ? G.seedCost(state, { a, b }) : 0;
  const range = a && Object.fromEntries(Object.keys(GENES).map((key) => {
    const { low, high, down, up } = G.geneRange(state, { a, b }, key);
    return [key, [Math.max(1, Math.round(low + down)), Math.min(100, Math.round(high + up))]];
  }));
  return [
    el('button', { type: 'button', class: 'btn btn--full', style: { marginBottom: '12px' }, onclick: () => { place = null; render('farm'); } }, '← 畑にもどる'),
    el('h2', {}, '1. 親を選ぶ（子の種類が決まる）'),
    el('div', { class: 'parents' }, ...adults.map((one) => card('a', one)), ...seeds.map((one) => card('a', one))),
    wait.length > 0 && el('p', { class: 'note' }, `${wait.map((member) => `${member.name}（あと${RULES.adult - member.age}戦）`).join('・')}は、まだ若くて親になれません。`),
    a && gifts('a', a),
    a && el('h2', {}, '2. もう一方の親を選ぶ（なくてもよい）'),
    a && el('div', { class: 'parents' }, ...[...adults, ...seeds].filter((one) => one !== a && !(one.seed && a.seed && one.kind === a.kind)).map((one) => card('b', one))),
    a && b && gifts('b', b),
    a && b && G.isKin(a, b) && el('p', { class: 'loss' }, '血が近い親どうしの子は、素質が伸びにくくなります。野良の野菜など、新しい血を入れるのがおすすめです。'),
    a && el('h2', {}, '3. 生まれる子の見込み'),
    a && el('p', {}, `${VEGGIES[a.kind].name}・${Math.max(a.gen, b ? b.gen : 0) + 1}代目・Lv${G.birthLevel(state, { a, b })}で生まれる（世話でさらに伸びる）`),
    a && geneBars(null, range),
    a && state.points < cost && el('p', { class: 'loss' }, `養分が足りません（あと${cost - state.points}）。土にかえる野菜を親にすると、養分はいりません。`),
    a && el('button', {
      type: 'button', class: 'btn btn--farm btn--full sow', disabled: state.points < cost,
      onclick: () => { if (G.sow(state, index, place)) { cue('plant'); toast('種をまいた'); place = null; render('farm'); } },
    }, cost ? `養分 ${cost} で種をまく` : '土にかえして、種をまく'),
  ].filter(Boolean);
}

// 世話：2勝ごとに1度、伸ばす素質を選ぶ
function carePage() {
  const { state } = game;
  const { index, gained } = place;
  const plot = state.farm.plots[index];
  const able = G.canCare(plot);
  const parents = plot.parents.map((id) => G.recordOf(state, id)).filter(Boolean).map((one) => one.name);
  return [
    el('button', { type: 'button', class: 'btn btn--full', style: { marginBottom: '12px' }, onclick: () => { place = null; render('farm'); } }, '← 畑にもどる'),
    el('h2', {}, `${VEGGIES[plot.kind].name}の${growthName(plot)}（${plot.gen}代目）`),
    el('p', { class: 'note' }, `${parents.length ? `${parents.join('と')}の子。` : '野の種から育った。'}Lv${plot.lv}で生まれる。あと${plot.need - plot.grow}勝。`),
    bar(plot.grow, plot.need, 'grow'),
    el('h2', {}, 'いまの素質'),
    geneBars(plot.genes, null, gained),
    el('h2', {}, '世話をする'),
    el('p', { class: able ? 'hintbox' : 'note' }, able ? `苗のようす：${GENES[plot.want].hint}。` : `世話はすんだ。次は、あと${RULES.careEvery - (plot.grow % RULES.careEvery)}勝したら。`),
    el('div', { class: 'gifts' }, ...Object.entries(GENES).map(([key, info]) => el('button', {
      type: 'button', class: 'btn', disabled: !able,
      onclick: () => {
        const result = G.care(state, index, key);
        if (!result) return;
        cue(result.good ? 'heal' : 'plant');
        toast(result.good ? `ほしがっていた世話だ！ ${info.name}の素質 +${result.amount}` : `${info.name}の素質 +${result.amount}`);
        place.gained = key;
        render('farm');
      },
    }, info.care, el('small', {}, `${info.name}の素質が伸びる`)))),
    el('p', { class: 'note', style: { marginTop: '8px' } }, `ほしがっている世話なら+${RULES.careGood}、ほかの世話でも+${RULES.carePlain}。苗にあわせるか、伸ばしたい素質を選ぶか。`),
  ].filter(Boolean);
}

// ── 家系の記録

function treePage() {
  const { state } = game;
  const list = [...state.tree].reverse();
  const deepest = Math.max(...list.map((one) => one.gen));
  const gone = list.filter((one) => one.end).length;
  const nameOf = (id) => (G.recordOf(state, id) || { name: '記録のない先祖' }).name;
  const life = (one) => (one.end ? `Lv${one.lv}・${one.age}戦を生きて${one.end === 'withered' ? '寿命をまっとうした' : '戦いで傷んだ'}` : '健在');
  const groups = [];
  for (let gen = deepest; gen >= 1; gen -= 1) {
    const same = list.filter((one) => one.gen === gen);
    if (!same.length) continue;
    groups.push(el('h2', {}, `${gen}代目`), ...same.map((one) => el('div', { class: `kinrow ${one.end || 'alive'}` },
      el('img', { src: game.thumb(one.kind, 0, one.shiny), alt: '' }),
      el('div', {}, el('b', {}, one.name), el('small', {}, ` ${VEGGIES[one.kind].name}・${TRAITS[one.trait].name}${one.shiny ? '・✦' : ''}`),
        el('small', { class: 'line' }, one.parents.length ? `親：${one.parents.map(nameOf).join('・')}` : '野の生まれ'),
        el('small', { class: 'line' }, life(one)), one.words && el('small', { class: 'line words' }, `「${one.words}」`)))));
  }
  return [el('p', {}, `いま${deepest}代目。これまでに${list.length}体が生まれ、${gone}体が土にかえった。`), ...groups];
}

const PAGES = { team: teamPage, farm: farmPage, sow: sowPage, care: carePage, tree: treePage };
