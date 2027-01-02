// AFTERGLOW：人物の絵。星を背にした影絵にして、ふちだけに光を当てる。
const SHOULDERS = {
  slim: 'M8 104 C10 84 26 77 40 74 L60 74 C74 77 90 84 92 104 Z',
  broad: 'M0 104 C2 80 20 73 39 70 L61 70 C80 73 98 80 100 104 Z',
  high: 'M10 104 C12 86 22 80 34 76 L35 60 L44 66 L56 66 L65 60 L66 76 C78 80 88 86 90 104 Z',
};
const HEAD = 'M35 42 C35 26 43 18 50 18 C57 18 65 26 65 42 C65 56 58 66 50 66 C42 66 35 56 35 42 Z M43 60 L57 60 L58 78 L42 78 Z';
// shape は影になる部分、extra は光る小物
const FACES = {
  nana: { sky: '#3f5a6a', rim: '#bfe6ff', shape: 'M16 104 L22 82 L40 76 L60 76 L78 82 L84 104 Z M44 66 L56 66 L56 80 L44 80 Z M28 30 C28 22 34 18 42 18 L60 18 C68 18 73 23 73 31 L73 56 C73 63 68 67 61 67 L40 67 C32 67 28 62 28 55 Z M66 18 L69 3 L71 3 L70 19 Z', extra: '<circle cx="45" cy="42" r="9" fill="#0b0d12"/><circle cx="45" cy="42" r="6.5" fill="var(--eye,#ffc76a)"/><circle cx="43" cy="40" r="2" fill="#fff"/><path d="M60 38h7M60 43h7M60 48h7" stroke="#bfe6ff" stroke-opacity=".5" stroke-width="1.4"/>' },
  garo: { sky: '#8a5230', rim: '#ffd29a', shape: `${SHOULDERS.broad} ${HEAD} M30 30 C32 14 68 14 70 30 L76 34 L76 37 L28 37 Z M36 46 C34 66 42 79 50 79 C58 79 66 66 64 46 C60 56 40 56 36 46 Z`, extra: '' },
  mitsu: { sky: '#7a5a34', rim: '#ffe0a8', shape: `${SHOULDERS.slim} ${HEAD} M33 42 C30 22 42 13 50 13 C60 13 70 22 67 42 C62 28 40 27 33 42 Z M42 12 a9 9 0 1 0 17 0 a9 9 0 1 0 -17 0`, extra: '<g fill="none" stroke="#ffe0a8" stroke-width="1.3"><circle cx="43" cy="42" r="5"/><circle cx="57" cy="42" r="5"/><path d="M48 42h4"/></g>' },
  balk: { sky: '#5d5138', rim: '#ffe3a0', shape: `${SHOULDERS.broad} ${HEAD} M30 34 C30 12 70 12 70 34 L74 38 L26 38 Z M38 52 C38 70 62 70 62 52 C58 60 42 60 38 52 Z`, extra: '<circle cx="50" cy="23" r="5" fill="#fff0c0"/><circle cx="50" cy="23" r="11" fill="#fff0c0" opacity=".25"/>' },
  goggles: { sky: '#2f6a5a', rim: '#d8ffce', shape: `${SHOULDERS.slim} ${HEAD} M33 46 C28 20 42 12 52 13 C66 14 72 28 66 46 C66 34 60 30 52 31 C42 32 36 34 33 46 Z M30 78 C36 66 64 66 70 78 L82 96 L64 88 L34 88 Z`, extra: '<path d="M35 27 C42 22 58 22 65 27 L64 33 C58 29 42 29 36 33 Z" fill="#0b0d12" stroke="#d8ffce" stroke-width="1.2"/><path d="M40 28 l6 -2M54 26l6 2" stroke="#fff" stroke-width="1.6"/>' },
  sein: { sky: '#5a6ea0', rim: '#eef3ff', shape: `${SHOULDERS.high} ${HEAD} M34 38 C33 20 44 15 52 15 C63 15 68 24 66 38 C64 30 60 26 54 26 C46 26 38 28 34 38 Z`, extra: '<path d="M44 84 L56 84 M50 78 L50 98" stroke="#d2a748" stroke-width="1.4"/><circle cx="50" cy="84" r="3.4" fill="#d2a748"/>' },
  lise: { sky: '#3d5f95', rim: '#d6f0ff', shape: `${SHOULDERS.high} ${HEAD} M33 48 C28 20 42 13 50 13 C60 13 72 22 67 48 C66 36 62 28 50 28 C40 28 35 36 33 48 Z M62 20 C80 22 84 44 78 68 C78 48 74 36 62 32 Z`, extra: '<path d="M26 86l10 -4M26 91l10 -4" stroke="#d2a748" stroke-width="1.6"/>' },
  doga: { sky: '#7a2f22', rim: '#ff9f70', shape: `${SHOULDERS.broad} ${HEAD} M32 40 C32 18 68 18 68 40 L66 34 C60 28 40 28 34 34 Z M12 84 L4 60 L24 76 Z M88 84 L96 60 L76 76 Z`, extra: '<path d="M39 50 L61 50 L58 66 L50 70 L42 66 Z" fill="#0b0d12" stroke="#ff9f70" stroke-width="1.2"/><path d="M45 54v9M50 54v11M55 54v9" stroke="#ff9f70" stroke-width="1.2"/>' },
  yuno: { sky: '#8a6f9c', rim: '#fff0dc', shape: `${SHOULDERS.slim} ${HEAD} M31 74 C24 48 28 14 50 13 C72 14 76 48 69 74 C66 62 66 48 64 36 C58 30 46 28 37 36 C35 48 35 62 31 74 Z`, extra: '<path d="M30 88h14" stroke="#fff0dc" stroke-width="1.4"/>' },
  cap: { sky: '#3f7a5a', rim: '#e4ffd0', shape: `${SHOULDERS.slim} ${HEAD} M32 32 C32 14 66 14 67 32 L82 35 L81 38 L32 36 Z`, extra: '' },
  scarf: { sky: '#7a5240', rim: '#ffd9b8', shape: `${SHOULDERS.slim} ${HEAD} M33 40 C31 18 46 12 54 15 C68 16 70 30 66 42 C60 30 42 28 33 40 Z M34 62 C40 70 60 70 66 62 L70 78 C58 86 42 86 30 78 Z M30 78 L20 102 L34 96 Z`, extra: '' },
  mask: { sky: '#4a4a58', rim: '#cfd6ea', shape: `${SHOULDERS.broad} ${HEAD} M33 42 C30 16 70 16 67 42 C60 34 40 34 33 42 Z`, extra: '<path d="M36 44h28v6h-28z" fill="#ff8a5a" opacity=".85"/>' },
  officer: { sky: '#4f6896', rim: '#e4ecff', shape: `${SHOULDERS.high} ${HEAD} M28 30 C34 12 66 12 72 30 L70 37 L30 37 Z`, extra: '<path d="M46 27h8" stroke="#d2a748" stroke-width="2.4"/>' },
  braid: { sky: '#6a3558', rim: '#ffc6d8', shape: `${SHOULDERS.slim} ${HEAD} M32 48 C27 18 44 12 52 13 C68 14 73 30 67 48 C64 34 56 28 48 30 C40 32 35 38 32 48 Z M64 36 C74 48 70 58 76 68 C70 76 78 84 72 96 C66 86 70 78 66 70 C70 60 62 50 64 36 Z`, extra: '<circle cx="36" cy="54" r="2" fill="#ffe08a"/>' },
  machine: { sky: '#566058', rim: '#dce8c8', shape: 'M12 104 L18 80 L38 74 L62 74 L82 80 L88 104 Z M42 62 L58 62 L58 78 L42 78 Z M32 24 L68 24 L72 32 L70 62 L30 62 L28 32 Z', extra: '<path d="M35 38h30v8h-30z" fill="#0b0d12"/><circle cx="43" cy="42" r="2.8" fill="#c8ff9a"/><circle cx="57" cy="42" r="2.8" fill="#c8ff9a"/>' },
};
export function face(id, wiped = false) {
  const f = FACES[id] || FACES.cap;
  const key = `f${id}`;
  return `<svg class="face" viewBox="0 0 100 100" aria-hidden="true"${id === 'nana' && wiped ? ' style="--eye:#9fd8ff"' : ''}><defs><radialGradient id="${key}" cx="76%" cy="22%" r="95%"><stop offset="0" stop-color="${f.rim}"/><stop offset=".14" stop-color="${f.sky}"/><stop offset="1" stop-color="#0e0d12"/></radialGradient></defs><rect width="100" height="100" fill="url(#${key})"/><path d="${f.shape}" fill="${f.rim}"/><path d="${f.shape}" fill="#14131a" transform="translate(-1.7 1.3)"/>${f.extra}</svg>`;
}
