// Distances in parcel coordinates. The lift and the run share a single clock
// with all other actions in town, including the turns of a second skier.
export const winterGear = [
  ['Skidor', 'Skis'],
  ['Snowboard', 'Snowboard'],
  ['Pulka', 'Sled'],
] as const;
export type Sport = 0 | 1 | 2;
export type Edge = -1 | 0 | 1;
export const startZ = 3.5;
export const baseZ = 11.75;
export const boardZ = 12.5;
export const runX = (grade: number) => 3 + 2.5 * grade;
export type Gate = { z: number; side: Edge; jump: boolean; result?: 'clean' | 'wide' | 'miss' };
export type Descent = {
  sport: Sport;
  grade: 1 | 2 | 3;
  weather: number;
  seed: number;
  phase: 'lift' | 'ready' | 'down' | 'end';
  units: number;
  time: number;
  position: number;
  velocity: number;
  turn: number;
  direction: Edge;
  crouch: boolean;
  auto: boolean;
  assisted: boolean;
  jump: number;
  air: number;
  next: number;
  gates: Gate[];
  score: number;
  chain: number;
  slip: number;
  clears: number;
  lost: number;
};
export function terrain(x: number, z: number) {
  if (x <= 4 || x >= 12 || z <= 1.1 || z >= baseZ) return 0;
  const edge = Math.min(1, (x - 4) / 0.38, (12 - x) / 0.38, (z - 1.1) / 2.1);
  return Math.max(0, edge * Math.min(2.85, (baseZ - z) * 0.31));
}
export function course(seed: number, grade: number): Gate[] {
  const total = grade + 3;
  const gates: Gate[] = [];
  for (let i = 0; i < total; i++) {
    const last = gates[i - 1]?.side ?? 0;
    const left = (seed * 31 + i * 17) % 2 === 0;
    const wanted = grade === 1 && i % 2 ? 0 : left ? -1 : 1;
    const side = last === wanted ? (-wanted as Edge) : wanted;
    gates.push({
      side,
      jump: i > 0 && (i + seed) % Math.max(2, 5 - grade) === 0,
      z: startZ + ((baseZ - startZ) * (i + 1)) / (total + 1),
    });
  }
  if (!gates.some((g) => g.jump)) gates[total - 2].jump = true;
  return gates;
}
export function freshRun(
  sport: Sport,
  grade: 1 | 2 | 3,
  seed: number,
  weather: number,
  auto: boolean,
): Descent {
  return {
    sport,
    grade,
    seed,
    weather,
    phase: 'lift',
    units: 0,
    time: 0,
    position: 0,
    velocity: 0,
    turn: 0,
    direction: 0,
    crouch: false,
    auto,
    assisted: auto,
    air: 0,
    jump: 0,
    next: 0,
    gates: course(seed, grade),
    score: 0,
    chain: 0,
    slip: 0,
    clears: 0,
    lost: 0,
  };
}
export function validRun(r: Descent) {
  if (
    !r ||
    !['lift', 'ready', 'down', 'end'].includes(r.phase) ||
    ![0, 1, 2].includes(r.sport) ||
    ![1, 2, 3].includes(r.grade) ||
    ![-1, 0, 1].includes(r.direction) ||
    ![-1, 0, 1].includes(r.weather) ||
    !Number.isInteger(r.seed) ||
    r.seed < 0 ||
    typeof r.auto !== 'boolean' ||
    typeof r.assisted !== 'boolean' ||
    typeof r.crouch !== 'boolean' ||
    !Array.isArray(r.gates) ||
    r.gates.length !== r.grade + 3
  )
    return false;
  const plan = course(r.seed, r.grade);
  return (
    [r.score, r.next, r.chain, r.clears, r.lost].every(
      (v) => Number.isSafeInteger(v) && v >= 0 && v <= 9999,
    ) &&
    [r.units, r.time, r.position, r.velocity, r.turn, r.air, r.jump, r.slip].every(
      (v) => Number.isFinite(v) && Math.abs(v) < 160,
    ) &&
    r.units >= 0 &&
    r.units <= baseZ - startZ + 0.001 &&
    Math.abs(r.position) <= 1.11 &&
    r.next <= r.gates.length &&
    r.gates.every(
      (g, i) =>
        !!g &&
        g.z === plan[i].z &&
        g.jump === plan[i].jump &&
        g.side === plan[i].side &&
        (i >= r.next ? g.result === undefined : ['clean', 'wide', 'miss'].includes(g.result || '')),
    )
  );
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const speedOf = (r: Descent) => [0.318, 0.291, 0.351][r.sport] + (r.grade - 1) * 0.056 + r.weather * 0.031;
export function skiMinutes(r: Descent) {
  if (r.phase === 'end') return 0;
  const warmup = r.phase === 'lift' ? 12 - r.time : r.phase === 'ready' ? 2 - r.time : 0;
  const pace = speedOf(r) * (r.crouch ? 1.36 : 1);
  return warmup + (baseZ - startZ - r.units) / Math.max(0.15, pace - 0.018) + r.slip * 0.5;
}
export function forecast(r: Descent) {
  const gate = r.gates[r.next];
  if (!gate) return { gate, eta: 0, near: false };
  const eta = Math.max(0, gate.z - startZ - r.units) / Math.max(0.15, r.velocity);
  return { gate, eta, near: r.phase === 'down' && eta <= 1.72 && eta > 0.05 && !r.jump && !r.slip };
}
export function control(r: Descent, command: string) {
  if (r.phase === 'end') return false;
  if (command === 'assist') {
    r.auto = !r.auto;
    if (r.auto) r.assisted = true;
    return true;
  }
  if (command === 'boost') {
    r.crouch = !r.crouch;
    return true;
  }
  if (command === 'jump') {
    if (!forecast(r).near) return false;
    r.jump = 1.86;
    return true;
  }
  if (['-1', '0', '1'].includes(command)) {
    r.direction = +command as Edge;
    r.auto = false;
    return true;
  }
  return false;
}
export function onSnow(r: Descent) {
  const x = runX(r.grade);
  if (r.phase === 'lift') {
    const u = clamp(r.time / 10, 0, 1);
    const z = boardZ + (startZ - boardZ) * u;
    const progress = Math.sin(Math.PI * u);
    return {
      x: x + (Math.floor(x) + 0.5 - x) * (1 - u) - 0.98 * Math.min(1, progress * 3),
      z,
      air: Math.min(1, progress * 4) * 0.68,
      facing: Math.PI,
    };
  }
  if (r.phase === 'ready')
    return { x: x + r.position, z: startZ, air: 0, facing: Math.PI * (1 - clamp(r.time / 2, 0, 1)) };
  const z = startZ + r.units;
  return { x: x + r.position, z, air: r.air, facing: Math.atan2(r.turn, r.velocity) };
}
export function downhill(r: Descent, dt: number) {
  if (r.phase === 'end') return;
  r.time += dt;
  if (r.phase === 'lift') {
    if (r.time >= 10) {
      r.phase = 'ready';
      r.time = 0;
    }
    return;
  }
  if (r.phase === 'ready') {
    if (r.time >= 2) {
      r.phase = 'down';
      r.time = 0;
      r.velocity = 0.24;
    }
    return;
  }
  const next = forecast(r);
  const gate = next.gate;
  if (r.auto && gate) {
    r.direction = gate.side;
    if (gate.jump && next.near && next.eta <= 1.23) control(r, 'jump');
  }
  const slipping = r.slip > 0;
  r.slip = Math.max(0, r.slip - dt);
  r.jump = Math.max(0, r.jump - dt);
  const jump = r.jump / 1.86;
  r.air = (r.sport === 1 ? 0.79 : r.sport === 2 ? 0.37 : 0.56) * 4 * jump * (1 - jump);
  const j = gate ? r.direction * 0.88 : 0;
  const handling = r.sport === 0 ? 1.18 : r.sport === 1 ? 1.06 : 0.93;
  const want = clamp((j - r.position) * 3.35, -handling, handling);
  const accel = r.jump ? 0.37 : slipping ? 0.22 : r.sport === 2 ? 0.49 : 0.66;
  r.turn += accel * (want - r.turn);
  r.position = clamp(r.position + dt * r.turn, -1.08, 1.08);
  const top = speedOf(r) * (r.crouch ? 1.36 : 1);
  const drag = Math.abs(r.turn) * 0.052 + (slipping ? 0.17 : 0);
  r.velocity = clamp(r.velocity + dt * (top - drag - r.velocity) * 1.3, 0.14, 0.8);
  r.units = Math.min(baseZ - startZ, r.units + r.velocity * dt);
  if (gate && r.units + startZ >= gate.z) {
    const error = Math.abs(r.position - gate.side * 0.88);
    const hit = error <= 0.35 + (3 - r.grade) * 0.075;
    const clean = hit && (!gate.jump || r.air > 0.1);
    r.next++;
    gate.result = clean ? 'clean' : hit ? 'wide' : 'miss';
    if (clean) {
      r.chain++;
      r.clears++;
      r.score += 12 + Math.min(5, r.chain) + (r.crouch ? 4 : 0) + (gate.jump ? 6 : 0);
    } else {
      r.chain = 0;
      r.lost++;
      r.score += hit ? 4 : 0;
      r.slip = hit ? 0.7 : 1.55;
      r.velocity = 0.16;
    }
  }
  if (r.units >= baseZ - startZ) {
    r.phase = 'end';
    r.air = r.jump = r.slip = 0;
    r.velocity = r.turn = 0;
    r.score += Math.max(0, Math.round(43 - r.time));
  }
}
