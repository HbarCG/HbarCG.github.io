'use strict';

/*
 * のっとり鉄道：3Dの盤面（ブラウザ標準の WebGL2 だけで描く。ライブラリは使わない）
 *
 * しくみ
 *   - 部品は「回転体」1種類の作り方（lathe）でまとめて作る。4角なら箱、6角ならマス、とがらせれば山や屋根
 *   - 毎コマ put(部品, 位置, 大きさ, 色…) で並べ直し、部品ごとに一括で描く
 *   - 太陽から見た奥行きを先に描いておき、影をつける
 *   - 数字は読みやすさのため3Dにせず、HTMLの文字を盤面に重ねる（place3 で位置を計算）
 */
const View3D = (() => {
  const S3 = Math.sqrt(3);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let gl, canvas, layer, program, shadowProgram, shadowMap, shadowBuffer;
  let state = null, running = false, raf = 0, last = 0, now = 0;
  let camera = null, center = [0, 0], fitKey = '';
  let anims = {}, bits = [], rings = [], beams = [], trains = [], shake = 0, party = null;

  /* ---------- 行列（列優先の4×4） ---------- */
  const mul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    return o;
  };
  const sub = (a, b) => a.map((x, i) => x - b[i]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const look = (eye, to) => {
    const z = unit(sub(eye, to)), x = unit(cross([0, 1, 0], z)), y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
  };
  const perspective = (fov, aspect, n, f) => {
    const t = 1 / Math.tan(fov / 2);
    return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
  };
  const ortho = (s, n, f) => new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]);

  /* ---------- 部品 ---------- */
  // profile は [半径, 高さ] を下から上へ並べたもの。それを n 角形に回して立体にする
  function lathe(profile, n, turn = 0) {
    const out = [];
    for (let k = 0; k + 1 < profile.length; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1];
      for (let i = 0; i < n; i++) {
        const a = ((i + turn) / n) * Math.PI * 2, b = ((i + 1 + turn) / n) * Math.PI * 2, m = (a + b) / 2;
        const slope = Math.cos(Math.PI / n);
        const [nx, ny, nz] = unit([(y1 - y0) * Math.cos(m), (r0 - r1) * slope, (y1 - y0) * Math.sin(m)]);
        const p = (r, y, t) => [r * Math.cos(t), y, r * Math.sin(t), nx, ny, nz];
        out.push(...p(r0, y0, a), ...p(r0, y0, b), ...p(r1, y1, b), ...p(r0, y0, a), ...p(r1, y1, b), ...p(r1, y1, a));
      }
    }
    return new Float32Array(out);
  }
  const SHAPES = {
    box: lathe([[0, 0], [Math.SQRT1_2, 0], [Math.SQRT1_2, 1], [0, 1]], 4, 0.5),
    roof: lathe([[0, 0], [Math.SQRT1_2, 0], [0, 1]], 4, 0.5),
    hex: lathe([[0.97, -1], [0.97, -0.07], [0.9, 0], [0, 0]], 6, 0.5),
    disc: lathe([[1, 0], [1, 0.75], [0.9, 1], [0, 1]], 24),
    hill: lathe([[1, 0], [0.62, 0.42], [0.34, 0.72], [0, 1]], 7),
    ball: lathe([[0, -1], [0.7, -0.7], [1, 0], [0.7, 0.7], [0, 1]], 8),
    ring: lathe([[0.86, 0], [1, 0], [1, 1], [0.86, 1], [0.86, 0]], 36),
    sea: lathe([[60, 0], [0, 0]], 4),
  };
  const STRIDE = 12; // 位置3・大きさ3・回転2・色3・種類1
  const meshes = {};

  const hexColor = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const C = Object.fromEntries(Object.entries({
    grass: '#a9cf6a', earth: '#9a6b42', sea: '#1d8fae', white: '#ffffff', ink: '#2b2a28', rock: '#8d8478', snow: '#ffffff',
    leaf: '#4c9a45', trunk: '#7a5230', gold: '#ffd02e', rail: '#e9e4d6', wall: '#fff6e2', tower: '#6b7f99', water: '#5fd0e0', stone: '#8c897f',
    center: '#f3b3bd', onsen: '#ffc987', castle: '#d6d1bf', express: '#9fdcf0',
  }).map(([k, v]) => [k, hexColor(v)]));

  // kind: 0 ふつう ／ 0〜1 自分で光る強さ ／ 2 窓あかりのあるビル ／ 3 海
  function put(shape, x, y, z, sx, sy, sz, color, kind = 0, ry = 0, rx = 0) {
    const m = meshes[shape];
    if ((m.count + 1) * STRIDE > m.data.length) return;
    m.data.set([x, y, z, sx, sy, sz, ry, rx, color[0], color[1], color[2], kind], m.count++ * STRIDE);
  }

  /* ---------- WebGL の準備 ---------- */
  const MOVE = `
    layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal;
    layout(location=2) in vec3 iPos; layout(location=3) in vec3 iSize; layout(location=4) in vec2 iRot; layout(location=5) in vec4 iColor;
    vec3 turn(vec3 p){
      float c=cos(iRot.y), s=sin(iRot.y); p=vec3(p.x, c*p.y-s*p.z, s*p.y+c*p.z);
      c=cos(iRot.x); s=sin(iRot.x); return vec3(c*p.x+s*p.z, p.y, -s*p.x+c*p.z);
    }`;
  const VS = `#version 300 es
    ${MOVE}
    uniform mat4 uView, uSun; out vec3 vNormal, vWorld; out vec4 vSun, vColor;
    void main(){
      vec3 w=turn(aPos*iSize)+iPos; vWorld=w; vNormal=turn(aNormal/max(iSize,vec3(.001))); vColor=iColor;
      vSun=uSun*vec4(w,1.); gl_Position=uView*vec4(w,1.);
    }`;
  const FS = `#version 300 es
    precision highp float; precision highp sampler2DShadow;
    in vec3 vNormal, vWorld; in vec4 vSun, vColor; out vec4 color;
    uniform sampler2DShadow uShadow; uniform vec3 uSunDir, uEye; uniform float uTime;
    void main(){
      vec3 n=normalize(vNormal), base=vColor.rgb, eye=normalize(uEye-vWorld);
      float kind=vColor.a, glow=kind<=1.?kind:0., shine=.12;
      if(kind>2.5){ // 海：波で面をゆらし、日の光をきらめかせる
        vec2 p=vWorld.xz; float t=uTime;
        n=normalize(vec3(.10*sin(p.x*2.1+t)+.07*sin(p.y*3.7-t*1.3), 1., .10*cos(p.y*2.3+t*.8)+.07*sin((p.x+p.y)*3.1+t)));
        base=mix(base, vec3(.35,.80,.84), smoothstep(12.,5.,length(p))*.55); shine=1.1;
      }
      float d=max(dot(n,uSunDir),0.), light=0.;
      vec3 s=vSun.xyz/vSun.w*.5+.5; s.z-=.0022;
      for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) light+=texture(uShadow, vec3(s.xy+vec2(x,y)/1536., s.z));
      light/=9.;
      vec3 sky=mix(vec3(.30,.28,.38), vec3(.40,.46,.58), n.y*.5+.5);
      vec3 c=base*(sky+vec3(.74,.64,.46)*d*light);
      c+=vec3(1.,.9,.65)*pow(max(dot(reflect(-uSunDir,n),eye),0.),40.)*shine*light;
      if(kind>1.5&&kind<2.5&&abs(n.y)<.5){ // ビルの窓
        vec2 g=vec2((vWorld.x+vWorld.z)*9., vWorld.y*8.), f=fract(g);
        float on=step(.25,f.x)*step(.35,f.y)*step(.35,fract(sin(dot(floor(g),vec2(12.9,78.2)))*43758.));
        c=mix(c, vec3(1.,.86,.45), on*.9);
      }
      c=mix(c, base*1.12, glow);
      color=vec4(c,1.);
    }`;
  const SHADOW_VS = `#version 300 es
    ${MOVE}
    uniform mat4 uSun; void main(){ gl_Position=uSun*vec4(turn(aPos*iSize)+iPos,1.); }`;

  function build(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const names = {};
    for (const u of ['uView', 'uSun', 'uShadow', 'uSunDir', 'uEye', 'uTime']) names[u] = gl.getUniformLocation(p, u);
    return { p, u: names };
  }

  // 使えない端末では false を返す（game.js が平面の盤面に切り替える）
  function init(canvasEl, layerEl, onLost) {
    if (gl) return true;
    canvas = canvasEl;
    layer = layerEl;
    try {
      gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
      if (!gl) return false;
      program = build(VS, FS);
      shadowProgram = build(SHADOW_VS, '#version 300 es\nprecision mediump float; void main(){}');
      for (const [name, verts] of Object.entries(SHAPES)) {
        const m = { verts: verts.length / 6, count: 0, data: new Float32Array(STRIDE * 1600), vao: gl.createVertexArray(), buf: gl.createBuffer() };
        gl.bindVertexArray(m.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
        [[0, 0], [1, 12]].forEach(([k, off]) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 24, off); });
        gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
        gl.bufferData(gl.ARRAY_BUFFER, m.data.byteLength, gl.DYNAMIC_DRAW);
        [[2, 3, 0], [3, 3, 12], [4, 2, 24], [5, 4, 32]].forEach(([k, size, off]) => {
          gl.enableVertexAttribArray(k);
          gl.vertexAttribPointer(k, size, gl.FLOAT, false, STRIDE * 4, off);
          gl.vertexAttribDivisor(k, 1);
        });
        meshes[name] = m;
      }
      shadowMap = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, shadowMap);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, 1536, 1536, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      shadowBuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowBuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
      gl.enable(gl.DEPTH_TEST);
      canvas.addEventListener('webglcontextlost', () => { stop(); gl = null; onLost(); });
      return true;
    } catch (err) {
      console.warn('3D表示を使えません', err);
      gl = null;
      return false;
    }
  }

  /* ---------- 位置とカメラ ---------- */
  const at = (i) => {
    const g = state.game, r = Math.floor(i / g.cols), c = i % g.cols;
    return [S3 * (c + (r % 2) / 2) - center[0], 1.5 * r - center[1]];
  };

  function project([x, y, z], m = camera.m) {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w];
  }

  function aim(dist, side, shift, sx = 0, sy = 0) {
    const pitch = 1.06, aspect = canvas.width / canvas.height;
    const flat = Math.cos(pitch) * dist;
    const to = [sx, sy, shift];
    const eye = [sx + Math.sin(side) * flat, sy + Math.sin(pitch) * dist, shift + Math.cos(side) * flat];
    return { eye, m: mul(perspective(0.42, aspect, 1, 150), look(eye, to)) };
  }

  // 盤面がちょうど収まる距離と前後の位置を探す
  let dist = 40, shift = 0;
  function fit() {
    const g = state.game;
    const scale = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * scale)), h = Math.max(1, Math.round(canvas.clientHeight * scale));
    const key = [w, h, g.cols, g.rows].join();
    if (key === fitKey) return;
    fitKey = key;
    canvas.width = w;
    canvas.height = h;
    center = [(S3 * (g.cols - 0.5)) / 2, (1.5 * (g.rows - 1)) / 2];
    const x = (S3 * (g.cols + 0.5)) / 2, z = center[1] + 1;
    const points = [[-x, 0, z], [x, 0, z], [-x, 0.7, -z], [x, 0.7, -z]];
    let lo = 8, hi = 140;
    for (let k = 0; k < 24; k++) {
      dist = (lo + hi) / 2;
      let a = -8, b = 8;
      for (let j = 0; j < 16; j++) { // 上下の余白をそろえる
        shift = (a + b) / 2;
        const m = aim(dist, 0, shift).m;
        const sum = project(points[0], m)[1] + project(points[2], m)[1];
        if (sum > 0) b = shift; else a = shift;
      }
      const m = aim(dist, 0, shift).m;
      if (points.every((p) => project(p, m).every((v) => Math.abs(v) < 0.985))) hi = dist; else lo = dist;
    }
  }

  /* ---------- 動き ---------- */
  const DROP = 0.42, FLIP = 0.5;
  const rand = (i, k) => { const v = Math.sin(i * 91.7 + k * 47.3) * 9999; return v - Math.floor(v); };

  // いま画面に見えている持ち主（乗っ取りの動きの途中では、前の持ち主）
  function shownOwner(i) {
    const a = anims[i];
    if (a && now < a.t + (a.kind === 'drop' ? DROP * 0.9 : FLIP / 2)) return a.from;
    return state.game.cells[i].owner;
  }

  function burst(x, y, z, colors, n, speed, size = 0.1, gravity = 7) {
    if (calm) return;
    for (let k = 0; k < n && bits.length < 700; k++) {
      const a = Math.random() * Math.PI * 2, u = Math.random();
      bits.push({ x, y, z, vx: Math.cos(a) * speed * u, vz: Math.sin(a) * speed * u, vy: speed * (0.7 + Math.random()), size: size * (0.6 + Math.random() * 0.8), color: colors[k % colors.length], life: 1, fade: 0.8 + Math.random() * 0.7, gravity, spin: Math.random() * 9 });
    }
  }

  function float(i, text, cls, delay) {
    const [x, z] = at(i), [px, py] = project([x, 0.9, z]);
    const el = document.createElement('span');
    el.className = `float ${cls}`;
    el.textContent = text;
    el.style.left = `${(px + 1) * 50}%`;
    el.style.top = `${(1 - py) * 50}%`;
    el.style.animationDelay = `${delay}s`;
    el.addEventListener('animationend', () => el.remove());
    layer.parentNode.append(el);
  }

  // 1手ぶんの演出。game は打ったあと、before は打つ前の盤面
  function play(i, e, before, owner) {
    if (calm || !running) return;
    const later = (s, f) => { queue.push({ t: now + s, f }); };
    const mine = state.teams[owner], cells = state.game.cells, kind = cells[i].kind;
    const [x, z] = at(i);
    anims = { [i]: { kind: 'drop', t: now, from: -1 } };
    later(DROP * 0.9, () => {
      shake = 0.16 + e.taken.length * 0.07;
      rings.push({ x, z, t: now, color: mine, size: 1.9 });
      burst(x, 0.1, z, [C.wall, C.earth, C.grass], 22, 2.6, 0.09);
      if (kind === 'onsen') { burst(x, 0.3, z, [C.water, C.white], 60, 4.6, 0.11); float(i, '＋5', 'plus', 0); }
      if (kind === 'castle') burst(x, 0.6, z, [C.gold], 34, 3.4, 0.09);
      if (kind === 'center') burst(x, 0.6, z, [C.gold, C.center], 40, 4, 0.09);
      if (kind === 'express') {
        for (const n of Nottori.reach(state.game, i)) beams.push({ a: [x, z], b: at(n), t: now, color: mix(mine, C.white, 0.5) });
      }
    });
    e.taken.forEach((n, k) => {
      const d = DROP + 0.12 + k * 0.16;
      anims[n] = { kind: 'flip', t: now + d, from: before.cells[n].owner };
      float(n, 'のっとり！', 'take', d + FLIP / 2);
      later(d + FLIP / 2, () => {
        const [tx, tz] = at(n);
        shake = Math.max(shake, 0.14);
        rings.push({ x: tx, z: tz, t: now, color: C.gold, size: 1.5 });
        burst(tx, 0.6, tz, [mine, C.gold, C.white, state.teams[before.cells[n].owner]], 46, 4.4);
      });
    });
    e.linked.forEach((n, k) => {
      const d = DROP + 0.05 + k * 0.08;
      float(n, '＋1', 'plus', d);
      later(d, () => { const [tx, tz] = at(n); rings.push({ x: tx, z: tz, t: now, color: mine, size: 1.1 }); });
    });
    if (e.taken.length >= 2) {
      const b = document.createElement('div');
      b.className = 'banner';
      b.style.background = state.colors[owner];
      b.textContent = `${e.taken.length}駅 のっとり！`;
      b.addEventListener('animationend', () => b.remove());
      layer.parentNode.append(b);
    }
  }
  let queue = [];

  // 終局の花火
  function finish(owner) { party = calm ? null : { t: now, next: now + 1, color: state.teams[owner] }; }

  /* ---------- 盤面を並べる ---------- */
  const lift = (i) => (i * 7 % 5) * 0.025; // マスの高さを少しだけ不ぞろいに

  function station(x, y, z, owner, v, kind, size = 1, rx = 0, glow = 0) {
    const team = state.teams[owner], roof = mix(team, C.white, 0.12);
    const s = size, b = (shape, dx, dy, dz, sx, sy, sz, c, k = glow, ry = 0) => put(shape, x + dx * s, y + dy * s, z + dz * s, sx * s, sy * s, sz * s, c, k, ry, rx);
    b('disc', 0, 0, 0, 0.74, 0.1, 0.74, C.white);
    b('disc', 0, 0.05, 0, 0.66, 0.1, 0.66, team);
    const h = 0.26 + Math.min(v, 30) * 0.03; // 数字が大きいほど背の高い駅
    if (kind === 'castle') {
      b('box', 0, 0.1, -0.3, 0.86, 0.24, 0.56, C.stone);
      [[0.62, 0.34], [0.46, 0.62], [0.3, 0.9]].forEach(([w, dy]) => {
        b('box', 0, dy, -0.3, w, 0.18, w * 0.72, C.wall);
        b('roof', 0, dy + 0.16, -0.3, w * 1.5, 0.2, w * 1.15, roof);
      });
      b('ball', 0, 1.27, -0.3, 0.05, 0.05, 0.05, C.gold, 0.6);
      return;
    }
    if (kind === 'center') {
      b('box', -0.42, 0.08, -0.34, 0.22, 0.85 + rand(v, 1) * 0.3, 0.22, C.tower, 2);
      b('box', 0.42, 0.08, -0.36, 0.2, 1.05, 0.2, C.tower, 2);
    }
    b('box', 0, 0.12, -0.3, 0.6, h * 0.55, 0.36, C.wall, glow || 2);
    b('roof', 0, 0.12 + h * 0.55, -0.3, 0.78, 0.16, 0.5, roof);
    b('box', 0, 0.12 + h * 0.55, -0.3, 0.2, h * 0.55, 0.2, C.wall);
    b('roof', 0, 0.12 + h * 1.1, -0.3, 0.32, 0.24, 0.32, roof);
  }

  function scenery(i, kind, x, y, z) {
    if (kind === 'center') {
      [[-0.45, -0.3, 0.75], [-0.12, -0.45, 1.25], [0.2, -0.3, 0.95], [0.48, -0.38, 0.6]].forEach(([dx, dz, h]) => put('box', x + dx, y, z + dz, 0.25, h, 0.25, C.tower, 2));
    } else if (kind === 'onsen') {
      put('disc', x, y, z - 0.28, 0.5, 0.1, 0.38, C.stone);
      put('disc', x, y + 0.04, z - 0.28, 0.4, 0.08, 0.29, C.water, 0.5);
      for (let k = 0; k < 4; k++) { // 湯けむり
        const t = (now * 0.35 + k / 4 + rand(i, k)) % 1;
        const s = Math.sin(t * Math.PI) * 0.13;
        put('ball', x + Math.sin(k * 2.4 + now) * 0.16, y + 0.15 + t * 0.95, z - 0.28, s, s, s, C.white, 0.7);
      }
    } else if (kind === 'castle') {
      put('box', x, y, z - 0.28, 0.9, 0.22, 0.6, C.stone);
      [-0.36, 0, 0.36].forEach((dx) => put('box', x + dx, y + 0.22, z - 0.28, 0.18, 0.16, 0.5, C.stone));
      put('box', x + 0.36, y + 0.3, z - 0.28, 0.03, 0.75, 0.03, C.ink);
      put('box', x + 0.2, y + 0.8, z - 0.28, 0.3, 0.2, 0.02, C.gold, 0.4);
    } else if (kind === 'express') {
      [-1, 0, 1].forEach((k) => { // 三方向に伸びる線路と、流れる光
        const a = (k * Math.PI) / 3;
        put('box', x, y, z, 1.4, 0.05, 0.16, C.stone, 0, a);
        put('box', x, y + 0.04, z, 1.4, 0.03, 0.05, C.white, 0.5, a);
        const t = ((now * 0.8 + k * 0.33) % 1) * 1.3 - 0.65;
        put('ball', x + Math.cos(a) * t, y + 0.1, z - Math.sin(a) * t, 0.08, 0.08, 0.08, C.gold, 1);
      });
    } else if (rand(i, 9) > 0.35) {
      for (let k = 0; k < 1 + Math.floor(rand(i, 5) * 3); k++) {
        const tx = x + (rand(i, k) - 0.5) * 0.9, tz = z - 0.4 + rand(i, k + 3) * 0.7, s = 0.75 + rand(i, k + 6) * 0.5;
        put('box', tx, y, tz, 0.06, 0.16, 0.06, C.trunk);
        put('hill', tx, y + 0.1 * s, tz, 0.17 * s, 0.42 * s, 0.17 * s, C.leaf);
      }
    }
  }

  function runTrains(dt) {
    const g = state.game;
    const near = (i, o) => Nottori.neighbors(i, g.cols, g.rows).filter((n) => shownOwner(n) === o);
    const alive = (t) => [t.back, t.from, t.to].every((i) => shownOwner(i) === t.owner);
    trains = trains.filter(alive);
    state.teams.forEach((_, o) => {
      const hubs = g.cells.flatMap((c, i) => (shownOwner(i) === o && near(i, o).length ? [i] : []));
      const want = Math.min(3, Math.ceil(hubs.length / 5));
      if (trains.filter((t) => t.owner === o).length < want) {
        const from = hubs[Math.floor(Math.random() * hubs.length)], next = near(from, o);
        trains.push({ owner: o, back: next[next.length - 1], from, to: next[0], p: 0 });
      }
    });
    for (const t of trains) {
      if (!calm) t.p += dt * 0.55;
      if (t.p >= 1) {
        const ways = near(t.to, t.owner).filter((n) => n !== t.from);
        const to = ways.length ? ways[Math.floor(Math.random() * ways.length)] : t.from;
        Object.assign(t, { back: t.from, from: t.to, to, p: t.p - 1 });
      }
      [0, 0.36].forEach((gap, car) => {
        const q = t.p - gap;
        const [a, b, u] = q >= 0 ? [at(t.from), at(t.to), q] : [at(t.back), at(t.from), 1 + q];
        const x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, ry = Math.atan2(a[1] - b[1], b[0] - a[0]);
        const team = state.teams[t.owner];
        put('box', x, 0.24, z, 0.58, 0.24, 0.28, team, 0.25, ry);
        put('box', x, 0.36, z, 0.59, 0.08, 0.29, C.white, 0.7, ry);
        put('box', x, 0.48, z, 0.5, 0.04, 0.2, C.white, 0.2, ry);
        if (!car) put('ball', x + Math.cos(ry) * 0.29, 0.3, z - Math.sin(ry) * 0.29, 0.05, 0.05, 0.05, C.gold, 1);
      });
    }
  }

  function arrange(dt) {
    const { game: g, target, hit, turn } = state;
    put('sea', 0, -0.55, 0, 1, 1, 1, C.sea, 3);
    g.cells.forEach((c, i) => {
      const [x, z] = at(i), y = lift(i);
      const o = shownOwner(i);
      let top = C[c.kind] || C.grass;
      if (c.kind === 'plain') top = mix(top, C.leaf, rand(i, 2) * 0.22);
      if (c.kind === 'hill') top = mix(C.grass, C.rock, 0.4);
      if (o >= 0) top = mix(top, state.teams[o], 0.5);
      put('hex', x, y - 0.16, z, 1, 0.85, 1, C.earth);
      put('hex', x, y, z, 1, 0.17, 1, top, i === target ? 0.5 : 0);
      if (c.kind === 'hill') {
        [[-0.34, 0.1, 0.5, 0.75], [0.12, -0.12, 0.62, 1.3], [0.48, 0.2, 0.36, 0.6]].forEach(([dx, dz, r, h]) => {
          put('hill', x + dx, y, z + dz, r, h, r, C.rock, 0, i);
          if (h > 0.7) put('hill', x + dx, y + h * 0.66, z + dz, r * 0.42, h * 0.36, r * 0.42, C.snow, 0.2, i);
        });
        return;
      }
      const a = anims[i];
      if (a && a.kind === 'drop' && now < a.t + DROP * 1.6) { // 空から落ちて、少しはずむ
        const t = (now - a.t) / (DROP * 0.9);
        const h = t < 1 ? 7 * (1 - t * t) : 0.35 * Math.sin(Math.min(1, (t - 1) * 1.6) * Math.PI);
        station(x, y + h, z, c.owner, c.v, c.kind);
        return;
      }
      if (a && a.kind === 'flip' && now > a.t && now < a.t + FLIP) { // 宙返りして色が変わる
        const t = (now - a.t) / FLIP;
        station(x, y + Math.sin(t * Math.PI) * 1.1, z, o, c.v, c.kind, 1, t * Math.PI * 2);
        return;
      }
      if (o >= 0) {
        station(x, y, z, o, c.v, c.kind);
        if (i === g.last) put('ring', x, y + 0.02, z, 0.86, 0.09, 0.86, C.white, 0.9);
      } else if (i === target) {
        station(x, y + 0.12 + Math.sin(now * 5) * 0.08, z, turn, hit.v, c.kind, 1, 0, 0.35);
        put('ring', x, y + 0.03, z, 0.9, 0.07, 0.9, C.white, 1);
      } else scenery(i, c.kind, x, y, z);
      if (hit.taken.includes(i)) {
        const s = 0.9 + Math.sin(now * 7) * 0.06;
        put('ring', x, y + 0.2, z, s, 0.12, s, state.teams[turn], 0.6);
        put('ring', x, y + 0.36, z, s, 0.05, s, C.gold, 1);
      }
      if (hit.linked.includes(i)) put('ring', x, y + 0.2, z, 0.86, 0.07, 0.86, C.white, 1);
    });

    // となり合う自分の駅をつなぐ高架の線路
    g.cells.forEach((c, i) => {
      const o = shownOwner(i);
      if (o < 0) return;
      for (const n of Nottori.neighbors(i, g.cols, g.rows)) {
        if (n < i || shownOwner(n) !== o) continue;
        const [x, z] = at(i), [x2, z2] = at(n), ry = Math.atan2(z - z2, x2 - x), mx = (x + x2) / 2, mz = (z + z2) / 2;
        put('box', mx, 0.08, mz, S3, 0.12, 0.3, C.rail, 0, ry);
        put('box', mx, 0.19, mz, S3, 0.035, 0.17, state.teams[o], 0.2, ry);
      }
    });
    runTrains(dt);

    rings = rings.filter((r) => now - r.t < 0.6);
    for (const r of rings) { const t = (now - r.t) / 0.6, s = 0.5 + r.size * Math.sqrt(t); put('ring', r.x, 0.15, r.z, s, 0.16 * (1 - t), s, r.color, 1); }
    beams = beams.filter((b) => now - b.t < 0.7);
    for (const b of beams) {
      const t = (now - b.t) / 0.7, u = Math.min(1, t * 3), w = 0.24 * (1 - t);
      const dx = (b.b[0] - b.a[0]) * u, dz = (b.b[1] - b.a[1]) * u;
      put('box', b.a[0] + dx / 2, 0.45, b.a[1] + dz / 2, Math.hypot(dx, dz), w, w, b.color, 1, Math.atan2(-dz, dx));
    }
    if (party && now > party.next && now < party.t + 9) {
      party.next = now + 0.35;
      burst((Math.random() - 0.5) * 9, 2 + Math.random() * 2, (Math.random() - 0.5) * 10, [party.color, C.gold, C.white], 48, 3.6, 0.11, 4);
    }
    for (const p of bits) {
      p.life -= dt * p.fade;
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.05 && p.vy < 0) { p.y = 0.05; p.vy *= -0.4; }
      const s = p.size * Math.min(1, Math.max(0, p.life) * 2);
      put('box', p.x, p.y, p.z, s, s, s * 0.5, p.color, 0.55, p.spin * p.life, p.spin * p.life);
    }
    bits = bits.filter((p) => p.life > 0);
  }

  /* ---------- 描く ---------- */
  const SUN = unit([-0.55, 0.95, 0.35]);
  const sunView = mul(ortho(13, 1, 60), look(SUN.map((v) => v * 30), [0, 0, 0]));

  function drawAll(skipSea) {
    for (const [name, m] of Object.entries(meshes)) {
      if (!m.count || (skipSea && name === 'sea')) continue;
      gl.bindVertexArray(m.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, m.verts, m.count);
    }
  }

  function frame(ms) {
    raf = requestAnimationFrame(frame);
    const busy = bits.length || rings.length || queue.length || Object.keys(anims).length || state.target >= 0 || party;
    if (ms - last < (busy ? 12 : 30)) return; // 静かなときは描く回数を減らして電池を守る
    const dt = Math.min(0.05, (ms - last) / 1000);
    last = ms;
    now += dt;
    const due = queue.filter((q) => q.t <= now);
    queue = queue.filter((q) => q.t > now);
    due.forEach((q) => q.f());
    for (const [i, a] of Object.entries(anims)) if (now > a.t + 1) delete anims[i];
    if (party && now > party.t + 11) party = null;

    fit();
    shake *= 0.86;
    const side = party ? Math.sin((now - party.t) * 0.57) * 0.22 : 0;
    camera = aim(dist * (party ? 1.16 : 1), side, shift, Math.sin(now * 71) * shake * 0.6, Math.cos(now * 83) * shake * 0.6);
    for (const m of Object.values(meshes)) m.count = 0;
    arrange(dt);
    for (const m of Object.values(meshes)) {
      if (!m.count) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.data, 0, m.count * STRIDE);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowBuffer);
    gl.viewport(0, 0, 1536, 1536);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(shadowProgram.p);
    gl.uniformMatrix4fv(shadowProgram.u.uSun, false, sunView);
    drawAll(true);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(...C.sea, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program.p);
    gl.bindTexture(gl.TEXTURE_2D, shadowMap);
    gl.uniformMatrix4fv(program.u.uView, false, camera.m);
    gl.uniformMatrix4fv(program.u.uSun, false, sunView);
    gl.uniform3fv(program.u.uSunDir, SUN);
    gl.uniform3fv(program.u.uEye, camera.eye);
    gl.uniform1f(program.u.uTime, calm ? 0 : now);
    drawAll(false);
    placeLabels();
  }

  // 数字の札を、マスの手前側に重ねる
  function placeLabels() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const el of layer.children) {
      const [x, z] = at(Number(el.dataset.i));
      const [px, py] = project([x, 0.2, z + 0.3]);
      el.style.transform = `translate(${(((px + 1) * w) / 2).toFixed(1)}px,${(((1 - py) * h) / 2).toFixed(1)}px)`;
    }
  }

  // 画面の点にいちばん近いマス（遠すぎれば -1）
  function pick(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    const px = clientX - box.left, py = clientY - box.top;
    let best = -1, near = 36;
    state.game.cells.forEach((_, i) => {
      const [x, z] = at(i), [sx, sy] = project([x, 0, z]);
      const d = Math.hypot(((sx + 1) * box.width) / 2 - px, ((1 - sy) * box.height) / 2 - py);
      if (d < near) { near = d; best = i; }
    });
    return best;
  }

  function update(next) {
    if (state && state.game.cells.length !== next.game.cells.length) trains = [];
    state = { ...next, colors: next.teams, teams: next.teams.map(hexColor) };
    if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); fit(); camera = aim(dist, 0, shift); }
    placeLabels();
  }

  function clear() { anims = {}; bits = []; rings = []; beams = []; queue = []; trains = []; party = null; shake = 0; }
  function stop() {
    cancelAnimationFrame(raf);
    running = false;
    clear();
    if (layer) layer.parentNode.querySelectorAll('.float, .banner').forEach((el) => el.remove());
  }

  return { init, update, play, finish, pick, clear, stop };
})();
