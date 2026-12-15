import * as THREE from "three";
import { createWorld, PLACES } from "./world.js";
import { EDGES, onRoad } from "./roads.js";
import { VEHICLES, personModel, animatePerson } from "./models.js";
import { createVehicle, animateVehicle, drive, setRoute, followRoad, steerTowards, nearestNode } from "./vehicles.js";
import { createPerson, spawnCivilian, updatePerson, walkTo, knockDown, scare } from "./people.js";
import { MISSIONS, CONTACT } from "./missions.js";
import { input, look, bindInput, readInput, takeTaps, tap, releaseAll } from "./input.js";
import { drawMini, drawBig } from "./maps.js";
import * as audio from "./audio.js";
import { clamp, dist, angleDiff, headingTo, pick } from "./util.js";
import "./style.css";

const $ = id => document.getElementById(id);
const SAVE_KEY = "nightrun-citylife";
const coarse = matchMedia("(pointer: coarse)").matches;

// ---------- Scene ----------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6c93bd);
scene.fog = new THREE.Fog(0x6c93bd, 120, 620);
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.3, 900);
const renderer = new THREE.WebGLRenderer({ antialias: !coarse, powerPreference: "high-performance" });
renderer.shadowMap.enabled = true;
$("app").prepend(renderer.domElement);
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x3a3f2c, 1.4);
const sun = new THREE.DirectionalLight(0xffe2b8, 2);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, far: 300 });
scene.add(hemi, sun, sun.target);
const world = createWorld(scene);

// Rain
const rainGeo = new THREE.BufferGeometry();
const drops = new Float32Array(900 * 3);
for (let i = 0; i < drops.length; i += 3) drops.set([Math.random() * 60 - 30, Math.random() * 30, Math.random() * 60 - 30], i);
rainGeo.setAttribute("position", new THREE.BufferAttribute(drops, 3));
const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xbfd8ff, size: 0.12, transparent: true, opacity: 0.7 }));
rain.visible = false;
rain.frustumCulled = false;
scene.add(rain);

// ---------- State ----------
const fresh = () => ({ money: 500, ammo: 24, mission: 0, x: -40, z: -84, best: 0 });
let save = fresh();
let hasSave = false;
try {
  const stored = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (stored) { save = { ...save, ...stored }; hasSave = true; }
} catch {}
const settings = { sound: true, quality: coarse ? "low" : "high" };

const me = createPerson(scene, { skin: 0xc98f62, shirt: 0x111827, pants: 0x1e3a8a, hair: 0x140e0b, cap: 0x00b4d8 }, save.x, save.z);
me.health = 100;
let car = null;           // vehicle being driven
let weapon = 0;           // 0 fists, 1 pistol
let wanted = 0, heat = 0, calm = 0, busted = 0;
let jump = 0, jumpSpeed = 0, punchTime = 0, fireCool = 0, hurtFlash = 0;
let camYaw = 0, camPitch = 0.3, camDist = 0, camMode = 0;
let playing = false, paused = true, clockTime = 19.0, rainTimer = 40;
let mission = null, taxi = null;

const vehicles = [], people = [], tracers = [];
const add = v => (vehicles.push(v), v);
function removeVehicle(v) {
  scene.remove(v.mesh);
  const i = vehicles.indexOf(v);
  if (i >= 0) vehicles.splice(i, 1);
}
function removePerson(p) {
  scene.remove(p.mesh);
  const i = people.indexOf(p);
  if (i >= 0) people.splice(i, 1);
}

const COLORS = [0xd52d35, 0xe8eaed, 0x1c75b9, 0x252b33, 0x39a17c, 0x8b5cf6, 0xf97316];
const TYPES = ["sedan", "sedan", "sedan", "suv", "suv", "sports", "taxi", "truck", "bike"];
const COLOR_FOR = { taxi: 0xffc300, police: 0x10151f };

// Starter vehicles around the city
[["sports", 0x00a6d6, -28, -74], ["bike", 0xef4444, -52, -73], ["suv", 0x2f855a, -186, -74], ["truck", 0xf97316, 1330, -50],
  ["bike", 0x8b5cf6, 790, 648], ["sports", 0xf2b705, -460, 40], ["police", 0x10151f, 200, -152], ["sedan", 0xe8eaed, 20, -740],
  ["suv", 0x1c75b9, 1372, 8]].forEach(([t, c, x, z]) => add(createVehicle(scene, t, c, x, z, Math.PI / 2)));

// ---------- Traffic and pedestrians ----------
function spawnTraffic(min) {
  for (let tries = 0; tries < 20; tries++) {
    const e = pick(EDGES);
    const a = Math.random() < 0.5 ? e.a : e.b, b = a === e.a ? e.b : e.a;
    const len = dist(a, b), t = 0.2 + Math.random() * 0.6;
    const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    const d = dist(p, me.pos);
    if (d < min || d > 300 || e.width > 30) continue;
    const dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
    p.x -= dz * e.width / 4;
    p.z += dx * e.width / 4;
    if (vehicles.some(v => dist(v.pos, p) < 12)) continue;
    const type = pick(TYPES);
    const v = add(createVehicle(scene, type, COLOR_FOR[type] ?? pick(COLORS), p.x, p.z, Math.atan2(dx, dz)));
    v.mode = "traffic";
    v.cruise = (e.width > 18 ? 18 : 11) + Math.random() * 4;
    setRoute(v, a, { to: b, width: e.width });
    return;
  }
}

function population(initial) {
  for (const v of [...vehicles]) {
    const far = dist(v.pos, me.pos) > 340;
    if (far && (v.mode === "traffic" || v.mode === "police" || v.mode === "wreck")) removeVehicle(v);
  }
  for (const p of [...people]) {
    if (dist(p.pos, me.pos) > 190 || (p.state === "down" && p.timer <= 0)) {
      if (p.kind !== "gang" || !mission) removePerson(p);
    }
  }
  const limit = settings.quality === "high" ? [26, 36] : [16, 22];
  if (vehicles.filter(v => v.mode === "traffic").length < limit[0]) spawnTraffic(initial ? 25 : 130);
  if (people.filter(p => p.kind === "civ").length < limit[1]) {
    const p = spawnCivilian(scene, me.pos, initial ? 8 : 70, 160);
    if (p) people.push(p);
  }
}

