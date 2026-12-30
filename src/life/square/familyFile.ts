import type { WorldState } from '../../core/types';
import type { ContentDB } from '../../content/types';
import { uiRng } from '../../core/rng';
import { familyTie } from '../../sim/relationships';
import { exportHouseholdTemplate, importHouseholdTemplate, defaultWardrobe } from '../../characters/creator';
import { normalizePerson, personToDraft, PRONOUN_PRESETS } from '../../characters/names';
import { addHousehold } from '../../core/state';
import { createPerson, applyHouseholdTies } from '../../sim/people';
import { fail, type LifeContext } from '../shared';
import { createLot } from '../../world/lots';
import { furnishNeighborHouse, furnishStarterHouse } from '../../world/starter';
import { previewPlot } from '../studio/district';
import { keepAddresses } from '../../world/city/blocks';

export type Place = { kind: 'settleFamily'; text: string; lot: string };
export type Selection = {
  members: string[];
  name: string;
  names: Map<string, [string, string]>;
  ties: boolean;
  clothes: boolean;
  preferences: boolean;
  individual: boolean;
};

export function familyTemplate(s: WorldState, selection?: Selection, db?: ContentDB) {
  const hh = s.households[s.activeHouseholdId];
  const ids = hh.memberIds.filter((id) => !selection || selection.members.includes(id));
  const members = ids.map((id, i) => {
    const p = s.people[id];
    let draft = personToDraft(p);
    draft.bio = '';
    draft.careerId = null;
    if (selection) {
      const label = selection.names.get(id);
      if (label) {
        draft.firstName = label[0].trim().slice(0, 24);
        draft.lastName = label[1].trim().slice(0, 24);
      }
      if (!selection.preferences) {
        draft.likes = [];
        draft.dislikes = [];
      }
      if (!selection.individual) {
        draft.pronouns = PRONOUN_PRESETS.they;
        draft.romance = { open: true, interestedIn: ['any'] };
      }
      if (!selection.clothes && db) draft.outfits = defaultWardrobe(db, uiRng(921 + i), { plain: true });
    }
    if (db) draft = normalizePerson(draft, db, () => {});
    // Clothing names and ids can be free text. Strip those too.
    for (const [cat, outfits] of Object.entries(draft.outfits.outfits)) {
      for (const [index, o] of outfits.entries()) {
        o.id = 'out-' + cat + '-' + index;
        o.name = cat + ' ' + (index + 1);
      }
    }
    return draft;
  });
  const ties =
    selection && !selection.ties
      ? []
      : ids
          .flatMap((id, a) =>
            ids.slice(a + 1).map((other, j) => ({ a, b: a + j + 1, tie: familyTie(s, id, other) })),
          )
          .filter((a) => a.tie !== 'none');
  return exportHouseholdTemplate({
    members,
    name: selection ? selection.name.trim().slice(0, 40) : hh.name,
    ties,
  });
}

export function vacant(s: WorldState, id: string) {
  const l = s.lots[id];
  return (
    !!l &&
    l.kind === 'residential' &&
    !l.ownerHouseholdId &&
    !l.buildSiteFor &&
    l.id !== s.activeLotId &&
    !s.journal?.square.leases.some((a) => a.previous === l.id || a.lot === l.id) &&
    !Object.values(s.households).some((h) => h.homeLotId === id)
  );
}

export function settleFamily(c: LifeContext, a: Place) {
  const { s, db } = c;
  if (typeof a.text !== 'string' || a.text.length > 500000 || typeof a.lot !== 'string')
    return fail('Choose a household file.');
  const incoming = importHouseholdTemplate(a.text, db);
  if (!incoming.ok) return fail(incoming.error);
  if (incoming.issues.length) return fail(incoming.issues.join(' '));
  const d = incoming.draft;
  let lot = s.lots[a.lot];
  if (!vacant(s, a.lot)) {
    if (Object.keys(s.lots).length >= 256) return fail('Choose an empty residential lot.');
    const name = d.name.slice(0, 36);
    const address = 'Hearthside · ' + (100 + Object.keys(s.lots).length);
    const t = { ...s, lots: { ...s.lots } };
    if (a.lot === 'new.house' || a.lot === 'new.cottage') {
      lot = createLot(t, {
        name,
        address,
        width: 24,
        depth: 24,
        kind: 'residential',
        landValue: 300000,
        entry: { x: 12, z: 23, level: 0 },
      });
      if (a.lot === 'new.house') furnishStarterHouse(t, db, lot.id);
      else furnishNeighborHouse(t, db, lot.id);
      lot.built = true;
      s.nextId = t.nextId;
    } else {
      const plan = s.journal?.designs.find((d) => a.lot === 'plan.' + d.id && d.kind === 'house');
      if (!plan) return fail('Choose an empty residential lot.');
      const result = previewPlot(t, db, name, { plan, tenure: 'sale' });
      if (!result.ok) return result;
      lot = result.lot;
      lot.address = address;
      s.nextId = result.nextId;
    }
    s.lots[lot.id] = lot;
    keepAddresses(s);
  }
  const hh = addHousehold(s, d.name, 1200000, lot.id, false);
  lot.ownerHouseholdId = hh.id;
  delete lot.price;
  delete lot.rent;
  for (const o of Object.values(lot.objects)) if (!o.ownerHouseholdId) o.ownerHouseholdId = hh.id;
  for (const m of d.members) {
    const p = createPerson(s, db, { ...m, bio: '', careerId: null }, hh.id, {
      kind: 'offlot',
      place: 'home',
      lotId: lot.id,
      since: s.clock.minutes,
      until: null,
    });
    c.events.emit({ type: 'person.added', personId: p.id });
  }
  applyHouseholdTies(s, hh.memberIds, d.ties);
  return { ok: true as const };
}
