import { Chess, validateFen } from 'chess.js';
import { makePlacedObject } from '../world/objects';
import { validatePlacement } from '../world/placement';
import type { LifeContext } from './shared';
import type { Lot } from '../core/types';
import { routeTo } from './studio/storeys';
import { hashString } from '../sim/context';

export interface Meeting {
  lot: string;
  people: string[];
  next: number;
  moves: number;
  day: number;
  fen?: string;
  lastMove?: string;
}
export function boardPosition(fen: unknown) {
  if (typeof fen !== 'string' || fen.length > 110 || !validateFen(fen).ok) return undefined;
  return fen;
}

// A real legal move, not a random sprite. Both players keep the same board when
// they change venue. Use the existing save seed, without consuming gameplay RNG.
export function movePiece(m: Meeting) {
  const game = new Chess(boardPosition(m.fen));
  if (game.isGameOver()) return;
  const options = game.moves({ verbose: true });
  const score = (n: (typeof options)[number]) =>
    (n.san.endsWith('#') ? 100 : 0) +
    (n.isCapture() ? 5 : 0) +
    (n.isKingsideCastle() ? 3 : 0) +
    (/[c-f][3-6]/.test(n.to) ? 2 : 0) +
    (hashString(m.people.join() + m.day + ':' + m.moves + n.san) % 300) / 100;
  const best = options.reduce((a, b) => (score(a) >= score(b) ? a : b));
  game.move(best);
  m.fen = game.fen();
  m.lastMove = best.san;
  m.moves++;
}

export interface Build {
  type: number;
  step: number;
  next: number;
  object?: string;
}
export function furnish(c: LifeContext, lot: Lot, b: Build) {
  if (b.object) return true;
  const defId = ['planter-raised', 'bench-garden', 'playground-slide'][b.type],
    def = c.db.objects[defId];
  if (!def) return false;
  const points = [];
  for (let z = 0; z < lot.depth; z++)
    for (let x = 0; x < lot.width; x++) {
      const distance = Math.abs(x - lot.entry.x) + Math.abs(z - lot.entry.z);
      if (distance < 3 || lot.floors['0:' + x + ':' + z]) continue;
      points.push({ x, z, distance });
    }
  points.sort((a, b) => a.distance - b.distance);
  for (const { x, z } of points)
    for (const rot of [0, 1, 2, 3] as const) {
      const req = { x, z, rot, level: 0, defId };
      const check = validatePlacement(c.s, c.db, lot.id, req);
      if (
        !check.ok ||
        check.warnings.length ||
        check.tiles.some(
          (t) => lot.floors['0:' + t.x + ':' + t.z] || (t.x === lot.entry.x && t.z === lot.entry.z),
        )
      )
        continue;
      if (!routeTo(lot, c.db, req)) continue;
      const item = makePlacedObject(c.s, def, req, {
        ownerHouseholdId: lot.ownerHouseholdId,
        purchasePrice: 0,
      });
      lot.objects[item.id] = item;
      b.object = item.id;
      c.events.emit({ type: 'lot.changed', lotId: lot.id, what: 'objects' });
      return true;
    }
  return false;
}