// ---------- Messages ----------
let toastTimer;
function toast(text, ms = 2600) {
  $("toast").textContent = text;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), ms);
}
let bannerTimer;
function banner(title, sub = "", ms = 2200) {
  $("banner").innerHTML = `<b></b><span></span>`;
  $("banner").firstChild.textContent = title;
  $("banner").lastChild.textContent = sub;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => ($("banner").textContent = ""), ms);
}
function money(n) {
  save.money = Math.max(0, save.money + n);
  if (n > 0) audio.sfx.cash();
}
function persist() {
  save.x = car ? car.pos.x : me.pos.x;
  save.z = car ? car.pos.z : me.pos.z;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {}
}

// ---------- Crime and police ----------
function crime(points) {
  heat += points;
  const level = Math.min(5, heat >= 14 ? 5 : heat >= 10 ? 4 : heat >= 6 ? 3 : heat >= 3 ? 2 : heat >= 1 ? 1 : 0);
  if (level > wanted) {
    wanted = level;
    toast("Police ko khabar ho gayi!");
  }
  calm = 0;
}
function setWanted(n) {
  wanted = n;
  heat = [0, 1, 3, 6, 10, 14][n];
  calm = 0;
}
function clearWanted() {
  wanted = heat = busted = 0;
  for (const v of vehicles) if (v.mode === "police") v.mode = "traffic", v.cruise = 12, setRoute(v, nearestNode(v.pos), pick(nearestNode(v.pos).links));
  for (const p of [...people]) if (p.kind === "cop") removePerson(p);
}

function spawnPolice() {
  for (let tries = 0; tries < 30; tries++) {
    const e = pick(EDGES);
    const d = dist(e.a, me.pos);
    if (d < 70 || d > 230) continue;
    const v = add(createVehicle(scene, "police", 0x10151f, e.a.x, e.a.z, headingTo(e.a, e.b)));
    v.mode = "police";
    v.officer = false;
    setRoute(v, e.a, { to: e.b, width: e.width });
    return;
  }
}

function updateWanted(dt, playerPos) {
  if (!wanted) return;
  const police = vehicles.filter(v => v.mode === "police");
  if (police.length < Math.min(wanted, 4) && Math.random() < dt) spawnPolice();
  const seen = police.some(v => dist(v.pos, playerPos) < 75) || people.some(p => p.kind === "cop" && p.state !== "down" && dist(p.pos, playerPos) < 45);
  calm = seen ? 0 : calm + dt;
  if (calm > 9) {
    wanted--;
    heat = [0, 1, 3, 6, 10, 14][wanted];
    calm = 4;
    if (!wanted) { clearWanted(); toast("Tum police se bach gaye"); }
  }
  // Arrest when police are on you and you are not getting away.
  const slow = !car || Math.abs(car.speed) < 3;
  const close = police.some(v => dist(v.pos, playerPos) < 6) || people.some(p => p.kind === "cop" && p.state !== "down" && dist(p.pos, playerPos) < 2.2);
  busted = slow && close ? busted + dt : Math.max(0, busted - dt * 2);
  if (busted > 3) respawn("police", "PAKDE GAYE", 500);
}

function hurt(n) {
  me.health -= n;
  hurtFlash = 0.35;
  if (me.health <= 0) respawn("hospital", "BEHOSH HO GAYE", 300);
}

function respawn(placeKey, title, fee) {
  failMission("Mission fail");
  leaveVehicle(true);
  clearWanted();
  const door = PLACES[placeKey].door;
  me.pos.set(door.x, 0, door.z - 3);
  me.health = 100;
  money(-fee);
  camYaw = 0;
  banner(title, `₹${fee} kharch hue`, 3000);
  persist();
}

// ---------- Vehicles and player ----------
function nearestVehicle() {
  let best = null, d = 4.6;
  for (const v of vehicles) {
    const k = dist(v.pos, me.pos);
    if (v.health > 0 && k < d) { best = v; d = k; }
  }
  return best;
}

function enterVehicle(v) {
  if (v.mode === "traffic" || v.mode === "police") {
    // The driver jumps out and runs away.
    const side = { x: v.pos.x + Math.cos(v.heading) * 2.4, z: v.pos.z - Math.sin(v.heading) * 2.4 };
    const driver = createPerson(scene, { skin: 0xd9a577, shirt: v.mode === "police" ? 0x1e40af : 0xf4a261, pants: 0x22303f, hair: 0x1a1210 }, side.x, side.z);
    people.push(driver);
    if (v.mode === "police") { driver.kind = "cop"; driver.health = 2; crime(3); }
    else { driver.state = "walk"; scare(driver, me.pos, 8); crime(1); }
  }
  car = v;
  v.mode = "player";
  v.vx = Math.sin(v.heading) * v.speed;
  v.vz = Math.cos(v.heading) * v.speed;
  me.mesh.visible = v.type === "bike";
  toast(v.spec.name);
}

function leaveVehicle(force) {
  if (!car) return;
  if (!force && Math.abs(car.speed) > 12) return toast("Pehle gaadi dheemi karo");
  const v = car;
  car = null;
  boosting = false;
  for (const f of flamesOf(v)) f.visible = false;
  v.mode = v.health > 0 ? "parked" : "wreck";
  v.speed = v.vx = v.vz = v.steer = 0;
  me.pos.set(v.pos.x + Math.cos(v.heading) * 2.4, 0, v.pos.z - Math.sin(v.heading) * 2.4);
  world.collide(me.pos, 0.5);
  me.heading = v.heading;
  me.mesh.visible = true;
}

