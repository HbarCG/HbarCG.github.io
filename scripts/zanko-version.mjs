// AFTERGLOW（残光航路）のファイルに、版の印（?v=…）を付ける。
// 使い方：apps/zanko/ の .js や .css を直したら、コミットの前に  node scripts/zanko-version.mjs
// 印がないと、公開した直後に、ブラウザに残った古いファイルと新しいファイルが混ざって、ゲームが止まることがある。
// 印は中身から決まるので、直していなければ変わらない。付け忘れは zanko-check.mjs が見つける。
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR = new URL('../apps/zanko/', import.meta.url), PAGE = new URL('index.html', DIR);

// index.html の、あるべき姿を返す
export function stamped(html) {
  const files = readdirSync(DIR).filter((f) => /\.(js|css)$/.test(f)).sort(), hash = createHash('sha256');
  for (const f of files) hash.update(f).update(readFileSync(new URL(f, DIR)));
  const v = hash.digest('hex').slice(0, 10);
  const map = { imports: Object.fromEntries(files.filter((f) => f.endsWith('.js') && f !== 'boot.js').map((f) => [`/apps/zanko/${f}`, `/apps/zanko/${f}?v=${v}`])) };
  return html
    .replace(/<script type="importmap">.*?<\/script>/s, `<script type="importmap">${JSON.stringify(map)}</script>`)
    .replace(/((?:src|href)="\/apps\/zanko\/[\w.-]+\.(?:js|css))(?:\?v=\w*)?"/g, `$1?v=${v}"`)
    .replace(/<html lang="ja"(?: data-version="\w*")?>/, `<html lang="ja" data-version="${v}">`);
}
export const page = () => readFileSync(PAGE, 'utf8');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const before = page(), after = stamped(before);
  if (before === after) console.log('版の印は、もう合っています');
  else { writeFileSync(PAGE, after); console.log(`版の印を付けなおしました：${after.match(/data-version="(\w+)"/)[1]}`); }
}
