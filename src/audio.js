let ctx, master, engine, engineGain, filter, siren, sirenGain, enabled = true;
let station = 0, step = 0, nextTime = 0;

export const STATIONS = ["Radio Off", "Desi Beats FM", "Night Synth FM"];

export function unlock() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = enabled ? 0.5 : 0;
      master.connect(ctx.destination);
      filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine = ctx.createOscillator();
      engine.type = "sawtooth";
      engine.connect(filter).connect(engineGain).connect(master);
      engine.start();
      siren = ctx.createOscillator();
      siren.type = "triangle";
      sirenGain = ctx.createGain();
      sirenGain.gain.value = 0;
      siren.connect(sirenGain).connect(master);
      siren.start();
    }
    ctx.resume();
  } catch {}
}
export function setSound(on) {
  enabled = on;
  if (master) master.gain.value = on ? 0.5 : 0;
}
export function tone(freq, length = 0.12, type = "square", volume = 0.15, at = 0, slide = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = at || ctx.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + length);
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + length);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + length);
}
export const sfx = {
  shot() { tone(220, 0.12, "sawtooth", 0.3, 0, 40); },
  punch() { tone(130, 0.1, "square", 0.25, 0, 60); },
  crash(v) { tone(80, 0.25, "sawtooth", Math.min(0.4, v / 60), 0, 30); },
  cash() { tone(880, 0.1, "triangle", 0.25); setTimeout(() => tone(1320, 0.18, "triangle", 0.25), 90); },
  horn() {
  tone(440, 0.18, "sawtooth", 0.20);
  tone(554, 0.18, "sawtooth", 0.18);

  setTimeout(() => {
    tone(440, 0.28, "sawtooth", 0.22);
    tone(554, 0.28, "sawtooth", 0.20);
    tone(660, 0.28, "square", 0.08);
  }, 140);
},
  boom() { tone(90, 0.8, "sawtooth", 0.5, 0, 20); }
};

export function nextStation() {
  station = (station + 1) % STATIONS.length;
  return STATIONS[station];
}

// Two small original loops generated in code.
const SONGS = [null,
  { beat: 0.17, bass: [110, 0, 110, 0, 147, 0, 131, 0], lead: [440, 494, 523, 0, 659, 523, 494, 0, 440, 0, 392, 440, 494, 0, 440, 0] },
  { beat: 0.22, bass: [82, 82, 82, 82, 65, 65, 98, 98], lead: [330, 0, 392, 0, 494, 0, 392, 330, 262, 0, 330, 0, 392, 0, 294, 0] }
];

export function update({ speed, inCar, sirenOn, active }) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const v = Math.abs(speed);
  engine.frequency.setTargetAtTime(45 + Math.floor(v / 11) * 9 + (v % 11) * 5, t, 0.05);
  filter.frequency.setTargetAtTime(320 + v * 14, t, 0.08);
  engineGain.gain.setTargetAtTime(active && inCar ? 0.09 : 0, t, 0.1);
  siren.frequency.setTargetAtTime(Math.floor(t * 2) % 2 ? 900 : 650, t, 0.1);
  sirenGain.gain.setTargetAtTime(active && sirenOn ? 0.05 : 0, t, 0.1);

  const song = SONGS[station];
  if (!song || !active || !inCar) { nextTime = 0; return; }
  if (nextTime < t) nextTime = t + 0.05;
  while (nextTime < t + 0.25) {
    const bass = song.bass[step % song.bass.length], lead = song.lead[step % song.lead.length];
    if (bass) tone(bass, song.beat * 0.9, "triangle", 0.2, nextTime);
    if (lead) tone(lead, song.beat * 0.7, "square", 0.04, nextTime);
    if (step % 2 === 0) tone(step % 4 ? 180 : 70, 0.06, "square", 0.1, nextTime, 30);
    nextTime += song.beat;
    step++;
  }
}
