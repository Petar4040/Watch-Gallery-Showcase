import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

// ========== CONSTANTS ==========
const WIDTH = 10, DEPTH = 9, HEIGHT = 3.6;         // metres
const EYE = 1.6;
const CASE_Z = -0.5;                               // centre of the rug
const QUARTER = Math.PI / 2;

// Circles the visitor cannot walk into: [x, z, radius]
const OBSTACLES = [
  [-4.2, -0.9, 0.9], [-4.2, 0.1, 0.9], [-4.3, 1.55, 0.6],          // sofa and side table
  [4, -1.2, 0.65], [3.9, 0.9, 0.65], [3.4, -0.15, 0.55],           // chairs and pouf
  [-4.3, -3.8, 0.7], [4.3, -3.8, 0.7],                              // plants
];

// ========== RENDERER (colour management) ==========
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;      // lighting is linear, output is sRGB
renderer.toneMapping = THREE.ACESFilmicToneMapping;    // compresses bright values, no clipping
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

// ========== SCENE AND CAMERA ==========
const scene = new THREE.Scene();
const studio = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04);
scene.environment = studio.texture;                    // PMREM: what metals reflect
scene.environmentIntensity = 0.45;

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.05, 40);
camera.position.set(0, EYE, 3.6);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ========== HELPERS ==========
// Glass casts no shadow, because the shadow map ignores transparency.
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

const cylinder = (parent, radius, height, material, x, y, z) =>
  add(parent, new THREE.CylinderGeometry(radius, radius, height, 48), material, x, y, z);

// ========== TEXTURES (colour and normal maps from public/textures) ==========
const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
const textureLoader = new THREE.TextureLoader();

// Colour maps are sRGB; a normal map is data, so NoColorSpace.
function loadTexture(name, colorSpace = THREE.SRGBColorSpace) {
  const texture = textureLoader.load(`textures/${name}.png`);
  texture.colorSpace = colorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;   // mipmaps: no shimmer far away
  texture.anisotropy = maxAnisotropy;                   // sharp at low angles
  return texture;
}

function tile(texture) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(5, 4);
  return texture;
}

const wood = tile(loadTexture('wood'));
const woodNormal = tile(loadTexture('wood-normal', THREE.NoColorSpace));   // colour = direction

// ========== MATERIALS (PBR: roughness and metalness) ==========
const standard = (options) => new THREE.MeshStandardMaterial(options);
const inside = THREE.BackSide;                          // we stand inside the box

const MAT = {
  floor:    standard({ map: wood, normalMap: woodNormal, roughness: 0.45, side: inside }),
  wall:     standard({ color: 0x1e4533, roughness: 0.85, side: inside }),
  ceiling:  standard({ color: 0x1e4533, emissive: 0x0b1d14, roughness: 0.9, side: inside }),
  greenDeep: standard({ color: 0x0f291d, roughness: 0.8 }),
  greenSoft: standard({ color: 0x2f6048, roughness: 0.8 }),
  rug:      standard({ map: loadTexture('rug'), roughness: 1 }),
  walnut:   standard({ color: 0x2a190e, roughness: 0.35 }),
  brass:    standard({ color: 0xc9a24a, metalness: 1, roughness: 0.3 }),
  orbits:   standard({ map: loadTexture('painting'), roughness: 0.7 }),
};

// ========== ROOM ==========
// Faces: right, left, ceiling, floor, front, back.
const faces = [MAT.wall, MAT.wall, MAT.ceiling, MAT.floor, MAT.wall, MAT.wall];
box(scene, WIDTH, HEIGHT, DEPTH, faces, 0, HEIGHT / 2, 0).castShadow = false;

// ========== WALL ACCENTS (shades of dark green) ==========
// One group per wall: x runs along it, +z points into the room.
const [back, front, left, right] = [
  [0, -DEPTH / 2, 0, WIDTH], [0, DEPTH / 2, Math.PI, WIDTH],            // x, z, turn, length
  [-WIDTH / 2, 0, QUARTER, DEPTH], [WIDTH / 2, 0, -QUARTER, DEPTH],
].map(([x, z, turn, length]) => {
  const wall = new THREE.Group();
  wall.position.set(x, 0, z);
  wall.rotation.y = turn;
  scene.add(wall);
  box(wall, length, 0.9, 0.03, MAT.greenDeep, 0, 0.45, 0.015).castShadow = false;
  box(wall, length, 0.015, 0.035, MAT.brass, 0, 0.91, 0.017);
  return wall;
});

// Vertical band from the gold line to the ceiling.
const BAND_BOTTOM = 0.92;
function band(wall, along, width, depth, material) {
  box(wall, width, HEIGHT - BAND_BOTTOM, depth, material,
    along, (HEIGHT + BAND_BOTTOM) / 2, depth / 2).castShadow = false;
}

band(left, 0.4, 2.6, 0.01, MAT.greenSoft);              // lighter field behind each exhibit
band(right, -0.4, 2.6, 0.01, MAT.greenSoft);

// five slats near each corner
for (const [wall, middle] of [[left, -3.1], [left, 3.1], [right, -3.1], [right, 3.1],
  [back, -3.9], [back, 3.9], [front, -3], [front, 3]]) {
  for (let i = -2; i <= 2; i++) {
    band(wall, middle + i * 0.18, 0.08, 0.05, i % 2 ? MAT.greenSoft : MAT.greenDeep);
  }
}

