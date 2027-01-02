// AFTERGLOW：弾・粒・閃光・飛行機雲のような光の尾・塵。
import * as THREE from './three.module.min.js';
import { SOFT, RING } from './sky.js';

const tint = new THREE.Color();
const X = new THREE.Vector3(1, 0, 0);

// 飛んでいる弾。何百個もまとめて、1回で描く。カメラに向いた細長い板に、芯とにじみを描く
export class Bolts {
  constructor(scene, max = 420) {
    this.max = max;
    this.list = [];
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.way = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.hue = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    g.setAttribute('at', this.at); g.setAttribute('way', this.way); g.setAttribute('hue', this.hue);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute vec4 at, way; attribute vec3 hue; varying vec2 q; varying vec3 c; varying float k; void main() { c = hue; q = position.xy; float wide = at.w * 5.0; vec3 to = at.xyz - cameraPosition; vec3 side = cross(way.xyz, to); float s = length(side); side = s > 0.001 ? side / s : vec3(1, 0, 0); k = way.w / wide; vec3 up = normalize(cross(side, normalize(to))); vec3 p = at.xyz + way.xyz * position.y * way.w + side * position.x * wide + up * position.y * wide; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
      fragmentShader: 'varying vec2 q; varying vec3 c; varying float k; void main() { float y = max(0.0, abs(q.y) * (k + 1.0) - k); float d = length(vec2(q.x, y)); float g = max(0.0, 1.0 - d); gl_FragColor = vec4(c * g * g * g * 1.1 + (c * 0.5 + 0.5) * smoothstep(0.3, 0.1, d) * 5.0, 1.0); }',
    }));
    this.mesh.frustumCulled = false; scene.add(this.mesh);
    this.d = new THREE.Vector3();
  }
  add(bolt) { if (this.list.length >= this.max) this.list.shift(); this.list.push(bolt); }
  draw() {
    const n = this.list.length;
    for (let i = 0; i < n; i += 1) {
      const b = this.list[i], long = Math.min(b.long, b.age * 700 + 2);
      this.d.copy(b.vel).normalize(); tint.set(b.color);
      this.at.setXYZW(i, b.pos.x, b.pos.y, b.pos.z, b.thick); this.way.setXYZW(i, this.d.x, this.d.y, this.d.z, long / 2); this.hue.setXYZ(i, tint.r, tint.g, tint.b);
    }
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0;
    for (const a of [this.at, this.way, this.hue]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
  clear() { this.list.length = 0; this.draw(); }
}

// 飛びちる粒
export class Sparks {
  constructor(scene, max = 1800) {
    this.max = max; this.next = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max); this.age = new Float32Array(max).fill(9); this.life = new Float32Array(max).fill(1); this.base = new Float32Array(max); this.drag = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('tint', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { zoom: { value: 700 } },
      vertexShader: 'attribute vec4 tint; attribute float size; uniform float zoom; varying vec4 c; void main() { c = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(220.0, size * zoom / -p.z); }',
      fragmentShader: 'varying vec4 c; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float k = smoothstep(1.0, 0.0, d); gl_FragColor = vec4((c.rgb * k * k * 2.2 + vec3(1.0, 0.9, 0.75) * pow(k, 6.0) * 3.0) * c.a, 1.0); }',
    }));
    this.points.frustumCulled = false; scene.add(this.points);
  }
  one(x, y, z, vx, vy, vz, color, size, life, drag = 0.6) {
    const i = this.next; this.next = (i + 1) % this.max;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    tint.set(color); this.col.set([tint.r, tint.g, tint.b, 1], i * 4);
    this.base[i] = size; this.life[i] = life; this.age[i] = 0; this.drag[i] = drag;
  }
  burst(at, count, { colors, speed = 30, size = 2, life = 0.8, drift = null, drag = 1.2 }) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * 6.283, y = Math.random() * 2 - 1, f = Math.sqrt(1 - y * y), v = speed * (0.2 + Math.random() ** 2);
      this.one(at.x, at.y, at.z, Math.cos(a) * f * v + (drift?.x || 0), y * v + (drift?.y || 0), Math.sin(a) * f * v + (drift?.z || 0), colors[i % colors.length], size * (0.4 + Math.random()), life * (0.5 + Math.random() * 0.8), drag);
    }
  }
  update(dt) {
    for (let i = 0; i < this.max; i += 1) {
      if (this.age[i] >= this.life[i]) { this.size[i] = 0; continue; }
      this.age[i] += dt;
      const left = Math.max(0, 1 - this.age[i] / this.life[i]), slow = Math.exp(-this.drag[i] * dt);
      for (let j = 0; j < 3; j += 1) { this.vel[i * 3 + j] *= slow; this.pos[i * 3 + j] += this.vel[i * 3 + j] * dt; }
      this.col[i * 4 + 3] = Math.min(1, left * 1.8); this.size[i] = this.base[i] * (0.35 + left * 0.65);
    }
    for (const name of ['position', 'tint', 'size']) this.points.geometry.attributes[name].needsUpdate = true;
  }
}

