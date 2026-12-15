import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ROADS, BOUNDS, onRoad } from "./roads.js";

export const PLACES = {
  hospital: { x: -120, z: 120, name: "Hospital", color: "#ff5c6c" },
  police: { x: 200, z: -120, name: "Police Station", color: "#4d8dff" },
  garage: { x: -40, z: -40, name: "Garage", color: "#ffb020" },
  guns: { x: 120, z: 200, name: "Ammo Shop", color: "#c77dff" },
  food: { x: -200, z: -40, name: "Chai & Food", color: "#4ade80" },
  dhaba: { x: 785, z: 660, name: "Highway Dhaba", color: "#4ade80" }
};
// Door marker for each place: on the pavement, south side of the block.
for (const [key, p] of Object.entries(PLACES)) {
  p.door = key === "dhaba" ? { x: p.x, z: p.z } : { x: p.x, z: p.z - 29 };
}

let seed = 4242;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = list => list[Math.floor(rand() * list.length)];

const CHUNK = 320;

export function createWorld(scene) {
  const chunks = new Map();
  const colliders = new Map();
  const CELL = 40;

  function solidBox(minX, minZ, maxX, maxZ) {
    const box = { minX, minZ, maxX, maxZ };
    for (let i = Math.floor(minX / CELL); i <= Math.floor(maxX / CELL); i++)
      for (let j = Math.floor(minZ / CELL); j <= Math.floor(maxZ / CELL); j++) {
        const key = i + ":" + j;
        if (!colliders.has(key)) colliders.set(key, []);
        colliders.get(key).push(box);
      }
  }

  // Everything static is merged into a few meshes per map chunk.
  function add(layer, geo, color, x, y, z, ry = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([c.r, c.g, c.b], i);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const key = `${layer}|${Math.floor(x / CHUNK)}|${Math.floor(z / CHUNK)}`;
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push(g);
  }
  const box = (w, h, d, color, x, y, z, ry, layer = "solid") =>
    add(layer, new THREE.BoxGeometry(w, h, d), color, x, y, z, ry);
  const plane = (w, d, color, x, y, z) =>
    add("flat", new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), color, x, y, z);

  function tree(x, z, s = 1) {
    box(0.4 * s, 2.4 * s, 0.4 * s, 0x5b3b25, x, 1.2 * s, z);
    add("solid", new THREE.IcosahedronGeometry(1.7 * s, 0), pick([0x2f7d45, 0x3d8f4a, 0x256b3c]), x, 3.2 * s, z);
    solidBox(x - 0.35, z - 0.35, x + 0.35, z + 0.35);
  }
  function palm(x, z) {
    box(0.35, 6, 0.35, 0x8a6a45, x, 3, z);
    for (let a = 0; a < 5; a++)
      box(3.2, 0.12, 0.7, 0x2f9e58, x + Math.cos(a * 1.257) * 1.5, 6, z - Math.sin(a * 1.257) * 1.5, a * 1.257);
    solidBox(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
  }
  function cactus(x, z) {
    box(0.6, 3, 0.6, 0x3f7a4a, x, 1.5, z);
    box(1.8, 0.4, 0.4, 0x3f7a4a, x, 1.8, z);
    solidBox(x - 0.4, z - 0.4, x + 0.4, z + 0.4);
  }

  // Box with window texture; one tile is 32 units.
  function tower(w, h, d, color, x, z) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    [[d, h], [d, h], null, null, [w, h], [w, h]].forEach((size, f) => {
      for (let v = f * 4; v < f * 4 + 4; v++)
        size ? uv.setXY(v, uv.getX(v) * size[0] / 32, uv.getY(v) * size[1] / 32) : uv.setXY(v, 0, 0);
    });
    add("window", geo, color, x, h / 2, z);
    solidBox(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
  }

  function house(x, z, color) {
    const w = 10 + rand() * 6, d = 9 + rand() * 5, h = 4 + rand() * 2.5;
    box(w, h, d, color, x, h / 2, z);
    add("solid", new THREE.ConeGeometry(0.78, 3, 4).rotateY(Math.PI / 4).scale(w, 1, d),
      pick([0x8c3b2e, 0x5a4a42, 0x2e4a6b]), x, h + 1.5, z);
    box(1.4, 2.4, 0.1, 0x3b2618, x, 1.2, z - d / 2 - 0.05);
    for (const s of [-1, 1]) box(1.8, 1.4, 0.1, 0xffe3a1, x + s * w * 0.3, 2.3, z - d / 2 - 0.05, 0, "glow");
    solidBox(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
  }

  // Ground: land, desert, beach and sea.
  plane(2400, 2400, 0x3c5a34, 700, -0.2, 300);
  plane(1100, 420, 0xb08d5a, 0, -0.17, -690);
  plane(110, 2400, 0xd9c08c, -480, -0.15, 300);
  plane(900, 2400, 0x1d6fa5, -985, -0.14, 300);

  // Roads and markings.
  ROADS.forEach(([x1, z1, x2, z2, w], i) => {
    const vertical = x1 === x2;
    const length = (vertical ? z2 - z1 : x2 - x1) + w;
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    // Long roads are cut into pieces so far parts can be skipped when drawing.
    const pieces = Math.ceil(length / 160);
    for (let p = 0; p < pieces; p++) {
      const t = -length / 2 + (p + 0.5) * length / pieces;
      plane(vertical ? w : length / pieces, vertical ? length / pieces : w, 0x2b2f36,
        cx + (vertical ? 0 : t), vertical ? 0 : 0.006 + (i % 3) * 0.001, cz + (vertical ? t : 0));
    }
    for (let p = (vertical ? z1 : x1) + 6; p < (vertical ? z2 : x2); p += 10) {
      const x = vertical ? x1 : p, z = vertical ? p : z1;
      const crossing = ROADS.some(([a1, b1, a2, b2, o]) => (a1 === a2) !== vertical &&
        x > a1 - o / 2 - 3 && x < a2 + o / 2 + 3 && z > b1 - o / 2 - 3 && z < b2 + o / 2 + 3);
      if (!crossing) box(vertical ? 0.25 : 4.5, 0.02, vertical ? 4.5 : 0.25, 0xe0d28a, x, 0.025, z, 0, "flat");
    }
    // Street lamps.
    for (let p = (vertical ? z1 : x1) + 20; p < (vertical ? z2 : x2); p += 40) {
      for (const s of [-1, 1]) {
        const off = s * (w / 2 + 2);
        const x = vertical ? x1 + off : p, z = vertical ? p : z1 + off;
        if (onRoad(x, z, 1) || w > 30) continue;
        box(0.25, 7, 0.25, 0x3a424c, x, 3.5, z);
        box(0.7, 0.35, 0.7, 0xffd98a, x, 7.1, z, 0, "glow");
        solidBox(x - 0.2, z - 0.2, x + 0.2, z + 0.2);
      }
    }
  });

  // ---- Neon City ----
  const special = Object.entries(PLACES);
  for (let x = -360; x <= 360; x += 80) {
    for (let z = -360; z <= 360; z += 80) {
      plane(61, 61, 0x6b7078, x, 0.03, z);
      const place = special.find(([, p]) => p.x === x && p.z === z);
      if (place) {
        const [key, p] = place;
        const h = key === "food" ? 6 : 14;
        box(34, h, 30, p.color, x, h / 2, z);
        box(30, 2.2, 0.3, 0xffffff, x, h - 2, z - 15.2, 0, "glow");
        box(5, 4, 0.2, 0x151a22, x, 2, z - 15.1);
        if (key === "hospital") {
          box(2, 7, 0.3, 0xe11d48, x, h + 4, z - 14, 0, "glow");
          box(7, 2, 0.3, 0xe11d48, x, h + 4, z - 14, 0, "glow");
        }
        solidBox(x - 17, z - 15, x + 17, z + 15);
      } else if ((x === 40 && z === 40) || (x === -280 && z === 200)) {
        plane(60, 60, 0x3f8a48, x, 0.05, z);
        box(8, 0.8, 8, 0x9aa4ad, x, 0.4, z);
        box(5, 1, 5, 0x3fb6e8, x, 0.5, z, 0, "glow");
        solidBox(x - 4, z - 4, x + 4, z + 4);
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6;
          tree(x + Math.cos(a) * 22, z + Math.sin(a) * 22);
        }
      } else {
        const downtown = Math.hypot(x, z) < 230;
        const w = 22 + rand() * 20, d = 22 + rand() * 20;
        const h = downtown ? 24 + rand() * 55 : 10 + rand() * 22;
        const bx = x + (rand() - 0.5) * 2 * (24 - w / 2), bz = z + (rand() - 0.5) * 2 * (24 - d / 2);
        tower(w, h, d, pick([0x46536a, 0x5a4d63, 0x3f6470, 0x6a5a4d, 0x4d4f66]), bx, bz);
        box(w * 0.4, 2, d * 0.4, 0x2a3038, bx, h + 1, bz);
        const neon = pick([0x00e5ff, 0xff2ea6, 0xffb300, 0x7c5cff, 0x2dff9a]);
        box(w + 0.4, 0.4, 0.2, neon, bx, 4.4, bz - d / 2 - 0.1, 0, "glow");
        box(0.2, 0.4, d + 0.4, neon, bx + w / 2 + 0.1, 4.4, bz, 0, "glow");
      }
      for (const [tx, tz] of [[-28, -12], [28, 12], [-12, 28]]) tree(x + tx, z + tz, 0.8);
    }
  }

  // ---- Sunrise Town ----
  const paints = [0xe8d5b0, 0xd9a48f, 0xa9c5c9, 0xc9d9a9, 0xf0e6dc];
  for (let x = 1360; x <= 1600; x += 80)
    for (let z = -120; z <= 120; z += 80) {
      plane(62, 62, 0x58804a, x, 0.04, z);
      for (const [dx, dz] of [[-15, -14], [15, -14], [-15, 15], [15, 15]]) house(x + dx, z + dz, pick(paints));
      tree(x, z, 1.2);
    }
  tower(16, 34, 16, 0xd8c39a, 1700, 40);

  // ---- Highway dhaba ----
  const d = PLACES.dhaba;
  box(22, 5, 12, 0xc2410c, d.x - 16, 2.5, d.z);
  box(20, 1.6, 0.3, 0xffffff, d.x - 16, 4.4, d.z - 6.2, 0, "glow");
  solidBox(d.x - 27, d.z - 6, d.x - 5, d.z + 6);

  // ---- Airport ----
  for (const x of [-220, -120, 130, 230]) {
    box(60, 16, 34, 0x8c96a3, x, 8, -680);
    box(44, 11, 0.3, 0x2b313b, x, 5.5, -697.2);
    solidBox(x - 30, -697, x + 30, -663);
  }
  for (const x of [-250, 250]) {
    box(30, 3.4, 3.4, 0xf2f4f7, x, 3.4, -806);
    box(5, 0.4, 30, 0xf2f4f7, x, 3.2, -806);
    box(3, 5, 0.4, 0xd61f45, x - 13, 7, -806);
    solidBox(x - 15, -808, x + 15, -804);
  }
  box(6, 30, 6, 0xd0d5dd, 60, 15, -690);
  box(11, 5, 11, 0x35c8ff, 60, 32, -690, 0, "glow");
  solidBox(57, -693, 63, -687);

  // ---- Beach ----
  for (let z = -840; z < 1400; z += 28) palm(-455 - rand() * 40, z + rand() * 10);
  for (let z = -300; z < 320; z += 44) {
    box(3.5, 0.15, 3.5, pick([0xff6b6b, 0x4dd4ff, 0xffd166]), -500, 2.6, z);
    box(0.15, 2.6, 0.15, 0xdddddd, -500, 1.3, z);
  }
  for (let i = 0; i < 9; i++) box(9 - i * 0.5, 4, 9 - i * 0.5, i % 2 ? 0xd62839 : 0xf5f5f5, -500, 2 + i * 4, 480);
  box(4, 3, 4, 0xfff1a8, -500, 39, 480, 0, "glow");
  solidBox(-505, 475, -495, 485);

  // ---- Countryside, desert and hills ----
  const inTown = (x, z) =>
    (Math.abs(x) < 440 && Math.abs(z) < 440) || (x > 1300 && x < 1720 && Math.abs(z) < 200) ||
    (Math.abs(x - 785) < 45 && Math.abs(z - 660) < 40);
  for (let i = 0; i < 1600; i++) {
    const x = -420 + rand() * 2200, z = -480 + rand() * 1900;
    if (inTown(x, z) || onRoad(x, z, 8)) continue;
    tree(x, z, 0.9 + rand());
  }
  for (let i = 0; i < 160; i++) {
    const x = -420 + rand() * 1500, z = -860 + rand() * 360;
    if (!onRoad(x, z, 10) && !(Math.abs(x) < 320 && z < -640 && z > -840)) cactus(x, z);
  }
  for (let i = 0; i < 24; i++) {
    const x = 120 + rand() * 1350, z = 220 + rand() * 1000;
    if ((x > 720 && x < 880) || (x > 1460)) continue;
    house(x, z, pick(paints));
    for (let k = 0; k < 6; k++) box(1.2, 1.2, 1.2, 0xd9b44a, x + 12 + k * 1.6, 0.6, z + 4);
  }
  for (let x = -300; x < 2100; x += 170)
    add("solid", new THREE.ConeGeometry(110, 60 + rand() * 90, 6), pick([0x34503a, 0x45614a, 0x54604f]), x, 25, 1570);
  for (let z = -900; z < 1500; z += 170)
    add("solid", new THREE.ConeGeometry(100, 50 + rand() * 80, 6), 0x54604f, 1910, 20, z);

  // Window texture for towers.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d");
  const windows = canvas.getContext("2d");
  windows.fillStyle = "#000";
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      g.fillStyle = pick(["#ffd9a0", "#9fdcff", "#ffe9c4", "#14202c", "#14202c", "#101a24", "#101a24"]);
      g.fillRect(x * 16 + 4, y * 16 + 4, 8, 9);
    }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;

  const materials = {
    solid: new THREE.MeshLambertMaterial({ vertexColors: true }),
    flat: new THREE.MeshLambertMaterial({ vertexColors: true }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    window: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5 })
  };
  for (const [key, list] of chunks) {
    const layer = key.split("|")[0];
    const mesh = new THREE.Mesh(mergeGeometries(list), materials[layer]);
    mesh.receiveShadow = layer === "flat" || layer === "solid";
    mesh.castShadow = layer === "window" || layer === "solid";
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    list.forEach(item => item.dispose());
  }

  // Pushes a circle out of walls. Returns the hit normal or null.
  function collide(pos, radius) {
    let hit = null;
    const list = colliders.get(Math.floor(pos.x / CELL) + ":" + Math.floor(pos.z / CELL));
    if (list) for (const b of list) {
      const px = Math.min(Math.max(pos.x, b.minX), b.maxX), pz = Math.min(Math.max(pos.z, b.minZ), b.maxZ);
      let dx = pos.x - px, dz = pos.z - pz, dist = Math.hypot(dx, dz);
      if (dist >= radius) continue;
      if (dist < 1e-4) { dx = pos.x < (b.minX + b.maxX) / 2 ? -1 : 1; dz = 0; dist = 0; }
      const len = Math.hypot(dx, dz);
      const nx = dx / len, nz = dz / len;
      pos.x += nx * (radius - dist);
      pos.z += nz * (radius - dist);
      hit = { x: nx, z: nz };
    }
    for (const [axis, lo, hi] of [["x", BOUNDS.minX, BOUNDS.maxX], ["z", BOUNDS.minZ, BOUNDS.maxZ]]) {
      if (pos[axis] < lo || pos[axis] > hi) {
        const sign = pos[axis] < lo ? 1 : -1;
        pos[axis] = sign > 0 ? lo : hi;
        hit = { x: axis === "x" ? sign : 0, z: axis === "z" ? sign : 0 };
      }
    }
    return hit;
  }

  // True when no wall lies between two points.
  function clearLine(a, b) {
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(dist / 2);
    for (let i = 1; i < steps; i++) {
      if (collide({ x: a.x + (b.x - a.x) * i / steps, z: a.z + (b.z - a.z) * i / steps }, 0.1)) return false;
    }
    return true;
  }

  return {
    collide,
    clearLine,
    setNight(night) { materials.window.emissiveIntensity = 0.08 + night * 0.85; }
  };
}
