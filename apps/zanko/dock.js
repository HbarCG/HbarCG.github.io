// AFTERGLOW：港の画面（市場・依頼・造船所・船団・酒場・クレイドル）と、星図。
import { SYSTEMS, GOODS, MARKETS, HULLS, MAKERS, LINES, TUNING, SLOTS, GEAR, GRADES, QUIRKS, SHARES, gearOf, PILOTS, ROLES, MODULES, BASE, RANKS, ARK_PEOPLE, TRADE, rankOf, hops } from './data.js';
import * as S from './state.js';
import * as F from './finds.js';
import { picture } from './gallery.js';
import { face } from './faces.js';
import { emblem, kind, sign } from './icons.js';
import { cue } from './audio.js';

const $ = (id) => document.getElementById(id);
const num = (n) => Math.round(n).toLocaleString('ja-JP');
const coin = (n) => `<span class="coin">${num(n)}</span>`;
// 見出しは英語を大きく、日本語を小さく添える
const duo = (en, jp) => `${en}<small>${jp}</small>`;
const wait = (sec) => (sec >= 60 ? `${Math.ceil(sec / 60)}分` : `${Math.ceil(sec)}秒`);
let game, tab = 'market', row = null, amount = 1, yard = 'gear', shipId = null, slot = 'gun', chosen = null, maker = null, picked = null, lot = null;

export function setup(g) {
  game = g;
  $('dock').addEventListener('click', onClick);
  $('dock').addEventListener('input', (e) => { if (e.target.id === 'amount') { amount = +e.target.value; paintTrade(); } });
  $('dock').addEventListener('change', (e) => { const { role, pilot, goal } = e.target.dataset; if (role) { const why = S.setRole(game.s, S.shipBy(game.s, +role), e.target.value); if (why) game.toast(why, 'bad'); } else if (pilot) S.assign(game.s, S.shipBy(game.s, +pilot), e.target.value); else if (goal !== undefined) game.s.base.goal = e.target.value || null; else return; cue('press'); game.save(); render(); });
}
export function open(first = null) { tab = first || (MARKETS[game.s.place.system] ? 'market' : 'jobs'); row = null; shipId = game.s.active; maker = S.shopMaker(game.s.place.system) || 'holloway'; picked = null; $('dock').hidden = false; render(); }
export const close = () => { $('dock').hidden = true; game.showShip(null); };
export const isOpen = () => !$('dock').hidden;

const TABS = () => { const { s } = game, here = s.place.system; return [['market', 'MARKET', '市場', MARKETS[here]], ['jobs', 'JOBS', '依頼', here !== 'mimi'], ['yard', 'SHIPYARD', '造船所', here !== 'mimi'], ['fleet', 'FLEET', '船団', true], ['bar', 'BAR', '酒場', here !== 'mimi' && here !== 'yuran'], ['base', 'CRADLE', '基地', s.base]].filter((t) => t[3]); };

let timer = 0;
// 港にいるあいだも時間は進むので、ときどき描きなおす（入力のとちゅうは待つ）
export function refresh(dt) { timer -= dt; if (timer > 0 || !isOpen() || document.activeElement?.matches?.('#dock select, #amount')) return; timer = 1; $('purse').textContent = num(game.s.money); if (tab === 'base' || tab === 'fleet') render(true); const left = $('restock'); if (left) left.textContent = wait(F.stockOf(game.s, game.s.place.system).left); }

export function render(quiet = false) {
  const { s } = game, here = s.place.system, tabs = TABS();
  if (!tabs.some((t) => t[0] === tab)) tab = tabs[0][0];
  const body = $('dock-body'), scroll = quiet || body?.dataset.tab === tab ? body?.scrollTop || 0 : 0, ship = S.activeShip(s), stats = S.shipStats(ship), goal = game.goal();
  $('dock').innerHTML = `<header><div><small>${SYSTEMS[here].en} SYSTEM　${SYSTEMS[here].station.name}</small><h2>${SYSTEMS[here].station.en}</h2></div><p class="purse"><span id="purse">${num(s.money)}</span><small>積荷 ${S.cargoUsed(s)}/${stats.cargo}</small></p></header>
    ${goal ? `<button type="button" class="goal${goal.here ? ' here' : ''}" data-do="${goal.here ? 'story' : 'map'}"><small>CH.${goal.no} ${goal.title}</small>${goal.text}</button>` : ''}
    <nav>${tabs.map(([id, name, jp]) => `<button type="button" data-do="tab:${id}"${id === tab ? ' aria-current="true"' : ''}>${sign(id)}<span>${duo(name, jp)}</span>${id === 'base' && s.base?.raid ? '<i></i>' : ''}</button>`).join('')}</nav>
    <div id="dock-body" data-tab="${tab}">${VIEWS[tab](s, here, ship, stats)}</div>
    <footer><button type="button" data-do="map">${sign('route')}STAR MAP</button><button type="button" data-do="menu" aria-label="設定">${sign('gear')}</button><button type="button" class="main" data-do="leave">LAUNCH 出港</button></footer>`;
  $('dock-body').scrollTop = scroll;
  // 造船所では、選んだ船を港の前に浮かべて見せる
  $('dock').classList.toggle('hangar', tab === 'yard'); game.showShip(tab !== 'yard' ? null : yard === 'buy' ? offer(s, here)?.hull : yard === 'book' ? picked : S.shipBy(s, shipId)?.hull);
  // 開いた品の売り買いの欄が、画面の下に隠れないようにする
  if (tab === 'market' && row) { paintTrade(); if (!quiet) $('trade').scrollIntoView({ block: 'nearest' }); }
}

