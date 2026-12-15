import { personModel, animatePerson, civilianLook } from "./models.js";
import { EDGES } from "./roads.js";
import { clamp, dist, angleDiff, headingTo, pick } from "./util.js";

export function createPerson(scene, look, x, z) {
  const mesh = personModel(look);
  mesh.position.set(x, 0, z);
  scene.add(mesh);
  return { mesh, pos: mesh.position, heading: Math.random() * 6.28, state: "idle", timer: 0, speed: 0,
    kind: "civ", health: 1, goal: null, cool: 0 };
}

export function walkTo(p, dt, target, speed, world) {
  const want = headingTo(p.pos, target);
  p.heading += clamp(angleDiff(want, p.heading), -8 * dt, 8 * dt);
  p.speed = speed;
  p.pos.x += Math.sin(p.heading) * speed * dt;
  p.pos.z += Math.cos(p.heading) * speed * dt;
  world.collide(p.pos, 0.45);
}

export function knockDown(p, fromX, fromZ) {
  if (p.state === "down") return;
  p.state = "down";
  p.timer = 7;
  p.heading = Math.atan2(fromX - p.pos.x, fromZ - p.pos.z);
  p.speed = 0;
}

export function scare(p, from, seconds = 5) {
  if (p.state === "down" || p.kind !== "civ") return;
  p.state = "flee";
  p.timer = seconds;
  p.from = { x: from.x, z: from.z };
}

// Puts a pedestrian on a pavement near the player.
export function sidewalkSpot(center, min, max) {
  for (let tries = 0; tries < 24; tries++) {
    const e = pick(EDGES);
    const len = dist(e.a, e.b);
    if (e.width > 30) continue;
    const dx = (e.b.x - e.a.x) / len, dz = (e.b.z - e.a.z) / len;
    const t = clamp((center.x - e.a.x) * dx + (center.z - e.a.z) * dz + (Math.random() - 0.5) * max * 2, 12, len - 12);
    const side = (Math.random() < 0.5 ? -1 : 1) * (e.width / 2 + 2.8 + Math.random());
    const at = t2 => ({ x: e.a.x + dx * t2 - dz * side, z: e.a.z + dz * t2 + dx * side });
    const spot = at(t);
    const d = dist(spot, center);
    if (d < min || d > max) continue;
    return { spot, ends: [at(10), at(len - 10)] };
  }
  return null;
}

export function updatePerson(p, dt, world) {
  p.mesh.userData.rig.body.rotation.x = 0;
  if (p.state === "down") {
    p.timer -= dt;
    const fall = Math.min(1, (7 - p.timer) * 4);
    p.mesh.rotation.y = p.heading;
    p.mesh.userData.rig.body.rotation.x = -fall * Math.PI / 2;
    p.mesh.userData.rig.body.position.y = fall * 0.25;
    return;
  }
  p.speed = 0;
  if (p.state === "flee") {
    p.timer -= dt;
    const away = { x: p.pos.x * 2 - p.from.x, z: p.pos.z * 2 - p.from.z };
    walkTo(p, dt, away, 6, world);
    if (p.timer <= 0) p.state = "walk";
  } else if (p.state === "walk" && p.ends) {
    if (dist(p.pos, p.ends[p.goal]) < 1.5) p.goal = 1 - p.goal;
    walkTo(p, dt, p.ends[p.goal], 1.6, world);
  }
  p.mesh.rotation.y = p.heading;
  animatePerson(p.mesh, dt, p.speed);
}

export function spawnCivilian(scene, center, min, max) {
  const found = sidewalkSpot(center, min, max);
  if (!found) return null;
  const p = createPerson(scene, civilianLook(), found.spot.x, found.spot.z);
  p.state = "walk";
  p.ends = found.ends;
  p.goal = Math.random() < 0.5 ? 0 : 1;
  return p;
}
