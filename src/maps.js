import { ROADS, BOUNDS } from "./roads.js";
import { PLACES } from "./world.js";

function dot(g, x, y, r, color) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function roads(g, to, scale) {
  g.strokeStyle = "#7d8fa6";
  for (const [x1, z1, x2, z2, w] of ROADS) {
    g.lineWidth = Math.max(1.5, w * scale);
    g.beginPath();
    g.moveTo(...to(x1, z1));
    g.lineTo(...to(x2, z2));
    g.stroke();
  }
}

export function drawMini(canvas, me, heading, blips) {
  const g = canvas.getContext("2d");
  const half = canvas.width / 2, scale = canvas.width / 260;
  const sin = Math.sin(heading), cos = Math.cos(heading);
  const to = (x, z) => {
    const dx = x - me.x, dz = z - me.z;
    return [half + (-dx * cos + dz * sin) * scale, half - (dx * sin + dz * cos) * scale];
  };
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.save();
  g.beginPath();
  g.arc(half, half, half, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = "#0b1622e6";
  g.fillRect(0, 0, canvas.width, canvas.height);
  roads(g, to, scale);
  for (const b of blips) {
    let [x, y] = to(b.x, b.z);
    const d = Math.hypot(x - half, y - half), max = half - 7;
    if (d > max) {
      if (!b.pin) continue;
      x = half + (x - half) * max / d;
      y = half + (y - half) * max / d;
    }
    dot(g, x, y, b.r || 4, b.color);
  }
  g.restore();
  g.fillStyle = "#fff";
  g.beginPath();
  g.moveTo(half, half - 8);
  g.lineTo(half + 6, half + 7);
  g.lineTo(half - 6, half + 7);
  g.fill();
}

export function drawBig(canvas, me, blips) {
  const g = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  const scale = Math.min(w / (BOUNDS.maxX - BOUNDS.minX), h / (BOUNDS.maxZ - BOUNDS.minZ));
  // North is up; east (-x in view terms) is drawn on the left, as seen when facing north.
  const to = (x, z) => [(BOUNDS.maxX - x) * scale, (BOUNDS.maxZ - z) * scale];
  g.fillStyle = "#22402c";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#1d6fa5";
  g.fillRect(to(-520, 0)[0], 0, w, h);
  roads(g, to, scale);
  g.font = "bold 15px system-ui";
  g.textAlign = "center";
  const label = (text, x, z) => { g.fillStyle = "#fff"; g.fillText(text, ...to(x, z)); };
  label("NEON CITY", 0, 30);
  label("SUNRISE TOWN", 1480, -220);
  label("AIRPORT", 0, -830);
  label("BEACH", -470, 620);
  label("FARMS", 500, 900);
  for (const p of Object.values(PLACES)) dot(g, ...to(p.door.x, p.door.z), 6, p.color);
  for (const b of blips) if (b.pin) dot(g, ...to(b.x, b.z), 8, b.color);
  const [x, y] = to(me.x, me.z);
  dot(g, x, y, 8, "#fff");
  dot(g, x, y, 4, "#000");
}
