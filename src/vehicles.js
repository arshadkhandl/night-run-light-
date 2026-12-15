import * as THREE from "three";
import { VEHICLES, vehicleModel } from "./models.js";
import { NODES } from "./roads.js";
import { clamp, dist, angleDiff, headingTo, pick } from "./util.js";

export function createVehicle(scene, type, color, x, z, heading = 0) {
  const mesh = vehicleModel(type, color);
  scene.add(mesh);
  const v = {
    type, color, spec: VEHICLES[type], mesh, pos: mesh.position,
    heading, speed: 0, vx: 0, vz: 0, steer: 0, slip: 0, health: VEHICLES[type].health,
    mode: "parked", route: null, stuck: 0
  };
  mesh.position.set(x, 0, z);
  mesh.rotation.y = heading;
  return v;
}

export function animateVehicle(v, dt, now) {
  for (const w of v.mesh.userData.wheels) {
    w.spin.rotation.x += v.speed * dt * 2.3;
    if (w.front) w.pivot.rotation.y = -v.steer * 0.45;
  }
  v.mesh.rotation.y = v.heading;
  const siren = v.mesh.userData.siren;
  if (siren) {
    const on = v.mode === "police" && Math.floor(now * 5) % 2 === 0;
    siren[0].visible = v.mode !== "police" || on;
    siren[1].visible = v.mode !== "police" || !on;
  }
}

// Physics for the car the player drives. Returns impact speed against walls.
export function drive(v, dt, input, world) {
  const spec = v.spec;
  const dead = v.health <= 0;
  v.steer = THREE.MathUtils.damp(v.steer, clamp(input.steer, -1, 1), 9, dt);
  let fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  let forward = v.vx * fx + v.vz * fz;

  const turn = Math.min(Math.abs(forward) / 8, 1) * spec.turn *
    (1 - Math.min(Math.abs(forward), 50) / 110) * (input.drift ? 1.4 : 1);
  v.heading -= v.steer * turn * dt * (forward >= 0 ? 1 : -1);
  fx = Math.sin(v.heading);
  fz = Math.cos(v.heading);
  forward = v.vx * fx + v.vz * fz;
  let sx = v.vx - fx * forward, sz = v.vz - fz * forward;

  const top = spec.max * (input.nitro ? 1.3 : 1);
  if (input.gas && !dead) {
    if (forward < top) forward += (forward < 0 ? 30 : spec.accel * (input.nitro ? 1.6 : 1)) * dt;
  } else if (input.brake) {
    forward = forward > 0.5 ? forward - 38 * dt : dead ? forward : Math.max(-11, forward - 12 * dt);
  } else {
    forward *= Math.exp(-0.6 * dt);
    if (Math.abs(forward) < 0.2) forward = 0;
  }
  if (forward > top) forward = Math.max(top, forward - 18 * dt);

  const grip = Math.exp(-(input.drift ? 1.8 : spec.grip) * dt);
  v.vx = fx * forward + sx * grip;
  v.vz = fz * forward + sz * grip;
  v.pos.x += v.vx * dt;
  v.pos.z += v.vz * dt;

  let impact = 0;
  const half = spec.len / 2 - spec.radius * 0.7;
  for (const offset of [half, -half]) {
    const p = { x: v.pos.x + fx * offset, z: v.pos.z + fz * offset };
    const bx = p.x, bz = p.z;
    const n = world.collide(p, spec.radius * 0.8);
    if (!n) continue;
    v.pos.x += p.x - bx;
    v.pos.z += p.z - bz;
    const into = v.vx * n.x + v.vz * n.z;
    if (into < 0) {
      impact = Math.max(impact, -into);
      v.vx = (v.vx - n.x * into * 1.3) * 0.92;
      v.vz = (v.vz - n.z * into * 1.3) * 0.92;
    }
  }
  v.speed = v.vx * fx + v.vz * fz;
  v.slip = Math.abs(v.vx * fz - v.vz * fx);
  return impact;
}

function lanePoint(from, to, width, along) {
  const len = dist(from, to) || 1;
  const dx = (to.x - from.x) / len, dz = (to.z - from.z) / len;
  const lane = width / 4;
  return { x: from.x + dx * along - dz * lane, z: from.z + dz * along + dx * lane };
}

// Gives an AI car a route along a road segment.
export function setRoute(v, from, link) {
  const len = dist(from, link.to);
  v.route = { from, to: link.to, width: link.width, turning: false,
    target: lanePoint(from, link.to, link.width, len - 7) };
}

// Picks the next road at a junction; police choose the one nearest the player.
function nextLink(from, at, chase) {
  let options = at.links.filter(l => l.to !== from);
  if (!options.length) options = at.links;
  if (!chase) return pick(options);
  return options.reduce((best, l) => (dist(l.to, chase) < dist(best.to, chase) ? l : best));
}

export function followRoad(v, dt, cruise, chase) {
  const r = v.route;
  let gap = dist(v.pos, r.target);
  if (gap < 4) {
    if (r.turning) {
      setRoute(v, r.from, r.link);
      v.route.from = r.from;
    } else {
      const link = nextLink(r.from, r.to, chase);
      v.route = { from: r.to, to: link.to, link, width: link.width, turning: true,
        target: lanePoint(r.to, link.to, link.width, 8) };
    }
    gap = dist(v.pos, v.route.target);
  }
  steerTowards(v, dt, v.route.target, v.route.turning || gap < 14 ? Math.min(cruise, 9) : cruise);
}

export function steerTowards(v, dt, target, goal) {
  const diff = angleDiff(headingTo(v.pos, target), v.heading);
  const rate = 3.4 * dt;
  v.heading += clamp(diff, -rate, rate);
  v.steer = clamp(-diff, -1, 1);
  if (Math.abs(diff) > 0.7) goal = Math.min(goal, 8);
  v.speed += clamp(goal - v.speed, -40 * dt, v.spec.accel * 0.7 * dt);
  v.vx = Math.sin(v.heading) * v.speed;
  v.vz = Math.cos(v.heading) * v.speed;
  v.pos.x += v.vx * dt;
  v.pos.z += v.vz * dt;
}

export function nearestNode(p) {
  let best = NODES[0], d = Infinity;
  for (const n of NODES) {
    const k = dist(n, p);
    if (k < d) { d = k; best = n; }
  }
  return best;
}