function damage(v, amount) {
  if (v.health <= 0) return;
  v.health -= amount;
  if (v.health <= 0) {
    audio.sfx.boom();
    const scorch = v.mesh.children[0];
    scorch.material = new THREE.MeshBasicMaterial({ color: 0x16120f });
    v.speed = v.vx = v.vz = 0;
    if (v === car) { leaveVehicle(true); hurt(35); } else v.mode = "wreck";
  }
}

function attack() {
  if (car || fireCool > 0) return;
  const gun = weapon === 1;
  if (gun && save.ammo <= 0) { toast("Goliyan khatam! Ammo Shop jao"); fireCool = 0.5; return; }
  fireCool = gun ? 0.28 : 0.5;
  punchTime = 0.22;
  const range = gun ? 45 : 2.4;
  // Aim at the nearest target in front of the player or the camera.
  const facing = input.mx || input.my ? me.heading : camYaw;
  let target = null, best = range;
  const consider = (obj, isCar) => {
    const d = dist(obj.pos, me.pos);
    if (d >= best || Math.abs(angleDiff(headingTo(me.pos, obj.pos), facing)) > (gun ? 0.45 : 1.2)) return;
    if (!isCar && obj.state === "down") return;
    if (gun && !isCar && !world.clearLine(me.pos, obj.pos)) return;
    target = { obj, isCar };
    best = d;
  };
  for (const p of people) consider(p, false);
  if (gun) for (const v of vehicles) if (v.health > 0) consider(v, true);
  // Gang members and police first if they are about as close.
  me.heading = target ? headingTo(me.pos, target.obj.pos) : facing;

  if (gun) {
    save.ammo--;
    audio.sfx.shot();
    const end = target ? target.obj.pos : { x: me.pos.x + Math.sin(me.heading) * range, z: me.pos.z + Math.cos(me.heading) * range };
    tracer(me.pos, end, 0xfff0a0);
    for (const p of people) if (dist(p.pos, me.pos) < 30) scare(p, me.pos);
    if (!mission?.gang) crime(0.5);
  } else audio.sfx.punch();

  if (!target) return;
  if (target.isCar) return damage(target.obj, 18);
  const p = target.obj;
  p.health -= 1;
  if (p.health <= 0 || !gun) {
    if (p.kind === "civ") crime(1);
    if (p.kind === "cop") crime(2);
    if (p.health <= 0 || p.kind === "civ") {
      knockDown(p, me.pos.x, me.pos.z);
      if (p.kind !== "civ" || Math.random() < 0.6) money(20 + Math.floor(Math.random() * 60));
    }
  }
}

function tracer(a, b, color) {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a.x, 1.5, a.z), new THREE.Vector3(b.x, 1.3, b.z)]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color }));
  scene.add(line);
  tracers.push({ line, life: 0.07 });
}

// ---------- Missions ----------
function marker(color, radius) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 3, 24, 1, true), mat);
  ring.position.y = 1.5;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 90, 6, 1, true), mat);
  beam.position.y = 45;
  g.add(ring, beam);
  g.visible = false;
  scene.add(g);
  return g;
}
const startMarker = marker(0xffd000, 2.5);
const goalMarker = marker(0x00f0ff, 6);
for (const place of Object.values(PLACES)) {
  const m = marker(place.color, 2.2);
  m.children[1].visible = false;
  m.position.set(place.door.x, 0, place.door.z);
  m.visible = true;
}
const meera = createPerson(scene, { skin: 0xd9a577, shirt: 0xdb2777, pants: 0x312e81, hair: 0x1a0f0a }, CONTACT.x + 2, CONTACT.z);
let contactArmed = true;

function startMission() {
  const data = MISSIONS[save.mission];
  contactArmed = false;
  mission = { data, step: -1, time: null, car: null, gang: false, rival: null };
  banner(data.title, `${data.giver}: ${data.intro}`, 6500);
  nextStep();
}

function nextStep() {
  const m = mission;
  const step = m.data.steps[++m.step];
  if (!step) return finishMission();
  m.time = step.time ?? null;
  if (step.type === "vehicle") {
    m.car = add(createVehicle(scene, step.car, step.color, step.at[0], step.at[1], 0));
    m.car.mission = true;
  }
  if (step.wanted) setWanted(step.wanted);
  if (step.type === "gang") {
    m.gang = true;
    save.ammo += step.ammo;
    weapon = 1;
    m.enemies = [];
    for (let i = 0; i < step.count; i++) {
      const p = createPerson(scene, { skin: 0xb97f55, shirt: 0xc81e1e, pants: 0x111111, hair: 0x111111, cap: 0xc81e1e },
        step.at[0] + (i % 3) * 7 - 7, step.at[1] - Math.floor(i / 3) * 6);
      p.kind = "gang";
      p.health = 2;
      people.push(p);
      m.enemies.push(p);
    }
  }
  if (step.type === "race") {
    m.points = step.points.map(([x, z]) => ({ x, z }));
    m.next = m.rivalNext = 1;
    m.count = 4;
    const start = m.points[0], heading = headingTo(start, m.points[1]);
    m.car.pos.set(start.x - 3, 0, start.z);
    m.car.heading = heading;
    m.car.speed = m.car.vx = m.car.vz = 0;
    m.rival = add(createVehicle(scene, "sports", 0x7c3aed, start.x + 3, start.z, heading));
    m.rival.mode = "rival";
  }
}

function finishMission() {
  const { data } = mission;
  money(data.reward);
  cleanupMission();
  save.mission++;
  const done = save.mission >= MISSIONS.length;
  banner(done ? "SHEHAR TUMHARA HAI!" : "MISSION PASSED", `${data.title}  +₹${data.reward}`, 4500);
  persist();
}
function cleanupMission() {
  if (!mission) return;
  if (mission.rival) removeVehicle(mission.rival);
  if (mission.car && mission.car !== car) removeVehicle(mission.car);
  for (const p of mission.enemies || []) removePerson(p);
  mission = null;
  goalMarker.visible = false;
}
function failMission(reason) {
  if (taxi) { removePerson(taxi.rider); taxi = null; goalMarker.visible = false; }
  if (!mission) return;
  cleanupMission();
  contactArmed = false;
  banner("MISSION FAIL", reason, 3000);
}