// 閃光と、広がる輪
export class Flashes {
  constructor(scene, max = 46) {
    this.pool = [];
    for (let i = 0; i < max; i += 1) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: SOFT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.visible = false; scene.add(s); this.pool.push({ s, age: 1, life: 1, from: 1, to: 1, power: 1 });
    }
    this.next = 0;
  }
  add(at, color, from, to, life, { ring = false, power = 1 } = {}) {
    const f = this.pool[this.next]; this.next = (this.next + 1) % this.pool.length;
    f.s.position.copy(at); f.s.material.map = ring ? RING : SOFT; f.s.material.color.set(color); f.s.visible = true; Object.assign(f, { age: 0, life, from, to, power });
  }
  update(dt) {
    for (const f of this.pool) {
      if (!f.s.visible) continue;
      f.age += dt; const t = f.age / f.life;
      if (t >= 1) { f.s.visible = false; continue; }
      f.s.scale.setScalar(f.from + (f.to - f.from) * (1 - (1 - t) ** 2.5)); f.s.material.opacity = f.power * (1 - t) ** 1.5;
    }
  }
}

// 噴射口から引く、光の尾
const STEPS = 22;
const SIDES = new THREE.BufferAttribute(new Float32Array(STEPS * 2).map((_, i) => (i % 2 ? 1 : -1)), 1);
const RIBBON = new THREE.ShaderMaterial({
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'attribute vec3 color; attribute float edge; varying vec3 c; varying float e; void main() { c = color; e = edge; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec3 c; varying float e; void main() { float k = 1.0 - abs(e); gl_FragColor = vec4(c * (k * k * 1.6 + pow(k, 8.0) * 2.0), 1.0); }',
});
export class Trail {
  constructor(scene, color, width) {
    this.scene = scene; this.width = width; this.points = [];
    const g = new THREE.BufferGeometry(); const index = [];
    for (let i = 0; i < STEPS - 1; i += 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.data = new Float32Array(STEPS * 6); this.shade = new Float32Array(STEPS * 6);
    g.setIndex(index); g.setAttribute('position', new THREE.BufferAttribute(this.data, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.shade, 3)); g.setAttribute('edge', SIDES);
    this.mesh = new THREE.Mesh(g, RIBBON);
    this.mesh.frustumCulled = false; this.color = new THREE.Color(color); this.wait = 0; scene.add(this.mesh);
  }
  update(at, eye, dt, power) {
    this.wait -= dt;
    if (this.wait <= 0 || !this.points.length) { this.points.unshift(at.clone()); this.wait = 0.035; if (this.points.length > STEPS) this.points.pop(); } else this.points[0].copy(at);
    for (let i = 0; i < STEPS; i += 1) {
      const p = this.points[Math.min(i, this.points.length - 1)], q = this.points[Math.min(i + 1, this.points.length - 1)];
      A.subVectors(p, q); if (A.lengthSq() < 1e-6) A.copy(X);
      B.subVectors(eye, p).cross(A).normalize().multiplyScalar(this.width * 1.7 * (1 - i / STEPS));
      this.data.set([p.x + B.x, p.y + B.y, p.z + B.z, p.x - B.x, p.y - B.y, p.z - B.z], i * 6);
      const k = power * (1 - i / STEPS) ** 1.6 * 0.55;
      this.shade.set([this.color.r * k, this.color.g * k, this.color.b * k, this.color.r * k, this.color.g * k, this.color.b * k], i * 6);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.color.needsUpdate = true;
  }
  drop() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
}
const A = new THREE.Vector3(), B = new THREE.Vector3();

// 速さを感じるための塵。カメラのまわりの箱の中を、くり返し流れる
export class Dust {
  constructor(scene, count = 260) {
    this.count = count; this.size = 420;
    this.home = new Float32Array(count * 3).map(() => Math.random() * this.size);
    this.data = new Float32Array(count * 6); this.shade = new Float32Array(count * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.data, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.shade, 3));
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  update(eye, velocity) {
    const s = this.size, speed = velocity.length(), stretch = Math.min(0.06, 26 / (speed + 1)) + 0.004, bright = Math.min(0.5, 0.1 + speed / 900);
    const e = [eye.x, eye.y, eye.z], v = [velocity.x, velocity.y, velocity.z];
    for (let i = 0; i < this.count; i += 1) {
      let far = 0;
      for (let j = 0; j < 3; j += 1) {
        const d = ((((this.home[i * 3 + j] - e[j]) % s) + s) % s) - s / 2;
        far += d * d; this.data[i * 6 + j] = e[j] + d; this.data[i * 6 + 3 + j] = e[j] + d + v[j] * stretch + 0.15;
      }
      const k = bright * Math.max(0, 1 - Math.sqrt(far) / (s / 2));
      this.shade.fill(k, i * 6, i * 6 + 6);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}

// ─────────────────────────────── 炎・爆発・破片・防壁の波紋

const NOISE2 = `float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float f2(vec2 p) { return n2(p) * 0.5 + n2(p * 2.1 + 3.0) * 0.27 + n2(p * 4.3 + 7.0) * 0.15 + n2(p * 8.9) * 0.08; }`;

// 噴射の炎。先へいくほど細く暗くなり、芯に節（ふし）が並ぶ
export const flameTime = { value: 0 };
const fires = new Map();
export function flameMaterial(color) {
  if (!fires.has(color)) fires.set(color, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { tint: { value: new THREE.Color(color) }, time: flameTime },
    vertexShader: 'varying vec3 p; varying float f; void main() { p = position; vec4 m = modelViewMatrix * vec4(position, 1.0); f = abs(dot(normalize(normalMatrix * vec3(position.xy, 0.0)), normalize(-m.xyz))); gl_Position = projectionMatrix * m; }',
    fragmentShader: `${NOISE2} uniform vec3 tint; uniform float time; varying vec3 p; varying float f; void main() { float z = clamp(p.z, 0.0, 1.0); float run = n2(vec2(atan(p.y, p.x) * 1.5, z * 5.0 - time * 22.0)); float knot = pow(0.5 + 0.5 * cos(z * 26.0), 3.0) * (1.0 - z); float k = pow(1.0 - z, 2.2) * (0.5 + run * 0.8) * f * f; gl_FragColor = vec4(tint * k * 3.2 + (tint * 0.4 + 0.6) * pow(f, 6.0) * pow(1.0 - z, 3.0) * (1.4 + knot * 3.0), 1.0); }`,
  }));
  return fires.get(color);
}

const QUAD = new THREE.PlaneGeometry(2, 2);
// 火の玉。明るい火が、ゆらぎながらふくらみ、暗い煙になって消える
export class Fireballs {
  constructor(scene, max = 18) {
    this.next = 0;
    this.pool = Array.from({ length: max }, () => {
      const mesh = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: { value: 0 }, seed: { value: 0 }, size: { value: 1 }, hot: { value: new THREE.Color() } },
        vertexShader: 'uniform float size; varying vec2 q; void main() { q = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * size; gl_Position = projectionMatrix * m; }',
        fragmentShader: `${NOISE2} uniform float t, seed; uniform vec3 hot; varying vec2 q; void main() {
          float r = length(q); if (r > 1.0) discard; float grow = 1.0 - pow(1.0 - t, 4.0); vec2 u = q / (0.35 + grow * 0.65);
          float n = f2(u * 2.6 + seed + vec2(0.0, -t * 1.3)), fine = f2(u * 6.5 + seed * 2.0 + t); float body = (1.0 - smoothstep(0.25, 1.0, length(u) + (n - 0.5) * 0.9)); body *= smoothstep(1.0, 0.8, r);
          float heat = clamp(body * 1.5 + (fine - 0.5) * 0.9 - t * 2.1, 0.0, 1.0); vec3 fire = mix(hot * vec3(0.9, 0.22, 0.05), mix(hot, vec3(1.0, 0.95, 0.85), heat), heat) * heat * heat * 9.0 * (1.0 - t);
          float smoke = body * smoothstep(0.1, 0.35, t) * (1.0 - smoothstep(0.45, 1.0, t)) * (0.35 + fine * 0.5); gl_FragColor = vec4(fire + vec3(0.05, 0.042, 0.04) * smoke, smoke * 0.8); }`,
      }));
      mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 3; scene.add(mesh);
      return { mesh, age: 0, life: 1, vel: new THREE.Vector3() };
    });
  }
  add(at, size, life, color = '#ff9a3c', vel = null) {
    const f = this.pool[this.next]; this.next = (this.next + 1) % this.pool.length;
    const u = f.mesh.material.uniforms; f.mesh.position.copy(at); u.size.value = size; u.seed.value = Math.random() * 90; u.hot.value.set(color); u.t.value = 0; f.age = 0; f.life = life; f.mesh.visible = true;
    if (vel) f.vel.copy(vel); else f.vel.set(0, 0, 0);
  }
  update(dt) { for (const f of this.pool) { if (!f.mesh.visible) continue; f.age += dt; f.mesh.position.addScaledVector(f.vel, dt); f.mesh.material.uniforms.t.value = f.age / f.life; if (f.age >= f.life) f.mesh.visible = false; } }
}

