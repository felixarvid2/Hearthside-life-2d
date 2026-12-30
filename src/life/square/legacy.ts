import {beginPledge,impression,firmAt,pledgeControls,signKeys,nextGeneration} from './deeds'
import {otherSide} from './haunting'
import {privateNews,succession} from './court'
import {fencing} from './fencing'
import {localOrGuest} from '../../sim/city/residents';
import { scheduleVisit, isVisitPending } from '../../sim/visitors';
import { signals } from './signals';
import { mystery,wishing } from './beacon';
import { portPage } from './harbour';
import { type View, type Option, add, book, clamp, bond, pay, log } from './model';
import { moveInProblem, moveInGroup } from '../../sim/split';
import { addMemory, peekRel } from '../../sim/relationships';
import { isAdult } from '../../core/relations';
import { fail } from '../shared';
import { household, profile } from '../arc';
import { year } from '../year';
import { recipes } from '../home';
import {forms,formNames,changeForm} from '../../sim/heritage'
import {showForms,nightCircle,waterLife,greenhouse} from './forms'
export {forms,formNames} from '../../sim/heritage'
export function legacyPage(v: View,end=false,startedAt?:number) {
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
          succession(s,h,home)
        },
      );
    privateNews(v)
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
          !x.books[q.householdId]?.t.scandal && localOrGuest(s,q) && q.location.lotId!==lot.id && !isVisitPending(s, q.id) &&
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
    if ((h.n.magic || h.n.court) && adult) fencing(v)
    return;
  }
  if (step === 59) {
    const cafes = s.journal!.arc.cafes[home.id] || [],
      heirs = family.filter((a) => isAdult(a) && a !== p);
    const heir = s.people[h.t.heir],
      {own,rest,shops}=firmAt(v),
      cafe = h.t.shop ? undefined : h.n.businessIndex
        ? cafes.find((a, i) => i === h.n.businessIndex - 1 && a.name === h.t.business)
        : cafes.find((a) => a.name === h.t.business),
      recipe = db.recipes[h.t.recipe];
    const property = s.lots[home.homeLotId || ''];
    const revision = property ? book(x, property.id).n.revision || 0 : 0;
    const updated=property&&h.t.promise?impression(property,db):undefined
    const ready = !!property && revision > h.n.startRev && (h.n.baseDesign===undefined||updated?.version!==h.n.baseDesign);
    const business=own||cafe
    nextGeneration(v)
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
          beginPledge(v,property)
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
      '→ ' + (heir?.firstName || '–') + ' · ' + (business?.name || '–') + ' · ' + (recipe?.name || '–'),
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
            (z.location.kind === 'lot' && z.location.lotId === lot.id) || localOrGuest(s,z),
          )
        );
      });
      const invited = friends.filter((q) => localOrGuest(s,q) && q.location.lotId!==lot.id && !isVisitPending(s, q.id));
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
      const here = friends.filter((q) => q.location.kind === 'lot'&&q.location.lotId===lot.id);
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
        if(id.startsWith('shop.')){
           h.t.shop=id
           h.t.business=shops.find(z=>z.index===+id.slice(5))!.shop.name
           delete h.n.businessIndex
           return
        }
        delete h.t.shop
        h.t.business = cafes[+id].name;
        h.n.businessIndex = Number(id) + 1;
      },
      { options: [...cafes.map((a, i) => [String(i), a.name] as Option),...rest] },
    );
    if (!cafes.length&&!rest.length) {
      link('cafe', 'Starta ett kafé|Start a café')
      link('shops','Starta ett företag|Open a business')
    }
    act(
      'recipe',
      'Familjerecept|Family recipe',
      (_, id) => {
        h.t.recipe = id;
      },
      { options: recipes(db, p, s).map((a) => [a.id, a.name]) },
    );
    const token=pledgeControls(v)
    const valid =
      (!h.t.token||!!token)&&
      heirs.includes(heir) && !(h.n.court && h.t.scandal) &&
      !s.journal!.chapters.jobs.some((j) => j.key === 'square.pass' && j.who[0] !== p.id) &&
      ((cafe&&!cafe.tabs.length&&!Object.keys(cafe.routes||{}).length)|| (own&&!own.branch?.customers?.length&&!own.branch?.clerks?.length&&!own.order))&&
      recipe &&
      ready &&
      h.t.house === home.homeLotId &&
      lot.id === h.t.house;
    work(
      'pass',
      'Överlämna nycklarna|Hand over the keys',
      9,
      () => {
        if (!valid || !business||!updated) return fail('Check succession');
        const next = book(x, heir.id);
        next.t.business = business.name;
        next.t.recipe = recipe.id;
        next.t.house = lot.id;
        next.t.pledge = h.t.promise;
        delete u.t.business;
        delete u.t.house;
        book(x, lot.id).t.steward = heir.id;
        household(s).choice.recipe = recipe.id;
        h.t.leader = h.t.guard = heir.id;
        if(h.n.court){h.t.sovereign=heir.id;h.t.title=heir.firstName;delete h.t.regent;delete h.t.titled}
        h.n.generation = (h.n.generation || 1) + 1;
        add(h, 'prestige', 5);
        add(h, 'unity', 5);
        for (const [i,pet] of year(s).pets.entries()){
           const chosen=s.people[h.t['animalCare.'+i]]
           pet.owner=chosen&&chosen.householdId===home.id&&isAdult(chosen)?chosen.id:heir.id
        }
        const deedNo=signKeys(v,heir,property,business,updated)
        bond(s, p, heir, 20);
        h.t.last = [p.firstName + ' → ' + heir.firstName, property.name, business.name, recipe.name, h.t.promise]
          .join(' · ')
          .slice(0, 300);
        const deed = book(x, property.id);
        deed.t['heir.' + deedNo] = ('D' + (day + 1) + ' · ' + h.t.last + ' · #' + revision).slice(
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
          ? 'Välj arvinge, verksamhet och recept. Bygg om och avsluta öppna beställningar.|Choose heir, business and recipe. Renovate and settle open orders.'
          : '',
      },
    );
    link('share', 'Dela enbart huset|Share just the house');
    return;
  }
  if (step === 57) signals(v,end);
  if (step === 58 || step === 56) portPage(v);
  if (!h.n.magic) {
    show(
      'Fantasi är frivilligt. Alla framsteg sparas när du stänger av.|Fantasy is optional. Progress is kept while off.',
    );
    return;
  }
  show(t.form ? formNames[forms.indexOf(t.form)] || '–' : '☀', '✦ ' + (n.power ?? 100) + '%');
  showForms(v)
  if (t.form)
    act('human', 'Människa|Human', () => {
      changeForm(u,'');
    });
  for (const i of [[], [0], [], [1, 2], [3, 4], [5, 6], [], [7], []][step - 50] || []) {
    if (t.form !== forms[i])
      work(
        'form' + i,
        formNames[i],
        44,
        () => {
          if(i===4)n.rareSeed--
          changeForm(u,forms[i]);
        },
        { why: i === 4 && !n.rareSeed ? 'Skörda välskötta blad eller skaffa ett sällsynt frö|Harvest healthy leaves or obtain a rare seed' : '' },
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
    if (name && i!==6)
      work('charge', name, [69, 6, 88, 17, 60, 66, 58, 69][i], () => {
        n.power = clamp((n.power??100) + 40);
        if(i===1)n.thirst=100
        if(i===2)n.instinct=100
        if(i===5)n.dew=100
        if(i===4)n.nourish=100
        train('lore');
      });
    if (i === 2)
      act('wolf', 'Byt form|Change form', () => {
        n.changed = +!n.changed; delete n.autoHowl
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
          n.power = (n.power??100)-20;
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
  if(step===53)nightCircle(v,end,startedAt);
  if(step===55)waterLife(v);
  if(step===51||step===52)otherSide(v)
  if(step===54)greenhouse(v)
  if (step === 56) {
    mystery(v);
    wishing(v)
  }
  if (step === 57 && t.form === 'alien') show('✦ ' + (t.ancestor || p.firstName));
}