function updateMission(dt) {
  const playerPos = car ? car.pos : me.pos;
  startMarker.visible = !mission && !taxi && save.mission < MISSIONS.length;
  startMarker.position.set(CONTACT.x, 0, CONTACT.z);
  if (!mission) {
    const near = dist(playerPos, CONTACT) < 3.5;
    if (!near) contactArmed = true;
    else if (contactArmed && startMarker.visible && !wanted) startMission();
    return updateTaxi(dt);
  }
  const m = mission, step = m.data.steps[m.step];
  let goal = step.at ? { x: step.at[0], z: step.at[1] } : null;
  if (m.car && m.car.health <= 0) return failMission("Gaadi tabah ho gayi");
  if (m.time !== null) {
    m.time -= dt;
    if (m.time <= 0) return failMission("Time khatam");
  }
  if (step.type === "vehicle") {
    goal = m.car.pos;
    if (car === m.car) nextStep();
  } else if (step.type === "go") {
    const carOk = !step.inCar || (step.inCar === "mission" ? car === m.car : !!car);
    if (step.inCar === "mission" && car !== m.car) goal = m.car.pos;
    if (carOk && dist(playerPos, goal) < 7) nextStep();
  } else if (step.type === "escape") {
    if (!wanted) nextStep();
  } else if (step.type === "gang") {
    const left = m.enemies.filter(p => p.state !== "down" && people.includes(p));
    goal = left[0]?.pos ?? goal;
    if (!left.length) { m.gang = false; nextStep(); }
  } else if (step.type === "race") {
    goal = m.points[m.next];
    if (m.count > 0) {
      const before = Math.ceil(m.count);
      m.count -= dt;
      if (Math.ceil(m.count) !== before && m.count > 0) { banner(String(Math.ceil(m.count)), "", 900); audio.tone(440, 0.2); }
      if (m.count <= 0) { banner("GO!", "", 900); audio.tone(880, 0.4); }
    } else {
      const target = m.points[m.rivalNext];
      if (target) {
        steerTowards(m.rival, dt, target, dist(m.rival.pos, target) < 30 ? 14 : 29);
        if (dist(m.rival.pos, target) < 6 && ++m.rivalNext === m.points.length) return failMission("Kabir jeet gaya. Phir try karo!");
      }
      if (car === m.car && dist(playerPos, goal) < 11) {
        audio.tone(1100, 0.15, "triangle");
        if (++m.next === m.points.length) return nextStep();
      }
    }
    animateVehicle(m.rival, dt, performance.now() / 1000);
  }
  if (mission !== m) return;
  goalMarker.visible = !!goal;
  if (goal) goalMarker.position.set(goal.x, 0, goal.z);
}

// Taxi fares: press T in a taxi.
function startTaxi() {
  if (mission || taxi) return;
  if (car?.type !== "taxi") return toast("Taxi chalane ke liye peeli taxi mein baitho");
  const found = spawnCivilian(scene, car.pos, 40, 160);
  if (!found) return toast("Abhi koi sawari nahi");
  found.state = "idle";
  found.kind = "fare";
  people.push(found);
  taxi = { rider: found, stage: 0, time: 60 };
  toast("Sawari mil gayi. Use uthao");
}
function updateTaxi(dt) {
  if (!taxi) { goalMarker.visible = false; return; }
  taxi.time -= dt;
  if (taxi.time <= 0 || car?.type !== "taxi" || taxi.rider.state === "down") {
    removePerson(taxi.rider);
    taxi = null;
    return toast("Sawari chali gayi");
  }
  if (taxi.stage === 0) {
    goalMarker.position.copy(taxi.rider.pos);
    if (dist(car.pos, taxi.rider.pos) < 7 && Math.abs(car.speed) < 3) {
      scene.remove(taxi.rider.mesh);
      const e = pick(EDGES.filter(x => dist(x.a, car.pos) > 120 && dist(x.a, car.pos) < 420));
      taxi.drop = { x: e.a.x, z: e.a.z };
      taxi.pay = Math.round(150 + dist(car.pos, taxi.drop) * 1.5);
      taxi.time = 20 + dist(car.pos, taxi.drop) / 9;
      taxi.stage = 1;
      toast("Sawari baith gayi. Jaldi pahunchao!");
    }
  } else {
    goalMarker.position.set(taxi.drop.x, 0, taxi.drop.z);
    if (dist(car.pos, taxi.drop) < 8) {
      money(taxi.pay);
      banner("SAWARI PAHUNCH GAYI", `+₹${taxi.pay}`);
      removePerson(taxi.rider);
      taxi = null;
      persist();
    }
  }
  goalMarker.visible = !!taxi;
}

// ---------- Shops ----------
function shopAt(pos) {
  return Object.entries(PLACES).find(([, p]) => dist(pos, p.door) < 3.5);
}
function useShop(key) {
  const pay = price => {
    if (save.money < price) { toast("Paise kam hain"); return false; }
    save.money -= price;
    audio.sfx.cash();
    return true;
  };
  if (key === "food" || key === "dhaba" || key === "hospital") {
    if (me.health >= 100) return toast("Tabiyat ekdum theek hai");
    if (pay(key === "hospital" ? 200 : 60)) { me.health = 100; toast("Health full"); }
  } else if (key === "guns") {
    if (pay(300)) { save.ammo += 30; weapon = 1; toast("+30 goliyan"); }
  } else if (key === "police") {
    if (!wanted) return toast("Sab shaant hai");
    if (pay(wanted * 800)) { clearWanted(); toast("Jurmana bhar diya"); }
  } else if (key === "garage") {
    if (!car) return toast("Gaadi lekar aao");
    if (pay(250)) {
      car.health = car.spec.health;
      const old = car;
      const painted = add(createVehicle(scene, old.type, old.type === "police" ? old.color : pick(COLORS), old.pos.x, old.pos.z, old.heading));
      painted.mode = "player";
      painted.mission = old.mission;
      if (mission?.car === old) mission.car = painted;
      car = painted;
      removeVehicle(old);
      clearWanted();
      toast("Repair, naya paint, police ko pata nahi chalega");
    }
  }
  persist();
}
const SHOP_TEXT = { food: "Khana khao ₹60", dhaba: "Dhaba ka khana ₹60", hospital: "Ilaaj ₹200", guns: "30 goliyan ₹300",
  police: "Jurmana bharo (₹800 per star)", garage: "Gaadi repair + paint ₹250" };

