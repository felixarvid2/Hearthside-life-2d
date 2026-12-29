import type { WorldState, Person } from '../../core/types';
import { type View, type Option, add, book, clamp, log, pay, bond } from './model';
import { year } from '../year';
import { agenda } from '../calendar';
import { slots } from './work';
import { fail } from '../shared';
import { addMemory, peekRel } from '../../sim/relationships';
import { siteLink } from './district';
import { point } from '../chapter';
import { isAdult } from '../../core/relations';

export function booked(s: WorldState, patient: string, doctor: Person, key: string) {
  return Object.values(s.people).some(
    (q) => q.id !== doctor.id && s.journal!.square.books[q.id]?.t[key] === patient,
  );
}
export function referred(s: WorldState, clinic: string, id: string) {
  const [owner, i] = id.split('.');
  return s.journal!.square.books[owner]?.t['referral' + i] === clinic;
}
export function professions(v: View) {
  const {
    step,
    s,
    db,
    p,
    x,
    home,
    h,
    u,
    local,
    neighbors,
    day,
    now,
    lot,
    show,
    work,
    actions,
    train,
    act,
    adult,
  } = v;
  const { n, t } = u;
  if (step === 10 || step === 11) {
    if (!adult && p.lifeStage !== 'teen') return;
    for (const [j, [hour, ...days]] of slots.entries()) {
      const job = db.careers[t['job' + j]],
        apply = actions.find((a) => a.key === 'apply' + j);
      if (apply) {
        for (let d = day; d <= day + 7; d++) {
          const start = d * 1440 + hour * 60;
          if (!days.includes(d % 7) || start <= now) continue;
          const conflict = agenda(s, db, d).find(
            (a) =>
              a.people.includes(p.id) &&
              ['shift', 'school', 'outing', 'club', 'return', 'invite'].includes(a.kind) &&
              a.start < start + 210 &&
              (a.end || a.start + 30) > start - 30,
          );
          if (conflict) {
            apply.why = '⚠ D' + (d + 1) + ' · ' + (conflict.label || conflict.kind) + ' · 30 min';
            break;
          }
          if (start - now < 120 && p.needs.energy < 20)
            show('⚠ ' + p.firstName + ' ⚡ ' + Math.round(p.needs.energy) + '%');
        }
      }
      if (job && n['warn' + j] > 0) {
        const mentor = s.people[t.contact];
        work(
          'appeal' + j,
          'Utvecklingssamtal · ' + job.name + '|Performance review · ' + job.name,
          88,
          () => {
            add(u, 'warn' + j, -1);
            train('experience');
            if (mentor) bond(s, p, mentor, 5);
            n['appeal' + j] = day + 1;
          },
          { minutes: mentor ? 30 : 60, why: n['appeal' + j] === day + 1 ? '1 / d' : '' },
        );
      }
    }
  }
  if (step === 12) {
    const patient = s.people[t.case12];
    if (patient) show('⌖ ' + patient.firstName + ' · ' + (s.households[patient.householdId]?.name || '–'));
    if (t.treatment && n.recovery > now) show('✚ ' + Math.ceil((n.recovery - now) / 60) + ' h');
    if (adult)
      for (const q of Object.values(s.people)) {
        const b = x.books[q.id];
        if (b?.t.doctor !== p.id || !b.n.follow) continue;
        work(
          'control.' + q.id,
          'Återbesök · ' + q.firstName + '|Follow-up · ' + q.firstName,
          93,
          () => {
            q.needs.energy = 100;
            b.n.recovery = 0;
            delete b.n.follow;
            bond(s, p, q, 8);
            train('skill12');
            log(s, q.householdId, q.firstName, '✓ ' + b.t.treatment);
          },
          { why: b.n.follow > now ? 'D' + (Math.floor(b.n.follow / 1440) + 1) : '' },
        );
      }
  }
  if (step === 13 && t.case13) {
    const scene = s.lots[t.sceneLot],
      witness = s.people[t.case13];
    if (scene) {
      show(
        '⌖ ' + scene.name + ' · D' + (n.sceneDay + 1) + ' · ' + String(n.sceneHour).padStart(2, '0') + ':00',
      );
      if (scene !== lot)
        act('visit', 'Besök brottsplatsen|Visit the scene', (c) => c.sim.travel([p.id], scene.id));
      else if (!n.photoEvidence)
        work(
          'evidence',
          'Fotografera spåret|Photograph trail',
          49,
          () => {
            n.photoEvidence = 1;
            addMemory(s, p, {
              kind: 'other',
              importance: 2,
              text: '⌖ ' + scene.name + ' · ' + (n.case13type ? '🧶' : '🔵'),
            });
          },
          { goal: scene.entry },
        );
    }
    if (witness && n.evidence >= 2) show('✎ ' + witness.firstName + ' · ' + (t.statement || '–'));
    if (witness && n.photoEvidence && n.evidence === 2)
      work('compare', 'Jämför med fotografiet|Compare photograph', 43, () => {
        n.evidence = 3;
        train('skill13');
      });
    if (n.evidence === 3) show('✓ ' + s.people[t.suspect]?.firstName);
  }
  if (step === 14 && n.tech >= 2) {
    if (!t.specialism)
      act(
        'specialism',
        'Specialisering|Specialise',
        (_, id) => {
          t.specialism = id;
        },
        {
          options: [
            ['repair', 'Reparationer|Repairs'],
            ['maker', 'Konstruktion|Fabrication'],
          ],
        },
      );
    if (h.n.material)
      work('parts', 'Bygg reservdelar|Fabricate components', 36, () => {
        add(h, 'material', -1);
        add(h, 'parts', t.specialism === 'maker' ? 3 : 1);
      });
    for (const a of actions)
      if (['mend', 'robot'].includes(a.key) && h.n.parts) {
        const f = a.run;
        a.cost = 0;
        a.run = (c, id) => {
          const r = f(c, id);
          if (!r || r.ok) add(h, 'parts', -1);
          return r;
        };
      }
    show('⚙ × ' + (h.n.parts || 0) + ' · ' + (t.specialism || '–'));
  }
  if (step === 15 && adult && h.n.studio && h.t.motif) {
    const clients = v.others.filter(
      (q) => q.householdId !== home.id && s.households[q.householdId].funds >= 6000,
    );
    if (!t.booking)
      act(
        'booking',
        'Boka kund|Book a client',
        (_, id) => {
          t.booking = id;
          t.requested = ['arm', 'leg', 'neck'][(day + id.length) % 3];
          t.pattern = h.t.motif;
        },
        { options: v.people(clients) },
      );
    const q = s.people[t.booking];
    if (q) {
      show(q.firstName + ' · ' + t.requested + ' · $60');
      work(
        'portrait',
        'Tatuera och fotografera|Tattoo and photograph',
        37,
        (c, id) => {
          if (!pay(c, q.householdId, -60, 'Studio')) return fail('Insufficient funds');
          pay(c, home.id, 60, 'Studio');
          const b = book(x, q.id);
          b.t.ink = t.pattern;
          b.t.placement = t.requested;
          b.t.artist = p.id;
          t.model = q.id;
          const text = '📷 ' + q.firstName + ' · ' + id + ' · ' + p.firstName + ' · $60';
          for (const z of [p, q])
            addMemory(s, z, { kind: 'other', importance: 2, text, withId: z === p ? q.id : p.id });
          train('ink');
          train('photo');
          delete t.booking;
        },
        {
          options: [
            ['front', 'Porträtt|Portrait'],
            ['profile', 'Profil|Profile'],
          ],
        },
      );
    }
    if (t.booking)
      act('cancelBooking', 'Avboka|Cancel booking', () => {
        delete t.booking;
      });
  }
  if (step === 16 && n.fame) {
    act('privacy', n.privacy ? 'Ta emot fans|Accept fans' : 'Skydda privatlivet|Protect privacy', () => {
      n.privacy = +!n.privacy;
    });
    if (n.offer !== day + 1)
      act('decline', 'Tacka nej|Decline offer', () => {
        n.offer = day + 1;
      });
    if (n.privacy) {
      const a = actions.find((z) => z.key === 'vip');
      if (a) a.why = '🔐';
    }
  }
  if (step === 17 || step === 18) {
    for (const [i, pet] of year(s).pets.entries()) {
      const k = 'pet' + i,
        large = h.t[k + '.1'] === '●';
      if (step === 17) {
        const beds = Object.values(lot.objects).filter(
          (o) => /rug|pet-bed|cushion/.test(o.defId) && (!large || db.objects[o.defId].footprint.w >= 2),
        );
        if (lot.id === home.homeLotId)
          act(
            'petbed' + i,
            pet.name + ' · 🛏',
            (_, id) => {
              h.t[k + 'bed'] = id;
              pet.bond = clamp(pet.bond + 2);
            },
            {
              options: beds.map((o) => [
                o.id,
                (h.t[k + 'bed'] === o.id ? '✓ ' : '') + db.objects[o.defId].name + ' ' + o.x + ',' + o.z,
              ]),
            },
          );
      }
      if (step === 18) {
        const course = Object.values(lot.objects).filter((o) =>
          /bench|chair|stool|coffee|square-wall/.test(o.defId),
        );
        const stops = (h.t[k + 'course'] || '').split(',').filter((id) => lot.objects[id]);
        act(
          'obstacle' + i,
          '＋ ' + pet.name + ' · ' + stops.length + '/6',
          (_, id) => {
            h.t[k + 'course'] = [...stops, id].slice(-6).join(',');
            h.n[k + 'lap'] = 0;
          },
          {
            options: course
              .filter((o) => !stops.includes(o.id))
              .map((o) => [o.id, db.objects[o.defId].name + ' ' + o.x + ',' + o.z]),
          },
        );
        show(
          pet.name +
            ' · ' +
            (pet.last > now ? '💤 ' + Math.ceil(pet.last - now) + ' min' : '♥ ' + pet.bond) +
            ' · ' +
            p.firstName +
            ' ★ ' +
            (n[k + 'team'] || 0),
        );
        if (stops.length >= 2) {
          const z = lot.objects[stops[(h.n[k + 'lap'] || 0) % stops.length]];
          work(
            'agility' + i,
            pet.name + ' · ' + (((h.n[k + 'lap'] || 0) % stops.length) + 1) + '/' + stops.length,
            55,
            () => {
              add(h, k + 'lap');
              train(k + 'team');
              pet.skill = clamp(pet.skill + 1);
              pet.bond = clamp(pet.bond + 3);
              pet.playing = now + 12;
              pet.last = now + (pet.trait === 'calm' ? 25 : 15);
              if (h.n[k + 'lap'] % stops.length === 0)
                log(s, home.id, p.firstName, '🏆 ' + pet.name + ' · ' + n[k + 'team']);
            },
            { goal: point(z.x, z.z + 1, z.level), why: pet.last > now ? '💤' : '' },
          );
        }
      }
    }
  }
  if (step === 19 && adult) {
    for (const [i, pet] of year(s).pets.entries())
      if (h.t['follow' + i]) {
        show(pet.name + ' · D' + (h.n['return' + i] + 1));
        act(
          'reschedule' + i,
          'Byt dag · ' + pet.name + '|Reschedule · ' + pet.name,
          (_, id) => {
            h.n['return' + i] = day + Number(id);
          },
          { options: [1, 2, 3, 4, 5].map((d) => [String(d), 'D' + (day + d + 1)]) },
        );
      }
    if (!h.n.clinic) return;
    const queue: string[] = [];
    for (const a of Object.values(s.households)) {
      const owner = x.books[a.id];
      if (!owner) continue;
      for (const [i, pet] of (s.journal!.years[a.id]?.pets || []).entries()) {
        if (owner.t['referral' + i] === home.id) queue.push(pet.name + ' · ' + a.name);
        if (owner.t['follow' + i] === home.id) {
          work(
            'vetCheck.' + a.id + '.' + i,
            'Återbesök · ' + pet.name + '|Check-up · ' + pet.name,
            93,
            () => {
              pet.bond = clamp(pet.bond + 7);
              pet.health = 100;
              delete owner.t['follow' + i];
              owner.t['record' + i] += ' ✓';
              add(h, 'ratings');
              add(h, 'stars', pet.bond > 40 ? 5 : 4);
              log(s, a.id, pet.name, '✓ ' + home.name);
            },
            { why: owner.n['return' + i] > day ? 'D' + (owner.n['return' + i] + 1) : '' },
          );
        }
      }
    }
    show(
      '✉ ' + queue.length + ' · ' + queue.join(', '),
      '⚗ ' + (h.n.meds || 0) + ' · ★ ' + ((h.n.stars || 0) / (h.n.ratings || 1)).toFixed(1),
    );
    act(
      'stock',
      'Köp tre doser|Buy three doses',
      () => {
        add(h, 'meds', 3);
      },
      { cost: 25 },
    );
    const a = actions.find((a) => a.key === 'prepare');
    if (a && !h.n.meds) a.why = '⚗ 0';
  }
}
