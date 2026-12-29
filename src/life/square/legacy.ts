import { signals, mystery } from './signals';
import { portPage } from './harbour';
import { type View, type Option, add, book, clamp, bond, pay, log } from './model';
import { addMemory } from '../../sim/relationships';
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
  if (step !== 59)
    act(
      'magic',
      h.n.magic ? 'Stäng av fantasi|Disable fantasy' : 'Aktivera fantasi för familjen|Enable family fantasy',
      toggle,
    );
  if (step === 50) {
    show('★ ' + (h.n.prestige || 0) + ' · ♥ ' + (h.n.unity || 0));
    if (h.t.secret)
      act('publish', 'Avslöja hemligheten|Reveal secret', () => {
        add(h, 'prestige', -3);
        add(h, 'unity', -2);
        delete h.t.secret;
      });
    if (h.n.magic && adult) {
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
      cafe = cafes.find((a) => a.name === h.t.business),
      recipe = db.recipes[h.t.recipe];
    const property = s.lots[home.homeLotId || ''];
    const revision = property ? book(x, property.id).n.revision || 0 : 0;
    const ready = !!property && revision > h.n.startRev;
    show('★ ' + (h.n.generation || 1) + ' · ' + home.name + ' · ' + (property?.name || '–'));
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
  if (step === 51) {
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
            h.n['return.' + spirit.id] = 1;
            delete t.soul;
          },
          { input: 'Namn|Name' },
        );
    }
  }
  if (step === 54) {
    work(
      'brew',
      'Brygg elixir|Brew elixir',
      5,
      () => {
        train('brew');
        n.exposure = 0;
        add(h, 'med');
      },
      { cost: 8 },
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
