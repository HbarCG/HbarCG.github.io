// 残光航路：画面で使う印（アイコン）。造船所の紋章、船の系統、港の見出し。
const svg = (body, cls) => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

// 造船所の紋章。色は、置いた場所の文字の色になる
const EMBLEMS = {
  watase: '<path d="M2 9c5-1 8 1 10 6 2-5 5-7 10-6-3 1-5 3-6 6-1 2-2 4-4 5-2-1-3-3-4-5-1-3-3-5-6-6z"/><circle cx="12" cy="6" r="2"/>',
  oozuno: '<path d="M3 3c0 5 2 7 5 7h8c3 0 5-2 5-7 2 6 0 10-4 11l-1 5-4 3-4-3-1-5C3 13 1 9 3 3zm6 11l1 2h4l1-2z" fill-rule="evenodd"/>',
  hayate: '<path d="M12 2a10 10 0 0 1 10 10h-3a7 7 0 0 0-7-7zM12 22A10 10 0 0 1 2 12h3a7 7 0 0 0 7 7zM12 7a5 5 0 0 1 5 5h-3a2 2 0 0 0-2-2zM12 17a5 5 0 0 1-5-5h3a2 2 0 0 0 2 2z"/>',
  teito: '<path d="M12 1l2 8 8 3-8 3-2 8-2-8-8-3 8-3z"/><path d="M4 4a11 11 0 0 1 5-3M15 1a11 11 0 0 1 5 3" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  kurose: '<path d="M2 12c4-6 11-7 16-2l4-4v12l-4-4C13 19 6 18 2 12zm5-2a1.6 1.6 0 1 0 .1 0z" fill-rule="evenodd"/>',
  yuran: '<path d="M12 1l9.5 5.5v11L12 23l-9.500-5.500v-11zM12 4L5 8v8l7 4 7-4V8z" fill-rule="evenodd"/><path d="M12 8l3.500 2v4L12 16l-3.500-2v-4z"/>',
};
// 系統の印
const KINDS = {
  all: '<path d="M12 3v18M3 12h18M6 6l12 12M18 6L6 18"/>', cargo: '<path d="M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9"/>', fast: '<path d="M4 5l7 7-7 7M12 5l7 7-7 7"/>',
  fight: '<path d="M12 2v6M12 16v6M2 12h6M16 12h6"/><circle cx="12" cy="12" r="6"/>', gun: '<path d="M4 7h10v10H4zM14 10h8M14 14h8"/>', missile: '<path d="M12 2c3 3 3 7 3 11l3 4h-4l-2 4-2-4H6l3-4c0-4 0-8 3-11z"/>',
  mine: '<path d="M4 9c4-6 12-6 16 0M12 5v16M8 21h8"/>', stealth: '<path d="M2 12c5-7 15-7 20 0-5 7-15 7-20 0zM4 20L20 4"/>', carrier: '<path d="M2 9h20l-3 6H5zM8 20l2-2M16 20l-2-2M12 21v-3"/>', escort: '<path d="M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5zM12 8v8M8 12h8"/>',
};
const SIGNS = {
  market: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', jobs: '<path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="6"/>', yard: '<path d="M12 3l3 9v6l3 3H6l3-3v-6zM9 13l-5 4M15 13l5 4"/>',
  fleet: '<path d="M12 3l3 7-3-1.500L9 10zM6 12l3 7-3-1.500L3 19zM18 12l3 7-3-1.500-3 1.500z"/>', bar: '<path d="M5 4h14l-7 8zM12 12v8M8 20h8"/>', base: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c4 4 4 12 0 16M12 4c-4 4-4 12 0 16"/>',
  route: '<circle cx="5" cy="18" r="2.500"/><circle cx="19" cy="6" r="2.500"/><path d="M7 17c8-1 2-9 10-10"/>', gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
};
export const emblem = (maker) => svg(EMBLEMS[maker], 'emblem');
export const kind = (line) => svg(KINDS[line], 'kind');
export const sign = (name) => svg(SIGNS[name], 'sign');