// ---------- Per-frame updates ----------
const prompt = { text: "" };

function handleTaps() {
  for (const action of takeTaps()) {
    if (action === "pause") { $("bigmap").classList.contains("open") ? closeMap() : openMenu(); continue; }
    if (action === "map") { $("bigmap").classList.contains("open") ? closeMap() : openMap(); continue; }
    if (paused) continue;
    if (action === "enter") {
      const shop = shopAt(car ? car.pos : me.pos);
      if (shop && (car ? shop[0] === "garage" : shop[0] !== "garage")) useShop(shop[0]);
      else if (car) leaveVehicle(false);
      else { const v = nearestVehicle(); if (v) enterVehicle(v); }
    } else if (action === "weapon") { weapon = 1 - weapon; toast(weapon ? "Pistol" : "Haath"); }
    else if (action === "attack") attack();
    else if (action === "jump" && !car && jump === 0) jumpSpeed = 6.5;
    else if (action === "horn" && car) { audio.sfx.horn(); for (const p of people) if (dist(p.pos, car.pos) < 14) scare(p, car.pos, 2); }
    else if (action === "radio" && car) toast(audio.nextStation());
    else if (action === "camera") camMode = (camMode + 1) % 3;
    else if (action === "taxi") startTaxi();
  }
}

function updatePlayer(dt) {
  if (car) {
    boosting = input.nitro && input.gas && nitroFuel > 5 && car.health > 0 && !(boosting === false && nitroFuel < 15);
    nitroFuel = boosting ? Math.max(0, nitroFuel - 22 * dt) : Math.min(100, nitroFuel + 7 * dt);
    const impact = drive(car, dt, {
      steer: input.mx, gas: input.gas, brake: input.brake, nitro: boosting, drift: input.drift
    }, world);
    carEffects(car, dt, boosting);
    me.pos.set(car.pos.x, 0, car.pos.z);
    me.heading = car.heading;
    if (car.type === "bike") {
      me.mesh.position.y = 0.15;
      me.mesh.rotation.y = car.heading;
      const rig = me.mesh.userData.rig;
      rig.legL.rotation.x = rig.legR.rotation.x = -1.3;
      rig.armL.rotation.x = rig.armR.rotation.x = -1.1;
      rig.body.position.y = 0;
    }
    if (impact > 8) { audio.sfx.crash(impact); damage(car, impact * 0.6); }
    return;
  }
  // On foot, movement follows the camera.
  const mag = Math.min(1, Math.hypot(input.mx, input.my));
  if (mag > 0.12) {
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    const dx = fx * input.my - fz * input.mx, dz = fz * input.my + fx * input.mx;
    const speed = (input.run ? 8.5 : 4) * mag;
    walkTo(me, dt, { x: me.pos.x + dx * 10, z: me.pos.z + dz * 10 }, speed, world);
  } else me.speed = 0;
  if (jumpSpeed || jump) {
    jump += jumpSpeed * dt;
    jumpSpeed -= 18 * dt;
    if (jump <= 0) jump = jumpSpeed = 0;
  }
  me.pos.y = jump;
  me.mesh.rotation.y = me.heading;
  animatePerson(me.mesh, dt, jump ? 0 : me.speed, punchTime);
  if (input.attack) attack();
}

function updateVehicles(dt, now) {
  const playerPos = car ? car.pos : me.pos;
  for (const v of vehicles) {
    if (v.mode === "traffic") {
      // Brake for anything just ahead.
      const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
      const ahead = o => {
        const dx = o.x - v.pos.x, dz = o.z - v.pos.z;
        const along = dx * fx + dz * fz;
        return along > 0 && along < 4 + v.spec.len + v.speed * 0.5 && Math.abs(dx * fz - dz * fx) < 2.2;
      };
      const blocked = v.stuck < 4 && (vehicles.some(o => o !== v && ahead(o.pos)) ||
        (!car && ahead(me.pos)) || people.some(p => p.state !== "down" && ahead(p.pos)));
      v.stuck = blocked ? v.stuck + dt : v.stuck > 4 ? (v.stuck > 6 ? 0 : v.stuck + dt) : 0;
      if (blocked) {
        v.speed = Math.max(0, v.speed - 30 * dt);
        v.pos.x += fx * v.speed * dt;
        v.pos.z += fz * v.speed * dt;
      } else followRoad(v, dt, v.cruise);
    } else if (v.mode === "police") {
      const d = dist(v.pos, playerPos);
      const top = 22 + wanted * 4;
      if (d < 55 && world.clearLine(v.pos, playerPos)) {
        steerTowards(v, dt, playerPos, d < 7 ? 0 : d < 20 ? 14 : top);
      } else followRoad(v, dt, top, playerPos);
      world.collide(v.pos, 1.3);
      if (!v.officer && d < 16 && (!car || Math.abs(car.speed) < 4)) {
        v.officer = true;
        const p = createPerson(scene, { skin: 0xc98f62, shirt: 0x1e40af, pants: 0x0f172a, hair: 0x111111, cap: 0x1e3a8a },
          v.pos.x + 2.2, v.pos.z);
        p.kind = "cop";
        p.health = 2;
        people.push(p);
      }
    } else if (v.mode === "parked" && !v.mission && Math.abs(v.speed) > 0.1) v.speed = 0;
    if (v.mode !== "rival") animateVehicle(v, dt, now);
    if (v.health > 0 && v.health < v.spec.health * 0.35 && Math.random() < dt * 8) puff(v.pos);
  }

  // Vehicle against vehicle, only around the player's car.
  if (car) for (const v of vehicles) {
    if (v === car) continue;
    const dx = car.pos.x - v.pos.x, dz = car.pos.z - v.pos.z;
    const d = Math.hypot(dx, dz), min = car.spec.radius + v.spec.radius + 0.5;
    if (d >= min || d === 0) continue;
    const nx = dx / d, nz = dz / d, push = min - d;
    car.pos.x += nx * push * 0.7;
    car.pos.z += nz * push * 0.7;
    v.pos.x -= nx * push * 0.3;
    v.pos.z -= nz * push * 0.3;
    const into = (car.vx - v.vx) * nx + (car.vz - v.vz) * nz;
    if (into < 0) {
      car.vx -= nx * into * 0.9;
      car.vz -= nz * into * 0.9;
      v.speed *= 0.3;
      if (-into > 8) {
        audio.sfx.crash(-into);
        damage(v, -into * 1.4);
        if (v.mode === "police") crime(1);
        damage(car, -into * 0.45);
        if (!car) break;
      }
    }
  }
}

