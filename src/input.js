export const input = { mx: 0, my: 0, gas: false, brake: false, nitro: false, drift: false, run: false, attack: false };
export const look = { dx: 0, dy: 0, zoom: 0, idle: 99 };

const held = new Set();
let stick = { x: 0, y: 0 };
const touch = {};
const taps = [];

export const takeTaps = () => taps.splice(0);
export const tap = action => taps.push(action);

export function releaseAll() {
  held.clear();
  for (const k in touch) touch[k] = false;
  stick = { x: 0, y: 0 };
  const knob = document.getElementById("knob");
  if (knob) knob.style.transform = "";
}

export function readInput(inCar) {
  const has = (...codes) => codes.some(c => held.has(c));
  const kx = (has("KeyD", "ArrowRight") ? 1 : 0) - (has("KeyA", "ArrowLeft") ? 1 : 0);
  const ky = (has("KeyW", "ArrowUp") ? 1 : 0) - (has("KeyS", "ArrowDown") ? 1 : 0);
  input.mx = kx || stick.x;
  input.my = ky || -stick.y;
  input.gas = has("KeyW", "ArrowUp") || !!touch.gas;
  input.brake = has("KeyS", "ArrowDown") || !!touch.brake;
  input.nitro = has("ShiftLeft", "ShiftRight") || !!touch.nitro;
  input.run = has("ShiftLeft", "ShiftRight") || !!touch.run || Math.hypot(stick.x, stick.y) > 0.95;
  input.drift = inCar && (has("Space") || !!touch.drift);
  input.attack = has("KeyJ", "ControlLeft") || !!touch.attack;
}

export function bindInput(canvas) {
  const actions = { KeyE: "enter", KeyF: "enter", KeyQ: "weapon", KeyM: "map", KeyH: "horn", KeyR: "radio",
    KeyC: "camera", KeyT: "taxi", Escape: "pause", Space: "jump", KeyJ: "attack" };
  addEventListener("keydown", e => {
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    held.add(e.code);
    if (!e.repeat && actions[e.code]) tap(actions[e.code]);
  });
  addEventListener("keyup", e => held.delete(e.code));
  addEventListener("blur", releaseAll);

  // Drag on the scene to look around.
  let pointer = null, px = 0, py = 0;
  canvas.addEventListener("pointerdown", e => {
    pointer = e.pointerId;
    px = e.clientX;
    py = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  });
  canvas.addEventListener("pointermove", e => {
    if (e.pointerId !== pointer) return;
    look.dx += e.clientX - px;
    look.dy += e.clientY - py;
    px = e.clientX;
    py = e.clientY;
    look.idle = 0;
  });
  for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, () => (pointer = null));
  canvas.addEventListener("wheel", e => (look.zoom += e.deltaY * 0.01), { passive: true });

  // Joystick
  const base = document.getElementById("stick"), knob = document.getElementById("knob");
  let id = null;
  const move = e => {
    const r = base.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width * 0.36);
    let y = (e.clientY - r.top - r.height / 2) / (r.height * 0.36);
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    stick = { x, y };
    knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
  };
  const end = e => {
    if (e.pointerId !== id) return;
    id = null;
    stick = { x: 0, y: 0 };
    knob.style.transform = "";
  };
  base.addEventListener("pointerdown", e => {
    e.preventDefault();
    id = e.pointerId;
    try { base.setPointerCapture(id); } catch {}
    move(e);
  });
  base.addEventListener("pointermove", e => e.pointerId === id && move(e));
  base.addEventListener("pointerup", end);
  base.addEventListener("pointercancel", end);

  for (const button of document.querySelectorAll("[data-hold], [data-tap]")) {
    const { hold, tap: action } = button.dataset;
    button.addEventListener("pointerdown", e => {
      e.preventDefault();
      if (hold) touch[hold] = true;
      if (action) tap(action);
      try { button.setPointerCapture(e.pointerId); } catch {}
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
      button.addEventListener(type, () => hold && (touch[hold] = false));
  }
}
