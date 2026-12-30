// Match simulation events to the small sequences that make up an activity.
// All timing is in game minutes. Saving/loading, pausing and camera changes cannot
// advance the choreography. Drawing a pose must never complete an action.
import { poseOf, shapes, place, localToWorld } from '../src/world/free/pose';
import { overlaps, cuts } from '../src/world/free/math';
import { boundaries } from '../src/world/free/edges';
import { clip, pairs, ages } from './gestures';
import { marketDay } from '../src/life/village';
import { isOutdoors } from '../src/sim/weather';

const limit = (x) => Math.max(0, Math.min(0.999999, x));
const mod = (a, b) => ((a % b) + b) % b;
const lane = (x, n) => Math.floor(limit(x) * n);
const paint = ['#cc4f45', '#4184ac', '#ffd462', '#36866b'];
const solo = {
  sit: [0, 1, 2, 3, 4],
  watchTv: [0, 1, 2, 3, 4],
  doHomework: [16, 17, 18, 19],
  playWithToys: [12, 13],
  toddleAround: [12, 13],
  babble: [10, 11],
  carePlay: [10, 11],
  careBed: [14],
  careCuddle: [14],
  careBirthday: [45, 46, 47, 49],
  washDishes: [30, 31, 32, 33, 34],
  cleanObject: [31, 32, 34],
  mopFloor: [34],
  washHands: [32],
  changeOutfit: [25, 26],
  editOutfits: [25],
  unwrapGift: [48],
  makeCoffee: [56, 6],
  repair: [86],
  waterPlant: [93],
  harvest: [94],
  ageUpNow: [46, 47, 49],
  playChess: [55],
  phoneChat: [23],
  photo: [49],
  readBook: [57],
  readSkillBook: [57],
  playOnSlide: [72],
};
const venues = { park: 55, cafe: 56, library: 57, pool: 58, arts: 59, market: 77, gym: 73 };

const partnered = {
  dishes: [30, 31, 32, 33, 34],
  study: [16, 17, 18, 19],
  wrap: [39],
  help: [87, 91, 92],
  peek: [11],
  reconcile: [89],
};
const work = {
  35: [35],
  36: [36],
  37: [37, 38],
  27: [27, 28, 29],
  85: [85, 22],
  15: [15, 16],
  9: [9, 85],
  76: [76, 77],
  88: [88, 23],
  5: [5, 78],
};
const setup = [40, 41, 42, 43, 44, 45, 46, 47, 48, 49];
const phases = [90, 91, 92, 93, 94];

