import { type View, add, book, bond, pay, log } from './model';
import { phrasesPage, visitExchange } from './orbitWords';
import { changeForm } from '../../sim/heritage';
import { settleFamily } from './studio';
import { exportHouseholdTemplate } from '../../characters/creator';
import { randomPersonDraft } from '../../characters/names';
import { Rng, seedRng } from '../../core/rng';
import { fail } from '../shared';
import { addMemory } from '../../sim/relationships';

export function signals(v: View, end = false) {
  const { step, s, h, u, p, town, lot, db, home, x, work, act, show, train, day } = v;
  if (step === 36 || step === 57) {
    const contact = s.households[town.t.visitors];
    if (step === 57 && contact && h.n.magic) phrasesPage(v, contact, end);
    show('🔭 ' + (u.n.astro || 0) + ' · ✦ ' + (u.n.findings || 0));
    if (h.n.magic && step === 57 && !u.n.astro) v.link('36', 'Till teleskopet|Use the telescope');
    if (u.n.astro) {
      if (!h.n.magic) {
        if (u.n.report !== day + 1)
          work('report', 'Rapportera en ny stjärna|Report new star', 17, (c) => {
            u.n.report = day + 1;
            train('findings');
            pay(c, home.id, 35, 'Astronomy');
            addMemory(s, p, { kind: 'other', importance: 2, text: '✦ ' + p.firstName + '-' + u.n.findings });
          });
        return;
      }
      const words = ['Vela', 'Tari', 'Oru'];
      const index = Math.min(3, u.n.signals || 0);
      if (index < 3) {
        const word = words[index];
        show('📡 ' + word + ' · ' + ['☀', '⌂', '♥'][index] + ' · ' + index + '/3');
        act(
          'decode',
          'Översätt signalen|Translate signal',
          (_, id) => {
            if (id !== word) return fail('Try another word.');
            add(u, 'signals');
          },
          { options: words.map((w, i) => [w, w + ' · ' + ['☀', '⌂', '♥'][i]]) },
        );
        return;
      }
      if (!contact && v.adult) {
        const empty = Object.values(s.lots).filter(
          (a) =>
            a.kind === 'residential' &&
            !a.ownerHouseholdId &&
            !a.buildSiteFor &&
            a.id !== lot.id &&
            !s.journal!.coast.lots.includes(a.id) &&
            a.id !== s.journal!.chapters.island &&
            !x.leases.some((r) => r.previous === a.id) &&
            !Object.values(s.households).some((hh) => hh.homeLotId === a.id),
        );
        act(
          'welcome',
          'Bjud in familjen Vela|Invite the Vela family',
          (c, id) => {
            const rng = new Rng(seedRng(s.seed + 717));
            const members = ['Ari', 'Lumi'].map((firstName, i) =>
              randomPersonDraft(rng, db, {
                lifeStage: i ? 'child' : 'adult',
                firstName,
                lastName: 'Vela',
                hue: 175,
                careerChance: 0,
              }),
            );
            const text = exportHouseholdTemplate({
              name: 'Vela',
              members,
              ties: [{ a: 0, b: 1, tie: 'child' }],
            });
            const old = new Set(Object.keys(s.households));
            const res = settleFamily(c, { kind: 'settleFamily', text, lot: id });
            if (!res.ok) return res;
            const guests = Object.values(s.households).find((q) => !old.has(q.id))!;
            town.t.visitors = guests.id;
            book(x, guests.id).n.magic = 1;
            for (const who of guests.memberIds) {
              const g = book(x, who);
              changeForm(g, 'alien');
              g.n.hue = 3;
              g.n.mark = guests.memberIds.indexOf(who);
              if (g.n.mark) {
                g.t.ancestor = members[0].firstName;
                g.t.inherited = 'alien';
                g.n.birthHue = 3;
              }
              bond(s, p, s.people[who], 10);
            }
            log(s, home.id, guests.name, s.lots[guests.homeLotId!].name);
          },
          {
            options: [
              ...empty.map((l) => [l.id, l.name] as [string, string]),
              ['new.house', 'Ett nytt hus|A new house'],
            ],
          },
        );
      }
    }
    if (!u.n.astro && step === 57 && !contact)
      show('Börja med en observation i teleskopet.|Start with a telescope observation.');
    if (
      contact &&
      h.n.magic &&
      x.books[contact.id]?.n.magic &&
      contact.homeLotId &&
      lot.id !== contact.homeLotId
    )
      act('visit', 'Besök familjen Vela|Visit the Vela family', (c) => visitExchange(c, p, contact));
  }
}
