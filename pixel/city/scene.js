import {spirits} from './spirits'
import { cityAt, centerOf, channel } from '../../src/world/city/blocks';
import { bodyOf } from '../../src/world/city/body';
import {storeyAt,podium,frontStair} from './stacks'
import { cityCamera, storey } from './camera';
import { ground, lamps, addresses } from './streets';
import { traffic } from './traffic';
export { cityCamera, cityPan, moveReference, focusResident } from './camera';

// The floor art is static and can be quite detailed. Its origin is the centre
// of the parcel, independent of the camera. All moving people, doors, lights
// and props are sorted anew at the same scale as people in the street.
function free(entry) {
  if (entry?.image) entry.image.width = 1;
}
export function clearCity(v) {
  if (v.cityState) {
    for (const entry of v.cityState.cache.values()) free(entry);
    if (v.cityState.stamps) for (const img of v.cityState.stamps.values()) img.width = 1;
    delete v.cityState;
  }
  v.inCity = false;
  v.shiftY = 0;
  v.cityFrame = null;
}
function raster(frame, view, key) {
  const { state: st } = frame,
    lot = view.lot;
  let tile = st.cache.get(key);
  if (
    !tile ||
    tile.lot !== lot ||
    tile.r !== view.r ||
    tile.revision !== view.geometryRevision ||
    tile.terrain !== lot.terrain ||
    tile.floors !== lot.floors ||
    tile.snow !== lot.snowCover
  ) {
    if (tile) {
      st.size -= tile.bytes;
      free(tile);
    }
    const base = Object.assign(Object.create(view), {
      x: lot.width / 2,
      z: lot.depth / 2,
      shiftY: 0,
      grid: false,
      isolated: true,
      hits: [],
      visible: new Map(),
      bg: null,
    });
    base.background(true);
    const image = base.bg,
      bytes = image.width * image.height * 4;
    tile = {
      lot,
      image,
      bytes,
      r: view.r,
      revision: view.geometryRevision,
      terrain: lot.terrain,
      floors: lot.floors,
      snow: lot.snowCover,
    };
    st.size += bytes;
  }
  st.cache.delete(key);
  st.cache.set(key, tile);
  tile.used = st.round;
  return tile.image;
}
function recycle(frame) {
  const st = frame.state;
  const max = frame.v.opts.quality === 'low' ? 36 * 1024 * 1024 : 84 * 1024 * 1024;
  if (st.size > max) {
    for (const [key, tile] of st.cache) {
      if (tile.used === st.round) continue;
      st.cache.delete(key);
      st.size -= tile.bytes;
      free(tile);
      if (st.size <= max) break;
    }
  }
  for (const [key, view] of st.views) if (st.round > view.lastUsed + 8) st.views.delete(key);
}
function layer(frame, plot, level, below = false) {
  const { v, s, state: st, height, at } = frame,
    key = plot.id + ':' + level;
  let child = st.views.get(key);
  if (!child) {
    child = Object.create(v);
    st.views.set(key, child);
    child.fades = new Map();
  }
  const lot = plot.lot,
    base = storey(level)+(plot.lift||0);
  const main = lot.id === v.lot.id && level === v.level;
  const near = plot.id === st.look?.lotId || plot.id === v.lot.id;
  const wall = below ? 'up' : v.walls;
  Object.assign(child, {
    lot,
    level,
    shiftY: (height - base) * 30,
    x: at.x - plot.x,
    z: at.z - plot.z,
    base,
    cityPart: plot,
    ctx: v.g,
    lastUsed: st.round,
    walls: wall,
    roofs: below ? false : v.roofs,
    ghost: null,
    paint: null,
    build: null,
    grid: false,
    highlight: null,
    outline: null,
    inCity: true,
    menu: false,
    roofEdit: false,
    visible: v.visible,
    hits: {
      push(hit) {
        if (below) return;
        if (main) v.hits.push(hit);
        else v.hits.push({ ...hit, p: { ...hit.p, lotId: lot.id, cityLevel: level } });
      },
    },
  });
  const img = raster(frame, child, key);
  const [x, y] = frame.project(plot.x + lot.width / 2, plot.z + lot.depth / 2, base);
  // Only a shell is needed below an upper floor. The people downstairs
  // still animate and keep their own reservations and queues.
  v.ctx.drawImage(img, x - img.width / 2, y - img.height / 2);
  const queue = level === 0 && !below ? frame.queue : [];
  const contours = child.queueLot('live', frame.dt, frame.speed, queue);
  if(!below&&frame.shades)for(const e of frame.shades)if(e.level===level&&e.lot===lot.id)queue.push([e.y+9,e.paint,e.x])
  if (main) {
    v.precise = child.precise;
    v.onAir = child.onAir;
  }
  const entry = { view: child, plot, contours, near };
  frame.layers.push(entry);
  if (!below) frame.picks.push(entry);
  if (queue !== frame.queue) {
    flush(queue);
    child.drawTop('live');
    if (below) shadeFloor(child);
  }
  return entry;
}
function shadeFloor(view) {
  const { width, depth } = view.lot;
  view.tile(0, 0, width, depth, 'rgba(39,44,74,.18)');
}
function flush(queue) {
  queue.sort((a, b) => a[0] - b[0]);
  for (const task of queue) task[1]();
}
function chooseLevel(f, plot) {
  const { v, state } = f;
  if (plot === f.plot) return v.level;
  if (state.look?.lotId === plot.id) return state.look.level ?? 0;
  if (v.walls === 'up' && v.roofs) return Math.max(0, plot.lot.levels - 1);
  return 0;
}
function inFrame(f, p) {
  const q = centerOf(p),
    [x, y] = f.project(q.x, q.z,p.lift||0);
  const margin = (p.lot.width + p.lot.depth) * 12;
  const u = Math.abs(p.lot.width - p.lot.depth) * 6;
  if (
    x + margin + 174 < f.rect.left ||
    x - margin - 174 > f.rect.right ||
    y + margin * 0.5 + 136 < f.rect.top ||
    y - margin * 0.5 - 210 - 90 * p.lot.levels > f.rect.bottom
  )
    return false;
  return (
    p.x < f.bounds.x1 + 13 &&
    p.right > f.bounds.x0 - 13 &&
    p.z < f.bounds.z1 + 13 &&
    p.bottom > f.bounds.z0 - 13
  );
}
export function drawCity(v, dt, speed) {
  const f = cityCamera(v, dt);
  f.speed = speed;
  const { s, city, state: st, plot, queue, at } = f,
    g = v.ctx;
  st.round++;
  v.cityFrame = f;
  g.setTransform(v.scale, 0, 0, v.scale, v.cx, v.cy);
  g.imageSmoothingEnabled = false;
  const visible = [];
  for(const p of city.plots.values())if(!p.root){
    const show=p.steps?storeyAt(f,p):p;
    if(inFrame(f,show)||(show!==p&&inFrame(f,p)))visible.push(show)
  }
  f.visiblePlots = visible;
  ground(f);
  traffic(f);
  spirits(f)
  // The cut faces conceal the props behind them. A tree on the far
  // pavement should never be drawn through an upper apartment.
  const sides=visible.filter(q=>q.lift).map(q=>{
    const corners=[f.project(q.x,q.z),f.project(q.right,q.z),f.project(q.x,q.bottom),f.project(q.right,q.bottom)];
    return {width:Math.min(...corners.map(a=>a[0])),right:Math.max(...corners.map(a=>a[0])),front:corners.sort((a,b)=>b[1]-a[1])[0],rise:q.lift};
  });
  if(sides.length){
    const under=(x,y)=>sides.some(({width,right,front,rise})=>x>=width-8&&x<=right+8&&y<front[1]-Math.abs(front[0]-x)*.5+(rise<0?92:0));
    const back=[];
    for(let i=queue.length-1;i>=0;i--)if(under(queue[i][2],queue[i][0]))back.push(...queue.splice(i,1));
    flush(back);
    f.lights=f.lights.filter(([x,y])=>!under(x,y+64))
  }
  const upper = [];
  for (const p of visible) {
    if(p.lift)podium(f,p)
    const level = chooseLevel(f, p);
    if (level > 0 && level !== 4) {
      upper.push([p, level]);
      continue;
    }
    layer(f, p, level);
  }
  for(const p of visible)if(p.steps)frontStair(f,p);
  for(const trail of f.trails??[])trail();
  flush(queue);
  for (const entry of f.layers) if (!entry.view.level) entry.view.drawTop('live');
  for (const [p, level] of upper) {
    for (let i = 0; i <= level; i++) layer(f, p, i, i < level);
  }
  v.weather(f.layers, (n) => lamps(f, n));
  addresses(f);
  recycle(f);
  v.dirty = false;
}
function hitOrder(v, hits, cycle) {
  // When the foreground has faded, the item the player can see takes
  // precedence, but repeated taps can still reach the transparent shape.
  hits.sort((a,b)=>Number(!!a.obscured)-Number(!!b.obscured))
  const key = hits.map((h) => JSON.stringify(h.p)).join();
  // A hover, accessibility probe or camera reveal must never count as a tap.
  if (!cycle) return hits[0].p;
  const now = performance.now();
  v.pickIndex = v.pickKey === key && now - v.lastPick < 1400 ? (v.pickIndex + 1) % hits.length : 0;
  v.lastPick = now;
  v.pickKey = key;
  return hits[v.pickIndex].p;
}
export function cityPick(v, x, y, cycle) {
  const f = v.cityFrame;
  if (!f) return { kind: 'none' };
  const u = (x - v.cx) / v.scale,
    w = (y - v.cy) / v.scale;
  const hits = v.hits.filter((h) => h.test(u, w)).reverse();
  if (hits.length) return hitOrder(v, hits, cycle);
  if (cycle) v.pickKey = undefined;
  const q = f.inverse(x, y);
  const addressed = cityAt(f.city, q);
  for (const { plot, view } of f.picks.slice().reverse()) {
    if (!view.level && !plot.root && addressed !== plot && !plot.lot.elevations && !plot.lot.platforms?.length) continue;
    const pos = view.groundPointAt(x, y);
    if (pos.x < 0 || pos.z < 0 || pos.x >= plot.lot.width || pos.z >= plot.lot.depth) continue;
    const tile = { x: Math.floor(pos.x), z: Math.floor(pos.z) };
    if (
      view.precise ||
      view.lot.strokes ||
      view.lot.platforms?.length ||
      view.lot.flights?.length ||
      view.lot.patches?.length
    )
      tile.at = pos;
    return { kind: 'floor', tile, level: view.level, ...(plot === f.plot ? {} : { lotId: plot.id }) };
  }
  if (channel(q)) return v.lot.id===f.s.journal?.square?.books.town?.t.site2
     ? {kind:'sea',at:q} : {kind:'none'};
  return { kind: 'street', at: q };
}
