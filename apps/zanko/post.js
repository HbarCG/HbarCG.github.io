// AFTERGLOW：仕上げ。いったん明るさの幅が広い絵に描いてから、強い光だけをにじませ、画面の色に直す。
// にじみは 1/4 の大きさから下で作るので、軽い。最後に、ギザギザの輪郭をならして、細部を少しくっきりさせる。
import * as THREE from './three.module.min.js';

const VERT = 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: `varying vec2 v; ${fragmentShader}`, depthTest: false, depthWrite: false });
const LEVELS = 4;

export class Post {
  constructor(renderer, light) {
    this.renderer = renderer;
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: light ? 2 : 4 });
    this.steps = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.even = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    const tex = () => ({ value: null }), px = () => ({ value: new THREE.Vector2() });
    // とても明るい光と暗い所のさかいも なめらかになるよう、明るさを 0〜1 に縮めた絵を作っておく。輪郭をならし終えたら、元の明るさへ戻す
    this.press = pass({ t: tex() }, 'uniform sampler2D t; void main() { vec3 c = clamp(texture2D(t, v).rgb, 0.0, 60.0); gl_FragColor = vec4(c / (1.0 + max(c.r, max(c.g, c.b))), 1.0); }');
    // 1回めは、明るいところだけを取り出しながら縮める。ちらつく小さな点は、明るさで割って抑える
    this.pick = pass({ t: tex(), px: px() }, `uniform sampler2D t; uniform vec2 px;
      vec3 one(vec2 o) { vec3 c = min(texture2D(t, v + o * px).rgb, vec3(40.0)); float m = max(c.r, max(c.g, c.b)); return c * smoothstep(0.75, 1.9, m) / (1.0 + m * 0.12); }
      void main() { gl_FragColor = vec4((one(vec2(-1, -1)) + one(vec2(1, -1)) + one(vec2(-1, 1)) + one(vec2(1, 1))) * 0.25, 1.0); }`);
    this.down = pass({ t: tex(), px: px() }, `uniform sampler2D t; uniform vec2 px;
      void main() { vec3 c = texture2D(t, v).rgb * 4.0; c += texture2D(t, v + px * vec2(1, 1)).rgb + texture2D(t, v + px * vec2(-1, 1)).rgb + texture2D(t, v + px * vec2(1, -1)).rgb + texture2D(t, v + px * vec2(-1, -1)).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`);
    this.up = pass({ t: tex(), px: px(), k: { value: 1 } }, `uniform sampler2D t; uniform vec2 px; uniform float k;
      void main() { vec3 c = vec3(0.0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { float w = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); c += texture2D(t, v + vec2(x, y) * px).rgb * w; } gl_FragColor = vec4(c / 16.0 * k, 1.0); }`);
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.last = pass({ t: tex(), px: px(), glow: tex(), power: { value: 0.5 }, dark: { value: 0.34 }, hurt: { value: 0 }, aspect: { value: 1 }, seed: { value: 0 } }, `uniform sampler2D t, glow; uniform vec2 px; uniform float power, dark, hurt, aspect, seed;
      vec3 get(vec2 p) { return texture2D(t, p).rgb; }
      float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
      vec3 crisp() {
        vec3 m = get(v), a = get(v + px * vec2(-1, -1)), b = get(v + px * vec2(1, -1)), d = get(v + px * vec2(-1, 1)), e = get(v + px * vec2(1, 1));
        float lm = lum(m), la = lum(a), lb = lum(b), ld = lum(d), le = lum(e), low = min(lm, min(min(la, lb), min(ld, le))), high = max(lm, max(max(la, lb), max(ld, le)));
        vec3 c = m;
        if (high - low > max(0.02, high * 0.12)) {
          vec2 way = vec2(-((la + lb) - (ld + le)), (la + ld) - (lb + le)); float cut = 1.0 / (min(abs(way.x), abs(way.y)) + max((la + lb + ld + le) * 0.03, 0.006)); way = clamp(way * cut, -2.6, 2.6) * px;
          vec3 near = 0.5 * (get(v - way * 0.1667) + get(v + way * 0.1667)), far = near * 0.5 + 0.25 * (get(v - way * 0.5) + get(v + way * 0.5)); float lf = lum(far); c = lf < low || lf > high ? near : far;
        }
        vec3 soft = (a + b + d + e) * 0.25, floorC = min(m, min(min(a, b), min(d, e))), topC = max(m, max(max(a, b), max(d, e)));
        // 明暗の差が大きい所（星や窓の灯り）は、くっきりさせない。点のまわりに、よけいな模様が出てしまうため
        float calm = clamp(1.0 - (high - low) / max(high, 0.001) * 1.6, 0.0, 1.0); c = clamp(c + (c - soft) * 0.6 * calm, floorC * 0.9, min(topC * 1.05, vec3(0.985)));
        return c / (1.0 - max(c.r, max(c.g, c.b)));
      }
      void main() {
        vec3 c = crisp() + texture2D(glow, v).rgb * power;
        vec2 e = (v - 0.5) * vec2(min(1.25, aspect), min(1.25, 1.0 / aspect) + 0.15); float edge = dot(e, e);
        c *= 1.0 - dark * smoothstep(0.08, 0.72, edge);
        c += vec3(0.9, 0.08, 0.03) * hurt * smoothstep(0.1, 0.55, edge);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0;
      }`);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g, this.last); this.quad.frustumCulled = false;
  }

  resize(w, h) {
    this.main.setSize(w, h); this.even.setSize(w, h);
    let a = Math.ceil(w / 4), b = Math.ceil(h / 4);
    for (const step of this.steps) { step.setSize(Math.max(2, a), Math.max(2, b)); a = Math.ceil(a / 2); b = Math.ceil(b / 2); }
    this.last.uniforms.aspect.value = w / h;
  }
  draw(material, from, to, spread = 1) {
    const u = material.uniforms;
    u.t.value = from.texture; u.px?.value.set(spread / from.width, spread / from.height);
    this.quad.material = material; this.renderer.setRenderTarget(to); this.renderer.render(this.quad, this.camera);
  }
  render(scene, camera, hurt = 0) {
    const r = this.renderer, { steps } = this;
    r.setRenderTarget(this.main); r.render(scene, camera); this.calls = r.info.render.calls; this.triangles = r.info.render.triangles;
    const clear = r.autoClear; r.autoClear = false;
    this.draw(this.pick, this.main, steps[0]);
    for (let i = 1; i < LEVELS; i += 1) this.draw(this.down, steps[i - 1], steps[i]);
    this.up.uniforms.k.value = 0.85;
    for (let i = LEVELS - 1; i > 0; i -= 1) this.draw(this.up, steps[i], steps[i - 1]);
    const u = this.last.uniforms; u.glow.value = steps[0].texture; u.hurt.value = hurt; u.seed.value = Math.random() * 90;
    this.draw(this.press, this.main, this.even); this.draw(this.last, this.even, null);
    r.autoClear = clear;
  }
}
