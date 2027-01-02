// AFTERGLOW：星雲・太陽・惑星・帝星。カメラについてくるので、どこまで飛んでも近づかない。
import * as THREE from './three.module.min.js';

const NOISE = `
  float hash(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
  float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return v; }`;

// 帝星アウレアは、どの星系からもほぼ同じ方角に見える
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
  const g = c.createRadialGradient(s / 2, s / 2, s * 0.38, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,.12)'); g.addColorStop(0.86, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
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
const ROUND = 'varying vec3 p; varying vec3 n; varying vec3 v; void main() { p = position; n = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }';
// 惑星の表面を描く。rough = 0 で色（a は、0 が照る海、0.5 がふつうの地面、1 が明るい街の灯り）、rough = 1 で起伏の向き
const SURFACE = `${NOISE}
  uniform vec3 a, b, c; uniform float kind, rough, seed; varying vec3 d;
  float ridge(vec3 q) { float s = 0.0, k = 0.5; for (int i = 0; i < 5; i++) { s += k * (1.0 - abs(noise(q) * 2.0 - 1.0)); q = q * 2.1 + 5.3; k *= 0.5; } return s; }
  // くぼみ（クレーター）
  float pits(vec3 q) { vec3 i = floor(q), f = fract(q); float h = 0.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z); vec3 at = o + vec3(hash(i + o), hash(i + o + 3.7), hash(i + o + 8.1)) - f; float r = 0.16 + hash(i + o + 5.5) * 0.34; float e = length(at) / r; h += e < 1.0 ? (e * e - 1.0) * r : exp(-(e - 1.0) * 6.0) * r * 0.35; } return h; }
  float land(vec3 q) { return fbm(q * 2.1 + seed + fbm(q * 3.0 + seed) * 0.7) + fbm(q * 9.0 + seed) * 0.14; }
  float height(vec3 q) {
    if (kind < 0.5) return 0.0;
    if (kind < 1.5) return fbm(q * 3.0 + seed) * 0.5 + pits(q * 3.0 + seed) * 0.34 + pits(q * 8.0 + seed) * 0.13 + pits(q * 19.0) * 0.05 + ridge(q * 5.0) * 0.1;
    if (kind < 2.5) { float h = land(q); return h < 0.56 ? 0.56 : h + ridge(q * 11.0) * 0.06 * smoothstep(0.58, 0.7, h); }
    if (kind < 3.5) return fbm(q * 5.0 + seed) * 0.3;
    return ridge(q * 2.6 + seed) * 0.34 + pits(q * 6.0) * 0.08 + fbm(q * 16.0) * 0.07;
  }
  void main() {
    vec3 q = normalize(d);
    if (rough > 0.5) {
      vec3 u = normalize(cross(q, abs(q.y) > 0.9 ? vec3(1, 0, 0) : vec3(0, 1, 0))), w = cross(q, u); float s = 0.0035, h = height(q);
      vec3 m = normalize(q - (u * (height(normalize(q + u * s)) - h) + w * (height(normalize(q + w * s)) - h)) / s * 0.09);
      float cloud = 0.0; if (kind > 1.5 && kind < 2.5) { vec3 k = q * vec3(1.0, 1.7, 1.0); vec3 r = vec3(fbm(k * 2.0 + 3.0), fbm(k * 2.0 + 8.0), fbm(k * 2.0 + 1.0)); cloud = smoothstep(0.5, 0.74, fbm(k * 3.1 + r * 2.1)); }
      gl_FragColor = vec4(mix(m, q, cloud) * 0.5 + 0.5, cloud); return;
    }
    vec3 tint; float mask = 0.5;
    if (kind < 0.5) {
      // 雲の帯。渦でゆがませる
      vec3 r = vec3(fbm(q * vec3(2.0, 5.0, 2.0) + seed), fbm(q * vec3(3.0, 9.0, 3.0) + seed + 4.0), 0.0); float y = q.y + (r.x - 0.5) * 0.16 + (r.y - 0.5) * 0.07;
      float s = fbm(vec3(y * 7.0, seed, 1.0)) ; float fine = fbm(vec3(q.x * 3.0, y * 46.0, q.z * 3.0) + r * 3.0);
      tint = mix(a, b, smoothstep(0.3, 0.62, s)); tint = mix(tint, c, smoothstep(0.42, 0.7, fine) * 0.65); tint *= 0.72 + fine * 0.6;
      vec3 eye = normalize(vec3(0.5, -0.32, 0.8)); float e = length((q - eye) * vec3(1.0, 1.9, 1.0)); tint = mix(tint, mix(c, b, smoothstep(0.02, 0.2, e + (r.y - 0.5) * 0.1)), smoothstep(0.24, 0.15, e) * 0.85);
    } else if (kind < 1.5) {
      float h = height(q); tint = mix(b, a, smoothstep(0.1, 0.4, h)); tint = mix(tint, c, smoothstep(0.35, 0.55, h + fbm(q * 7.0) * 0.2 - 0.1)); tint *= 0.65 + fbm(q * 40.0) * 0.7;
    } else if (kind < 2.5) {
      float h = land(q); float dry = smoothstep(0.56, 0.575, h); float hill = fbm(q * 14.0);
      vec3 sea = a * (0.28 + smoothstep(0.34, 0.56, h) * 0.75) + vec3(0.02, 0.12, 0.12) * smoothstep(0.5, 0.56, h);
      vec3 green = mix(b * 0.55, b, hill); green = mix(green, c, smoothstep(0.6, 0.7, h + (hill - 0.5) * 0.12)); green = mix(green, vec3(0.86, 0.9, 0.95), smoothstep(0.86, 0.94, abs(q.y) + (hill - 0.5) * 0.2));
      tint = mix(sea, green, dry); float town = dry * smoothstep(0.66, 0.85, noise(q * 120.0)) * smoothstep(0.5, 0.62, fbm(q * 7.0 + 2.0));
      mask = dry * 0.5 + town * 0.3;
    } else if (kind < 3.5) {
      float h = fbm(q * 4.0 + seed); vec3 g = abs(fract(q * 30.0) - 0.5); vec3 k = abs(fract(q * 9.0 + 0.2) - 0.5); float road = 1.0 - smoothstep(0.0, 0.05, min(g.x, min(g.y, g.z))); float main = 1.0 - smoothstep(0.0, 0.03, min(k.x, min(k.y, k.z)));
      float dense = smoothstep(0.36, 0.62, fbm(q * 5.0 + 3.0)); float block = hash(floor(q * 130.0)); tint = mix(b, a, smoothstep(0.3, 0.65, h)) * (0.65 + block * 0.5 * dense + road * 0.2);
      mask = 0.5 + 0.5 * clamp((road * 0.3 + main * 0.7 + step(0.72, block) * 0.75) * dense, 0.0, 1.0);
    } else {
      float h = height(q); float line = ridge(q * 4.0 + seed); float crack = smoothstep(0.86, 0.95, line); tint = mix(a, c, smoothstep(0.2, 0.42, h)); tint = mix(tint, b * 0.7, crack * 0.85); tint *= 0.75 + fbm(q * 22.0) * 0.5; mask = 0.38;
    }
    gl_FragColor = vec4(tint, mask);
  }`;
