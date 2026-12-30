import {storyAt} from './stories/director'
import {tableItem} from './stories/plates'
import {workAt,workSurface} from './stories/counter'
import {drawPerformance,drawArms} from './stories/actor'
import {foilPose,equipment as fencingKit} from './foil'
import {inSpring} from '../src/world/baths'
import {spaPose,spaDetails} from './baths'
import {trekClip,climbingKit} from './ridge'
import {elevation,snowKit,snowClip} from './piste'
import {insideTent} from './camps'
import {airborne} from '../src/world/flightPlan'
import {tuckIn} from './duvet'
import {canopy} from './canopy';
import {sculpt} from './miniatures';
import {footHeight,holesOnFloor,terrace,stepDraft} from './steps';
import {contains,point} from '../src/world/free/math';
import {equipment} from './brigade'
import {carried,supported} from '../src/world/free/fit';
import { flatten } from '../src/world/free/math';
import { sketches } from '../src/building/sketch';
import { trace,guideGrid,preview as freePreview,surfaces,contourScene,freeWalls,sunlight,clipLamp} from './contours';
import {joinery} from '../src/world/woodshop'
import {pixelMesh,printSurface} from './mesh';
import {footprint,poseOf,localToWorld} from '../src/world/free/pose';
import {creature} from './fieldGuide'
import {onLane} from '../src/life/square/tenpin'
import {artOf,jewellery} from '../src/world/handmade'
import {inkPainter} from './ink'
import {actionProps,characterDetails,yard} from './square'
import {roofDraft} from '../src/building/roofDraft'
import {summer,details,bag,bench,benchPlan} from './summer'
import {sitting,foreground} from './seating'
import {broadcasts,drawScreen} from './screens'
import {drawCity,cityPick,cityPan,moveReference,focusResident,clearCity,cityCamera} from './city/scene';
import {bodyOf,postOf} from '../src/world/city/body';
import {outside,seatMotion,activityClip,drawClip,umbrella,relay,guideHands} from './quarter'
import {dayPart,phase} from '../src/life/arc'
import { computeMood } from '../src/sim/mood';
import { segment } from '../src/world/chamfer';
import {motion,pose,tableFrame,clubStand} from './motion'
import {rail,bodies as gateBodies} from './rails'
import {localProduce} from './produce'
import {localAnimals} from './animals'
import { dressingRoom } from './studio.js';
import models from './models.json';
import { avatar, canvas, clamp, images, loadImages, Portraits, tone, rgb } from './figures';
export { portraitKey } from './figures';
import { currentOutfit, outfitFor } from '../src/characters/outfits';
import { rotatedSize } from '../src/core/geometry';
import { parseEdgeKey } from '../src/core/ids';
import { TERRAIN_PAINTS, ROOF_FINISHES } from '../src/content/exterior';
const wallImages=new Map();
const V = (x, z, r) =>
  [
    [x, z],
    [z, -x],
    [-x, -z],
    [-z, x],
  ][r];
