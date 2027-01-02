// 残光航路：港の画面（市場・依頼・造船所・船団・酒場・揺籃）と、星図。
import { SYSTEMS, GOODS, MARKETS, HULLS, TUNING, SLOTS, GEAR, PILOTS, ROLES, MODULES, BASE, RANKS, ARK_PEOPLE, TRADE, rankOf, hops } from './data.js';
import * as S from './state.js';
import { picture } from './gallery.js';
import { face } from './faces.js';
import { cue } from './audio.js';

const $ = (id) => document.getElementById(id);
const num = (n) => Math.round(n).toLocaleString('ja-JP');
const coin = (n) => `<span class="coin">${num(n)}</span>`;
let game, tab = 'market', row = null, amount = 1, yard = 'gear', shipId = null, slot = 'gun', chosen = null;

export function setup(g) {
  game = g;
  $('dock').addEventListener('click', onClick);
  $('dock').addEventListener('input', (e) => { if (e.target.id === 'amount') { amount = +e.target.value; paintTrade(); } });
  $('dock').addEventListener('change', (e) => { const { role, pilot, goal } = e.target.dataset; if (role) { const why = S.setRole(game.s, S.shipBy(game.s, +role), e.target.value); if (why) game.toast(why, 'bad'); } else if (pilot) S.assign(game.s, S.shipBy(game.s, +pilot), e.target.value); else if (goal !== undefined) game.s.base.goal = e.target.value || null; else return; cue('press'); game.save(); render(); });
}
export function open(first = null) { tab = first || (MARKETS[game.s.place.system] ? 'market' : 'jobs'); row = null; shipId = game.s.active; $('dock').hidden = false; render(); }
export const close = () => { $('dock').hidden = true; };
export const isOpen = () => !$('dock').hidden;

const TABS = () => { const { s } = game, here = s.place.system; return [['market', '市場', MARKETS[here]], ['jobs', '依頼', here !== 'mimi'], ['yard', '造船所', here !== 'mimi'], ['fleet', '船団', true], ['bar', '酒場', here !== 'mimi' && here !== 'yuran'], ['base', '揺籃', s.base]].filter((t) => t[2]); };

let timer = 0;
// 港にいるあいだも時間は進むので、ときどき描きなおす（入力のとちゅうは待つ）
export function refresh(dt) { timer -= dt; if (timer > 0 || !isOpen() || document.activeElement?.matches?.('#dock select, #amount')) return; timer = 1; $('purse').textContent = num(game.s.money); if (tab === 'base' || tab === 'fleet') render(true); }

