import type { Alarm } from './records';
import { incident, createAlarm } from './records';
import { burning, spreadFire } from './heat';
import { clearDuty, dispatch } from './dispatch';
import { evacuate, outdoors } from './evacuation';
import { clearTarget } from './routes';
import { book, log, type View } from '../../life/square/model';
import { isAdult } from '../../core/relations';
import { addFeed } from '../../core/state';
import { addMemory } from '../relationships';
import { bodyOf } from '../../world/city/body';
import { fail } from '../../life/shared';
import { setAnim, type SimCtx } from '../context';
import { isDependentStage } from '../../core/lifeStages';

const names = (v: View, a: Alarm) => Object.keys(a.people).filter((id) => id !== a.team && v.s.people[id]);
export function firePage(v: View) {
  const { s, home, p, h, show, act, db } = v;
  const id = home.homeLotId,
    house = id && s.lots[id];
  if (!house) return;
  const a = incident(s, house.id);
  const adult = isAdult(p);
  const onSite = p.location.kind === 'lot' && p.location.lotId === house.id;
  if (a) {
    const who = names(v, a),
      saved = who.filter((k) => outdoors(a, k));
    const label = a.drill ? 'Övning|Drill' : 'Köksbrand|Kitchen fire';
    show(
      label,
      '🚪 ' + saved.length + ' / ' + who.length + ' · ' + Math.floor(s.clock.minutes - a.at) + ' min',
    );
    for (const k of who) {
      const o = s.people[k],
        b = a.people[k];
      const text =
        b.mode === 'wait'
          ? '✓'
          : b.mode === 'fight'
            ? '🧯'
            : b.mode === 'shelter'
              ? '⚠'
              : b.mode === 'descend'
                ? '🪜'
                : b.mode === 'escort'
                  ? '♥'
                  : '→';
      show(text + ' ' + o.firstName + (b.guard ? ' · ' + (s.people[b.guard]?.firstName ?? '') : ''));
    }
    if (a.drill) {
      act('endDrill', 'Avsluta övningen|Stop the drill', () => {
        a.over = s.clock.minutes;
      });
      return;
    }
    const hot = burning(a);
    for (const k of hot) {
      const o = house.objects[k];
      if (o)
        show(
          '🔥 ' + db.objects[o.defId].name + ' · ' + (o.level + 1) + ' · ' + Math.ceil(a.fires[k].heat) + '%',
        );
    }
    if (a.call !== undefined) {
      const brigade = s.people[a.team ?? ''];
      show('🚒 ' + (brigade?.firstName || '…') + (a.response !== undefined ? ' ✓' : ' → ' + house.name));
    } else
      act(
        'rescue',
        'Ring räddningstjänst|Call fire brigade',
        () => {
          a.call = s.clock.minutes;
        },
        { cost: 25 },
      );
    if (adult && onSite && hot.length) {
      const v = a.people[p.id];
      if (v?.mode === 'fight')
        act('stopFighting', 'Till samlingsplatsen|Go to the assembly point', () => {
          v.mode = 'leave';
          delete v.source;
          clearTarget(v);
        });
      else if (!v?.lifted && !v?.help && !v?.guard)
        act('extinguish', 'Släck själv|Use extinguisher', () => {
          const o = (a.people[p.id] ??= { mode: 'leave' });
          if (o.guard || o.lifted || o.help) return fail('Someone is busy or away.');
          o.mode = 'fight';
          delete o.arrived;
          delete o.source;
          clearTarget(o);
        });
    }
    return;
  }
  if (h.t.report) show(h.t.report);
  if (!adult) return;
  act(
    'hazard',
    h.n.hazard ? 'Stäng av köksbrand|Disable kitchen fires' : 'Tillåt köksbrand|Enable kitchen fires',
    () => {
      h.n.hazard = +!h.n.hazard;
    },
  );
  if (h.n.hazard) {
    if (!h.n.alarm)
      act(
        'alarm',
        'Brandvarnare med larmcentral|Monitored smoke alarm',
        () => {
          h.n.alarm = 1;
        },
        { cost: 45 },
      );
    else show('Brandvarnare ✓|Smoke alarm ✓');
    if (!h.n.sprinklers)
      act(
        'sprinklers',
        'Sprinkler vid spis och ugn|Kitchen sprinklers',
        () => {
          h.n.sprinklers = 1;
        },
        { cost: 165 },
      );
    else show('Sprinkler ✓|Sprinklers ✓');
  }
  if (onSite)
    act('drill', 'Öva utrymning|Fire drill', () => {
      if (incident(s, house.id)) return fail('Someone is busy or away.');
      createAlarm(s, home.id, house, '', true);
    });
  const damage = Object.values(house.objects).filter(
    (o) => o.condition.broken && (h.n['char.' + o.id] || o.id === h.t.fire),
  );
  for (const [i, o] of damage.entries()) {
    const name = db.objects[o.defId].name;
    const cost = Math.max(15, Math.ceil(db.objects[o.defId].price * 0.0045));
    act(
      !i ? 'replace' : 'replace.' + o.id,
      'Ersätt ' + name + '|Replace ' + name,
      (c) => {
        o.condition = { broken: false, dirt: 0, wear: 0 };
        delete h.n['char.' + o.id];
        delete h.t['damage.' + o.id];
        if (h.t.fire === o.id) delete h.t.fire;
        c.events.emit({ type: 'object.changed', objectId: o.id, lotId: house.id, what: 'condition' });
      },
      { cost },
    );
  }
}
function conclude(ctx: SimCtx, a: Alarm) {
  const { state: s } = ctx,
    x = s.journal!.square,
    h = book(x, a.home);
  const list = Object.keys(a.people).filter((id) => id !== a.team);
  const escaped = list.filter((id) => outdoors(a, id));
  const missed = list.filter((id) => !outdoors(a, id));
  const pets = Object.values(a.pets);
  const clock = Math.ceil(ctx.now - a.at);
  const report =
    (a.drill ? '🚩' : '🔥') +
    ' · ' +
    clock +
    ' min · 🚪 ' +
    escaped.length +
    ' / ' +
    list.length +
    (pets.length ? ' · 🐾 ' + pets.filter(Boolean).length + ' / ' + pets.length : '') +
    (a.rescued ? ' · ♥ ' + a.rescued : '') +
    (a.burnt ? ' · ⛏ ' + a.burnt : '') +
    (a.response !== undefined ? ' · 🚒 ' + Math.ceil(a.response - a.at) + ' min' : '') +
    (missed.length ? ' · ⚠ ' + missed.map((id) => s.people[id]?.firstName).join(', ') : '');
  h.t.report = report.slice(0, 315);
  h.n.safeCount = escaped.length;
  h.n.evacuated = list.length;
  h.n.burnt = a.burnt;
  h.n.rescued = a.rescued;
  h.n.fire = 0;
  h.n.lastAlarm = Math.floor(ctx.now);
  if (a.drill && escaped.length === list.length) h.n.drilled = 1;
  log(s, a.home, s.lots[a.lot].name, report);
  if (s.activeHouseholdId === a.home || s.activeLotId === a.lot) addFeed(s, ctx.events, 'family', report);
  for (const [id, v] of Object.entries(a.people)) {
    const p = s.people[id];
    if (!p) continue;
    if (!a.drill && p.id !== a.team && v.arrived)
      addMemory(s, p, { kind: 'other', importance: 2, text: s.lots[a.lot].name + ' · ' + report });
    const l = bodyOf(p);
    if (!l || l.lotId !== a.lot) continue;
    if (isDependentStage(p.lifeStage)) delete p.carriedBy;
    l.posture = p.lifeStage === 'baby' ? 'lying' : 'standing';
    setAnim(p, p.lifeStage === 'baby' ? 'sleep' : 'idle', ctx.now);
    for (const action of p.queue) {
      action.route = [];
      action.replans = 0;
    }
  }
  delete x.alarms![a.lot];
}
export function emergencyTick(ctx: SimCtx) {
  const { state: s } = ctx,
    x = s.journal?.square;
  if (!x) return;
  clearDuty(ctx);
  if (!x.alarms) return;
  for (const [key, a] of Object.entries(x.alarms)) {
    if (!s.lots[key] || !s.households[a.home]) {
      delete x.alarms[key];
      continue;
    }
    const age = ctx.now - a.at;
    const h = book(x, a.home);
    if (a.team && !s.people[a.team]) delete a.team;
    if (Number.isInteger(ctx.now) && !a.drill) {
      spreadFire(ctx, a);
      if (a.call === undefined && age >= 18 && burning(a).length) {
        a.call = ctx.now;
        a.automatic = true;
      }
      dispatch(ctx, a);
    }
    evacuate(ctx, a);
    const all = Object.keys(a.people).filter((id) => id !== a.team);
    const away = all.filter((id) => outdoors(a, id)).length;
    h.n.safeCount = away;
    const pets = Object.values(a.pets);
    const everyone = away === all.length && pets.every(Boolean);
    const stuck = all.some((id) => a.people[id].mode === 'shelter' && !a.people[id].guard);
    if (stuck && !a.drill && age >= 2 && a.call === undefined) {
      a.call = ctx.now;
      a.automatic = true;
    }
    if (a.drill) {
      if (a.over !== undefined || (everyone && age >= 3) || age >= 35) conclude(ctx, a);
    } else if (!burning(a).length) {
      a.over ??= ctx.now;
      // The fire going out does not abandon a resident at a blocked exit.
      if (away === all.length && (everyone || ctx.now - a.over >= 6) && ctx.now - a.over >= 1)
        conclude(ctx, a);
      else if ((stuck || ctx.now - a.over >= 20) && a.team === undefined && away < all.length) {
        a.call ??= ctx.now;
        if (Number.isInteger(ctx.now)) dispatch(ctx, a);
      }
    }
  }
}
