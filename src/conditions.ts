import type { Condition, Meters, MeterKey } from './types.ts';

/** True when every part of the condition holds. A missing condition is always true. */
export function checkCondition(
  cond: Condition | undefined,
  flags: Record<string, unknown>,
  meters: Meters,
): boolean {
  if (!cond) return true;
  const has = (f: string) => Object.prototype.hasOwnProperty.call(flags, f);
  if (cond.all && !cond.all.every(has)) return false;
  if (cond.any && cond.any.length > 0 && !cond.any.some(has)) return false;
  if (cond.none && cond.none.some(has)) return false;
  if (cond.meters) {
    for (const key of Object.keys(cond.meters) as MeterKey[]) {
      const range = cond.meters[key];
      const value = meters[key];
      if (!range || typeof value !== 'number') continue;
      if (typeof range.min === 'number' && value < range.min) return false;
      if (typeof range.max === 'number' && value > range.max) return false;
    }
  }
  return true;
}

/** Every flag name a condition mentions. */
export function flagsInCondition(cond: Condition | undefined): string[] {
  if (!cond) return [];
  return [...(cond.all ?? []), ...(cond.any ?? []), ...(cond.none ?? [])];
}
