import { storyPage } from './moments';
import { careerPage } from './vocations';
import { type View, type Entry, add, book, clamp, bond, pay, log, clean } from './model';
import type { Frame } from '../../world/woodshop';
import { makePlacedObject } from '../../world/objects';
import { agenda } from '../calendar';
import { peekRel } from '../../sim/relationships';
import { fail } from '../shared';
import { isAdult } from '../../core/relations';
export { familyTemplate, settleFamily, type Place } from './familyFile';
import {
  parsePack,
  packs,
  enabled,
  installPack,
  muted,
  toggle,
  revisionList,
  restoreVersion,
  removePack,
  meets,
  reason,
  type Pack,
} from './addons';
export * from './addons';
import { inkPattern, keepDesign } from './ink';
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
  if (step === 44 || step === 15 || step === 32)
    act('motif', 'Spara motiv|Save motif', (_, value) => {
      if (!inkPattern.test(value)) return fail('Invalid pattern');
      keepDesign(h, value);
    });
  if (step === 48)
    act(
      'addons',
      muted(h) ? 'Aktivera tillägg|Enable add-ons' : 'Pausa alla tillägg|Pause all add-ons',
      () => {
        toggle(h);
      },
    );
  if (step < 44) return;
  const installed = packs(h);
  act('install', 'Lägg till|Install', (_, value) => {
    const a = parsePack(value);
    if (!a || JSON.stringify(a).length > 8192) return fail('Invalid add-on or library full.');
    if (!installPack(h, a)) return fail(installed.length >= 32 ? 'Library full.' : 'Already installed.');
    log(s, home.id, p.firstName, a.name + ' · v' + a.revision);
    if (a.type === 'ink') keepDesign(h, a.pattern);
  });
  for (const { k, a } of installed) {
    if (
      ![48, 49].includes(step) &&
      !(
        (step === 45 && ['rule', 'chair', 'furniture'].includes(a.type)) ||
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
      const versions = revisionList(h, k);
      if (versions.length > 1) {
        const earlier = parsePack(h.t['previous.' + k]);
        act('rollback.' + k, '↶ ' + a.name, () => {
          if (!earlier || !restoreVersion(h, k, earlier.revision!)) return fail('Invalid add-on');
        });
        act(
          'version.' + k,
          '↔ ' + a.name,
          (_, value) => {
            if (!restoreVersion(h, k, +value)) return fail('Invalid add-on');
          },
          {
            options: versions
              .filter((z) => z.revision !== a.revision)
              .map((z) => [String(z.revision), 'v' + z.revision]),
          },
        );
      }
      act('disable.' + k, (h.n[k] ? '○ ' : '✓ ') + a.name, () => {
        h.n[k] = +!h.n[k];
      });
      act('remove.' + k, '✕ ' + a.name, () => {
        removePack(h, k);
      });
    }
    const problem = reason(h, a);
    if (problem) {
      show('⏸ ' + a.name + ' · ' + problem);
      continue;
    }
    if (!meets(p, a)) continue;
    if ((a.type === 'chair' || a.type === 'furniture') && a.base && a.cost) {
      const def = db.objects[a.base];
      if (!def || (a.type === 'chair' && !def.slots.some((z) => z.kind === 'sit'))) {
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
          if (a.shape) {
            obj.joinery = {
              name: a.name,
              scope: a.scope === 'adult' ? 'adult' : a.scope === 'teen' ? 'teen' : 'all',
              frame: a.base as Frame,
              shape: a.shape,
            };
            obj.dyes = { body: a.shape.primary, detail: a.shape.accent };
          } else obj.dyes = { body: a.colour!, detail: '#ffd395' };
          home.inventory.push({ object: obj, storedAt: now });
          const world = book(x, 'town');
          if (!obj.joinery) world.t['piece.' + obj.id] = a.name;
          if (!obj.joinery) world.t['age.' + obj.id] = a.scope || 'all';
          log(s, home.id, p.firstName, a.name + ' → ⌂');
        },
        { cost: a.cost },
      );
    }
    if (a.type === 'ink')
      act('set.' + k, '✎ ' + a.name, () => {
        keepDesign(h, a.pattern);
      });
    if (a.moment) {
      storyPage(v, k, a);
      continue;
    }
    if (a.type === 'job' && a.career) {
      careerPage(v, k, a);
      continue;
    }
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
