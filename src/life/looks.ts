import type { ContentDB } from '../content/types';
import { OUTFIT_CATEGORIES, type Appearance, type Outfit, type OutfitCategory } from '../core/types';
import { isHex, validateOutfit } from '../characters/outfits';

export type Haircut = Pick<Appearance['hair'], 'styleId' | 'color' | 'highlight'>;
export interface Look {
  name: string;
  hair: Haircut;
  category: OutfitCategory;
  outfit: Outfit;
}
export function haircut(h: Haircut): Haircut {
  return { styleId: h.styleId, color: h.color, highlight: h.highlight };
}
export function validHair(h: Haircut, db: ContentDB): boolean {
  return (
    !!h &&
    db.hair[h.styleId]?.status === 'ready' &&
    isHex(h.color) &&
    (h.highlight === null || isHex(h.highlight))
  );
}
export function validLook(l: Look, db: ContentDB) {
  try {
    return (
      typeof l.name === 'string' &&
      l.name.trim().length > 0 &&
      l.name.length <= 32 &&
      OUTFIT_CATEGORIES.includes(l.category) &&
      validHair(l.hair, db) &&
      !!l.outfit.layers &&
      Array.isArray(l.outfit.accessories) &&
      Object.keys(l.outfit.layers).every((k) => ['full', 'top', 'bottom', 'shoes', 'outer'].includes(k)) &&
      !validateOutfit(l.outfit, l.category, db).length
    );
  } catch {
    return false;
  }
}

const key = 'hearthside-pixel.looks.v1';
export function readLooks(db: ContentDB): Look[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(data) ? data.filter((l) => validLook(l, db)).slice(0, 40) : [];
  } catch {
    return [];
  }
}
export function saveLooks(items: Look[]): boolean {
  try {
    if (items.length > 40) return false;
    localStorage.setItem(key, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}
