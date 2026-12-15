import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
const cache = new Map();

// parts: [w, h, d, color, x, y, z]
function merged(key, parts) {
  if (!cache.has(key)) {
    const list = parts.map(([w, h, d, color, x, y, z]) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      const c = new THREE.Color(color);
      const arr = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < arr.length; i += 3) arr.set([c.r, c.g, c.b], i);
      g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
      return g;
    });
    cache.set(key, mergeGeometries(list));
  }
  return cache.get(key);
}

function mesh(parent, geometry, material = solid) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = true;
  parent.add(m);
  return m;
}

export const VEHICLES = {
  sedan: { name: "Sedan", max: 34, accel: 19, turn: 2.1, grip: 8, radius: 1.5, health: 100, len: 4.2 },
  sports: { name: "Toofan GT", max: 48, accel: 30, turn: 2.4, grip: 9, radius: 1.5, health: 90, len: 4.3 },
  suv: { name: "Pahadi SUV", max: 31, accel: 18, turn: 1.9, grip: 9, radius: 1.7, health: 150, len: 4.4 },
  truck: { name: "Truck", max: 24, accel: 11, turn: 1.4, grip: 9, radius: 2.0, health: 260, len: 6.6 },
  taxi: { name: "Taxi", max: 34, accel: 19, turn: 2.1, grip: 8, radius: 1.5, health: 110, len: 4.2 },
  police: { name: "Police", max: 40, accel: 23, turn: 2.3, grip: 9, radius: 1.6, health: 150, len: 4.3 },
  bike: { name: "Bike", max: 42, accel: 28, turn: 2.6, grip: 7, radius: 0.9, health: 60, len: 2.2 }
};

const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12).rotateZ(Math.PI / 2);
const hubGeo = new THREE.BoxGeometry(0.32, 0.42, 0.12);
const tyreMat = new THREE.MeshLambertMaterial({ color: 0x0d0f12 });
const hubMat = new THREE.MeshLambertMaterial({ color: 0xaab4bf });

export function vehicleModel(type, color) {
  const root = new THREE.Group();
  const dark = 0x141a22, glass = 0x1d3447, chrome = 0x8d98a3;
  let parts, lights, wheels;
  if (type === "bike") {
    parts = [[0.35, 0.45, 1.5, color, 0, 0.75, 0], [0.3, 0.2, 0.7, dark, 0, 1.05, -0.3],
      [0.12, 0.8, 0.12, chrome, 0, 0.9, 0.75], [0.9, 0.08, 0.1, dark, 0, 1.3, 0.7]];
    lights = [[0.22, 0.2, 0.08, 0xfff3c4, 0, 1.0, 0.85], [0.2, 0.12, 0.06, 0xff2020, 0, 0.95, -0.8]];
    wheels = [[0, 0.8, true], [0, -0.75, false]];
  } else if (type === "truck") {
    parts = [[2.4, 1.9, 1.9, color, 0, 1.7, 2.3], [2.45, 0.6, 0.1, glass, 0, 2.2, 3.22],
      [2.5, 2.5, 4.2, 0xdfe3e8, 0, 2.1, -1.0], [2.2, 0.35, 6.6, dark, 0, 0.75, 0]];
    lights = [[0.4, 0.2, 0.06, 0xfff3c4, -0.8, 1.2, 3.26], [0.4, 0.2, 0.06, 0xfff3c4, 0.8, 1.2, 3.26],
      [0.4, 0.2, 0.06, 0xff2020, -0.8, 0.9, -3.12], [0.4, 0.2, 0.06, 0xff2020, 0.8, 0.9, -3.12]];
    wheels = [[-1.15, 2.2, true], [1.15, 2.2, true], [-1.15, -1.9, false], [1.15, -1.9, false]];
  } else {
    const tall = type === "suv" ? 0.3 : 0;
    const low = type === "sports" ? 0.18 : 0;
    parts = [[2.0, 0.6 + tall, 4.2, color, 0, 0.78 + tall / 2, 0],
      [1.7, 0.62 + tall - low, type === "suv" ? 2.6 : 2.0, glass, 0, 1.38 + tall - low / 2, -0.25],
      [1.6, 0.12, type === "suv" ? 2.3 : 1.5, color, 0, 1.73 + tall * 1.5 - low, -0.3],
      [2.06, 0.2, 0.2, dark, 0, 0.56, 2.12], [2.06, 0.2, 0.2, dark, 0, 0.56, -2.12]];
    if (type === "sports") parts.push([1.9, 0.1, 0.4, dark, 0, 1.38, -2.0], [0.1, 0.3, 0.1, chrome, -0.7, 1.2, -2],
      [0.1, 0.3, 0.1, chrome, 0.7, 1.2, -2], [0.4, 0.02, 4.22, 0xf5f5f5, 0, 1.09, 0]);
    if (type === "police") parts.push([2.03, 0.35, 1.5, 0xf4f6f8, 0, 0.85, -0.2]);
    if (type === "taxi") parts.push([0.7, 0.25, 0.35, 0xffffff, 0, 1.93, -0.3], [2.03, 0.14, 4.0, dark, 0, 0.82, 0]);
    lights = [[0.45, 0.18, 0.06, 0xfff3c4, -0.65, 0.9, 2.11], [0.45, 0.18, 0.06, 0xfff3c4, 0.65, 0.9, 2.11],
      [0.45, 0.16, 0.06, 0xff2020, -0.65, 0.9, -2.11], [0.45, 0.16, 0.06, 0xff2020, 0.65, 0.9, -2.11]];
    wheels = [[-0.98, 1.35, true], [0.98, 1.35, true], [-0.98, -1.35, false], [0.98, -1.35, false]];
  }
  const key = `${type}${color}`;
  mesh(root, merged(key, parts));
  mesh(root, merged(key + "L", lights), glow);

  root.userData.wheels = wheels.map(([x, z, front]) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.42, z);
    const spin = new THREE.Group();
    mesh(spin, wheelGeo, tyreMat);
    mesh(spin, hubGeo, hubMat).scale.x = 1;
    pivot.add(spin);
    root.add(pivot);
    return { pivot, spin, front };
  });

  if (type === "police") {
    const red = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.35), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
    const blue = new THREE.Mesh(red.geometry, new THREE.MeshBasicMaterial({ color: 0x2050ff }));
    red.position.set(-0.4, 1.9, -0.3);
    blue.position.set(0.4, 1.9, -0.3);
    root.add(red, blue);
    root.userData.siren = [red, blue];
  }
  return root;
}