const VIEWS = {
  // ── 市場
  market(s, here) {
    const goods = Object.keys(GOODS).filter((g) => S.quote(s, here, g) || s.cargo[g]);
    return `<table class="market"><thead><tr><th>荷</th><th>積荷</th><th>値段</th><th>ほかの港の売り値</th></tr></thead><tbody>${goods.map((g) => {
      const q = S.quote(s, here, g), have = s.cargo[g] || 0, far = S.bestSale(s, g, here), rate = q ? q.buy / GOODS[g].base : 1, gain = q && far ? far.price - q.buy : 0;
      return `<tr data-do="row:${g}" class="${row === g ? 'open' : ''}" tabindex="0"><th>${GOODS[g].name}${GOODS[g].banned ? '<em>禁制</em>' : ''}</th><td>${have || ''}</td><td>${q ? `<b class="${rate < 0.8 ? 'cheap' : rate > 1.25 ? 'dear' : ''}">${q.buy}</b>${q.mood > 0.12 ? '<i class="up">高め</i>' : q.mood < -0.12 ? '<i class="down">安め</i>' : ''}` : '<small>扱わない</small>'}</td><td>${far ? `${SYSTEMS[far.place].name} ${far.price}${gain > 0 ? ` <span class="gain">+${gain}</span>` : ''}` : '<small>まだ知らない</small>'}</td></tr>${row === g && q ? '<tr class="trade"><td colspan="4" id="trade"></td></tr>' : ''}`;
    }).join('')}</tbody></table><p class="hint">荷に触れると、売り買いできる。一度にたくさん動かすほど、値段は不利になる。立ち寄った港の値段は、ここに残る。</p>`;
  },
  // ── 依頼
  jobs(s, here) {
    const rank = rankOf(s.guild), next = RANKS[rank + 1];
    const card = (job, mine) => `<li class="job"><div><b>${job.name}</b><span class="stars" aria-label="強さ${job.level}">${job.kind === 'deliver' ? '配達' : `強さ ${job.level}`}</span></div><p>${job.text}</p><p class="line"><span>${SYSTEMS[job.system].name}${job.kind === 'sweep' && mine ? ` ${job.done}/${job.want}` : ''}</span>${coin(job.pay)}<button type="button" data-do="${mine ? 'drop' : 'take'}:${job.id}">${mine ? 'やめる' : '受ける'}</button></p></li>`;
    return `<p class="rank">GUILD RANK <b>${RANKS[rank].name}</b>${next ? `<small>あと${next.points - s.guild}点で${next.name}</small>` : ''}</p>${s.jobs.length ? `<h3>${duo('ACTIVE', '受けている依頼')}</h3><ul class="list">${s.jobs.map((j) => card(j, true)).join('')}</ul>` : ''}<h3>${duo('BOARD', '掲示板')}</h3><ul class="list">${S.board(s, here).map((j) => card(j)).join('') || '<li class="empty">いまは依頼がない。しばらくすると、張りかえられる。</li>'}</ul>`;
  },
  // ── 造船所
  yard(s, here) {
    const ship = S.shipBy(s, shipId) || S.activeShip(s); shipId = ship.uid;
    const head = `<div class="ships">${s.ships.map((o) => `<button type="button" data-do="ship:${o.uid}"${o.uid === ship.uid ? ' aria-current="true"' : ''}>${emblem(HULLS[o.hull].maker)}<span>${o.name}<small>${o.uid === s.active ? '乗船中' : o.pilot ? PILOTS[o.pilot].name : '係留中'}</small></span></button>`).join('')}</div>`;
    const sub = `<div class="subtabs">${[['gear', 'GEAR', '装備'], ['tune', 'TUNE', '改造'], ['buy', 'SHIPS', '船を買う'], ['book', 'CATALOG', '図鑑']].map(([id, n, jp]) => `<button type="button" data-do="yard:${id}"${id === yard ? ' aria-current="true"' : ''}>${duo(n, jp)}</button>`).join('')}</div>`;
    if (yard === 'buy') return sub + showroom(s, here);
    if (yard === 'book') return sub + catalog(s);
    const st = S.shipStats(ship), fix = S.repairCost(ship), hull = HULLS[ship.hull], mine = ship.uid === s.active;
    const sheet = `<p class="maker-line" style="--tone:${MAKERS[hull.maker].color}">${emblem(hull.maker)}<b>${MAKERS[hull.maker].name}</b>${hull.en}${badge(hull.line)}${quirk(ship.quirk)}</p>${meters(st, st, ship.hp)}<p class="trait">${kind(hull.line)}<span><b>${LINES[hull.line].trait}</b>${LINES[hull.line].text}</span></p>
      <p class="line acts">${ship.hp < 0.995 ? `<button type="button" data-do="fix" ${s.money < fix ? 'disabled' : ''}>修理 ${coin(fix)}</button>` : ''}${mine ? '' : `<button type="button" class="main" data-do="board:${ship.uid}">この船に乗る</button><button type="button" data-do="swap:${ship.uid}">いまの船と装備を入れかえる</button><button type="button" data-do="sellship:${ship.uid}" ${ship.pilot ? 'disabled' : ''}>売る ${coin(S.shipResale(ship))}</button>`}</p>`;
    if (yard === 'tune') return `${sub}${head}${sheet}<ul class="list">${Object.entries(TUNING).map(([id, t]) => { const lv = ship.tune[id], cost = S.tunePrice(s, ship, id); return `<li class="line"><div><b>${t.en}</b><small>${t.effect} +${Math.round(t.step * 100)}%</small><span class="pips">${'<i class="on"></i>'.repeat(lv)}${'<i></i>'.repeat(5 - lv)}</span></div>${lv >= 5 ? '<span>仕上がり</span>' : `<button type="button" data-do="tune:${id}" ${s.money < cost ? 'disabled' : ''}>改造 ${coin(cost)}</button>`}</li>`; }).join('')}</ul>`;
    const now = ship.fit[slot], fits = (id) => gearOf(id).slot === slot, tier = (a, b) => gearOf(a.id || a).tier - gearOf(b.id || b).tier, stock = F.stockOf(s, here);
    const own = [...new Set(s.stash)].filter(fits).sort(tier), fresh = stock.gear.filter((o) => fits(o.id)).sort(tier), plain = F.standard(s, here).filter((id) => fits(id) && id !== now && !own.includes(id)).sort(tier);
    const buy = (act, price) => `<button type="button" data-do="${act}" ${s.money < price ? 'disabled' : ''}>買う ${coin(price)}</button>`;
    const block = (en, jp, rows) => (rows.length ? `<h3>${duo(en, jp)}</h3><ul class="list gear">${rows.join('')}</ul>` : '');
    return `${sub}${head}${sheet}<div class="slots">${Object.entries(SLOTS).map(([id, n]) => `<button type="button" data-do="slot:${id}"${id === slot ? ' aria-current="true"' : ''}><small>${n.en} ${n.name}</small>${ship.fit[id] ? gearName(ship.fit[id]) : '<em>空き</em>'}${stock.gear.some((o) => gearOf(o.id).slot === id) ? '<i aria-label="入荷あり"></i>' : ''}</button>`).join('')}</div>
      ${block('EQUIPPED', '装備中', now ? [gearRow(now, '<span class="on-now">装備中</span>')] : [])}
      ${block('STORAGE', '倉庫', own.map((id) => gearRow(id, `<span class="pair"><button type="button" data-do="sellgear:${id}">売る ${coin(S.resale(id))}</button><button type="button" data-do="fit:${id}">付ける${s.stash.filter((o) => o === id).length > 1 ? `（${s.stash.filter((o) => o === id).length}）` : ''}</button></span>`, now)))}
      ${block("TODAY'S STOCK", `きょうの入荷　あと<span id="restock">${wait(stock.left)}</span>で入れかわる`, fresh.map((o) => gearRow(o.id, buy(`lot:${o.lot}`, o.price), now)))}
      ${block('STANDARD', 'いつもある標準品', plain.map((id) => gearRow(id, buy(`fit:${id}`, GEAR[id].price), now)))}
      ${fresh.length ? '' : `<p class="hint">この枠の入荷品は、いまはない。あと${wait(stock.left)}で入れかわる。宇宙の SIGNAL からも見つかる。</p>`}`;
  },
  // ── 船団
  fleet(s) {
    const free = Object.keys(s.pilots).filter((id) => !S.shipOf(s, id)), others = s.ships.filter((o) => o.uid !== s.active);
    return `<p class="rank">WINGMEN <b>${S.wings(s).length}/${S.wingMax(s)}</b><small>船団の稼ぎ ${num(s.stats.fleet)}</small></p>
      ${others.length ? `<ul class="list">${others.map((o) => { const p = o.pilot && PILOTS[o.pilot], k = o.pilot && S.pilotSkill(s, o.pilot), job = o.job; return `<li class="mate">${p ? face(p.face) : '<span class="face none"></span>'}<div><b>${o.name}</b>${badge(HULLS[o.hull].line)}<small>火力${S.shipStats(o).dps}　船倉${S.shipStats(o).cargo}</small>
        <p class="line"><label>乗り手<select data-pilot="${o.uid}"><option value="">なし</option>${[o.pilot, ...free].filter(Boolean).map((id) => `<option value="${id}"${id === o.pilot ? ' selected' : ''}>${PILOTS[id].name}</option>`).join('')}</select></label><label>役目<select data-role="${o.uid}" ${p ? '' : 'disabled'}>${Object.entries(ROLES).map(([id, r]) => `<option value="${id}"${id === o.role ? ' selected' : ''}>${r.name}</option>`).join('')}</select></label></p>
        <p class="note">${!p ? '乗り手がいない' : job ? `${SYSTEMS[job.from].name}${job.mine ? 'の岩場' : ''} → ${SYSTEMS[job.to].name}　${GOODS[job.good].name}${job.n}個<progress max="${job.time}" value="${job.time - job.left}"></progress>` : `${ROLES[o.role].note}　戦い${k.fight.toFixed(1)} 商い${k.trade.toFixed(1)} 操船${k.fly.toFixed(1)}`}</p></div></li>`; }).join('')}</ul>` : '<p class="empty">自分の乗る船しかない。造船所で2隻目を買い、酒場で乗り手を雇うと、ここから役目を与えられる。</p>'}
      ${free.length ? `<p class="hint">船のない乗り手：${free.map((id) => PILOTS[id].name).join('、')}</p>` : ''}
      <h3>${duo('LOG', '知らせ')}</h3><ul class="log">${s.log.slice(0, 14).map((l) => `<li class="${l.kind}">${l.text}</li>`).join('') || '<li>まだ何もない。</li>'}</ul>`;
  },
  // ── 酒場
  bar(s, here) {
    const list = Object.entries(PILOTS).filter(([id, p]) => p.at === here && !s.pilots[id]), crew = Object.keys(s.pilots);
    const dots = (n) => `${'●'.repeat(n)}${'○'.repeat(5 - n)}`;
    return `<h3>${duo('FOR HIRE', '雇える乗り手')}</h3>${list.length ? `<ul class="list">${list.map(([id, p]) => `<li class="mate">${face(p.face)}<div><b>${p.name}</b><small>${p.from}</small><p>「${p.line}」</p><p class="specs">戦い ${dots(p.fight)}<br>商い ${dots(p.trade)}<br>操船 ${dots(p.fly)}</p><button type="button" data-do="hire:${id}" ${s.money < p.fee ? 'disabled' : ''}>雇う ${coin(p.fee)}</button></div></li>`).join('')}</ul>` : '<p class="empty">いまこの酒場に、手の空いた乗り手はいない。ほかの港もあたってみる。</p>'}
      ${broker(s, here)}
      ${crew.length ? `<h3>${duo('CREW', '仲間')}</h3><ul class="list">${crew.map((id) => { const p = PILOTS[id], k = S.pilotSkill(s, id), ship = S.shipOf(s, id); return `<li class="mate">${face(p.face)}<div><b>${p.name}</b><small>腕前 ${k.level}　${ship ? `${ship.name}・${ROLES[ship.role].name}` : '船がない'}</small></div></li>`; }).join('')}</ul>` : ''}
      <h3>${duo('RUMOR', '商売のうわさ')}</h3><p class="rumor">${rumor(s, here)}</p>`;
  },
  // ── クレイドル
  base(s, here) {
    const b = s.base, at = here === 'yuran', room = Math.round(S.homesFor(s)), raid = b.raid;
    return `${raid ? `<p class="raid">海賊の船団が近づいている。あと${Math.max(0, Math.ceil(raid.left))}秒。敵の勢い${raid.power.toFixed(1)}・こちらの守り${S.defence(s).toFixed(1)}<small>${at ? '出港すると迎え撃てる。' : '門をぬけて駆けつけることもできる。'}</small></p>` : ''}
      <dl class="figures"><div><dt>住人</dt><dd>${num(b.pop)}<small>/${num(room)}</small></dd></div><div><dt>収入（分）</dt><dd>${num(S.income(s) * 60)}</dd></div><div><dt>守り</dt><dd>${S.defence(s).toFixed(1)}</dd></div><div><dt>動力</dt><dd>${S.powerUsed(s)}<small>/${S.powerMax(s)}</small></dd></div></dl>
      ${!s.flags.arrived && s.story.ch >= 8 ? `<p class="note">箱舟の${num(ARK_PEOPLE)}人を迎えるには、居住区3段・農園3段がいる。</p>` : ''}
      <h3>STORAGE<small>資材庫　${at ? '積荷を下ろして使う' : '下ろすにはクレイドルへ行く。補給の船にまかせてもよい'}</small></h3>
      <ul class="store">${Object.keys(GOODS).filter((g) => b.store[g] || (at && s.cargo[g])).map((g) => `<li><span>${GOODS[g].name}</span><b>${Math.floor(b.store[g] || 0)}</b>${at && s.cargo[g] ? `<button type="button" data-do="store:${g}">＋${s.cargo[g]}</button>` : ''}${at && b.store[g] >= 1 ? `<button type="button" data-do="unstore:${g}" aria-label="${GOODS[g].name}を積む">積む</button>` : ''}</li>`).join('') || '<li class="empty">空っぽ</li>'}</ul>
      <p class="line"><label>補給の船に集めさせる<select data-goal><option value="">おまかせ</option>${Object.entries(MODULES).filter(([id]) => b.mods[id] < BASE.maxLevel).map(([id, m]) => `<option value="${id}"${b.goal === id ? ' selected' : ''}>${m.name}の資材</option>`).join('')}</select></label></p>
      <h3>${duo('MODULES', '区画')}</h3><ul class="list">${Object.entries(MODULES).map(([id, m]) => { const lv = b.mods[id], { cost, time } = S.moduleCost(s, id), why = S.buildBlock(s, id), now = b.build?.id === id; return `<li class="module"><div class="line"><div><b>${m.en}</b><small>${m.name}</small><span class="pips">${'<i class="on"></i>'.repeat(lv)}${'<i></i>'.repeat(5 - lv)}</span></div>${lv >= 5 ? '<span>完成</span>' : now ? `<progress max="${b.build.time}" value="${b.build.time - b.build.left}"></progress>` : `<button type="button" data-do="build:${id}" ${why ? 'disabled' : ''}>${why || '造る'}</button>`}</div><p><small>${m.effect}</small></p>${lv < 5 && !now ? `<p class="cost">${Object.entries(cost).map(([k, n]) => `<span class="${(k === 'money' ? s.money : b.store[k] || 0) < n ? 'short' : ''}">${k === 'money' ? coin(n) : `${GOODS[k].name}${Math.floor(b.store[k] || 0)}/${n}`}</span>`).join('')}<span>${time}秒</span></p>` : ''}</li>`; }).join('')}</ul>`;
  },
};
// 系統の札
const badge = (line) => `<span class="badge ${line}">${kind(line)}${LINES[line].en}</span>`;
const quirk = (id) => (id ? `<span class="quirk" title="${QUIRKS[id].note}">${QUIRKS[id].name}</span>` : '');
// 装備の名前。調整ちがいには、等級が付く
export const gearName = (id) => { const g = gearOf(id); return `${g.name}${g.grade ? ` ${GRADES[g.grade].name}` : ''}`; };
export const slotOf = (id) => gearOf(id).slot;
// 性能の棒。白い線が、くらべる相手（いまの船）の値
const METERS = [['hull', 'HULL', 2200], ['shield', 'SHIELD', 1400], ['speed', 'SPEED', 240], ['turn', 'TURN', 3.6], ['dps', 'FIRE', 2600], ['cargo', 'CARGO', 420]];
function meters(st, base, hp = 1) {
  const fit = (v, max) => Math.min(100, Math.sqrt(v / max) * 100);
  return `<dl class="meters">${METERS.map(([key, name, max]) => { const v = st[key], b = base[key], d = v - b, show = key === 'turn' ? v.toFixed(1) : num(v); return `<div><dt>${name}</dt><dd class="${Math.abs(d) < b * 0.02 ? '' : d > 0 ? 'up' : 'down'}"><i style="width:${fit(v * (key === 'hull' ? hp : 1), max)}%"></i>${st === base ? '' : `<u style="left:${fit(b, max)}%"></u>`}</dd><b>${key === 'hull' && hp < 0.995 ? `${num(v * hp)}/` : ''}${show}</b></div>`; }).join('')}</dl><p class="parts">砲${st.guns}門${st.turrets ? `　砲塔${st.turrets}` : ''}${st.missiles ? `　誘導弾${st.missiles}` : ''}${st.bays ? `　無人機${st.bays}` : ''}　加速${st.boost}秒</p>`;
}
// 装備の1行。いま付けているものとの差を、矢印で示す
// 同じ印が重なったときは「高出力×2」のようにまとめる
const count = (mods) => [...new Set(mods)].map((m) => { const n = mods.filter((o) => o === m).length; return n > 1 ? `${m}×${n}` : m; }).join('・');
export function gearRow(id, button = '', now = null) {
  const g = gearOf(id), o = now && gearOf(now), cell = (name, v, w, unit = '') => `<span>${name}<b class="${w === undefined || Math.abs(v - w) < 1e-6 ? '' : v > w ? 'gain' : 'loss'}">${Math.round(v * 10) / 10}${unit}</b></span>`, shot = (x) => Math.round(x.dmg * (x.pellets || 1) * x.rate), mult = (x) => Math.round(x.mult * 100);
  const facts = g.slot === 'gun' ? cell('火力', shot(g), o && shot(o)) + `<span>射程<b>${g.range ? (g.range > 1020 ? '長い' : '短い') : 'ふつう'}</b></span>` : g.slot === 'launcher' ? cell('威力', g.dmg, o?.dmg) + cell('積む数', g.count, o?.count) : g.slot === 'shield' ? cell('厚さ', g.power, o?.power) + cell('回復', g.regen, o?.regen) : g.slot === 'engine' ? cell('速さ', mult(g), o && mult(o), '%') + cell('加速', g.boost, o?.boost, '秒') : g.slot === 'plate' ? cell('船体', g.hull, o?.hull) : '';
  return `<li class="line" style="--tone:${MAKERS[g.by].color}"><div>${emblem(g.by)}<p><b>${g.name}</b><span class="tier">${'I'.repeat(g.tier).replace('IIIII', 'V').replace('IIII', 'IV')}</span>${g.unique ? '<span class="grade g4">UNIQUE</span>' : g.grade ? `<span class="grade g${g.grade}">${GRADES[g.grade].name}</span>` : ''}</p>${g.mods ? `<p class="mods">${count(g.mods)}</p>` : ''}${facts ? `<p class="facts">${facts}</p>` : ''}${g.note ? `<small>${g.note}</small>` : ''}</div>${button}</li>`;
}
// 船の1行（見つけた船を見せるとき）
export const shipRow = (ship) => { const h = HULLS[ship.hull], m = MAKERS[h.maker]; return `<li class="found-ship" style="--tone:${m.color}">${picture(ship.hull)}<div><p class="maker-line">${emblem(h.maker)}<b>${m.name}</b>${h.en}${badge(h.line)}</p><p>${h.note}</p>${ship.quirk ? `<p>${quirk(ship.quirk)}　${QUIRKS[ship.quirk].note}</p>` : ''}</div></li>`; };
// 出回りやすさを、星系ごと・造船所ごとの帯で示す
const shareBar = (place) => `<div class="share" role="img" aria-label="${Object.entries(SHARES[place]).map(([id, n]) => `${MAKERS[id].name} ${n}%`).join('、')}">${Object.entries(SHARES[place]).map(([id, n]) => `<span style="--tone:${MAKERS[id].color};flex:${n}">${emblem(id)}<b>${n > 30 ? MAKERS[id].name : ''}</b></span>`).join('')}</div>`;

