import { type View, type Entry, add, book, clamp, bond, pay, log, clean } from './model';
import { makePlacedObject } from '../../world/objects';
import { agenda } from '../calendar';
import { peekRel } from '../../sim/relationships';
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
export const bases = [
  'chair-dining-oak',
  'chair-dining-cushion',
  'armchair-lounge',
  'sofa-tweed',
  'bench-garden',
];
export const kinds = ['chair', 'job', 'social', 'wish', 'rule', 'ink'];
import {inkPattern,keepDesign} from './ink'
export { inkPattern }
export type Pack = {
  format: 'hearthside-addon';
  version: 1;
  type: string;
  name: string;
  author: string;
  tag: string;
  level: number;
  pattern: string;
  revision?: number;
  dependency?: string;
  license?: string;
  scope?: string;
  days?: string;
  hour?: number;
  base?: string;
  colour?: string;
  branch?: string;
  answer?: string;
  cost?: number;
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
      (obj.revision !== undefined &&
        (!Number.isInteger(obj.revision) || obj.revision < 1 || obj.revision > 999)) ||
      (obj.license !== undefined && !['use', 'remix', 'credit'].includes(obj.license)) ||
      (obj.dependency !== undefined && (!clean(obj.dependency, 36) || obj.dependency === obj.name)) ||
      (obj.scope !== undefined && !['all', 'teen', 'adult', 'friend'].includes(obj.scope)) ||
      (obj.days !== undefined && !/^[0-6]{0,7}$/.test(obj.days)) ||
      (obj.hour !== undefined && (!Number.isInteger(obj.hour) || obj.hour < 6 || obj.hour > 20)) ||
      (obj.branch !== undefined && !clean(obj.branch, 28)) ||
      (obj.answer !== undefined && !clean(obj.answer, 36)) ||
      (obj.type === 'chair' &&
        (!bases.includes(obj.base) ||
          !/^#[0-9a-f]{6}$/i.test(obj.colour) ||
          !Number.isInteger(obj.cost) ||
          obj.cost < 40 ||
          obj.cost > 2000)) ||
      (obj.type === 'ink' && (!clean(obj.pattern,1024) || !inkPattern.test(obj.pattern)))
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
      revision: obj.revision ?? 1,
      license: obj.license ?? 'use',
      dependency: obj.dependency || '',
      scope: obj.scope || 'all',
      ...(obj.type === 'job' ? { days: obj.days || '', hour: obj.hour ?? 9, branch: obj.branch || '★' } : {}),
      ...(obj.type === 'chair' ? { base: obj.base, colour: obj.colour, cost: obj.cost } : {}),
      ...(obj.type === 'social' ? { answer: obj.answer || '✓' } : {}),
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
export function enabled(b: Entry, name: string, seen: string[] = []): boolean {
  if (b.n.pause || seen.includes(name)) return false;
  const found = packs(b).find((o) => o.a.name === name);
  return !!found && !b.n[found.k] && (!found.a.dependency || enabled(b, found.a.dependency, [...seen, name]));
}
export function studioPage(v: View, end = false, startedAt?: number) {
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
  if (step === 44 || step === 15||step===32)
    act('motif', 'Spara motiv|Save motif', (_, value) => {
      if (!inkPattern.test(value)) return fail('Invalid pattern');
      keepDesign(h,value);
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
    if (!a || JSON.stringify(a).length > 2048 || value.length > 2048)
      return fail('Invalid add-on or library full.');
    const old = installed.find((b) => b.a.name === a.name);
    if (old) {
      if (old.a.author !== a.author || a.type !== old.a.type || (old.a.revision || 1) >= (a.revision || 1))
        return fail('Already installed.');
      h.t['previous.' + old.k] = h.t[old.k];
      h.t[old.k] = JSON.stringify(a);
      log(s, home.id, p.firstName, a.name + ' · v' + a.revision);
      return;
    }
    if (installed.length >= 32) return fail('Library full.');
    const k = 'pack' + add(h, 'serial');
    h.t[k] = JSON.stringify(a);
    if (a.type === 'ink') keepDesign(h,a.pattern);
  });
  for (const { k, a } of installed) {
    if (
      ![48, 49].includes(step) &&
      !(
        (step === 45 && ['rule', 'chair'].includes(a.type)) ||
        (step === 46 && a.type === 'job') ||
        (step === 47 && ['social', 'wish'].includes(a.type)) ||
        (step === 44 && a.type === 'ink')
      )
    )
      continue;
    const id = 'score.' + k;
    if (step === 48) {
      show(
        a.name +
          ' · v' +
          a.revision +
          ' · ' +
          a.license +
          (a.dependency ? ' → ' + a.dependency + (enabled(h, a.dependency) ? ' ✓' : ' ⚠') : ''),
      );
      if (h.t['previous.' + k])
        act('rollback.' + k, '↶ ' + a.name, () => {
          const prev = h.t['previous.' + k];
          if (!parsePack(prev)) return fail('Invalid add-on');
          h.t['previous.' + k] = h.t[k];
          h.t[k] = prev;
        });
      act('disable.' + k, (h.n[k] ? '○ ' : '✓ ') + a.name, () => {
        h.n[k] = +!h.n[k];
      });
      act('remove.' + k, '✕ ' + a.name, () => {
        delete h.t[k];
        delete h.t['previous.' + k];
        delete h.n[k];
      });
    }
    if (!enabled(h, a.name)) {
      if (step !== 48) show('⏸ ' + a.name + ' · ' + (a.dependency || '28.9'));
      continue;
    }
    if (
      (a.scope === 'adult' && !adult) ||
      (a.scope === 'teen' && !adult && p.lifeStage !== 'teen') ||
      ['baby', 'toddler'].includes(p.lifeStage)
    )
      continue;
    if (a.type === 'chair' && a.base && a.cost) {
      const def = db.objects[a.base];
      if (!def || !def.slots.some((z) => z.kind === 'sit')) {
        show('⚠ ' + a.base);
        continue;
      }
      show(
        a.name +
          ' · ' +
          def.footprint.w +
          ' × ' +
          def.footprint.d +
          ' · ' +
          def.slots.filter((z) => z.kind === 'sit').length +
          ' 🪑 · ' +
          a.scope,
      );
      act(
        'craft.' + k,
        '🪑 ' + a.name,
        (c) => {
          const obj = makePlacedObject(
            s,
            def,
            { x: 0, z: 0, level: 0, rot: 0 },
            { ownerHouseholdId: home.id, purchasePrice: a.cost! * 100 },
          );
          obj.dyes = { body: a.colour!, detail: '#ffd395' };
          home.inventory.push({ object: obj, storedAt: now });
          const world = book(x, 'town');
          world.t['piece.' + obj.id] = a.name;
          world.t['age.' + obj.id] = a.scope || 'all';
          log(s, home.id, p.firstName, a.name + ' → ⌂');
        },
        { cost: a.cost },
      );
    }
    if (a.type === 'ink')
      act('set.' + k, '✎ ' + a.name, () => {
        keepDesign(h,a.pattern);
      });
    if (a.type === 'job' && (adult || p.lifeStage === 'teen')) {
      const xp = (u.n.experience || 0) + (u.n[id] || 0);
      const full = !!a.days;
      const shiftDay = startedAt === undefined ? day : Math.floor(startedAt / 1440);
      const start = shiftDay * 1440 + (a.hour ?? 9) * 60;
      if (full && !adult) continue;
      const busy =
        full &&
        [...agenda(s, db, shiftDay), ...agenda(s, db, shiftDay + 1)].some(
          (q) =>
            ['shift', 'school', 'outing', 'club', 'return'].includes(q.kind) &&
            q.people.includes(p.id) &&
            q.start < start + 480 &&
            (q.end || q.start + 30) > start,
        );
      const advanced = u.t['branch.' + k];
      if (u.n[id] >= 2 && !advanced)
        act(
          'branch.' + k,
          a.name + ' ★',
          (_, id) => {
            u.t['branch.' + k] = id;
          },
          {
            options: [
              ['lead', a.branch || '★'],
              ['craft', 'Specialist'],
            ],
          },
        );
      if (full)
        show(
          a.name +
            ' · ' +
            [...a.days!].map((z) => Number(z) + 1).join('/') +
            ' · ' +
            String(a.hour).padStart(2, '0') +
            ':00',
        );
      work(
        k,
        a.name + ' · ★ ' + (u.n[id] || 0),
        36,
        (c) => {
          pay(
            c,
            home.id,
            (full ? 80 : 15) + Math.min(50, xp) * 2 + (advanced === 'lead' ? 30 : 0),
            'Contract',
          );
          if (full) u.n['worked.' + k] = 1 + shiftDay;
          if (advanced === 'craft') add(u, 'experience');
          train(id);
          add(u, 'experience');
        },
        {
          minutes: full ? 450 : 90,
          why:
            xp < a.level
              ? '★ ' + a.level
              : full &&
                  (!a.days!.includes(String(shiftDay % 7)) ||
                    u.n['worked.' + k] === shiftDay + 1 ||
                    (!end && (busy || now < start || now > start + 30)))
                ? '⏳'
                : '',
        },
      );
    }
    if (a.type === 'social' && local.length > 1)
      for (const q of local.filter(
        (q) =>
          q !== p &&
          q.lifeStage !== 'toddler' &&
          (a.scope !== 'adult' || isAdult(q)) &&
          (a.scope !== 'friend' || peekRel(s, p.id, q.id).friendship >= 20) &&
          (a.scope !== 'teen' || isAdult(q) || q.lifeStage === 'teen'),
      ))
        work(
          k + '.' + q.id,
          a.name + ' · ' + q.firstName,
          88,
          (_, reply) => {
            if (reply === 'no') {
              log(s, home.id, q.firstName, '✕ ' + a.name);
              return;
            }
            bond(s, p, q, a.level + 2);
            train(id);
          },
          {
            group: [q],
            options: [
              ['yes', a.answer || '✓'],
              ['no', 'Nej|No'],
            ],
          },
        );
    if (a.type === 'wish' && u.n[id] !== day + 1)
      work(k, a.name, 41, () => {
        p.needs.fun = clamp(p.needs.fun + 5 + 5 * a.level);
        u.n[id] = day + 1;
      });
    if (a.type === 'rule') show(a.name + ' · ⚡ +' + (1 + a.level));
  }
}
