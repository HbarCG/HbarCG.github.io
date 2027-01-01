// 無音潜航：線で描いた印（アイコン）・勲章・階級章。どれもその場で組み立てるSVGで、画像ファイルは使わない。

// 24×24の枠に、線だけで描く
const LINES = {
  // 性能
  noise: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6',
  ear: 'M7 10a5.5 5.5 0 0 1 11 0c0 4-3.5 4.500-3.500 8a3 3 0 0 1-5.500 1.500M10 10a2.500 2.500 0 0 1 5 0c0 1.500-1.500 2-1.500 3.500',
  echo: 'M3 5c3 4 3 10 0 14M7 7c2 3 2 7 0 10M20 4v16M17 6l-5 6 5 6',
  guide: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 1v6M12 17v6M1 12h6M17 12h6',
  cav: 'M8 11a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM17 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM17.500 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM9 3.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z',
  speed: 'M4 18a9.500 9.500 0 1 1 16 0M12 14l5-6M12 15.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3z',
  turn: 'M5 20v-7a6 6 0 0 1 6-6h8M15 2.500L19.500 7 15 11.500',
  battery: 'M3 7h16v10H3zM21 10.500v3M12 8.500L8.500 12.500h4L10 16',
  reload: 'M20 12a8 8 0 1 1-2.500-5.800M20 2.500V7h-4.500',
  seeker: 'M3 12L20 4M3 12l17 8M9 9.500c1 1.500 1 3.500 0 5M14 7c2 3 2 7 0 10',
  wise: 'M2 12c5-8 15-8 20 0-5 8-15 8-20 0zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  warhead: 'M12 2l2 6 6-3-3 6 5 2-6 2 2 6-6-4-6 4 2-6-6-2 6-2-3-6 6 3z',
  hull: 'M12 2.500l8 3v6c0 5-3.500 8-8 10-4.500-2-8-5-8-10v-6z',
  pump: 'M12 3c4 5 6 7.500 6 11a6 6 0 0 1-12 0c0-3.500 2-6 6-11zM12 17v-6M9.500 13.500L12 11l2.500 2.500',
  depth: 'M2 5c2-2 3.500-2 5 0s3.500 2 5 0 3.500-2 5 0 3 2 5 0M12 10v11M7.500 16.500L12 21l4.500-4.500',
  decoys: 'M4 14l6-6 4 4-6 6zM16 8.500v0M19 5v0M17.500 12.500v0M21 9v0M14 4v0M20.500 14v0',
  // 操艦と兵器
  ping: 'M5 12v0M9 8c2 2.500 2 5.500 0 8M13 5.500c3.500 4 3.500 9 0 13M17 3c5 6 5 12 0 18',
  blow: 'M4 20h16M12 16V3M6.500 8.500L12 3l5.500 5.500M6 13v0M18 13v0',
  dive: 'M4 4h16M12 8v13M6.500 15.500L12 21l5.500-5.500',
  wheel: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 1.500V10M12 14v8.500M1.500 12H10M14 12h8.500M4.600 4.600l6 6M13.400 13.400l6 6M19.400 4.600l-6 6M10.600 13.400l-6 6',
  share: 'M12 15V3M7.500 7.500L12 3l4.500 4.500M5 12v8h14v-8',
  advance: 'M3 12h13M11 6l6 6-6 6M21 4v16',
  leave: 'M21 12H8M13 6l-6 6 6 6M3 4v16',
  torpedo: 'M2 12c0-2 2-3 4-3h12l3-3v12l-3-3H6c-2 0-4-1-4-3zM9 9v6',
  compass: 'M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19zM15.500 8.500l-2 5-5 2 2-5z',
  // 母港
  sub: 'M2 15c0-3 3-4 5-4h2l1-4h4l1 4h3c2 0 3 1.500 4 1.500V9l0 9v-2c-2 1.500-3 2-5 2H7c-2 0-5-1-5-3z',
  gear: 'M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM10.500 2h3l.6 3 2 .9 2.600-1.700 2.100 2.100-1.700 2.600.9 2 3 .6v3l-3 .6-.9 2 1.700 2.600-2.100 2.100-2.600-1.700-2 .9-.6 3h-3l-.6-3-2-.9-2.600 1.700-2.100-2.100 1.700-2.600-.9-2-3-.6v-3l3-.6.9-2-1.700-2.600 2.100-2.100 2.600 1.700 2-.9z',
  corps: 'M12 2.5l3 3-3 3-3-3zM5 10l7 5 7-5M5 16l7 5 7-5',
  path: 'M2 9.500h5v5H2zM17 3h5v5h-5zM17 16h5v5h-5zM7 12c6 0 4-6.500 10-6.500M7 12c6 0 4 6.500 10 6.500',
  box: 'M3 9h18v11H3zM3 9c0-3 2-5 4-5h10c2 0 4 2 4 5M10 9v5h4V9',
  book: 'M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14',
  flag: 'M5 22V3M5 4c4-2 6 2 10 0l5-1v10c-5 2-9-2-15 0',
  merit: 'M12 2.500l2.900 6 6.600.9-4.800 4.600 1.200 6.500-5.900-3.200-5.900 3.200 1.200-6.500L2.500 9.400l6.600-.9z',
  life: 'M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM5.300 5.300l3.900 3.900M14.800 14.800l3.900 3.900M18.700 5.300l-3.900 3.900M9.200 14.800l-3.900 3.900',
  zone: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M12 8l5 2-5 2',
  sunk: 'M2 13c0-2 3-3 5-3l3-5 4 2 0 3h4l4-2v7l-4-2H7c-2 1-5 1-5 0zM3 20l18 0M6 17v0M12 17v0M18 17v0',
  sound: 'M4 9v6h4l5 4V5L8 9zM16.500 8.500c2 2 2 5 0 7M19 5.500c4 4 4 9 0 13',
  sliders: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500v5M8 14.500v5',
  info: 'M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19zM12 11v6M12 7v0',
  pen: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2',
  check: 'M4 13l5 5L20 6',
  wrench: 'M14.500 9.500L5 19a2 2 0 0 1-2.500-2.500l9.500-9.500M12 7a5 5 0 0 1 6.500-4L15.500 6l2.500 2.500 3-3a5 5 0 0 1-6.500 6.500',
  hammer: 'M3 20l9-9M9 5l3-3 8 8-3 3zM12 8l-2 2',
  up: 'M12 21V4M5 11l7-7 7 7',
  undo: 'M4 9h11a5 5 0 0 1 0 10H8M8 4L3.500 9 8 14',
  anchor: 'M12 7v14M12 2.500a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600zM7 11h10M3 14c1 5 5 7 9 7s8-2 9-7',
  screen: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  dice: 'M4 4h16v16H4zM8.500 8.500v0M15.500 8.500v0M12 12v0M8.500 15.500v0M15.500 15.500v0',
  back: 'M15 4l-8 8 8 8',
  home: 'M3 12l9-8 9 8M6 10v10h12V10',
  scope: 'M9 3h9v4h-5v14H9zM18 3l3 2-3 2M6 21h10',
  ship: 'M2 14h20l-3 6H5zM6 14V9h6v5M12 11h5v3M9 9V4M9 5h5',
  missile: 'M4 20l3-7L17 3c2-1 4-1 4-1s0 2-1 4L10 16zM7 13l-4 1M10 16l-1 5M15 7v0',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3zM12 9.500a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  mine: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3',
  landing: 'M2 15c3 5 17 5 20 0l-3-2H5zM8 13V8M12 13V6M16 13V8M8 6v0M12 4v0M16 6v0',
  star: 'M12 2.500l2.900 6 6.600.9-4.800 4.600 1.200 6.500-5.900-3.200-5.900 3.200 1.200-6.500L2.500 9.400l6.600-.9z',
  skip: 'M4 5l8 7-8 7zM12 5l8 7-8 7z',
  warn: 'M12 3l10 18H2zM12 10v5M12 18v0',
};
export const pathOf = (name) => LINES[name];   // 平面の図（chart.js）に同じ印を描くとき
export const icon = (name, kind = '') => `<svg class="ic ${kind}" data-ic="${name}" viewBox="0 0 24 24" aria-hidden="true"><path d="${LINES[name] || LINES.info}"/></svg>`;