// この港で、いま買える船。並ぶ船は、時間で入れかわる
const offer = (s, here) => { const { hulls } = F.stockOf(s, here); return hulls.find((o) => o.lot === lot) || hulls.find((o) => !s.ships.some((ship) => ship.hull === o.hull)) || hulls[0]; };
function showroom(s, here) {
  const { hulls, left } = F.stockOf(s, here), on = offer(s, here), mine = S.activeShip(s);
  const tags = (o) => `${o.used ? '<span class="quirk used">USED 中古</span>' : ''}${quirk(o.quirk)}`;
  const row = (o) => {
    const h = HULLS[o.hull], tone = `style="--tone:${MAKERS[h.maker].color}"`; if (o.lot !== on.lot) return `<li><button type="button" class="hull" ${tone} data-do="lotship:${o.lot}">${picture(o.hull)}<span><b>${h.en}</b><small>${emblem(h.maker)}${MAKERS[h.maker].name}</small><span>${badge(h.line)}${tags(o)}</span></span>${coin(o.price)}</button></li>`;
    const st = S.shipStats({ hull: o.hull, quirk: o.quirk, fit: mine.fit, tune: { body: 0, drive: 0, hold: 0 } }), block = S.hullBlock(s, o.hull), short = s.money < o.price;
    return `<li class="on" ${tone}><p class="maker-line">${emblem(h.maker)}<b>${MAKERS[h.maker].name}</b></p><p class="hull-head"><b>${h.en}</b><small>${h.name}</small>${badge(h.line)}${tags(o)}${coin(o.price)}</p><p>${h.note}${o.quirk ? `　${QUIRKS[o.quirk].note}。` : ''}</p><p class="trait">${kind(h.line)}<span><b>${LINES[h.line].trait}</b>${LINES[h.line].text}</span></p>${meters(st, S.shipStats(mine))}<p class="note">いまの装備をこの船に移したとき。白い線が${mine.name}の値。</p><button type="button" class="main wide" data-do="buyship:${o.lot}" ${short || block ? 'disabled' : ''}>${block || (short ? `あと ${num(o.price - s.money)}` : `買う ${coin(o.price)}`)}</button></li>`;
  };
  return `<h3>${duo('ON SALE', `いま並んでいる船　あと<span id="restock">${wait(left)}</span>で入れかわる`)}</h3>${shareBar(here)}<p class="hint">この星系で出回りやすい造船所の割合。よその社の船も、中古や掘り出し物としてまぎれこむ。</p><ul class="list hulls">${hulls.map(row).join('')}</ul>`;
}

