'use strict';

/*
 * のっとり鉄道：ルールとCPU（画面には触らない部分）
 *
 * ルール
 *   - 手札3枚から1枚を選び、空いているマスに「駅」を建てる。数字は駅の大きさ
 *   - となりの相手の駅のうち、置いた数字より小さいものは自分の駅になる（のっとり）
 *   - となりの自分の駅は、数字が1ふえる（乗り入れ）
 *   - 全部のマスが埋まったら、駅の数字の合計が大きい人の勝ち。「都心」のマスは2倍
 *   - 手札の中身は全員同じ（出てくる順番だけが違う）
 */
const Nottori = (() => {
  const SIZES = {
    short: { cols: 6, rows: 7, hills: 4, centers: 3 },
    long: { cols: 7, rows: 9, hills: 3, centers: 4 },
  };
  const HAND = 3;
  // 後に打つ人ほど有利なので、先に打つ人へ最初に渡す点（打つ順）。
  // CPU同士を各600局打たせて、どの順番でも勝率がほぼ同じになる値にした
  const BONUS = { 2: [18, 0], 3: [18, 13, 0], 4: [21, 15, 8, 0] };
  const MAX = 20;

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 奇数の段が右に半マスずれた六角形の盤面
  function neighbors(i, cols, rows) {
    const r = Math.floor(i / cols), c = i % cols, s = r % 2;
    return [[r, c - 1], [r, c + 1], [r - 1, c - 1 + s], [r - 1, c + s], [r + 1, c - 1 + s], [r + 1, c + s]]
      .filter(([y, x]) => y >= 0 && y < rows && x >= 0 && x < cols)
      .map(([y, x]) => y * cols + x);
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
    const { cols, rows, hills, centers } = SIZES[size];
    const total = cols * rows;
    // 全員の手番の数が同じになるように、山の数を調整する
    let h = hills;
    while ((total - h) % players.length) h++;
    let cells;
    do {
      cells = Array.from({ length: total }, () => ({ kind: 'plain', owner: -1, v: 0 }));
      const order = shuffle([...cells.keys()]);
      order.slice(0, h).forEach((i) => { cells[i].kind = 'hill'; });
      order.slice(h, h + centers).forEach((i) => { cells[i].kind = 'center'; });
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
  function effect(g, i, v, who = g.turn) {
    const taken = [], linked = [];
    for (const n of neighbors(i, g.cols, g.rows)) {
      const c = g.cells[n];
      if (c.owner === who) linked.push(n);
      else if (c.owner >= 0 && c.v < v) taken.push(n);
    }
    return { taken, linked };
  }

  const canPlace = (g, i) => !!g.cells[i] && g.cells[i].kind !== 'hill' && g.cells[i].owner < 0;

  function place(g, i, h) {
    const p = g.players[g.turn];
    if (!canPlace(g, i) || p.hand[h] === undefined) return null;
    const v = p.hand[h];
    const e = effect(g, i, v);
    e.linked.forEach((n) => { g.cells[n].v++; });
    e.taken.forEach((n) => { g.cells[n].owner = g.turn; });
    Object.assign(g.cells[i], { owner: g.turn, v });
    p.hand.splice(h, 1);
    if (p.deck.length) p.hand.push(p.deck.shift());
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
        let s = v * weight(cell);
        for (const n of e.taken) s += g.cells[n].v * weight(g.cells[n]) * (g.players.length === 2 ? 2 : 1.4);
        for (const n of e.linked) s += weight(g.cells[n]);
        if (level === 'easy') s += Math.random() * 14;
        else {
          const danger = (at, val) => {
            const open = neighbors(at, g.cols, g.rows).filter((n) => n !== i && canPlace(g, n)).length;
            return (1 - (1 - beaten(val) * 0.45) ** open) * val * weight(g.cells[at]) * 1.5;
          };
          s -= danger(i, v);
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

  return { create, neighbors, effect, canPlace, place, over, scores, think };
})();

if (typeof module !== 'undefined') module.exports = Nottori;