const rug = add(scene, new THREE.CircleGeometry(1.9, 64), MAT.rug, 0, 0.006, CASE_Z);
rug.rotation.x = -QUARTER;
rug.castShadow = false;

// framed painting, right wall
box(scene, 0.05, 1.22, 1.62, MAT.brass, WIDTH / 2 - 0.03, 1.95, -0.4);
add(scene, new THREE.PlaneGeometry(1.5, 1.1), MAT.orbits, WIDTH / 2 - 0.057, 1.95, -0.4).rotation.y = -QUARTER;

// ========== FURNITURE (finished 3D models from public/models) ==========
const loader = new GLTFLoader();

// One copy per spot [x, y, z, turn, scale]; `fabric` recolours upholstery.
async function place(file, spots, fabric) {
  const { scene: model } = await loader.loadAsync(`models/${file}.glb`);
  model.traverse((part) => {
    if (!part.isMesh) return;
    if (fabric && part.material.name.includes('fabric')) {
      part.material.color.set(fabric);
      part.material.sheenColor?.set(fabric);
    }
    part.receiveShadow = true;
    part.castShadow = !part.material.transparent;
  });
  for (const [x, y, z, turn, scale] of spots) {
    const copy = model.clone();
    copy.position.set(x, y, z);
    copy.rotation.y = turn;
    copy.scale.setScalar(scale);
    scene.add(copy);
  }
}

cylinder(scene, 0.34, 0.04, MAT.walnut, -4.4, 0.56, 1.55);      // side table
cylinder(scene, 0.03, 0.54, MAT.brass, -4.4, 0.27, 1.55);
cylinder(scene, 0.22, 0.03, MAT.brass, -4.4, 0.015, 1.55);

place('sofa', [[-4.3, 0, -0.4, QUARTER, 1.15]], 0x6e1426);              // burgundy
place('oil-lamp', [[-4.4, 0.58, 1.55, 0, 0.95]]);
place('chair', [[4.1, 0, -1.2, -QUARTER + 0.25, 1.3], [4, 0, 0.9, -QUARTER - 0.25, 1.3]], 0x6e1426);
place('pouf', [[3.4, 0, -0.15, 0, 1.2]]);
place('plant', [[-4.3, 0, -3.8, 0.8, 1.7], [4.3, 0, -3.8, -0.8, 1.7]]);
place('wall-lamp', [[-4.98, 2.95, -0.4, QUARTER, 1.6], [4.98, 2.95, -0.4, -QUARTER, 1.6]]);

// ========== LIGHTS AND SHADOWS ==========
// Three types: hemisphere (fill), directional (sun), point (lamps).
const fill = new THREE.HemisphereLight(0x9ab4d8, 0x3a2a1c, 0.9);   // no black shadows
const sun = new THREE.DirectionalLight(0xfff1dd, 0.8);
sun.position.set(2, 6, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);                     // bigger = sharper shadows
sun.shadow.normalBias = 0.02;                           // stops shadow acne
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });   // shadow camera: whole room

scene.add(fill, sun);

// oil lamp and two wall lamps
for (const [x, y, z, power] of [[-4.4, 1.06, 1.55, 3], [-4.6, 2.65, -0.4, 4], [4.6, 2.65, -0.4, 4]]) {
  const glow = new THREE.PointLight(0xffb66e, power);
  glow.position.set(x, y, z);
  scene.add(glow);
}

// ========== VISITOR (first-person walking) ==========
const WALK_SPEED = 2, BODY_RADIUS = 0.3;                // m/s, m

const overlay = document.getElementById('overlay');
const controls = new PointerLockControls(camera, renderer.domElement);
const keys = new Set();

function walk(dt) {
  const step = WALK_SPEED * dt, p = camera.position;
  controls.moveForward((keys.has('KeyW') - keys.has('KeyS')) * step);
  controls.moveRight((keys.has('KeyD') - keys.has('KeyA')) * step);
  p.x = THREE.MathUtils.clamp(p.x, BODY_RADIUS - WIDTH / 2, WIDTH / 2 - BODY_RADIUS);   // walls
  p.z = THREE.MathUtils.clamp(p.z, BODY_RADIUS - DEPTH / 2, DEPTH / 2 - BODY_RADIUS);
  for (const [x, z, radius] of OBSTACLES) {                                             // furniture
    const dx = p.x - x, dz = p.z - z, distance = Math.hypot(dx, dz);
    if (distance < radius) p.set(x + dx / distance * radius, EYE, z + dz / distance * radius);
  }
}

overlay.addEventListener('click', () => controls.lock());
controls.addEventListener('lock', () => { overlay.hidden = true; });
controls.addEventListener('unlock', () => { overlay.hidden = false; });   // Esc pauses
window.addEventListener('keydown', ({ code }) => keys.add(code));
window.addEventListener('keyup', ({ code }) => keys.delete(code));
window.addEventListener('blur', () => keys.clear());

// ========== ANIMATION LOOP (delta time) ==========
const timer = new THREE.Timer();
timer.connect(document);                                // no jump after a tab switch

renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.1);           // seconds, capped
  if (controls.isLocked) walk(dt);
  renderer.render(scene, camera);
});