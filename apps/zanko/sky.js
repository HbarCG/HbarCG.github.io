// 残光航路：星雲・太陽・惑星・帝星。カメラについてくるので、どこまで飛んでも近づかない。
import * as THREE from './three.module.min.js';

const NOISE = `
  float hash(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
  float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return v; }`;

// 帝星アマネは、どの星系からもほぼ同じ方角に見える
export const AMANE = new THREE.Vector3(-0.42, 0.36, -0.83).normalize();
const FAR = 16000;

function dot(size, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
export const SOFT = dot(128, (c, s) => {
  const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, '#fff'); g.addColorStop(0.12, 'rgba(255,255,255,.75)'); g.addColorStop(0.35, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, s, s);
});
export const RING = dot(256, (c, s) => {
  const g = c.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.72, 'rgba(255,255,255,.28)'); g.addColorStop(0.88, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, s, s);
});
const SUN = dot(256, (c, s) => {
  const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, '#fff'); g.addColorStop(0.1, '#fff'); g.addColorStop(0.16, 'rgba(255,255,255,.5)'); g.addColorStop(0.4, 'rgba(255,255,255,.13)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, s, s);
});
// 帝星だけは、十字に光条を引く
const CROSS = dot(256, (c, s) => {
  const h = s / 2;
  const g = c.createRadialGradient(h, h, 0, h, h, h * 0.5);
  g.addColorStop(0, '#fff'); g.addColorStop(0.1, '#fff'); g.addColorStop(0.2, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, s, s);
  for (const [w, l] of [[3, h], [2, h * 0.5]]) for (const turn of l === h ? [0, 1] : [0.5, 1.5]) {
    c.save(); c.translate(h, h); c.rotate((turn * Math.PI) / 2);
    const ray = c.createLinearGradient(-l, 0, l, 0);
    ray.addColorStop(0, 'rgba(255,255,255,0)'); ray.addColorStop(0.5, '#fff'); ray.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = ray; c.beginPath(); c.moveTo(-l, 0); c.lineTo(0, -w); c.lineTo(l, 0); c.lineTo(0, w); c.fill(); c.restore();
  }
});
export const sprite = (map, color, size, opacity = 1) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size);
  return s;
};

