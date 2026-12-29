import type { Rot } from '../core/types';
export type Module = { part: 'bench' | 'corner' | 'chair' | 'table' | 'round'; x: number; z: number; r: Rot };
export const tools = ['bench', 'corner', 'chair', 'table', 'round'] as const;
export const isSeat = (m: Module) => !['table', 'round'].includes(m.part);
export const cellsOf = (m: Module) => {
  const cells = [{ x: m.x, z: m.z }];
  if (m.part === 'table') cells.push({ x: m.x + 1 - (m.r % 2), z: m.z + (m.r % 2) });
  if (m.part === 'round')
    cells.push({ x: m.x + 1, z: m.z }, { x: m.x, z: m.z + 1 }, { x: m.x + 1, z: m.z + 1 });
  return cells;
};
export const occupant = (a: Module[], x: number, z: number) =>
  a.find((m) => cellsOf(m).some((q) => q.x === x && q.z === z));
export const tileId = (x: number, z: number) => z * 6 + x;
export function validShape(a: Module[]) {
  if (!Array.isArray(a) || !a.length || a.length > 20) return false;
  const cells = new Set<number>();
  for (const m of a) {
    if (
      !m ||
      !tools.includes(m.part) ||
      ![0, 1, 2, 3].includes(m.r) ||
      !Number.isInteger(m.x) ||
      !Number.isInteger(m.z)
    )
      return false;
    for (const { x, z } of cellsOf(m)) {
      const id = tileId(x, z);
      if (x < 0 || x >= 6 || z < 0 || z >= 6 || cells.has(id)) return false;
      cells.add(id);
    }
  }
  return true;
}
export function linked(a: Module[]) {
  if (!validShape(a) || !a.some(isSeat) || !a.some((m) => !isSeat(m))) return false;
  const cells = a.flatMap(cellsOf),
    group = new Set([cells[0]]);
  for (const t of group)
    for (const q of cells) if (Math.abs(t.x - q.x) + Math.abs(t.z - q.z) === 1) group.add(q);
  return group.size === cells.length;
}
export const copyLayout = (a: Module[]) => a.map(({ part, x, z, r }) => ({ part, x, z, r }));
export function nook(variant = 0): Module[] {
  const a: Module[] = [
    { part: 'table', x: 2, z: 2, r: 0 },
    { part: 'bench', x: 2, z: 1, r: 0 },
    { part: 'bench', x: 3, z: 1, r: 0 },
  ];
  if (variant !== 1) a.push({ part: 'corner', x: 1, z: 1, r: 0 }, { part: 'bench', x: 1, z: 2, r: 1 });
  if (variant === 2) a.push({ part: 'corner', x: 4, z: 1, r: 3 }, { part: 'bench', x: 4, z: 2, r: 3 });
  if (variant === 0) a.push({ part: 'chair', x: 3, z: 3, r: 2 });
  return a;
}
export const partCost = (a: Module[]) =>
  a.reduce((n, m) => n + { table: 40, round: 52, bench: 12, corner: 18, chair: 15 }[m.part], 0);
