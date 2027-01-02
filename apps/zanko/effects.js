// 残光航路：弾・粒・閃光・飛行機雲のような光の尾・塵。
import * as THREE from './three.module.min.js';
import { SOFT, RING } from './sky.js';

const tint = new THREE.Color();
const X = new THREE.Vector3(1, 0, 0), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

// 飛んでいる弾。1つの形を何百個もまとめて描く
export class Bolts {
  constructor(scene, max = 420) {
    this.max = max;
    this.list = [];
    const g = new THREE.BoxGeometry(1, 1, 1);
    const make = (opacity) => {
      const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }), max);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
      mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh);
      return mesh;
    };
    this.core = make(1); this.glow = make(0.22);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.f = new THREE.Vector3(0, 0, -1); this.d = new THREE.Vector3();
  }
  add(bolt) { if (this.list.length >= this.max) this.list.shift(); this.list.push(bolt); }
  draw() {
    const n = this.list.length;
    for (let i = 0; i < n; i += 1) {
      const b = this.list[i];
      this.d.copy(b.vel).normalize(); this.q.setFromUnitVectors(this.f, this.d);
      const long = Math.min(b.long, b.age * 700 + 2);
      this.m.compose(b.pos, this.q, this.s.set(b.thick, b.thick, long)); this.core.setMatrixAt(i, this.m);
      this.m.compose(b.pos, this.q, this.s.set(b.thick * 3.4, b.thick * 3.4, long * 1.2)); this.glow.setMatrixAt(i, this.m);
      tint.set(b.color); this.glow.setColorAt(i, tint); tint.lerp(WHITE, 0.55); this.core.setColorAt(i, tint);
    }
    for (const mesh of [this.core, this.glow]) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
  }
  clear() { this.list.length = 0; this.draw(); }
}
const WHITE = new THREE.Color('#fff');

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
      fragmentShader: 'varying vec4 c; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float k = smoothstep(1.0, 0.0, d); gl_FragColor = vec4((c.rgb * k + vec3(pow(k, 5.0))) * c.a, 1.0); }',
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
export class Trail {
  constructor(scene, color, width) {
    this.scene = scene; this.width = width; this.points = [];
    const g = new THREE.BufferGeometry(); const index = [];
    for (let i = 0; i < STEPS - 1; i += 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.data = new Float32Array(STEPS * 6); this.shade = new Float32Array(STEPS * 6);
    g.setIndex(index); g.setAttribute('position', new THREE.BufferAttribute(this.data, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.shade, 3));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.color = new THREE.Color(color); this.wait = 0; scene.add(this.mesh);
  }
  update(at, eye, dt, power) {
    this.wait -= dt;
    if (this.wait <= 0 || !this.points.length) { this.points.unshift(at.clone()); this.wait = 0.035; if (this.points.length > STEPS) this.points.pop(); } else this.points[0].copy(at);
    for (let i = 0; i < STEPS; i += 1) {
      const p = this.points[Math.min(i, this.points.length - 1)], q = this.points[Math.min(i + 1, this.points.length - 1)];
      A.subVectors(p, q); if (A.lengthSq() < 1e-6) A.copy(X);
      B.subVectors(eye, p).cross(A).normalize().multiplyScalar(this.width * (1 - i / STEPS));
      this.data.set([p.x + B.x, p.y + B.y, p.z + B.z, p.x - B.x, p.y - B.y, p.z - B.z], i * 6);
      const k = power * (1 - i / STEPS) ** 1.6 * 0.55;
      this.shade.set([this.color.r * k, this.color.g * k, this.color.b * k, this.color.r * k, this.color.g * k, this.color.b * k], i * 6);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.color.needsUpdate = true;
  }
  drop() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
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
export { ZERO };
