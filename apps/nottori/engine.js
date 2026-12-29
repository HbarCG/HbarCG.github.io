'use strict';

/*
 * のっとり鉄道：ルールとCPU（画面には触らない部分）
 *
 * ルール
 *   - 手札3枚から1枚を選び、空いているマスに「駅」を建てる。数字は駅の大きさ
 *   - となりの相手の駅のうち、置いた数字より小さいものは自分の駅になる（のっとり）
 *   - となりの自分の駅は、数字が1ふえる（乗り入れ）
 *   - 全部のマスが埋まったら、駅の数字の合計が大きい人の勝ち。「都心」のマスは2倍
 *   - 特殊マス：center 都心（点が2倍）／ onsen 温泉（建てた駅の数字が5ふえる）
 *     castle 城下（乗っ取られない）／ express 特急（まっすぐ2マス先の駅まで、乗っ取りと乗り入れが届く）
 *   - 手札の中身は全員同じ（出てくる順番だけが違う）
 */
const Nottori = (() => {
  const SIZES = {
    short: { cols: 6, rows: 7, hills: 4, special: { center: 3, onsen: 2, castle: 2, express: 2 } },
    long: { cols: 7, rows: 9, hills: 3, special: { center: 5, onsen: 3, castle: 3, express: 3 } },
  };
  const HAND = 3;
  // 後に打つ人ほど有利なので、先に打つ人へ最初に渡す点（打つ順）。
  // CPU同士を各600局打たせて、どの順番でも勝率がほぼ同じになる値にした
  const BONUS = { 2: [11, 0], 3: [16, 9, 0], 4: [18, 12, 7, 0] };
  const MAX = 20;
  const ONSEN = 5;

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 奇数の段が右に半マスずれた六角形の盤面。6方向のとなり（盤の外は -1）
  function around(i, cols, rows) {
    const r = Math.floor(i / cols), c = i % cols, s = r % 2;
    return [[r, c - 1], [r, c + 1], [r - 1, c - 1 + s], [r - 1, c + s], [r + 1, c - 1 + s], [r + 1, c + s]]
      .map(([y, x]) => (y >= 0 && y < rows && x >= 0 && x < cols ? y * cols + x : -1));
  }
  const neighbors = (i, cols, rows) => around(i, cols, rows).filter((n) => n >= 0);

  // そのマスに建てたとき影響が届くマス。特急だけは、まっすぐ2マス先まで
  function reach(g, i) {
    const near = around(i, g.cols, g.rows);
    const far = g.cells[i].kind === 'express'
      ? near.map((n, dir) => (n < 0 ? -1 : around(n, g.cols, g.rows)[dir])) : [];
    return [...near, ...far].filter((n) => n >= 0);
  }

  // 山を置いても、残りのマスがひと続きになっているか
  function connected(cells, cols, rows) {
    const start = cells.findIndex((c) => c.kind !== 'hill');
    const seen = new Set([start]);
    for (const i of seen) {
      for (const n of neighbors(i, cols, rows)) if (cells[n].kind !== 'hill') seen.add(n);
    }
    return seen.size === cells.filter((c) => c.kind !== 'hill').length;
  }

  // 1〜20を均等に n 枚
  function deck(n) {
    return Array.from({ length: n }, (_, i) => Math.round(1 + (i * (MAX - 1)) / (n - 1)));
  }

  function create(players, size, first = 0) {
    const { cols, rows, hills, special } = SIZES[size];
    const total = cols * rows;
    // 全員の手番の数が同じになるように、山の数を調整する
    let h = hills;
    while ((total - h) % players.length) h++;
    let cells;
    do {
      cells = Array.from({ length: total }, () => ({ kind: 'plain', owner: -1, v: 0 }));
      const order = shuffle([...cells.keys()]);
      order.slice(0, h).forEach((i) => { cells[i].kind = 'hill'; });
      let at = h;
      for (const [kind, n] of Object.entries(special)) {
        for (const i of order.slice(at, at + n)) cells[i].kind = kind;
        at += n;
      }
    } while (!connected(cells, cols, rows));
    const each = (total - h) / players.length;
    return {
      size, cols, rows, cells, first, turn: first, last: -1,
      players: players.map((p, k) => {
        const d = shuffle(deck(each));
        const order = (k - first + players.length) % players.length;
        return { ...p, bonus: BONUS[players.length][order], hand: d.splice(0, HAND), deck: d };
      }),
    };
  }

  // 置いたら何が起きるか（盤面は変えない）
  function effect(g, i, card, who = g.turn) {
    const v = card + (g.cells[i].kind === 'onsen' ? ONSEN : 0);
    const taken = [], linked = [];
    for (const n of reach(g, i)) {
      const c = g.cells[n];
      if (c.owner === who) linked.push(n);
      else if (c.owner >= 0 && c.kind !== 'castle' && c.v < v) taken.push(n);
    }
    return { v, taken, linked };
  }

  const canPlace = (g, i) => !!g.cells[i] && g.cells[i].kind !== 'hill' && g.cells[i].owner < 0;

  function place(g, i, h) {
    const p = g.players[g.turn];
    if (!canPlace(g, i) || p.hand[h] === undefined) return null;
    const e = effect(g, i, p.hand[h]);
    e.linked.forEach((n) => { g.cells[n].v++; });
    e.taken.forEach((n) => { g.cells[n].owner = g.turn; });
    Object.assign(g.cells[i], { owner: g.turn, v: e.v });
    // 使った札と同じ場所に新しい札を入れる（残りの札の位置を動かさない）
    p.hand.splice(h, 1, ...p.deck.splice(0, 1));
    g.last = i;
    g.turn = (g.turn + 1) % g.players.length;
    return e;
  }

  const over = (g) => g.players.every((p) => !p.hand.length);
  const weight = (c) => (c.kind === 'center' ? 2 : 1);

  function scores(g) {
    const s = g.players.map((p) => ({ points: p.bonus, stations: 0 }));
    for (const c of g.cells) {
      if (c.owner >= 0) { s[c.owner].points += c.v * weight(c); s[c.owner].stations++; }
    }
    return s;
  }

  // CPU。easy は目先の得だけを見て、ときどき見落とす。
  // hard は「あとで取り返される危なさ」と「大きい数字を使う惜しさ」も考える
  function think(g, level) {
    const me = g.turn, p = g.players[me];
    const rest = g.players.flatMap((q, k) => (k === me ? [] : [...q.hand, ...q.deck]));
    const beaten = (v) => (rest.length ? rest.filter((x) => x > v).length / rest.length : 0);
    let best = null;
    p.hand.forEach((v, h) => {
      g.cells.forEach((cell, i) => {
        if (!canPlace(g, i)) return;
        const e = effect(g, i, v);
        let s = e.v * weight(cell);
        for (const n of e.taken) s += g.cells[n].v * weight(g.cells[n]) * (g.players.length === 2 ? 2 : 1.4);
        for (const n of e.linked) s += weight(g.cells[n]);
        if (level === 'easy') s += Math.random() * 14;
        else {
          const danger = (at, val) => {
            if (g.cells[at].kind === 'castle') return 0;
            const open = neighbors(at, g.cols, g.rows).filter((n) => n !== i && canPlace(g, n)).length;
            return (1 - (1 - beaten(val) * 0.45) ** open) * val * weight(g.cells[at]) * 1.5;
          };
          s -= danger(i, e.v);
          for (const n of e.taken) s -= danger(n, g.cells[n].v);
          for (const n of e.linked) s += danger(n, g.cells[n].v) - danger(n, g.cells[n].v + 1);
          s -= v * 0.9;
          s += Math.random() * 0.5;
        }
        if (!best || s > best.s) best = { s, i, h };
      });
    });
    return best;
  }

  return { create, neighbors, reach, effect, canPlace, place, over, scores, think };
})();

if (typeof module !== 'undefined') module.exports = Nottori;