// ---------- Drift smoke and nitro flames ----------
let nitroFuel = 100, boosting = false;
const smokes = [];
const smokeGeo = new THREE.IcosahedronGeometry(0.5, 1);
for (let i = 0; i < 48; i++) {
  const s = new THREE.Mesh(smokeGeo, new THREE.MeshBasicMaterial({ color: 0xd5d9de, transparent: true, opacity: 0, depthWrite: false }));
  s.visible = false;
  s.life = 0;
  scene.add(s);
  smokes.push(s);
}
let smokeNext = 0;
function emitSmoke(x, z) {
  const s = smokes[smokeNext++ % smokes.length];
  s.position.set(x + (Math.random() - 0.5) * 0.4, 0.35, z + (Math.random() - 0.5) * 0.4);
  s.scale.setScalar(0.35 + Math.random() * 0.3);
  s.life = s.maxLife = 0.9 + Math.random() * 0.4;
  s.visible = true;
}
function updateSmoke(dt) {
  for (const s of smokes) {
    if (!s.visible) continue;
    s.life -= dt;
    s.position.y += dt * 1.1;
    s.scale.multiplyScalar(1 + dt * 1.3);
    s.material.opacity = Math.max(0, s.life / s.maxLife) * 0.4;
    if (s.life <= 0) s.visible = false;
  }
}
const flameGeo = new THREE.ConeGeometry(0.28, 1, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
const flameOuter = new THREE.MeshBasicMaterial({ color: 0x1fb6ff, transparent: true, opacity: 0.85, depthWrite: false });
const flameInner = new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.95, depthWrite: false });
function flamesOf(v) {
  if (!v.mesh.userData.flames) {
    const list = [];
    const xs = v.type === "bike" ? [0] : [-0.55, 0.55];
    for (const x of xs) {
      const g = new THREE.Group();
      g.position.set(x, 0.55, -v.spec.len / 2 - 0.05);
      const a = new THREE.Mesh(flameGeo, flameOuter);
      const b = new THREE.Mesh(flameGeo, flameInner);
      b.scale.set(0.5, 0.5, 0.7);
      g.add(a, b);
      g.visible = false;
      v.mesh.add(g);
      list.push(g);
    }
    v.mesh.userData.flames = list;
  }
  return v.mesh.userData.flames;
}
function carEffects(v, dt, boost) {
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  for (const f of flamesOf(v)) {
    f.visible = boost;
    if (boost) f.scale.set(1, 1, 1.4 + Math.random() * 1.6);
  }
  const drifting = v.slip > 4 && Math.abs(v.speed) > 8;
  if (drifting || boost) {
    if ((v.smokeT = (v.smokeT || 0) - dt) <= 0) {
      v.smokeT = 0.035;
      const back = v.spec.len / 2 - 0.3, side = v.type === "bike" ? 0 : 0.95;
      for (const s of side ? [-side, side] : [0]) {
        if (!drifting && Math.random() < 0.6) continue;
        emitSmoke(v.pos.x - fx * back + fz * s, v.pos.z - fz * back - fx * s);
      }
    }
  }
}

const puffs = [];
const puffGeo = new THREE.IcosahedronGeometry(0.4, 0);
const puffMat = new THREE.MeshBasicMaterial({ color: 0x55585e, transparent: true, opacity: 0.45 });
function puff(pos) {
  if (puffs.length > 40) return;
  const m = new THREE.Mesh(puffGeo, puffMat);
  m.position.set(pos.x + Math.random() - 0.5, 1.4, pos.z + Math.random() - 0.5);
  scene.add(m);
  puffs.push({ m, life: 1.2 });
}

function updatePeople(dt) {
  const playerPos = car ? car.pos : me.pos;
  for (const p of people) {
    const d = dist(p.pos, playerPos);
    if (p.state !== "down" && (p.kind === "cop" || p.kind === "gang")) {
      const angry = p.kind === "cop" ? wanted > 0 : d < 55;
      p.speed = 0;
      if (angry && d > (p.kind === "gang" ? 14 : 1.6)) walkTo(p, dt, playerPos, p.kind === "cop" ? 6.2 : 3.5, world);
      else if (angry) p.heading = headingTo(p.pos, playerPos);
      p.cool -= dt;
      const shoots = angry && d < 30 && (p.kind === "gang" || wanted >= 3);
      if (shoots && p.cool <= 0 && world.clearLine(p.pos, playerPos)) {
        p.cool = 1.4 + Math.random();
        audio.sfx.shot();
        tracer(p.pos, playerPos, 0xff6040);
        if (Math.random() < 0.6) car ? damage(car, 6) : hurt(p.kind === "gang" ? 7 : 6);
      }
      p.mesh.rotation.y = p.heading;
      animatePerson(p.mesh, dt, p.speed, shoots ? 1 : 0);
    } else updatePerson(p, dt, world);

    // Cars hitting people.
    if (car && p.state !== "down") {
      const gap = dist(p.pos, car.pos);
      const speed = Math.abs(car.speed);
      if (gap < car.spec.radius + 0.5 && speed > 5) {
        knockDown(p, car.pos.x, car.pos.z);
        audio.sfx.punch();
        if (p.kind === "civ") crime(1.5);
        if (p.kind === "cop") crime(2);
      } else if (gap < 9 && speed > 14) scare(p, car.pos, 2);
    }
  }
  // Traffic can hurt the player on foot.
  if (!car) for (const v of vehicles) {
    const gap = dist(v.pos, me.pos), min = v.spec.radius + 0.4;
    if (gap < min && gap > 0) {
      me.pos.x += (me.pos.x - v.pos.x) / gap * (min - gap);
      me.pos.z += (me.pos.z - v.pos.z) / gap * (min - gap);
      if (Math.abs(v.speed) > 7 && hurtFlash <= 0) hurt(15);
    }
  }
}

