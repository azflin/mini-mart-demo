import {
  Box3, Mesh, PlaneGeometry, MeshStandardMaterial, MeshBasicMaterial,
  CanvasTexture, SRGBColorSpace, PointLight, Color, TextureLoader,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const MODEL_PATH = '/assets/models/';
const PI = Math.PI;

const MODEL_NAMES = [
  'wall', 'wall-corner', 'wall-window', 'wall-door-rotate',
  'floor', 'column', 'fence', 'fence-door-rotate',
  'shelf-bags', 'shelf-boxes', 'shelf-end',
  'freezer', 'freezers-standing',
  'display-bread', 'display-fruit',
  'cash-register', 'shopping-cart', 'shopping-basket',
  'bottle-return', 'character-employee',
];

async function loadModels() {
  const loader = new GLTFLoader();
  const models = {};
  await Promise.all(
    MODEL_NAMES.map(name =>
      loader.loadAsync(`${MODEL_PATH}${name}.glb`).then(gltf => {
        gltf.scene.userData.modelName = name;
        models[name] = gltf.scene;
      })
    )
  );
  return models;
}

const S = 3; // global scale

function enableShadows(obj) {
  obj.traverse(child => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function place(scene, model, x, y, z, rotY = 0, scaleY = 1) {
  const obj = model.clone();
  obj.scale.set(S, S * scaleY, S);
  obj.position.set(x * S, y * S, z * S);
  if (rotY) obj.rotation.y = rotY;
  enableShadows(obj);
  scene.add(obj);
  return obj;
}

// ── Procedural floor texture ──
// Commercial vinyl composite tile (VCT) — warm beige with subtle speckle
function createFloorTexture() {
  const tilesX = 20;
  const tilesZ = 18;
  const tileSize = 64;
  const w = tilesX * tileSize;
  const h = tilesZ * tileSize;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  for (let tx = 0; tx < tilesX; tx++) {
    for (let tz = 0; tz < tilesZ; tz++) {
      const px = tx * tileSize;
      const py = tz * tileSize;

      // Alternate between warm beige and slightly darker beige
      const checker = (tx + tz) % 2 === 0;
      const r = checker ? 205 + Math.floor(Math.random() * 8) : 185 + Math.floor(Math.random() * 8);
      const g = checker ? 185 + Math.floor(Math.random() * 8) : 165 + Math.floor(Math.random() * 8);
      const b = checker ? 155 + Math.floor(Math.random() * 8) : 135 + Math.floor(Math.random() * 8);
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(px, py, tileSize, tileSize);

      // Vinyl speckle
      for (let i = 0; i < 80; i++) {
        const sx = px + Math.random() * tileSize;
        const sy = py + Math.random() * tileSize;
        const gray = 140 + Math.floor(Math.random() * 80);
        ctx.fillStyle = `rgba(${gray}, ${gray - 10}, ${gray - 20}, 0.15)`;
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }
    }
  }

  // Grout lines
  ctx.strokeStyle = 'rgba(120, 110, 100, 0.4)';
  ctx.lineWidth = 1.5;
  for (let tx = 0; tx <= tilesX; tx++) {
    ctx.beginPath();
    ctx.moveTo(tx * tileSize, 0);
    ctx.lineTo(tx * tileSize, h);
    ctx.stroke();
  }
  for (let tz = 0; tz <= tilesZ; tz++) {
    ctx.beginPath();
    ctx.moveTo(0, tz * tileSize);
    ctx.lineTo(w, tz * tileSize);
    ctx.stroke();
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

// ── Procedural ceiling texture ──
// Draws a commercial drop-ceiling: grid of tiles with some LED panels
// Returns { texture, emissiveTexture, panelPositions }
// panelPositions are in normalized 0..1 UV coords (for mapping to world space)
function createCeilingTexture() {
  const tilesX = 20;
  const tilesZ = 18;
  const tileW = 128;
  const tileH = 64;
  const w = tilesX * tileW;
  const h = tilesZ * tileH;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Emissive map — only LED panels glow
  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const emCtx = emCanvas.getContext('2d');
  emCtx.fillStyle = '#000';
  emCtx.fillRect(0, 0, w, h);

  // Base tile color — off-white with subtle variation
  for (let tx = 0; tx < tilesX; tx++) {
    for (let tz = 0; tz < tilesZ; tz++) {
      const brightness = 225 + Math.floor(Math.random() * 12);
      ctx.fillStyle = `rgb(${brightness}, ${brightness}, ${brightness + 3})`;
      ctx.fillRect(tx * tileW, tz * tileH, tileW, tileH);

      for (let i = 0; i < 60; i++) {
        const sx = tx * tileW + Math.random() * tileW;
        const sy = tz * tileH + Math.random() * tileH;
        const gray = 200 + Math.floor(Math.random() * 30);
        ctx.fillStyle = `rgba(${gray}, ${gray}, ${gray}, 0.3)`;
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
  }

  // Grid lines
  ctx.strokeStyle = '#888';
  ctx.lineWidth = 3;
  for (let tx = 0; tx <= tilesX; tx++) {
    ctx.beginPath();
    ctx.moveTo(tx * tileW, 0);
    ctx.lineTo(tx * tileW, h);
    ctx.stroke();
  }
  for (let tz = 0; tz <= tilesZ; tz++) {
    ctx.beginPath();
    ctx.moveTo(0, tz * tileH);
    ctx.lineTo(w, tz * tileH);
    ctx.stroke();
  }

  // LED panels + collect positions
  const panelPositions = [];
  for (let tx = 0; tx < tilesX; tx++) {
    for (let tz = 0; tz < tilesZ; tz++) {
      const isLED = (tx + tz * 2) % 7 === 0;
      if (!isLED) continue;

      const px = tx * tileW;
      const py = tz * tileH;
      const inset = 8;

      ctx.fillStyle = '#f0f2f5';
      ctx.fillRect(px + inset, py + inset, tileW - inset * 2, tileH - inset * 2);
      const innerInset = 16;
      ctx.fillStyle = '#f8faff';
      ctx.fillRect(px + innerInset, py + innerInset, tileW - innerInset * 2, tileH - innerInset * 2);
      ctx.strokeStyle = '#ccc';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + inset, py + inset, tileW - inset * 2, tileH - inset * 2);

      // Emissive — bright white where LED panels are
      emCtx.fillStyle = '#fff';
      emCtx.fillRect(px + inset, py + inset, tileW - inset * 2, tileH - inset * 2);

      // Store center of this panel in normalized coords
      panelPositions.push({
        u: (tx + 0.5) / tilesX,
        v: (tz + 0.5) / tilesZ,
      });
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const emissiveTexture = new CanvasTexture(emCanvas);
  emissiveTexture.colorSpace = SRGBColorSpace;

  return { texture, emissiveTexture, panelPositions };
}

// ─────────────────────────────────────────────────
// Store footprint: 16 wide (X) x 14 deep (Z)
// X: -8 … +8,  Z: -7 … +7
// Front entrance at Z = +7, back wall at Z = -7
// All coordinates are in "layout units" — multiplied by S=3 in place()
// ─────────────────────────────────────────────────

export async function buildStore(scene) {
  const models = await loadModels();
  const collisionBoxes = [];

  function addCollider(obj) {
    collisionBoxes.push(new Box3().setFromObject(obj));
    return obj;
  }

  function placeC(model, x, y, z, rotY = 0, scaleY = 1) {
    return addCollider(place(scene, model, x, y, z, rotY, scaleY));
  }

  const WALL_H = 1.5; // stretch walls to match ceiling height

  // ── Store dimensions ──
  const storeW = 16 * S;
  const storeD = 14 * S;

  // ── Floor ── single plane with procedural tile texture
  const floorTex = createFloorTexture();
  const floorGeo = new PlaneGeometry(storeW, storeD);
  const floorMat = new MeshStandardMaterial({ map: floorTex });
  const floor = new Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.01, 0);
  floor.receiveShadow = true;
  scene.add(floor);

  // ── Ceiling ──
  const { texture: ceilTex, emissiveTexture: ceilEmTex, panelPositions } = createCeilingTexture();
  const ceilY = 1.5 * S;
  const ceilGeo = new PlaneGeometry(storeW, storeD);
  const ceilMat = new MeshStandardMaterial({
    map: ceilTex,
    emissiveMap: ceilEmTex,
    emissive: new Color(0xffffff),
    emissiveIntensity: 1.5,
  });
  const ceiling = new Mesh(ceilGeo, ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, ceilY, 0);
  scene.add(ceiling);

  // Sparse grid of lights, placed well below ceiling to avoid hotspots on it
  for (let lx = -storeW / 2 + 6; lx < storeW / 2; lx += 12) {
    for (let lz = -storeD / 2 + 5; lz < storeD / 2; lz += 10) {
      const light = new PointLight(0xffeedd, 4.0, 30, 1.5);
      light.position.set(lx, ceilY - 1.5, lz);
      scene.add(light);
    }
  }

  // ── Back wall (Z = -7) ── 16 segments
  for (let x = -7.5; x <= 7.5; x += 1) {
    placeC(models['wall'], x, 0, -7, 0, WALL_H);
  }

  // ── Front wall (Z = +7) ── with windows and door
  const frontWalls = [
    ['wall',        -7.5],
    ['wall',        -6.5],
    ['wall',        -5.5],
    ['wall-window', -4.5],
    ['wall',        -3.5],
    ['wall',        -2.5],
    ['wall-window', -1.5],
    ['wall-door-rotate', -0.5],
    ['wall',         0.5],
    ['wall-window',  1.5],
    ['wall',         2.5],
    ['wall',         3.5],
    ['wall-window',  4.5],
    ['wall',         5.5],
    ['wall',         6.5],
    ['wall',         7.5],
  ];
  for (const [type, x] of frontWalls) {
    placeC(models[type], x, 0, 7, PI, WALL_H);
  }

  // ── Left wall (X = -8) ──
  for (let z = -6.5; z <= 6.5; z += 1) {
    placeC(models['wall'], -8, 0, z, PI / 2, WALL_H);
  }

  // ── Right wall (X = +8) ──
  for (let z = -6.5; z <= 6.5; z += 1) {
    placeC(models['wall'], 8, 0, z, -PI / 2, WALL_H);
  }

  // ── Corners ──
  placeC(models['wall-corner'], -8, 0, -7,  PI / 2, WALL_H);
  placeC(models['wall-corner'],  8, 0, -7,  0, WALL_H);
  placeC(models['wall-corner'], -8, 0,  7,  PI, WALL_H);
  placeC(models['wall-corner'],  8, 0,  7, -PI / 2, WALL_H);

  // ── Standing freezers along back wall ──
  for (let x = -6; x <= 6; x += 1.5) {
    placeC(models['freezers-standing'], x, 0, -6.2);
  }

  // ── Aisle 1: shelf-bags and shelf-boxes facing each other ──
  for (let x = -5; x <= 2; x += 0.8) {
    placeC(models['shelf-bags'], x, 0, -3.5);
  }
  placeC(models['shelf-end'], -5.8, 0, -3.5, PI / 2);
  placeC(models['shelf-end'],  2.8, 0, -3.5, -PI / 2);

  for (let x = -5; x <= 2; x += 0.8) {
    placeC(models['shelf-boxes'], x, 0, -1.5, PI);
  }
  placeC(models['shelf-end'], -5.8, 0, -1.5, PI / 2);
  placeC(models['shelf-end'],  2.8, 0, -1.5, -PI / 2);

  // ── Aisle 2: second pair of shelves ──
  for (let x = -5; x <= 2; x += 0.8) {
    placeC(models['shelf-bags'], x, 0, 1.5);
  }
  placeC(models['shelf-end'], -5.8, 0, 1.5, PI / 2);
  placeC(models['shelf-end'],  2.8, 0, 1.5, -PI / 2);

  for (let x = -5; x <= 2; x += 0.8) {
    placeC(models['shelf-boxes'], x, 0, 3.5, PI);
  }
  placeC(models['shelf-end'], -5.8, 0, 3.5, PI / 2);
  placeC(models['shelf-end'],  2.8, 0, 3.5, -PI / 2);

  // ── Product label sticker (floating plane) ──
  const labelTex = new TextureLoader().load('/assets/minion.png');
  labelTex.colorSpace = SRGBColorSpace;
  const labelGeo = new PlaneGeometry(0.8, 0.8);
  const labelMat = new MeshBasicMaterial({ map: labelTex });
  const labelMesh = new Mesh(labelGeo, labelMat);
  // Place on the front face of a shelf-boxes in aisle 1 (z=-1.5, rotated PI so front faces +Z)
  // shelf at x=-1 in layout coords, front face z ≈ -1.5 + 0.35 = -1.15 in layout
  labelMesh.position.set(-1 * S, 0.5 * S, -1.15 * S + 0.05);
  scene.add(labelMesh);

  // ── Small freezers on right side ──
  placeC(models['freezer'], 6.5, 0, -4, -PI / 2);
  placeC(models['freezer'], 6.5, 0, -3, -PI / 2);
  placeC(models['freezer'], 6.5, 0, -2, -PI / 2);

  // ── Displays on right side ──
  placeC(models['display-fruit'], 5.5, 0, 0);
  placeC(models['display-fruit'], 6.5, 0, 0);
  placeC(models['display-bread'], 5.5, 0, 1.5);
  placeC(models['display-bread'], 6.5, 0, 1.5);

  // ── Cash registers near front ──
  placeC(models['cash-register'], -3, 0, 5.5, PI);
  placeC(models['cash-register'],  0, 0, 5.5, PI);
  placeC(models['cash-register'],  3, 0, 5.5, PI);

  // ── Checkout fences ──
  placeC(models['fence'], -4.5, 0, 6);
  placeC(models['fence'], -3.5, 0, 6);
  placeC(models['fence'], -1.5, 0, 6);
  placeC(models['fence'], -0.5, 0, 6);
  placeC(models['fence'],  1.5, 0, 6);
  placeC(models['fence'],  2.5, 0, 6);
  placeC(models['fence'],  4.5, 0, 6);

  // ── Employee behind register ──
  const emp = SkeletonUtils.clone(models['character-employee']);
  emp.scale.setScalar(S * 0.75);
  emp.position.set(-3 * S, 0, 4.8 * S);
  emp.rotation.y = PI;
  enableShadows(emp);
  scene.add(emp);
  // Manual AABB for skinned mesh — approximate her size at S*0.5
  const empRadius = 0.5;
  const empHeight = 1.2;
  const empPos = emp.position;
  collisionBoxes.push(new Box3().set(
    { x: empPos.x - empRadius, y: 0, z: empPos.z - empRadius },
    { x: empPos.x + empRadius, y: empHeight, z: empPos.z + empRadius },
  ));

  // ── Bottle return in back-left corner ──
  placeC(models['bottle-return'], -7, 0, -5.5, PI / 2);

  // ── Shopping carts near entrance ──
  place(scene, models['shopping-cart'], 5.5, 0, 5.5, PI);
  place(scene, models['shopping-cart'], 6.2, 0, 5.5, PI);
  place(scene, models['shopping-cart'], 6.9, 0, 5.5, PI);

  // ── Shopping baskets ──
  place(scene, models['shopping-basket'], 5, 0, 5);
  place(scene, models['shopping-basket'], 5.4, 0, 5);
  place(scene, models['shopping-basket'], 5.8, 0, 5);

  // ── Columns (stretched to reach ceiling at 1.5) ──
  for (const [cx, cz] of [[-4, -4.5], [4, -4.5], [-4, 3], [4, 3]]) {
    const col = models['column'].clone();
    col.scale.set(S, S * 1.5, S); // stretch Y to reach ceiling
    col.position.set(cx * S, 0, cz * S);
    scene.add(col);
    collisionBoxes.push(new Box3().setFromObject(col));
  }

  return collisionBoxes;
}
