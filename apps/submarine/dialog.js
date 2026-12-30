// 無音潜航：手前に出す窓（説明・選択・結果・箱の中身）。どの画面からも使う。
import * as A from './audio.js';

export const $ = (id) => document.getElementById(id);
export const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const buzz = (pattern) => { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch { /* 振動しない端末 */ } };

let closing = null;
let before = null;
export const isOpen = () => !$('dialog').hidden;

// html を窓に出す。onPress には、押されたボタンの data-* が渡る
export function dialog(html, { onPress = null, onClose = null, wide = '' } = {}) {
  before ||= document.activeElement;
  closing = onClose;
  $('dialog').innerHTML = `<div class="box ${wide}">${html}</div>`;
  $('dialog').hidden = false;
  $('dialog').onclick = onPress && ((event) => { const button = event.target.closest('button'); if (button && !button.disabled) { A.wake(); A.cue('tap'); onPress(button.dataset, button); } });
  const first = $('dialog').querySelector('.main') || $('dialog').querySelector('button');
  if (first) first.focus({ preventScroll: true });
}
export function closeDialog() {
  $('dialog').hidden = true;
  $('dialog').onclick = null;
  const then = closing;
  closing = null;
  if (before && before.isConnected) before.focus({ preventScroll: true });
  before = null;
  if (then) then();
}
export function choose(title, items, now, pick) {
  dialog(`<h2>${title}</h2><div class="picks">${items.map((one) => `<button type="button" data-id="${one.id}" aria-pressed="${String(one.id) === String(now)}" ${one.locked ? 'disabled' : ''}>${one.name}<small>${one.text || ''}</small></button>`).join('')}</div>`, { onPress: ({ id }) => { closeDialog(); pick(id); } });
}