// 図鑑。すべての船と、どこで出回りやすいか。一点ものの装備は、見つけるまで名前が伏せてある
function catalog(s) {
  const m = MAKERS[maker], list = Object.keys(HULLS).filter((id) => HULLS[id].maker === maker).sort((a, b) => HULLS[a].price - HULLS[b].price), mine = S.activeShip(s), have = (id) => s.ships.some((o) => o.hull === id);
  if (!picked || HULLS[picked].maker !== maker) picked = list[0];
  const tabs = `<div class="makers">${Object.entries(MAKERS).filter(([id]) => id !== 'arsenale' || s.base).map(([id, o]) => `<button type="button" data-do="maker:${id}" style="--tone:${o.color}"${id === maker ? ' aria-current="true"' : ''} aria-label="${o.name}">${emblem(id)}<small>${o.name}</small></button>`).join('')}</div>`;
  const where = F.placesOf(maker).filter((id) => s.open.includes(id)).map((id) => `<span class="${SHARES[id][maker] >= 50 ? 'much' : ''}">${SYSTEMS[id].en}<b>${SHARES[id][maker]}%</b></span>`).join('');
  const row = (id) => {
    const h = HULLS[id]; if (id !== picked) return `<li><button type="button" class="hull" data-do="look:${id}">${picture(id)}<span><b>${h.en}</b>${badge(h.line)}</span>${have(id) ? '<small>所有</small>' : ''}${coin(h.price)}</button></li>`;
    return `<li class="on"><p class="hull-head"><b>${h.en}</b><small>${h.name}</small>${badge(h.line)}${have(id) ? '<small>所有</small>' : ''}${coin(h.price)}</p><p>${h.note}</p><p class="trait">${kind(h.line)}<span><b>${LINES[h.line].trait}</b>${LINES[h.line].text}</span></p>${meters(S.shipStats({ hull: id, fit: mine.fit, tune: { body: 0, drive: 0, hold: 0 } }), S.shipStats(mine))}<p class="note">${h.yard ? 'CRADLE の SHIPYARD だけで造れる。' : '値段は、新しい船の目安。中古なら3割ほど安い。'}</p></li>`;
  };
  const relics = Object.keys(GEAR).filter((id) => GEAR[id].unique), got = s.relics || [];
  return `${tabs}<div class="maker-head" style="--tone:${m.color}">${emblem(maker)}<div><h3>${m.name}<small>${m.jp}　${m.roots}</small></h3><p>${m.line}</p><p class="where"><small>出回りやすい星系</small>${where}</p></div></div><ul class="list hulls">${list.map(row).join('')}</ul>
    <h3>${duo('UNIQUES', `一点もの　${got.length}/${relics.length}`)}</h3><p class="hint">店には並ばない。宇宙の SIGNAL か、BAR の情報屋の話をたどって見つける。</p><ul class="list gear">${relics.map((id) => (got.includes(id) ? gearRow(id, '<span class="on-now">発見ずみ</span>') : `<li class="line unknown" style="--tone:${MAKERS[GEAR[id].by].color}"><div>${emblem(GEAR[id].by)}<p><b>？？？</b></p><small>${MAKERS[GEAR[id].by].name} の ${SLOTS[GEAR[id].slot].en}</small></div></li>`)).join('')}</ul>`;
}

