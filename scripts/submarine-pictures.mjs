// 「無音潜航」の艦の絵を、apps/submarine/pictures/ に描き直す。艦の形（subs.js の shape、models.js）を変えたときだけ使う。
// 絵のファイルがない艦は、ゲームがその場で描くので、これを動かさなくても遊べる。
// 使い方: python3 -m http.server 8123 をこのフォルダの上で動かしてから、node scripts/submarine-pictures.mjs（Playwright が要る）
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { SUB_ORDER } from '../apps/submarine/data.js';

const { chromium } = createRequire('/')('playwright');
const folder = new URL('../apps/submarine/pictures/', import.meta.url);
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto('http://localhost:8123/apps/submarine/README.md');   // ゲームは動かさず、部品だけを借りる
let total = 0;
for (const id of SUB_ORDER) {
  for (const [name, file] of [[`boat:${id}:black:0`, `${id}.webp`], [`side:${id}`, `${id}-side.webp`]]) {
    const bytes = await page.evaluate(async (what) => {
      const { draw } = await import('/apps/submarine/gallery.js');
      return [...new Uint8Array(await (await fetch(await draw(what))).arrayBuffer())];
    }, name);
    writeFileSync(new URL(file, folder), Buffer.from(bytes));
    total += bytes.length;
  }
}
await browser.close();
console.log(`${SUB_ORDER.length * 2}枚を描きました（合計 ${Math.round(total / 1024)}KB）`);
