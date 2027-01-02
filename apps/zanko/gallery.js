// 残光航路：船の絵。3Dの形から、1度だけ小さな絵を作って使いまわす。
import * as THREE from './three.module.min.js';
import { craftModel } from './models.js';

const made = new Map();
export function picture(name) {
  if (!made.has(name)) makeAll([name]);
  return `<img class="ship-pic" src="${made.get(name)}" alt="" width="260" height="150">`;
}
function makeAll(names) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(520, 300, false); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.35;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 520 / 300, 0.1, 500);
  const key = new THREE.DirectionalLight('#ffe2bd', 4.4), rim = new THREE.DirectionalLight('#8fc2ff', 3); key.position.set(-3, 4, -2); rim.position.set(4, 1, 3); scene.add(key, rim, new THREE.HemisphereLight('#aebcd0', '#4a3a30', 1.5));
  for (const name of names) {
    const ship = craftModel(name), { center, radius } = ship.children[0].geometry.boundingSphere; scene.add(ship);
    camera.position.copy(center).add(new THREE.Vector3(-0.82, 0.5, -0.95).normalize().multiplyScalar(radius * 3.1)); camera.lookAt(center); renderer.render(scene, camera); made.set(name, canvas.toDataURL('image/png')); scene.remove(ship);
  }
  renderer.dispose(); renderer.forceContextLoss();
}
export const prepare = makeAll;