// 情報屋。船や一点ものの、ありかを売る
function broker(s, here) {
  const o = F.intel(s, here), leads = s.leads || [];
  return `<h3>${duo('INFORMANT', '情報屋')}</h3>${leads.length ? `<ul class="list">${leads.map((l) => `<li class="line"><div><b>${SYSTEMS[l.place].en}</b><small>${F.leadHint(l)}があるらしい</small></div></li>`).join('')}</ul>` : ''}${o ? `<p class="line"><span class="rumor">「いい船か、いい装備の、ありかを知ってる」</span><button type="button" data-do="intel" ${s.money < o.price ? 'disabled' : ''}>話を買う ${coin(o.price)}</button></p>` : `<p class="rumor">${leads.length >= 3 ? '「まず、前の話をたしかめてきな」' : '「きょうは、もう話すことはないね」'}</p>`}`;
}

// 酒場のうわさ：まだ知らない商売の種を、ひとつ教える
function rumor(s, here) {
  const list = [];
  for (const from of s.open) for (const to of s.open) if (from !== to && MARKETS[from] && MARKETS[to]) for (const g of Object.keys(MARKETS[from])) if (MARKETS[to][g] && !GOODS[g].banned) { const a = S.quote(s, from, g).buy, b = S.quote(s, to, g).sell; if (b > a * 1.9) list.push(`${SYSTEMS[from].name}の${GOODS[g].name}は、いま${a}。${SYSTEMS[to].name}なら${b}で売れる、という話だ。`); }
  if (!list.length) return '「静かな夜だね。こういう夜は、よくない」';
  return list[(Math.floor(s.clock / 90) + here.length) % list.length];
}

