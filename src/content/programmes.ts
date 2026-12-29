import type { ActionInstance } from '../core/types';

// Identifiers are saved in the action, never translated or tied to a menu index.
export const channels = [
  ['news', 'Nyheter', 'News'],
  ['reef', 'Under ytan', 'Ocean life'],
  ['match', 'Fotboll', 'Football'],
  ['food', 'Matstudion', 'Cooking'],
  ['orbit', 'Rymdresan', 'Space travel'],
  ['forecast', 'Vädret', 'Weather'],
] as const;
export const games = [
  ['race', 'Rally', 'Rally'],
  ['blocks', 'Färgblock', 'Colour blocks'],
  ['flight', 'Stjärnjakt', 'Star chase'],
  ['garden', 'Min odling', 'My garden'],
] as const;

export function programmes(id: string) {
  if (id === 'watchTv' || id === 'streamVideo') return channels;
  if (id === 'playComputerGames') return games;
  return [];
}

const work: Record<string, string> = {
  practiceProgramming: 'code', programGig: 'code', writeArticle: 'article', writeBook: 'book',
  writePaper: 'paper', researchOnline: 'research', jobSearch: 'jobs', adoptOnline: 'family',
  doHomework: 'study',
};

export function screenContent(a: ActionInstance): string | undefined {
  const options = programmes(a.interactionId);
  return options.find(([id]) => id === a.data.programme)?.[0] ?? options[0]?.[0] ?? work[a.interactionId];
}

export function sameScreen(a: ActionInstance | undefined, id: string, target: ActionInstance['target']) {
  return !!a && !a.cancelRequested && a.phase !== 'cleanup' && a.interactionId === id &&
    target.kind === 'object' && a.target.kind === 'object' && target.objectId === a.target.objectId &&
    programmes(id).length > 0;
}