// くるくる回りながら飛びちる、船の破片
export class Debris {
  constructor(scene, max = 90) {
    this.next = 0; this.live = 0; this.m = new THREE.Matrix4(); this.s = new THREE.Vector3(); this.turn = new THREE.Quaternion();
    this.mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0).scale(1, 0.35, 1.5), new THREE.MeshStandardMaterial({ color: '#4c4a4a', metalness: 0.7, roughness: 0.45, flatShading: true }), max); this.mesh.frustumCulled = false; scene.add(this.mesh);
    this.pool = Array.from({ length: max }, () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), axis: new THREE.Vector3(), spin: 0, size: 0, age: 9, life: 1 }));
  }
  add(at, count, size, speed, drift) {
    for (let i = 0; i < count; i += 1) { const d = this.pool[this.next]; this.next = (this.next + 1) % this.pool.length; d.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); d.pos.copy(at); d.vel.copy(d.axis).multiplyScalar(speed * (0.3 + Math.random())); if (drift) d.vel.addScaledVector(drift, 0.6); d.spin = 2 + Math.random() * 7; d.size = size * (0.3 + Math.random() ** 2); d.age = 0; d.life = 1.6 + Math.random() * 2.2; }
    this.live = 4;
  }
  update(dt) {
    if (this.live <= 0) { this.mesh.visible = false; return; }
    this.live -= dt; this.mesh.visible = true;
    this.pool.forEach((d, i) => { d.age += dt; d.pos.addScaledVector(d.vel, dt); d.q.multiply(this.turn.setFromAxisAngle(d.axis, d.spin * dt)); const s = d.age < d.life ? d.size * Math.min(1, (d.life - d.age) * 2) : 0; this.mesh.setMatrixAt(i, this.m.compose(d.pos, d.q, this.s.setScalar(s))); });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// 防壁に当たったところから、六角の波紋が広がる
export class Shells {
  constructor(scene, max = 9) {
    const g = new THREE.IcosahedronGeometry(1, 6);
    this.pool = Array.from({ length: max }, () => {
      const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { hit: { value: new THREE.Vector3(0, 0, 1) }, t: { value: 1 }, full: { value: 0 }, tint: { value: new THREE.Color('#5fb4ff') } },
        vertexShader: 'varying vec3 p; varying float f; void main() { p = position; vec4 m = modelViewMatrix * vec4(position, 1.0); f = 1.0 - abs(dot(normalize(normalMatrix * position), normalize(-m.xyz))); gl_Position = projectionMatrix * m; }',
        fragmentShader: `uniform vec3 hit, tint; uniform float t, full; varying vec3 p; varying float f;
          float hex(vec2 q) { q = abs(q); return max(dot(q, vec2(0.5, 0.866)), q.x); }
          void main() { vec3 n = normalize(p), w = abs(n); vec2 u = (w.x > w.y && w.x > w.z ? n.yz : w.y > w.z ? n.xz : n.xy) * 7.0; vec2 s = vec2(1.0, 1.732); vec2 a = mod(u, s) - s * 0.5, b = mod(u - s * 0.5, s) - s * 0.5; vec2 g = dot(a, a) < dot(b, b) ? a : b; float line = smoothstep(0.38, 0.5, hex(g));
            float d = acos(clamp(dot(n, hit), -1.0, 1.0)); float wave = exp(-pow((d - t * 2.4) * 3.2, 2.0)) + exp(-d * 5.0) * (1.0 - t) * 1.4; float k = mix(wave, 1.0, full) * (1.0 - t); gl_FragColor = vec4(tint * (line * 1.5 + 0.16 + pow(f, 3.0) * 0.7) * k * k * 2.4, 1.0); }`,
      }));
      mesh.visible = false; mesh.renderOrder = 2; scene.add(mesh);
      return { mesh, on: null, age: 0, life: 0.5 };
    });
  }
  // c は船。割れたときは full で、球ぜんたいが光る
  add(c, at, r, { color = '#5fb4ff', full = false } = {}) {
    let s = this.pool.find((o) => o.on === c && o.mesh.visible) || this.pool.find((o) => !o.mesh.visible); if (!s) return;
    if (s.on === c && s.mesh.visible && s.age < 0.07 && !full) return;
    const u = s.mesh.material.uniforms; s.on = c; s.age = 0; s.life = full ? 0.55 : 0.45; s.mesh.visible = true; s.mesh.scale.setScalar(r); s.mesh.position.copy(c.pos); u.tint.value.set(color); u.full.value = full ? 1 : 0; u.t.value = 0; u.hit.value.copy(at).sub(c.pos).normalize();
  }
  update(dt) { for (const s of this.pool) { if (!s.mesh.visible) continue; s.age += dt; s.mesh.position.copy(s.on.pos); s.mesh.material.uniforms.t.value = s.age / s.life; if (s.age >= s.life) { s.mesh.visible = false; s.on = null; } } }
}