function paintTrade() {
  const { s } = game, here = s.place.system, box = $('trade'); if (!box) return;
  const have = s.cargo[row] || 0, room = S.cargoRoom(s);
  let can = Math.min(room, Math.floor(s.money / S.quote(s, here, row).buy)); while (can > 0 && S.bill(s, here, row, can) > s.money) can -= 1;
  const top = Math.max(1, can, have); amount = Math.min(Math.max(1, amount), top);
  if (!$('amount')) box.innerHTML = '<div class="step"><button type="button" data-do="less" aria-label="減らす">−</button><input type="range" id="amount" min="1" aria-label="個数"><button type="button" data-do="more" aria-label="増やす">＋</button><output id="count"></output></div><div class="deal"><button type="button" data-do="buy" id="do-buy"></button><button type="button" data-do="sell" id="do-sell"></button></div>';
  const input = $('amount'); input.max = top; input.value = amount; $('count').textContent = `${amount}個`;
  const nb = Math.min(amount, can), ns = Math.min(amount, have);
  $('do-buy').innerHTML = can ? `${nb}個買う ${coin(S.bill(s, here, row, nb))}` : room ? 'お金が足りない' : '船倉がいっぱい'; $('do-buy').disabled = !can;
  const paid = have ? ((s.paid?.[row] || 0) / have) * ns : 0, get = ns ? S.bill(s, here, row, ns, true) : 0;
  $('do-sell').innerHTML = ns ? `${ns}個売る ${coin(get)}<small class="${get >= paid ? 'gain' : 'loss'}">${get >= paid ? '+' : '−'}${num(Math.abs(get - paid))}</small>` : '積んでいない'; $('do-sell').disabled = !ns;
}

