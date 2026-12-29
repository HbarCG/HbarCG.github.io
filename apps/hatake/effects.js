// 畑の勇者：戦闘の光や粒などの演出。
import * as THREE from './three.module.min.js';

const MAX = 700;

// 飛びちる粒。1つの点の集まりとして描くので、たくさん出しても軽い
export class Particles {
  constructor(scene) {
    this.items = [];
    this.geometry = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3);
    this.color = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4);
    this.size = new THREE.BufferAttribute(new Float32Array(MAX), 1);
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('tint', this.color);
    this.geometry.setAttribute('size', this.size);
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { zoom: { value: 600 } },
      vertexShader: `attribute vec4 tint; attribute float size; uniform float zoom; varying vec4 c;
        void main() { c = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = size * zoom / -p.z; }`,
      fragmentShader: `varying vec4 c; void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
        float core = smoothstep(0.55, 0.0, d);
        gl_FragColor = vec4(c.rgb + core * 0.55, c.a * smoothstep(1.0, 0.55, d));
        #include <colorspace_fragment>
      }`,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }

  emit({ at, count = 20, colors, speed = 3, up = 2, gravity = 7, size = 0.2, life = 0.8, spread = 0.2, converge = false }) {
    for (let i = 0; i < count && this.items.length < MAX; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const pitch = Math.random() * 2 - 1;
      const flat = Math.sqrt(1 - pitch * pitch);
      const dir = new THREE.Vector3(Math.sin(angle) * flat, pitch, Math.cos(angle) * flat);
      const p = at.clone().addScaledVector(dir, converge ? 1.2 : spread * Math.random());
      const v = dir.multiplyScalar((converge ? -1 : 1) * speed * (0.4 + Math.random() * 0.8));
      v.y += up * Math.random();
      this.items.push({ p, v, gravity, size: size * (0.5 + Math.random()), life: life * (0.6 + Math.random() * 0.6), age: 0, color: new THREE.Color(colors[i % colors.length]) });
    }
  }

  update(dt) {
    this.items = this.items.filter((item) => (item.age += dt) < item.life);
    this.items.forEach((item, i) => {
      item.v.y -= item.gravity * dt;
      item.p.addScaledVector(item.v, dt);
      if (item.p.y < 0.05) { item.p.y = 0.05; item.v.y *= -0.35; item.v.x *= 0.7; item.v.z *= 0.7; }
      const left = 1 - item.age / item.life;
      this.position.setXYZ(i, item.p.x, item.p.y, item.p.z);
      this.color.setXYZW(i, item.color.r, item.color.g, item.color.b, Math.min(1, left * 2.5));
      this.size.setX(i, item.size * (0.35 + left * 0.65));
    });
    this.geometry.setDrawRange(0, this.items.length);
    for (const attribute of [this.position, this.color, this.size]) attribute.needsUpdate = true;
  }
}

// 地面に広がる輪
export class Rings {
  constructor(scene) { this.scene = scene; this.items = []; }

  add(at, color, { size = 2.6, life = 0.5, flat = true } = {}) {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    mesh.position.copy(at);
    if (flat) mesh.rotation.x = -Math.PI / 2;
    mesh.scale.setScalar(0.01);
    this.scene.add(mesh);
    this.items.push({ mesh, size, life, age: 0 });
  }

  update(dt) {
    this.items = this.items.filter((item) => {
      item.age += dt;
      const t = item.age / item.life;
      if (t >= 1) {
        this.scene.remove(item.mesh);
        item.mesh.geometry.dispose();
        item.mesh.material.dispose();
        return false;
      }
      item.mesh.scale.setScalar(item.size * (1 - (1 - t) ** 3) + 0.01);
      item.mesh.material.opacity = (1 - t) * 0.9;
      return true;
    });
  }
}

export const ELEMENT_LOOK = {
  sun: { colors: ['#ffb02e', '#ff6a2a', '#fff0a0', '#ff8a3c'], gravity: -2.5, up: 2, size: 0.24 },
  water: { colors: ['#4aa8ff', '#9adcff', '#ffffff', '#2a78e0'], gravity: 10, up: 4, size: 0.2 },
  soil: { colors: ['#a8743c', '#6f4826', '#d8b070', '#7cb84a'], gravity: 12, up: 4.5, size: 0.24 },
  none: { colors: ['#ffffff', '#fff2b0', '#ffd870'], gravity: 6, up: 1.5, size: 0.17 },
  heal: { colors: ['#8af0a0', '#d8ffb0', '#ffffff'], gravity: -2.5, up: 1.5, size: 0.17 },
};
