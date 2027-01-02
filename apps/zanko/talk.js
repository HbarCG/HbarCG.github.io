// AFTERGLOW：会話。港では画面いっぱいの会話、飛んでいるときは隅の通信、幕あいは縦書きの文章。
import { PEOPLE } from './story.js';
import { face } from './faces.js';
import { cue } from './audio.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
let wiped = () => false;
export const setWiped = (fn) => { wiped = fn; };
export const personOf = (who) => PEOPLE[who];

// 飛んでいるあいだの通信。返すのは、読むのにかかる秒数
let hide = null;
export function comm(who, text, tip, person = PEOPLE[who]) {
  const box = $('comm');
  box.innerHTML = `${face(person.face, wiped())}<div><b>${person.name}</b><p>${esc(text)}</p>${tip ? `<small>${esc(tip)}</small>` : ''}</div>`;
  box.hidden = false; box.classList.remove('in'); void box.offsetWidth; box.classList.add('in'); cue(person === PEOPLE.nana ? 'seven' : 'radio');
  clearTimeout(hide); const time = 1.5 + text.length * 0.085 + (tip ? 1.6 : 0); hide = setTimeout(() => { box.hidden = true; }, time * 1000 + 2600);
  return time;
}
export function closeComm() { clearTimeout(hide); $('comm').hidden = true; }

// 港での会話。終わると resolve する。flags に選択を残す
export function scene(lines, flags, pay) {
  return new Promise((done) => {
    const box = $('talk'); let queue = [...lines], typing = null, full = '', options = [];
    const body = () => $('talk-text');
    const finish = () => { clearInterval(typing); typing = null; if (body()) body().textContent = full; };
    const next = () => {
      if (typing) { finish(); return; }
      const line = queue.shift();
      if (!line) { box.hidden = true; box.onclick = null; removeEventListener('keydown', key); done(); return; }
      if (line.choose) { ask(line.choose); return; }
      const [who, text] = line, person = PEOPLE[who]; full = text; cue('page');
      box.className = person ? '' : 'plain';
      box.innerHTML = `<button type="button" class="skip" data-skip>とばす</button><div class="talk-body">${person ? face(person.face, wiped()) : ''}<div>${person ? `<p class="who"><b>${person.name}</b></p>` : ''}<p id="talk-text"></p></div></div><span class="more" aria-hidden="true"></span>`;
      box.setAttribute('aria-label', `${person ? `${person.name}。` : ''}${text}`);
      let i = 0; typing = setInterval(() => { i += 2; body().textContent = text.slice(0, i); if (i >= text.length) finish(); }, 30);
    };
    const ask = (list) => {
      options = list; box.className = 'asking';
      box.innerHTML = `<div class="choices">${list.map((c, i) => `<button type="button" data-pick="${i}">${esc(c.text)}</button>`).join('')}</div>`;
      box.querySelector('button').focus({ preventScroll: true });
    };
    const skip = () => { finish(); const stop = queue.findIndex((l) => l.choose); queue = stop < 0 ? [] : queue.slice(stop); next(); };
    box.onclick = (e) => {
      const pick = e.target.closest('[data-pick]');
      if (pick) { const c = options[+pick.dataset.pick]; Object.assign(flags, c.set || {}); if (c.money) pay(c.money); queue = [...(c.reply || []), ...queue]; next(); return; }
      if (e.target.closest('[data-skip]')) { skip(); return; }
      if (!box.classList.contains('asking')) next();
    };
    const key = (e) => { if ((e.code === 'Enter' || e.code === 'Space') && !box.classList.contains('asking')) { e.preventDefault(); next(); } };
    addEventListener('keydown', key);
    box.hidden = false; next();
  });
}

// 任務のとちゅうの選択。そのあいだ、時間は止まる
export function choice(list, done) {
  const box = $('talk'); box.className = 'asking'; box.hidden = false;
  box.innerHTML = `<div class="choices">${list.map((t, i) => `<button type="button" data-pick="${i}">${esc(t)}</button>`).join('')}</div>`;
  box.querySelector('button').focus({ preventScroll: true });
  box.onclick = (e) => { const b = e.target.closest('[data-pick]'); if (!b) return; box.hidden = true; box.onclick = null; done(+b.dataset.pick); };
}

// 縦書きの文章を1枚ずつ見せる（はじまりと終わり）
export function pages(list, { last = '' } = {}) {
  return new Promise((done) => {
    const box = $('pages'); let i = -1, timer = null; box.hidden = false;
    const next = () => { clearTimeout(timer); i += 1; if (i >= list.length) { box.hidden = true; box.onclick = null; removeEventListener('keydown', key); done(); return; } box.innerHTML = `<p class="${last && i === list.length - 1 ? 'big' : ''}">${esc(list[i]).replace(/\n/g, '<br>')}</p><small>タップで進む</small>`; timer = setTimeout(next, 3400 + list[i].length * 130); };
    const key = (e) => { if (e.code === 'Enter' || e.code === 'Space') next(); };
    box.onclick = next; addEventListener('keydown', key); next();
  });
}
export function chapterCard(no, title) { const box = $('chapter'); box.innerHTML = `<small>CHAPTER ${no}</small><b>${title}</b>`; box.hidden = false; box.classList.remove('in'); void box.offsetWidth; box.classList.add('in'); cue('chapter'); setTimeout(() => { box.hidden = true; }, 4600); }

let toastTimer = null; const waiting = [];
export function toast(text, kind = '') {
  if (kind === 'bad') cue('no'); waiting.push([text, kind]); if (toastTimer) return;
  const show = () => { const next = waiting.shift(); const box = $('toast'); if (!next) { box.hidden = true; toastTimer = null; return; } box.textContent = next[0]; box.className = next[1]; box.hidden = false; toastTimer = setTimeout(show, waiting.length > 2 ? 1100 : 2600); };
  show();
}
