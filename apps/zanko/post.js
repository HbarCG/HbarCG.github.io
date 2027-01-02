// AFTERGLOW：仕上げ。いったん明るさの幅が広い絵に描いてから、強い光だけをにじませ、画面の色に直す。
// にじみは 1/4 の大きさから下で作るので、軽い。
import * as THREE from './three.module.min.js';

const VERT = 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: `varying vec2 v; ${fragmentShader}`, depthTest: false, depthWrite: false });
const LEVELS = 4;

export class Post {
  constructor(renderer, light) {
    this.renderer = renderer;
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: light ? 2 : 4 });
    this.steps = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    const tex = () => ({ value: null }), px = () => ({ value: new THREE.Vector2() });
    // 1回めは、明るいところだけを取り出しながら縮める。ちらつく小さな点は、明るさで割って抑える
    this.pick = pass({ t: tex(), px: px() }, `uniform sampler2D t; uniform vec2 px;
      vec3 one(vec2 o) { vec3 c = min(texture2D(t, v + o * px).rgb, vec3(40.0)); float m = max(c.r, max(c.g, c.b)); return c * smoothstep(0.75, 1.9, m) / (1.0 + m * 0.12); }
      void main() { gl_FragColor = vec4((one(vec2(-1, -1)) + one(vec2(1, -1)) + one(vec2(-1, 1)) + one(vec2(1, 1))) * 0.25, 1.0); }`);
    this.down = pass({ t: tex(), px: px() }, `uniform sampler2D t; uniform vec2 px;
      void main() { vec3 c = texture2D(t, v).rgb * 4.0; c += texture2D(t, v + px * vec2(1, 1)).rgb + texture2D(t, v + px * vec2(-1, 1)).rgb + texture2D(t, v + px * vec2(1, -1)).rgb + texture2D(t, v + px * vec2(-1, -1)).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`);
    this.up = pass({ t: tex(), px: px(), k: { value: 1 } }, `uniform sampler2D t; uniform vec2 px; uniform float k;
      void main() { vec3 c = vec3(0.0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { float w = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); c += texture2D(t, v + vec2(x, y) * px).rgb * w; } gl_FragColor = vec4(c / 16.0 * k, 1.0); }`);
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.last = pass({ t: tex(), glow: tex(), power: { value: 0.5 }, dark: { value: 0.34 }, hurt: { value: 0 }, aspect: { value: 1 }, seed: { value: 0 } }, `uniform sampler2D t, glow; uniform float power, dark, hurt, aspect, seed;
      void main() {
        vec3 c = texture2D(t, v).rgb + texture2D(glow, v).rgb * power;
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
    this.main.setSize(w, h);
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
    this.draw(this.last, this.main, null);
    r.autoClear = clear;
  }
}
