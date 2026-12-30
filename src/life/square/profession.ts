import { exportAppearance } from '../../characters/creator'
import { currentOutfit } from '../../characters/outfits'
import { positions,inkPattern,putInk } from './ink'
import {cancelCall} from '../callout'
import {training} from '../agility'
import { trace } from './testimony';
import { condition } from './medicine';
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
    if (t.treatment && n.recovery > now) {
      show(
        condition(n.condition)[0],
        '✚ ' + Math.ceil((n.recovery - now) / 60) + ' h · −' + (n.sickPenalty || 1) + ' ★',
      );
      if (n.aftercare) show('♥ Vårdplan|♥ Care plan');
    }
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
  if (step === 13 && t.case13) trace(v);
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
          t.requested=positions[(day+Array.from(id).reduce((n,c)=>n+c.charCodeAt(0),0))%positions.length][0]
          t.pattern = h.t.motif;
        },
        { options: v.people(clients) },
      );
    const q = s.people[t.booking];
    const part=positions.find(([k])=>k===t.requested)
    if (q && isAdult(q) && part && inkPattern.test(t.pattern)) {
      show(part[1].split('|').map(z=>q.firstName+' · '+z+' · $60').join('|'))
      work(
        'portrait',
        'Tatuera och fotografera|Tattoo and photograph',
        37,
        (c, id) => {
          if (!pay(c, q.householdId, -60, 'Studio')) return fail('Insufficient funds');
          pay(c, home.id, 60, 'Studio');
          const b = book(x, q.id);
          putInk(b,t.requested,t.pattern,p.id,day)
          // Save the agreed pose and look with the proof. A change of outfit
          // after the session must not alter an unprinted photograph.
          const clothes=currentOutfit(q)
          const look={...q,outfits:{...q.outfits,outfits:{...q.outfits.outfits},current:{...q.outfits.current,index:0}}}
          for(const k of Object.keys(look.outfits.outfits) as (keyof typeof look.outfits.outfits)[])
            look.outfits.outfits[k]=[clothes]
          t.proofLook=JSON.stringify(JSON.parse(exportAppearance(look)))
          t.proofStage=q.lifeStage
          t.proofPose=id
          t.proofPart=t.requested
          t.proofInk=t.pattern
          t.model = q.id;
          const text = '📷 ' + q.firstName + ' · ' + id + ' · ' + p.firstName + ' · $60';
          for (const z of [p, q]){
            const m=addMemory(s, z, { kind: 'other', importance: 2, text, withId: z === p ? q.id : p.id });
            if(z===p)t.proofId=m.id
          }
          train('ink');
          train('photo');
          delete t.booking;
        },
        {
          options: [
            ['front', 'Porträtt|Portrait'],
            ['profile', 'Profil|Profile'],
            ['back', 'Bakifrån|Back view'],
            ['wave', 'Vinka|Wave'],
            ['pose', 'Händerna på höfterna|Hands on hips'],
          ],
        },
      );
    }
    if (t.booking)
      act('cancelBooking', 'Avboka|Cancel booking', (c) => {
        if(q&&x.books[q.id]?.t.callHost===p.id&&x.books[q.id].t.callCode==='square.portrait')cancelCall(c,q)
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
      if(step===18)training(v,pet,i)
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