const ACTIONS = {
  tab: (id) => { tab = id; row = null; $('dock-body').scrollTop = 0; $('dock-body').dataset.tab = ''; },
  row: (id) => { row = row === id ? null : id; const have = game.s.cargo[id] || 0; amount = have || Math.max(1, S.cargoRoom(game.s)); if (row && !S.quote(game.s, game.s.place.system, id)) row = null; },
  less: () => { amount -= 1; paintTrade(); return 'keep'; }, more: () => { amount += 1; paintTrade(); return 'keep'; },
  buy: () => { const { s } = game, here = s.place.system; let n = amount; while (n > 0 && (S.bill(s, here, row, n) > s.money || n > S.cargoRoom(s))) n -= 1; if (S.buyGoods(s, here, row, n)) cue('loot'); amount = s.cargo[row] || 1; },
  sell: () => { const { s } = game, r = S.sellGoods(s, s.place.system, row, Math.min(amount, s.cargo[row] || 0)); if (r) { cue('coin'); game.toast(`${GOODS[row].name}を売った。利益 ${r.profit >= 0 ? '+' : '−'}${num(Math.abs(r.profit))}`, r.profit >= 0 ? 'good' : 'bad'); } },
  take: (id) => { const why = S.acceptJob(game.s, game.s.place.system, +id); if (why) game.toast(why, 'bad'); else cue('ring'); },
  drop: (id) => S.dropJob(game.s, +id),
  yard: (id) => { yard = id; $('dock-body').scrollTop = 0; }, maker: (id) => { maker = id; picked = null; }, look: (id) => { picked = id; }, lotship: (id) => { lot = id; },
  lot: (id) => { const { s } = game, gear = F.buyLot(s, s.place.system, id); if (!gear) return; if (S.fitGear(s, S.shipBy(s, shipId), gear)) { cue('loot'); game.toast(`${gearName(gear)}を付けた`); } else game.toast('積荷があふれるので付けられない。倉庫に入れた', 'bad'); },
  intel: () => { const { s } = game, lead = F.buyIntel(s, s.place.system); if (lead) { cue('ring'); game.toast(`「${SYSTEMS[lead.place].name}の宙域だ。${F.leadHint(lead)}がある。見張りに気をつけな」`, 'good'); } },
  swap: (id) => { const ship = S.shipBy(game.s, +id); if (S.swapFit(game.s, ship)) { cue('loot'); game.toast(`${ship.name}と装備を入れかえた`); } else game.toast('積荷があふれるので、替えられない', 'bad'); }, ship: (id) => { shipId = +id; }, slot: (id) => { slot = id; },
  fix: () => { const ship = S.shipBy(game.s, shipId), cost = S.repairCost(ship); if (game.s.money >= cost) { game.s.money -= cost; ship.hp = 1; cue('loot'); } },
  board: (id) => { if (S.boardShip(game.s, S.shipBy(game.s, +id))) { cue('ring'); game.toast(`${S.activeShip(game.s).name}に乗りかえた`); } else game.toast('積荷が入りきらない。先に売るか、下ろす', 'bad'); },
  sellship: (id) => { if (S.sellShip(game.s, S.shipBy(game.s, +id))) { shipId = game.s.active; cue('coin'); } },
  buyship: (id) => { const ship = F.buyHull(game.s, game.s.place.system, id); if (ship) { shipId = ship.uid; yard = 'gear'; $('dock-body').scrollTop = 0; cue('ring'); game.toast(`${ship.name}を買った。乗りかえるか、船団で乗り手を乗せる`, 'good'); } },
  tune: (id) => { if (S.tuneShip(game.s, S.shipBy(game.s, shipId), id)) cue('ring'); },
  fit: (id) => { if (S.fitGear(game.s, S.shipBy(game.s, shipId), id)) cue('loot'); else game.toast('積荷があふれるので、替えられない', 'bad'); },
  sellgear: (id) => { if (S.sellGear(game.s, id)) cue('coin'); },
  hire: (id) => { if (S.hire(game.s, id)) { cue('ring'); game.toast(`${PILOTS[id].name}「${PILOTS[id].join}」`, 'good'); } },
  store: (g) => { const put = S.storeIn(game.s, g, game.s.cargo[g] || 0); S.takeCargo(game.s, g, put); cue('loot'); if (!put) game.toast('資材庫がいっぱい', 'bad'); },
  unstore: (g) => { const n = S.addCargo(game.s, g, Math.floor(game.s.base.store[g])); game.s.base.store[g] -= n; if (n) cue('loot'); else game.toast('船倉がいっぱい', 'bad'); },
  build: (id) => { if (S.startBuild(game.s, id)) { cue('ring'); game.toast(`${MODULES[id].name}の工事をはじめた`, 'good'); } },
  story: () => { game.talkHere(); return 'keep'; }, map: () => { game.openMap(); return 'keep'; }, menu: () => { game.openMenu(); return 'keep'; }, leave: () => { game.leave(); return 'keep'; },
};
function onClick(e) {
  const hit = e.target.closest('[data-do]'); if (!hit || hit.disabled) return;
  const [name, arg] = hit.dataset.do.split(':'); cue('press');
  if (ACTIONS[name]?.(arg) === 'keep') return;
  game.save(); if (isOpen()) render();
}

