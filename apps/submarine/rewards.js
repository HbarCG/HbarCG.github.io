// 無音潜航：戦いの結果と、箱を開ける演出。
import { SUBS, SUB_ORDER, STAGES } from './data.js';
import { RARITY, GEAR, SLOTS, PAINTS, BOXES, MEDALS, RANKS, MAX_LEVEL, levelNeed, levelName, openBox, gearMods, gearScore, statText, boatOf, itemOf, freePoints } from './growth.js';
import { $, dialog, closeDialog, calm, buzz } from './dialog.js';
import * as A from './audio.js';

const wait = (ms) => new Promise((done) => { setTimeout(done, calm() ? 0 : ms); });
export const boxIcon = (kind) => `<i class="crate" style="--c:${BOXES[kind].color}"></i>`;
export const swatch = (id) => { const [a, b, c] = PAINTS[id].colors; return `<i class="swatch" style="background:linear-gradient(160deg, ${a || '#2d3537'} 45%, ${b || a || '#2d3537'} 45% 62%, ${c || '#62221c'} 62%)"></i>`; };

// 数字を少しずつ増やして見せる
async function countUp(element, from, to, ms, draw = (n) => n) {
  if (calm()) { element.textContent = draw(to); return; }
  const start = performance.now();
  let last = 0;
  await new Promise((done) => {
    const tick = () => {
      if (!element.isConnected) { done(); return; }
      const t = Math.min(1, (performance.now() - start) / ms);
      element.textContent = draw(Math.round(from + (to - from) * (1 - (1 - t) ** 3)));
      if (performance.now() - last > 60 && t < 1) { last = performance.now(); A.cue('tick'); }
      if (t < 1) requestAnimationFrame(tick); else done();
    };
    tick();
  });
}

// data: { title, tone, why, lines, base, total, bonus, stage, id, change, crew }
export function showResult(save, data, { again, home }) {
  const { change, id } = data;
  const boat = boatOf(save, id);
  const next = SUB_ORDER.find((one) => !save.owned.includes(one));
  const kinds = {};
  change.boxes.forEach((kind) => { kinds[kind] = (kinds[kind] || 0) + 1; });
  const total = Object.values(save.boxes).reduce((sum, n) => sum + n, 0);
  dialog(`<h2 class="result ${data.tone}">${data.title}</h2><p>${data.why}。</p>
    <table class="gain">${data.lines.map(([name, n, value]) => `<tr><td>${name}${n > 1 ? `　×${n}` : ''}</td><td>${Math.round(value)}</td></tr>`).join('')}
      ${data.rate !== 1 ? `<tr><td>段階${data.stage}${data.bonus ? `・図鑑 +${data.bonus}%` : ''}</td><td>×${data.rate.toFixed(2)}</td></tr>` : ''}
      <tr class="sum"><td>戦功と経験</td><td>＋<span id="sum">0</span></td></tr></table>
    <div class="grow"><p><b>${SUBS[id].name}</b>　練度 <b id="lv">${change.from.level}</b> <span id="lvname">${levelName(change.from.level)}</span></p><div class="meter"><i id="lvbar" style="width:${change.from.level >= MAX_LEVEL ? 100 : (change.from.exp / levelNeed(change.from.level)) * 100}%"></i></div></div>
    <div id="news"></div>
    <details><summary>両軍の成績</summary>${data.crew}</details>
    <div class="row"><button type="button" data-id="home">母港へ</button><button type="button" data-id="again">再出撃</button>${total ? `<button type="button" class="main" data-id="box">箱を開ける（${total}）</button>` : ''}</div>`, {
    onPress: ({ id: act }) => {
      if (act === 'box') openAll(save, () => { closeDialog(); home(); });
      if (act === 'again') { closeDialog(); again(); }
      if (act === 'home') { closeDialog(); home(); }
    },
  });

  const box = $('dialog').firstElementChild;
  const news = (html, kind = '') => { if (!box.isConnected) return; const p = document.createElement('p'); p.className = `news ${kind}`; p.innerHTML = html; $('news').append(p); };
  (async () => {
    const rows = [...box.querySelectorAll('.gain tr')];
    rows.forEach((row) => row.classList.add('later'));
    for (const row of rows) { row.classList.remove('later'); A.cue('tick'); await wait(150); if (!box.isConnected) return; }
    await countUp($('sum'), 0, data.total, 700);
    // 練度の帯を、上がったぶんだけ何度も満たす
    for (let level = change.from.level; level <= change.to.level; level += 1) {
      if (!box.isConnected) return;
      const last = level === change.to.level;
      const full = last ? (level >= MAX_LEVEL ? 100 : (change.to.exp / levelNeed(level)) * 100) : 100;
      $('lvbar').style.width = `${full}%`;
      await wait(520);
      if (last || !box.isConnected) break;
      $('lv').textContent = level + 1;
      $('lvname').textContent = levelName(level + 1);
      $('lvbar').style.transition = 'none'; $('lvbar').style.width = '0%'; void $('lvbar').offsetWidth; $('lvbar').style.transition = '';
      box.querySelector('.grow').classList.remove('burst'); void box.offsetWidth; box.querySelector('.grow').classList.add('burst');
      A.cue('level'); buzz(40);
      await wait(260);
    }
    if (!box.isConnected) return;
    if (change.to.level > change.from.level) news(`練度が上がった。強化点 <b>${freePoints(boat)}</b> を「艦」で振り分けられる`, 'good');
    if (change.rankTo > change.rankFrom) { news(`<b>${RANKS[change.rankTo][1]}</b>に昇進。機密箱を受け取った`, 'gold'); A.cue('drop3'); await wait(250); }
    if (change.unlocked) news(`作戦の第${change.unlocked}段階「${STAGES[change.unlocked - 1]}」へ進めるようになった`, 'gold');
    for (const one of change.medals) { news(`勲章「<b>${MEDALS[one].name}</b>」　${MEDALS[one].text}`, 'gold'); A.cue('gain'); await wait(200); }
    if (box.isConnected) news(`引き揚げたもの　${Object.entries(kinds).map(([kind, n]) => `${boxIcon(kind)}${BOXES[kind].name}${n > 1 ? `×${n}` : ''}`).join('　')}`);
    if (next && box.isConnected) news(save.merit >= SUBS[next].cost ? `<b>${SUBS[next].name}</b>を配備できる` : `${SUBS[next].name}の配備まであと戦功 ${SUBS[next].cost - save.merit}`);
  })();
}