const hash = (x, z) => (((x * 73856093) ^ (z * 19349663)) >>> 0) % 997;
const shade = (color, k) => 'rgb(' + tone(color, k).join(',') + ')';
function colors(d, p) {
  return (d?.palettes.find((q) => q.id === p) || d?.palettes[0])?.colors || ['#dc996c', '#efba85', '#ac674b'];
}
export function surfaceThumbnail(d, p) {
  const c = canvas(60, 60),
    g = c.getContext('2d'),
    a = colors(d, p);
  for (let y = 0; y < 60; y += 10)
    for (let x = 0; x < 60; x += 20) {
      g.fillStyle = a[(y / 10 + x / 20) % Math.min(a.length, 2)];
      g.fillRect(x, y, 20, 10);
      g.strokeStyle = '#46252328';
      g.strokeRect(x, y, 20, 10);
    }
  return c.toDataURL();
}
const actors = { baby: 0.55, toddler: 0.65, child: 0.78, teen: 0.92, youngAdult: 1, adult: 1, elder: 0.96 };
const special = { 'stair-straight-basic': 'stair-oak-closed', 'sun-lounger': 'chair-deck' };
export class GameView {
  displayed = null;
  lot = null;
  selected = null;
  highlight = null;
  clock = 0;
  r = 0;
  z = 11;
  x = 12;
  zoom = 1;
  level = 0;
  /** @type {import('../src/game/api').CutawayMode} */
  walls = 'cutaway';
  roofs = false;
  roofEdit = false;
  inset = { left: 0, right: 0, top: 0, bottom: 0 };
  sprites = new Map();
  thumbs = new Map();
  bubbles = new Map();
  poses = new Map();
  portraitRenderer = new Portraits();
  objectAssets = { loadedCount: Object.keys(models).length };
  openingThumbs = { request: (id) => ART[id.includes('window') ? 'window' : 'door'] };
  creatorScene = {
    view: 'front',
    angle: 0,
    zoomFactor: 1,
    person: null,
    show: (p, opts) => {
      this.creatorScene.person = p;
      this.creatorScene.opts = opts;
    },
    hide: () => {
      // Returning to the same person or mirror starts a new tap, even in front of a wall.
      this.pickKey = undefined;
      this.creatorScene.person = null;
      this.creatorScene.zoomFactor = 1;
    },
    setView: (view) => {
      this.creatorScene.view = view;
      this.creatorScene.angle = 0;
      this.creatorScene.zoomFactor = 1;
    },
    rotate: (d) => {
      this.creatorScene.angle += d;
    },
    zoom: (f) => {
      this.creatorScene.zoomFactor = clamp(this.creatorScene.zoomFactor * f, 0.55, 2.4);
    },
  };
  rig = {
    setYawStep: (i) => {
      this.r = (i + 4) % 4;
    },
    rotate: (d) => {
      this.r = (this.r + d + 4) % 4;
      this.dirty = true;
    },
    pan: (dx, dy) => {
      const a = this.inverse(dx, dy);
      if(this.inCity){cityPan(this,-a[0],-a[1]);return;}
      this.x = clamp(this.x - a[0], -2, this.lot.width + 2);
      this.z = clamp(this.z - a[1], -2, this.lot.depth + 2);
      this.dirty = true;
    },
    zoomAt: (f, x, y) => {
      const a = this.groundPointAt(x, y);
      this.zoom = clamp(this.zoom * f, this.inCity ? .245 : .48, 4.2);
      this.resize();
      const b = this.groundPointAt(x, y);
      if (a && b) {
        this.x += a.x - b.x;
        this.z += a.z - b.z;
      }
      this.dirty = true;
    },
  };
  constructor(el, db, overlay, opts) {
    this.canvas = el;
    this.content = db;
    this.opts = opts;
    this.g = el.getContext('2d', { alpha: false });
    this.hits = [];
    this.visible = new Map();
    this.performances = new Map();
    this.dirty = true;
    this.resize();
  }
  async load() {
    await loadImages();
    const c = canvas(images.atlas.width, images.atlas.height),
      g = c.getContext('2d');
    g.drawImage(images.atlas, 0, 0);
    this.atlas = g.getImageData(0, 0, c.width, c.height).data;
    this.loaded = true;
  }
  materialSample(o,facings,rotation){
    const id=o.defId,model=models[id]||models[special[id]],def=this.content.objects[id];
    if(!model||!def)return;
    const pose={...poseOf(o,def.footprint),angle:rotation*90};
    const out=this.furniture(id,rotation,o.finishes,o.dyes,0,undefined,pose,undefined,facings,0);
    if(!out.parts)return;
    const inks=model.mats.map(([name,color])=>{
        const area=def.finishes?.find(t=>t.materials.includes(name));
        const sw=area?.swatches.find(s=>s.id===o.finishes?.[area.id]);
        const shade=dyesFor(o.dyes,def,area);
        return shade||sw?.color||'#'+color.map(n=>Math.max(0,Math.min(255,n)).toString(16).padStart(2,'0')).join('');
    });
    function dyesFor(d,def,area){return d&&(area||!def.finishes?.length)?(def.finishes.indexOf(area)%2===1?d.detail:d.body):undefined}
    const regions=model.mats.map(([m])=>def.finishes?.find(f=>f.materials.includes(m))?.id);
    return {image:out.c,inks,regions,parts:out.parts};
  }
  furniture(id, r, finish = {}, dyes, frame=0, rails, pose, design,facings,view=this.r) {
    const key = (facings?.length?JSON.stringify(facings):'')+(design?JSON.stringify(design):'') + (pose?view+':'+[pose.angle,pose.sx,pose.sz,pose.sy,Number(pose.flip)].join('_')+':':'') + id + r + ':'+frame+ (rails?rails.tiles+rails.stops+rails.alternate:'')+ JSON.stringify(finish) + (dyes ? dyes.body + dyes.detail : '');
    if (this.sprites.has(key)) return this.sprites.get(key);
    if(design||id.startsWith('square-')||['stair-landing','stair-straight-basic','model-railway','billiard-table','picnic-blanket','snowman','kite','pot-handmade'].includes(id)){
      const out=sculpt(this.content.objects[id],pose,pose?this.r:r,frame,dyes,rails,design,finish)
      if(out){
        if(this.sprites.size>950)this.sprites.clear()
        this.sprites.set(key,out)
        return out
      }
    }
    const custom = images['prop-' + id];
    if (custom) {
      const w = custom.width,
        h = custom.height,
        c = canvas(w, h),
        g = c.getContext('2d');
      if (r % 2) {
        g.translate(w, 0);
        g.scale(-1, 1);
      }
      g.drawImage(custom, 0, 0);
      if (dyes) {
        const im = g.getImageData(0, 0, w, h),
          data = im.data;
        for (let i = 0; i < data.length; i += 4) {
          if (!data[i + 3]) continue;
          const value = (data[i] + data[i + 1] + data[i + 2]) / 3;
          if (value < 48 || value > 241) continue;
          const ink = data[i + 2] > data[i] ? dyes.detail : dyes.body;
          data.set(tone(ink, 0.22 + value / 215), i);
        }
        g.putImageData(im, 0, 0);
      }
      const out = { c, w, h, dx: -50, dy: -54, mask: g.getImageData(0, 0, w, h).data };
      this.sprites.set(key, out);
      return out;
    }
    const model = models[id] || models[special[id]] || models['plant-potted'];
    const name=models[id]?id:special[id];
    const mesh=pose&&name&&pixelMesh(this.content.objects[name],pose,view,undefined,facings);
    const [dx, dy, w, h, u, v] = mesh?[mesh.dx,mesh.dy,mesh.w,mesh.h,0,0]:model.frames[r],
      c = canvas(w, h),
      g = c.getContext('2d'),
      im = g.createImageData(w, h);
    const def = this.content.objects[id],
      pal = [[0, 0, 0, 0]];
    for (let [name, color] of model.mats) {
      const region = def?.finishes?.find((t) => t.materials.includes(name));
      const sw = region?.swatches.find((s) => s.id === finish[region.id]);
      if (sw) color = rgb(sw.color);
      if (dyes && (region || !def.finishes.length)) {
        const accent = region ? def.finishes.indexOf(region) % 2 : pal.length > 9;
        color = rgb(accent ? dyes.detail : dyes.body);
      }
      const mean = (color[0] + color[1] + color[2]) / 3;
      color = color.map((n) => clamp(mean + (n - mean) * 1.24, 0, 255));
      for (let k = 0; k < 8; k++)
        pal.push([...tone(color, [0.46, 0.54, 0.64, 0.73, 0.85, 0.96, 1.08, 1.2][k]), 255]);
    }
    pal[255] = [72, 41, 46, 255];
    const prints=mesh?.uv?new Map(facings.map(f=>[f.part,{
       scale:100/f.cm,reverse:f.reverse,
       ink:f.pixels?Array.from({length:144},(_,i)=>rgb('#'+f.pixels.slice(i*6,i*6+6))):[rgb(f.ink)]
    }])):null;
    const texel=v=>Math.floor((v+.5-Math.floor(v+.5))*12);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const k = ((v + j) * 2048 + u + i) * 4,
          idx = mesh?mesh.idx[j*w+i]:this.atlas[k];
        if (!idx) continue;
        let pixel = pal[idx];
        if (idx !== 255) {
          const layer=prints?.get((idx-1)>>3);
          if(layer){
            const pos=(j*w+i)*2,u=texel(mesh.uv[pos]*layer.scale*(layer.reverse?-1:1)),v=texel(mesh.uv[pos+1]*layer.scale);
            const ink=layer.ink[12*v+u]||layer.ink[0];
            pixel=[...tone(ink,[.46,.54,.64,.73,.85,.96,1.08,1.2][(idx-1)%8]),255];
          }
          const above = mesh?mesh.idx[(j-1)*w+i]:this.atlas[k - 8192],
            below = mesh?mesh.idx[(j+1)*w+i]:this.atlas[k + 8192];
          if (below > 0 && below < 255 && Math.abs(idx - below) >= 8) pixel = [...tone(pixel, 0.75), 255];
          else if (above === 255) pixel = [...tone(pixel, 1.12), 255];
        }
        im.data.set(pixel, (j * w + i) * 4);
      }
    g.putImageData(im, 0, 0);
    const out = { c, dx, dy, w, h, mask: im.data, layers:mesh?.layers, parts:mesh?.idx };
    if (this.sprites.size > 950) this.sprites.clear();
    this.sprites.set(key, out);
    return out;
  }
  thumbnail(id) {
    if (!this.loaded) return '';
    if (!this.thumbs.has(id)) this.thumbs.set(id, this.furniture(id, 0).c.toDataURL());
    return this.thumbs.get(id);
  }
  // Draw a miniature on its own canvas, sharing only the loaded atlas and sprite cache.
  // No changes to the camera, picking buffers or people in the live scene.
  blueprint(a, level = 0, rotation = 0, roof = false, night = false, isolated = false) {
    const c = canvas(540, 330);
    if (!this.loaded) return c;
    const lot = {
      width: a.width,
      depth: a.depth,
      floors: {},
      walls: {},
      objects: {},
      openings: {},
      roofs: a.roofs,
      pools: a.pools,
      fences: a.fences,
      terrain: a.terrain,
      strokes:Object.fromEntries((a.strokes||[]).map((w,i)=>['m'+i,{...w,id:'m'+i,insets:w.insets.map((o,j)=>({...o,id:'m'+i+'f'+j}))}])),
      patches:a.patches,
      platforms:a.platforms,flights:a.flights,
      elevations:a.terrainHeights?.length?Object.fromEntries(a.terrainHeights.map(q=>[[q.level,q.x,q.z].join(':'),q.offset])):a.elevations,
    };
    const edge = (w) => [w.level, w.dir, w.x, w.z].join(':');
    for (const t of a.cells) if (t.finish) lot.floors[[t.level, t.x, t.z].join(':')] = t.finish;
    for (const w of a.walls) lot.walls[edge(w)] = { ...w, id: edge(w) };
    for (const [i, o] of a.openings.entries()) lot.openings[i] = { ...o, wallId: edge(o) };
    for (const [i, o] of a.objects.entries()) {
      const def = this.content.objects[o.defId];
      const supporter =
        def?.layer === 'surface' &&
        a.objects.findIndex((p) => {
          const other = this.content.objects[p.defId];
          if (other?.layer !== 'floor' || o.level !== p.level) return false;
          if(p.pose||o.pose)return supported(footprint(o,def.footprint),p,other);
          const { w, d } = rotatedSize(other.footprint, p.rot);
          return o.x >= p.x && o.z >= p.z && o.x < p.x + w && o.z < p.z + d;
        });
      lot.objects[i] = {
        ...o,
        id: String(i),
        condition: {},
        supportId: supporter !== false && supporter >= 0 ? String(supporter) : undefined,
      };
    }
    const size = lot.width + lot.depth;
    const peak = roof
      ? Math.max(
          0,
          ...(a.roofs || [])
            .filter((r) => r.level === level)
            .map((r) => Math.min(r.x1 - r.x0, r.z1 - r.z0) * 15 * Math.tan((r.pitch * Math.PI) / 180)),
        )
      : 0;
    const stack = level * 62;
    const scale = Math.min(1.75, c.width / (24 * size + 28), c.height / (12 * size + 110 + peak + stack));
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const sample = Object.assign(Object.create(GameView.prototype), {
      loaded: true,
      canvas:c,
      inCity:false,
      dirty: true,
      content: this.content,
      opts: this.opts,
      atlas: this.atlas,
      sprites: this.sprites,
      clock: 0,
      r: rotation,
      level,
      walls: roof ? 'up' : 'cutaway',
      roofs: roof,
      x: lot.width / 2,
      z: lot.depth / 2,
      lot,
      displayed: { people: {}, items: {}, clock: { minutes: night ? 1320 : 720 } },
      visible: new Map(),
      performances: new Map(),
      bubbles: new Map(),
      isolated,
      scale,
      g,
      cx: c.width / 2,
      cy: Math.round(c.height / 2 + (38 + (peak - stack) / 2) * scale),
      resize() {},
      menu: !night,
    });
    sample.render('live', 0);
    sample.bg.width = 1;
    return c;
  }
  setWorld(w, force) {
    const sameWorld=w===this.displayed;
    this.displayed = w;
    const lot = w?.lots[w.activeLotId];
    if (lot !== this.lot || force) {
      if(sameWorld&&this.inCity&&lot&&this.lot&&lot.id!==this.lot.id){
        moveReference(this,lot);
        this.lot=lot;this.dirty=true;return;
      }
      if(!sameWorld)clearCity(this);
      this.lot = lot;
      this.level = 0;
      this.bubbles.clear();
      this.poses.clear();
      this.frameLot();
      this.dirty = true;
    }
  }
  setOrbit(on) {
    this.menu = on;
    this.dirty = true;
  }
  setSelected(id) {
    this.selected = id;
  }
  setObjectHighlight(id) {
    this.highlight = id;
  }
  setPlacement(p) {
    this.ghost = p;
  }
  setPaintPreview(h, f, ok) {
    this.paint = h;
    this.paintOK = ok;
  }
  setBuildPreview(h, ok) {
    this.build = h;
    this.buildOK = ok;
  }
  setRoomOutline(o) {
    this.outline = o;
  }
  setBuildGrid(v) {
    this.grid = v;
    this.dirty = true;
  }
  setActiveLevel(l) {
    if(this.inCity&&this.level!==l&&this.cityState&&!this.following){
      this.cityState.follow='';this.cityState.lock=false;
    }
    this.level = clamp(l, 0, 4);
    this.dirty = true;
  }
  getActiveLevel() {
    return this.level;
  }
  levelCount() {
    return this.lot?.levels || 1;
  }
  getCutaway() {
    return this.walls;
  }
  setCutaway(mode) {
    this.walls = mode;
    this.dirty = true;
  }
  getRoofsVisible() {
    return this.roofs;
  }
  setRoofsVisible(on) {
    this.roofs = on;
    this.dirty = true;
  }
  setRoofEdit(on) {
    this.roofEdit = on;
  }
  applyOptions(opts) {
    this.opts = opts;
  }
  async setCharacterStyle() {
    this.poses.clear();
  }
  onTicks() {}
  lotChanged() {
    this.geometryRevision=(this.geometryRevision||0)+1;
    this.dirty = true;
  }
  itemsChanged() {}
  objectConditionChanged() {}
  personChanged(id) {
    this.poses.delete(id);
  }
  say(id, line) {
    this.bubbles.set(id, { text: line, end: this.clock + clamp(line.length / 16, 3, 6) });
  }
  // Measure only when the line appears or the player rotates the screen.
  speechLines(text, limit) {
    const lines = [];
    const measure = (s) => this.ctx.measureText(s).width;
    let line = '';
    for (const word of text.split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (line && measure(next) > limit) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);
    if (lines.length > 3) {
      lines.length = 3;
      lines[2] = lines[2].replace(/[,.:;!?]$/, '') + '…';
    }
    return { lines, limit, width: Math.min(limit, Math.ceil(Math.max(...lines.map(measure)))) + 18 };
  }
  stats() {
    return { drawCalls: this.hits.length, triangles: 0, geometries: 0, textures: this.sprites.size };
  }
  dispose() {
    clearCity(this);
    this.sprites.clear();
    this.thumbs.clear();
  }
  setInsets(i) {
    this.inset = { ...i };
    this.dirty = true;
  }
  frameLot() {
    this.x = (this.lot?.width || 24) / 2;
    this.z = (this.lot?.depth || 24) / 2 - 0.8;
    this.zoom = 1;
    this.dirty = true;
  }
  personPosition(id) {
    const t = bodyOf(this.displayed?.people[id]);
    return t && t.lotId === this.lot?.id ? t : null;
  }
  personLevel(id) {
    return this.personPosition(id)?.level ?? null;
  }
  focusPlot(id){
    if(!this.inCity||!this.cityFrame)return;
    const plot=this.cityFrame.city.plots.get(id);
    if(!plot)return;
    cityPan(this,0,0);
    this.cityState.inspect=id;
    const here=this.cityFrame.plot;
    this.x=plot.x+plot.lot.width/2-here.x;
    this.z=plot.z+plot.lot.depth/2-.8-here.z;
    this.zoom=Math.max(.93,this.zoom);
    this.dirty=true;
  }
  focusResident(id) {
    return this.inCity&&focusResident(this,id);
  }
  focusOn(x, z, close) {
    if(this.inCity)cityPan(this,0,0);
    this.x = x;
    this.z = z;
    if (close) this.zoom = Math.max(this.zoom, 1.55);
    this.dirty = true;
  }
  reveal(p) {
    if (!p) return;
    const obj = this.lot?.objects[p.objectId] || p.tile || p;
    if (obj.x != null) {
      const pt = this.worldToScreen(obj.x, 0, obj.z);
      if (!pt.visible) this.focusOn(obj.x, obj.z, false);
    }
  }
  resize() {
    const c = this.canvas,
      w = c.clientWidth,
      h = c.clientHeight;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
      this.dirty = true;
    }
    const i = this.inset;
    let left = i.left || 0,
      right = i.right || 0,
      top = i.top || 0,
      bottom = i.bottom || 0;
    if (this.menu && !this.creatorScene.person) {
      const card = document.querySelector('.menu-card')?.getBoundingClientRect();
      if (w > h) {
        left = card?.right || w * 0.3;
        right = 0;
        top = bottom = 0;
      } else {
        left = right = top = 0;
        bottom = card ? h - card.top : h * 0.45;
      }
    }
    this.cx = Math.round((w + left - right) / 2);
    this.cy = Math.round((h + top - bottom) / 2);
    this.aw = Math.max(200, w - left - right);
    this.ah = Math.max(this.creatorScene.person ? 80 : 150, h - top - bottom);
    this.scale = Math.max(0.65, Math.min(this.aw / 716, this.ah / 490)) * this.zoom;
    this.g.imageSmoothingEnabled = false;
  }
  terrainHeight(x,z) {
    const heights=this.lot?.elevations
    if(!heights)return 0
    const ix=Math.floor(x-.5),iz=Math.floor(z-.5),tx=x-.5-ix,tz=z-.5-iz
    const h=(dx,dz)=>clamp(heights[this.level+':'+(ix+dx)+':'+(iz+dz)]||0,-4,4)
    return .3*((1-tz)*((1-tx)*h(0,0)+tx*h(1,0))+tz*((1-tx)*h(0,1)+tx*h(1,1)))
  }
  project(x, z, y = 0) {
    if(this.lot?.elevations)y+=this.terrainHeight(x,z)
    if(this.lot?.platforms?.length)y+=footHeight(this,x,z)
    const [u, v] = V(x - this.x, z - this.z, this.r);
    return [Math.round((u - v) * 24), Math.round((u + v) * 12 - y * 30+(this.shiftY||0))];
  }
  inverse(dx, dy) {
    return V((dy / 24 + dx / 48) / this.scale, (dy / 24 - dx / 48) / this.scale, (4 - this.r) % 4);
  }
  groundPointAt(x, y) {
    y-=(this.shiftY||0)*this.scale;
    let [u, v] = this.inverse(x - this.cx, y - this.cy);
    if(this.lot?.elevations)for(let i=0;i<5;i++){
      const dy=this.terrainHeight(this.x+u,this.z+v)*30*this.scale
      ;[u,v]=this.inverse(x-this.cx,y-this.cy+dy)
    }
    if(this.lot?.platforms?.length){
      // Check top faces in front-to-back order. A sunken room is visible
      // only through its opening on the datum plane.
      const base=point(this.x+u,this.z+v);
      for(const p of this.lot.platforms){
        if(p.level!==this.level||p.height<0&&!contains(p.rings,base))continue;
        const [i,j]=this.inverse(x-this.cx,y-this.cy+p.height*30*this.scale);
        const q=point(this.x+i,this.z+j);
        if(contains(p.rings,q))return q;
      }
    }
    return { x: this.x + u, z: this.z + v };
  }
  tileAt(x, y) {
    const p = this.groundPointAt(x, y);
    if (!this.lot || p.x < 0 || p.z < 0 || p.x >= this.lot.width || p.z >= this.lot.depth) return null;
    return { x: Math.floor(p.x), z: Math.floor(p.z) };
  }
  worldToScreen(x, y, z) {
    const [u, v] = this.project(x, z, y);
    return this.screen(u, v);
  }
  screen(u, v) {
    const x = this.cx + u * this.scale,
      y = this.cy + v * this.scale;
    return { x, y, visible: Math.abs(x - this.cx) < this.aw / 2 && Math.abs(y - this.cy) < this.ah / 2 };
  }
  anchorOf(p) {
    const key = p.personId || p.objectId || p.itemId || p.wallId;
    const anchor = this.visible.get(key);
    if (anchor) return this.screen(...anchor);
    if(p.tile&&p.lotId&&this.cityFrame){
       const child=this.cityFrame.picks.find(e=>e.plot.id===p.lotId)?.view;
       if(child)return child.worldToScreen(p.tile.at?.x??p.tile.x+.5,0,p.tile.at?.z??p.tile.z+.5);
    }
    if(p.tile?.at)return this.worldToScreen(p.tile.at.x,0,p.tile.at.z);
    if (p.tile) return this.worldToScreen(p.tile.x + 0.5, 0, p.tile.z + 0.5);
    return null;
  }
  pick(x, y, mode, cycle) {
    if(this.inCity&&mode==='live')return cityPick(this,x,y,cycle);
    const u = (x - this.cx) / this.scale,
      v = (y - this.cy) / this.scale;
    const hits = this.hits
      .filter((h) => h.test(u, v) && (mode === 'live' || h.p.kind !== 'person'))
      .reverse();
    if (hits.length) {
      if(mode==='live')hits.sort((a,b)=>Number(!!a.obscured)-Number(!!b.obscured))
      const key = hits.map((h) => JSON.stringify(h.p)).join();
      if (!cycle) return hits[0].p;
      const now = performance.now();
      this.pickIndex = this.pickKey === key && now - this.lastPick < 1400 ? (this.pickIndex + 1) % hits.length : 0;
      this.lastPick = now;
      this.pickKey = key;
      return hits[this.pickIndex].p;
    }
    if(cycle)this.pickKey=undefined;
    const tile = this.tileAt(x, y);
    if(tile&&mode!=='buy'&&(this.lot?.strokes||this.lot?.patches?.length||this.lot?.platforms?.length||this.lot?.flights?.length||this.precise))tile.at=this.groundPointAt(x,y);
    return tile ? { kind: 'floor', tile, level: this.level } : { kind: 'none' };
  }
  box(x, y, w, h, color) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }
  oval(x, y, w, h, color) {
    const g = this.ctx;
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    g.fill();
  }
  poly(arr, c, stroke) {
    const g = this.ctx;
    g.beginPath();
    arr.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fillStyle = c;
    g.fill();
    if (stroke) {
      g.strokeStyle = stroke;
      g.stroke();
    }
  }
  tile(x, z, w, d, c, stroke, y = 0) {
    this.poly(
      [
        [x, z],
        [x + w, z],
        [x + w, z + d],
        [x, z + d],
      ].map(([a, b]) => this.project(a, b, y)),
      c,
      stroke,
    );
  }
  line(x, y, a, b, c) {
    const steps = Math.max(Math.abs(a - x), Math.abs(b - y), 1);
    for (let i = 0; i <= steps; i++) this.box(x + ((a - x) * i) / steps, y + ((b - y) * i) / steps, 1, 1, c);
  }

  floorTile(x,z,f){
    const seed=hash(x,z);
        if (f) {
          const d = this.content.floorDesigns[f.designId],
            pal = f.tint ? [f.tint, shade(f.tint, 0.82)] : colors(d, f.paletteId),
            s = f.pattern || f.designId;
          if (/wood|plank|pine|oak|timber|board|parquet/.test(s)) {
            const base = !f.tint && s === 'oak-planks' && f.paletteId === 'natural-oak' ? '#f7ba7e' : pal[0];
            for (let j = 0; j < 4; j++) {
              const light = 0.93 + ((j * 7 + seed) % 5) * 0.032;
              this.tile(x, z + j / 4, 1, 0.25, shade(base, light), '#88432748');
              const p = this.project(x + 0.06, z + j / 4 + 0.06);
              this.line(...p, p[0] + 20, p[1] + 10, '#fff6b456');
            }
          } else if (/tile|mosaic|stone|check|hex/.test(s)) {
            const a = !f.tint && s === 'checker-tile' ? ['#ffe9c2', '#ebbb95'] : pal;
            for (let j = 0; j < 2; j++)
              for (let k = 0; k < 2; k++)
                this.tile(x + j / 2, z + k / 2, 0.5, 0.5, a[(j + k) % Math.min(2, a.length)], '#793b342a');
          } else this.tile(x, z, 1, 1, shade(pal[0], 0.99 + 0.02 * (seed % 3)), '#49302a20');
        }
  }

  background(compact=false) {
    // Cache the lot at native resolution. Reuse it across animation ticks and zoom.
    const lot = this.lot,
      span=lot.width+lot.depth,
      w=compact?span*24+96:2048,h=compact?span*12+220:1400,
      base = canvas(w,h),
      g = base.getContext('2d');
    this.ctx = g;
    this.deckLevel=0;
    g.translate(w/2,h/2);
    g.imageSmoothingEnabled = false;
    const [u, v] = this.project(lot.width / 2, lot.depth / 2);
    if (!this.isolated&&!compact) {
      for (let i = -4; i <= 4; i++)
        for (let j = -3; j <= 3; j++) g.drawImage(images.meadow, u + i * 512, v + j * 512);
      const clearing = 24 * Math.max(lot.width, lot.depth) + 24;
      for (let y = -1050; y <= 1100; y += 45)
        for (let x = -1550; x <= 1550; x += 56) {
          const h = hash(x, y),
            dx = x + (h % 37),
            dy = y + (h % 25);
          if (Math.abs(dx) + 2 * Math.abs(dy) < (dy < 0 ? clearing + 10 : clearing + 145)) continue;
          g.drawImage(images['tree' + (h % 5)], u + dx - 58, v + dy - 115);
        }
      for (let i = 0; i < 110; i++) {
        const h = hash(i + 1, 19),
          dx = (h % 2 ? 1 : -1) * ((h % 520) + 50),
          dy = ((i % 2 ? 1 : -1) * (clearing - Math.abs(dx))) / 2;
        g.drawImage(images['bush' + (h % 5)], Math.round(u + dx - 30), Math.round(v + dy - 40));
      }
    }
    if (Object.values(this.displayed?.journal?.city?.cellars || {}).includes(lot.id)) {
      if(!compact)this.box(-1024, -700, 2048, 1400, '#493039');
      this.tile(0, 0, lot.width, lot.depth, '#654444', '#a06546');
      for (let i = 0; i < lot.depth; i++)
        for (let j = 0; j < lot.width; j++) if ((i + j) % 2 === 0) this.tile(i, j, 1, 1, '#694947');
    }
    if(lot.basement&&this.level===4){
      if(!compact)this.box(-1024,-700,2048,1400,'#493039')
      this.tile(0,0,lot.width,lot.depth,'#654444','#a06546')
    }else if (this.level > 0&&!compact) {
      // Ground the selected storey in the rest of the house. Each lower floor is
      // drawn just once per camera/lot change, with its own picking buffers.
      const lower = Object.assign(Object.create(this), {
        level: this.level - 1,
        walls: 'up',
        displayed: { people: {}, items: {}, clock: { minutes: 720 } },
        menu: true,
        visible: new Map(),
        bubbles: new Map(),
        g,
        cx: 1024,
        cy:lot.flights?.some(f=>f.level+1===this.level)?790:762,
        scale: 1,
        resize() {},
        ghost: null,
        paint: null,
        build: null,
        outline: null,
        highlight: null,
        dirty: true,
        grid: false,
      });
      lower.render('live', 0);
      lower.bg.width = 1;
      g.setTransform(1, 0, 0, 1, 1024, 700);
      if (!this.isolated && (this.walls !== 'up' || !this.roofs))
        this.box(-1024, -700, 2048, 1400, '#262f4559');
      g.imageSmoothingEnabled = false;
    }
    const cutThrough=holesOnFloor(this);
    for (let x = 0; x < lot.width; x++)
      for (let z = 0; z < lot.depth; z++) {
        const key = this.level + ':' + x + ':' + z,
          f = lot.floors[key],
          seed = hash(x, z);
        const land = lot.terrain?.[key] || lot.terrain?.[x + ':' + z];
        if (land && !this.level) {
          const t = TERRAIN_PAINTS.find((d) => d.id === land);
          if (t) {
            this.tile(x, z, 1, 1, t.color);
            const [a, b] = this.project(x + 0.5, z + 0.5);
            for (let n = 0; n < 10; n++)
              this.box(a + ((seed + n * 13) % 26) - 13, b + ((n * 7 + seed) % 10) - 5, 3, 1, t.color2);
          }
        }
        this.floorTile(x,z,f);
        if (this.grid&&!sketches.has(this.displayed)) this.tile(x, z, 1, 1, '#ffffff0d', '#4327324d');
      }
    surfaces(this);
    if(cutThrough)g.restore();
    terrace(this);
    if (!this.level)
      for (const p of Object.values(lot.pools || {})) {
        const { x0: x, z0: z } = p,
          w = p.x1 - x + 1,
          d = p.z1 - z + 1;
        this.tile(x, z, w, d, p.styleId === 'terracotta-tile' ? '#f1bc8a' : '#fff2ce', '#704241');
        for (let j = 1; j < w; j++)
          this.poly([this.project(x + j, z), this.project(x + j, z + d)], '#b28766', '#b28766');
        for (let j = 1; j < d; j++)
          this.poly([this.project(x, z + j), this.project(x + w, z + j)], '#b28766', '#b28766');
        this.tile(
          x + 0.17,
          z + 0.17,
          w - 0.34,
          d - 0.34,
          p.styleId === 'terracotta-tile' ? '#c16f54' : '#1d879f',
          '#285468',
        );
        this.tile(
          x + 0.28,
          z + 0.28,
          w - 0.56,
          d - 0.56,
          p.styleId === 'lagoon-tile' ? '#30bca5' : p.styleId === 'terracotta-tile' ? '#62c6ca' : '#3ccfd5',
        );
        for (let n = 0; n < w * d * 12; n++) {
          const [a, b] = this.project(
            x + 0.3 + (((n * 43) % 109) / 109) * (w - 0.6),
            z + 0.3 + (((n * 17) % 137) / 137) * (d - 0.6),
          );
          this.box(a, b, 3 + (n % 8), 1, n % 3 ? '#8feee1' : '#20abc0');
        }
        for (const l of p.ladders) {
          const dx = l.side === 'w' ? -0.5 : l.side === 'e' ? 0.5 : 0,
            dz = l.side === 'n' ? -0.5 : l.side === 's' ? 0.5 : 0;
          const [a, b] = this.project(l.x + 0.5 + dx * 0.7, l.z + 0.5 + dz * 0.7);
          for (let n = -1; n <= 1; n += 2) {
            this.box(a + 6 * n, b - 12 + n * 3, 3, 16, '#3b4658');
            this.box(a + 6 * n, b - 12 + n * 3, 2, 14, '#efffff');
            this.line(a + n * 6, b - 12 + n * 3, a + n * 6 + 5, b - 15 + n * 3, '#334451');
          }
          for (let n = 0; n < 3; n++) this.line(a - 6, b + n * 4 - 10, a + 6, b + n * 4 - 4, '#fffbe6');
        }
      }
    this.deckLevel=undefined;
    this.bg = base;
    this.dirty = false;
  }
  wall(w, opening, fence = false) {
    if(fence&&rail(this,w))return
    const hor = w.dir === 'h',
      x = w.x,
      z = w.z;
    let [a, b] = this.project(x, z),
      [u, v] = this.project(x + Number(hor), z + Number(!hor));
    const forward = (hor ? [1, 1, -1, -1] : [1, -1, -1, 1])[this.r] > 0;
    const side = forward ? 'b' : 'a',
      f = w[side === 'b' ? 'sideB' : 'sideA'];
    let high =
      this.walls === 'up' ||
      (this.walls === 'cutaway' &&
        forward &&
        (hor
          ? !this.lot.floors[this.level + ':' + x + ':' + (z - 1)]
          : !this.lot.floors[this.level + ':' + (x - 1) + ':' + z]));
    if (this.walls === 'cutaway' && !forward) {
      high = hor
        ? !this.lot.floors[this.level + ':' + x + ':' + z]
        : !this.lot.floors[this.level + ':' + x + ':' + z];
    }
    const short = this.walls === 'down' ? 3 : opening ? 1 : 10;
    let height = fence ? 22 : high ? Math.round(w.height * 22) : short;
    if (u < a) {
      [a, u] = [u, a];
      [b, v] = [v, b];
    }
    const sign = v > b ? 1 : -1;
    let col = f ? f.tint || colors(this.content.wallDesigns[f.designId], f.paletteId)[0] : '#f7cc96';
    if ((w.corner !== undefined&&!opening)||w.path) {
      const [[x0, z0], [x1, z1]] = segment(w),
        [sx, sy] = this.project(x0, z0),
        [ex, ey] = this.project(x1, z1);
      this.poly(
        [
          [sx, sy],
          [sx, sy - height],
          [ex, ey - height],
          [ex, ey],
        ],
        col,
        '#784638',
      );
      this.poly(
        [
          [sx, sy - height],
          [ex, ey - height],
          [ex, ey - height + 3],
          [sx, sy - height + 3],
        ],
        '#ecac6c',
        '#865332',
      );
      if(opening&&height>10){
        const door=!opening.defId.includes('window')
        const face=(l,r,b,t,fill,edge)=>{
          const at=(f,h)=>[sx+f*(ex-sx),sy+f*(ey-sy)-h]
          this.poly([at(l,b),at(l,t),at(r,t),at(r,b)],fill,edge)
        }
        const low=door?0:height*.32
        face(.06,.94,low,height-6,'#874530','#573024')
        face(.14,.86,low+2,height-9,door?'#d18a52':'#a3e6ee','#ffe2a8')
        if(door)face(.23,.33,16,19,'#ffde68','#955932')
        else face(.45,.55,low+2,height-9,'#ffeed0','#ffeed0')
      }
      return;
    }
    // Draw the pixel-by-pixel joinery once. Picking, ivy, interior fades
    // and signs remain live, even when two walls share the same face.
    const custom=opening&&this.displayed?.journal?.evening?.legacy.signs[opening.id];
    if(!custom&&u-a===24&&Math.abs(v-b)===12&&height<=180){
      const key=[col,height,sign,f?.pattern,high,opening?.defId,opening?.trim,w.defId].join('|');
      let stamp=wallImages.get(key);
      const ox=10,oy=height+20;
      if(!stamp){
         stamp=canvas(44,height+42);
         const target=Object.create(this);
         target.ctx=stamp.getContext('2d');
         target.wallFace(ox,oy,ox+24,oy+sign*12,w,opening,fence,f,sign,col,height,high);
         if(wallImages.size>=320)wallImages.delete(wallImages.keys().next().value);
         wallImages.set(key,stamp);
      }
      this.ctx.drawImage(stamp,a-ox,b-oy);
    }else this.wallFace(a,b,u,v,w,opening,fence,f,sign,col,height,high);
    if(fence)return;
    if (high && !opening && hash(x, z) % 5 === 0) {
      const h = b - height;
      for (let j = 0; j < 4; j++)
        for (let k = 0; k < 3 + (hash(x + j, z) % 6); k++) {
          const cx = a + j * 4,
            cy = h + k * 3 + j * 2 * sign;
          this.box(cx, cy, 1, 4, '#236249');
          this.box(cx + (k % 2 ? 1 : -2), cy, 3, 2, k % 3 ? '#5ea541' : '#379047');
        }
    }
    const pick = {
      kind: 'wall',
      wallId: w.id,
      level: w.level,
      side,
      tile: { x: x - Number(!hor && !forward), z: z - Number(hor && !forward) },
    };
    this.hits.push({
      obscured:this.ctx.globalAlpha<.52,
      p: pick,
      test: (i, j) => {
        const t = b + (i - a) * sign * 0.5 - j;
        return i >= a && i <= u && t >= 0 && t <= height;
      },
    });
    this.visible.set(w.id, [(a + u) / 2, (b + v) / 2 - height]);
  }
  wallFace(a,b,u,v,w,opening,fence,f,sign,col,height,high){
    const base = (l, h, n, c) => {
      for (let i = l; i < h; i++) this.box(a + i, b + Math.floor(i / 2) * sign - n[1], 1, n[1] - n[0] + 1, c);
    };
    if (fence) {
      if (w.defId === 'glass-frameless') {
        base(0, 24, [1, 20], '#a2e8e181');
        base(0, 24, [1, 2], '#355251');
        base(0, 24, [20, 22], '#486565');
        base(0, 24, [22, 22], '#f0fff2');
        this.box(a, b - 21, 2, 21, '#456367');
        this.box(a + 1, b - 21, 1, 20, '#b7d3c7');
        return;
      }
      base(0, 24, [6, 9], '#a05a42');
      base(0, 24, [14, 18], '#ebac6c');
      this.box(a - 2, b - 22, 5, 23, '#824535');
      this.box(a - 1, b - 21, 3, 20, '#ffc982');
      return;
    }
    base(0, 24, [0, height], shade(col, sign > 0 ? 1 : 0.92));
    base(0, 24, [0, 3], '#8b4a39');
    if (high) {
      if (f?.pattern === 'brick') {
        for (let n = 7; n < height - 4; n += 7) {
          base(0, 24, [n, n], '#fff4d180');
          for (let j = n % 2 ? 0 : 6; j < 24; j += 12)
            base(j, j + 1, [n + 1, Math.min(height - 3, n + 6)], '#fff4d16e');
        }
      } else if (f?.pattern === 'stripe') {
        for (let j = 1; j < 24; j += 6) base(j, j + 3, [6, height - 4], '#fffae250');
      } else if (f?.pattern !== 'plain') {
        for (let j = 2; j < 24; j += 6) base(j, j + 1, [5, height - 2], '#873b341f');
        if (f?.pattern === 'panel')
          for (let j = 12; j < height - 5; j += 9) base(0, 24, [j, j + 1], '#7a391e4d');
      }
      base(0, 24, [4, 6], '#ce8452');
      base(0, 24, [height - 5, height - 3], '#914d3b');
      const door = opening && !opening.defId.includes('window');
      if (opening) {
        const signboard=this.displayed?.journal?.evening?.legacy.signs[opening.id]
        if(signboard&&!door){
          const board=signboard,margin=Math.round((24-board.width)/2),top=height-10
          base(margin,24-margin,[top-board.height,top],'#734431')
          base(margin+1,23-margin,[top-board.height+1,top-1],'#88cfd3')
          base(10,12,[top-board.height+1,top-1],'#ffeec7')
          if(board.name){
            const ctx=this.ctx
            ctx.save();ctx.translate(a+12,b+6*sign-top-6);ctx.transform(1,.5*sign,0,1,0,0)
            ctx.font='bold 8px monospace';ctx.textAlign='center'
            const lit=this.displayed.clock.minutes%1440>=1020
            ctx.fillStyle=lit?'#ffe786':'#713635';ctx.fillRect(-21,-7,42,12)
            ctx.fillStyle=lit?'#7b3731':'#fff4bc';ctx.fillText(board.name,0,2,40);ctx.restore()
          }
          return
        }
        const low = door ? 0 : Math.floor(height * (opening.trim===1?.49:opening.trim===2||opening.trim===3?.18:.38)),
          hi = height - 9;
        base(1, 23, [low, hi], '#6c3835');
        base(3, 21, [low + 2, hi - 2], door ? '#c27947' : '#dcf7ed');
        if (door) {
          base(5, 19, [low + 5, hi - 5], '#aa573b');
          base(6, 18, [low + 7, hi - 7], '#d48c55');
          base(5, 8, [18, 20], '#ffda56');
        } else {
          for (let j = 0; j < 2; j++) {
            const l = 4 + j * 9;
            base(l, l + 7, [low + 4, hi - 3], '#86dcf2');
            base(l, l + 7, [low + 4, low + 9], '#a9d862');
            for (let k = 0; k < 5; k++) base(l + k, l + k + 2, [low + 11 + k, low + 12 + k], '#caffff');
          }
          base(2, 22, [low + 12, low + 13], '#fff4d1');
          if(opening.trim===1){base(1,6,[low,hi],col);base(18,23,[low,hi],col)}
          if(opening.trim===2)base(1,23,[low-1,low+1],'#ffde98')
          if(opening.trim===3){
            for(let k=0;k<6;k++){
              const i=k*4,v=b+2*k*sign-hi
              this.poly([[a+i,v],[a+i+4,v+2*sign],[a+i+4-7*sign,v+10+2*sign],[a+i-7*sign,v+10]],k%2?'#ffebc5':'#e04b39','#83372c')
            }
            return
          }
          base(0, 24, [hi - 1, hi + 1], '#943539');
          for (let j = 0; j < 6; j++) {
            base(j, j + 1, [low + 3 + j, hi - 1 - j * 2], '#e87566');
            base(23 - j, 24 - j, [low + 3 + j, hi - 1 - j * 2], '#fba381');
          }
        }
      }
    }
    base(0, 24, [height - 2, height], '#8a493b');
    base(0, 24, [height, height + 2], '#ffcc7b');
    this.line(a, b - height - 3, u, v - height - 3, '#65332c');
  }
  object(o, ghost = false) {
    const def = this.content.objects[o.defId];
    if (!def) return;
    const { w, d } = rotatedSize(def.footprint, o.rot);
    const support = o.previewBase??this.lot.objects[o.supportId];
    const craft=joinery(o)
    const shape=(craft||o.pose||o.trim||o.facings?.length)?poseOf(o,def.footprint):null;
    const supportDef=support&&this.content.objects[support.defId];
    const lift=(supportDef?(supportDef.surfaceHeight||supportDef.height||.7)*(support.pose?.sy||1):0)+(shape?.lift??support?.pose?.lift??0);
    const [x,y]=this.project(shape?.x??o.x+w*.5,shape?.z??o.z+d*.5,lift);
    const evening=this.displayed?.journal?.evening
    const pair=evening?.pairs.find(r=>r.table===o.id&&r.start&&r.suspended===undefined)||
      (o.defId==='billiard-table'&&this.displayed?.journal?.arc?.cafes[this.displayed.activeHouseholdId]?.flatMap(v=>[v.match,...(v.moreMatches||[])]).find(m=>m?.table===o.id))
    const rails=evening?.rails[o.id]
    const playing=(o.defId==='model-railway'||o.defId==='billiard-table')&&!this.opts.reducedMotion&&(!!pair||Object.values(this.displayed?.people||{}).some(p=>p.queue?.[0]?.phase==='perform'&&p.queue[0].target.objectId===o.id))
    const station=o.defId.startsWith('square-')&&!this.opts.reducedMotion&&Object.values(this.displayed?.people||{}).some(p=>{
      const a=p.queue?.[0]
      return a?.phase==='perform'&&(a.target.objectId===o.id||a.data?.station===o.id)
    })
    const artwork=artOf(o)
    const lane=o.defId==='square-bowling'&&!ghost&&onLane(this.displayed,this.lot.id,o.id,this.opts.reducedMotion)
    const design=craft?{joinery:craft}:lane?{shot:lane.shot}:artwork?{handmade:artwork}:benchPlan(this,o)
    const img = design&&!artwork&&!lane&&!shape?bench(design,(o.rot+this.r)%4):this.furniture(o.defId, (o.rot + this.r) % 4, o.finishes, o.dyes,lane?lane.frame:station?Math.floor(this.clock*6)%9:playing?tableFrame(this,pair,this.displayed.clock.minutes):0,rails,shape,design,o.facings),
      g = this.ctx;
    if (this.opts.shadows && !support && def.layer === 'floor')
      if(shape)this.poly(footprint(o,def.footprint).map(p=>this.project(p.x+.05,p.z+.05)),'#672f2d42');
      else this.tile(o.x + 0.08, o.z + 0.08, w - 0.05, d - 0.05, '#672f2d42');
    const [chairX,chairY]=ghost?[0,0]:seatMotion(this,o)
    const X=x+img.dx+chairX,Y=y+img.dy+chairY;
    g.save();
    if (ghost) g.globalAlpha = 0.73;
    if (o.id === this.highlight || ghost) g.filter = 'brightness(1.2)';
    const trim=o.trim
    if(trim?.pixels&&o.defId.startsWith('picture-')&&/^[a-f0-9]{864}$/i.test(trim.pixels)){
      const r=(o.rot+this.r)%4
      const scale=o.defId==='picture-gallery-trio'?2:o.defId==='picture-landscape'?1.5:1
      const sign=r%2?-1:1
      g.save()
      g.translate(X+img.c.width/2,Y+img.c.height/2)
      if(shape){
        const rad=(shape.angle+this.r*90)*Math.PI/180
        const u=Math.cos(rad),v=-Math.sin(rad)
        const width=scale*1.35*(shape.flip?-1:1)*shape.sx
        if(Math.abs(u-v)>.02)g.transform(width*(u-v),width*(u+v)/2,0,1.55*shape.sy,0,0)
        else g.scale(.05,1.55*shape.sy)
      }else g.transform(scale*1.35,sign*scale*.675,0,1.55,0,0)
      this.box(-8,-8,16,16,'#582c21')
      this.box(-7,-7,14,14,o.defId==='picture-portrait-gilt'?'#ffcd68':'#ffedcb')
      for(let i=0;i<144;i++)this.box(i%12-6,Math.floor(i/12)-6,1,1,'#'+trim.pixels.slice(i*6,i*6+6))
      g.restore()
    }else g.drawImage(img.c, X, Y);
    if(trim?.pixels&&o.defId.includes('rug')&&/^[a-f0-9]{864}$/i.test(trim.pixels)){
      printSurface(this,o,def,trim.pixels,12,.08)
    }else if(trim?.pattern&&o.defId.includes('rug')&&/^[01]{36}$/.test(trim.pattern)&&/^#[0-9a-f]{6}$/i.test(trim.ink)){
      printSurface(this,o,def,trim.pattern,6,.1,trim.ink)
    }
    if(o.defId==='counter-basic'){
      const h=this.displayed?.journal?.arc?.homes[this.displayed?.activeHouseholdId]
      const n=[0,1,2,3].find(i=>h?.choice['station'+i]===o.id)
      if(n!==undefined){
        const running=this.displayed.journal.chapters.jobs.some(j=>j.key==='arc.bake'&&j.id===o.id)
        const pulse=running&&!this.opts.reducedMotion?Math.round(Math.sin(this.clock*10)):0
        const a=x-9,b=y-38+ pulse,col=['#7bafa7','#ba7151','#a8443e','#d1a342'][n]
        this.box(a-1,b-2,20,13,'#5e3b39');this.box(a,b,18,10,col);this.box(a+2,b+6,3,2,running?'#acff65':'#f1deb3')
        if(n===0){this.oval(x,b-3,8,5,'#fff0bf');this.oval(x,b-5,4,4,'#ffb3af')}
        if(n===1){this.oval(x,b-1,11,5,'#642f22');this.oval(x,b-2,9,4,'#f9bd56');for(let i=-1;i<=1;i++)this.box(x+i*4,b-4,2,4,'#bd7940')}
        if(n===2){this.box(x-5,b+1,11,6,'#492e34');this.oval(x,b+5,4,1,'#ffcb5c')}
        if(n===3){this.box(x-5,b-13,10,12,'#bde9e1');this.box(x-4,b-8,8,7,'#e98049');this.box(x-6,b-14,12,2,'#67463e')}
      }
    }
    if(o.foldedBed){
      this.box(x-10,y-45,20,36,'#623e39');this.box(x-9,y-44,18,33,'#f6bd77')
      this.box(x-7,y-42,14,30,'#fef4d4');this.box(x-7,y-36,14,22,'#bb5a46')
      this.box(x-7,y-29,14,3,'#ec8a53')
    }
    if(!ghost)details(this,o,x+chairX,y+chairY)
    const channel=!ghost && this.onAir?.get(o.id)
    if(channel)drawScreen(g,def,(o.rot+this.r)%4,x,y,channel.content,this.opts.reducedMotion?0:channel.content==='training'?Math.floor((this.displayed.clock.minutes-channel.start)*96/30+18):Math.floor(this.clock*6),shape,this.r)
    g.restore();
    if (ghost) return;
    if (o.defId === 'plant-potted'&&!trim&&!shape) {
      g.drawImage(images.plant, x - 15, y - 42, 30, 45);
    }
    if (o.defId === 'rug-rectangle'&&!trim&&!shape) {
      for (let j = 0; j < 4; j++)
        for (let k = 0; k < 4; k++) {
          const [a, b] = this.project(o.x + (w * (j + 0.5)) / 4, o.z + (d * (k + 0.5)) / 4);
          if (j === 0 || k === 0 || j === 3 || k === 3)
            this.poly(
              [
                [a - 4, b],
                [a, b - 2],
                [a + 4, b],
                [a, b + 2],
              ],
              '#fff4ccad',
            );
        }
    }
    if (!shape&&(o.defId === 'bed-double-oak' || o.defId === 'bed-single-pine')) {
      for (let j = 0; j < 5; j++)
        for (let k = 0; k < 4; k++) {
          let [a, b] = V((j - 2) * def.footprint.w * 0.15, 0.1 + k * 0.16, o.rot);
          const [i, l] = this.project(o.x + w / 2 + a, o.z + d / 2 + b, def.height * 0.67);
          this.poly(
            [
              [i - 3, l],
              [i, l - 2],
              [i + 3, l],
              [i, l + 2],
            ],
            '#fff8d560',
          );
        }
    }
    if (o.condition?.broken) this.box(x, Y - 4, 6, 6, '#ed4c45');
    if (o.garden?.cropId) g.drawImage(images.bush2, x - 21, y - 35, 40, 32);
    this.hits.push({
      obscured:g.globalAlpha<.52,
      p: { kind: 'object', objectId: o.id },
      test: (u, v) => {
        const i = Math.floor(u - X),
          j = Math.floor(v - Y);
        return i >= 0 && j >= 0 && i < img.w && j < img.h && img.mask[(j * img.w + i) * 4 + 3] > 0;
      },
    });
    this.visible.set(o.id, [x, Y]);
  }
  person(p, t, s, chair, surface) {
    const emergency=s.journal?.square?.alarms?.[t.lotId]?.people[p.id]
    const brigade=!!s.journal?.square?.responders?.[p.id]
    if(emergency&&p.queue.length)p={...p,queue:[]}
    let [u, v] = this.project(t.x, t.z, t.rise || 0);
    if(s.journal?.chapters?.weeks[p.householdId]?.bag[p.id]?.contents.length)bag(this,u+12,v-4)
    let y = v,
      act = p.queue[0],
      moving = t.posture === 'walking' || act?.phase === 'route',
      walk = moving && !this.opts.reducedMotion ? [0, 1, 0, 2][Math.floor(this.clock * 9) % 4] : 0;
    if(act?.data?.chapter==='outing.rest'&&insideTent(this,s,p,act))return
    if(act?.data?.chapter==='square.space'&&act.phase==='perform'&&act.data.ready){
      const job=s.journal.chapters.jobs.find(j=>j.orbit&&j.pending.includes(act.id))
      if(job?.started!==undefined&&airborne(s.clock.minutes-job.started,job.duration)){
        const pad=job.orbit.pad
        const [px,py]=this.project(pad.x+.5,pad.z+.5)
        this.visible.set(p.id,[px,py-32])
        return
      }
    }
    const wet =
      act?.data?.prevOutfit !== undefined &&
      ['takeBath', 'takeShower', 'swimInPool', 'relaxInPool'].includes(act.interactionId) &&
      act.data.stage !== 'toDeck';
    const spring=act?.data.chapter==='square.spa0'&&inSpring(t.x,t.z)
    const water = spring||(act?.phase==='perform'&&['campwade','campswim','square.tub','square.reef','square.dive','square.slide'].includes(act.data.chapter))||wet && act.interactionId !== 'takeShower';
    const seat = t.posture === 'seated',
      lying = t.posture === 'lying';
    let dir = t.facing + (this.r * Math.PI) / 2+(chair?.angle||0),
      back = (!water || !!chair) && Math.sin(dir) + Math.cos(dir) < -0.1;
    if(act?.phase==='perform'&&act.data.ready&&act.data.chapter==='square.spa2'&&!act.data.roleIndex){
       dir+=Math.PI
       back=Math.sin(dir)+Math.cos(dir)<-.1
    }
    const id = act?.phase === 'perform' ? act.interactionId : p.anim.id;
    const age=s.settings?phase(s,p):p.lifeStage
    const m=motion(this,p,s,id,act,moving,lying,water,age)
    walk=m.walking
    const cosy=!!(act?.data?.cosy&&lying)
    if(cosy)back=false
    const sleep = cosy||/sleep|nap/i.test(id)||act?.data.chapter==='campSleep'&&act.phase==='perform';
    const sprint = moving && (/run|jog/i.test(id + p.walkStyle) || p.needs.bladder < 15);
    const extra=s.journal?.arc?.people[p.id],z=extra?.score||{},now=s.clock.minutes
    const emotion = z.sad>now?-24:z.joy>now?66:computeMood(this.content, p).value;
    const reading=lying&&act?.phase==='perform'&&act?.data.bedtimeBook
    const mood = cosy&&act.data.ready&&!m.blink?'joy':(sleep&&!reading)||m.blink||m.yawn
      ? 'sleep'
      : emotion < -18 || Math.min(...Object.values(p.needs)) < 16
        ? 'sad'
        : m.dance||m.cheer||/laugh|hug|joke/i.test(id) || emotion > 60
          ? 'joy'
          : '';
    let outfit = wet||spring
      ? outfitFor(p, 'swim')
      : sleep
        ? outfitFor(p, 'sleep')
        : sprint
          ? outfitFor(p, 'athletic')
          : currentOutfit(p);
    if(!wet&&!sleep&&z.clubUntil>now)outfit=outfitFor(p,['everyday','athletic','formal'][z.clubStyle||0])
    if (act?.interactionId === 'goToWork'||['shop','work'].includes(postOf(p)?.type)||t.job) outfit = outfitFor(p, 'work');
    if (!wet && !sleep && s.journal?.years?.[p.householdId]?.partyUntil > s.clock.minutes)
      outfit = outfitFor(p, 'formal');
    if (
      !wet &&
      !sleep &&
      ['rain', 'snow'].includes(s.weather?.current) &&
      (this.onRoad||!this.lot.floors['0:' + Math.floor(t.x) + ':' + Math.floor(t.z)])
    ) {
      const coat = p.outfits.outfits.everyday.find((o) => o.layers.outer)?.layers.outer;
      outfit = {
        ...outfit,
        layers: {
          ...outfit.layers,
          outer: coat || { garmentId: 'puffer-jacket', color: outfit.layers.top?.color || '#ce705a' },
        },
      };
    }
    if(!wet&&!sleep&&z.dressedUntil>now)outfit=outfitFor(p,['formal','everyday','athletic'][z.partyDress||0])
    const life=extra?{...p.appearance,face:{...p.appearance.face,rightEye:extra.choice.eye,freckles:z.style0?.9:p.appearance.face.freckles},wristband:z.style2,leftSock:extra.choice.sock}:p.appearance
    if(z.style1)outfit={...outfit,accessories:[...outfit.accessories,{accessoryId:'round-glasses',color:'#55343c'}]}
    const visual=age==='preteen'||p.lifeStage==='baby'?{...life,growthStage:age,onesie:extra?.choice.onesie}:life
    const fig = avatar(visual, outfit, walk, back, wet, false, mood, p.lifeStage);
    const growth=s.settings&&['child','teen','baby'].includes(p.lifeStage)?(dayPart(s,p)-.4)*.16:0
    const size = (actors[p.lifeStage] || 1)*(1+growth+clamp(z.height||0,-6,6)*.022);
    if (this.opts.shadows && !seat && !lying)
      this.oval(u, y, 11 * size, 4 * size, water ? '#267c9d88' : '#56273769');
    if (chair) {
      // The folded sprite's hips are seven pixels above its local origin.
      u+=chair.dx
      y+=chair.dy+Math.round(7*size-chair.slot.height*30)
    }
    if (lying) y -= 12;
    if(p.carriedBy) y-=19+m.beat
    if(m.climb)y-=Math.round(9*(act.data.stage==='enter'?1-act.elapsed/(act.duration||1):act.elapsed/(act.duration||1)))
    if(water&&!wet)y+=act.data.chapter==='campwade'?4:spring&&p.lifeStage==='child'?4:9
    if (water) y += Math.round(Math.sin(this.clock * 3) * 1.5) - (chair ? 10 : 0);
    const tucked=lying&&!reading&&act?.phase==='perform'&&sleep&&tuckIn(this,p,t,act,fig,size)
    if(tucked?.private){
      this.visible.set(p.id,[tucked.x,tucked.y-16])
      return
    }
    if(tucked){u=tucked.x;y=tucked.y}
    const g = this.ctx;
    g.save();
    const partner=m.pair&&s.people[m.pair.players.find(id=>id!==p.id)]?.location
    let dx=0,dy=0
    if(partner&&['parcel','passCup','bread','study','help','wrap','dishes','reconcile'].includes(m.pair.kind)){
      const [a,b]=this.project(partner.x,partner.z,partner.rise||0)
      dx=(a-u)*.08;dy=(b-v)*.08
    }
    if(partner&&['dance','hug','read'].includes(m.pair.kind)){
      const [a,b]=this.project(partner.x,partner.z,partner.rise||0)
      const close=m.reach?.32:.14
      dx=(a-u)*close;dy=(b-v)*close
      if(m.dance&&!m.still){dx+=Math.sign(a-u)*Math.sin(m.t*4)*3;dy+=Math.sign(a-u)*Math.cos(m.t*4)*2}
    }
    if(act?.phase==='perform'&&act.data.ready&&['first.hands','first.embrace','first.peck','first.dance'].includes(act.data.chapter)){
      const job=s.journal?.chapters?.jobs.find(j=>j.pending.includes(act.id))
      const q=job&&s.people[job.who.find(id=>id!==p.id)]?.location
      if(q?.kind==='lot'&&q.level===t.level){
        const [px,py]=this.project(q.x,q.z,q.rise||0),rx=px-u,ry=py-v
        const reach=this.opts.reducedMotion?.6:Math.min(1,act.elapsed/1.1,Math.max(0,(act.duration-act.elapsed)/1.1))
        const space=({'first.hands':22,'first.embrace':13,'first.peck':18,'first.dance':22})[act.data.chapter]
        const sign=Math.sign(rx)||Math.sign(ry)||1
        dx=reach*(rx-sign*space)*.5;dy=reach*ry*.38
        if(act.data.chapter==='first.dance'&&!this.opts.reducedMotion){dx+=Math.sin(this.clock*4)*3*sign;dy+=Math.cos(this.clock*4)*2}
      }
    }
    const spa=!act?.data?.exitSpring&&spaPose(this,s,p,act,dir,size,m.still?0:this.clock)
    if(spa?.seated)y-=spa.i===5?4:8
    g.translate(u+Math.round(dx)+(p.carriedBy?8:0), y+Math.round(dy)-m.lift);
    g.scale((Math.sin(dir) < Math.cos(dir) ? -1 : 1) * size, size);
    if (water) {
      g.beginPath();
      g.rect(-21, -47, 42, wet?48:act.data.chapter==='campwade'?42:spring?40:32);
      g.clip();
    }
    if (lying) g.rotate(-1.06);
    else if (sprint) g.rotate(0.13);
    else if (p.lifeStage==='elder'&&!seat&&!water)g.rotate(.085);
    else if (mood === 'sad') g.rotate(-0.05);
    const slope=act?.data?.descent&&act.data.ready&&act.phase==='perform'?s.journal.chapters.jobs.find(j=>j.pending.includes(act.id))?.descent:null
    const hiking=act?.data?.chapter==='mountain.team'&&['route','perform','prepare'].includes(act.phase)
    const duel=foilPose(this,s,p,act,t,u,y,size,Math.sin(dir)<Math.cos(dir)?-1:1)
    const original=duel||spa|| (hiking?trekClip(act,m.still?0:this.clock):slope?snowClip(slope,m.still?0:this.clock):!emergency&&!(p.cafeVisit&&!act)&&!(p.lifeStage==='baby'&&!act&&!p.carriedBy)&&(!water||act?.interactionId==="chapterTask")&&!lying&&!this.menu&&activityClip(this,s,m,seat,moving))
    const gesture=!duel&&!spa&&!hiking&&!slope&&!emergency&&!water&&!cosy&&!tucked&&!brigade&&storyAt(this,s,m,seat,original)
    const scene=gesture||original
    if(scene?.relay)guideHands(this,s,p,m,scene,u+Math.round(dx),y+Math.round(dy),size*(Math.sin(dir)<Math.cos(dir)?-1:1))
    if(!gesture&&scene&&act?.interactionId==='sit'&&scene.scene<=4){
      const o=this.lot.objects[act.target.objectId]
      if(o){
        const [sx,sy]=seatMotion(this,o)
        if(scene.scene===1||scene.scene===4){
          scene.x=(sx+((Math.sin(dir)<Math.cos(dir)?-1:1)*8))*(Math.sin(dir)<Math.cos(dir)?-1:1)
          scene.y=-17+sy
        }
      }
    }
    const books=s.journal?.square?.books, details=books?.[p.id]
    const form=books?.[p.householdId]?.n.magic && (details?.t.form!=='mermaid'||water) ? details?.t.form : ''
    const tattoos=details?.t.ink&&!sleep?inkPainter(g,details,p,outfit,back,wet,Math.sin(dir)<Math.cos(dir)):null
    if(details&&!sleep)characterDetails(g,details,form,this.opts.reducedMotion?0:this.clock,false,m,seat,water,back,scene)
    if(p.lifeStage==='baby'&&extra?.choice.supervisor&&!p.carriedBy&&seat){
      const offset=this.opts.reducedMotion?0:Math.sin(this.clock*7)*2
      g.translate(0,-2);g.rotate(.26)
      g.drawImage(fig,0,0,40,40,-20,-36+offset,40,38)
      for(const side of [-1,1]){
        this.box(side*9-side*offset,-8,5,7,p.appearance.skin)
        this.box(side*10-side*offset,-3+side*offset,5,4,p.appearance.skin)
        this.box(-11+side*5+side*offset,-4,6,5,extra?.choice.onesie||'#75b2cd')
      }
    }else if(duel){
       g.translate(duel.dx,0);drawClip(g,fig,p,scene,outfit,false,back,tattoos);fencingKit(g,duel,back)
    }else if(spa){
       drawClip(g,fig,p,scene,outfit,spa.seated,back,tattoos)
       spaDetails(g,spa,m.still?0:this.clock)
    }else if(hiking){
       climbingKit(g,act,scene,m.still?0:this.clock,false,p.lifeStage)
       drawClip(g,fig,p,scene,outfit,scene.seated,back,tattoos)
       climbingKit(g,act,scene,m.still?0:this.clock,true,p.lifeStage)
    }else if(slope){
       snowKit(g,slope,scene,m.still?0:this.clock,false)
       drawClip(g,fig,p,scene,outfit,scene.seated,back,tattoos)
       snowKit(g,slope,scene,m.still?0:this.clock,true)
    }else if(gesture){
       if(surface){
          const sign=Math.sin(dir)<Math.cos(dir)?-1:1
          workAt(gesture,{x:(surface.x-u)*sign/size,y:(surface.y-y)/size,meal:surface.meal,pond:surface.pond})
          if(surface.above){
            const saved=g.getTransform()
            surface.paint=()=>{
               g.save()
               g.setTransform(saved)
               drawArms(g,p,gesture,outfit,tattoos)
               g.restore()
            }
          }
       }
       drawPerformance(g,fig,p,gesture,outfit,back,tattoos)
       this.performances.set(p.id,gesture.clip.id)
    }else if(scene)drawClip(g,fig,p,scene,outfit,seat,back,tattoos)
    else if(!tucked)pose(g,fig,m,outfit,seat,lying,water,back,tattoos)
    if(details&&!sleep)characterDetails(g,details,form,this.opts.reducedMotion?0:this.clock,true,m,seat,water,back,scene)
    if(details?.t.polish&&!sleep&&!water&&!back&&/^#[a-f0-9]{6}$/i.test(details.t.polish)){
       for(const side of [-1,1]){
          const a=scene?(side<0?scene.l:scene.x):side*8
          const b=scene?(side<0?scene.h:scene.y):-10
          this.box(Math.round(a)-1,Math.round(b),2,1,details.t.polish)
       }
    }
    if(details?.t.necklace&&!back&&!sleep){
      const a=jewellery(s,p.id)
      if(a){
        const x=scene?Math.round(scene.head*.35):Math.round(10*m.lean),y=seat?-14:-15
        for(let i=-1;i<=1;i+=2)this.line(x+i*4,y-3,x,y+1,'#ffec93')
        this.box(x-2,y-1,5,5,'#493044');this.box(x-1,y,3,3,a.colour);this.box(x-1,y,1,1,'#fffada')
      }
    }
    if(brigade||emergency)equipment(g,brigade,emergency,back)
    if(!gesture&&!spa&&!slope&&act?.phase==='perform'&&act.data?.ready&&String(act.data.chapter).startsWith('square.'))actionProps(g,p,act,this.clock,this.opts.reducedMotion)
    g.restore();
    const pretend=act?.phase==='perform'&&['arc.friend','square.puppets'].includes(act.data?.chapter)
    if(p.lifeStage==='child'&&!sleep&&!water&&!this.menu&&!lying&&(pretend||details?.n.follow)&&Number.isInteger(details?.n.friendCard)){
       const wave=this.opts.reducedMotion?0:this.clock
       const side=back?-1:1
       const jump=Math.round(Math.abs(Math.cos(wave*(pretend?6:3)))*(pretend?6:2))
       const bx=u+side*(20+Math.round(Math.sin(wave*2)*3)),by=y-12-jump
       this.oval(bx,y-1,8,2,'#43202a33')
       creature(g,details.n.friendCard,bx-8,by-8,wave)
       if(pretend)for(let k=0;k<3;k++){
          const a=wave*2+k*2.08
          this.box(bx+Math.round(Math.cos(a)*11),by+Math.round(Math.sin(a)*11),2,2,'#ffec82')
       }
    }else if(p.lifeStage==='child'&&!sleep&&!water&&!this.menu&&!lying&&(pretend||details?.n.follow)){
      const y0=y-14+(this.opts.reducedMotion?0:Math.round(Math.sin(this.clock*4)*3)),x0=u+21
      this.oval(x0,y0,10,9,'#a2e3db');this.oval(x0-6,y0-7,4,6,'#a2e3db');this.oval(x0+6,y0-7,4,6,'#a2e3db')
      for(const d of [-1,1])this.box(x0+d*4,y0-2,2,3,'#454153')
      this.box(x0-1,y0+2,3,2,'#df8f82')
    }
    if(reading){
      const bx=Math.round(u-6),by=Math.round(y-17)
      this.box(bx-1,by,14,9,'#694633');this.box(bx,by,12,8,'#45857c')
      this.box(bx,by,5,6,'#ffe7b0');this.box(bx+6,by,5,6,'#fff0c1')
      this.box(bx+1,by+2,3,1,'#a67850');this.box(bx+7,by+2,3,1,'#a67850')
    }
    if(scene?.relay)relay(this,s,p,m,u,y,size)
    if(moving&&!water)umbrella(this,p,s,u,y)
    if (water) {
      this.oval(u, y + 2, 15, 3, '#048fac88');
      for (let j = -2; j < 3; j++)
        this.box(u + j * 7 - 3, y + 1 + Math.sin(this.clock * 4 + j) * 2, 6, 1, '#e3fffa');
      for (let j of [-1, 1]) this.box(u + j * 14 - 3, y - 2, 6, 1, '#b3ffff');
    }
    if (wet && !chair)
      for (let j = 0; j < 5; j++)
        this.box(u + Math.cos(j * 2.7) * 12, y - ((this.clock * 10 + 7 * j) % 16), 2, 2, '#deffff');
    if(chair)foreground(this,chair)
    const head = y - (lying ? 20 : water ? 40 : 51) * size;
    const story=act?.phase==='perform'&&String(act.data?.chapter||'')
    if(z.chat>now||story&&story.startsWith('first.')){
      const bx=Math.round(u+10),by=Math.round(head-10+(this.opts.reducedMotion?0:Math.sin(this.clock*4)*2))
      this.box(bx-1,by,17,11,'#664032');this.box(bx,by+1,15,9,'#ffefcc');this.box(bx+2,by+9,3,3,'#ffefcc')
      if(z.chat>now){for(let j=0;j<3;j++)this.box(bx+3+j*4,by+5,2,2,'#633f31')}
      else{this.box(bx+4,by+3,3,3,'#c64453');this.box(bx+8,by+3,3,3,'#c64453');this.box(bx+5,by+5,5,2,'#c64453');this.box(bx+7,by+7,1,1,'#c64453')}
    }
    if(m.pair?.kind==='pool'&&m.pair.players[m.pair.turn]===p.id){
      this.box(u+10,head-12,9,9,'#43283b');this.box(u+12,head-10,5,5,'#8fec78')
    }
    if (this.selected === p.id || (this.menu && p.id === this.menuPerson)) {
      const h = head - 8 + Math.round(Math.sin(this.clock * 3) * 1.5);
      this.poly(
        [
          [u, h - 8],
          [u - 7, h],
          [u, h + 8],
          [u + 7, h],
        ],
        '#ffac29',
        '#612b32',
      );
      this.poly(
        [
          [u, h - 6],
          [u - 5, h],
          [u, h + 5],
          [u + 1, h],
        ],
        '#ffee70',
      );
      this.box(u - 2, h - 2, 2, 2, '#fff9d8');
    }
    if (act?.phase === 'perform' && act.duration && this.opts.actionProgress) {
      this.box(u - 10, head - 1, 20, 3, '#482433');
      this.box(u - 9, head, Math.round(18 * clamp(act.elapsed / act.duration, 0, 1)), 1, '#b3ec74');
    }
    this.hits.push({
      p: { kind: 'person', personId: p.id },
      test: (x, z) => Math.abs(x - u) < 13 && z > head && z < y + 3,
    });
    this.visible.set(p.id, [u, head - 12]);
  }

  drawCreator() {
    const scene = this.creatorScene,
      { person: p, opts, view } = scene;
    const g = this.g,
      w = this.canvas.width,
      h = this.canvas.height;
    g.setTransform(1, 0, 0, 1, 0, 0);
    dressingRoom(g, this.cx, this.cy, this.aw, this.ah);
    g.save();
    const ang = scene.angle + ({ back: Math.PI, side: Math.PI / 2 }[view] || 0);
    const face = view === 'face',
      s = scene.zoomFactor * Math.min(this.aw / 52, this.ah / 60) * (face ? 1.48 : 1);
    const f = avatar(
      p.appearance,
      outfitFor(p, opts.category),
      opts.anim?.includes('walk') ? [0, 1, 0, 2][Math.floor(this.clock * 9) % 4] : 0,
      Math.cos(ang) < -0.55,
      opts.category === 'swim',
      Math.abs(Math.cos(ang)) <= 0.55,
      opts.anim === 'laugh' ? 'joy' : '',
      p.lifeStage,
    );
    g.translate(this.cx, this.cy);
    g.scale(s, s);
    this.ctx = g;
    if (!face) {
      this.oval(0, 23, 17, 5, '#93583d');
      this.oval(0, 22, 17, 5, '#ecac6c');
      this.oval(0, 21, 17, 4, '#ffe8ae');
      this.oval(0, 21, 10, 3, '#d58b54');
    }
    g.scale((Math.sin(ang) < -0.01 ? -1 : 1) * (1 - 0.13 * Math.abs(Math.sin(ang))), 1);
    const pose = this.opts.reducedMotion ? 'idle' : opts.anim;
    const bounce = Math.sin(this.clock * 9);
    if (pose === 'dance') {
      g.translate(0, 21);
      g.rotate(bounce * 0.18);
      g.translate(0, -21 - Math.abs(bounce) * 2);
    }
    if (pose === 'laugh') g.translate(0, Math.round(1.3 * bounce));
    const lift = { baby: 7, toddler: 5, child: 3, teen: 1, elder: 1 }[p.lifeStage] || 0;
    const offset = face ? -18 - lift : -29;
    g.drawImage(f, -20, offset);
    const rect = this.canvas.getBoundingClientRect();
    const stage = document.querySelector('.cr:not([hidden]) .cr-drag');
    if (stage) {
      const m = g.getTransform().inverse();
      const key = [
        rect.x,
        rect.y,
        w / rect.width,
        h / rect.height,
        m.a,
        m.b,
        m.c,
        m.d,
        m.e,
        m.f,
        offset + lift,
        lift,
      ].join(',');
      if (stage.dataset.pose !== key) stage.dataset.pose = key;
    }
    if (pose === 'wave' && !face) {
      g.translate(8, 7);
      g.rotate(0.65 * bounce);
      this.box(-1, -10, 5, 11, '#3b2131');
      this.box(0, -9, 3, 9, p.appearance.skin);
      this.box(0, -10, 1, 2, p.appearance.skin);
      this.box(2, -10, 1, 2, p.appearance.skin);
    }
    if (pose === 'laugh' && !face && Math.cos(ang) > 0.55) {
      this.box(1, -1, 4, 2, '#763c39');
      this.box(2, 0, 2, 1, '#ff8480');
    }
    g.restore();
  }
  roof(r) {
    r=roofDraft.get(r)||r
    if(r.rings)return canopy(this,r);
    if(r.eaves){
      const edge=r.eaves/100
      r={...r,x0:r.x0-edge,x1:r.x1+edge,z0:r.z0-edge,z1:r.z1+edge}
    }
    const w = r.x1 - r.x0,
      d = r.z1 - r.z0,
      def = ROOF_FINISHES.find((t) => t.id === r.finish.designId),
      col = colors(def, r.finish.paletteId);
    let p = r.styleId.includes('flat') ? 0 : Math.min(w, d) * Math.tan((r.pitch * Math.PI) / 180) * 0.5;
    const top = (x, z) => this.project(x, z, 2.1);
    const c = [top(r.x0, r.z0), top(r.x1, r.z0), top(r.x1, r.z1), top(r.x0, r.z1)];
    const ridge = r.ridge === 'h';
    if (r.styleId === 'flat') {
      this.poly(c, col[0], '#552f36');
      for (let i = 1; i < d; i++) this.line(...top(r.x0, r.z0 + i), ...top(r.x1, r.z0 + i), col[1]);
      return;
    }
    if (r.styleId === 'shed') {
      const high = [this.project(r.x0, r.z0, 2.1 + p), this.project(r.x1, r.z0, 2.1 + p)];
      const parts = [
        [c[0], c[3], high[0]],
        [c[1], c[2], high[1]],
        [c[0], c[1], high[1], high[0]],
        [c[3], c[2], high[1], high[0]],
      ];
      const slope = parts[3];
      parts
        .sort((a, b) => a[0][1] + a[1][1] - b[0][1] - b[1][1])
        .forEach((face) => this.poly(face, face === slope ? col[0] : '#e7b384', '#552f36'));
      return;
    }
    const end = r.styleId === 'hip' ? Math.min(w, d) * 0.38 : 0;
    const m = this.project(r.x0 + (ridge ? end : w / 2), r.z0 + (ridge ? d / 2 : end), 2.1 + p);
    const n = this.project(r.x1 - (ridge ? end : w / 2), r.z1 - (ridge ? d / 2 : end), 2.1 + p);
    const faces = ridge
      ? [
          [c[0], c[1], n, m],
          [c[2], c[3], m, n],
          [c[0], c[3], m],
          [c[1], c[2], n],
        ]
      : [
          [c[0], c[3], n, m],
          [c[2], c[1], m, n],
          [c[0], c[1], m],
          [c[2], c[3], n],
        ];
    faces
      .sort((a, b) => a[0][1] + a[1][1] - b[0][1] - b[1][1])
      .forEach((a, i) => {
        const base=a.length===3?(end?col[1]:'#e7b384'):shade(col[0],i%2?.87:1.04)
        this.poly(a,base,'#552f36')
        if(a.length!==4)return
        // Follow the slope so the courses stay aligned when the ridge moves.
        const rows=Math.max(2,Math.min(48,Math.round(Math.hypot(p,(ridge?d:w)/2)*3)))
        const mix=(l,r,f)=>[l[0]+(r[0]-l[0])*f,l[1]+(r[1]-l[1])*f]
        const g=this.ctx
        g.save()
        g.lineWidth=1
        for(let row=1;row<rows;row++){
          const left=mix(a[0],a[3],row/rows),right=mix(a[1],a[2],row/rows)
          g.beginPath();g.moveTo(...left);g.lineTo(...right)
          g.strokeStyle=shade(base,.78);g.stroke()
          g.beginPath();g.moveTo(left[0],left[1]-1);g.lineTo(right[0],right[1]-1)
          g.strokeStyle=shade(base,1.14);g.stroke()
        }
        g.restore()
      });
  }
  render(mode, dt, speed=1) {
    if(!this.opts.reducedMotion)this.clock += dt * (mode==='live'?[0,1,1.35,1.8][speed]:1);
    if (!this.loaded) return;
    this.resize();
    if (mode === 'creator' && this.creatorScene.person) {
      this.drawCreator();
      return;
    }
    if (!this.lot) return;
    const g = (this.ctx = this.g),
      lot = this.lot,
      s = this.displayed;
    this.hits = [];
    this.visible.clear();
    (this.performances??=new Map()).clear();
    // Smooth only the fraction between ticks. Pausing freezes the displayed beat.
    this.betweenTicks = this.lastMinute!==s.clock.minutes||this.opts.reducedMotion ? 0 :
      Math.min(.249,(this.betweenTicks||0)+dt*([0,1,4,15][speed]||0))
    this.lastMinute=s.clock.minutes

    const live=mode==='live'&&!this.menu&&!this.grid&&!this.isolated&&!!s.schedule&&!!s.lots;
    if(live){
      this.inCity=true;
      drawCity(this,dt,speed);
      this.drawBubbles();
      return;
    }
    if(this.inCity){
       const recenter=Math.abs(this.x-lot.width/2)>lot.width/2+2||Math.abs(this.z-lot.depth/2)>lot.depth/2+2;
       this.inCity=false;
       this.shiftY=0;
       if(recenter)this.frameLot();
       this.zoom=Math.max(.48,this.zoom);
       this.resize();
       this.dirty=true;
    }
    this.following=false;
    if (this.dirty) this.background();
    this.ctx=g;
    g.setTransform(this.scale, 0, 0, this.scale, this.cx, this.cy);
    const island=s.journal?.square?.books.town?.t.site2===lot.id||s.journal?.square?.books.town?.t.harbour===lot.id||!!s.journal?.coast?.lots.includes(lot.id)||s.journal?.chapters?.island===lot.id
    if (!this.isolated) this.box(-4000, -4000, 8000, 8000, island?'#4faebd':'#91be52');
    g.drawImage(this.bg, -1024, -700);

    const queue=[];
    const contours=this.queueLot(mode,dt,speed,queue);
    queue.sort((a,b)=>a[0]-b[0]).forEach(([,draw])=>draw());
    this.drawTop(mode);
    this.weather([{view:this,contours}]);
    this.drawBubbles();
  }
  queueLot(mode,dt,speed,queue) {
    const lot=this.lot,s=this.displayed,g=this.ctx;
    this.onAir=broadcasts(s,lot);
    this.precise=Object.values(lot.objects).some(o=>o.level===this.level&&(o.pose||o.trim));
    const island=s.journal?.square?.books.town?.t.site2===lot.id||s.journal?.square?.books.town?.t.harbour===lot.id||!!s.journal?.coast?.lots.includes(lot.id)||s.journal?.chapters?.island===lot.id
    const contours=contourScene(this);
    if(!this.grid)sunlight(this,contours);
    if(this.grid||mode==='build'||mode==='buy')guideGrid(this);

    if(lot.basement&&(this.level===0||this.level===4)){
      const {x,z,dx,dz}=lot.basement
      const a=x+(this.level?dx:0),b=z+(this.level?dz:0)
      this.tile(a,b,1,1,'#392332','#f7bc70')
      for(let j=0;j<5;j++){
        this.tile(a+.09,b+.08+j*.16,.82,.13,j%2?'#a36742':'#efb672','#613737',this.level?j*.08:0)
      }
    }
    if(island&&!this.level&&!this.cityPart){
      for(const [x,z,w,d] of [[-60,-60,lot.width+120,60],[-60,lot.depth,lot.width+120,60],[-60,0,60,lot.depth],[lot.width,0,60,lot.depth]])this.tile(x,z,w,d,'#57bbcc')
      for(let i=0;i<800;i++){
        const a=i%4,b=(i*19.73)%(lot.width+22)-11,c=hash(i,8)%30+1
        const [x,y]=this.project(...[[-c,b],[lot.width+c,b],[b,-c],[b,lot.depth+c]][a])
        this.box(x+Math.sin(this.clock+i)*3,y,4+i%11,1,i%3?'#98e2e3':'#359daa')
      }
    }
    if (!this.level)
      for (const p of Object.values(lot.pools || {})) {
        for (let i = 0; i < 42; i++)
          if (Math.sin(i + this.clock * 2) > 0.35) {
            const [x, y] = this.project(
              p.x0 + 0.45 + (((i * 31) % 97) / 97) * (p.x1 - p.x0 + 0.1),
              p.z0 + 0.45 + (((i * 57) % 101) / 101) * (p.z1 - p.z0 + 0.1),
            );
            this.box(x, y, 6 + (i % 4), 1, '#cffdf6');
          }
      }
    const add=(z,fn)=>queue.push([z,fn]);
    summer(this,s,lot,add)
    if(mode==='live')outside(this,s,lot,add,island)
    const focus=bodyOf(s.people?.[this.selected])
    const centre=mode==='live'&&this.walls==='cutaway'&&focus?.kind==='lot'&&focus.lotId===lot.id&&focus.level===this.level?this.project(focus.x,focus.z):null
    const companions=mode==='live'&&this.walls!=='up'?Object.values(s.animals??{}).filter(a=>
      a.lotId===lot.id&&!a.bound&&a.level===this.level&&(a.house===s.activeHouseholdId||a.term||a.course?.host===this.selected))
      .map(a=>this.project(a.x,a.z,a.rise||0)):[]
    const fadeMode=document.documentElement.dataset.fade
    const blend=this.opts.reducedMotion||fadeMode==='instant'?1:1-Math.exp(-dt*(fadeMode==='slow'?3:10))
    if(this.fadeLot!==lot){this.fadeLot=lot;this.fades=new Map()}
    const occlusion=(id,x,y,w,h,draw,overlap)=>{
      const blocked=overlap??(centre&&Math.abs(x-centre[0])<w&&y>centre[1]&&y-centre[1]<h||
         companions.some(([cx,cy])=>Math.abs(x-cx)<w&&y>=cy-1&&y-cy<h))
      const previous=this.fades.get(id)??1
      const rider=postOf(s.people?.[this.selected])?.key.startsWith('mount:')
      const alpha=previous+((blocked ? (rider ? .08 : .28) : 1)-previous)*(rider&&blocked?1:blend)
      if(!blocked&&alpha>.995){this.fades.delete(id);draw();return}
      this.fades.set(id,alpha)
      g.save();g.globalAlpha*=alpha;draw();g.restore()
    }
    freeWalls(this,contours,add,occlusion);
    const openings = {};
    this.gateBodies=mode==='live'&&lot.fences?gateBodies(this,s,lot):null
    for (const o of Object.values(lot.openings)) openings[o.wallId] = o;
    for (const w of [...Object.values(lot.walls), ...Object.values(lot.fences || {})]) {
      if (w.level !== this.level) continue;
      const f = w.dir === 'h',
        [x,depth] = this.project(w.x + (f ? 0.5 : 0), w.z + (f ? 0 : 0.5));
      if(this.inCity&&this.cityPart&&!w.path&&w.corner===undefined&&!this.cityFrame.visible(x,depth,50,125))continue;
      add(depth,()=>occlusion(w.id,x,depth,32,55,()=>this.wall(w,openings[w.id],!!w.defId)))
    }
    for (const o of Object.values(lot.objects)) {
      if (o.level !== this.level || ((o.id === this.ghost?.objectId || o.supportId===this.ghost?.objectId)&& this.ghost?.source === 'move'))
        continue;
      const def = this.content.objects[o.defId];
      if (!def) continue;
      const { w, d } = rotatedSize(def.footprint, o.rot);
      const centre=poseOf(o,def.footprint);
      let [x,depth] = this.project(centre.x,centre.z);
      const side=25*(w+d)*Math.max(centre.sx,centre.sz);
      if(this.inCity&&this.cityPart&&!this.cityFrame.visible(x,depth,side+76,side+150+Math.abs(o.pose?.lift||0)*30))continue;
      if (o.defId.includes('rug') || o.defId === 'picnic-blanket' || def.layer === 'rug') depth = -1000;
      if (o.supportId) depth += 13;
      if(/tree/.test(o.defId)){
        // Test the actual crown and trunk against the projected actor. Tall
        // trees can hide people three or four tiles behind their footprint.
        add(depth,()=>{
          const shape=o.pose||o.trim||o.facings?.length?centre:null
          let hit=false
          const targets=mode==='live'?[...(focus?.lotId===lot.id&&focus.level===this.level&&this.walls==='cutaway'?[this.project(focus.x,focus.z,focus.rise||0)]:[]),...companions]:[]
          for(const [a,b] of targets){
            if(depth<b-1||Math.abs(x-a)>side+12)continue
            const img=this.furniture(o.defId,(o.rot+this.r)%4,o.finishes,o.dyes,0,undefined,shape,undefined,o.facings)
            const origin=this.project(centre.x,centre.z,centre.lift)
            const px=Math.floor(a-origin[0]-img.dx),py=Math.floor(b-origin[1]-img.dy)
            for(let u=px-6;u<=px+6&&!hit;u+=6)for(let v=py-35;v<py;v+=5)
              if(u>=0&&u<img.w&&v>=0&&v<img.h&&img.mask[4*(v*img.w+u)+3]>32){hit=true;break}
            if(hit)break
          }
          occlusion(o.id,x,depth,0,0,()=>this.object(o),hit)
        })
      }else if(/plant|bookcase|wardrobe|cabinet|fridge|fountain/.test(o.defId)){
        add(depth,()=>occlusion(o.id,x,depth,22*(w+d),72,()=>this.object(o)))
      }else if(companions.length&&depth!==-1000&&companions.some(([cx,cy])=>Math.abs(x-cx)<16*(w+d)&&depth>cy&&depth-cy<42)){
        add(depth,()=>occlusion(o.id,x,depth,16*(w+d),42,()=>this.object(o)))
      }else add(depth, () => this.object(o));
    }
    if(mode==='live'){
      localAnimals(this,s,lot,add)
      localProduce(this,s,lot,add)
      yard(this,s,lot,add)
    }
    const carriedPlates=new Set(Object.values(s.journal?.arc?.cafes||{}).flat().flatMap(shop=>Object.values(shop.routes||{}).map(r=>r.plate)))
    for (const it of Object.values(s.items)) {
      if(carriedPlates.has(it.id))continue
      const t = it.position;
      if (it.stored || it.lotId !== lot.id || t.level !== this.level) continue;
      const support=lot.objects[t.onObjectId],sd=support&&this.content.objects[support.defId]
      const on=sd&&poseOf(support,sd.footprint)
      const height=on?on.lift+on.sy*(sd.surfaceHeight??.86):0
      const [x,base]=this.project(t.x,t.z)
      const y=this.project(t.x,t.z,height)[1]
      const depth=on?Math.max(base,this.project(on.x,on.z)[1])+(support.supportId?13:0):base
      add(depth+.43, () => {
        tableItem(g,it,x,y,s.clock.minutes+(this.betweenTicks||0),this.opts.reducedMotion);
        this.hits.push({
          p: { kind: 'item', itemId: it.id },
          test: (i,j)=>Math.abs(i-x)<10&&j>=y-(it.kind==='gift'?18:it.kind==='mess'?5:10)&&j<y+5,
        });
        this.visible.set(it.id, [x, y - 6]);
      });
    }
    if (!this.level && s.journal?.evening) {
      const { clubs, legacy } = s.journal.evening;
      const club = clubs[s.activeHouseholdId];
      if (club?.lot === lot.id && (club.until > s.clock.minutes || club.trophies.length || (club.show && club.entries.length))) {
        const [x, y] = this.project(lot.entry.x, lot.entry.z);
        add(y, () => clubStand(g, x - 24, y, club, legacy.projects));
      }
    }
    if(mode==='live'&&s.journal?.arc){
      for(const [owner,shops] of Object.entries(s.journal.arc.cafes))for(const shop of shops){
      if(lot.id!==(shop.lot||s.households[owner]?.homeLotId))continue
      const staff=Object.entries(shop.routes||{}).map(([guest,r])=>({guest,walk:r.path,start:r.start,job:r.job}))
      for(const tab of [...shop.tabs,...staff]){
        const person=s.people[tab.guest],loc=person?.location
        if(tab.paused!==undefined||!person?.cafeVisit||loc.kind!=='lot'||loc.lotId!==lot.id||loc.level!==this.level)continue
        const walking=loc.posture==='walking'
        const [gx,gy]=this.project(loc.x,loc.z,loc.rise||0)
        add(gy+48,()=>{
          if(tab.job!==undefined){
            this.box(gx-7,gy-19,14,12,['#4d958c','#ffd882','#85b6d2','#b25164','#999'][tab.job])
            this.box(gx-6,gy-18,12,2,'#fffada')
            if(tab.job===1){this.box(gx-9,gy-53,18,8,'#fffdf2');this.oval(gx,gy-53,12,5,'#fffdf2')}
            if(tab.job===2&&shop.routes[tab.guest]?.plate)for(let i=0;i<3;i++)this.oval(gx+10,gy-14-2*i,8,2,i===2?'#fffbd9':'#c6c7c9')
            if(tab.job===0){this.oval(gx+10,gy-16,9,3,'#fff4d8');this.box(gx+6,gy-20,7,4,'#c97939')}
            return
          }
          const match=[shop.match,...(shop.moreMatches||[])].find(m=>m?.players.includes(tab.guest)),idx=match?.players.indexOf(tab.guest)??-1
          if(idx>=0){
            const table=lot.objects[match.table]
            if(table&&!match.winner&&match.turn===idx){
              const [tx,ty]=this.project(table.x+1,table.z+1)
              const dx=tx-gx,dy=ty-gy,reach=Math.max(1,Math.hypot(dx,dy))
              const d= match.shot&&s.clock.minutes-match.shot<1&&!this.opts.reducedMotion?8:0
              g.strokeStyle='#6b3b20';g.lineWidth=3;g.beginPath();g.moveTo(gx-15*dx/reach,gy-17-15*dy/reach);g.lineTo(gx+(25+d)*dx/reach,gy-17+(25+d)*dy/reach);g.stroke()
              g.lineWidth=1;g.strokeStyle='#fad28c';g.stroke()
            }
            this.box(gx+8,gy-49,13,14,match.winner===tab.guest?'#bb6f2b':'#254d47')
            g.fillStyle='#ffedaf';g.font='bold 11px sans-serif';g.textAlign='center';g.fillText(String(match.score[idx]),gx+14,gy-38)
            return
          }
          this.box(gx+8,gy-45,10,10,'#673636');this.box(gx+10,gy-43,6,6,tab.served?'#8fdf90':'#ffce66')
          if(tab.requested!==undefined&&!tab.served&&!walking){
            this.box(gx+7,gy-40,13,16,'#753929');this.box(gx+8,gy-39,11,14,'#fff2c4')
            this.box(gx+10,gy-37,7,3,['#bf6832','#e9849f','#ecbb5e','#d7513e','#96bb36'][tab.requested])
            this.box(gx+10,gy-32,7,1,'#965831');this.box(gx+10,gy-29,5,1,'#965831')
          }
          if(person.anim.id==='eat'&&loc.posture!=='seated'){this.oval(gx+9,gy-14,6,3,'#fffada');this.box(gx+6,gy-18,6,4,'#c97939')}
        })
      }
    }
    }
    this.menuPerson = null;
    const home = s.households?.[lot.ownerHouseholdId]||s.households?.[s.activeHouseholdId];
    const story = s.journal?.years?.[home?.id];
    if (story && this.level === 0 && (lot.id === home.homeLotId||island&&s.journal.coast.festival>s.clock.minutes)) {
      if (story.partyUntil > s.clock.minutes) {
        const [x, y] = this.project(lot.entry.x, lot.entry.z);
        add(y + 1, () => {
          for (let i = -4; i <= 4; i++) {
            this.box(x + i * 7, y - 42 + 9 - Math.abs(i) * 2, 7, 1, '#603834');
            this.box(
              x + i * 7 + 1,
              y - 41 + 9 - Math.abs(i) * 2,
              5,
              6,
              ['#ed6358', '#ffe591', '#67daba'][(i + 6) % 3],
            );
          }
        });
      }
    }
    for (const p of Object.values(s.people)) {
      if(postOf(p)?.key?.startsWith('mount:'))continue
      const t = this.personPosition(p.id);
      if (!t || t.level !== this.level) continue;
      if (!this.menuPerson) this.menuPerson = p.id;
      const prev = this.poses.get(p.id);
      let pos = { ...t };
      if(!t.rise&&this.level===0&&s.journal?.square?.books.town?.t.site1===lot.id)pos.rise=elevation(s,t)
      const chair=s.journal?.square?.alarms?.[t.lotId]?.people[p.id]?null:sitting(this,p,pos)
      if (prev && prev.lotId===t.lotId && !chair && !this.opts.reducedMotion && Math.hypot(prev.x - t.x, prev.z - t.z) < 1.9) {
        const k = Math.exp(-18 * dt);
        pos.x += k * (prev.x - t.x);
        pos.z += k * (prev.z - t.z);
        if(t.level===prev.level&&(prev.rise||pos.rise))pos.rise=(pos.rise||0)+k*((prev.rise||0)-(pos.rise||0));
      }
      this.poses.set(p.id, pos);
      if(prev&&prev.lotId===t.lotId&&!chair&&!this.opts.reducedMotion&&speed){
        const angle=prev.facing-t.facing
        pos.facing+=Math.atan2(Math.sin(angle),Math.cos(angle))*Math.exp(-14*dt)
      }
      const shift = p.carriedBy?46:pos.posture === 'lying' || p.anim.id === 'shower' ? 26 : 2;
      const depth=this.project(pos.x,pos.z)[1]
      // Draw after this seat, but let a nearer desk, table or screen cover the lap.
      const bodyDepth=chair?Math.max(chair.depth+0.1,depth+1):depth+shift
      const surface=workSurface(this,p,pos)
      if(surface&&surface.depth>bodyDepth){
         surface.above=true
         add(surface.depth+.6,()=>surface.paint?.())
      }
      add(bodyDepth, () => this.person(p,pos,s,chair,surface));
    }
    return contours;
  }
  drawTop(mode) {
    const lot=this.lot,s=this.displayed,g=this.ctx;
    if (this.walls==='up'&&!this.roofs&&!this.roofEdit&&lot.ceilings) {
      for(const [key,color] of Object.entries(lot.ceilings)){
        const [floor,x,z]=key.split(':').map(Number)
        if(floor!==this.level||!lot.floors[key]||!/^#[0-9a-f]{6}$/i.test(color))continue
        const top=(dx,dz)=>this.project(x+dx,z+dz,2.1)
        this.poly([top(0,0),top(1,0),top(1,1),top(0,1)],color,'#472e3e28')
      }
    }
    if(this.walls==='up'&&!this.roofs&&!this.roofEdit)surfaces(this,true);
    if ((this.roofs && this.walls === 'up') || this.roofEdit)
      for (const roof of Object.values(lot.roofs || {})) if (roof.level === this.level){
       this.roof(roof)
       if(roof.dormer&&!roof.rings){
         const [x,y]=this.project((roof.x0+roof.x1)/2,(roof.z0+roof.z1)/2,2.1+Math.min(roof.x1-roof.x0,roof.z1-roof.z0)*Math.tan(roof.pitch*Math.PI/180)*.25)
         this.poly([[x-16,y],[x-16,y-20],[x,y-34],[x+16,y-20],[x+16,y]],'#ffd598','#5c3640')
         this.poly([[x-20,y-19],[x,y-38],[x+20,y-19],[x+17,y-15],[x,y-30],[x-17,y-15]],'#ba523a','#592e37')
         this.box(x-10,y-19,20,19,'#653833')
         for(let j=0;j<2;j++)for(let i=0;i<2;i++)this.box(x-8+i*9,y-17+j*8,7,7,'#adedea')
       }
      }
    if (this.ghost) {
      const o = this.ghost,
        def = this.content.objects[o.defId],
        { w, d } = rotatedSize(def.footprint, o.rot);
      this.poly(footprint(o,def.footprint).map(p=>this.project(p.x,p.z)),o.ok ? '#85ff74a1' : '#fb504c9b', '#663932');
      const base=lot.objects[o.objectId]||(o.source==='inventory'&&s.households[s.activeHouseholdId].inventory[o.inventoryIndex]?.object);
      const preview={...base,...o,id:o.objectId};
      if(def.layer==='surface')preview.previewBase=Object.values(lot.objects).find(p=>p.level===o.level&&this.content.objects[p.defId]&&supported(footprint(o,def.footprint),p,this.content.objects[p.defId]));
      this.object(preview,true);
      if(base&&o.source==='move')for(const v of carried(lot,this.content,base,preview))this.object({...v,previewBase:preview},true);
    }
    for (const h of [this.paint, this.build, this.outline])
      if (h) {
        const col = (h === this.build ? !this.buildOK : h === this.paint ? !this.paintOK : false)
          ? '#ff604d99'
          : '#50ddbd99';
        if(h.rings?.length){trace(this,h.rings);g.fillStyle=col;g.fill('evenodd');g.strokeStyle='#fff6a2';g.stroke();}
        else for (const a of h.tiles || []) this.tile(a.x, a.z, 1, 1, col, '#fff6a2');
        for (const key of [
          ...(h.newWalls || []),
          ...(h.removedWalls || []),
          ...(h.openingEdges || []),
          ...(h.sides || []).map((t) => t.wallId),
        ]) {
          const stroke=lot.strokes?.[key];
          if(stroke){
            for(const {a,b} of flatten(stroke.points)){
              const lo=this.project(a.x,a.z),hi=this.project(b.x,b.z);
              this.poly([lo,hi,[hi[0],hi[1]-48],[lo[0],lo[1]-48]],col);
              this.line(lo[0],lo[1]-48,hi[0],hi[1]-48,'#fff4bf');
            }
            continue;
          }
          if(!key.includes(':'))continue;
          const e = parseEdgeKey(key),
            a = this.project(e.x, e.z),
            b = this.project(e.x + Number(e.dir === 'h'), e.z + Number(e.dir === 'v'));
          this.poly([a, b, [b[0], b[1] - 48], [a[0], a[1] - 48]], col, '#fff4bf');
        }
      }
    if (this.grid && this.build?.furnishings) {
      const byDepth = this.build.furnishings.map(o => [this.project(o.x,o.z)[1],o]);
      for(const [,o] of byDepth.sort((a,b)=>a[0]-b[0]))this.object(o,true);
    }
    if(mode==='build'||mode==='buy'){stepDraft(this,sketches.get(s));freePreview(this)}
  }
  lamplight(contours) {
    const lot=this.lot,g=this.ctx;
        for (let o of Object.values(lot.objects))
          if (o.level === this.level && (o.defId.includes('lamp')||o.artwork?.kind===6&&o.artwork.lit)) {
            g.save();
            clipLamp(this,contours?.lights.get(o.id));
            const pose=poseOf(o,this.content.objects[o.defId].footprint);
            const [a,b]=this.project(pose.x,pose.z,(o.artwork?.kind===6?.75:1.3)*pose.sy+pose.lift),
              grad = g.createRadialGradient(a, b, 0, a, b, 68);
            grad.addColorStop(0, '#ffdb7db3');
            grad.addColorStop(1, '#ffb74700');
            this.box(a - 70, b - 70, 140, 140, grad);
            g.restore();
          }
  }
  weather(layers,streetLights) {
    const s=this.displayed,g=this.ctx;
    const rx=Math.ceil(this.canvas.width/this.scale)+16,ry=Math.ceil(this.canvas.height/this.scale)+16;
    const hour = (s.clock.minutes / 60) % 24;
    if (!this.menu && !this.grid) {
      const night = clamp(Math.max((hour - 17) / 4, (7 - hour) / 2), 0, 1);
      if (night) {
        this.box(-rx,-ry,2*rx,2*ry, 'rgba(40,28,92,' + night * 0.49 + ')');
        for(const entry of layers)entry.view.lamplight(entry.contours);
        streetLights?.(night);
      }
      const weather = s.weather?.current;
      if (this.opts.weatherEffects && ['snow', 'rain'].includes(weather)) {
        const snow = weather === 'snow';
        this.box(-rx,-ry,2*rx,2*ry, snow ? '#ffffff44' : '#26386322');
        const ratio=Math.max(.56,Math.min(1.7,this.scale));
        const count=clamp(Math.round(this.canvas.width*this.canvas.height/2380),150,760);
        const t=this.opts.reducedMotion?0:this.clock;
        g.save();
        g.setTransform(1,0,0,1,0,0);
        const w=this.canvas.width+12,h=this.canvas.height+12;
        for(let i=0;i<count;i++){
          const speed=(snow?42:225)*ratio*(.72+(hash(i,8)%57)*.01);
          const x=((.004+hash(i,29)*.001)*w-t*(snow?8:28)*ratio+w*20000)%w-6;
          const y=(hash(i,77)*.001*h+t*speed)%h-6;
          const b=Math.max(1,Math.round((i%3?1.5:2.2)*ratio));
          this.box(x+(snow?Math.sin(t*1.7+i)*3:0),y,b,snow?b:3*b,i%3?'#efffff91':'#efffffbd');
        }
        g.restore();
      }
    }
  }
  drawBubbles(){
    const g=this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if(!this.bubbles.size)return;
    const shown = new Set(), labels=[];
    // Speakers at a crowded table can share one line. Keep the selected
    // resident's words in view and stack distinct nearby replies.
    const speakers=[...this.bubbles.entries()].sort(([i,a],[j,b])=>
      Number(j===this.selected)-Number(i===this.selected)||b.end-a.end);
    for (const [id, b] of speakers) {
      if (b.end < this.clock) {
        this.bubbles.delete(id);
        continue;
      }
      const anchor = this.anchorOf({ personId: id });
      if (!anchor?.visible || shown.has(b.text)) continue;
      g.font = '16px Pixel';
      const limit = clamp(this.canvas.width - 34, 32, 336);
      if (b.layout?.limit !== limit) b.layout = this.speechLines(b.text, limit);
      const { lines, width: w } = b.layout;
      const h = 9 + 18 * lines.length;
      const x = Math.round(clamp(anchor.x - w / 2, 8, this.canvas.width - w - 8));
      const top=(this.inset.top || 0)+4;
      const bottom=this.canvas.height-(this.inset.bottom||0)-6;
      const natural=Math.round(Math.max(top,anchor.y-h-11));
      const y=[natural,...labels.map(q=>q.y-h-6),Math.round(anchor.y+50)]
        .filter(k=>k>=top&&k+h<=bottom&&Math.abs(k-natural)<145)
        .find(k=>labels.every(q=>q.x+q.w+5<=x||q.x>=x+w+5||q.y+q.h+4<=k||q.y>=k+h+4));
      if(y===undefined)continue;
      labels.push({x,y,w,h});
      shown.add(b.text);
      if(y===natural&&y+h+5<anchor.y){
        const tail=Math.round(clamp(anchor.x,x+11,x+w-11));
        for(let i=0;i<5;i++)this.box(tail-6+i,y+h+2*i,13-2*i,2,'#563234');
        for(let i=0;i<4;i++)this.box(tail-4+i,y+h+2*i-2,9-2*i,2,'#fff2c9');
      }
      this.box(x, y, w, h, '#563234');
      this.box(x + 2, y + 2, w - 4, h - 4, '#fff2c9');
      g.fillStyle = '#563234';
      lines.forEach((line, i) => g.fillText(line, x + 9, y + 19 + 18 * i, w - 18));
    }
  }
}
