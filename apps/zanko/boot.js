// AFTERGLOW：起動の見はり。ゲーム本体（main.js）が始まらないとき、真っ暗のままにしない。
// 公開した直後は、ブラウザに残った古いファイルと新しいファイルが混ざって、起動に失敗することがある。
// そのときは、ファイルを全部取りなおして、一度だけ自動で開きなおす。それでもだめなら、ボタンを出す。
(() => {
  const TRIED = 'zanko-boot', started = () => document.body?.dataset.ready === '1';
  const tried = () => { try { return Number(sessionStorage.getItem(TRIED)) || 0; } catch { return 1; } }, mark = (n) => { try { sessionStorage.setItem(TRIED, n); } catch { /* 覚えられないとき */ } };
  async function again() {
    const files = new Set([location.pathname, ...performance.getEntriesByType('resource').map((e) => new URL(e.name)).filter((u) => u.origin === location.origin && /\.(js|css)$/.test(u.pathname)).map((u) => u.pathname)]);
    await Promise.allSettled([...files].map((path) => fetch(path, { cache: 'reload' })));
    location.reload();
  }
  function offer() {
    if (started()) return;
    document.getElementById('fade').classList.remove('on');
    const box = document.getElementById('title-body'); box.innerHTML = '<p>うまく開けませんでした。記録は残っています。</p><button type="button" class="main">開きなおす</button>';
    box.querySelector('button').onclick = (e) => { e.target.disabled = true; again(); };
  }
  let failed = false;
  addEventListener('error', (e) => { if (failed || started() || (e.target !== window && !/main\.js/.test(e.target?.src || ''))) return; failed = true; if (tried() < 1) { mark(1); again(); } else if (document.readyState === 'loading') addEventListener('DOMContentLoaded', offer); else offer(); }, true);
  setTimeout(offer, 30000);
  addEventListener('zanko-ready', () => mark(0));
})();
