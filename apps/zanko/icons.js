// AFTERGLOW：画面で使う印（アイコン）。造船所の紋章、船の系統、港の見出し。
const svg = (body, cls) => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

// 造船所の紋章。色は、置いた場所の文字の色になる
const EMBLEMS = {
  // 翼のある星
  holloway: '<path d="M12 4l2.300 5.200 5.700.500-4.300 3.700 1.300 5.600-5-3-5 3 1.300-5.600L4 9.700l5.700-.500z"/><path d="M0 12h3M0 15h4M21 12h3M20 15h4" stroke="currentColor" stroke-width="1.600"/>',
  // 角のある歯車
  eisenbruch: '<path d="M2 3c1 4 3 5 6 5h8c3 0 5-1 6-5 2 6 0 9-3 10v5l-4 4H9l-4-4v-5C2 12 0 9 2 3zm7 9v5h6v-5z" fill-rule="evenodd"/>',
  // 日の輪と波
  hayate: '<circle cx="12" cy="9" r="6.500"/><path d="M1 18c3-4 5-4 7.300 0 2.400-4 5-4 7.400 0 2.300-4 4.600-4 7.300 0M1 22c3-4 5-4 7.300 0 2.400-4 5-4 7.400 0 2.300-4 4.600-4 7.300 0" fill="none" stroke="currentColor" stroke-width="1.800"/>',
  // 窯の瓶と雲
  jinglan: '<path d="M9 1h6v3l-1 2c5 2 6 5 6 8 0 4-3 7-4 9H8c-1-2-4-5-4-9 0-3 1-6 6-8L9 4zm-2 13c1-3 4-3 5-1s-1 4-2 3M17 14c-1 3-4 3-5 2" fill-rule="evenodd"/><path d="M7 14c1-3 4-3 5-1 1 2 4 2 5 0" fill="none" stroke="#04101c" stroke-width="1.600"/>',
  // 雪の花
  nordhav: '<path d="M12 1v22M2.500 6.500l19 11M21.500 6.500l-19 11M9 3l3 3 3-3M9 21l3-3 3 3M3 10.500l4-1-1-4M21 13.500l-4 1 1 4M21 10.500l-4-1 1-4M3 13.500l4 1-1 4" fill="none" stroke="currentColor" stroke-width="1.700"/>',
  // 門の柱と冠
  arsenale: '<path d="M12 1l11 6v2H1V7zM3 11h4v8H3zM10 11h4v8h-4zM17 11h4v8h-4zM1 21h22v2H1z"/>',
  // 星人：六角の岩・しずくと波・爪・芽・結晶
  golm: '<path d="M7 1h10l5 8-5 8H7L2 9zM9 5L6.500 9 9 13h6l2.500-4L15 5zM5 19h14v3H5z" fill-rule="evenodd"/>',
  selk: '<path d="M12 1c4 6 6 8 6 11a6 6 0 0 1-12 0c0-3 2-5 6-11z"/><path d="M1 21c3-4 5-4 7.300 0 2.400-4 5-4 7.400 0 2.300-4 4.600-4 7.300 0" fill="none" stroke="currentColor" stroke-width="1.800"/>',
  vras: '<path d="M3 1c5 4 6 9 5 21C3 16 1 9 3 1zM21 1c-5 4-6 9-5 21 5-6 7-13 5-21zM12 4l2.500 8L12 22l-2.500-10z"/>',
  fiol: '<path d="M11 23V12C4 12 2 7 2 2c6 0 9 3 10 8 1-5 4-8 10-8 0 5-2 10-9 10v11z"/>',
  lume: '<path d="M12 0l5 9-5 15-5-15zM4 7l2 5-2 7-3-7zM20 7l3 5-3 7-2-7z"/>',
  // 星団：門（辺境）・風車（開拓）・渦（漂流帯）
  frontier: '<path d="M12 1l10 6v10l-10 6L2 17V7zM12 5L6 8.600v6.800l6 3.600 6-3.600V8.600z" fill-rule="evenodd"/>',
  home: '<path d="M11 11L4 4l6-3zM13 11l7-7 3 6zM13 13l7 7-6 3zM11 13l-7 7-3-6z"/><circle cx="12" cy="12" r="2"/>',
  drift: '<path d="M12 12c0-3 5-3 5 1 0 5-8 6-10 1C5 7 12 3 18 6" fill="none" stroke="currentColor" stroke-width="2.200"/><circle cx="20" cy="7" r="1.800"/><circle cx="4" cy="20" r="1.400"/>',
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
  lock: '<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>', route: '<circle cx="5" cy="18" r="2.500"/><circle cx="19" cy="6" r="2.500"/><path d="M7 17c8-1 2-9 10-10"/>', gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
};
export const emblem = (maker) => svg(EMBLEMS[maker], 'emblem');
export const kind = (line) => svg(KINDS[line], 'kind');
export const sign = (name) => svg(SIGNS[name], 'sign');
