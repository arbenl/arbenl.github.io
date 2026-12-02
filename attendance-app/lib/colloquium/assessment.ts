import type { ColloquiumWeek } from './types';

export const MAX_COLLOQUIUM_ANSWER = 120;

export function colloquiumWeek(test: string | null | undefined): ColloquiumWeek {
  return test === '2' ? 12 : 7;
}

export function colloquiumTitle(week: ColloquiumWeek): string {
  return week === 12 ? 'Kolokviumi II' : 'Kolokviumi I';
}

export function colloquiumLink(path: string, week: ColloquiumWeek): string {
  return week === 12 ? path + '?test=2' : path;
}
