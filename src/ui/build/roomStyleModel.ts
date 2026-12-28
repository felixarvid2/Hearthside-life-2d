import type { FinishRef } from '../../core/types';
import { WALL_HEIGHT_PRESETS, type GameAPI, type RoomDoorSpec } from '../../game/api';
export type RoomStyle = {
  height: number;
  wall: FinishRef | null;
  floor: FinishRef | null;
  doorDef: string;
  doorSide: RoomDoorSpec['side'];
  windowDef: string;
  windowSide: RoomDoorSpec['side'];
};

export function validStyle(db: GameAPI['content'], s: RoomStyle) {
  function surface(kind: 'wall' | 'floor', ref: FinishRef | null) {
    if (ref === null) return true;
    const def = (kind === 'floor' ? db.floorDesigns : db.wallDesigns)[ref?.designId];
    return def?.status === 'ready' && def.palettes.some((p) => p.id === ref.paletteId);
  }
  function opening(kind: 'door' | 'window', id: string) {
    const d = db.openings[id];
    return id === '' || (d?.kind === kind && d.status === 'ready');
  }
  const sides = ['n', 'e', 's', 'w'];
  return (
    !!s &&
    WALL_HEIGHT_PRESETS.some((p) => p.height === s.height) &&
    sides.includes(s.doorSide) &&
    sides.includes(s.windowSide) &&
    opening('door', s.doorDef) &&
    opening('window', s.windowDef) &&
    surface('wall', s.wall) &&
    surface('floor', s.floor)
  );
}
