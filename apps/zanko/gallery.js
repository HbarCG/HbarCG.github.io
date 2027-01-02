// AFTERGLOW：船の絵。3Dの形から、1度だけ小さな絵を作って使いまわす。
import * as THREE from './three.module.min.js';
import { craftModel } from './models.js';

const made = new Map();
let studio = null;

// 絵を撮るための、小さな撮影室。まわりの板の光が、船体に映りこむ
export function studioLight(renderer) {
  const room = new THREE.Scene(); room.background = new THREE.Color('#05080d');
  const panel = (color, power, size, at) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })); m.position.set(...at); m.lookAt(0, 0, 0); room.add(m); };
  panel('#fff0dc', 9, [6, 3], [-5, 6, -3]); panel('#7fc4ff', 7, [3, 8], [8, 1, 3]); panel('#6a9cd0', 4, [20, 1.6], [0, 1.5, -9]); panel('#3a5068', 2.4, [20, 20], [0, -9, 0]);
  const pmrem = new THREE.PMREMGenerator(renderer), { texture } = pmrem.fromScene(room, 0.03); pmrem.dispose();
  return texture;
}
function open() {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(480, 270, false); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.35;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 480 / 270, 0.1, 3000);
  const key = new THREE.DirectionalLight('#ffe8cc', 3.2), rim = new THREE.DirectionalLight('#8fc8ff', 2.6); key.position.set(-3, 5, -2); rim.position.set(4, 1.5, 4); scene.add(key, rim);
  scene.environment = studioLight(renderer);
  return { canvas, renderer, scene, camera };
}
function make(name) {
  studio = studio || open();
  const { canvas, renderer, scene, camera } = studio;
  const ship = craftModel(name), { center, radius } = ship.children[0].geometry.boundingSphere; scene.add(ship);
  camera.position.copy(center).add(new THREE.Vector3(-0.95, 0.52, -0.8).normalize().multiplyScalar(radius * 3.55)); camera.lookAt(center); renderer.render(scene, camera); scene.remove(ship);
  made.set(name, canvas.toDataURL('image/png'));
}
export function picture(name) {
  if (!made.has(name)) make(name);
  return `<img class="ship-pic" src="${made.get(name)}" alt="" width="240" height="135">`;
}
export const prepare = (names) => names.forEach((name) => { if (!made.has(name)) make(name); });