// Primary, partner, expressive and follow-through beats, in context-specific order.
// Conditions override the relevant beat, e.g. a cramped chair or a cold drinker.
export function beatFor(scene, fraction, role = 0, stage = 5, low = false, cramped = false) {
  const step = lane(fraction, 4);
  if (scene === 1 && cramped && step === 0) return 3;
  if (scene === 1 && step === 2 && stage > 1) return 0;
  if (scene === 2 && step === 2 && stage > 2) return 0;
  if (scene === 3 && step === 2 && stage > 2) return 0;
  if (scene === 4 && step === 2 && !low) return 1;
  if (scene === 3 && stage === 2 && step === 1) return 2;
  if (scene === 4 && low && step === 0) return 2;
  if (scene === 15 && stage === 3 && step === 0) return 2;
  if (scene === 18 && stage === 3 && step === 0) return 2;
  if (scene === 24 && low && step === 0) return 0;

  if (scene >= 40 && scene <= 49) {
    const lead = [0, 1, 2, 0, 2, 1, 2, 0, 0, 1][scene - 40];
    if (scene === 47) return role ? (step < 3 ? 1 : 3) : step < 2 ? 0 : 2;
    if (scene === 48 && !role) return [0, 2, 3, 1][step];
    if (scene === 48 && role) return 1;
    return (lead + role + step) % 4;
  }
  if (scene === 10 || scene === 11 || scene === 14) return (role ? [1, 3, 1, 3] : [0, 2, 3, 0])[step];
  if (scene >= 6 && scene <= 8) return (role ? [1, 1, 2, 1] : [0, 0, 3, 0])[step];
  if (scene >= 20 && scene <= 24) return (step + [2, 0, 1, 3, 2, 0, 1][stage]) % 4;
  return (step + role) % 4;
}
import {choreograph} from './choreography'
export function activityClip(view, s, m, seat, moving) {
  const fraction = view.betweenTicks || 0,
    now = m.now + fraction;
  const { p, id, pair, act, still } = m,
    v = s.journal?.village;
  if (!v) return;
  const lot = view.lot,
    time = now % 1440,
    stage = Math.max(0, ages.indexOf(p.lifeStage)),
    low = p.needs.energy < 30;
  const make = (i, j, t) => {
    const c = clip(i, j, mod(t, 1), still);
    c.realSeat = seat || i < 5;
    c.paint = paint[s.journal.evening.legacy.projects[p.id]?.color] || paint[0];
    if (c.prop === 'umbrella' || c.prop === 'shade') {
      c.x = c.l = 9;
      c.y = c.h = -32;
    }
    return c;
  };
  function play(list, ratio, role = 0, cramped = false) {
    const n = lane(ratio, list.length),
      i = list[n],
      f = limit(ratio) * list.length - n;
    const j = beatFor(i, f, role, stage, low, cramped);
    return make(i, j, f * 4);
  }
  if(act?.interactionId==='chapterTask'&&act.phase==='perform'){
    if(!act.data.ready)return play([20], mod(now,4)/4)
    const scene=Number(act.data.scene)
    const f=limit((act.elapsed+fraction)/(act.duration||1))
    const c=play([scene],f,Number(act.data.roleIndex)%4)
    if(act.data.chapter==='handover'||(act.data.chapter==='toy'&&act.data.propIndex!==4)){
      const job=s.journal.chapters.jobs.find(j=>j.pending.includes(act.id))
      if(job?.started&&job.who.length>=2&&act.data.roleIndex<2){
        const pass=still?.5:job.key==='toy'?(job.n===2?limit((f-.4)/.6):job.n===1?1-Math.abs(2*f-1):f):1-Math.abs(2*f-1)
        m.pair={players:job.who.slice(0,2),start:now-2-8*pass,lot:job.lot,kind:'parcel',prop:job.key==='toy'?'box':['book','shirt','bag'][job.n]}
        c.relay=true
        c.prop='none'
      }
    }
    return choreograph(c,act,f,p.lifeStage,still,s.journal.chapters.shops[p.householdId]?.work)
  }
  const chosen = v.poses[p.id];
  if (chosen?.preview && now < chosen.at + chosen.duration && !moving)
    return make(chosen.scene, chosen.variant, (now - chosen.at) / 3);
  if (p.carriedBy) {
    const parent = s.people[p.carriedBy]?.queue[0];
    if (parent?.interactionId === 'carePlay')
      return play(solo.carePlay, (parent.elapsed + fraction) / (parent.duration || 15));
    return;
  }
  if (pair) {
    if (pairs[pair.kind] === undefined) return;
    const other = pair.players[0] !== p.id,
      ratio = limit((now - pair.start) / Math.max(1, pair.end - pair.start));
    if (partnered[pair.kind]) {
      const helper = pair.kind === 'study' ? Number(stage > 3) : Number(other);
      return play(partnered[pair.kind], ratio, helper);
    }
    const i = pairs[pair.kind];
    const c = play([i], ratio, Number(other));
    c.prop = 'none';
    c.relay = true;
    return c;
  }
  if (moving) {
    if (act?.interactionId === 'goToSchool') return play([70], (now - act.phaseSince) / 4);
    if (act?.interactionId === 'sit' && act.route?.length <= 1)
      return make(0, act.replans ? 3 : stage <= 2 ? 2 : 0, now - act.phaseSince);
    return;
  }
  if (m.stove || m.strike || m.train || m.dance || m.carrying || m.climb) return;
  const action = act?.interactionId || id;
  if (act?.phase === 'perform') {
    const elapsed = act.elapsed + fraction;
    const ratio = limit(elapsed / Math.max(0.25, act.duration || 24));
    const list = solo[action];
    if (list) {
      if (action === 'sit' || action === 'watchTv') {
        if(!seat)return
        const o = lot.objects[act.data?.seatObj || act.target?.objectId];
        const k = seatOffset(view, o);
        const f = Math.min(3, (act.duration || 24) * 0.22);
        if (elapsed < f) return play([0, 1, 2], elapsed / f, 0, k < 1);
        if ((act.duration || 24) - elapsed < f) return play([4], 1 - ((act.duration || 24) - elapsed) / f);
        if (action === 'watchTv') return;
        return play([3], mod(elapsed - f, 12) / 12);
      }
      if (action === 'playWithToys' && stage > 1) return;
      if (action === 'carePlay' || action === 'careBed' || action === 'careCuddle')
        return play(list, ratio, 1);
      return play(list, ratio);
    }
    if (action === 'eatMeal' && seat && elapsed < 3) return play([8], elapsed / 3);
    if (m.talk && /greet|apolog|meet/i.test(id)) return play([/apolog/i.test(id) ? 89 : 22], ratio);
    if (!m.talk && !/idle|wait/.test(id)) return;
  }
  if (m.reach || m.yawn) return;
  const party = Object.values(v.parties).find(
    (b) =>
      b.lot === lot.id &&
      b.end > now &&
      b.at <= now &&
      (p.householdId === s.people[b.who]?.householdId || b.people.includes(p.id)),
  );
  if (party) {
    const host = p.id === party.who;
    const c = play(
      setup,
      (now - party.at) / 100,
      host ? 0 : 1 + (Math.max(0, party.people.indexOf(p.id)) % 3),
    );
    if (c.scene === 47) c.lit = !party.lit;
    if ([45, 46, 47].includes(c.scene) && ['cake', 'light', 'table'].includes(c.prop)) c.prop = 'none';
    if (c.scene === 48 && !host) c.prop = 'none';
    return c;
  }
  if (chosen && !chosen.preview && now < chosen.at + chosen.duration) {
    const f = (now - chosen.at) / chosen.duration;
    const list = work[chosen.scene] || [chosen.scene];
    return play(list, f, chosen.variant);
  }
  if (act && !m.talk && !seat) return;
  if (stage < 2) {
    if (time >= 1140 || time < 420 || low) return play([14], mod(now, 12) / 12);
    return play(stage ? [12, 13] : [10, 11], mod(now, 24) / 24);
  }
  if (
    v.regulars.lot === lot.id &&
    v.regulars.day === Math.floor(now / 1440) &&
    v.regulars.people.includes(p.id) &&
    time >= 600 &&
    time < 810
  )
    return play([55], mod(now, 15) / 15, v.regulars.people.indexOf(p.id));
  if (v.school === lot.id && stage <= 3 && time >= 900 && time <= v.curfew) {
    if (time >= v.curfew - 12) return play([74], (time - v.curfew + 12) / 12);
    if (time < 915) return play([71], (time - 900) / 15);
    return play([72, 73], mod(time - 915, 32) / 32);
  }
  const role = Object.keys(s.people).indexOf(p.id) % 4;
  if (marketDay(s)?.lot === lot.id) {
    const i = time < 660 ? 95 : time < 840 ? 96 : time < 1080 ? 97 : time < 1260 ? 98 : 99;
    return play([i], mod(now, 24) / 24, role);
  }
  const project = v.garden[lot.id];
  if (
    project &&
    p.householdId !== s.activeHouseholdId &&
    time >= 480 &&
    time < 1080 &&
    mod(now + role * 16, 60) < 16
  )
    return play([phases[Math.min(4, project.step)]], mod(now + role * 16, 60) / 16);
  if (m.talk) return;
  if (seat) return play([3], mod(now, 14) / 14, role);
  const l = p.location,
    key = [l.lotId, l.level, Math.floor(l.x), Math.floor(l.z)].join(':');
  const shelter = (view.skyCache ??= new WeakMap());
  const cache = shelter.get(p);
  if (view.opts.weatherEffects && (!cache || cache.key !== key || cache.at !== Math.floor(now)))
    shelter.set(p, { key, at: Math.floor(now), outside: isOutdoors({ state: s }, p) });
  const outdoors = view.opts.weatherEffects && shelter.get(p)?.outside;
  if (outdoors) {
    const sky = s.weather?.current;
    if (v.clearedAt != null && now - v.clearedAt < 12 && sky !== 'rain' && sky !== 'snow')
      return play([64], (now - v.clearedAt) / 12);
    if (sky === 'rain' || sky === 'snow') return play([sky === 'rain' ? 62 : 63], mod(now, 16) / 16, role);
    if (time >= 390 && time < 1120 && mod(now + role * 13, 60) < 12)
      return play([sky === 'cloudy' ? 61 : 60], mod(now + role * 13, 60) / 12);
  }
  if (
    v.offers[p.householdId]?.who === p.id ||
    s.schedule.some((e) => e.kind === 'visitArrive' && e.at - now <= 20 && e.at >= now)
  )
    return play([20, 21, 24], mod(now, 24) / 24);
  if (lot.venueType && venues[lot.venueType] !== undefined && mod(now + role * 10, 36) < 16)
    return play([venues[lot.venueType]], mod(now + role * 10, 36) / 16, role);
  if (act?.phase === 'wait' || p.queue.length > 1) return play([24], mod(now, 12) / 12);
  if (!act && mod(now + role * 9, 48) < 10) {
    const i = low ? 24 : time < 540 ? 21 : time >= 1140 ? 24 : 23;
    return play([i], mod(now + role * 9, 48) / 10);
  }
}

