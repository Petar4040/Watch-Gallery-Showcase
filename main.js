import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

// ========== CONSTANTS ==========
const WIDTH = 10, DEPTH = 8, HEIGHT = 3.6;         // room size in metres
const EYE = 1.6;                                   // eye height of the visitor
const QUARTER = Math.PI / 2;

// ========== RENDERER (colour management) ==========
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;      // light is computed in linear space, shown in sRGB
renderer.toneMapping = THREE.ACESFilmicToneMapping;    // squeezes values above 1 instead of clipping them
document.body.appendChild(renderer.domElement);

// ========== SCENE AND CAMERA ==========
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.05, 40);
camera.position.set(0, EYE, 3);                        // start at the entrance

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ========== HELPERS ==========
// Adds a mesh to `parent` at (x, y, z). Everything receives shadows;
// glass must not cast one, because the shadow map ignores transparency.
function add(parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = !material.transparent;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const box = (parent, w, h, d, material, x, y, z) =>
  add(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);

// ========== MATERIALS (PBR: roughness and metalness) ==========
const standard = (options) => new THREE.MeshStandardMaterial(options);
const inside = THREE.BackSide;                          // the room is a box we stand inside

const MAT = {
  floor:   standard({ color: 0xa88866, roughness: 0.55, side: inside }),
  wall:    standard({ color: 0x9fb5ad, roughness: 0.92, side: inside }),
  ceiling: standard({ color: 0xd8d2c4, roughness: 0.95, side: inside }),
};

// ========== ROOM ==========
// One box seen from the inside. Faces: right, left, ceiling, floor, front, back.
const faces = [MAT.wall, MAT.wall, MAT.ceiling, MAT.floor, MAT.wall, MAT.wall];
box(scene, WIDTH, HEIGHT, DEPTH, faces, 0, HEIGHT / 2, 0).castShadow = false;

// ========== LIGHTS ==========
// Sky colour from above, ground colour from below.
// Plain white for now and the only light; week 2 adds the real lights.
scene.add(new THREE.HemisphereLight(0xffffff, 0xb0b0b0, 2));

// ========== VISITOR (first-person walking) ==========
const WALK_SPEED = 2;                                   // metres per second
const BODY_RADIUS = 0.3;                                // keeps the camera away from walls

const overlay = document.getElementById('overlay');
const controls = new PointerLockControls(camera, renderer.domElement);   // mouse look
const keys = new Set();

function walk(dt) {
  const step = WALK_SPEED * dt;
  controls.moveForward((keys.has('KeyW') - keys.has('KeyS')) * step);
  controls.moveRight((keys.has('KeyD') - keys.has('KeyA')) * step);

  const p = camera.position;
  p.x = THREE.MathUtils.clamp(p.x, BODY_RADIUS - WIDTH / 2, WIDTH / 2 - BODY_RADIUS);   // walls
  p.z = THREE.MathUtils.clamp(p.z, BODY_RADIUS - DEPTH / 2, DEPTH / 2 - BODY_RADIUS);
}

overlay.addEventListener('click', () => controls.lock());
controls.addEventListener('lock', () => { overlay.hidden = true; });
controls.addEventListener('unlock', () => { overlay.hidden = false; });   // Esc pauses
window.addEventListener('keydown', (event) => keys.add(event.code));
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

// Called every frame with the time since the last frame, in seconds.
function updateVisitor(dt) {
  if (controls.isLocked) walk(dt);
}

// ========== ANIMATION LOOP (delta time) ==========
const timer = new THREE.Timer();
timer.connect(document);                                // no time jump when the tab becomes visible again

renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.1);           // seconds since the last frame, capped
  updateVisitor(dt);
  renderer.render(scene, camera);
});