// 毎回の描画。焼いた絵に、太陽の光と大気のふちを足すだけ
const PLANET = `${NOISE} uniform samplerCube skin, shape; uniform vec3 rim, sun, light, town; uniform float air; varying vec3 p; varying vec3 n; varying vec3 v; uniform mat3 turn;
  void main() {
    vec3 q = normalize(p); vec4 s = textureCube(skin, q), h = textureCube(shape, q); vec3 N = normalize(n), V = normalize(v), m = normalize(turn * (h.rgb * 2.0 - 1.0));
    // 焼いた絵より細かい模様は、その場で足す（大きく見えるときだけ目に入る）
    float near = clamp(1.4 - length(fwidth(q)) * 110.0, 0.0, 1.0), fine = near > 0.0 ? noise(q * 70.0) * 0.6 + noise(q * 190.0) * 0.4 : 0.5; s.rgb *= 1.0 + (fine - 0.5) * 0.5 * near; h.a = smoothstep(0.0, 1.0, clamp(h.a + (fine - 0.5) * 0.55 * near * smoothstep(0.02, 0.3, h.a) * (1.0 - h.a * 0.6), 0.0, 1.0));
    float day = dot(N, sun), bump = dot(m, sun); float soft = smoothstep(-0.1, 0.2, day); float lit = max(0.0, mix(bump, day, 0.25)) * soft;
    vec3 warm = mix(vec3(1.0, 0.42, 0.18), vec3(1.0), smoothstep(-0.05, 0.38, day)); vec3 base = mix(s.rgb, vec3(0.86, 0.88, 0.9), h.a * 0.92);
    vec3 color = base * light * warm * lit * 1.02 + base * rim * 0.006;
    float shine = max(0.0, 1.0 - s.a * 2.0) * (1.0 - h.a); vec3 H = normalize(sun + V); color += light * shine * soft * (pow(max(dot(m, H), 0.0), 90.0) * 1.6 + pow(max(dot(N, H), 0.0), 9.0) * 0.07);
    float night = max(0.0, s.a * 2.0 - 1.0) * (1.0 - h.a); color += town * night * night * (1.0 - smoothstep(-0.16, 0.12, day)) * 2.6;
    float edge = 1.0 - max(dot(N, V), 0.0); color = mix(color, rim * light * warm * 0.75, air * pow(edge, 2.6) * smoothstep(-0.22, 0.45, day) * 0.85);
    gl_FragColor = vec4(color, 1.0);
  }`;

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
          vec3 color = a * 0.22 + b * pow(mass, 1.5) * (0.35 + thin) * 1.7 + c * smoothstep(0.38, 0.7, thin) * mass * 1.3 + (b + 0.25) * pow(smoothstep(0.5, 0.75, body) * smoothstep(0.45, 0.7, thin), 2.0) * density * 1.6;
          color *= 1.0 - dust * 0.72 * smoothstep(0.1, 0.6, mass);
          color += glow * pow(max(dot(q, sun), 0.0), 9.0) * 0.14 * (0.5 + body);
          vec3 cell = q * 150.0; float s = hash(floor(cell)); float near = length(fract(cell) - 0.5);
          float far = hash(floor(cell) + 7.0); color += step(0.988, s) * smoothstep(0.3, 0.0, near) * (0.12 + far * far * 0.9) * (0.4 + band) * mix(vec3(1.0, 0.8, 0.6), vec3(0.75, 0.87, 1.0), far);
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
    // 影を落とすのは、自分の船（港では港）だけ
    this.key.castShadow = true; this.key.shadow.mapSize.setScalar(light ? 1024 : 2048); this.key.shadow.bias = -0.0006;

    // 惑星の表面も、着いたときに1度だけ描く
    const face = light ? 512 : 1024, half = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter };
    this.skin = new THREE.WebGLCubeRenderTarget(face, half); this.shape = new THREE.WebGLCubeRenderTarget(face, half);
    this.skinEye = new THREE.CubeCamera(0.1, 10, this.skin); this.shapeEye = new THREE.CubeCamera(0.1, 10, this.shape);
    this.surface = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, blending: THREE.NoBlending, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() }, kind: { value: 0 }, rough: { value: 0 }, seed: { value: 0 } }, vertexShader: this.cloud.vertexShader, fragmentShader: SURFACE });
    this.easel = new THREE.Scene(); this.easel.add(new THREE.Mesh(new THREE.SphereGeometry(5, 48, 32), this.surface));
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({
      vertexShader: ROUND, fragmentShader: PLANET, uniforms: { skin: { value: this.skin.texture }, shape: { value: this.shape.texture }, turn: { value: new THREE.Matrix3() }, rim: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, light: { value: new THREE.Color() }, town: { value: new THREE.Color() }, air: { value: 1 } },
    }));
    this.air = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { rim: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() } },
      vertexShader: ROUND,
      fragmentShader: 'uniform vec3 rim; uniform vec3 sun; varying vec3 n; varying vec3 v; void main() { float e = clamp(dot(-normalize(n), normalize(v)) * 2.9, 0.0, 1.0), day = dot(normalize(n), sun); gl_FragColor = vec4(mix(vec3(1.0, 0.35, 0.12), rim, smoothstep(-0.1, 0.3, day)) * pow(e, 3.0) * smoothstep(-0.3, 0.4, day) * 0.9, 1.0); }',
    }));
    this.halo = new THREE.Mesh(new THREE.RingGeometry(1.45, 2.5, 160, 1), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { tint: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() } },
      vertexShader: 'varying float r; varying vec3 w; void main() { r = length(position.xy); w = mat3(modelMatrix) * position / length(vec3(modelMatrix[0])); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // 惑星の影が、輪に落ちる
      fragmentShader: `${NOISE} uniform vec3 tint, sun; varying float r; varying vec3 w; void main() { float t = (r - 1.45) / 1.05; float s = noise(vec3(r * 46.0, 1.0, 1.0)) * 0.5 + noise(vec3(r * 13.0, 5.0, 1.0)) * 0.6 + noise(vec3(r * 150.0, 9.0, 1.0)) * 0.2; s *= smoothstep(0.02, 0.05, abs(t - 0.62)); float along = dot(w, sun); float shade = along < 0.0 ? smoothstep(0.96, 1.04, length(w - sun * along)) : 1.0; gl_FragColor = vec4(tint * (0.3 + s * 0.8) * (0.04 + shade), s * smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.8, t) * 0.85); }`,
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
      size[i] = Math.random() ** 9 * 5 + 0.5;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('tint', new THREE.BufferAttribute(color, 3));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ratio: { value: 1 } },
      vertexShader: 'attribute vec3 tint; attribute float size; uniform float ratio; varying vec3 c; varying float s; void main() { c = tint; s = size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = (size + 1.0) * ratio; }',
      fragmentShader: 'varying vec3 c; varying float s; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c * pow(max(0.0, 1.0 - d), 1.6) * (0.5 + s * 0.7), 1.0); }',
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

    this.key.color.set(sun.color); this.key.intensity = sun.power * 1.25; this.sunDir = dir;
    this.sunGlow.position.copy(dir).multiplyScalar(FAR); this.sunGlow.scale.setScalar(sun.size * 2.6); this.sunGlow.material.color.set(sun.color).multiplyScalar(7);
    this.sunHaze.position.copy(this.sunGlow.position); this.sunHaze.scale.setScalar(sun.size * 9); this.sunHaze.material.color.set(sun.color);

    const f = this.surface.uniforms;
    f.a.value.set(planet.colors[0]); f.b.value.set(planet.colors[1]); f.c.value.set(planet.colors[2]); f.kind.value = KINDS[planet.kind]; f.seed.value = sky.seed;
    f.rough.value = 0; this.skinEye.update(this.renderer, this.easel); f.rough.value = 1; this.shapeEye.update(this.renderer, this.easel);
    const p = this.planet.material.uniforms, air = { rock: 0, ice: 0.45, city: 0.9 }[planet.kind] ?? 1;
    p.rim.value.set(planet.rim); p.sun.value.copy(dir); p.light.value.set(sun.color); p.air.value = air; p.town.value.set(planet.kind === 'city' ? planet.colors[2] : '#ffb066');
    this.planet.position.set(...planet.dir).normalize().multiplyScalar(FAR * 0.8);
    this.planet.scale.setScalar(planet.size);
    this.air.position.copy(this.planet.position); this.air.scale.setScalar(planet.size * 1.04);
    this.air.material.uniforms.rim.value.set(planet.rim); this.air.material.uniforms.sun.value.copy(dir);
    this.air.visible = planet.kind !== 'rock';
    this.halo.visible = Boolean(planet.ring);
    if (planet.ring) { this.halo.material.uniforms.tint.value.set(planet.ring).multiply(p.light.value); this.halo.material.uniforms.sun.value.copy(dir); }
  }

  // 影をつける場所と広さ。光の向きは、どこでも同じ
  shade(at, r) {
    this.key.position.copy(at).addScaledVector(this.sunDir, r * 2); this.key.target.position.copy(at);
    if (this.shadeR === r) return;
    this.shadeR = r; const c = this.key.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = r * 0.5; c.far = r * 3.5; c.updateProjectionMatrix(); this.key.shadow.normalBias = r * 0.004;
  }

  // 帝星：alive 光っている / dead 消えた / nova いま、消えるところ
  setStar(state) { this.star = state; this.novaAt = 0; }

  update(camera, time, dt, ratio) {
    this.group.position.copy(camera.position);
    this.planet.rotation.y = time * 0.002; this.planet.updateMatrixWorld(); this.planet.material.uniforms.turn.value.getNormalMatrix(this.planet.matrixWorld);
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
    this.amane.scale.setScalar(Math.max(1, size)); this.amane.material.opacity = glow; this.amane.material.color.set(color).multiplyScalar(3 + haze * 5);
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
