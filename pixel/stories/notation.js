// Three characters name the two wrist targets and the body's supporting pose.
// Targets are in local sprite pixels. Left hands read the same table in reverse.
// The wrist path is further limited by each age's articulated arm length.
export const hand = {
  a: [8, -8],
  b: [5, -11],
  c: [3, -16],
  d: [7, -3],
  e: [16, -11],
  f: [19, -16],
  g: [12, -5],
  h: [10, -30],
  i: [0, -12],
  j: [3, -23],
  k: [9, -12],
  l: [2, -6],
  m: [0, -20],
  n: [10, -16],
  o: [14, -18],
  p: [17, -22],
  q: [8, -22],
  r: [14, -14],
  s: [10, -20],
  t: [10, -26],
  u: [14, -27],
  v: [4, -30],
  w: [19, -10],
  x: [-5, -14],
  y: [-4, -21],
  z: [-4, -8],
  A: [11, -9],
  B: [3, -13],
  C: [-2, -16],
  D: [-1, -4],
  E: [15, -7],
  F: [18, -13],
  G: [9, -6],
  H: [6, -26],
  I: [1, -15],
  J: [5, -19],
  K: [-7, -12],
  L: [-8, -9],
  M: [-7, -18],
  N: [-9, -15],
  O: [7, -14],
  P: [12, -23],
  Q: [6, -17],
  R: [12, -12],
  S: [11, -18],
  T: [12, -26],
  U: [7, -28],
  V: [2, -26],
  W: [17, -18],
  X: [-3, -11],
  Y: [-2, -24],
  Z: [-6, -6],
};
// Hip shift and drop, torso angle, shoulder turn, head shift and nod,
// right foot lead, left foot lead and vertical impulse off the ground.
export const body = {
  n: [0, 0, 0, 0, 0, 0, 0, 0, 0],
  f: [1, 1, 7, 2, 1, 1, 1, 0, 0],
  b: [-2, 0, -9, -1, -1, -1, 0, 1, 0],
  s: [0, 4, 3, 0, 0, 2, 2, 2, 0],
  l: [-1, 1, -9, -1, -1, 1, 0, 2, 0],
  r: [1, 3, 14, 2, 2, 2, 3, 0, 0],
  d: [0, 1, 2, 0, 0, 3, 0, 0, 0],
  u: [0, -1, -3, 1, 1, -3, 0, 0, 0],
  a: [0, 2, 2, 1, 1, 2, 0, 0, 0],
  i: [0, 2, -4, -1, -2, 2, 0, 1, 0],
  h: [1, -1, 3, 0, 1, -2, 0, 0, 1.5],
  t: [0, 1, 5, 4, 3, -1, 2, -2, 0],
  w: [2, 1, 6, 2, 2, 0, 4, -1, 0],
  j: [0, 0, 3, 1, 1, -1, 2, 2, 6],
  y: [1, 0, -6, 2, 2, -2, 4, 3, 10],
  k: [-1, -1, -4, 1, 1, -1, 6, 0, 0],
  p: [-2, 1, -6, -2, -2, 0, -1, 4, 0],
  x: [-1, 6, 6, -1, 0, 3, 3, 2, 0],
  c: [0, 2, -2, -2, -1, 2, -1, -1, 0],
  e: [2, -1, 9, 3, 2, -2, 3, 0, 0],
  v: [1, 5, 12, 1, 2, 2, 4, 0, 0],
  o: [0, -1, -2, 0, 0, -1, 2, 2, 0],
  m: [-1, 1, -5, -2, -2, 1, 0, 1, 0],
  g: [-1, 0, -3, -4, -3, -1, -1, 2, 0],
  q: [-1, 2, -4, 1, 1, 2, -2, 1, 0],
  z: [0, 1, 0, 0, 0, 1, 0, 0, 0],
};
const poseCache = new Map();
function readPose(key) {
  if (poseCache.has(key)) return poseCache.get(key);
  const [r, l, b] = key;
  const R = hand[r],
    L = hand[l],
    B = body[b];
  if (!R || !L || !B || !/^[A-Za-z]{2}[a-z][!_~+-]*$/.test(key)) throw Error('Unknown keyframe ' + key);
  const rotation = key.includes('+') ? -0.95 : key.includes('-') ? 0.95 : 0;
  const pose = {
    key,
    length: key.includes('!') ? 0.54 : key.includes('~') ? 1.38 : 1,
    hold: key.includes('_') ? 0.58 : 0,
    attack: key.includes('!'),
    joints: [R[0], R[1], -L[0], L[1], ...B, rotation],
  };
  poseCache.set(key, pose);
  return pose;
}
export function phrases(clip) {
  if (clip.frames) return clip.frames;
  const rest = readPose('aan');
  let count = 0;
  const frames = [{ at: 0, pose: rest }];
  const add = (pose, weight = 1) => {
    count += pose.length * weight;
    frames.push({ at: count, pose });
    if (pose.hold) {
      count += pose.hold;
      frames.push({ at: count, pose });
    }
  };
  const beats = clip.score.split('.');
  for (const key of beats) add(readPose(key));
  add(rest, 0.92);
  for (const point of frames) point.at /= count;
  clip.frames = frames;
  return frames;
}
export function assemble(texts) {
  const books = [],
    scenes = [],
    all = [],
    byId = new Map(),
    route = new Map();
  for (const text of texts) {
    let book, scene;
    for (const line of text.trim().split('\n')) {
      const s = line.trim();
      if (!s || s.startsWith('//')) continue;
      const [name, en] = s.slice(s.indexOf(' ') + 1).split('|');
      if (!name || !en) throw Error('Missing translation ' + s);
      const key = s.slice(0, s.indexOf(' '));
      if (s[0] === '#') {
        book = { id: key.slice(1), sv: name, en, scenes: [] };
        books.push(book);
      } else if (s[0] === '@') {
        const [rules, flags, ...title] = name.split(' '),
          id = key.slice(1);
        scene = { id, sv: title.join(' '), en, rules: rules.split(','), flags, book, clips: [] };
        scenes.push(scene);
        book.scenes.push(scene);
        for (const trigger of scene.rules) {
          if (route.has(trigger)) throw Error('Conflicting scene ' + trigger);
          route.set(trigger, scene);
        }
      } else {
        const [score, ...title] = name.split(' ');
        const [props, fx = ''] = key.split('+');
        const [right, left = '-'] = props.split(':');
        const index = scene.clips.length;
        const id = scene.id + '.' + (index + 1);
        const clip = {
          number: all.length + 1,
          id,
          scene,
          sv: title.join(' '),
          en,
          score,
          index,
          right,
          left,
          fx,
        };
        if (byId.has(id)) throw Error('Duplicate movement ' + id);
        byId.set(id, clip);
        all.push(clip);
        scene.clips.push(clip);
      }
    }
  }
  return { books, scenes, all, byId, route };
}