// 箱をひとつ開けて、中身を1枚ずつ見せる
let store = () => {};
export const setStore = (fn) => { store = fn; };
export function openOne(save, kind, done) {
  const got = openBox(save, kind);
  store();
  const best = Math.max(...got.map((one) => one.rarity));
  dialog(`<div class="open" style="--c:${BOXES[kind].color}"><button type="button" class="chest" data-id="lift" aria-label="${BOXES[kind].name}を開ける"><i></i><b></b></button><p class="say">${BOXES[kind].name}　押して開ける</p><div class="cards"></div><div class="row" hidden></div></div>`, {
    wide: 'clear',
    onPress: async ({ id, uid, slot }, button) => {
      const root = $('dialog').querySelector('.open');
      if (id === 'lift' && !root.classList.contains('going')) {
        root.classList.add('going');
        // ふたのすき間から、いちばん良い中身の色がもれる
        root.style.setProperty('--glow', RARITY[best].color);
        A.cue('latch'); buzz(30);
        await wait(best >= 3 ? 1100 : 650);
        if (!root.isConnected) return;
        root.classList.add('opened');
        for (const one of got) {
          const card = document.createElement('div');
          card.className = `card r${one.rarity}`;
          card.style.setProperty('--r', RARITY[one.rarity].color);
          card.innerHTML = cardHtml(save, one);
          root.querySelector('.cards').append(card);
          card.scrollIntoView({ block: 'nearest' });
          A.cue(`drop${one.type === 'parts' ? 0 : one.rarity}`);
          if (one.rarity >= 3) buzz([40, 40, 120]);
          await wait(one.rarity >= 3 ? 750 : 380);
          if (!root.isConnected) return;
        }
        const left = Object.entries(save.boxes).find(([, n]) => n > 0);
        const row = root.querySelector('.row');
        row.innerHTML = `<button type="button" data-id="close">閉じる</button>${left ? `<button type="button" class="main" data-id="next">次の箱（${Object.values(save.boxes).reduce((a, b) => a + b, 0)}）</button>` : ''}`;
        row.hidden = false;
        root.querySelector('.say').textContent = '';
        row.lastElementChild.focus({ preventScroll: true });
        row.scrollIntoView({ block: 'nearest' });
      }
      if (id === 'fit') { boatOf(save, save.pick).fit[slot] = uid; store(); button.disabled = true; button.textContent = `${SUBS[save.pick].name}に積んだ`; A.cue('bell'); }
      if (id === 'paint') { boatOf(save, save.pick).paint = uid; store(); button.disabled = true; button.textContent = `${SUBS[save.pick].name}に塗った`; A.cue('bell'); }
      if (id === 'next') openAll(save, done);
      if (id === 'close') { if (done) done(); else closeDialog(); }
    },
  });
}
export function openAll(save, done) {
  const kind = ['secret', 'naval', 'salvage'].find((one) => save.boxes[one] > 0);
  if (kind) openOne(save, kind, done); else done();
}

function cardHtml(save, one) {
  const fresh = one.fresh ? '<em>図鑑に初登録</em>' : '';
  if (one.type === 'parts') return `<b>部品 ＋${one.parts}</b><small>装備の強化に使う</small>`;
  if (one.type === 'paint') return `${fresh}<span class="rare">${RARITY[one.rarity].name}の塗装</span><b>${swatch(one.paint)}${PAINTS[one.paint].name}</b><small>${one.fresh ? PAINTS[one.paint].text : `持っているので部品 ${one.parts} に変えた`}</small>${one.fresh ? `<button type="button" data-id="paint" data-uid="${one.paint}">この色に塗る</button>` : ''}`;
  const { item } = one;
  const { slot } = GEAR[item.base];
  const now = itemOf(save, boatOf(save, save.pick).fit[slot]);
  const more = gearScore(item) - (now ? gearScore(now) : 0);
  return `${fresh}<span class="rare">${RARITY[item.rarity].name}　${SLOTS[slot].name}</span><b>${GEAR[item.base].name}</b><small>${Object.entries(gearMods(item)).map(([key, value]) => statText(key, value)).join('　')}</small>${more > 0 ? `<button type="button" data-id="fit" data-slot="${slot}" data-uid="${item.id}">積む（評価 ＋${more}）</button>` : ''}`;
}
