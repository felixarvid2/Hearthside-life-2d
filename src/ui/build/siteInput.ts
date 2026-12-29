import type { GameAPI } from '../../game/api';
import type { Blueprint, XY } from '../../life/studio/model';

export interface SiteInput {
  start(plan: Blueprint, at?: XY): void;
  pick(x: number, y: number, hover?: boolean): boolean;
  cancel(): boolean;
  confirm(): void;
  active(): boolean;
}
export const siteInput = new WeakMap<GameAPI, SiteInput>();
