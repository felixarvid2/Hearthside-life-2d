import { assemble } from './notation';
import stove from './scores/stove';
import meals from './scores/meals';
import chores from './scores/chores';
import garden from './scores/garden';
export const collection = assemble([stove, meals, chores, garden]);
export const ageOrder = ['baby', 'toddler', 'child', 'teen', 'youngAdult', 'adult', 'elder'];
// Age ranges here control preview as well as dispatch. The interaction itself
// retains its own availability rules in the simulation.
export function canPerform(scene, age) {
  const n = age === 'preteen' ? 2 : ageOrder.indexOf(age);
  const flags = scene.flags;
  const limits = flags.match(/([0-6])([0-6])?/);
  return limits
    ? n >= Number(limits[1]) && n <= Number(limits[2] || 6)
    : n >= (scene.book.id === 'stove' ? 3 : 2);
}