export function render(quiet = false) {
  const { s } = game, here = s.place.system, tabs = TABS();
  if (!tabs.some((t) => t[0] === tab)) tab = tabs[0][0];
  const body = $('dock-body'), scroll = quiet || body?.dataset.tab === tab ? body?.scrollTop || 0 : 0, ship = S.activeShip(s), stats = S.shipStats(ship), goal = game.goal();
  $('dock').innerHTML = `<header><div><small>${SYSTEMS[here].name}</small><h2>${SYSTEMS[here].station.name}</h2></div><p class="purse"><span id="purse">${num(s.money)}</span><small>積荷 ${S.cargoUsed(s)}/${stats.cargo}</small></p></header>
    ${goal ? `<button type="button" class="goal${goal.here ? ' here' : ''}" data-do="${goal.here ? 'story' : 'map'}"><small>第${goal.no}章 ${goal.title}</small>${goal.text}</button>` : ''}
    <nav>${tabs.map(([id, name]) => `<button type="button" data-do="tab:${id}"${id === tab ? ' aria-current="true"' : ''}>${name}${id === 'base' && s.base?.raid ? '<i></i>' : ''}</button>`).join('')}</nav>
    <div id="dock-body" data-tab="${tab}">${VIEWS[tab](s, here, ship, stats)}</div>
    <footer><button type="button" data-do="map">星図</button><button type="button" data-do="menu">設定</button><button type="button" class="main" data-do="leave">出港</button></footer>`;
  $('dock-body').scrollTop = scroll;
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
    return `<p class="rank">組合の格 <b>${RANKS[rank].name}</b>${next ? `<small>あと${next.points - s.guild}点で${next.name}</small>` : ''}</p>${s.jobs.length ? `<h3>受けている依頼</h3><ul class="list">${s.jobs.map((j) => card(j, true)).join('')}</ul>` : ''}<h3>掲示板</h3><ul class="list">${S.board(s, here).map((j) => card(j)).join('') || '<li class="empty">いまは依頼がない。しばらくすると、張りかえられる。</li>'}</ul>`;
  },
  // ── 造船所
  yard(s, here) {
    const ship = S.shipBy(s, shipId) || S.activeShip(s); shipId = ship.uid;
    const head = `<div class="ships">${s.ships.map((o) => `<button type="button" data-do="ship:${o.uid}"${o.uid === ship.uid ? ' aria-current="true"' : ''}>${o.name}${o.uid === s.active ? '<small>乗船中</small>' : o.pilot ? `<small>${PILOTS[o.pilot].name}</small>` : ''}</button>`).join('')}</div>`;
    const st = S.shipStats(ship), fix = S.repairCost(ship);
    const sheet = `<div class="sheet-top">${picture(ship.hull)}<dl><dt>船体</dt><dd>${Math.round(st.hull * ship.hp)}/${st.hull}</dd><dt>防壁</dt><dd>${st.shield}</dd><dt>速さ</dt><dd>${Math.round(st.speed)}</dd><dt>旋回</dt><dd>${st.turn.toFixed(2)}</dd><dt>火力</dt><dd>${st.dps}</dd><dt>船倉</dt><dd>${st.cargo}</dd></dl></div>
      <p class="line">${ship.hp < 0.995 ? `<button type="button" data-do="fix" ${s.money < fix ? 'disabled' : ''}>修理 ${coin(fix)}</button>` : ''}${ship.uid !== s.active ? `<button type="button" data-do="board:${ship.uid}">この船に乗る</button><button type="button" data-do="sellship:${ship.uid}" ${ship.pilot ? 'disabled' : ''}>売る ${coin(S.shipResale(ship))}</button>` : ''}</p>`;
    const sub = `<div class="subtabs">${[['gear', '装備'], ['tune', '改造'], ['buy', '船を買う']].map(([id, n]) => `<button type="button" data-do="yard:${id}"${id === yard ? ' aria-current="true"' : ''}>${n}</button>`).join('')}</div>`;
    if (yard === 'buy') return `${sub}<ul class="list hulls">${S.shopHulls(s, here).map((id) => { const h = HULLS[id]; return `<li>${picture(id)}<div><b>${h.name}</b><small>${h.kind}</small><p>${h.line}</p><p class="specs">船体${h.hull} 速さ${h.speed} 旋回${h.turn} 砲${h.guns} 船倉${h.cargo}${h.turrets ? ` 砲塔${h.turrets}` : ''}</p><button type="button" data-do="buyship:${id}" ${s.money < h.price ? 'disabled' : ''}>買う ${coin(h.price)}</button></div></li>`; }).join('')}</ul>`;
    if (yard === 'tune') return `${sub}${head}${sheet}<ul class="list">${Object.entries(TUNING).map(([id, t]) => { const lv = ship.tune[id], cost = S.tunePrice(s, ship, id); return `<li class="line"><div><b>${t.name}</b><small>${t.effect} +${Math.round(t.step * 100)}%</small><span class="pips">${'<i class="on"></i>'.repeat(lv)}${'<i></i>'.repeat(5 - lv)}</span></div>${lv >= 5 ? '<span>仕上がり</span>' : `<button type="button" data-do="tune:${id}" ${s.money < cost ? 'disabled' : ''}>改造 ${coin(cost)}</button>`}</li>`; }).join('')}</ul>`;
    const describe = (id) => { const g = GEAR[id]; return g.slot === 'gun' ? `威力${g.dmg} 連射${g.rate}　${g.note}` : g.slot === 'launcher' ? `威力${g.dmg} ${g.count}発　${g.note}` : g.slot === 'shield' ? `防壁${g.power} 回復${g.regen}` : g.slot === 'engine' ? `速さ×${g.mult} 加速${g.boost}秒` : g.slot === 'plate' ? `船体+${g.hull}` : g.note; };
    const shop = [...new Set([...s.stash, ...S.shopGear(s, here)])].filter((id) => GEAR[id].slot === slot && id !== ship.fit[slot]).sort((a, b) => GEAR[a].tier - GEAR[b].tier);
    return `${sub}${head}${sheet}<div class="slots">${Object.entries(SLOTS).map(([id, n]) => `<button type="button" data-do="slot:${id}"${id === slot ? ' aria-current="true"' : ''}><small>${n}</small>${ship.fit[id] ? GEAR[ship.fit[id]].name : '空き'}</button>`).join('')}</div>
      ${ship.fit[slot] ? `<p class="now">いま：${GEAR[ship.fit[slot]].name}　${describe(ship.fit[slot])}</p>` : ''}
      <ul class="list">${shop.map((id) => { const own = s.stash.filter((o) => o === id).length; return `<li class="line"><div><b>${GEAR[id].name}</b><small>${describe(id)}</small></div><span class="pair">${own ? `<button type="button" data-do="sellgear:${id}">売る ${coin(S.resale(id))}</button>` : ''}<button type="button" data-do="fit:${id}" ${!own && s.money < GEAR[id].price ? 'disabled' : ''}>${own ? `付ける（倉庫${own}）` : `買う ${coin(GEAR[id].price)}`}</button></span></li>`; }).join('') || '<li class="empty">この港には、替えられる装備がない。</li>'}</ul>${here !== 'ordona' && here !== 'yuran' ? '<p class="hint">三型はクロセ、四型は総督府、五型は揺籃の研究所で手に入る。</p>' : ''}`;
  },
  // ── 船団
  fleet(s) {
    const free = Object.keys(s.pilots).filter((id) => !S.shipOf(s, id)), others = s.ships.filter((o) => o.uid !== s.active);
    return `<p class="rank">僚機 <b>${S.wings(s).length}/${S.wingMax(s)}</b><small>船団の稼ぎ ${num(s.stats.fleet)}</small></p>
      ${others.length ? `<ul class="list">${others.map((o) => { const p = o.pilot && PILOTS[o.pilot], k = o.pilot && S.pilotSkill(s, o.pilot), job = o.job; return `<li class="mate">${p ? face(p.face) : '<span class="face none"></span>'}<div><b>${o.name}</b><small>${HULLS[o.hull].kind}　火力${S.shipStats(o).dps}　船倉${S.shipStats(o).cargo}</small>
        <p class="line"><label>乗り手<select data-pilot="${o.uid}"><option value="">なし</option>${[o.pilot, ...free].filter(Boolean).map((id) => `<option value="${id}"${id === o.pilot ? ' selected' : ''}>${PILOTS[id].name}</option>`).join('')}</select></label><label>役目<select data-role="${o.uid}" ${p ? '' : 'disabled'}>${Object.entries(ROLES).map(([id, r]) => `<option value="${id}"${id === o.role ? ' selected' : ''}>${r.name}</option>`).join('')}</select></label></p>
        <p class="note">${!p ? '乗り手がいない' : job ? `${SYSTEMS[job.from].name} → ${SYSTEMS[job.to].name}　${GOODS[job.good].name}${job.n}個<progress max="${job.time}" value="${job.time - job.left}"></progress>` : `${ROLES[o.role].note}　戦い${k.fight.toFixed(1)} 商い${k.trade.toFixed(1)} 操船${k.fly.toFixed(1)}`}</p></div></li>`; }).join('')}</ul>` : '<p class="empty">自分の乗る船しかない。造船所で2隻目を買い、酒場で乗り手を雇うと、ここから役目を与えられる。</p>'}
      ${free.length ? `<p class="hint">船のない乗り手：${free.map((id) => PILOTS[id].name).join('、')}</p>` : ''}
      <h3>知らせ</h3><ul class="log">${s.log.slice(0, 14).map((l) => `<li class="${l.kind}">${l.text}</li>`).join('') || '<li>まだ何もない。</li>'}</ul>`;
  },
  // ── 酒場
  bar(s, here) {
    const list = Object.entries(PILOTS).filter(([id, p]) => p.at === here && !s.pilots[id]), crew = Object.keys(s.pilots);
    const dots = (n) => `${'●'.repeat(n)}${'○'.repeat(5 - n)}`;
    return `${list.length ? `<ul class="list">${list.map(([id, p]) => `<li class="mate">${face(p.face)}<div><b>${p.name}</b><small>${p.from}</small><p>「${p.line}」</p><p class="specs">戦い ${dots(p.fight)}<br>商い ${dots(p.trade)}<br>操船 ${dots(p.fly)}</p><button type="button" data-do="hire:${id}" ${s.money < p.fee ? 'disabled' : ''}>雇う ${coin(p.fee)}</button></div></li>`).join('')}</ul>` : '<p class="empty">いまこの酒場に、手の空いた乗り手はいない。ほかの港もあたってみる。</p>'}
      ${crew.length ? `<h3>仲間</h3><ul class="list">${crew.map((id) => { const p = PILOTS[id], k = S.pilotSkill(s, id), ship = S.shipOf(s, id); return `<li class="mate">${face(p.face)}<div><b>${p.name}</b><small>腕前 ${k.level}　${ship ? `${ship.name}・${ROLES[ship.role].name}` : '船がない'}</small></div></li>`; }).join('')}</ul>` : ''}
      <h3>うわさ</h3><p class="rumor">${rumor(s, here)}</p>`;
  },
  // ── 揺籃
  base(s, here) {
    const b = s.base, at = here === 'yuran', room = Math.round(S.homesFor(s)), raid = b.raid;
    return `${raid ? `<p class="raid">海賊の船団が近づいている。あと${Math.max(0, Math.ceil(raid.left))}秒。敵の勢い${raid.power.toFixed(1)}・こちらの守り${S.defence(s).toFixed(1)}<small>${at ? '出港すると迎え撃てる。' : '門をぬけて駆けつけることもできる。'}</small></p>` : ''}
      <dl class="figures"><div><dt>住人</dt><dd>${num(b.pop)}<small>/${num(room)}</small></dd></div><div><dt>収入（分）</dt><dd>${num(S.income(s) * 60)}</dd></div><div><dt>守り</dt><dd>${S.defence(s).toFixed(1)}</dd></div><div><dt>動力</dt><dd>${S.powerUsed(s)}<small>/${S.powerMax(s)}</small></dd></div></dl>
      ${!s.flags.arrived && s.story.ch >= 8 ? `<p class="note">箱舟の${num(ARK_PEOPLE)}人を迎えるには、居住区3段・農園3段がいる。</p>` : ''}
      <h3>資材庫<small>${at ? '積荷を下ろして使う' : '下ろすには揺籃へ行く。補給の船にまかせてもよい'}</small></h3>
      <ul class="store">${Object.keys(GOODS).filter((g) => b.store[g] || (at && s.cargo[g])).map((g) => `<li><span>${GOODS[g].name}</span><b>${Math.floor(b.store[g] || 0)}</b>${at && s.cargo[g] ? `<button type="button" data-do="store:${g}">＋${s.cargo[g]}</button>` : ''}${at && b.store[g] >= 1 ? `<button type="button" data-do="unstore:${g}" aria-label="${GOODS[g].name}を積む">積む</button>` : ''}</li>`).join('') || '<li class="empty">空っぽ</li>'}</ul>
      <p class="line"><label>補給の船に集めさせる<select data-goal><option value="">おまかせ</option>${Object.entries(MODULES).filter(([id]) => b.mods[id] < BASE.maxLevel).map(([id, m]) => `<option value="${id}"${b.goal === id ? ' selected' : ''}>${m.name}の資材</option>`).join('')}</select></label></p>
      <h3>区画</h3><ul class="list">${Object.entries(MODULES).map(([id, m]) => { const lv = b.mods[id], { cost, time } = S.moduleCost(s, id), why = S.buildBlock(s, id), now = b.build?.id === id; return `<li class="module"><div class="line"><div><b>${m.name}</b><span class="pips">${'<i class="on"></i>'.repeat(lv)}${'<i></i>'.repeat(5 - lv)}</span></div>${lv >= 5 ? '<span>完成</span>' : now ? `<progress max="${b.build.time}" value="${b.build.time - b.build.left}"></progress>` : `<button type="button" data-do="build:${id}" ${why ? 'disabled' : ''}>${why || '造る'}</button>`}</div><p><small>${m.effect}</small></p>${lv < 5 && !now ? `<p class="cost">${Object.entries(cost).map(([k, n]) => `<span class="${(k === 'money' ? s.money : b.store[k] || 0) < n ? 'short' : ''}">${k === 'money' ? coin(n) : `${GOODS[k].name}${Math.floor(b.store[k] || 0)}/${n}`}</span>`).join('')}<span>${time}秒</span></p>` : ''}</li>`; }).join('')}</ul>`;
  },
};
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
  yard: (id) => { yard = id; }, ship: (id) => { shipId = +id; }, slot: (id) => { slot = id; },
  fix: () => { const ship = S.shipBy(game.s, shipId), cost = S.repairCost(ship); if (game.s.money >= cost) { game.s.money -= cost; ship.hp = 1; cue('loot'); } },
  board: (id) => { if (S.boardShip(game.s, S.shipBy(game.s, +id))) { cue('ring'); game.toast(`${S.activeShip(game.s).name}に乗りかえた`); } else game.toast('積荷が入りきらない。先に売るか、下ろす', 'bad'); },
  sellship: (id) => { if (S.sellShip(game.s, S.shipBy(game.s, +id))) { shipId = game.s.active; cue('coin'); } },
  buyship: (id) => { const ship = S.buyShip(game.s, id); if (ship) { shipId = ship.uid; yard = 'gear'; cue('ring'); game.toast(`${ship.name}を買った。乗りかえるか、船団で乗り手を乗せる`, 'good'); } },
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
  return `<h2>星図</h2><div class="map-wrap"><svg viewBox="0 0 100 100" role="img" aria-label="辺境の星図"><g class="lanes">${lines.join('')}</g>${s.flags.dark ? '' : '<g class="amane"><path d="M8 10h12M14 4v12"/><text x="14" y="22">帝星アマネ</text></g>'}${seen.map(([id, sys]) => `<g class="star${id === here ? ' here' : ''}${id === at ? ' picked' : ''}" data-star="${id}" tabindex="0" role="button" aria-label="${sys.name}"><circle class="touch" cx="${sys.map[0]}" cy="${sys.map[1]}" r="9"/><circle cx="${sys.map[0]}" cy="${sys.map[1]}" r="${id === here ? 2.6 : 2}"/>${goal?.system === id ? `<path class="flag" d="M${sys.map[0]} ${sys.map[1] - 9}l3 3l-3 3l-3-3z"/>` : ''}${s.jobs.some((j) => j.system === id) ? `<circle class="job" cx="${sys.map[0] + 5}" cy="${sys.map[1] - 3}" r="1.3"/>` : ''}<text x="${sys.map[0]}" y="${sys.map[1] + (id === here ? 12 : 8)}">${sys.name}</text></g>`).join('')}</svg>
    <div class="map-info"><h3>${info.name}<small>${info.station.name}</small></h3><p>${info.line}</p><p class="note">危険度 ${info.level}　海賊 ${info.pirates > 0.7 ? '多い' : info.pirates > 0.3 ? 'いる' : '少ない'}　臨検 ${info.law > 0.5 ? 'ある' : info.law ? 'まれ' : 'ない'}</p>${goal?.system === at ? `<p class="tag">物語　${goal.text}</p>` : ''}${jobs.map((j) => `<p class="tag">依頼　${j.name}</p>`).join('')}${prices.length ? `<p class="note">${prices.map(([k, n]) => `${GOODS[k].name}${n}`).join('　')}</p>` : ''}
    <button type="button" class="main" data-jump="${at}" ${at === here ? 'disabled' : ''}>${at === here ? '現在地' : `${docked ? '出港して、' : ''}跳躍する ${s.money < cost ? '（燃料代はつけ）' : coin(cost)}`}</button></div></div>`;
}
export const pickStar = (id) => { chosen = id; };
export const clearPick = () => { chosen = null; };
