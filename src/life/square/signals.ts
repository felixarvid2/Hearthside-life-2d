import { type View, add, book, bond, pay, log } from './model';
import { point } from '../chapter';
import { settleFamily } from './studio';
import { exportHouseholdTemplate } from '../../characters/creator';
import { randomPersonDraft } from '../../characters/names';
import { Rng, seedRng } from '../../core/rng';
import { fail } from '../shared';
import { addMemory } from '../../sim/relationships';

export function signals(v: View) {
  const { step, s, h, u, p, town, lot, db, home, x, work, act, show, train, day } = v;
  if (step === 36 || step === 57) {
    const contact = s.households[town.t.visitors];
    show('🔭 ' + (u.n.astro || 0) + ' · ✦ ' + (u.n.findings || 0));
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
            const res = settleFamily(c, { kind: 'settleFamily', text, lot: id });
            if (!res.ok) return res;
            const guests = s.households[s.lots[id].ownerHouseholdId!];
            town.t.visitors = guests.id;
            book(x, guests.id).n.magic = 1;
            for (const who of guests.memberIds) {
              const g = book(x, who);
              g.t.form = 'alien';
              g.n.power = 100;
              bond(s, p, s.people[who], 10);
            }
            log(s, home.id, guests.name, s.lots[id].name);
          },
          { options: empty.map((l) => [l.id, l.name]) },
        );
      }
    }
    if (!u.n.astro && step === 57) show('Använd teleskopet i 27.7 först.|Use the telescope in 27.7 first.');
    if (contact && h.n.magic && contact.homeLotId && lot.id !== contact.homeLotId)
      act('visit', 'Besök familjen Vela|Visit the Vela family', (c) =>
        c.sim.travel([p.id], contact.homeLotId!),
      );
  }
}
export function mystery(v: View) {
  const { s, h, home, town, lot, work, show, p, others } = v;
  const phase = h.n.mystery || 0;
  show('⌖ ' + phase + '/4');
  if (phase >= 4) {
    show('☀ ' + (h.t.solution || 'Solsund'));
    return;
  }
  const here = lot.id === town.t.harbour;
  const advance = (path: string) => {
    add(h, 'mystery');
    if (path) h.t.solution = path;
    if (h.n.mystery === 4) {
      add(h, 'prestige', 5);
      const text = 'Solsund · ' + (h.t.solution || '🎣');
      addMemory(s, p, { kind: 'other', text, importance: 3 });
      log(s, home.id, p.firstName, text);
      for (const q of others.filter((q) => q.householdId !== home.id)) bond(s, p, q, 3);
    }
  };
  const stops = [point(16, 28), point(8, 18), point(23, 11), point(16, 9)];
  if (here)
    work(
      'clue',
      [
        'Sök på stranden|Search the beach',
        'Följ spåren|Follow tracks',
        'Tala med fiskaren|Question fisher',
        'Bryt förtrollningen|Lift curse',
      ][phase],
      [67, 43, 88, 44][phase],
      () => advance(phase === 2 ? '🎣' : ''),
      { goal: stops[phase] },
    );
  if (phase === 1 && h.n.donor)
    work('museum', 'Jämför med museets fynd|Compare museum specimens', 43, () => {
      advance('🏛');
      add(h, 'mystery');
    });
  if (phase === 2 && h.t.secret)
    work('rumour', 'Följ gårdsfestens rykte|Follow the party rumour', 88, () => advance('⛲'));
}