const KINDS = { gas: 0, rock: 1, ocean: 2, city: 3, ice: 4 };
const PLANET = {
  vertexShader: 'varying vec3 p; varying vec3 n; varying vec3 v; void main() { p = position; n = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `${NOISE}
    uniform vec3 a, b, c, rim, sun, light; uniform float kind, time; varying vec3 p; varying vec3 n; varying vec3 v;
    void main() {
      vec3 q = normalize(p); vec3 tint; float night = 0.0; float shine = 0.0; float cloud = 0.0;
      if (kind < 0.5) {
        float w = fbm(q * vec3(2.0, 7.0, 2.0) + time * 0.01); float s = sin(q.y * 17.0 + w * 5.0) * 0.5 + 0.5;
        tint = mix(a, b, smoothstep(0.2, 0.85, s)); tint = mix(tint, c, smoothstep(0.55, 0.9, fbm(q * vec3(3.0, 20.0, 3.0) + w * 2.0)) * 0.7);
      } else if (kind < 1.5) {
        float h = fbm(q * 3.0); float pit = noise(q * 15.0) * noise(q * 31.0); tint = mix(b, a, smoothstep(0.3, 0.6, h)); tint = mix(tint, c, smoothstep(0.55, 0.75, h)) * (0.7 + pit);
      } else if (kind < 2.5) {
        float h = fbm(q * 2.3 + 4.0) + fbm(q * 9.0) * 0.14; float land = smoothstep(0.555, 0.57, h);
        tint = mix(a * (0.55 + smoothstep(0.35, 0.56, h)), mix(b, c, smoothstep(0.6, 0.72, h)), land); shine = 1.0 - land;
        cloud = smoothstep(0.5, 0.78, fbm(q * vec3(3.0, 5.0, 3.0) + fbm(q * 4.0) * 1.6 + time * 0.004)); tint = mix(tint, vec3(0.95), cloud * 0.9); night = land * smoothstep(0.6, 0.9, noise(q * 90.0)) * (1.0 - cloud) * 0.6;
      } else if (kind < 3.5) {
        float h = fbm(q * 4.0); tint = mix(b, a, smoothstep(0.3, 0.65, h)); vec3 g = abs(fract(q * 26.0) - 0.5); float road = 1.0 - smoothstep(0.0, 0.07, min(g.x, min(g.y, g.z)));
        night = (road * 0.55 + smoothstep(0.62, 0.8, noise(q * 110.0)) * 1.3) * smoothstep(0.35, 0.62, fbm(q * 5.0 + 3.0)); tint *= 0.8 + road * 0.3;
      } else {
        float h = fbm(q * 3.0); float crack = smoothstep(0.03, 0.0, abs(fbm(q * 5.0) - 0.5)); tint = mix(a, c, smoothstep(0.35, 0.65, h)); tint = mix(tint, b, crack * 0.8);
      }
      float day = dot(n, sun); float lit = smoothstep(-0.12, 0.7, day);
      vec3 color = tint * light * lit * 0.95 + tint * 0.012;
      color += pow(max(dot(reflect(-sun, n), v), 0.0), 40.0) * shine * (1.0 - cloud) * light * 0.35;
      color += (kind > 2.5 && kind < 3.5 ? c : vec3(1.0, 0.72, 0.4)) * night * (1.0 - smoothstep(-0.1, 0.15, day)) * 0.9;
      float edge = pow(1.0 - max(dot(n, v), 0.0), 3.0); color += rim * edge * smoothstep(-0.25, 0.5, day) * 0.9;
      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export class Sky {
  constructor(renderer, scene, light) {
    this.renderer = renderer;
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    // 星雲は、星系に着いたときに1度だけ、6面の絵として描いておく
    this.cube = new THREE.WebGLCubeRenderTarget(light ? 512 : 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.eye = new THREE.CubeCamera(0.1, 10, this.cube);
    this.paint = new THREE.Scene();
    this.cloud = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, glow: { value: new THREE.Color() }, seed: { value: 1 }, density: { value: 1 } },
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `${NOISE}
        uniform vec3 a, b, c, sun, glow; uniform float seed, density; varying vec3 d;
        void main() {
          vec3 q = normalize(d); vec3 p = q * 1.7 + seed;
          vec3 warp = vec3(fbm(p + 1.3), fbm(p + 7.1), fbm(p + 3.9)) - 0.5;
          float body = fbm(p + warp * 2.4); float thin = fbm(p * 2.6 + warp * 3.2 + 5.0); float band = 1.0 - abs(dot(q, normalize(vec3(0.25, 0.9, 0.3)))) ;
          float mass = smoothstep(0.36, 0.78, body * (0.72 + band * 0.42)) * density;
          float dust = smoothstep(0.44, 0.66, fbm(p * 3.1 - warp * 2.0 + 9.0));
          vec3 color = a * 0.16 + b * pow(mass, 1.7) * (0.4 + thin) * 0.95 + c * smoothstep(0.4, 0.7, thin) * mass * 0.7;
          color *= 1.0 - dust * 0.72 * smoothstep(0.1, 0.6, mass);
          color += glow * pow(max(dot(q, sun), 0.0), 9.0) * 0.14 * (0.5 + body);
          vec3 cell = q * 150.0; float s = hash(floor(cell)); float near = length(fract(cell) - 0.5);
          color += step(0.9945, s) * smoothstep(0.34, 0.0, near) * (0.25 + band * 0.5) * vec3(0.9, 0.93, 1.0);
          gl_FragColor = vec4(color, 1.0);
        }`,
    });
    this.paint.add(new THREE.Mesh(new THREE.SphereGeometry(5, 48, 32), this.cloud));
    this.pmrem = new THREE.PMREMGenerator(renderer);

    this.stars = this.makeStars(light ? 1500 : 2600);
    this.group.add(this.stars);
    this.sunGlow = sprite(SUN, '#fff', 1);
    this.sunHaze = sprite(SOFT, '#fff', 1, 0.35);
    this.group.add(this.sunHaze, this.sunGlow);
    this.key = new THREE.DirectionalLight('#fff', 3);
    this.fill = new THREE.HemisphereLight('#9fb3cc', '#4a3d36', 0.7);
    scene.add(this.key, this.key.target, this.fill);

    this.planet = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({
      ...PLANET, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() }, rim: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, light: { value: new THREE.Color() }, kind: { value: 0 }, time: { value: 0 } },
    }));
    this.air = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { rim: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() } },
      vertexShader: PLANET.vertexShader,
      fragmentShader: 'uniform vec3 rim; uniform vec3 sun; varying vec3 n; varying vec3 v; void main() { float e = pow(clamp(dot(-n, v) * 2.6, 0.0, 1.0), 2.4); gl_FragColor = vec4(rim * e * smoothstep(-0.35, 0.5, dot(n, sun)) * 0.75, 1.0); }',
    }));
    this.halo = new THREE.Mesh(new THREE.RingGeometry(1.45, 2.5, 128, 1), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { tint: { value: new THREE.Color() } },
      vertexShader: 'varying float r; void main() { r = length(position.xy); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `${NOISE} uniform vec3 tint; varying float r; void main() { float t = (r - 1.45) / 1.05; float s = noise(vec3(r * 46.0, 1.0, 1.0)) * 0.6 + noise(vec3(r * 13.0, 5.0, 1.0)) * 0.6; gl_FragColor = vec4(tint * (0.5 + s * 0.5), s * smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.8, t) * 0.75); }`,
    }));
    this.halo.rotation.set(1.25, 0.3, 0);
    this.planet.add(this.halo);
    this.group.add(this.planet, this.air);

    this.amane = sprite(CROSS, '#dbe9ff', 1500);
    this.amane.position.copy(AMANE).multiplyScalar(FAR);
    this.amaneHaze = sprite(SOFT, '#9fc2ff', 1, 0);
    this.amaneHaze.position.copy(this.amane.position);
    this.group.add(this.amane, this.amaneHaze);
    this.star = 'alive';
    this.novaAt = 0;
  }

  makeStars(count) {
    const position = new Float32Array(count * 3), color = new Float32Array(count * 3), size = new Float32Array(count);
    const v = new THREE.Vector3(), tint = new THREE.Color();
    for (let i = 0; i < count; i += 1) {
      v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
      if (i % 2) { v.y = v.y * 0.35 + v.x * 0.2; v.normalize(); }
      v.multiplyScalar(FAR * 1.1).toArray(position, i * 3);
      tint.setHSL(Math.random() < 0.4 ? 0.08 : 0.6, 0.5 * Math.random(), 0.72 + Math.random() * 0.2).toArray(color, i * 3);
      size[i] = Math.random() ** 7 * 5 + 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('tint', new THREE.BufferAttribute(color, 3));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ratio: { value: 1 } },
      vertexShader: 'attribute vec3 tint; attribute float size; uniform float ratio; varying vec3 c; varying float s; void main() { c = tint; s = size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = (size + 1.0) * ratio; }',
      fragmentShader: 'varying vec3 c; varying float s; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c * smoothstep(1.0, 0.0, d) * min(1.0, 0.35 + s * 0.3), 1.0); }',
    }));
    points.frustumCulled = false;
    return points;
  }

  // 星系を切りかえる
  set(system) {
    const { sky, sun, planet } = system;
    const dir = new THREE.Vector3(...sun.dir).normalize();
    const u = this.cloud.uniforms;
    u.a.value.set(sky.a); u.b.value.set(sky.b); u.c.value.set(sky.c); u.seed.value = sky.seed; u.density.value = sky.density;
    u.sun.value.copy(dir); u.glow.value.set(sun.color);
    this.eye.update(this.renderer, this.paint);
    this.scene.background = this.cube.texture;
    this.env?.dispose();
    this.env = this.pmrem.fromCubemap(this.cube.texture);
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 1.5;

    this.key.color.set(sun.color); this.key.intensity = sun.power; this.sunDir = dir;
    this.sunGlow.position.copy(dir).multiplyScalar(FAR); this.sunGlow.scale.setScalar(sun.size * 2.6); this.sunGlow.material.color.set(sun.color);
    this.sunHaze.position.copy(this.sunGlow.position); this.sunHaze.scale.setScalar(sun.size * 7); this.sunHaze.material.color.set(sun.color);

    const p = this.planet.material.uniforms;
    p.a.value.set(planet.colors[0]); p.b.value.set(planet.colors[1]); p.c.value.set(planet.colors[2]); p.rim.value.set(planet.rim);
    p.sun.value.copy(dir); p.light.value.set(sun.color); p.kind.value = KINDS[planet.kind];
    this.planet.position.set(...planet.dir).normalize().multiplyScalar(FAR * 0.8);
    this.planet.scale.setScalar(planet.size);
    this.air.position.copy(this.planet.position); this.air.scale.setScalar(planet.size * 1.045);
    this.air.material.uniforms.rim.value.set(planet.rim); this.air.material.uniforms.sun.value.copy(dir);
    this.air.visible = planet.kind !== 'rock';
    this.halo.visible = Boolean(planet.ring);
    if (planet.ring) this.halo.material.uniforms.tint.value.set(planet.ring).multiply(p.light.value);
  }

  // 帝星：alive 光っている / dead 消えた / nova いま、消えるところ
  setStar(state) { this.star = state; this.novaAt = 0; }

  update(camera, time, dt, ratio) {
    this.group.position.copy(camera.position);
    this.key.position.copy(camera.position).addScaledVector(this.sunDir, 1000);
    this.key.target.position.copy(camera.position);
    this.planet.material.uniforms.time.value = time;
    this.planet.rotation.y = time * 0.002;
    this.stars.material.uniforms.ratio.value = ratio;
    let size = (1500 + Math.sin(time * 2.3) * 60) * (this.near || 1), glow = 1, haze = 0, color = '#dbe9ff';
    if (this.star === 'dead') { glow = 0; }
    if (this.star === 'nova') {
      this.novaAt += dt;
      const t = this.novaAt;
      if (t < 3) { size *= 1 + t * 0.15 * Math.sin(t * 20); }
      else if (t < 9) { const k = (t - 3) / 6; size = 1500 + 15000 * Math.sin(k * Math.PI * 0.5); haze = k; color = '#ffffff'; }
      else if (t < 20) { const k = (t - 9) / 11; size = 16500 * (1 - k) ** 2; haze = (1 - k); color = '#ffb890'; glow = 1 - k * k; }
      else { this.star = 'dead'; glow = 0; }
    }
    this.amane.visible = glow > 0;
    this.amane.scale.setScalar(Math.max(1, size)); this.amane.material.opacity = glow; this.amane.material.color.set(color);
    this.amaneHaze.scale.setScalar(1 + haze * 26000); this.amaneHaze.material.opacity = haze * 0.8;
    this.nova = haze;
  }
}

