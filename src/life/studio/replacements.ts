import type { ContentDB, ObjectDef } from '../../content/types';
import { defaultFinishes } from '../../world/objects';
import { readDesign, designBytes } from './share';
import type { Blueprint } from './model';

import { requirements } from './share';
type Need = ReturnType<typeof requirements>[number];
export type Replacements = { id: string; count: number; chosen: string; choices: string[] };
export type Recovery = { plan: Blueprint; missing: string[]; alternatives: Replacements[] };
function score(d: ObjectDef, need: Need | undefined, id: string) {
  if (d.status !== 'ready') return 0;
  if (need) {
    if (
      need.w !== d.footprint.w ||
      need.d !== d.footprint.d ||
      need.layer !== d.layer ||
      need.wall !== !!d.needsWall ||
      need.solid !== d.blocksMovement ||
      need.stair !== (d.stair?.kind || '')
    )
      return 0;
    if (need.group !== d.category && need.kind !== d.subcategory) return 0;
    const actions = Array.isArray(need.actions) ? need.actions.slice(0, 12) : [];
    let n = 1 + Number(need.group === d.category) * 8 + Number(need.kind === d.subcategory) * 12;
    n += Number(need.slots === d.slots.length) * 3;
    for (const a of actions) if (d.interactions.includes(a)) n += 8;
    return n;
  }
  const old = id.toLowerCase();
  const labels = [d.category, d.subcategory ?? ''].filter((v) => v && old.includes(v));
  if (labels.length) return labels.length * 5 + (d.subcategory && old.includes(d.subcategory) ? 6 : 0);
  const keywords = d.id.split('-').filter((k) => k.length > 2 && old.includes(k)).length;
  if (keywords) return keywords * 4;
  if (/chair|stool|seat/.test(old) && d.id === 'chair-dining-oak') return 2;
  return d.id === 'plant-potted' ? 1 : 0;
}

export function recoverPlan(
  db: ContentDB,
  text: string,
  chosen: Record<string, string> = {},
): Recovery | undefined {
  if (typeof text !== 'string' || text.length > designBytes) return;
  const first = readDesign(db, text);
  if (first.ok) return { plan: first.plan, missing: [], alternatives: [] };
  try {
    const source = JSON.parse(text);
    if (
      source?.format !== 'hearthside.design' ||
      source.version !== 1 ||
      !Array.isArray(source?.plan?.objects) ||
      source.plan.objects.length > 600
    )
      return;
    const needs = new Map<string, Need>();
    if (Array.isArray(source.requirements))
      for (const n of source.requirements.slice(0, 600)) if (typeof n?.id === 'string') needs.set(n.id, n);
    const picks = new Map<string, Replacements>();
    for (const o of source.plan.objects) {
      const id = o?.defId;
      if (typeof id !== 'string' || !/^[a-zA-Z0-9._-]{1,100}$/.test(id)) return;
      if (db.objects[id]?.status === 'ready') continue;
      let info = picks.get(id);
      if (!info) {
        const choices = Object.values(db.objects)
          .map((d) => ({ d, n: score(d, needs.get(id), id) }))
          .filter((v) => v.n > 0)
          .sort((a, b) => b.n - a.n || a.d.price - b.d.price || a.d.id.localeCompare(b.d.id))
          .map((v) => v.d.id);
        if (!choices.length) return;
        const preferred = Object.prototype.hasOwnProperty.call(chosen, id) ? chosen[id] : choices[0];
        if (!choices.includes(preferred)) return;
        info = { id, count: 0, chosen: preferred, choices };
        picks.set(id, info);
      }
      info.count++;
      o.defId = info.chosen;
      o.finishes = defaultFinishes(db.objects[info.chosen]);
      delete o.joinery;
      delete o.facings;
      delete o.trim;
      delete o.dyes;
    }
    if (!picks.size) return;
    const checked = readDesign(db, JSON.stringify(source));
    if (!checked.ok) return;
    const alternatives = [...picks.values()];
    return {
      plan: checked.plan,
      missing: alternatives.map((r) => r.count + ' × ' + r.id + ' → ' + db.objects[r.chosen].name),
      alternatives,
    };
  } catch {
    return;
  }
}
