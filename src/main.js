import * as THREE from 'three';
import { Player, isMobile } from './player.js';
import { buildStore } from './layout.js';
import { inject } from '@vercel/analytics';

inject();

// ── Renderer ──
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// ── Scene ──
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb0bec5);

// ── Cameras ──
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 100);

// Top-down debug camera — toggle with T key
const aspect = window.innerWidth / window.innerHeight;
const viewSize = 30;
const debugCamera = new THREE.OrthographicCamera(
  -viewSize * aspect, viewSize * aspect, viewSize, -viewSize, 0.1, 200
);
debugCamera.position.set(0, 50, 0);
debugCamera.lookAt(0, 0, 0);
let useDebugCamera = false;

// ── Shadow-casting directional light (invisible overhead source) ──
const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(5, 15, 5);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.left = -30;
dirLight.shadow.camera.right = 30;
dirLight.shadow.camera.top = 30;
dirLight.shadow.camera.bottom = -30;
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far = 50;
dirLight.shadow.bias = -0.002;
scene.add(dirLight);

// ── Debug markers (only visible from top-down view) ──
const debugGroup = new THREE.Group();
debugGroup.visible = false;
scene.add(debugGroup);

// Player marker — green circle
const playerMarker = new THREE.Mesh(
  new THREE.CircleGeometry(0.5, 16),
  new THREE.MeshBasicMaterial({ color: 0x00ff00 })
);
playerMarker.rotation.x = -Math.PI / 2;
playerMarker.position.y = 10; // above everything so it's visible from top
debugGroup.add(playerMarker);

// Player direction indicator — green line
const dirGeom = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0, 0, -2),
]);
const dirLine = new THREE.Line(dirGeom, new THREE.LineBasicMaterial({ color: 0x00ff00 }));
dirLine.position.y = 10;
debugGroup.add(dirLine);

// ── Lighting ──
// Low ambient so the ceiling panel lights are the main source
scene.add(new THREE.AmbientLight(0xffffff, 0.3));
scene.add(new THREE.HemisphereLight(0xffffff, 0x888888, 0.15));

// ── Player ──
const player = new Player(camera, renderer.domElement);

// ── Input setup ──
const prompt = document.getElementById('prompt');

if (isMobile) {
  document.body.classList.add('mobile');
  prompt.addEventListener('touchstart', (e) => {
    e.preventDefault();
    prompt.classList.add('hidden');
    document.body.classList.add('active');
    player.activate();
  }, { passive: false });
} else {
  document.addEventListener('click', () => {
    player.controls.lock();
  });
  player.controls.addEventListener('lock', () => {
    prompt.classList.add('hidden');
  });
  player.controls.addEventListener('unlock', () => {
    prompt.classList.remove('hidden');
  });
}

// ── Build store ──
buildStore(scene).then(boxes => {
  player.collisionBoxes = boxes;

  // Add yellow markers for each point light
  scene.traverse(obj => {
    if (obj.isPointLight) {
      const marker = new THREE.Mesh(
        new THREE.CircleGeometry(0.4, 8),
        new THREE.MeshBasicMaterial({ color: 0xffdd00 })
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(obj.position.x, 10, obj.position.z);
      debugGroup.add(marker);
    }
  });

  // Hide loading screen with fade
  const loading = document.getElementById('loading');
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 500);
});

// ── Debug camera toggle ──
document.addEventListener('keydown', (e) => {
  if (e.code === 'KeyT') {
    useDebugCamera = !useDebugCamera;
    debugGroup.visible = useDebugCamera;
    if (useDebugCamera) player.controls.unlock();
  }
});

// ── Resize ──
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const a = w / h;
  debugCamera.left = -viewSize * a;
  debugCamera.right = viewSize * a;
  debugCamera.updateProjectionMatrix();
  renderer.setSize(w, h);
});

// ── Raycaster for model identification ──
const raycaster = new THREE.Raycaster();
raycaster.far = 15;
const screenCenter = new THREE.Vector2(0, 0);
const label = document.getElementById('label');

function getModelName(object) {
  // Walk up the parent chain to find the root with a modelName
  let current = object;
  while (current) {
    if (current.userData && current.userData.modelName) {
      return current.userData.modelName;
    }
    current = current.parent;
  }
  return '';
}

// ── Render loop ──
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.1);
  player.update(delta);

  // Update debug markers to follow player
  if (useDebugCamera) {
    const p = camera.position;
    playerMarker.position.set(p.x, 10, p.z);
    dirLine.position.set(p.x, 10, p.z);
    dirLine.rotation.y = camera.rotation.y;
  }

  // Raycast from screen center to identify model under crosshair (desktop only)
  if (!isMobile && player.controls.isLocked) {
    raycaster.setFromCamera(screenCenter, camera);
    const hits = raycaster.intersectObjects(scene.children, true);
    const name = hits.length > 0 ? getModelName(hits[0].object) : '';
    label.textContent = name;
  } else {
    label.textContent = '';
  }

  renderer.render(scene, useDebugCamera ? debugCamera : camera);
}
animate();