// 門をくぐるときの、光の通り道
export class Tunnel {
  constructor(scene) {
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 2400, 48, 1, true).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 }, power: { value: 0 } },
      vertexShader: 'varying vec3 p; varying vec2 w; void main() { p = position; w = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `${NOISE} uniform float time, power; varying vec3 p; varying vec2 w;
        void main() { float a = atan(p.y, p.x); vec2 ring = vec2(cos(a), sin(a)); float z = p.z * 0.004 - time * 9.0;
          float s = noise(vec3(ring * 9.0, z)) * noise(vec3(ring * 31.0, z * 0.5)); float t = noise(vec3(ring * 2.0, z * 0.3));
          vec3 c = mix(vec3(0.35, 0.55, 1.0), vec3(1.0, 0.75, 0.45), t); float fade = smoothstep(1200.0, 200.0, abs(p.z));
          gl_FragColor = vec4(c * pow(s, 1.6) * 7.0 * power * fade + vec3(0.6, 0.75, 1.0) * smoothstep(500.0, 1200.0, -p.z) * power * 0.7, 1.0); }`,
    }));
    this.mesh.renderOrder = 20;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  update(camera, time, power) {
    this.mesh.visible = power > 0.001;
    this.mesh.position.copy(camera.position); this.mesh.quaternion.copy(camera.quaternion);
    this.mesh.material.uniforms.time.value = time; this.mesh.material.uniforms.power.value = power;
  }
}
