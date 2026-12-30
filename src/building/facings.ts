import type { CommandContext } from '../core/commands';
import type { PlacedObject } from '../core/types';
import { type LifeContext, ok, fail } from '../life/shared';
import { emit } from './commands';
import { editAccess } from './plans';

/** Local material masks use the model's stable material index. Only 12 × 12
 * colour samples are stored. No file name, metadata or external URL. */
export type Facing = {
  part: number;
  zone?: string;
  ink: string;
  cm: number;
  reverse?: boolean;
  mirror?: boolean;
  pixels?: string;
};
export type Refinish = { kind: 'facing'; id: string; layers: Facing[] };
export function validLayers(layers: Facing[]) {
  return (
    Array.isArray(layers) &&
    layers.length <= 31 &&
    new Set(layers.map((l) => l?.part)).size === layers.length &&
    layers.every(
      (l) =>
        l &&
        Number.isInteger(l.part) &&
        l.part >= 0 &&
        l.part < 31 &&
        (l.zone === undefined || (typeof l.zone === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(l.zone))) &&
        Number.isInteger(l.cm) &&
        l.cm >= 10 &&
        l.cm <= 450 &&
        typeof l.ink === 'string' &&
        /^#[a-f0-9]{6}$/i.test(l.ink) &&
        (l.pixels === undefined || (typeof l.pixels === 'string' && /^[a-f0-9]{864}$/i.test(l.pixels))) &&
        (l.reverse === undefined || typeof l.reverse === 'boolean') &&
        (l.mirror === undefined || typeof l.mirror === 'boolean'),
    )
  );
}
export function copyLayers(layers: Facing[], pictures = true): Facing[] {
  return layers.map((l) => ({
    part: l.part,
    ...(l.zone ? { zone: l.zone } : {}),
    ink: l.ink,
    cm: l.cm,
    ...(l.reverse ? { reverse: true } : {}),
    ...(l.mirror ? { mirror: true } : {}),
    ...(pictures && l.pixels ? { pixels: l.pixels } : {}),
  }));
}
export const hasPrint = (o: Pick<PlacedObject, 'trim' | 'facings'>) =>
  !!(o.trim?.pixels || o.facings?.some((f) => f.pixels));
export const unprinted = <T extends Pick<PlacedObject, 'trim' | 'facings'>>(o: T): T => ({
  ...o,
  ...(o.trim ? { trim: { ...o.trim, pixels: undefined } } : {}),
  ...(o.facings ? { facings: copyLayers(o.facings, false) } : {}),
});
export function refinish(c: LifeContext, a: Refinish) {
  const { s, db } = c;
  const access = editAccess(s, s.activeLotId, s.activeHouseholdId);
  if ('reason' in access) return fail(access.reason);
  const { lot } = access,
    obj = lot.objects[a.id];
  if (!c.build || !obj || !db.objects[obj.defId]?.model?.asset || !validLayers(a.layers))
    return fail('Invalid pattern.');
  const old = obj.facings,
    next = a.layers.length ? copyLayers(a.layers) : undefined;
  const write = (ctx: CommandContext, layers: Facing[] | undefined) => {
    const target = ctx.state.lots[lot.id].objects[a.id];
    if (layers) target.facings = layers;
    else delete target.facings;
    emit(ctx, lot.id, 'all');
    return ok;
  };
  const apply = (ctx: CommandContext) => write(ctx, next);
  return c.build({
    label: 'Furniture material',
    apply,
    reapply: apply,
    revert: (ctx) => {
      write(ctx, old);
    },
  });
}
