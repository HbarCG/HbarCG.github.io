// AFTERGLOW：起動の見はり。ゲーム本体（main.js）が始まらないときも、真っ暗のままにしない。
// ・ブラウザに古い版が残っていたら、はじめの画面のうちに新しい版へ取りかえる
// ・起動に失敗したら、ファイルを全部取りなおして、一度だけ自動で開きなおす。それでもだめなら、ボタンを出す
// 版の印（?v=…）は scripts/zanko-version.mjs が付ける。
(() => {
  const TRIED = 'zanko-boot', SWAPPED = 'zanko-swap', version = document.documentElement.dataset.version, started = () => document.body?.dataset.ready === '1';
  const recall = (key, or) => { try { return sessionStorage.getItem(key); } catch { return or; } }, keep = (key, v) => { try { sessionStorage.setItem(key, v); return true; } catch { return false; } };
  async function again() {
    const files = new Set([location.pathname, ...performance.getEntriesByType('resource').map((e) => new URL(e.name)).filter((u) => u.origin === location.origin && /\.(js|css)$/.test(u.pathname)).map((u) => u.pathname + u.search)]);
    await Promise.race([Promise.allSettled([...files].map((path) => fetch(path, { cache: 'reload' }))), new Promise((ok) => { setTimeout(ok, 15000); })]);
    location.reload();
  }
  // 公開中の版をたずね、ちがっていたら開きなおす。遊びはじめたあとは、じゃまをしない。一度見た版へは戻らない（行ったり来たりを防ぐ）
  async function freshen() {
    try {
      const seen = (recall(SWAPPED, null) || '').split(' ').concat(version), now = (await (await fetch(location.pathname, { cache: 'no-store' })).text()).match(/data-version="(\w+)"/)?.[1];
      if (!now || now === version || seen.includes(now) || (started() && document.body.dataset.mode !== 'title') || document.getElementById('title')?.hidden) return;
      if (keep(SWAPPED, [...seen, now].filter(Boolean).join(' '))) { await fetch(location.pathname, { cache: 'reload' }); if (!document.getElementById('title')?.hidden) location.reload(); }
    } catch { /* つながらないときは、いまの版で遊ぶ */ }
  }
  function offer() {
    if (started()) return;
    document.getElementById('fade').classList.remove('on');
    const box = document.getElementById('title-body'); box.innerHTML = '<p>うまく開けませんでした。記録は残っています。</p><button type="button" class="main">開きなおす</button>';
    box.querySelector('button').onclick = (e) => { e.target.disabled = true; again(); };
  }
  let failed = false;
  addEventListener('error', (e) => { if (failed || started() || (e.target !== window && !/main\.js/.test(e.target?.src || ''))) return; failed = true; if (!recall(TRIED, '1') && keep(TRIED, '1')) again(); else if (document.readyState === 'loading') addEventListener('DOMContentLoaded', offer); else offer(); }, true);
  setTimeout(offer, 30000);
  addEventListener('zanko-ready', () => { try { sessionStorage.removeItem(TRIED); } catch { /* 覚えられないとき */ } });
  addEventListener('zanko-again', again);   // 遊んでいる途中で、立てなおせなくなったとき
  freshen();
})();