// ---------- Camera and sky ----------
function updateCamera(dt) {
  camYaw -= look.dx * 0.006;
  camPitch = clamp(camPitch + look.dy * 0.004, -0.05, 1.1);
  camDist = clamp(camDist + look.zoom, -3, 10);
  look.dx = look.dy = look.zoom = 0;
  look.idle += dt;
  const heading = car ? car.heading : me.heading;
  // Swing back behind the car, or gently behind the walking player.
  if (car && look.idle > 1.2) {
    const back = car.speed < -2 ? heading + Math.PI : heading;
    camYaw += angleDiff(back, camYaw) * (1 - Math.exp(-4 * dt));
    camPitch = THREE.MathUtils.damp(camPitch, 0.26, 2, dt);
  } else if (!car && look.idle > 0.8 && input.my > 0.3) {
    camYaw += angleDiff(heading, camYaw) * (1 - Math.exp(-1.2 * dt));
  }
  const tall = camera.aspect < 0.8 ? 1.3 : 1;
  const base = (car ? (car.type === "truck" ? 13 : 9) : 6) * [1, 1.6, 0.6][camMode] + camDist;
  const distance = Math.max(2.5, base * tall);
  const focus = car ? car.pos : me.pos;
  const target = new THREE.Vector3(focus.x, (car ? 1.6 : 1.9), focus.z);
  const flat = Math.cos(camPitch) * distance;
  // Pull closer if a wall is behind.
  let t = 1;
  for (; t > 0.25; t -= 0.15) {
    if (world.clearLine(target, { x: target.x - Math.sin(camYaw) * flat * t, z: target.z - Math.cos(camYaw) * flat * t })) break;
  }
  const wanted3 = new THREE.Vector3(target.x - Math.sin(camYaw) * flat * t,
    target.y + 0.6 + Math.sin(camPitch) * distance * (t < 1 ? 1.4 : 1), target.z - Math.cos(camYaw) * flat * t);
  camera.position.lerp(wanted3, 1 - Math.exp(-14 * dt));
  if (camera.position.distanceTo(target) > 60) camera.position.copy(wanted3);
  camera.fov = THREE.MathUtils.damp(camera.fov, car ? 64 + Math.min(Math.abs(car.speed), 60) * 0.25 + (boosting ? 14 : 0) : 62, 4, dt);
  if (boosting && car) { camera.position.x += (Math.random() - 0.5) * 0.08; camera.position.y += (Math.random() - 0.5) * 0.08; }
  camera.updateProjectionMatrix();
  camera.lookAt(target);
}

const DAY = new THREE.Color(0x8fbbe6), NIGHT = new THREE.Color(0x0a1226), DUSK = new THREE.Color(0xc4746a), GREY = new THREE.Color(0x56616f);
function updateSky(dt) {
  clockTime = (clockTime + dt / 40) % 24;
  const height = Math.sin((clockTime - 6) / 24 * Math.PI * 2);
  const day = clamp(height * 2 + 0.3, 0, 1);
  scene.background.copy(NIGHT).lerp(DAY, day).lerp(DUSK, clamp(1 - Math.abs(height) * 4, 0, 1) * 0.55);
  rainTimer -= dt;
  if (rainTimer <= 0) {
    rain.visible = !rain.visible;
    rainTimer = rain.visible ? 40 : 120 + Math.random() * 120;
    if (rain.visible) toast("Baarish shuru");
  }
  if (rain.visible) {
    scene.background.lerp(GREY, 0.5 * day);
    for (let i = 1; i < drops.length; i += 3) drops[i] = (drops[i] - dt * 28 + 30) % 30;
    rainGeo.attributes.position.needsUpdate = true;
    rain.position.set(camera.position.x, 0, camera.position.z);
  }
  scene.fog.color.copy(scene.background);
  hemi.intensity = 0.75 + day * 0.85;
  sun.intensity = 0.35 + day * 1.8;
  const focus = car ? car.pos : me.pos;
  sun.position.set(focus.x - 40, 110, focus.z - 30);
  sun.target.position.copy(focus);
  world.setNight(1 - day);
}

// ---------- HUD ----------
function blips() {
  const list = [];
  for (const p of Object.values(PLACES)) list.push({ x: p.door.x, z: p.door.z, color: p.color });
  for (const v of vehicles) if (v.mode === "police" || v.mode === "rival")
    list.push({ x: v.pos.x, z: v.pos.z, color: v.mode === "police" ? "#3b82f6" : "#c084fc", pin: true });
  for (const p of people) if (p.kind === "gang" && p.state !== "down") list.push({ x: p.pos.x, z: p.pos.z, color: "#ef4444" });
  if (startMarker.visible) list.push({ x: CONTACT.x, z: CONTACT.z, color: "#ffd000", r: 6, pin: true });
  if (goalMarker.visible) list.push({ x: goalMarker.position.x, z: goalMarker.position.z, color: "#00f0ff", r: 6, pin: true });
  return list;
}

