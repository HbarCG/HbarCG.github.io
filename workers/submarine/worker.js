// 無音潜航の通信対戦サーバー（Cloudflare Workers ＋ Durable Objects、無料プランで動く）。
//
//   端末 A ─┐
//           ├─ WebSocket ─ 合言葉ごとに1つの部屋（DuelRoom）─ room.js が戦いを計算
//   端末 B ─┘
//
// 名前・メールアドレスなどは受け取らず、記録も残さない。部屋の中身はメモリの上だけにあり、対戦が終われば消える。
// 置き方と費用の考え方は、同じフォルダの README.md を参照。
import { DurableObject } from 'cloudflare:workers';
import { Room, TICK } from './room.js';

const SITES = ['https://hbarcg.github.io'];                       // ここから開いたページだけを通す
const allowed = (origin) => SITES.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || '');
const CODE = /^[A-HJ-NP-Z2-9]{4}$/;                               // 合言葉（読みまちがえやすい I O 0 1 は使わない）
const TOKEN = /^[a-z0-9]{16,40}$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    // 動いているかの確認。ゲームは、これが返ったときだけ「対戦」のボタンを出す
    if (url.pathname === '/') return new Response('ok', { headers: { 'Access-Control-Allow-Origin': allowed(origin) ? origin : SITES[0], Vary: 'Origin' } });
    const code = url.pathname.slice(1);
    if (request.headers.get('Upgrade') !== 'websocket' || !allowed(origin) || !CODE.test(code) || !TOKEN.test(url.searchParams.get('token') || '')) return new Response('no', { status: 400 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
};

export class DuelRoom extends DurableObject {
  constructor(state, env) {
    super(state, env);
    this.room = null;
    this.lines = new Map();   // 席の合図 → つながっている線
  }

  fetch(request) {
    const url = new URL(request.url);
    const token = url.searchParams.get('token');
    const create = url.searchParams.has('new');
    const { 0: outside, 1: line } = new WebSocketPair();
    line.accept();
    const refuse = (why) => { line.send(JSON.stringify({ k: 'no', why })); line.close(1000, why); return new Response(null, { status: 101, webSocket: outside }); };
    if (create && this.room && !this.lines.has(token)) return refuse('used');
    if (!create && !this.room) return refuse('none');
    this.room ||= new Room(url.pathname.slice(1), (to, message) => {
      const one = this.lines.get(to);
      try { if (one) one.send(JSON.stringify(message)); } catch { /* 切れかけの線。close で片づく */ }
    });
    const old = this.lines.get(token);
    this.lines.set(token, line);
    if (!this.room.join(token)) { this.lines.delete(token); return refuse('full'); }
    if (old) old.close(1000, 'moved');

    let count = 0;
    let since = Date.now();
    line.addEventListener('message', ({ data }) => {
      // いたずらよけ：長すぎるもの、多すぎるものは受け取らない
      if (typeof data !== 'string' || data.length > 600) return;
      if (Date.now() - since > 1000) { since = Date.now(); count = 0; }
      count += 1;
      if (count > 40) { line.close(1008, 'busy'); return; }
      let message = null;
      try { message = JSON.parse(data); } catch { return; }
      if (this.room && this.lines.get(token) === line) this.room.message(token, message);
    });
    const gone = () => { if (this.lines.get(token) !== line) return; this.lines.delete(token); if (this.room) this.room.leave(token); };
    line.addEventListener('close', gone);
    line.addEventListener('error', gone);
    this.timer ||= setInterval(() => this.tick(), TICK);
    return new Response(null, { status: 101, webSocket: outside });
  }

  tick() {
    let alive = false;
    try { alive = this.room.tick(); } catch (error) { console.error(error); }
    if (alive) return;
    clearInterval(this.timer);
    this.timer = null;
    this.room = null;
    for (const line of this.lines.values()) line.close(1000, 'closed');
    this.lines.clear();
  }
}
