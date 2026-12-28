import { newId } from '../../core/ids';
import { type LifeContext, fail, ok } from '../shared';
import { type Blueprint, copy, maxDesigns, validBlueprint } from './model';
import { type Project, buildProject } from './build';

export type StudioAction =
  | Project
  | { kind: 'shelve'; plan: Blueprint }
  | { kind: 'discardDesign'; id: string };
export function library(c: LifeContext, a: StudioAction) {
  const j = c.s.journal!;
  switch (a.kind) {
    case 'shelve': {
      if (!validBlueprint(c.db, a.plan)) return fail('Choose a valid design and a name.');
      if (j.designs.length >= maxDesigns) return fail('Your design library is full.');
      j.designs.unshift({ ...copy(a.plan), name: a.plan.name.trim(), id: newId(c.s, 'plan') });
      return ok;
    }
    case 'discardDesign': {
      if (!j.designs.some((d) => d.id === a.id)) return fail('Select a saved design.');
      j.designs = j.designs.filter((d) => d.id !== a.id);
      return ok;
    }
    case 'construct':
      return c.build?.(buildProject(c.s, a)) ?? fail('Go home before building.');
  }
}