// A jointed low-poly person. Feet are at y = 0.
export function personModel({ skin, shirt, pants, hair, cap }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const top = [[0.62, 0.72, 0.34, shirt, 0, 1.28, 0], [0.16, 0.1, 0.16, skin, 0, 1.68, 0],
    [0.38, 0.4, 0.36, skin, 0, 1.91, 0], [0.42, 0.14, 0.4, hair, 0, 2.15, -0.01], [0.42, 0.25, 0.08, hair, 0, 2.0, -0.2],
    [0.07, 0.06, 0.02, 0x222222, -0.09, 1.94, 0.185], [0.07, 0.06, 0.02, 0x222222, 0.09, 1.94, 0.185]];
  if (cap) top.push([0.44, 0.12, 0.42, cap, 0, 2.22, 0], [0.3, 0.05, 0.22, cap, 0, 2.18, 0.28]);
  mesh(body, merged(`top${skin}${shirt}${hair}${cap}`, top));

  const limb = (key, parts, x, y) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    mesh(pivot, merged(key, parts));
    body.add(pivot);
    return pivot;
  };
  const leg = [[0.24, 0.8, 0.26, pants, 0, -0.42, 0], [0.26, 0.14, 0.38, 0x1b1b1f, 0, -0.85, 0.05]];
  const arm = [[0.18, 0.42, 0.22, shirt, 0, -0.18, 0], [0.15, 0.36, 0.17, skin, 0, -0.56, 0]];
  root.userData.rig = {
    body,
    legL: limb(`leg${pants}`, leg, -0.16, 0.92),
    legR: limb(`leg${pants}`, leg, 0.16, 0.92),
    armL: limb(`arm${shirt}${skin}`, arm, -0.4, 1.58),
    armR: limb(`arm${shirt}${skin}`, arm, 0.4, 1.58),
    phase: Math.random() * 6
  };
  return root;
}

export function animatePerson(model, dt, speed, action = 0) {
  const r = model.userData.rig;
  r.phase += dt * Math.max(speed, 0.1) * 2.1;
  const swing = speed > 0.2 ? Math.sin(r.phase) * Math.min(0.25 + speed * 0.09, 1) : 0;
  r.legL.rotation.x = swing;
  r.legR.rotation.x = -swing;
  r.armL.rotation.x = -swing * 0.8;
  r.armR.rotation.x = action > 0 ? -1.55 : swing * 0.8;
  r.body.position.y = speed > 0.2 ? Math.abs(Math.cos(r.phase)) * 0.06 : 0;
}

const SKIN = [0xf1c9a5, 0xd9a577, 0xb97f55, 0x8d5a3b];
const SHIRT = [0xe63946, 0x457b9d, 0x2a9d8f, 0xf4a261, 0x9b5de5, 0xf1faee, 0x333d4d];
const PANTS = [0x22303f, 0x4a4e69, 0x5c4033, 0x1d3557, 0x6c757d];
const HAIR = [0x1a1210, 0x3b2417, 0x6b4423, 0x999999];
let n = 0;
// Few fixed outfits so geometry is shared between people.
export function civilianLook() {
  const i = n++ % 14;
  return { skin: SKIN[i % 4], shirt: SHIRT[i % 7], pants: PANTS[i % 5], hair: HAIR[(i * 3) % 4] };
}
