import { type View, type Entry, add, book, clamp, bond, pay, log, clean } from './model';
import { fail } from '../shared';
import { isAdult } from '../../core/relations';
import { addHousehold } from '../../core/state';
import { createPerson, applyHouseholdTies } from '../../sim/people';
import { importHouseholdTemplate, exportHouseholdTemplate } from '../../characters/creator';
import { personToDraft } from '../../characters/names';
import { familyTie } from '../../sim/relationships';
import type { WorldState } from '../../core/types';
import type { LifeContext } from '../shared';
export type Place = { kind: 'settleFamily'; text: string; lot: string };
export function familyTemplate(s: WorldState) {
  const hh = s.households[s.activeHouseholdId],
    members = hh.memberIds.map((id) => ({ ...personToDraft(s.people[id]), bio: '', careerId: null }));
  const ties = hh.memberIds
    .flatMap((id, a) =>
      hh.memberIds.slice(a + 1).map((other, j) => ({ a, b: a + j + 1, tie: familyTie(s, id, other) })),
    )
    .filter((a) => a.tie !== 'none');
  return exportHouseholdTemplate({ members, name: hh.name, ties });
}
export function settleFamily(c: LifeContext, a: Place) {
  const { s } = c,
    lot = s.lots[a.lot];
  if (
    !lot ||
    s.journal?.square.leases.some((a) => a.previous === lot.id) ||
    lot.kind !== 'residential' ||
    lot.ownerHouseholdId ||
    lot.buildSiteFor ||
    lot.id === s.activeLotId ||
    Object.values(s.households).some((h) => h.homeLotId === lot.id) ||
    a.text.length > 500000
  )
    return fail('Choose an empty residential lot.');
  const incoming = importHouseholdTemplate(a.text, c.db);
  if (!incoming.ok) return fail(incoming.error);
  if (incoming.issues.length) return fail(incoming.issues.join(' '));
  const d = incoming.draft,
    hh = addHousehold(s, d.name, 1200000, lot.id, false);
  lot.ownerHouseholdId = hh.id;
  for (const m of d.members) {
    const p = createPerson(s, c.db, { ...m, careerId: null }, hh.id, {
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
export const kinds = ['job', 'social', 'wish', 'rule', 'ink'];
export const inkPattern = /^[01]{64}$/;
export type Pack = {
  format: 'hearthside-addon';
  version: 1;
  type: string;
  name: string;
  author: string;
  tag: string;
  level: number;
  pattern: string;
};
export function parsePack(text: string): Pack | undefined {
  try {
    const obj = JSON.parse(text);
    if (
      obj?.format !== 'hearthside-addon' ||
      obj.version !== 1 ||
      !kinds.includes(obj.type) ||
      !clean(obj.name, 36) ||
      !obj.name.trim() ||
      !clean(obj.author, 32) ||
      !clean(obj.tag, 32) ||
      ![0, 1, 2, 3].includes(obj.level) ||
      (obj.type === 'ink' && (!clean(obj.pattern) || !inkPattern.test(obj.pattern)))
    )
      return;
    return {
      format: 'hearthside-addon',
      version: 1,
      type: obj.type,
      name: obj.name,
      author: obj.author,
      tag: obj.tag,
      level: obj.level,
      pattern: obj.type === 'ink' ? obj.pattern : '',
    };
  } catch {
    return;
  }
}
export const packs = (b: Entry) =>
  Object.entries(b.t)
    .filter(([k]) => /^pack\d+$/.test(k))
    .flatMap(([k, v]) => {
      const a = parsePack(v);
      return a ? [{ k, a }] : [];
    });
export function studioPage(v: View) {
  const {
    step,
    s,
    x,
    p,
    home,
    h,
    u,
    day,
    show,
    act,
    work,
    link,
    people,
    others,
    local,
    db,
    adult,
    train,
    lot,
    family,
    now,
  } = v;
  if (step === 42) link('transfer', 'Säkerhetskopia|Backup');
  if (step === 43 || step === 49) {
    link('library', 'Ritningar|Blueprints');
    link('share', 'Dela ett hus|Share a house');
  }
  if (step === 44 || step === 15)
    act('motif', 'Spara motiv|Save motif', (_, value) => {
      if (!inkPattern.test(value)) return fail('Invalid pattern');
      h.t.motif = value;
    });
  if (step === 48)
    act(
      'addons',
      h.n.pause ? 'Aktivera tillägg|Enable add-ons' : 'Pausa alla tillägg|Pause all add-ons',
      () => {
        h.n.pause = +!h.n.pause;
      },
    );
  if (step < 44) return;
  const installed = packs(h);
  act('install', 'Lägg till|Install', (_, value) => {
    const a = parsePack(value);
    if (!a || JSON.stringify(a).length > 320 || value.length > 320 || installed.length >= 32)
      return fail('Invalid add-on or library full.');
    if (installed.some((b) => b.a.type === a.type && b.a.name === a.name)) return fail('Already installed.');
    const k = 'pack' + add(h, 'serial');
    h.t[k] = JSON.stringify(a);
    if (a.type === 'ink') h.t.motif = a.pattern;
  });
  for (const { k, a } of installed) {
    if (
      ![48, 49].includes(step) &&
      !(
        (step === 46 && a.type === 'job') ||
        (step === 47 && ['social', 'wish'].includes(a.type)) ||
        (step === 44 && a.type === 'ink')
      )
    )
      continue;
    const id = 'score.' + k;
    if (step === 48) {
      act('disable.' + k, (h.n[k] ? '○ ' : '✓ ') + a.name, () => {
        h.n[k] = +!h.n[k];
      });
      act('remove.' + k, '✕ ' + a.name, () => {
        delete h.t[k];
        delete h.n[k];
      });
    }
    if (h.n.pause || h.n[k]) continue;
    if (a.type === 'ink')
      act('set.' + k, '✎ ' + a.name, () => {
        h.t.motif = a.pattern;
      });
    if (a.type === 'job' && (adult || p.lifeStage === 'teen')) {
      const xp = (u.n.experience || 0) + (u.n[id] || 0);
      work(
        k,
        a.name + ' · ★ ' + (u.n[id] || 0),
        36,
        (c) => {
          pay(c, home.id, 15 + Math.min(50, xp) * 2, 'Contract');
          train(id);
          add(u, 'experience');
        },
        { minutes: 90, why: xp < a.level ? '★ ' + a.level : '' },
      );
    }
    if (a.type === 'social' && local.length > 1)
      for (const q of local.filter((a) => a !== p))
        work(
          k + '.' + q.id,
          a.name + ' · ' + q.firstName,
          88,
          () => {
            bond(s, p, q, a.level + 2);
            train(id);
          },
          { group: [q] },
        );
    if (a.type === 'wish' && u.n[id] !== day + 1)
      work(k, a.name, 41, () => {
        p.needs.fun = clamp(p.needs.fun + 5 + 5 * a.level);
        u.n[id] = day + 1;
      });
    if (a.type === 'rule') show(a.name + ' · ⚡ +' + (1 + a.level));
  }
}
