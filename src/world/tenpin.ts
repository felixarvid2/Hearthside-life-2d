// Distances in lane-local metres. Positive z points towards the bowler.
// Every score and every rendered pin use the same fixed-step simulation.
export interface Throw {
  release: number;
  aim: number;
  hook: number;
  power: number;
}
export const pins = Array.from({ length: 4 }, (_, row) =>
  Array.from({ length: row + 1 }, (_, i) => ({ x: (i - row * 0.5) * 0.291, z: -0.83 - row * 0.28 })),
).flat();
export const fullRack = (1 << pins.length) - 1;
export const pinCount = (mask: number) => pins.reduce((n, _, i) => n + ((mask >> i) & 1), 0);
export const frameCount = 19;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const quick: Throw[] = [
  { release: 19, aim: -32, hook: 26, power: 74 },
  { release: 0, aim: 0, hook: 0, power: 82 },
  { release: -19, aim: 32, hook: -26, power: 74 },
];
export function encode(a: Throw) {
  return [a.release, a.aim, a.hook, a.power].join(',');
}
export function decode(value: string): Throw | undefined {
  if (/^[012]$/.test(value)) return quick[Number(value)];
  if (!/^-?\d{1,2},-?\d{1,2},-?\d{1,2},\d{1,3}$/.test(value)) return;
  const [release, aim, hook, power] = value.split(',').map(Number);
  if (Math.abs(release) > 57 || Math.abs(aim) > 90 || Math.abs(hook) > 64 || power < 18 || power > 100)
    return;
  return { release, aim, hook, power };
}
export const pointOnLine = (q: Throw, f: number) => ({
  x: (q.release + (q.aim - q.release) * f + q.hook * (f * f - f)) / 100,
  z: 1.55 - f * 2.52,
});
export type Stroke = { rack: number; value: string };
export type PinPose = { x: number; z: number; fall: number; dir: number; visible: boolean };
export type LaneFrame = { pins: PinPose[]; ball: { x: number; z: number; gutter: boolean } };
export type Flight = { frames: LaneFrame[]; remaining: number; hits: number; gutter: boolean };

function launch({ rack, value }: Stroke): Flight {
  const q = decode(value) || quick[1];
  const bodies = pins.map(({ x, z }, i) => ({
    x,
    z,
    dx: 0,
    dz: 0,
    dir: 0,
    fall: 0,
    visible: !!(rack & (1 << i)),
  }));
  const frames: LaneFrame[] = [];
  let ball = { x: q.release * 0.01, z: 1.55, gutter: false };
  let deflection = 0,
    hook = 0;
  const speed = 1.6 + q.power * 0.038;
  const timeStep = 0.01 / speed;
  const steps = 480,
    interval = steps / (frameCount - 1);
  // The ball is considerably heavier than a pin and slows with each impact.
  let travel = 0,
    pace = 1,
    remaining = rack;
  for (let step = 0; step <= steps; step++) {
    if (step === Math.round(interval * frames.length)) {
      frames.push({
        ball: { ...ball },
        pins: bodies.map(({ x, z, fall, dir, visible }) => ({ x, z, fall, dir, visible })),
      });
    }
    const before = ball;
    travel += 0.01 * pace;
    deflection += hook * timeStep;
    const next = pointOnLine(q, travel / 2.52);
    let x = next.x + deflection;
    const gutter = ball.gutter || Math.abs(x) > 0.715;
    if (gutter) x = 0.797 * Math.sign(ball.gutter ? ball.x : x);
    ball = { x, z: next.z, gutter };
    const vx = (x - before.x) / timeStep,
      vz = (next.z - before.z) / timeStep;
    for (let i = 0; i < 10; i++) {
      const p = bodies[i];
      if (!p.visible) continue;
      const ox = p.x - x,
        oz = p.z - next.z,
        d = Math.hypot(ox, oz);
      if (!gutter && d < 0.267 && d > 0 && p.fall < 0.7) {
        const u = ox / d,
          v = oz / d;
        const force = ((vx - p.dx) * u + (vz - p.dz) * v) * 1.21;
        if (force > 0) {
          p.dx += u * force;
          p.dz += v * force;
          hook -= u * force * 0.138;
          pace = Math.max(0.56, pace + (v * force * 0.128) / speed);
        }
      }
      for (let j = 0; j < i; j++) {
        const a = bodies[j];
        if (!a.visible) continue;
        const dx = a.x - p.x,
          dz = a.z - p.z,
          dist = Math.hypot(dx, dz);
        if (dist <= 0 || dist > 0.201 + (a.fall + p.fall) * 0.061) continue;
        const u = dx / dist,
          v = dz / dist;
        const force = ((p.dx - a.dx) * u + (p.dz - a.dz) * v) * 0.71;
        if (force <= 0) continue;
        a.dx += u * force;
        a.dz += v * force;
        p.dx -= u * force;
        p.dz -= v * force;
      }
    }
    for (let i = 0; i < 10; i++) {
      const p = bodies[i];
      if (!p.visible) continue;
      const vel = Math.hypot(p.dx, p.dz);
      if (!p.fall && vel > 0.95) {
        remaining &= ~(1 << i);
        p.fall = 0.01;
        p.dir = Math.atan2(p.dx, p.dz);
      }
      if (!p.fall) {
        p.dx = p.dz = 0;
        continue;
      }
      p.fall = clamp(p.fall + timeStep * (5.8 + vel), 0, 1);
      p.x += p.dx * timeStep;
      p.z += p.dz * timeStep;
      if (Math.abs(p.x) > 0.688 || p.z < -1.88 || p.z > -0.4) p.visible = false;
      const k = Math.max(0, 1 - (1.25 + 7.5 / (vel + 0.1)) * timeStep);
      p.dx *= k;
      p.dz *= k;
    }
  }
  return {
    frames,
    hits: pinCount(rack) - pinCount(remaining),
    remaining,
    gutter: ball.gutter && remaining === rack,
  };
}
const cache = new Map<string, Flight>();
export function sendBall(a: Stroke) {
  const key = a.rack + ':' + a.value;
  let flight = cache.get(key);
  if (!flight) {
    flight = launch(a);
    if (cache.size >= 96) cache.delete(cache.keys().next().value!);
    cache.set(key, flight);
  }
  return flight;
}
export function shotFrame(a: Stroke, frame: number) {
  return sendBall(a).frames[clamp(Math.round(frame), 0, frameCount - 1)];
}
