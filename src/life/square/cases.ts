import type { WorldState, Person } from '../../core/types';
import { type Entry, type View, type Option } from './model';
import { fail } from '../shared';

const dossier = (step: number) => 'case' + step;
const prefix = (step: number, id: string) => 'held.' + step + '.' + id + '.';
const fields = (step: number) => {
  const key = dossier(step);
  const more =
    step === 19
      ? ['patient']
      : step === 13
        ? [
            'suspect',
            'sceneLot',
            'statement',
            'sceneDay',
            'sceneHour',
            'evidence',
            'photoEvidence',
            'second',
            'corroborated',
            'print',
            'printResult',
            'traceX',
            'traceZ',
            'traceLevel',
            'timeSeen',
            'candidates',
            'reportCount',
          ]
        : ['doctorNotes'];
  return [
    key,
    key + 'type',
    key + 'opened',
    key + 'test',
    key + 'follow',
    key + 'plan',
    key + 'site',
    ...more,
  ];
};
export function archived(b: Entry | undefined, step: number) {
  if (!b) return [];
  return Object.keys(b.t)
    .filter((k) => k === prefix(step, b.t[k]) + dossier(step))
    .map((k) => b.t[k]);
}
export function booked(s: WorldState, patient: string, doctor: Person, key: string) {
  const step = Number(key.slice(4));
  const current = s.journal!.square.books;
  return Object.values(s.people).some((q) => {
    const b = current[q.id];
    return b && ((q.id !== doctor.id && b.t[key] === patient) || !!b.t[prefix(step, patient) + key]);
  });
}
function move(b: Entry, step: number, from: string, to?: string) {
  for (const field of fields(step)) {
    const k = from + field;
    if (to !== undefined) {
      if (k in b.t) b.t[to + field] = b.t[k];
      if (k in b.n) b.n[to + field] = b.n[k];
    }
    delete b.t[k];
    delete b.n[k];
  }
}
function applicant(v: View, id: string) {
  const [house, i] = id.split('.');
  return v.step === 19 ? v.s.journal?.years[house]?.pets[Number(i)]?.name : v.s.people[id]?.firstName;
}
export function release(v: View) {
  const { step, u, x } = v,
    key = dossier(step),
    id = u.t[key];
  if (id && step === 19) {
    const [house, i] = id.split('.'),
      client = x.books[house];
    if (client?.t['vet' + i] === v.p.id) {
      delete client.t['hospital' + i];
      delete client.n['leaveAt' + i];
      delete client.t['vet' + i];
    }
  }
  move(u, step, '');
}
function editable(v: View) {
  const j = v.s.journal!,
    id = v.p.id;
  return (
    !j.chapters.jobs.some((a) => a.n === v.step && a.key.startsWith('square.') && a.who.includes(id)) &&
    !Object.values(j.square.books).some(
      (b) => b.t.callHost === id && b.n.callStep === v.step && b.n.callPhase === 1,
    )
  );
}
export function ward(v: View) {
  const { step, s, u, p, lot, act, show } = v,
    key = dossier(step),
    active = u.t[key];
  if (step === 19 && active) {
    const [owner, i] = active.split('.'),
      client = v.x.books[owner];
    if (client) {
      const site = s.lots[client.t['hospital' + i]];
      if (site && client.n['leaveAt' + i] > v.now)
        show('⌖ ' + site.name + ' · ' + Math.ceil(client.n['leaveAt' + i] - v.now) + ' min');
      if ((!site || site.id !== lot.id || !(client.n['leaveAt' + i] > v.now)) && applicant(v, active)) {
        act('recall', 'Kalla tillbaka djuret|Readmit animal', () => {
          if (!editable(v)) return fail('Someone is busy or away.');
          client.t['hospital' + i] = lot.id;
          client.n['leaveAt' + i] = Math.ceil(v.now) + 360;
          client.t['vet' + i] = p.id;
        });
      }
    }
  }
  const ids = archived(u, step);
  if (!ids.length && !active) return;
  const busy = editable(v) ? '' : '…';
  if (active) {
    act(
      'holdCase',
      step === 13 ? 'Lägg åt sidan|Put on hold' : 'Nästa patient|Next patient',
      () => {
        if (!editable(v) || active.length > 68) return fail('Someone is busy or away.');
        move(u, step, '', prefix(step, active));
      },
      { why: busy },
    );
    act(
      'discharge',
      step === 13 ? 'Avskriv ärendet|Dismiss case' : 'Skriv ut utan behandling|Discharge without treatment',
      () => {
        if (!editable(v)) return fail('Someone is busy or away.');
        release(v);
      },
      { why: busy },
    );
  }
  if (ids.length) {
    act(
      'resumeCase',
      step === 13 ? 'Återuppta fall|Resume case' : 'Öppna journal|Open record',
      (_, id) => {
        if (!editable(v) || !ids.includes(id)) return fail('Someone is busy or away.');
        if (active) move(u, step, '', prefix(step, active));
        move(u, step, prefix(step, id), '');
      },
      {
        why: busy,
        options: ids.map(
          (id) => [id, (applicant(v, id) || '—') + ' · ' + u.n[prefix(step, id) + key] + '/4'] as Option,
        ),
      },
    );
  }
}

export function participant(v: View, action: string) {
  const { step, u, s } = v;
  if(step===15&&action==='portrait')return s.people[u.t.booking]
  if (step === 12) {
    if (['exam', 'sample', 'resolve'].includes(action)) return s.people[u.t.case12];
    if (action.startsWith('control.')) return s.people[action.slice('control.'.length)];
  }
  if (step === 13) {
    if (action === 'witness') return s.people[u.t.case13];
    if (action === 'verify') return s.people[u.t.second];
    if (action === 'prepare') return s.people[u.t.suspect];
  }
}
