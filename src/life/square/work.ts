import { traces, beginInquiry, testimony } from './testimony';
import {companion} from '../../sim/animals/body'
import { booked, ward, release } from './cases';
import { condition, triage, tests, diagnoses, discharged } from './medicine';
import { referred } from './profession';
import { isAdult } from '../../core/relations';
import { newId } from '../../core/ids';
import { addMemory } from '../../sim/relationships';
import { task, type Job } from '../chapter';
import { type View, type Option, type Entry, add, book, bond, pay, clamp, log } from './model';
import { shiftOn } from '../../sim/careers';
import { peekRel } from '../../sim/relationships';
import { year } from '../year';
import { fail } from '../shared';
import type { LifeContext } from '../shared';
import type { Person } from '../../core/types';
export const slots = [
  [6, 0, 2, 4],
  [12, 1, 3],
  [17, 0, 2, 4],
  [18, 5, 6],
];
export function shiftStart(c: LifeContext, p: Person, b: Entry, j: number, day: number) {
  if (
    !slots[j].slice(1).includes(day % 7) ||
    !b.t['job' + j] ||
    b.n['leave' + j] ||
    p.householdId !== c.s.activeHouseholdId
  )
    return;
  const primary = shiftOn(c.db, p, day),
    start = day * 1440 + slots[j][0] * 60;
  if (primary && primary.start < start + 180 && primary.end > start) return;
  const r = task(c, [p], 'shift.extra', 17, 175, undefined, b.t['job' + j], j, 'work');
  if (!r.ok) log(c.s, p.householdId, p.firstName, '⚠ ' + b.t['job' + j]);
}
export function shiftFinished(c: LifeContext, job: Job) {
  const p = c.s.people[job.who[0]],
    b = c.s.journal?.square.books[p?.id];
  if (!p || !b || !slots[job.n] || b.t['job' + job.n] !== job.id) return;
  b.n['attended' + job.n] = 1 + Math.floor(job.at / 1440);
}
export function wage(c: LifeContext, p: Person, b: Entry, j: number, day: number) {
  const job = c.db.careers[b.t['job' + j]],
    start = slots[j][0] * 60;
  if (!job || !slots[j].slice(1).includes(day % 7)) return;
  const shift = shiftOn(c.db, p, day);
  if (shift && shift.start < day * 1440 + start + 180 && shift.end > day * 1440 + start) return;
  const level = job.levels[Math.min(job.levels.length - 1, Math.floor((b.n['xp' + j] || 0) / 4))];
  const off = b.n['leave' + j],
    contact = b.t.contact;
  const score =
    p.needs.energy +
    p.needs.fun +
    (b.n.recovery > c.s.clock.minutes ? -20 : 0) +
    (contact ? peekRel(c.s, p.id, contact).friendship / 3 : 0) +
    (b.t.perk === 'flex' ? 25 : 0);
  if (off) b.n['leave' + j] = 0;
  else if (score < 40 || (b.n['attended' + j] !== day + 1 && p.householdId === c.s.activeHouseholdId)) {
    if (add(b, 'warn' + j) >= 3) {
      delete b.t['job' + j];
      b.n['warn' + j] = 0;
    }
    return;
  } else {
    if (b.n['warn' + j] > 0 && score >= 130) add(b, 'warn' + j, -1);
    add(b, 'xp' + j);
    add(b, 'experience');
    add(b, 'credit');
    if (b.n['xp' + j] % 3 === 0) add(b, 'vacation');
    p.needs.energy = clamp(p.needs.energy - 9);
    if (job.skills[0]) c.sim.practice(p, job.skills[0], b.t.path === 'craft' ? 26 : 12);
  }
  pay(
    c,
    p.householdId,
    Math.round(
      ((level.hourlyWage * 3) / 100) * (b.t.perk === 'pay' ? 1.2 : 1) * (b.t.path === 'lead' ? 1.15 : 1),
    ),
    job.name,
  );
}
export function workPage(v: View) {
  const { step, s, x, p, home, h, u, day, show, act, work, link, people, others, local, db, adult, train } =
    v;
  const { n, t } = u;
  if (step <= 11) {
    link('calendar', 'Veckokalender|Weekly calendar');
    show('★ ' + (n.experience || 0) + ' · ✦ ' + (n.credit || 0) + ' · ☀ ' + (n.vacation || 0));
    if (!adult && p.lifeStage !== 'teen') {
      show('Från tonåren|Teens and older');
      return;
    }
    for (const [j, [hour, ...days]] of slots.entries()) {
      const id = 'job' + j,
        job = db.careers[t[id]],
        label =
          String(hour).padStart(2, '0') +
          ':00–' +
          String(hour + 3).padStart(2, '0') +
          ':00 · ' +
          days.map((d) => d + 1).join('/');
      const busy = days.some((d) => {
        const a = shiftOn(db, p, d);
        return a && a.start < d * 1440 + (hour + 3) * 60 && a.end > d * 1440 + hour * 60;
      });
      if (job) {
        show(
          job.name +
            ' · ' +
            label +
            ' · ' +
            job.levels[Math.min(job.levels.length - 1, Math.floor((n['xp' + j] || 0) / 4))].title +
            ' · ⚠ ' +
            (n['warn' + j] || 0) +
            '/3' +
            (n['leave' + j] ? ' ☀' : ''),
        );
        if (
          n.vacation &&
          !n['leave' + j] &&
          !(
            slots[j].slice(1).includes(day % 7) &&
            v.now % 1440 >= hour * 60 &&
            v.now % 1440 < (hour + 3) * 60
          )
        )
          act('off' + j, '☀ ' + job.name, () => {
            add(u, 'vacation', -1);
            n['leave' + j] = 1;
          });
        act('quit' + j, '✕ ' + job.name, () => {
          delete t[id];
          n['leave' + j] = 0;
          n['warn' + j] = 0;
          n['xp' + j] = 0;
        });
        const alternatives = slots
          .map(
            (a, i) =>
              [
                String(i),
                String(a[0]).padStart(2, '0') +
                  ':00 · ' +
                  a
                    .slice(1)
                    .map((d) => d + 1)
                    .join('/'),
              ] as Option,
          )
          .filter(
            ([a]) =>
              !t['job' + a] &&
              (adult || slots[+a][0] >= 17) &&
              !slots[+a].slice(1).some((d) => {
                const z = shiftOn(db, p, d),
                  start = 1440 * d + 60 * slots[+a][0];
                return z && z.start < start + 180 && z.end > start;
              }),
          );
        if (alternatives.length)
          act(
            'swap' + j,
            '⇄ ' + job.name,
            (_, k) => {
              if (s.journal!.chapters.jobs.some((a) => a.key === 'shift.extra' && a.who.includes(p.id)))
                return fail('Finish your shift first.');
              t['job' + k] = t[id];
              delete t[id];
              for (const key of ['xp', 'warn', 'leave']) {
                n[key + k] = n[key + j] || 0;
                delete n[key + j];
              }
            },
            { options: alternatives },
          );
      } else if (step === 10 && busy) show('⚠ ' + label);
      else if (step === 10 && (adult || hour >= 17)) {
        const pool = Object.values(db.careers).filter(
          (a) => !a.freelance && (adult || a.partTime) && a.levels.length,
        );
        const options = pool.filter(
          (a, i) =>
            ((day + i) % 3 === 0 || pool.length < 5) &&
            p.career?.careerId !== a.id &&
            !slots.some((_, k) => t['job' + k] === a.id),
        );
        act(
          'apply' + j,
          label,
          (_, val) => {
            const a = db.careers[val],
              need = a.skills[0];
            if (need && (p.skills[need]?.level || 0) + (n.experience || 0) < (j === 3 ? 2 : 0))
              return fail('2 ★ · ' + need);
            t[id] = val;
          },
          { options: options.map((a) => [a.id, a.name + ' · $' + (a.levels[0].hourlyWage * 3) / 100]) },
        );
      }
    }
    if (step === 11) {
      act(
        'contact',
        'Mentor',
        (_, id) => {
          t.contact = id;
        },
        { options: people(others) },
      );
      if (t.contact) show(s.people[t.contact]?.firstName || '–');
      if (n.credit >= 2 && !t.perk)
        act(
          'perk',
          'Förmån · 2 ✦|Benefit · 2 ✦',
          (_, id) => {
            t.perk = id;
            add(u, 'credit', -2);
          },
          {
            options: [
              ['flex', '+25 ⚡'],
              ['pay', '+20% $'],
            ],
          },
        );
      if (n.experience >= 4 && !t.path)
        act(
          'path',
          'Karriärväg|Career path',
          (_, id) => {
            t.path = id;
          },
          {
            options: [
              ['lead', 'Chef +15%|Manager +15%'],
              ['craft', 'Specialist +★|Specialist +★'],
            ],
          },
        );
      show([t.path, t.perk].filter(Boolean).join(' · '));
    }
  }
  if (step === 12 || step === 13 || step === 19) {
    const vet = step === 19,
      police = step === 13,
      key = 'case' + step;
    const pets = Object.values(s.households).flatMap((a) =>
      (s.journal!.years[a.id]?.pets || []).map((pet, i) => ({ pet, id: a.id + '.' + i })),
    );
    const entry = pets.find((a) => a.id === t[key]),
      pet = entry?.pet,
      q = s.people[t[key]];
    if (vet) {
      for (const [i, dog] of year(s).pets.entries()) {
        const id = home.id + '.' + i;
        const clinic = s.households[h.t['referral' + i]];
        show(dog.name + ' · ♥ ' + dog.health + ' · ' + (clinic?.name || h.t['record' + i] || '–'));
        const options = v.neighbors
          .filter((a) => x.books[a.id]?.n.clinic)
          .map((a) => [a.id, a.name] as Option);
        if (options.length && !clinic)
          act(
            'refer' + i,
            '✉ ' + dog.name,
            (_, val) => {
              h.t['referral' + i] = val;
              log(s, val, dog.name, '✉ ' + home.name);
            },
            { options },
          );
      }
    }
    if (!vet && !police && t.treatment) show('♥ ' + t.treatment);
    if (!adult) {
      show('Välj en vuxen|Select an adult');
      return;
    }
    if (vet && !h.n.clinic) {
      act(
        'clinic',
        'Öppna klinik|Open clinic',
        () => {
          h.n.clinic = 1;
          h.n.meds = 3;
        },
        { cost: 120 },
      );
      link('pets', 'Husdjur|Pets');
      return;
    }
    ward(v);
    if (!pet && !q) {
      const witnesses = police ? new Map(others.map((q) => [q.id, testimony(v, q.id)])) : undefined;
      if (witnesses && ![...witnesses.values()].some(Boolean))
        show('Vänta på ett vittne som har sett någon.|Wait for a witness who has seen someone.');
      act(
        'intake',
        vet
          ? 'Ta emot djur|Admit pet'
          : police
            ? 'Öppna utredning|Open case'
            : 'Ta emot patient|Admit patient',
        (_, id) => {
          if (police && !witnesses?.get(id)) return fail('Choose an available witness.');
          t[key] = id;
          n[key] = 1;
          n[key + 'opened'] = Math.ceil(v.now);
          t[key + 'site'] = v.lot.id;
          if (!police) n[key + 'type'] = triage(v, id);
          if (vet) {
            const target = pets.find((a) => a.id === id)!.pet;
            n[key + 'type'] = triage(v, id, target);
            t.patient = target.name;
            const [house, i] = id.split('.'),
              client = book(x, house);
            client.t['hospital' + i] = v.lot.id;
            client.n['leaveAt' + i] = Math.ceil(v.now) + 360;
            client.t['vet' + i] = p.id;
          }
          if (police) beginInquiry(v, s.people[id], witnesses!.get(id)!);
        },
        {
          options: vet
            ? pets
                .filter(
                  (a) =>
                    !booked(s, a.id, p, key) &&
                    (referred(s, home.id, a.id) ||
                      (!x.books[a.id.split('.')[0]]?.t['referral' + a.id.split('.')[1]] &&
                        a.pet.health < 100)),
                )
                .map((a) => [
                  a.id,
                  (referred(s, home.id, a.id) ? '✉ ' : '') + a.pet.name + ' · ♥ ' + a.pet.health,
                ])
            : people(others.filter((q) => !booked(s, q.id, p, key) && (!police || witnesses?.get(q.id)))),
        },
      );
      if (vet) link('pets', 'Husdjur|Pets');
      return;
    }
    const stage = n[key],
      type = n[key + 'type'];
    show((pet?.name || q.firstName) + ' · ' + stage + '/4');
    if (stage === 1)
      work('exam', police ? 'Säkra spår|Collect evidence' : 'Undersök|Examine', 43, () => {
        n[key] = 2;
      });
    if (stage >= 2) {
      if (!police) tests(v);
      else show((traces[type] ?? traces[0])[1]);
    }
    if (police && stage === 2) {
      const suspect = s.people[t.suspect];
      if (!suspect) {
        act('closeCase', 'Avsluta|Close', () => {
          delete t[key];
        });
        return;
      }
      if (!n.evidence)
        work('lab', 'Analysera fynd|Analyse evidence', 17, () => {
          n.evidence = 1;
        });
      else if (n.evidence === 1)
        work('witness', 'Hör vittne|Interview witness', 88, () => {
          n.evidence = 2;
        });
      else {
        show('⌕ ' + suspect.firstName.slice(0, 1) + '… ' + suspect.lastName);
        act(
          'identify',
          'Peka ut misstänkt|Identify suspect',
          (_, id) => {
            if (id !== t.suspect) return fail('Evidence does not match.');
            n[key] = 3;
          },
          { options: people(others) },
        );
      }
    }
    if (stage === 2 && !police)
      act(
        'diagnose',
        'Diagnos|Diagnosis',
        (_, id) => {
          if (+id !== type) return fail('Try again.');
          n[key] = 3;
        },
        { options: diagnoses() },
      );
    if (stage === 3)
      work(
        'prepare',
        police ? 'Förhör|Interview' : condition(type)[4],
        police ? 88 : condition(type)[7],
        () => {
          if (vet) {
            if (!h.n.meds) return fail('Pharmacy empty');
            add(h, 'meds', -1);
          }
          n[key] = 4;
        },
        police ? { minutes: n.corroborated ? 30 : 20 } : undefined,
      );
    if (stage === 4)
      work(
        'resolve',
        police ? 'Lämna rapport|File report' : condition(type)[5],
        police ? 93 : condition(type)[8],
        (c) => {
          let bonus = 0;
          if (pet) {
            const [house, i] = entry!.id.split('.'),
              client = book(x, house);
            if (pet.name !== t.patient || (pet.health === 100 && !referred(s, home.id, entry!.id)))
              return fail('Check the patient.');
            if (house !== home.id) {
              if (!pay(c, house, -65, 'Vet · ' + pet.name)) return fail('Not enough funds.');
              pay(c, home.id, 65, 'Vet · ' + pet.name);
            }
            pet.health = 100;
            delete client.t['referral' + i];
            delete client.t['hospital' + i];
            delete client.n['leaveAt' + i];
            delete client.t['vet' + i];
            client.t['follow' + i] = home.id;
            client.n['return' + i] = day + 2;
            pet.bond = clamp(pet.bond + 4);
            discharged(v, undefined, entry!.id);
            log(s, house, pet.name, client.t['record' + i]);
          }
          if (q) {
            bond(s, p, q, 5);
            if (!police) bonus = discharged(v, q, q.id);
            else {
              const accused = s.people[t.suspect];
              bonus = (n.evidence >= 3 ? 12 : 0) + (n.corroborated ? 10 : 0);
              if (accused)
                addMemory(s, p, {
                  kind: 'report',
                  importance: 2,
                  text: '✓ ' + t.statement,
                  withId: accused.id,
                });
            }
          }
          train('skill' + step);
          if (!vet) pay(c, home.id, 65 + bonus + Math.min(50, n['skill' + step] * 5), 'Case');
          release(v);
          n[key] = 0;
        },
        { minutes: 45 },
      );
  }
  if (step === 14) {
    show('⚙ ' + (n.tech || 0) + '/3 · 🤖 ' + (h.n.robot || 0));
    work(
      'invent',
      'Bygg prototyp|Build prototype',
      36,
      () => {
        train('tech');
      },
      { cost: 8 },
    );
    if (n.tech >= 3 && !h.t.machine)
      work(
        'robot',
        'Testa städrobot|Test cleaning robot',
        38,
        (_, val) => {
          h.n.robot = 1;
          train('tech');
          h.t.machine = newId(s, 'obj');
          h.t.serial = val;
          h.n.service = 100;
        },
        { input: 'Namn|Name', cost: 50 },
      );
    if (h.t.machine) {
      show(h.t.serial + ' · ' + h.t.machine + ' · ' + h.n.service + '%');
      act('power', '⏻ ' + h.t.serial, () => {
        h.n.robot = +!h.n.robot;
      });
      if (h.n.service < 100)
        work(
          'mend',
          'Reparera|Repair',
          36,
          () => {
            h.n.service = 100;
            train('tech');
          },
          { cost: 10 },
        );
      act(
        'sellMachine',
        'Sälj robot|Sell robot',
        (c, id) => {
          if (!pay(c, id, -85, 'Robot · ' + h.t.serial)) return fail('Not enough funds.');
          pay(c, home.id, 85, 'Robot · ' + h.t.serial);
          const buyer = book(x, id);
          buyer.t.machine = h.t.machine;
          buyer.t.serial = h.t.serial;
          buyer.n.service = h.n.service;
          buyer.n.robot = 1;
          log(s, id, p.firstName, h.t.serial + ' · ' + h.t.machine);
          h.n.robot = h.n.service = 0;
          delete h.t.machine;
          delete h.t.serial;
        },
        {
          options: v.neighbors
            .filter((a) => !x.books[a.id]?.t.machine && a.funds >= 8500)
            .map((a) => [a.id, a.name + ' · $85']),
        },
      );
    }
  }
  if (step === 15) {
    if (!adult) {
      show('18+');
      return;
    }
    if (t.ink) show('✓ ' + t.placement);

    if (h.t.motif)
      work(
        'ink',
        'Tatuera|Tattoo',
        37,
        (c, id) => {
          t.placement = id;
          t.ink = h.t.motif;
          train('ink');
          t.artist = p.id;
        },
        {
          options: [
            ['arm', 'Arm'],
            ['leg', 'Ben|Leg'],
            ['neck', 'Nacke|Neck'],
          ],
        },
      );
    if (h.n.studio && h.t.motif)
      for (const a of local.filter((a) => a !== p && isAdult(a)))
        work(
          'client.' + a.id,
          '✎ ' + a.firstName,
          37,
          (_, id) => {
            const client = book(x, a.id);
            client.t.placement = id;
            client.t.ink = h.t.motif;
            train('ink');
            bond(s, p, a, 3);
          },
          {
            options: [
              ['arm', 'Arm'],
              ['leg', 'Ben|Leg'],
              ['neck', 'Nacke|Neck'],
            ],
            group: [a],
          },
        );
    if (!h.n.studio)
      act(
        'studio',
        'Öppna studio|Open studio',
        () => {
          h.n.studio = 1;
        },
        { cost: 90 },
      );
    work(
      'shoot',
      'Modefoto|Fashion shoot',
      49,
      (c, id) => {
        t.photo = id;
        train('photo');
        addMemory(s, p, { kind: 'other', importance: 2, text: '📷 ' + id + ' · ' + p.firstName });
        pay(c, home.id, 20 + Math.min(30, n.photo), 'Photoshoot');
      },
      {
        options: [
          ['beach', 'Strand · profil|Beach · profile'],
          ['city', 'Stad · porträtt|City · portrait'],
        ],
      },
    );
  }
  if (step === 16) {
    show('★ ' + (n.fame || 0) + ' · 🎬 ' + (n.scene || 0) + '/3');
    work(
      'film',
      !n.scene
        ? 'Provspelning|Audition'
        : ['', 'Repetition|Rehearsal', 'Inspelning|Recording', 'Premiär|Premiere'][n.scene],
      [28, 88, 49, 45][n.scene || 0],
      (c) => {
        if (add(u, 'scene') === 4) {
          n.scene = 0;
          train('fame');
          const crowd = others.filter((a) => a.location.kind === 'lot' && a.location.lotId === v.lot.id);
          for (const q of crowd) bond(s, p, q, 4);
          if (!n.privacy) log(s, home.id, p.firstName, '📢 ' + v.lot.name + ' · ' + crowd.length);
          pay(c, home.id, 95 + 10 * n.fame + 5 * crowd.length, 'Film');
        }
      },
    );
    if (n.fame && n.offer !== day + 1) {
      work('offer', 'Gästroll|Guest role', 49, (c) => {
        n.offer = day + 1;
        train('fame');
        pay(c, home.id, 50 + n.fame * 15, 'Guest role');
      });
      act('decline', 'Tacka nej|Decline role', () => {
        n.offer = day + 1;
      });
    }
    if (n.fame >= 2)
      work('vip', 'VIP · Autografer|VIP · Sign autographs', 35, () => {
        p.needs.social = 100;
        p.needs.energy = clamp(p.needs.energy - 12);
      });
  }
  if (step === 17 || step === 18) {
    const pets = year(s).pets;
    link('pets', 'Adoptera och sköt om|Adopt and care');
    for (const [i, pet] of pets.entries()) {
      const k = 'pet' + i;
      if(step===17)show(pet.name+' · '+(h.t[k]||(pet.species==='dog'?'Hund':'Katt'))+' · ♥ '+pet.health+' · ★ '+pet.skill+'|'+pet.name+' · '+(h.t[k]||pet.species)+' · ♥ '+pet.health+' · ★ '+pet.skill);
      if (step === 17) {
        for (const [j, options] of [
          ['Collie', 'Spets', 'Rex', 'Tabby'],
          ['▮', '●'],
          ['▲', '▼'],
          ['⌇', '↝'],
          ['●', '◆', '✿'],
          ['🧣', '🎀', '–'],
        ].entries())
          act(
            k + '.' + j,
            pet.name +
              ' · ' +
              ['Ras|Breed', 'Kropp|Body', 'Öron|Ears', 'Svans|Tail', 'Mönster|Markings', 'Kläder|Clothes'][
                j
              ].split('|')[0] +
              ' ' +
              (h.t[k + '.' + j] || ''),
            (_, id) => {
              h.t[k + '.' + j] = id;
              h.t[k] = Array.from({ length: 6 }, (_, r) => h.t[k + '.' + r] || '').join(' ');
            },
            { options: options.map((a) => [a, a]) },
          );
      } else
        for (const [j, name] of ['Sitt|Sit', 'Hoppa|Jump', 'Slalom'].entries()) {
          const a = k + 'trick' + j;
          work(
            a,
            pet.name + ' · ' + name.split('|')[0] + ' ' + (h.n[a] || 0) + '/5',
            55,
            () => {
              add(h, a);
              add(u, a);
              add(u, k + 'team');
              pet.bond = clamp(pet.bond + 2);
              pet.skill = Math.min(100, pet.skill + 4);
              pet.playing = s.clock.minutes + 20;
              pet.last = s.clock.minutes + 60;
            },
            { why: companion(s,home.id,i)?.course||pet.last > s.clock.minutes ? '⏳' : h.n[a] >= 5 ? '★' : '' },
          );
        }
    }
    if (step === 17) {
      if (!h.t.hamster)
        act(
          'hamster',
          'Hamster',
          (_, name) => {
            h.t.hamster = name;
            h.n.food = h.n.clean = 100;
          },
          { input: 'Namn|Name', cost: 14 },
        );
      else {
        show(h.t.hamster + ' · 🍎 ' + h.n.food + ' · ✧ ' + h.n.clean);
        work(
          'feed',
          'Mata|Feed',
          65,
          () => {
            h.n.food = 100;
          },
          { cost: 2 },
        );
        work('clean', 'Byt spån|Change bedding', 33, () => {
          h.n.clean = 100;
        });
      }
    } else
      work(
        'climb',
        'Klättervägg|Climbing wall',
        55,
        () => {
          train('climb');
        },
        {
          options: [
            ['1', '★'],
            ['2', '★★'],
            ['3', '★★★'],
          ].slice(0, 1 + Math.floor((n.climb || 0) / 2)) as [string, string][],
        },
      );
  }
}