// 指。訓練航海で、触る場所と動かし方を見せる
export const HAND = '<svg viewBox="0 0 48 60" aria-hidden="true"><path d="M17 30V9a5 5 0 0 1 10 0v15l13 4c4 1.200 6 4 5 8l-3 13c-1 4-4 7-9 7h-8c-4 0-7-2-9-5L5 36c-2-3 1-7 5-5z" fill="#fff" stroke="#0a2c37" stroke-width="2.500" stroke-linejoin="round"/></svg>';

// 勲章：リボンの柄と、まんなかの印を変えて描き分ける。まだ持っていないものは影だけにする
const RIBBONS = [['#1e4e8c', '#f0e6c8'], ['#8c2320', '#f0c24e'], ['#1f6b52', '#f0e6c8'], ['#4b2a7a', '#f0c24e'], ['#b5651d', '#1a2a33'], ['#20262c', '#c8463a']];
export function medal(i, symbol, have, grade) {
  const [a, b] = RIBBONS[i % RIBBONS.length];
  const metal = grade === 'secret' ? ['#fff0b0', '#d99a1e', '#7a4a08'] : grade === 'naval' ? ['#ffffff', '#a9bcc4', '#4f626b'] : ['#ffd9b0', '#b5713a', '#5c3212'];
  const id = `m${i}${have ? 1 : 0}`;
  const star = Array.from({ length: 16 }, (_, k) => { const r = k % 2 ? 17 : 23; const t = (k * Math.PI) / 8; return `${(32 + Math.sin(t) * r).toFixed(1)},${(58 - Math.cos(t) * r).toFixed(1)}`; }).join(' ');
  return `<svg class="medal-art ${have ? '' : 'dark'}" viewBox="0 0 64 84" aria-hidden="true"><defs><radialGradient id="${id}" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="${metal[0]}"/><stop offset=".5" stop-color="${metal[1]}"/><stop offset="1" stop-color="${metal[2]}"/></radialGradient></defs>
    <path d="M17 2h30v28l-15 9-15-9z" fill="${a}"/><path d="M${20 + (i % 3) * 3} 2h4v31l-4-2zM${40 - (i % 3) * 3} 2h4v29l-4 2z" fill="${b}"/>${i % 2 ? `<path d="M30 2h4v36l-2 1-2-1z" fill="${b}"/>` : ''}
    <polygon points="${star}" fill="url(#${id})" stroke="${metal[2]}"/><circle cx="32" cy="58" r="14" fill="${metal[2]}" opacity=".55"/><circle cx="32" cy="58" r="14" fill="none" stroke="${metal[0]}" stroke-width="1.300"/>
    <svg x="21" y="47" width="22" height="22" viewBox="0 0 24 24"><path d="${LINES[symbol]}" fill="none" stroke="${metal[0]}" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg></svg>`;
}

