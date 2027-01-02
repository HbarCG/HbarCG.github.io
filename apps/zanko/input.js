// AFTERGLOW：操作。マウスとキーボード、または指（画面のどこでもなぞると向きが変わり、右下に加速と弾）。
const held = new Set();
const state = { stick: null, x: 0, y: 0, mouse: { x: 0, y: 0, in: false }, click: false, missile: false, cancel: false, buttons: new Set() };
export const touch = matchMedia('(pointer: coarse)').matches;
const KEYS = { KeyW: 'boost', KeyS: 'brake', ArrowUp: 'pitchUp', ArrowDown: 'pitchDown', ArrowLeft: 'left', ArrowRight: 'right', KeyA: 'left', KeyD: 'right', ShiftLeft: 'boost', ShiftRight: 'boost', ControlLeft: 'brake', KeyX: 'brake', Space: 'fire' };

// onTap は、画面に軽く触れたとき（触れた敵を標的にする）
export function setup(stage, stickElement, onKey, onTap) {
  const knob = stickElement.firstElementChild;
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, select, textarea')) return;
    if (KEYS[e.code]) { held.add(KEYS[e.code]); if (e.code === 'Space' || e.code.startsWith('Arrow')) { if (!document.activeElement?.closest?.('#dock, #panel, #talk')) e.preventDefault(); } }
    if (!e.repeat) onKey(e.code, e);
  });
  addEventListener('keyup', (e) => held.delete(KEYS[e.code]));
  addEventListener('blur', () => { held.clear(); state.click = false; state.buttons.clear(); });
  stage.addEventListener('contextmenu', (e) => e.preventDefault());
  stage.addEventListener('pointerdown', (e) => {
    document.activeElement?.blur?.();
    if (e.pointerType === 'mouse') { if (e.button === 0) state.click = true; if (e.button === 2) state.missile = true; return; }
    if (state.stick !== null) return;
    state.stick = e.pointerId; state.from = { x: e.clientX, y: e.clientY, at: performance.now(), far: 0 }; stage.setPointerCapture(e.pointerId);
    stickElement.style.left = `${e.clientX}px`; stickElement.style.top = `${e.clientY}px`; stickElement.classList.add('on'); knob.style.transform = '';
  });
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { const r = Math.min(innerWidth, innerHeight) * 0.42; state.mouse = { x: (e.clientX - innerWidth / 2) / r, y: -(e.clientY - innerHeight / 2) / r, in: true }; return; }
    if (e.pointerId !== state.stick) return;
    const dx = e.clientX - state.from.x, dy = e.clientY - state.from.y, far = Math.hypot(dx, dy), max = 58, keep = state.from.far = Math.max(state.from.far, far), k = keep < 7 ? 0 : Math.min(1, far / max) / (far || 1);
    state.x = dx * k; state.y = -dy * k; knob.style.transform = `translate(${dx * k * max}px, ${dy * k * max}px)`;
  });
  const up = (e) => { if (e.pointerType === 'mouse') { if (e.button === 0) state.click = false; return; } if (e.pointerId === state.stick) { if (e.type === 'pointerup' && state.from.far < 10 && performance.now() - state.from.at < 300) onTap?.(e.clientX, e.clientY); state.stick = null; state.x = 0; state.y = 0; stickElement.classList.remove('on'); stickElement.style.left = ''; stickElement.style.top = ''; knob.style.transform = ''; } };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  document.documentElement.addEventListener('mouseleave', () => { state.mouse = { x: 0, y: 0, in: false }; });
  // 押しているあいだ効くボタン
  for (const button of document.querySelectorAll('[data-hold]')) {
    const name = button.dataset.hold;
    button.addEventListener('pointerdown', (e) => { e.preventDefault(); button.setPointerCapture(e.pointerId); state.buttons.add(name); button.classList.add('on'); });
    const off = () => { state.buttons.delete(name); button.classList.remove('on'); };
    button.addEventListener('pointerup', off); button.addEventListener('pointercancel', off); button.addEventListener('lostpointercapture', off); button.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}
export const press = (name) => { state[name] = true; };
export function release() { held.clear(); state.click = false; state.buttons.clear(); }

const curve = (v) => Math.sign(v) * Math.min(1, Math.abs(v)) ** 1.5;
const dead = (v, d) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
export function read(opts) {
  const has = (n) => held.has(n) || state.buttons.has(n);
  let x = 0, y = 0;
  if (state.stick !== null) { x = curve(state.x); y = curve(state.y); } else if (!touch && state.mouse.in) { x = curve(dead(state.mouse.x, 0.05)); y = curve(dead(state.mouse.y, 0.05)); }
  const kx = (has('right') ? 1 : 0) - (has('left') ? 1 : 0), ky = (has('pitchUp') ? 1 : 0) - (has('pitchDown') ? 1 : 0);
  if (kx) x = kx; if (ky) y = ky;
  if (opts.invert) y = -y;
  const out = { x, y, touch, throttle: 0, boost: has('boost'), brake: has('brake'), fire: has('fire') || state.click, missile: state.missile, autofire: opts.autofire ?? touch, cancel: state.cancel };
  state.missile = false; state.cancel = false;
  return out;
}
export const pointer = () => (touch || !state.mouse.in ? null : state.mouse);
