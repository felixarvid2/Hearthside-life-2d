import type { PlacedObject } from '../core/types';

export const workModels = {
  'chair-dining-oak': 'seat',
  'chair-dining-cushion': 'seat',
  'chair-desk': 'seat',
  'armchair-lounge': 'seat',
  'sofa-tweed': 'seat',
  'bench-garden': 'seat',
  'table-dining-oak': 'table',
  'desk-oak': 'desk',
  'table-side-barrel': 'table',
  'table-coffee': 'table',
  'bookcase-open': 'bookcase',
  'bookcase-wide': 'bookcase',
  'bed-single-pine': 'bed',
  'bed-double-oak': 'bed',
} as const;
export type Frame = keyof typeof workModels;
export const frames = Object.keys(workModels) as Frame[];
// Extra parts use local centimetres, measured from the centre of the base
// and the floor. The height of an interactive seat or worktop is invariant.
export type Part = [number, number, number, number, number, number, number, number];
export type Shape = {
  primary: string;
  accent: string;
  trim: string;
  legs: number;
  back: number;
  arms: number;
  top: number;
  width: number;
  depth: number;
  height: number;
  thick: number;
  inset: number;
  shelves: number;
  blocks: Part[];
};
export type Joinery = { name: string; frame: Frame; scope: 'all' | 'teen' | 'adult'; shape: Shape };

export const dimensions = (frame: Frame) => {
  const wide = [
    'sofa-tweed',
    'bench-garden',
    'table-dining-oak',
    'desk-oak',
    'bookcase-wide',
    'bed-double-oak',
  ].includes(frame);
  const bed = workModels[frame] === 'bed';
  return { w: wide ? 2 : 1, d: bed ? 2 : 1 };
};
const inside = (v: number, a: number, b: number) => Number.isInteger(v) && v >= a && v <= b;
const tint = (v: unknown) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v);

export function starting(frame: Frame): Shape {
  const kind = workModels[frame];
  const { w, d } = dimensions(frame);
  return {
    primary: '#a86340',
    accent: '#188875',
    trim: '#f9ce79',
    legs: 0,
    back: 1,
    arms: Number(frame === 'armchair-lounge' || frame === 'sofa-tweed'),
    top: 0,
    width: w * 100 - (kind === 'seat' ? 14 : 4),
    depth: d * 100 - (kind === 'seat' ? 21 : kind === 'bookcase' ? 44 : 4),
    height: kind === 'bookcase' ? 158 : kind === 'seat' ? 100 : kind === 'bed' ? 86 : 70,
    thick: 8,
    inset: 6,
    shelves: 4,
    blocks: [],
  };
}
export function measures(frame: Frame) {
  const { w, d } = dimensions(frame),
    kind = workModels[frame];
  return {
    width: [w * 100 - (kind === 'seat' ? 36 : kind === 'bed' ? 10 : 20), w * 100],
    depth: [d * 100 - (kind === 'seat' ? 36 : kind === 'bed' ? 10 : kind === 'bookcase' ? 65 : 25), d * 100],
    height: kind === 'bookcase' ? [92, 221] : kind === 'bed' ? [60, 143] : [69, 143],
    thick: [5, 13],
    inset: [3, 17],
    shelves: [2, 6],
  };
}
export function partFits(frame: Frame, b: Part) {
  if (!Array.isArray(b) || b.length !== 8) return false;
  const [type, x, z, y, w, d, h, c] = b,
    f = dimensions(frame);
  if (
    ![...b].every(Number.isInteger) ||
    !inside(type, 0, 4) ||
    !inside(c, 0, 2) ||
    !inside(w, 3, 200) ||
    !inside(d, 3, 200) ||
    !inside(h, 3, 180) ||
    !inside(y, 0, 240) ||
    Math.abs(x) + w / 2 > f.w * 50 ||
    Math.abs(z) + d / 2 > f.d * 50 ||
    y + h > 240
  )
    return false;
  const kind = workModels[frame];
  if (kind === 'seat' && z + d / 2 > -24 && y + h > 43 && Math.abs(x) - w / 2 < f.w * 50 - 10) return false;
  if (kind === 'bed' && z + d / 2 > -78 && y + h > 38 && Math.abs(x) - w / 2 < f.w * 50 - 8) return false;
  if (kind === 'table' || kind === 'desk') {
    const surface =
      frame === 'table-coffee' ? 46 : frame === 'desk-oak' ? 76 : frame === 'table-side-barrel' ? 53 : 66;
    if (y + h > surface) return false;
  }
  return true;
}
export function readShape(frame: Frame, v: Shape): Shape | undefined {
  if (
    !frames.includes(frame) ||
    !v ||
    !tint(v.primary) ||
    !tint(v.accent) ||
    !tint(v.trim) ||
    !inside(v.legs, 0, 4) ||
    !inside(v.back, 0, 6) ||
    !inside(v.arms, 0, 2) ||
    !inside(v.top, 0, 4) ||
    !Array.isArray(v.blocks) ||
    v.blocks.length > 20 ||
    !v.blocks.every((t) => partFits(frame, t))
  )
    return;
  const limits = measures(frame);
  for (const k of Object.keys(limits) as (keyof typeof limits)[]) {
    const [min, max] = limits[k];
    if (!inside(v[k], min, max)) return;
  }
  const { primary, accent, trim, legs, back, arms, top, width, depth, height, thick, inset, shelves } = v;
  return {
    primary,
    accent,
    trim,
    legs,
    back,
    arms,
    top,
    width,
    depth,
    height,
    thick,
    inset,
    shelves,
    blocks: v.blocks.map((b) => [...b]),
  };
}
export function joinery(o: Pick<PlacedObject, 'defId' | 'joinery'> | undefined): Joinery | undefined {
  const a = o?.joinery;
  if (
    !a ||
    o?.defId !== a.frame ||
    !frames.includes(a.frame) ||
    !['all', 'teen', 'adult'].includes(a.scope) ||
    typeof a.name !== 'string' ||
    !a.name.length ||
    a.name.length > 36 ||
    /[\x00-\x1f<>|]/.test(a.name)
  )
    return;
  const shape = readShape(a.frame, a.shape);
  if (shape) return { frame: a.frame, name: a.name, scope: a.scope, shape };
}
export function extra(frame: Frame, type: number): Part {
  const kind = workModels[frame];
  if (kind === 'seat') return [type, 0, -34, 94, 34, 10, 16, 2];
  if (kind === 'bed') return [type, 0, -91, 80, 40, 9, 16, 2];
  if (kind === 'bookcase') return [type, 0, 20, 20, 18, 18, 26, 2];
  return [type, 0, 0, 12, 24, 24, 22, 2];
}
