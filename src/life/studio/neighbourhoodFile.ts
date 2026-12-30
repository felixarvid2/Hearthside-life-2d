import {unprinted} from '../../building/facings';
import type { ContentDB } from '../../content/types';
import type { WorldState } from '../../core/types';
import { newId } from '../../core/ids';
import { isVenueType } from '../../world/neighbourhood';
import { active, fail, ok, ref, type LifeContext } from '../shared';
import {
  captureHouse,
  districtLimit,
  type District,
  plotCount,
  position,
  type PlotSource,
  previewPlot,
} from './district';
import { byteLength, cleanPlan } from './share';
import { worldBytes } from './transfer';

interface Parcel {
  name: string;
  source: PlotSource;
}
export interface DistrictPlan {
  name: string;
  plots: (Parcel | null)[];
}
export type SettleCommand = { kind: 'settle'; layout: DistrictPlan };
const format = 'hearthside.neighbourhood';
const invalid = 'Choose a neighbourhood layout file.';
const tooBig = 'The neighbourhood exceeds 25 MB.';
const nameOk = (v: string, n: number) =>
  typeof v === 'string' &&
  !!v.trim() &&
  v.length <= n &&
  !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(v);

/** A public layout has no reference to a world. Rebuild public venues from their
 * standard plans, mint new ids, and calculate the listings in the receiving town. */
function normalize(db: ContentDB, v: DistrictPlan): DistrictPlan | null {
  if (
    !v ||
    !nameOk(v.name, 32) ||
    !Array.isArray(v.plots) ||
    v.plots.length !== plotCount ||
    !v.plots.some(Boolean)
  )
    return null;
  const plots: DistrictPlan['plots'] = [];
  for (const a of v.plots) {
    if (a === null) {
      plots.push(null);
      continue;
    }
    if (!a || !nameOk(a.name, 42) || typeof a.source !== 'object' || !a.source) return null;
    const source = a.source,
      name = a.name.trim();
    if ('venue' in source) {
      if (!isVenueType(source.venue)) return null;
      plots.push({ name, source: { venue: source.venue } });
    } else {
      const plan = cleanPlan(db, source.plan);
      if (!plan || plan.kind !== 'house' || !['sale', 'rent'].includes(source.tenure)) return null;
      plots.push({ name, source: { plan: { ...plan, name }, tenure: source.tenure } });
    }
  }
  return { name: v.name.trim(), plots };
}
export function readDistrict(db: ContentDB, text: string) {
  if (typeof text !== 'string') return fail(invalid);
  if (text.length > worldBytes || byteLength(text) > worldBytes) return fail(tooBig);
  try {
    const data = JSON.parse(text.replace(/^\uFEFF/, ''));
    const layout = data?.format === format && data.version === 1 ? normalize(db, data.layout) : null;
    return layout ? { ok: true as const, layout } : fail(invalid);
  } catch {
    return fail(invalid);
  }
}
export function previewDistrict(s: WorldState, db: ContentDB, data: DistrictPlan) {
  const layout = normalize(db, data);
  if (!layout) return fail(invalid);
  const t = { ...s, lots: { ...s.lots } };
  const d: District = { id: newId(t, 'plan'), name: layout.name, plots: Array(plotCount).fill(null) };
  for (const [i, parcel] of layout.plots.entries()) {
    if (!parcel) continue;
    const q = previewPlot(t, db, parcel.name, parcel.source);
    if (!q.ok) return fail(q.reason);
    t.lots[q.lot.id] = q.lot;
    t.nextId = q.nextId;
    d.plots[i] = q.lot.id;
  }
  position(t, d);
  return { ok: true as const, district: d, world: t };
}
export function layoutFile(s: WorldState, db: ContentDB, d: District) {
  const draft: DistrictPlan = { name: d.name, plots: [] };
  for (const id of d.plots) {
    if (!id) {
      draft.plots.push(null);
      continue;
    }
    const l = s.lots[id]!;
    if (l.kind === 'venue' && isVenueType(l.venueType))
      draft.plots.push({ name: l.name, source: { venue: l.venueType } });
    else
      draft.plots.push({
        name: l.name,
        source: { tenure: l.rent !== undefined ? 'rent' : 'sale', plan: captureHouse(l, db, l.name) },
      });
  }
  for(const entry of draft.plots)if(entry&&'plan' in entry.source){
    const p=entry.source.plan;
    p.objects=p.objects.map(unprinted);
  }
  const layout = normalize(db, draft);
  if (!layout) return fail('Build a house or a meeting place before sharing.');
  const check = previewDistrict(s, db, layout);
  if (!check.ok) return check;
  const text = JSON.stringify({ format, version: 1, layout });
  return byteLength(text) > worldBytes ? fail(tooBig) : { ok: true as const, text };
}
export function settle(c: LifeContext, a: SettleCommand) {
  const { s, db } = c,
    ds = s.journal!.districts;
  if (ds.length >= districtLimit) return fail('All neighbourhoods are in use.');
  if (!nameOk(a.layout?.name, 32)) return fail('Give the neighbourhood a name.');
  if (ds.some((d) => d.name.toLowerCase() === a.layout.name.trim().toLowerCase()))
    return fail('There is already a neighbourhood with this name.');
  const result = previewDistrict(s, db, a.layout);
  if (!result.ok) return result;
  // Commit together, only after every public building and listing is usable.
  s.lots = result.world.lots;
  s.nextId = result.world.nextId;
  ds.push(result.district);
  return ok;
}

/** A playable family edition is a normal world export with a small, optional
 * cover. Keeping the rest of the town preserves all cross-lot relationships. */
export function familyFile(s: WorldState, d: District, text: string) {
  if (!d.plots.some(Boolean)) return fail('Build a house or a meeting place before sharing.');
  const data = JSON.parse(text);
  data.world.journal.pinnedDistrict = d.id;
  data.world.settings.speed = 0;
  data.postcard = { version: 1, districtId: d.id, householdId: active(s).id };
  const file = JSON.stringify(data);
  return byteLength(file) > worldBytes ? fail(tooBig) : { ok: true as const, text: file };
}
export function readPostcard(data: {
  world: WorldState;
  postcard?: { version: number; districtId: string; householdId: string };
}) {
  const x = data.postcard,
    w = data.world;
  if (
    !x ||
    !w ||
    x.version !== 1 ||
    !ref(x.householdId) ||
    !ref(x.districtId) ||
    w.activeHouseholdId !== x.householdId ||
    w.journal?.pinnedDistrict !== x.districtId ||
    !Array.isArray(w.journal.districts)
  )
    return null;
  const d = w.journal.districts.find((a) => a?.id === x.districtId);
  const hh = w.households?.[x.householdId];
  if (
    !d ||
    !nameOk(d.name, 32) ||
    !hh ||
    typeof hh.name !== 'string' ||
    !Array.isArray(d.plots) ||
    d.plots.length !== plotCount ||
    !d.plots.every((id) => id === null || (ref(id) && w.lots?.[id]?.id === id))
  )
    return null;
  return { name: d.name, household: hh.name.slice(0, 60), count: d.plots.filter(Boolean).length };
}
