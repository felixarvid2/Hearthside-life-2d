import type { Entry, Option } from './model';

// A design is a square of palette indices. The old 8 by 8 binary prints
// use transparent and ink-black, i.e. the first two entries of this palette.
export const pigment = [
  '',
  '#342640',
  '#676499',
  '#9268b4',
  '#bc3d68',
  '#f47b8c',
  '#dc622a',
  '#ffbd48',
  '#f9ea85',
  '#fff9ec',
  '#95d66c',
  '#28896b',
  '#19535d',
  '#3abdbc',
  '#51a7f1',
  '#375baf',
];
export const inkPattern = /^(?:[0-9a-f]{64}|[0-9a-f]{256}|[0-9a-f]{576}|[0-9a-f]{1024})$/;
export const positions: Option[] = [
  ['arm', 'Höger underarm|Right forearm'],
  ['left', 'Vänster underarm|Left forearm'],
  ['upper', 'Höger överarm|Right upper arm'],
  ['upperL', 'Vänster överarm|Left upper arm'],
  ['hand', 'Höger hand|Right hand'],
  ['handL', 'Vänster hand|Left hand'],
  ['leg', 'Höger vad|Right calf'],
  ['legL', 'Vänster vad|Left calf'],
  ['neck', 'Nacke|Neck'],
  ['back', 'Rygg|Back'],
];
export const inkAt = (t: Entry['t'], part: string) => t['ink.' + part] || (t.placement === part ? t.ink : '');
export const designs = (entry: Entry) =>
  Array.from({ length: 12 }, (_, i) => entry.t['print.' + i]).filter((a) => inkPattern.test(a));
export function keepDesign(h: Entry, design: string) {
  const previous = new Set([design, h.t.motif, ...designs(h)].filter((a) => inkPattern.test(a)));
  Array.from(previous)
    .slice(0, 12)
    .forEach((a, i) => (h.t['print.' + i] = a));
  h.t.motif = design;
}
export function inked(t: Entry['t']) {
  return positions.filter(([k]) => inkPattern.test(inkAt(t, k)));
}
function fileOld(t: Entry['t']) {
  const part = t.placement;
  if (part && positions.some(([key]) => key === part) && inkPattern.test(t.ink) && !t['ink.' + part]) {
    t['ink.' + part] = t.ink;
    if (t.artist) t['artist.' + part] = t.artist;
  }
}
export function putInk(b: Entry, part: string, pattern: string, artist: string, day: number) {
  if (!inkPattern.test(pattern) || !positions.some(([k]) => part === k)) return false;
  fileOld(b.t);
  b.t.placement = part;
  b.t.artist = artist;
  b.t.ink = pattern;
  b.t['ink.' + part] = pattern;
  b.t['artist.' + part] = artist;
  b.n['date.' + part] = day;
  return true;
}
export function removeInk(b: Entry, part: string) {
  fileOld(b.t);
  if (b.t.placement === part) {
    delete b.t.ink;
    delete b.t.placement;
    delete b.t.artist;
  }
  delete b.t['ink.' + part];
  delete b.t['artist.' + part];
  delete b.n['date.' + part];
  if (!b.t.ink) {
    const next = inked(b.t)[0]?.[0];
    if (next) {
      b.t.placement = next;
      b.t.ink = b.t['ink.' + next];
      b.t.artist = b.t['artist.' + next] || '';
    }
  }
}
export function designSize(key: string) {
  if (/^(?:(?:previous\.)?pack\d+|archive\.pack\d+\.\d+)$/.test(key)) return 8192;
  if (/^(?:motif|ink|pattern|proofInk|ink\.[A-Za-z]+|print\.\d+)$/.test(key)) return 1024;
  if (key === 'echoLook') return 32768;
  if (key === 'proofLook') return 16384;
  return 320;
}
