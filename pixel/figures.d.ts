import type { Appearance, Outfit } from '../src/core/types';
export function avatar(
  appearance: Appearance,
  outfit: Outfit,
  frame?: number,
  back?: boolean,
  wet?: boolean,
  profile?: boolean,
  mood?: string,
  stage?: string,
): HTMLCanvasElement;
export const images: Record<string, HTMLImageElement>;