// Pull distance is clipped to the actual space behind a chair, including a wall
// or a neighbouring object. Never change routing or the furniture's saved tile.
export function seatOffset(view, o) {
  if (!o) return 1;
  if (o.pose||o.trim||view.lot.strokes) {
    const lot=view.lot,db=view.content;
    const def=db.objects[o.defId],fp=def.footprint,p=poseOf(o,fp);
    const walls=boundaries(lot,o.level);
    const others=Object.values(lot.objects).filter(q=>q.id!==o.id&&q.level===o.level&&db.objects[q.defId]?.layer==='floor').flatMap(q=>shapes(q,db.objects[q.defId]));
    for(const pull of [1,.75,.5,.25]){
      const push={...p,...localToWorld(p,fp,fp.w/2,fp.d/2-.29*pull/p.sz)}
      const body=shapes(place(push,fp,lot.width,lot.depth),def);
      if(!body.some(q=>q.some(v=>v.x<0||v.z<0||v.x>lot.width||v.z>lot.depth)||walls.some(w=>cuts(q,w.a,w.b))||others.some(t=>overlaps(q,t))))return pull;
    }
    return 0;
  }
  const [dx, dz] = [
    [0, -1],
    [-1, 0],
    [0, 1],
    [1, 0],
  ][o.rot];
  const x = o.x + dx,
    z = o.z + dz,
    l = view.lot;
  if (x < 0 || x >= l.width || z < 0 || z >= l.depth) return 0.18;
  const wall = Object.values(l.walls).some(
    (w) =>
      w.level === o.level &&
      w.dir === (dx ? 'v' : 'h') &&
      w.x === Math.max(x, o.x) &&
      w.z === Math.max(z, o.z),
  );
  if (wall) return 0.18;
  const busy = Object.values(l.objects).some((q) => {
    if (q === o || q.level !== o.level || q.supportId) return false;
    const def = view.content.objects[q.defId];
    if (!def || def.layer === 'rug') return false;
    const { w, d } = def.footprint;
    return x >= q.x && x < q.x + (q.rot % 2 ? d : w) && z >= q.z && z < q.z + (q.rot % 2 ? w : d);
  });
  return busy ? 0.24 : 1;
}

