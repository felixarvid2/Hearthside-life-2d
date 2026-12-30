// System actions are valid in both live queues and saved worlds, even without a catalogue entry.
import type { InteractionDef } from './types';

function builtin(id: string, name: string, icon: string, behavior: string, kind: InteractionDef['kind']): InteractionDef {
  return {
    id, name, description: name, icon, kind, slotKinds: [], anims: { perform: 'idle' }, posture: 'standing',
    duration: { kind: 'fixed', minutes: 0 }, needsPerHour: {}, needsOnComplete: {}, behavior,
    autonomy: { enabled: false, ads: {}, tags: [] }, allowVisitors: true, status: 'ready',
  };
}

/** System interactions the simulation needs even when content does not define them. */
export const BUILTIN_INTERACTIONS: Readonly<Record<string, InteractionDef>> = {
  housekeeping: {...builtin('housekeeping','Housekeeping','clean','housekeeping','tile'),ages:['youngAdult','adult','elder']},
  chapterTask: {...builtin('chapterTask','Shared activity','family','chapterTask','tile'),ages:['toddler','child','teen','youngAdult','adult','elder']},
  goHere: builtin('goHere', 'Go Here', 'walk', 'goHere', 'tile'),
  goToWork: builtin('goToWork', 'Go to Work', 'work', 'goToWork', 'self'),
  /** Milestone 8: walk to the lot entry and set off for school (children and teens). */
  goToSchool: builtin('goToSchool', 'Go to School', 'book', 'goToSchool', 'self'),
  /** Internal: walk to the lot entry and leave the lot (visitors going home). Never offered in menus. */
  leaveLot: builtin('leaveLot', 'Go Home', 'home', 'leaveLot', 'self'),
  /** Internal (Milestone 7): walk to the lot entry and set off for another lot (data.lotId, data.arriveAt). Never offered in menus. */
  travelTo: builtin('travelTo', 'Travel', 'move', 'travelTo', 'self'),
  /** Invite the person in front of you to your home (a visit in about an hour). Offered with the socials. */
  inviteHome: builtin('inviteHome', 'Invite to My Home', 'home', 'inviteHome', 'self'),
  /** Internal: a place at a wedding ceremony (data.eventId, role, fx, fz; sim/ceremony.ts). Never offered in menus. */
  attendCeremony: { ...builtin('attendCeremony', 'Attend the Ceremony', 'home', 'attendCeremony', 'tile'), ages: ['child', 'teen', 'youngAdult', 'adult', 'elder'] },
};
