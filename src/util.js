export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const angleDiff = (to, from) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const headingTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const pick = list => list[Math.floor(Math.random() * list.length)];
