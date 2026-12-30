import type { LifeContext } from './shared';

// Scope only the owner and premises. Everything else, including the ledger,
// next object id, dishes, routes and reservations, belongs to one shared town.
// Synchronous event listeners still see the player's real camera address.
export function atVenue(c: LifeContext, owner: string, lot: string): LifeContext {
  if (c.s.activeHouseholdId === owner && c.s.activeLotId === lot) return c;
  const s = new Proxy(c.s, {
    get(target, key) {
      if (key === 'activeLotId') return lot;
      if (key === 'activeHouseholdId') return owner;
      return Reflect.get(target, key);
    },
    set(target, key, value) {
      if (key === 'activeLotId' || key === 'activeHouseholdId') return false;
      return Reflect.set(target, key, value);
    },
  });
  return { ...c, s };
}
export function premises(c: LifeContext) {
  const s = c.s,
    out: LifeContext[] = [];
  for (const [owner, shops] of Object.entries(s.journal?.arc.cafes ?? {})) {
    const h = s.households[owner];
    if (!h) continue;
    const ids = new Set(shops.map((v) => v.lot || h.homeLotId));
    for (const id of ids) if (id && s.lots[id]) out.push(atVenue(c, owner, id));
  }
  return out;
}
