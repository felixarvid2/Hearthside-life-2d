import type { Roof } from '../core/types';
// The draft never enters a save or the undo stack until the pointer is released.
export const roofDraft = new WeakMap<Roof, Roof>();
