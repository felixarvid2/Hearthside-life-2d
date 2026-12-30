// Camera distances and every lot share the simulator's metre. A change of
// active address only rebases local input coordinates, never the town.
import {controlled} from '../../src/world/city/spirits'
import {elevation} from '../piste'
import { cityOf, worldPoint, BLOCK } from '../../src/world/city/blocks';
import {voyage} from '../../src/world/city/shore'
import { passenger, sample } from '../../src/world/city/itinerary';
import { bodyOf } from '../../src/world/city/body';
import { journey, following, followEvent, focusJourney } from '../../src/sim/journey';
import { passageFor } from '../../src/sim/city/connections';
import { clamp } from '../figures';

export const storey = (level) => (level === 4 ? -3 : 3 * level);
export function rotate(x, z, r) {
  if (r === 0) return [x, z];
  if (r === 1) return [z, -x];
  return r === 2 ? [-x, -z] : [-z, x];
}
export function cameraState(v) {
  if (v.cityState) return v.cityState;
  return (v.cityState = {
    cache: new Map(),
    views: new Map(),
    size: 0,
    round: 0,
    follow: '',
    held: false,
    marked: '',
    height: 0,
  });
}
export function centre(v, plot = cityOf(v.displayed).plots.get(v.lot.id)) {
  return { x: plot.x + v.x, z: plot.z + v.z };
}
export function personPoint(s, city, p, now) {
  if (!p) return;
  const d = bodyOf(p);
  if (d) {
    const plot = city.plots.get(d.lotId);
    if (plot)
      return {
        ...worldPoint(plot, d),
        lotId: d.lotId,
        level: d.level,
        height:(plot.lift||0)+storey(d.level) + (d.rise || elevation(s,d)),
      };
  }
  const route = passageFor(s, p.id);
  if (route) {
    const q = passenger(route, now, route.people.indexOf(p.id));
    return { ...q, trip: route.id };
  }
  if (p.location.transit) {
    const wait=p.location.boarding
    const site=wait&&city.plots.get(wait.lotId)
    if(site&&Number.isFinite(wait.x)&&Number.isFinite(wait.z))
       return {...worldPoint(site,wait),lotId:site.id,level:wait.level,height:(site.lift||0)+storey(wait.level)+(wait.rise||0),waiting:true,ready:true}
    const trip = s.schedule.find(
      (e) => e.kind === 'travelArrive' && String(e.data?.personIds).split(',').includes(p.id),
    );
    const plot = city.plots.get(trip?.data?.fromLotId);
    if (plot) return { ...plot.entry, level: 0, height: plot.lift||0, waiting: true };
  }
}
export function focusResident(v, id) {
  const s = v.displayed,
    city = cityOf(s),
    st = cameraState(v);
  const q = personPoint(s, city, s.people[id], s.clock.minutes + v.betweenTicks);
  const plot = city.plots.get(v.lot.id);
  if (!plot || !q) return false;
  st.watchBoat=false;
  st.spirit=false;
  st.follow = id;
  st.held = false;
  st.lock = true;
  stateClear(st);
  focusJourney(s,id);
  v.x = q.x - plot.x;
  v.z = q.z - plot.z;
  if (q.lotId === plot.id) v.level = q.level;
  v.zoom = Math.max(v.zoom, 1.35);
  st.height = q.height || 0;
  return true;
}
function stateClear(st){delete st.inspect}
export function cityPan(v, dx, dz) {
  const s = v.displayed,
    city = cityOf(s),
    plot = city.plots.get(v.lot.id);
  if (!plot) return;
  const state = cameraState(v);
  focusJourney(s);
  state.follow = '';
  state.watchBoat=false;
  state.spirit=false;
  state.held = true;
  state.lock = false;
  v.x = clamp(v.x + dx, (city.west - 0.4) * BLOCK - plot.x, (city.east + 0.4) * BLOCK - plot.x);
  v.z = clamp(v.z + dz, (city.north - 0.4) * BLOCK - plot.z, (city.south + 0.4) * BLOCK - plot.z);
  v.dirty = true;
}
export function moveReference(v, lot) {
  const city = cityOf(v.displayed),
    prev = city.plots.get(v.lot.id),
    next = city.plots.get(lot.id);
  if (!prev || !next) return;
  const st = cameraState(v);
  stateClear(st);
  v.x += prev.x - next.x;
  v.z += prev.z - next.z;
  // Explicitly opening another property is a focus command. At a normal
  // arrival the camera is already where the passenger steps off the street.
  if (!st.follow && (!st.held || !st.marked)) {
    v.x = lot.width / 2;
    v.z = lot.depth / 2 - 0.8;
  }
  v.level = 0;
}
export function cityCamera(v, dt) {
  const s = v.displayed,
    state = cameraState(v),
    city = cityOf(s);
  const plot = city.plots.get(v.lot.id);
  const now = s.clock.minutes + (v.betweenTicks || 0);
  const ride=s.animals&&Object.values(s.animals).find(a=>a.ride?.host===v.selected)?.ride
  if(ride&&ride.began!==state.lastRide){
    state.lastRide=ride.began;state.follow=v.selected;state.lock=true;state.held=false
  }else if(!ride)delete state.lastRide
  const trip = journey(s);
  const focus = trip?.event?.occurrence || '';
  let track = trip && following(trip.event);
  const member = trip?.people.find((p) => p.id === v.selected) ?? trip?.people[0];
  const change = !!trip && (state.marked !== focus || (!state.wasTracking && track));
  if (state.user !== v.selected) {
    const prev = state.user;
    state.user = v.selected;
    state.watchBoat=false;
    if (prev && v.selected) {
      const target = personPoint(s, city, s.people[v.selected], now),
        camera = centre(v, plot);
      if (
        !target ||
        target.lotId !== plot.id ||
        Math.hypot(target.x - camera.x, target.z - camera.z) > Math.max(7, v.aw / v.scale / 54)
      ) {
        state.follow = v.selected;
        state.held = false;
        state.lock = true;
      } else if (state.follow && state.follow !== v.selected) {
        state.follow = '';
        state.lock = false;
      }
    }
  }
  if (change && track && member && state.lock && state.follow && !trip.people.some(p=>p.id===state.follow)) {
    // Following an explicitly chosen neighbour is sticky across somebody
    // else's automatic commute. The journey control can still switch back.
    if (state.marked!==focus && trip.event.kind === 'custom') {
      followEvent(trip.event,false);
      track=false;
    }
  }
  if (change && track && member) {
    state.follow = member.id;
    state.held = false;
    state.lock = false;
    state.since = now;
  }
  if (trip && !track && !state.lock) {
    state.follow = '';
    state.held = true;
  }
  if (!trip && state.marked && !state.lock && state.follow) {
    state.arrived = now;
    // Continue along the approach and inside the destination. If the person
    // sits down the player can always drag away or resume using their portrait.
  }
  if (!trip && state.arrived !== undefined && !state.lock && !state.held && now - state.arrived > 12) {
    const p = s.people[state.follow];
    const loc = p && bodyOf(p);
    if (!p || (loc && loc.posture !== 'walking' && p.location.kind === 'lot')) {
      state.follow = '';
      delete state.arrived;
    }
  }
  state.marked = focus;
  state.wasTracking = !!track;
  v.following = !!track && trip.people.some(p=>p.id===state.follow);
  const yacht=voyage(s)
  if(!yacht||trip||yacht.from!==plot.id||!yacht.helm) {
    state.watchBoat=false;state.course=null
  }else if(state.course!==yacht.helm.run){
    state.course=yacht.helm.run
    state.watchBoat=true
    state.held=false;state.lock=false;state.follow=''
  }
  const shade=controlled(s,v.selected,v.betweenTicks||0)
  if(shade&&state.guiding!==shade.trip+':'+shade.run){
     state.spirit=true;state.guiding=shade.trip+':'+shade.run;state.held=false;state.follow='';state.watchBoat=false;state.lock=true;
     v.zoom=Math.max(v.zoom,1.35)
  }else if(!shade){state.spirit=false;delete state.guiding}
  const q = state.spirit?shade:state.watchBoat?{...sample(yacht.stops,now),trip:yacht.id}: state.follow && personPoint(s, city, s.people[state.follow], now);
  let altitude = storey(v.level)+(plot.lift||0);
  if(state.inspect&&!q){
    const viewing=city.plots.get(state.inspect)
    if(!viewing)stateClear(state);
    else if(viewing.id!==plot.id)altitude=viewing.lift||0
  }
  if (q) {
    const x = q.x - plot.x,
      z = q.z - plot.z;
    const distance = Math.hypot(x - v.x, z - v.z);
    const easing = v.opts.reducedMotion || distance > 28 || !dt ? 1 : 1 - Math.exp(-dt * (q.trip ? 13 : 8));
    v.x += easing * (x - v.x);
    v.z += easing * (z - v.z);
    if (q.lotId === plot.id && q.level !== undefined) v.level = q.level;
    altitude = q.height ?? 0;
    stateClear(state);
    state.look = q;
  } else state.look = null;
  state.height += (altitude - state.height) * (v.opts.reducedMotion || !dt ? 1 : 1 - Math.exp(-dt * 12));
  if (Math.abs(state.height - altitude) < 0.001) state.height = altitude;
  v.shiftY = (state.height - storey(v.level)-(plot.lift||0)) * 30;
  const at = centre(v, plot),
    height = state.height;
  const rect = {
    left: -v.cx / v.scale,
    right: (v.canvas.width - v.cx) / v.scale,
    top: -v.cy / v.scale,
    bottom: (v.canvas.height - v.cy) / v.scale,
  };
  const frame = {
    at,
    city,
    plot,
    dt,
    s,
    v,
    state,
    now,
    rect,
    height,
    trip,
    track,
    queue: [],
    labels: [],
    lights: [],
    layers: [],
    picks: [],
  };
  frame.project = (x, z, h = 0) => {
    const [u, w] = rotate(x - at.x, z - at.z, v.r);
    return [Math.round((u - w) * 24), Math.round((u + w) * 12 + (height - h) * 30)];
  };
  frame.visible = (x, y, w = 100, h = 150) =>
    x + w >= rect.left && x - w <= rect.right && y >= rect.top - h * 0.5 && y - h <= rect.bottom;
  frame.inverse = (x, y) => {
    const [u, w] = v.inverse(x - v.cx, y - v.cy - height * 30 * v.scale);
    return { x: at.x + u, z: at.z + w };
  };
  const corners = [
    [0, 0],
    [v.canvas.width, 0],
    [0, v.canvas.height],
    [v.canvas.width, v.canvas.height],
  ].map(([x, y]) => frame.inverse(x, y));
  frame.bounds = {
    x0: Math.min(...corners.map((p) => p.x)),
    x1: Math.max(...corners.map((p) => p.x)),
    z0: Math.min(...corners.map((p) => p.z)),
    z1: Math.max(...corners.map((p) => p.z)),
  };
  return frame;
}
