'use strict';

/* のっとり鉄道：画面と操作。ルールは engine.js にある */
{
  const $ = (id) => document.getElementById(id);
  const TEAMS = [
    { name: '赤線', color: '#d7263d', mark: '●' },
    { name: '青線', color: '#1668c4', mark: '▲' },
    { name: '緑線', color: '#16803f', mark: '■' },
    { name: '紫線', color: '#7a3aa8', mark: '◆' },
  ];
  const KINDS = { human: '人', easy: 'CPU よわい', hard: 'CPU つよい' };
  // 特殊マス。text は空きマスの文字、stay は駅が建ったあとも効きめが残るもの
  const SPECIAL = {
    center: { name: '都心', text: '×2', note: '点が2倍', stay: true },
    onsen: { name: '温泉', text: '＋5', note: '数字が5ふえる' },
    castle: { name: '城下', text: '守', note: '乗っ取られない', stay: true },
    express: { name: '特急', text: '特急', note: '2マス先まで届く' },
  };
  const SAVE = 'nottori-v1';
  const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  // 保存（電車を降りても続きから遊べる）。使えない環境では何もしない
  const load = () => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } };
  const save = () => { try { localStorage.setItem(SAVE, JSON.stringify({ setup, game })); } catch { /* 保存なしで続ける */ } };

  const saved = load();
  const setup = saved.setup || {
    count: 2, size: 'short', gfx: '3d',
    seats: TEAMS.map((t) => ({ name: t.name, kind: 'human' })),
  };
  setup.gfx ||= '3d';
  let game = saved.game || null;
  let history = [];
  let card = 0;       // 選んでいる手札
  let target = -1;    // 予告を出しているマス
  let fresh = [];     // 直前に変わったマス（はねる動き用）
  let timer = 0;
  let deep = false;   // 3Dで表示しているか

  /* ---------- はじめの画面 ---------- */

  function segment(id, items, key) {
    $(id).innerHTML = items.map(([v, label]) =>
      `<button type="button" data-v="${v}" aria-pressed="${String(setup[key]) === String(v)}">${label}</button>`).join('');
    $(id).onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      setup[key] = key === 'count' ? Number(b.dataset.v) : b.dataset.v;
      save();
      drawSetup();
    };
  }

  function drawSetup() {
    segment('count', [[2, '2人'], [3, '3人'], [4, '4人']], 'count');
    segment('size', [['short', 'ふつう（約40手）'], ['long', '長め（約60手）']], 'size');
    segment('gfx', [['3d', '3D'], ['flat', '軽い（電池にやさしい）']], 'gfx');
    $('seats').innerHTML = TEAMS.slice(0, setup.count).map((t, i) => `
      <div class="seat">
        <span style="color:${t.color};font-size:22px" aria-hidden="true">${t.mark}</span>
        <input id="name${i}" maxlength="8" aria-label="${t.name}の名前" value="${esc(setup.seats[i].name)}">
        <select id="kind${i}" aria-label="${t.name}を動かす人">${Object.entries(KINDS).map(([k, l]) =>
          `<option value="${k}"${setup.seats[i].kind === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      </div>`).join('');
    $('resume').hidden = !game || Nottori.over(game);
  }

  $('seats').addEventListener('input', (e) => {
    const [, key, i] = e.target.id.match(/^(name|kind)(\d)$/);
    setup.seats[i][key] = e.target.value;
    save();
  });

  function show(playing) {
    $('setup').hidden = playing;
    $('play').hidden = !playing;
    clearTimeout(timer);
    View3D.stop();
    if (playing) {
      target = -1;
      fresh = [];
      useDeep(setup.gfx === '3d' && View3D.init($('stage'), $('labels'), () => { useDeep(false); draw(); }));
      next();
    } else {
      drawSetup();
      scrollTo(0, 0);
    }
  }

  // 3Dと平面の切り替え
  function useDeep(on) {
    deep = on;
    $('field').classList.toggle('deep', on);
    $('stage').hidden = !on;
    $('labels').hidden = !on;
    $('board').toggleAttribute('hidden', on);
  }

  function start(first) {
    const players = setup.seats.slice(0, setup.count)
      .map((s, i) => ({ name: s.name.trim() || TEAMS[i].name, kind: s.kind }));
    game = Nottori.create(players, setup.size, first);
    history = [];
    card = 0;
    save();
    show(true);
  }

  /* ---------- 対戦 ---------- */

  const isHuman = () => game.players[game.turn].kind === 'human';

  // 手番のはじめ。CPUなら少し待ってから打つ
  function next() {
    clearTimeout(timer);
    draw();
    if (Nottori.over(game) || isHuman()) return;
    timer = setTimeout(() => {
      const m = Nottori.think(game, game.players[game.turn].kind);
      commit(m.i, m.h);
    }, deep ? 1500 : 900);
  }

  function commit(i, h) {
    const before = JSON.stringify(game);
    const human = isHuman();
    const owner = game.turn;
    const e = Nottori.place(game, i, h);
    if (!e) return;
    if (human) history.push(before);
    fresh = [i, ...e.taken, ...e.linked];
    target = -1;
    card = 0;
    save();
    next();
    if (deep) {
      View3D.play(i, e, JSON.parse(before), owner);
      if (Nottori.over(game)) {
        const s = Nottori.scores(game).map((x) => x.points);
        View3D.finish(s.indexOf(Math.max(...s)));
      }
    }
    fresh = [];
  }

  function tap(i) {
    if (Nottori.over(game) || !isHuman() || !Nottori.canPlace(game, i)) return;
    if (target === i) { commit(i, card); return; }
    target = i;
    draw();
  }

  /* ---------- 描く ---------- */

  const R = 44, W = Math.sqrt(3) * R;
  const at = (i) => {
    const r = Math.floor(i / game.cols), c = i % game.cols;
    return [W * (c + 0.5 + (r % 2) / 2), R * (1 + r * 1.5)];
  };
  const HEX = [30, 90, 150, 210, 270, 330]
    .map((d) => `${(R * Math.cos((d * Math.PI) / 180)).toFixed(1)},${(R * Math.sin((d * Math.PI) / 180)).toFixed(1)}`).join(' ');

  function station(owner, v, extra = '') {
    const t = TEAMS[owner];
    return `<g ${extra}><circle r="30" fill="${t.color}"/><text class="num" y="7">${v}</text><text class="mark" y="23">${t.mark}</text></g>`;
  }

  const cellLabel = (c, i) => {
    const sp = SPECIAL[c.kind];
    return `${Math.floor(i / game.cols) + 1}段${(i % game.cols) + 1}番${sp ? ` ${sp.name}（${sp.note}）` : ''} ${c.owner < 0 ? '空き' : `${game.players[c.owner].name} ${c.v}`}`;
  };

  // 3D：立体は view3d.js が描き、ここでは数字の札だけを並べる
  function drawDeep() {
    const human = !Nottori.over(game) && isHuman();
    const hit = target >= 0 ? Nottori.effect(game, target, game.players[game.turn].hand[card]) : { v: 0, taken: [], linked: [] };
    $('labels').innerHTML = game.cells.map((c, i) => {
      if (c.kind === 'hill') return '';
      const sp = SPECIAL[c.kind], free = human && c.owner < 0;
      const order = fresh.indexOf(i);
      let s = '';
      if (c.owner >= 0) s = `<b style="--c:${TEAMS[c.owner].color}${order > 0 ? `;animation-delay:${0.5 + order * 0.14}s` : ';animation-delay:.4s'}">${c.v}</b>`;
      else if (i === target) s = `<b style="--c:${TEAMS[game.turn].color}">${hit.v}</b>`;
      else if (sp) s = `<i class="sign">${sp.text}</i>`;
      if (c.owner >= 0 && sp?.stay) s += `<i class="note">${sp.text}</i>`;
      if (hit.taken.includes(i)) s += '<i class="note take">取る</i>';
      if (hit.linked.includes(i)) s += '<i class="note">＋1</i>';
      return `<div class="tag${free ? ' free' : ''}${order >= 0 ? ' show' : ''}" data-i="${i}" ${free ? 'tabindex="0" role="button"' : 'role="img"'} aria-label="${esc(cellLabel(c, i))}">${s}</div>`;
    }).join('');
    View3D.update({ game, target, hit, turn: game.turn, teams: TEAMS.map((t) => t.color) });
  }

  function drawBoard() {
    if (deep) { drawDeep(); return; }
    const { cells, cols, rows } = game;
    const human = !Nottori.over(game) && isHuman();
    const v = game.players[game.turn].hand[card];
    const hit = target >= 0 ? Nottori.effect(game, target, v) : { v, taken: [], linked: [] };
    const ground = cells.map((c, i) => {
      const [x, y] = at(i);
      const pos = `transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"`;
      if (c.kind === 'hill') {
        return `<g ${pos}><path d="M-34 20Q-20 -8 -8 -20Q4 -6 10 2Q16 -8 20 -8Q30 4 34 20Z" fill="#dc9a00"/><path d="M-8 -20Q4 -6 10 2L16 20H0Q2 0 -8 -20Z" fill="#b97e00"/><path d="M-17 -8L-8 -20L1 -9L-5 -11L-9 -5Z" fill="#fff"/></g>`;
      }
      const sp = SPECIAL[c.kind];
      const free = human && c.owner < 0;
      return `<g ${pos} data-i="${i}" class="cell${free ? ' free' : ''}${sp ? ` ${c.kind}` : ''}"${free ? ' tabindex="0" role="button"' : ' role="img"'} aria-label="${esc(cellLabel(c, i))}"><polygon class="hex" points="${HEX}"/>${sp && c.owner < 0 ? `<text class="sp" y="8">${sp.text}</text>` : ''}</g>`;
    }).join('');

    // となり合う自分の駅どうしを線路でつなぐ
    const rails = cells.flatMap((c, i) => (c.owner < 0 ? [] : Nottori.neighbors(i, cols, rows)
      .filter((n) => n > i && cells[n].owner === c.owner)
      .map((n) => {
        const [x1, y1] = at(i), [x2, y2] = at(n);
        return `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${TEAMS[c.owner].color}" stroke-width="13"/>`;
      }))).join('');

    const stations = cells.map((c, i) => {
      const [x, y] = at(i);
      const badge = (text, fill) => `<g transform="translate(0 -35)"><rect x="-21" y="-13" width="42" height="24" rx="6" fill="${fill}" stroke="#1b1a17" stroke-width="2"/><text class="badge" y="5">${text}</text></g>`;
      let s = '';
      if (c.owner >= 0) {
        if (i === game.last) s += '<circle r="35" fill="none" stroke="#1b1a17" stroke-width="4"/>';
        s += station(c.owner, c.v, fresh.includes(i) ? 'class="pop"' : '');
        if (SPECIAL[c.kind]?.stay) s += badge(SPECIAL[c.kind].text, '#fff');
        if (hit.taken.includes(i)) s += `<circle r="33" fill="none" stroke="${TEAMS[game.turn].color}" stroke-width="7" stroke-dasharray="11 7"/>${badge('取る', '#ffd02e')}`;
        if (hit.linked.includes(i)) s += badge('＋1', '#fff');
      } else if (i === target) {
        s = station(game.turn, hit.v, 'opacity=".85"') + '<circle r="35" fill="none" stroke="#1b1a17" stroke-width="4" stroke-dasharray="7 6"/>';
      }
      return s && `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" pointer-events="none">${s}</g>`;
    }).join('');

    $('board').setAttribute('viewBox', `0 -8 ${(W * (cols + 0.5)).toFixed(1)} ${R * (1.5 * rows + 0.5) + 10}`);
    $('board').innerHTML = `${ground}<g pointer-events="none">${rails}</g>${stations}`;
  }

  function draw() {
    const over = Nottori.over(game);
    const scores = Nottori.scores(game);
    const me = game.players[game.turn];
    document.documentElement.style.setProperty('--who', over ? '#1b1a17' : TEAMS[game.turn].color);
    $('scores').innerHTML = game.players.map((p, i) => `
      <div class="chip${!over && i === game.turn ? ' now' : ''}" style="--c:${TEAMS[i].color}">
        <span>${TEAMS[i].mark} ${esc(p.name)}</span><b>${scores[i].points}</b>
      </div>`).join('');
    drawBoard();
    $('undo').disabled = !history.length;

    if (over) {
      const top = Math.max(...scores.map((s) => s.points));
      const win = game.players.filter((_, i) => scores[i].points === top);
      const rest = scores.map((s) => s.points).sort((a, b) => b - a);
      $('msg').textContent = win.length > 1
        ? `終点です。${win.map((p) => p.name).join('と')}の引き分け`
        : `終点です。${win[0].name}の勝ち（${rest[0] - rest[1]}点差）`;
      $('hand').innerHTML = '<button id="again" class="main">もう一局（始める人を交代）</button>';
      return;
    }
    $('hand').innerHTML = me.hand.map((v, h) =>
      `<button class="card" data-h="${h}" aria-pressed="${h === card && isHuman()}"${isHuman() ? '' : ' disabled'} aria-label="手札 ${v}">${v}</button>`).join('');
    if (!isHuman()) $('msg').textContent = `${me.name}が考えています`;
    else if (target < 0) $('msg').textContent = `${me.name}の番（のこり${me.hand.length + me.deck.length}枚）。数字を選んで、空きマスをタップ`;
    else {
      const e = Nottori.effect(game, target, me.hand[card]);
      const sp = SPECIAL[game.cells[target].kind];
      const parts = [sp && `${sp.name}：${sp.note}`, e.taken.length && `${e.taken.length}駅のっとり`, e.linked.length && `自分の${e.linked.length}駅に＋1`].filter(Boolean);
      $('msg').textContent = `${parts.join('、') || '駅を建てるだけ'}。もう一度タップで決定`;
    }
  }

  /* ---------- 操作 ---------- */

  $('board').addEventListener('click', (e) => {
    const c = e.target.closest('[data-i]');
    if (c) tap(Number(c.dataset.i));
  });
  $('stage').addEventListener('click', (e) => {
    const i = View3D.pick(e.clientX, e.clientY);
    if (i >= 0) tap(i);
  });
  for (const id of ['board', 'labels']) $(id).addEventListener('keydown', (e) => {
    const c = e.target.closest('[data-i]');
    if (!c || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    tap(Number(c.dataset.i));
    $(id).querySelector(`[data-i="${c.dataset.i}"]`).focus();
  });
  $('hand').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'again') { start((game.first + 1) % setup.count); return; }
    card = Number(b.dataset.h);
    draw();
  });
  $('undo').addEventListener('click', () => {
    if (!history.length) return;
    game = JSON.parse(history.pop());
    View3D.clear();
    card = 0;
    target = -1;
    save();
    next();
  });
  $('start').addEventListener('click', () => start(0));
  $('resume').addEventListener('click', () => show(true));
  $('quit').addEventListener('click', () => show(false));
  for (const id of ['help1', 'help2']) $(id).addEventListener('click', () => { $('help').showModal(); $('help').scrollTop = 0; });
  $('closeHelp').addEventListener('click', () => $('help').close());

  drawSetup();
}
