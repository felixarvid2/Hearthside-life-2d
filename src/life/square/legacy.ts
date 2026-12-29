import { scheduleVisit, isVisitPending } from '../../sim/visitors';
import { signals, mystery } from './signals';
import { portPage } from './harbour';
import { type View, type Option, add, book, clamp, bond, pay, log } from './model';
import { moveInProblem, moveInGroup } from '../../sim/split';
import { addMemory, peekRel } from '../../sim/relationships';
import { isAdult } from '../../core/relations';
import { fail } from '../shared';
import { household, profile } from '../arc';
import { year } from '../year';
import { recipes } from '../home';
export const forms = ['ghost', 'vampire', 'wolf', 'witch', 'plant', 'fairy', 'mermaid', 'alien'];
export const formNames = [
  'Spöke|Ghost',
  'Vampyr|Vampire',
  'Varulv|Werewolf',
  'Häxa|Witch',
  'Växtfolk|Plant',
  'Älva|Fairy',
  'Sjöjungfru|Mermaid',
  'Utomjording|Alien',
];
export function legacyPage(v: View) {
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
  const { n, t } = u,
    group = local.filter((q) => q !== p);
  const toggle = () => {
    h.n.magic = +!h.n.magic;
  };
  if (p.lifeStage === 'baby') {
    show(t.past || p.firstName);
    return;
  }
  if (t.past) show('✧ ' + t.past);
  if (step !== 59 && adult)
    act(
      'magic',
      h.n.magic ? 'Stäng av fantasi|Disable fantasy' : 'Aktivera fantasi för familjen|Enable family fantasy',
      toggle,
    );
  if (step === 50) {
    show('★ ' + (h.n.prestige || 0) + ' · ♥ ' + (h.n.unity || 0));
    if (adult)
      act(
        'court',
        h.n.court ? 'Avsluta hovlivet|Leave court' : 'Historiskt samhälle|Historic society',
        () => {
          h.n.court = +!h.n.court;
        },
      );
    const source = s.people[h.t.secret];
    if (source) show('✉ ' + source.firstName);
    if (source && adult)
      act('publish', 'Avslöja hemligheten|Reveal secret', () => {
        add(h, 'prestige', -3);
        add(h, 'unity', -2);
        h.t.scandal = source.id;
        if (source !== p) bond(s, p, source, -15);
        log(s, home.id, p.firstName, '📢 ' + source.firstName + ' · ' + home.name);
        for (const q of family) if (x.books[q.id]?.t.secret === source.id) delete x.books[q.id].t.secret;
        delete h.t.secret;
      });
    if (h.t.scandal)
      work('apology', 'Gör offentlig avbön|Public apology', 43, () => {
        const q = s.people[h.t.scandal];
        if (q && q !== p) bond(s, q, p, 10);
        delete h.t.scandal;
        add(h, 'unity', 2);
        add(h, 'prestige', 1);
      });
    if (h.n.court && adult) {
      const rank = Math.min(3, Math.max(0, Math.floor((h.n.prestige || 0) / 3)));
      show(['♙', '♞', '♜', '♛'][rank] + ' · ' + (h.t.title || p.lastName));
      if (rank)
        act(
          'title',
          'Utse arvtagare till titeln|Name a successor to the title',
          (_, id) => {
            h.t.titled = id;
            h.t.title = s.people[id].firstName;
          },
          { options: people(family.filter((q) => q !== p)), why: h.t.scandal ? '📢' : '' },
        );
      const guests = others.filter(
        (q) =>
          q.householdId !== home.id &&
          q.location.kind === 'offlot' &&
          !q.location.transit &&
          !isVisitPending(s, q.id) &&
          (x.books[q.householdId]?.n.prestige || 0) <= (rank + 1) * 3,
      );
      act(
        'audience',
        'Bjud in till hovet|Court reception',
        (_, id) =>
          scheduleVisit(s, id, now + 5, 'court:' + id + ':' + now, {
            lotId: lot.id,
            invitedBy: p.id,
            curfew: now + 240,
          }),
        { options: people(guests), why: h.t.scandal ? '📢' : '' },
      );
      work(
        'patron',
        'Stöd en lokal konstnär|Sponsor a local artist',
        36,
        () => {
          add(h, 'prestige');
          add(v.town, 'arts');
          h.n.patron = day + 1;
        },
        { cost: 50, why: h.n.patron === day + 1 ? '✓' : '' },
      );
    }
    if ((h.n.magic || h.n.court) && adult) {
      show(['♟', '♞', '♜', '♛'][Math.min(3, Math.floor((n.duel || 0) / 2))]);
      work(
        'duel',
        'Fäktduell|Fencing duel',
        55,
        () => {
          train('duel');
          add(h, 'prestige');
        },
        { group: group.filter(isAdult).slice(0, 1), why: !group.some(isAdult) ? '2 × 18+' : '' },
      );
    }
    return;
  }
  if (step === 59) {
    const cafes = s.journal!.arc.cafes[home.id] || [],
      heirs = family.filter((a) => isAdult(a) && a !== p);
    const heir = s.people[h.t.heir],
      cafe = h.n.businessIndex
        ? cafes.find((a, i) => i === h.n.businessIndex - 1 && a.name === h.t.business)
        : cafes.find((a) => a.name === h.t.business),
      recipe = db.recipes[h.t.recipe];
    const property = s.lots[home.homeLotId || ''];
    const revision = property ? book(x, property.id).n.revision || 0 : 0;
    const ready = !!property && revision > h.n.startRev;
    show('★ ' + (h.n.generation || 1) + ' · ' + home.name + ' · ' + (property?.name || '–'));
    if (property) {
      const house = book(x, property.id);
      const changes = Object.entries(house.t)
        .filter(([key]) => key.startsWith('change.'))
        .sort(([a], [b]) => Number(b.slice(7)) - Number(a.slice(7)));
      for (const [key, text] of Object.entries(house.t)) if (key.startsWith('heir.')) show('♛ ' + text);
      for (const [, text] of changes.slice(0, h.n.fullHistory ? 24 : 3)) show('⚒ ' + text);
      if (changes.length > 3)
        act('records', h.n.fullHistory ? '−' : '＋', () => {
          h.n.fullHistory = +!h.n.fullHistory;
        });
    }
    if (h.t.last) show('✓ ' + h.t.last);
    if (!adult) {
      show('Välj en vuxen|Select an adult');
      return;
    }
    if (!h.t.promise) {
      if (h.t.leader && s.people[h.t.leader]?.householdId === home.id && h.t.leader !== p.id) {
        show('♛ ' + s.people[h.t.leader].firstName);
        return;
      }
      act(
        'promise',
        'Välj ett löfte|Make a promise',
        (_, val) => {
          h.t.promise = val;
          h.t.founder = p.id;
          h.t.house = property.id;
          h.n.startRev = revision;
          delete h.t.business;
          delete h.t.recipe;
          delete h.t.heir;
        },
        { input: 'Familjelöfte|Family promise', why: !property ? '⌂' : '' },
      );
      return;
    }
    show(
      '✎ ' + h.t.promise,
      (ready ? '✓ ' : '□ ') + (property?.name || '–') + ' · ' + revision,
      '→ ' + (heir?.firstName || '–') + ' · ' + (cafe?.name || '–') + ' · ' + (recipe?.name || '–'),
    );
    if (!ready) show('Bygg om ditt hem med hammaren.|Renovate your home with the hammer.');
    if (h.t.founder !== p.id && s.people[h.t.founder]?.householdId === home.id) {
      show('✎ ' + s.people[h.t.founder].firstName);
      return;
    }
    act(
      'revoke',
      'Dra tillbaka löftet|Withdraw promise',
      () => {
        delete h.t.promise;
        delete h.t.founder;
      },
      { why: s.journal!.chapters.jobs.some((j) => j.key === 'square.pass') ? '⏳' : '' },
    );
    if (lot.id === home.homeLotId) {
      const friends = others.filter((q) => {
        if (
          q.householdId === home.id ||
          moveInProblem({ state: s }, p, q) ||
          peekRel(s, p.id, q.id).friendship < 30
        )
          return false;
        const guest = s.households[q.householdId];
        return (
          !s.journal!.years[guest.id]?.pets.length &&
          !s.journal!.arc.cafes[guest.id]?.length &&
          !x.leases.some((a) => a.owner === guest.id || a.tenant === guest.id) &&
          !x.books[guest.id]?.t.machine &&
          !guest.inventory.length &&
          moveInGroup(s, q).every((z) =>
            z.location.kind === 'lot'
              ? z.location.lotId === lot.id
              : z.location.kind === 'offlot' &&
                !z.location.transit &&
                z.location.place !== 'work' &&
                z.location.place !== 'school',
          )
        );
      });
      const invited = friends.filter((q) => q.location.kind === 'offlot' && !isVisitPending(s, q.id));
      if (invited.length)
        act(
          'invitation',
          'Bjud hem en vän|Invite a friend over',
          (_, id) =>
            scheduleVisit(s, id, now + 4, 'heir:' + id + ':' + now, {
              lotId: lot.id,
              invitedBy: p.id,
              curfew: now + 240,
            }),
          { options: people(invited) },
        );
      const here = friends.filter((q) => q.location.kind === 'lot');
      if (here.length) {
        show(
          'Den som flyttar in tar med sig sin andel av pengarna och medföljande barn.|Moving in brings a share of funds and dependent children.',
        );
        act(
          'joinHouse',
          'Flytta in och utse till efterträdare|Move in and appoint successor',
          (c, id) => {
            const moved = c.sim.welcomeSuccessor(p, s.people[id]);
            if (!moved.length) return fail('Check household capacity.');
            h.t.heir = id;
          },
          {
            options: here.map((q) => [
              q.id,
              moveInGroup(s, q)
                .map((a) => a.firstName)
                .join(' + '),
            ]),
          },
        );
      }
    }
    act(
      'heir',
      'Efterträdare|Successor',
      (_, id) => {
        h.t.heir = id;
      },
      { options: people(heirs) },
    );
    act(
      'firm',
      'Verksamhet|Business',
      (_, id) => {
        h.t.business = cafes[+id].name;
        h.n.businessIndex = Number(id) + 1;
      },
      { options: cafes.map((a, i) => [String(i), a.name]) },
    );
    if (!cafes.length) link('cafe', 'Starta ett kafé|Start a café');
    act(
      'recipe',
      'Familjerecept|Family recipe',
      (_, id) => {
        h.t.recipe = id;
      },
      { options: recipes(db, p).map((a) => [a.id, a.name]) },
    );
    const valid =
      heirs.includes(heir) &&
      !s.journal!.chapters.jobs.some((j) => j.key === 'square.pass' && j.who[0] !== p.id) &&
      cafe &&
      !cafe.tabs.length &&
      recipe &&
      ready &&
      h.t.house === home.homeLotId &&
      lot.id === h.t.house;
    work(
      'pass',
      'Överlämna nycklarna|Hand over the keys',
      9,
      () => {
        if (!valid || !cafe) return fail('Check succession');
        const next = book(x, heir.id);
        cafe.manager = heir.id;
        next.t.business = cafe.name;
        next.t.recipe = recipe.id;
        next.t.house = lot.id;
        next.t.pledge = h.t.promise;
        delete u.t.business;
        delete u.t.house;
        book(x, lot.id).t.steward = heir.id;
        household(s).choice.recipe = recipe.id;
        h.t.leader = h.t.guard = heir.id;
        h.n.generation = (h.n.generation || 1) + 1;
        add(h, 'prestige', 5);
        add(h, 'unity', 5);
        for (const pet of year(s).pets) pet.owner = heir.id;
        bond(s, p, heir, 20);
        h.t.last = [p.firstName + ' → ' + heir.firstName, property.name, cafe.name, recipe.name, h.t.promise]
          .join(' · ')
          .slice(0, 300);
        const deed = book(x, property.id);
        deed.t['heir.' + h.n.generation] = ('D' + (day + 1) + ' · ' + h.t.last + ' · #' + revision).slice(
          0,
          320,
        );
        log(s, home.id, heir.firstName, h.t.last);
        for (const q of [p, heir]) {
          q.needs.social = 100;
          addMemory(s, q, { kind: 'other', importance: 3, text: h.t.last, withId: q === p ? heir.id : p.id });
        }
        delete h.t.promise;
      },
      {
        minutes: 40,
        group: heir ? [heir] : [],
        why: !valid
          ? 'Välj arvinge, kafé och recept. Bygg om och avsluta öppna notor.|Choose heir, café and recipe. Renovate and settle open tabs.'
          : '',
      },
    );
    link('share', 'Dela enbart huset|Share just the house');
    return;
  }
  if (step === 57) signals(v);
  if (step === 58 || step === 56) portPage(v);
  if (!h.n.magic) {
    show(
      'Fantasi är frivilligt. Alla framsteg sparas när du stänger av.|Fantasy is optional. Progress is kept while off.',
    );
    return;
  }
  show(t.form ? formNames[forms.indexOf(t.form)] || '–' : '☀', '✦ ' + (n.power ?? 100) + '%');
  if (t.form)
    act('human', 'Människa|Human', () => {
      delete t.form;
      delete n.changed;
    });
  for (const i of [[], [0], [], [1, 2], [3, 4], [5, 6], [], [7], []][step - 50] || []) {
    if (t.form !== forms[i])
      work(
        'form' + i,
        formNames[i],
        44,
        () => {
          t.form = forms[i];
          n.power = 100;
          n.changed = 1;
        },
        { why: i === 4 && !n.brew ? '⚗' : '' },
      );
  }
  if (t.form) {
    const i = forms.indexOf(t.form);
    const name = [
      'Vila i månsken|Moonlight',
      'Nattdryck|Night tonic',
      'Flockrop|Pack call',
      'Läs runor|Study runes',
      'Fotosyntes|Photosynthesis',
      'Blomnektar|Flower nectar',
      'Havsbad|Sea bath',
      'Stjärnljus|Starlight',
    ][i];
    if (name)
      work('charge', name, [69, 6, 88, 17, 60, 66, 58, 69][i], () => {
        n.power = clamp(n.power + 40);
        train('lore');
      });
    if (i === 2)
      act('wolf', 'Byt form|Change form', () => {
        n.changed = +!n.changed;
      });
    if (i >= 0)
      work(
        'gift',
        [
          'Flytta föremål|Poltergeist',
          'Nattstyrka|Night strength',
          'Samla flocken|Gather pack',
          'Läkning|Healing',
          'Grönska|Bloom',
          'Älvdamm|Fairy dust',
          'Havssång|Siren song',
          'Telepati|Telepathy',
        ][i],
        44,
        () => {
          n.power -= 20;
          train('lore');
          if (i === 0) h.n.haunt = 0;
          if (i === 1) p.needs.energy = 100;
          if (i === 2 || i === 6 || i === 7) for (const q of group) bond(s, p, q, 8);
          if (i === 3) n.exposure = n.grief = 0;
          if (i === 4) for (const a of Object.values(lot.objects)) if (a.garden) a.garden.water = 1;
          if (i === 5) for (const q of local) q.needs.fun = 100;
        },
        { why: n.power < 20 ? '✦ 20' : '' },
      );
  }
  if (step === 53 && (t.form === 'wolf' || t.form === 'vampire')) {
    const pack = Object.values(s.people).filter(
      (q) => q !== p && x.books[q.householdId]?.n.magic && x.books[q.id]?.t.form === t.form && isAdult(q),
    );
    show('☾ ' + (t.clan || '–') + ' · ' + pack.map((q) => q.firstName).join(', '));
    if (adult) {
      act(
        'clan',
        'Bilda en krets|Form a circle',
        (_, val) => {
          t.clan = val;
        },
        { input: 'Namn|Name' },
      );
      if (t.clan)
        act(
          'join',
          'Bjud in en likasinnad|Invite a kindred spirit',
          (_, id) => {
            book(x, id).t.clan = t.clan;
            bond(s, p, s.people[id], 8);
          },
          { options: people(pack.filter((q) => x.books[q.id].t.clan !== t.clan)) },
        );
      const night = local.filter((q) => q !== p && isAdult(q) && t.clan && x.books[q.id]?.t.clan === t.clan);
      if (night.length)
        work(
          'moon',
          'Månmöte|Moon gathering',
          69,
          () => {
            for (const q of [...night, p]) {
              book(x, q.id).n.power = 100;
              q.needs.social = 100;
            }
            train('lore');
          },
          { group: night, why: now % 1440 >= 360 && now % 1440 < 1200 ? '20:00–06:00' : '' },
        );
      act(
        'shade',
        n.shade ? '☀' : 'Skaffa solskydd|Buy sun protection',
        () => {
          n.shade = +!n.shade;
        },
        { cost: n.shade ? 0 : 15 },
      );
    }
  }
  if (step === 55 && t.form === 'mermaid')
    work(
      'reef',
      'Simma i månsken|Moonlight swim',
      58,
      () => {
        n.power = 100;
        p.needs.hygiene = 100;
        train('lore');
      },
      {
        why:
          lot.venueType !== 'pool' && !Object.keys(lot.pools || {}).length && lot.id !== v.town.t.site2
            ? '🏊'
            : '',
      },
    );
  if (step === 51) {
    const dead = s.journal!.kin.filter((a) => a.died !== undefined);
    if (dead.length)
      act(
        'spirit',
        'Låna ett släktspökes gestalt|Channel an ancestor',
        (_, id) => {
          t.form = 'ghost';
          t.spirit = id;
          n.power = 100;
        },
        { options: dead.map((a) => [a.id, a.name]) },
      );
    if (t.form === 'ghost' && t.spirit) {
      const cause = x.books['late.' + t.spirit]?.t.cause || '☾';
      show('✧ ' + (dead.find((a) => a.id === t.spirit)?.name || '') + ' ' + cause);
      work(
        'ward',
        'Skydda hemmet|Protect the home',
        44,
        () => {
          if (cause === '⚡') for (const o of Object.values(lot.objects)) o.condition.wear = 0;
          else if (cause === '🌊')
            for (const o of Object.values(lot.objects))
              if (o.garden) o.garden.water = 1;
              else for (const q of local) book(x, q.id).n.grief = 0;
          n.power -= 25;
        },
        { why: n.power < 25 ? '✦ 25' : '' },
      );
    }
    act('haunt', 'Hemsökt hus|Haunted house', () => {
      h.n.haunt = +!h.n.haunt;
    });
    if (h.n.haunt)
      work(
        'seance',
        'Seans|Séance',
        69,
        (c) => {
          h.n.haunt = 0;
          pay(c, home.id, 55, 'Séance');
          train('lore');
        },
        { group },
      );
  }
  if (step === 52) {
    const dead = s.journal!.kin.filter((a) => a.died !== undefined && !h.n['return.' + a.id]);
    act(
      'soul',
      'Själsresa|Soul journey',
      (_, id) => {
        t.soul = id;
        n.soul = 0;
      },
      { options: dead.map((a) => [a.id, a.name]) },
    );
    const spirit = dead.find((a) => a.id === t.soul);
    if (spirit) {
      const unfinished = Object.entries(x.books['late.' + spirit.id]?.t || {})
        .filter(([k]) => k.startsWith('goal'))
        .map((a) => a[1]);
      show(spirit.name + ' · ' + n.soul + '/' + Math.max(1, unfinished.length));
      if (n.soul < Math.max(1, unfinished.length))
        work('journey', unfinished[n.soul] || 'Minnesvandring|Memory walk', 69, () => {
          add(u, 'soul');
        });
      else if (adult)
        act(
          'reborn',
          'Återfödelse|Rebirth',
          (c, val) => {
            const a = c.sim.welcomeBaby(p.id, val, 'girl');
            if (!a.ok) return fail(a.reason);
            const born = book(x, a.personId);
            born.t.past = spirit.name;
            addMemory(s, s.people[a.personId], { kind: 'other', importance: 2, text: '✧ ' + spirit.name });
            h.n['return.' + spirit.id] = 1;
            delete t.soul;
          },
          { input: 'Namn|Name' },
        );
    }
  }
  if (step === 54) {
    const plants = Object.values(lot.objects).filter((o) => o.garden?.crop && o.garden.growth >= 1);
    if (plants.length)
      work(
        'harvest',
        'Plocka blad|Gather leaves',
        66,
        (_, id) => {
          const g = lot.objects[id].garden!;
          g.growth -= 1;
          add(u, 'leaves', g.water > 0.5 && g.weeds < 0.25 ? 3 : 1);
        },
        { options: plants.map((o) => [o.id, o.garden!.crop + ' · ' + o.x + ',' + o.z]) },
      );
    show('🍃 ' + (n.leaves || 0) + ' · ⚗ ' + (n.elixirs || 0));
    if (n.elixirs)
      act(
        'potion',
        'Ge elixir|Give elixir',
        (_, id) => {
          const a = book(x, id);
          a.n.power = 100;
          a.n.exposure = 0;
          a.n.grief = 0;
          n.elixirs--;
          s.people[id].needs.energy = clamp(s.people[id].needs.energy + 20);
        },
        { options: people(local) },
      );

    work(
      'brew',
      'Brygg elixir|Brew elixir',
      5,
      () => {
        train('brew');
        if (n.leaves) n.leaves--;
        add(u, 'elixirs', n.brew >= 4 ? 2 : 1);
        n.exposure = 0;
        add(h, 'med');
      },
      { cost: n.leaves ? 0 : 8 },
    );
    if (n.brew >= 2)
      act(
        'familiar',
        'Följeslagare|Familiar',
        (_, id) => {
          t.familiar = id;
        },
        { input: 'Namn|Name' },
      );
    if (t.familiar) show('✧ ' + t.familiar);
  }
  if (step === 56) {
    mystery(v);
    if (lot.id !== v.town.t.harbour) return;
    work(
      'well',
      'Önskebrunn|Wishing well',
      47,
      (c) => {
        if (add(u, 'wish') % 3 === 0) p.needs.fun = 10;
        else pay(c, home.id, 30, 'Wish');
      },
      { cost: 12 },
    );
  }
  if (step === 57 && t.form === 'alien') show('✦ ' + (t.ancestor || p.firstName));
}
