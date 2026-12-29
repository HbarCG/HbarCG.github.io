// 畑の勇者：文字とボタンの画面（野菜・畑・会話など）。3Dは扱わない。
import * as G from './engine.js';
import { ELEMENTS, SKILLS, VEGGIES, STAGES, CROPS, RULES } from './data.js';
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
let sowing = null;     // 種を選んでいる区画の番号

export function setupSheet(host) { game = host; }

export function openSheet(tab = 'team') {
  sowing = null;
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

document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && sheetOpen()) closeSheet(); });

function render(tab) {
  const old = $('sheet').querySelector('.sheet-body');
  const scroll = old && old.dataset.tab === `${tab}${sowing}` ? old.scrollTop : 0;
  const tabButton = (id, label, note) => el('button', {
    type: 'button', role: 'tab', 'aria-selected': String(tab === id), onclick: () => { cue('tap'); sowing = null; render(id); },
  }, label, el('small', {}, note));
  const body = el('div', { class: 'sheet-body', 'data-tab': `${tab}${sowing}` }, ...(tab === 'team' ? teamPage() : sowing === null ? farmPage() : seedPage()));
  $('sheet').replaceChildren(el('div', { class: 'sheet-box' },
    el('div', { class: 'sheet-head' },
      el('div', { class: 'tabs', role: 'tablist' }, tabButton('team', '野菜', 'すぐ強くなる'), tabButton('farm', '畑', 'ゆっくり長く')),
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
    el('p', { class: 'note' }, `旅に出るのは${RULES.partySize}体まで。先頭の野菜が歩きます。`),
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
    el('img', { src: game.thumb(member.kind, stage), alt: '' }),
    el('div', {},
      el('h3', {}, elemMark(info.elem), info.name, el('small', {}, `Lv${member.lv}・${STAGES[stage].name}`)),
      el('div', { class: 'stats' }, stat('体力', 'hp'), stat('攻撃', 'atk'), stat('守り', 'def'), stat('素早さ', 'spd')),
      bar(member.hp, now.hp)),
    el('p', { class: 'skills' },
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
          if (result.evolved) lines.push(`${info.name}は${result.evolved}の姿に育った！`);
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
        }, state.party.length >= RULES.partySize ? '最後尾と交代' : '加える')));
}

// ── 畑

const unit = (crop) => (CROPS[crop].boon ? '％' : crop === 'dew' ? 'つ' : '養分');

function reap(index) {
  const got = G.harvest(game.state, index);
  if (!got) return null;
  const { boon, name } = CROPS[got.crop];
  if (boon) return `${name}：全員の${{ hp: '体力', atk: '攻撃', def: '守り' }[boon]} ずっと +${got.amount}％`;
  return got.crop === 'bean' ? `${name}：養分 +${got.amount}` : `${name}：朝露 +${got.amount}`;
}

function farmPage() {
  const { state } = game;
  const { farm } = state;
  const ripe = farm.plots.map((plot, i) => (G.isRipe(plot) ? i : -1)).filter((i) => i >= 0);
  const soilFull = farm.soil >= RULES.maxSoil;
  const reapAll = (again) => {
    const lines = [];
    for (const index of ripe) {
      const { crop } = farm.plots[index];
      lines.push(reap(index));
      if (again && !G.sow(state, index, crop)) lines.push('（養分がたりず、まき直せない区画がある）');
    }
    cue('heal');
    toast([...new Set(lines)].slice(0, 5).join('\n'), 3200);
    render('farm');
  };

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
    if (!plot) return el('button', { type: 'button', class: 'plot', onclick: () => { cue('tap'); sowing = i; render('farm'); } }, '＋', el('br'), '種をまく');
    const crop = CROPS[plot.crop];
    const ready = G.isRipe(plot);
    return el('button', {
      type: 'button', class: `plot ${ready ? 'ripe' : ''}`,
      onclick: () => {
        if (ready) { const text = reap(i); cue('heal'); toast(text, 3000); render('farm'); } else toast(`${crop.name}は、あと${crop.battles - plot.grow}回戦うと実る`);
      },
    }, el('span', { class: 'dot', style: { background: crop.color } }), crop.name, el('br'),
    ready ? '実った！' : `あと${crop.battles - plot.grow}戦`, !ready && bar(plot.grow, crop.battles, 'grow'));
  });

  return [
    el('div', { class: 'boons' }, ...[['hp', '体力'], ['atk', '攻撃'], ['def', '守り']].map(([key, label]) => el('div', {}, `全員の${label}`, el('b', {}, `+${farm.boons[key]}％`)))),
    el('p', { class: 'note' }, '畑の恵みは、これから仲間になる野菜にもずっと効きます。'),
    el('h2', {}, `畑（${farm.plots.length}区画）`),
    ripe.length ? el('div', { class: 'row', style: { marginBottom: '10px' } },
      el('button', { type: 'button', class: 'btn btn--farm', style: { flex: 1 }, onclick: () => reapAll(true) }, '収穫して同じ種をまく'),
      el('button', { type: 'button', class: 'btn', onclick: () => reapAll(false) }, '収穫だけ')) : null,
    el('div', { class: 'plots' }, ...plots),
    el('p', { class: 'note', style: { marginTop: '6px' } }, `戦いに1回勝つごとに育ちます。遊んでいない間も、${RULES.realMinutesPerTick}分で1回分ずつ（最大${RULES.realTickMax}回分）育ちます。`),
    el('h2', {}, `土の力 ${farm.soil}`),
    el('div', { class: 'soil-box' },
      el('p', {}, soilFull ? 'これ以上ない、ふかふかの土になった。' : '土を肥やすと、これから収穫するすべての実りがふえる。'),
      !soilFull && soilPreview(state),
      !soilFull && el('div', { class: 'row' }, el('button', {
        type: 'button', class: 'btn btn--farm', disabled: state.points < G.soilCost(state),
        onclick: () => { if (G.improveSoil(state)) { cue('plant'); toast(`土の力が${farm.soil}になった`); render('farm'); } },
      }, `養分 ${G.soilCost(state)} で土を肥やす`))),
  ].filter(Boolean);
}

function soilPreview(state) {
  const better = { ...state, farm: { ...state.farm, soil: state.farm.soil + 1 } };
  return el('p', { class: 'note' }, `恵みの実 +${G.cropYield(state, 'atk')}％ → +${G.cropYield(better, 'atk')}％　養分豆 ${G.cropYield(state, 'bean')} → ${G.cropYield(better, 'bean')}`);
}

function seedPage() {
  const { state } = game;
  return [
    el('h2', {}, 'どの種をまく？'),
    ...Object.entries(CROPS).map(([id, crop]) => {
      const cost = G.seedCost(state, id);
      return el('button', {
        type: 'button', class: 'crop', disabled: state.points < cost,
        onclick: () => { if (G.sow(state, sowing, id)) { cue('plant'); sowing = null; render('farm'); } },
      },
      el('i', { class: 'dot', style: { background: crop.color } }),
      el('span', {}, `${crop.name}（${crop.battles}戦で実る）`, el('small', {}, `${crop.desc}　実り：+${G.cropYield(state, id)}${unit(id)}`)),
      el('b', {}, `養分 ${cost}`));
    }),
    el('button', { type: 'button', class: 'btn btn--full', onclick: () => { sowing = null; render('farm'); } }, 'もどる'),
  ];
}