export function streetClip(trip, now, still) {
  const time = trip.at % 1440;
  const f = limit((now - trip.at) / 15);
  const scene =
    trip.via === 2
      ? 80
      : trip.to === 'school'
        ? 70
        : time < 420
          ? 50
          : time < 630
            ? 51
            : time < 900
              ? 52
              : time < 1190
                ? 53
                : 54;
  const c = clip(scene, lane(f, 4), mod(f * 4, 1), still);
  if (scene === 80) {
    c.prop = 'bike';
    c.x = 11;
    c.y = -13;
  }
  return c;
}
export function natureClip(scene, now, still) {
  const f = mod(now, 20) / 20;
  return clip(scene, lane(f, 4), mod(f * 4, 1), still);
}

export function tripClip(scene, ferry, progress, passenger, clock, still) {
  const start =
    scene === 81
      ? 0.13
      : scene === 82
        ? 0.2
        : scene === 83
          ? 0.27
          : scene === 84 && ferry
            ? 0.73
            : scene === 84
              ? 0.94
              : 0;
  const span = scene === 83 ? 0.46 : scene === 81 || scene === 82 ? 0.07 : scene === 84 ? 0.14 : 1;
  const part =
    scene === 80
      ? progress < 0.11
        ? 0
        : progress > 0.89
          ? 3
          : 1 + (passenger % 2)
      : (passenger + lane((progress - start) / span, 4)) % 4;
  return clip(scene, part, (clock + passenger * 0.2) / 2.3, still);
}