// 階級章：尉官は細い線、佐官は太い線、将官は星が増えていく
export function insignia(rank) {
  const stars = rank === 10 ? 5 : rank >= 6 ? rank - 5 : (rank % 3) + 1;
  const bars = rank >= 6 ? 0 : rank >= 3 ? 2 : 1;
  const star = (x, y, r) => `<polygon points="${Array.from({ length: 10 }, (_, k) => { const d = k % 2 ? r * 0.42 : r; const t = (k * Math.PI) / 5; return `${(x + Math.sin(t) * d).toFixed(1)},${(y - Math.cos(t) * d).toFixed(1)}`; }).join(' ')}" fill="#fff3c4"/>`;
  return `<svg class="insignia" viewBox="0 0 54 26" aria-hidden="true"><rect x="1" y="1" width="52" height="24" rx="3" fill="${rank >= 6 ? '#b98a1c' : '#101d2c'}" stroke="#f2c14e" stroke-width="1.500"/>${bars ? `<rect x="3" y="4" width="48" height="${bars === 2 ? 4 : 2}" fill="#d9a42c"/><rect x="3" y="${bars === 2 ? 18 : 20}" width="48" height="${bars === 2 ? 4 : 2}" fill="#d9a42c"/>` : ''}${Array.from({ length: stars }, (_, i) => star(27 + (i - (stars - 1) / 2) * (stars > 4 ? 9 : 11), 13.500, stars > 4 ? 5 : 5.500)).join('')}</svg>`;
}
