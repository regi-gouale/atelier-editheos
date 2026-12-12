/** Pure domain rules. Call only with authenticated, committed server events.
 * This module neither authorizes requests nor persists/deduplicates SQL writes. */
export type Origin = 'writing' | 'import' | 'restore';
export interface ActivityEvent {
  mutationId: string;
  committedAt: string;
  timeZone: string;
  localDate: string;
}
export interface CalendarDay {
  /** Persisted local date and scheduling decision; never recompute historical days. */
  date: string;
  scheduled: boolean;
}

function nonNegativeInteger(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('INVALID_COUNT');
}

function assertDate(value: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(`${value}T00:00:00Z`)) ||
      new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) {
    throw new RangeError('INVALID_LOCAL_DATE');
  }
}

export function localDateAt(instant: Date, timeZone: string): string {
  if (!Number.isFinite(instant.getTime())) throw new RangeError('INVALID_COMMIT_TIME');
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instant);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** Text must already be extracted from semantic nodes, excluding styles.
 * Origin and commit time come from the server command, never the request body. */
export function writingActivity(input: {
  mutationId: string; origin: Origin; beforeText: string; afterText: string;
  committedAt: Date; timeZone: string;
}): ActivityEvent | null {
  if (!input.mutationId.trim()) throw new RangeError('INVALID_MUTATION_ID');
  if (!['writing', 'import', 'restore'].includes(input.origin)) throw new RangeError('INVALID_ORIGIN');
  const localDate = localDateAt(input.committedAt, input.timeZone);
  if (input.origin !== 'writing' || input.beforeText === input.afterText) return null;
  return { mutationId: input.mutationId, committedAt: input.committedAt.toISOString(),
    timeZone: input.timeZone, localDate };
}

/** Rebuild aggregates from retained events, including after a system restore.
 * Repeated event delivery is ignored; inconsistent duplicates are rejected.
 * Calendar must contain every day of the tracked period, including rest days. */
export function activitySummary(events: readonly ActivityEvent[], calendar: readonly CalendarDay[], today: string) {
  assertDate(today);
  const unique = new Map<string, ActivityEvent>();
  for (const event of events) {
    assertDate(event.localDate);
    if (!event.mutationId.trim() || localDateAt(new Date(event.committedAt), event.timeZone) !== event.localDate) {
      throw new RangeError('INVALID_ACTIVITY_EVENT');
    }
    const prior = unique.get(event.mutationId);
    if (prior && (prior.committedAt !== event.committedAt || prior.timeZone !== event.timeZone || prior.localDate !== event.localDate)) {
      throw new Error('CONFLICTING_ACTIVITY_EVENT');
    }
    unique.set(event.mutationId, event);
  }
  const dates = new Set([...unique.values()].filter((e) => e.localDate <= today).map((e) => e.localDate));
  let streak = 0;
  let previous: string | undefined;
  for (const day of calendar) {
    assertDate(day.date);
    if (previous && Date.parse(`${day.date}T00:00:00Z`) - Date.parse(`${previous}T00:00:00Z`) !== 86400000) {
      throw new RangeError('NON_CONTIGUOUS_CALENDAR');
    }
    previous = day.date;
    if (day.date > today || !day.scheduled) continue;
    if (dates.has(day.date)) streak += 1;
    else if (day.date < today) streak = 0;
  }
  return { events: [...unique.values()].filter((e) => e.localDate <= today).length, writtenDays: dates.size, streak };
}

export function dailyGoal(target: number, currentWords: number, remainingScheduledDays: number) {
  [target, currentWords, remainingScheduledDays].forEach(nonNegativeInteger);
  const remainingWords = Math.max(0, target - currentWords);
  return { remainingWords,
    wordsPerDay: remainingWords === 0 ? 0 : remainingScheduledDays === 0 ? null : Math.ceil(remainingWords / remainingScheduledDays),
    needsSchedule: remainingWords > 0 && remainingScheduledDays === 0 };
}

/** Commercial quota is independent of personal goal. Caller retains rejected text. */
export function manuscriptQuota(proposedTotalWords: number, quota: number) {
  [proposedTotalWords, quota].forEach(nonNegativeInteger);
  return { allowed: proposedTotalWords <= quota, excessWords: Math.max(0, proposedTotalWords - quota) };
}