// ─────────────────────────────── 星図

export function mapHtml(g, docked) {
  const { s } = g, here = s.place.system, goal = g.goal(), at = chosen && s.open.includes(chosen) ? chosen : goal?.system || here; chosen = at;
  const seen = Object.entries(SYSTEMS).filter(([id]) => s.open.includes(id)), lines = [];
  for (const [id, sys] of seen) for (const next of sys.links) if (id < next && s.open.includes(next)) lines.push(`<line x1="${sys.map[0]}" y1="${sys.map[1]}" x2="${SYSTEMS[next].map[0]}" y2="${SYSTEMS[next].map[1]}"/>`);
  const info = SYSTEMS[at], far = hops(here, at), cost = far * TRADE.fuel, jobs = s.jobs.filter((j) => j.system === at);
  const prices = Object.entries(s.seen[at] || {}).filter(([k]) => MARKETS[at][k] < 0.8 || MARKETS[at][k] > 1.3);
  return `<div class="map-wrap"><svg viewBox="0 0 100 100" role="img" aria-label="辺境の星図"><g class="lanes">${lines.join('')}</g>${s.flags.dark ? '' : '<g class="amane"><path d="M8 10h12M14 4v12"/><text x="14" y="22">AUREA</text></g>'}${seen.map(([id, sys]) => `<g class="star${id === here ? ' here' : ''}${id === at ? ' picked' : ''}" data-star="${id}" tabindex="0" role="button" aria-label="${sys.name}"><circle class="touch" cx="${sys.map[0]}" cy="${sys.map[1]}" r="9"/><circle cx="${sys.map[0]}" cy="${sys.map[1]}" r="${id === here ? 2.6 : 2}"/>${goal?.system === id ? `<path class="flag" d="M${sys.map[0]} ${sys.map[1] - 9}l3 3l-3 3l-3-3z"/>` : ''}${s.jobs.some((j) => j.system === id) ? `<circle class="job" cx="${sys.map[0] + 5}" cy="${sys.map[1] - 3}" r="1.3"/>` : ''}<text x="${sys.map[0]}" y="${sys.map[1] + (id === here ? 12 : 8)}">${sys.en}</text></g>`).join('')}</svg>
    <div class="map-info"><h3>${info.en}<small>${info.name}${info.station.name.includes(info.name) ? '' : `　${info.station.name}`}</small></h3><p>${info.line}</p><p class="note">危険度 ${info.level}　海賊 ${info.pirates > 0.7 ? '多い' : info.pirates > 0.3 ? 'いる' : '少ない'}　臨検 ${info.law > 0.5 ? 'ある' : info.law ? 'まれ' : 'ない'}</p>${goal?.system === at ? `<p class="tag">物語　${goal.text}</p>` : ''}${jobs.map((j) => `<p class="tag">依頼　${j.name}</p>`).join('')}${(s.leads || []).filter((l) => l.place === at).map((l) => `<p class="tag lead">情報　${F.leadHint(l)}</p>`).join('')}<div class="share-box"><small>出回りやすい造船所</small>${shareBar(at)}</div>${prices.length ? `<p class="note">${prices.map(([k, n]) => `${GOODS[k].name}${n}`).join('　')}</p>` : ''}
    <button type="button" class="main" data-jump="${at}" ${at === here ? 'disabled' : ''}>${at === here ? '現在地' : `${docked ? '出港して、' : ''}跳躍する ${s.money < cost ? '（燃料代はつけ）' : coin(cost)}`}</button></div></div>`;
}
export const pickStar = (id) => { chosen = id; };
export const clearPick = () => { chosen = null; };