function updateHUD() {
  const pos = car ? car.pos : me.pos;
  $("money").textContent = "₹" + save.money.toLocaleString("en-IN");
  $("stars").textContent = wanted ? "★".repeat(wanted) + "☆".repeat(5 - wanted) : "";
  $("health").style.width = Math.max(0, me.health) + "%";
  $("weapon").textContent = weapon ? `PISTOL ${save.ammo}` : "HAATH";
  const h = Math.floor(clockTime), min = Math.floor((clockTime % 1) * 60);
  $("clock").textContent = `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  $("speedo").hidden = !car;
  if (car) {
    $("speed").textContent = Math.round(Math.abs(car.speed) * 3.6);
    $("nitrofill").style.width = nitroFuel + "%";
    $("carhealth").style.width = Math.max(0, car.health / car.spec.health * 100) + "%";
  }
  let objective = "";
  if (mission) {
    const step = mission.data.steps[mission.step];
    objective = step.text;
    if (mission.time !== null) objective += `  •  ${Math.ceil(mission.time)}s`;
    if (step.type === "race") objective += `  •  ${mission.next - 1}/${mission.points.length - 1}`;
    if (step.type === "gang") objective += `  •  ${mission.enemies.filter(p => p.state !== "down").length} baaki`;
  } else if (taxi) objective = `${taxi.stage ? "Sawari ko pahunchao" : "Sawari uthao"}  •  ${Math.ceil(taxi.time)}s`;
  else if (save.mission < MISSIONS.length) objective = `Peela nishaan: ${MISSIONS[save.mission].title}`;
  else objective = "Saare mission poore. Shehar ghoomo!";
  $("objective").textContent = objective;

  const shop = shopAt(pos);
  let text = "";
  if (busted > 0.3) text = "Bhago! Police pakad rahi hai";
  else if (shop && (car ? shop[0] === "garage" : shop[0] !== "garage")) text = `E: ${SHOP_TEXT[shop[0]]}`;
  else if (!car && nearestVehicle()) text = `E: ${nearestVehicle().spec.name} mein baitho`;
  else if (car?.type === "taxi" && !taxi && !mission) text = "T: Sawari dhoondho";
  $("prompt").textContent = text;
  $("touch").classList.toggle("driving", !!car);
  $("touch").classList.toggle("taxi", car?.type === "taxi");
  drawMini($("minimap"), pos, camYaw, blips());
}

// ---------- Menus ----------
function openMenu() {
  paused = true;
  releaseAll();
  $("menu").classList.add("open");
  $("continue").textContent = playing ? "RESUME" : hasSave ? "CONTINUE" : "START GAME";
  $("newgame").hidden = !hasSave && !playing;
  if (playing) persist();
}
function closeMenu() {
  audio.unlock();
  paused = false;
  playing = true;
  $("menu").classList.remove("open");
  document.activeElement?.blur();
}
function openMap() {
  if (!playing) return;
  paused = true;
  releaseAll();
  $("bigmap").classList.add("open");
  drawBig($("mapcanvas"), car ? car.pos : me.pos, blips());
}
function closeMap() {
  $("bigmap").classList.remove("open");
  paused = $("menu").classList.contains("open");
}
$("continue").onclick = closeMenu;
$("newgame").onclick = () => {
  if ($("newgame").dataset.sure !== "1") {
    $("newgame").dataset.sure = "1";
    $("newgame").textContent = "PAKKA? SAVE MIT JAYEGA";
    return;
  }
  try { localStorage.removeItem(SAVE_KEY); } catch {}
  location.reload();
};
$("mapclose").onclick = closeMap;
$("sound").onchange = e => audio.setSound((settings.sound = e.target.value === "on"));
$("quality").onchange = e => { settings.quality = e.target.value; applyQuality(); };
document.addEventListener("visibilitychange", () => { if (document.hidden && playing && !paused) openMenu(); });
addEventListener("beforeunload", () => playing && persist());

function applyQuality() {
  const high = settings.quality === "high";
  renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 1.5 : 1));
  renderer.setSize(innerWidth, innerHeight);
  sun.castShadow = high;
  scene.fog.far = high ? 620 : 400;
  camera.far = high ? 900 : 520;
}
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  applyQuality();
});

// ---------- Loop ----------
const clock = new THREE.Clock();
let hudTime = 0, saveTime = 0;

function step(dt, now) {
  readInput(!!car);
  handleTaps();
  if (paused) return;
  fireCool -= dt;
  punchTime -= dt;
  hurtFlash -= dt;
  population(false);
  updatePlayer(dt);
  updateVehicles(dt, now);
  updatePeople(dt);
  updateWanted(dt, car ? car.pos : me.pos);
  updateMission(dt);
  animatePerson(meera.mesh, dt, 0);
  meera.mesh.rotation.y = headingTo(meera.pos, me.pos);
  updateSmoke(dt);
  for (const list of [tracers, puffs]) for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i];
    item.life -= dt;
    if (item.m) { item.m.position.y += dt * 1.6; item.m.scale.multiplyScalar(1 + dt); }
    if (item.life <= 0) {
      scene.remove(item.line || item.m);
      item.line?.geometry.dispose();
      list.splice(i, 1);
    }
  }
  if ((saveTime += dt) > 8) { saveTime = 0; persist(); }
}

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const now = performance.now() / 1000;
  step(dt, now);
  updateCamera(dt);
  updateSky(paused ? 0 : dt);
  audio.update({ speed: car?.speed || 0, inCar: !!car, sirenOn: wanted > 0, active: !paused });
  $("hurt").style.opacity = hurtFlash > 0 ? hurtFlash * 1.6 : 0;
  if (now - hudTime > 0.06) { updateHUD(); hudTime = now; }
  renderer.render(scene, camera);
}

bindInput(renderer.domElement);
for (let i = 0; i < 60; i++) population(true);
$("quality").value = settings.quality;
applyQuality();
camera.position.set(me.pos.x, 6, me.pos.z - 10);
openMenu();
$("loading").remove();
frame();

if (import.meta.env.DEV) {
  window.__g = { me, vehicles, people, save, step, enterVehicle, respawn, setWanted, startMission, MISSIONS,
    state: () => ({ car, mission, wanted, taxi }) };
}
