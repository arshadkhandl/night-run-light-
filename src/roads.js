// All roads are straight and axis-aligned: [x1, z1, x2, z2, width].
export const ROADS = [];
for (let i = -5; i <= 5; i++) {
  ROADS.push([i * 80, -400, i * 80, 400, 18], [-400, i * 80, 400, i * 80, 18]);
}
ROADS.push(
  [400, 0, 1320, 0, 22],        // east highway
  [0, 400, 0, 1300, 22],        // north highway
  [0, 1300, 1560, 1300, 22],    // hill road
  [1560, 160, 1560, 1300, 22],  // town road
  [800, 0, 800, 1300, 14],      // farm road
  [0, -760, 0, -400, 18],       // airport road
  [-360, -760, 360, -760, 40]   // runway
);
for (const x of [1320, 1400, 1480, 1560, 1640]) ROADS.push([x, -160, x, 160, 16]);
for (const z of [-160, -80, 0, 80, 160]) ROADS.push([1320, z, 1640, z, 16]);

export const BOUNDS = { minX: -525, maxX: 1800, minZ: -880, maxZ: 1450 };

export function onRoad(x, z, margin = 0) {
  return ROADS.some(([x1, z1, x2, z2, w]) => {
    const m = w / 2 + margin;
    return x > x1 - m && x < x2 + m && z > z1 - m && z < z2 + m;
  });
}

// Junction graph used by traffic, police and pedestrians.
export const NODES = [];
export const EDGES = [];
const byKey = new Map();
function node(x, z) {
  const key = `${x},${z}`;
  if (!byKey.has(key)) {
    byKey.set(key, { x, z, links: [] });
    NODES.push(byKey.get(key));
  }
  return byKey.get(key);
}
for (const [x1, z1, x2, z2, width] of ROADS) {
  const vertical = x1 === x2;
  const from = vertical ? z1 : x1, to = vertical ? z2 : x2, line = vertical ? x1 : z1;
  const cuts = new Set([from, to]);
  for (const [a1, b1, a2, b2] of ROADS) {
    if ((a1 === a2) === vertical) continue;
    const other = vertical ? b1 : a1;
    const lo = vertical ? a1 : b1, hi = vertical ? a2 : b2;
    if (other >= from && other <= to && line >= lo && line <= hi) cuts.add(other);
  }
  const sorted = [...cuts].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    const a = vertical ? node(line, sorted[i - 1]) : node(sorted[i - 1], line);
    const b = vertical ? node(line, sorted[i]) : node(sorted[i], line);
    a.links.push({ to: b, width });
    b.links.push({ to: a, width });
    EDGES.push({ a, b, width });
  }
}
