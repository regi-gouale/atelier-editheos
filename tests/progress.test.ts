import { describe, expect, it } from 'vitest';
import { activitySummary, dailyGoal, localDateAt, manuscriptQuota, writingActivity,
  type ActivityEvent, type Origin } from '../src/domain/progress';

const calendar = [1, 2, 3, 4, 5].map((n) => ({ date: `2026-12-0${n}`, scheduled: n !== 5 }));
const words = (count: number) => Array(count).fill('mot').join(' ');

describe('E10 — eleven sequential reference rows', () => {
  it('ends at 540 words, 5 activity events, 4 writing days, streak 2', () => {
    let text = '';
    const events: ActivityEvent[] = [];
    // Test harness only: retained receipts simulate already committed mutations.
    // This is not a D1 idempotency or authorization test.
    const receipts = new Map<string, { text: string; origin: Origin; event: ActivityEvent | null }>();
    function commit(id: string, day: number, origin: Origin, next: string, expected: number[]) {
      const old = receipts.get(id);
      if (old) {
        expect({ text: next, origin }).toEqual({ text: old.text, origin: old.origin });
        if (old.event) events.push(old.event); // Simulate duplicate delivery to projector.
      } else {
        const event = writingActivity({ mutationId: id, origin, beforeText: text, afterText: next,
          committedAt: new Date(`2026-12-0${day}T12:00:00Z`), timeZone: 'Europe/Paris' });
        text = next;
        receipts.set(id, { text: next, origin, event });
        if (event) events.push(event);
      }
      const summary = activitySummary(events, calendar, `2026-12-0${day}`);
      expect([text.split(' ').length, summary.events, summary.writtenDays, summary.streak]).toEqual(expected);
    }
    commit('A', 1, 'writing', words(300), [300, 1, 1, 1]);
    commit('A', 1, 'writing', words(300), [300, 1, 1, 1]);
    commit('B', 1, 'import', words(1000), [1000, 1, 1, 1]);
    commit('C', 1, 'restore', words(300), [300, 1, 1, 1]);
    commit('J2', 2, 'import', words(500), [500, 1, 1, 1]);
    // J2 is only missed after it ends, before any J3 writing.
    expect(activitySummary(events, calendar, '2026-12-03').streak).toBe(0);
    commit('D', 3, 'writing', words(550), [550, 2, 2, 1]);
    commit('D', 3, 'writing', words(550), [550, 2, 2, 1]);
    commit('E', 4, 'writing', `autre ${words(549)}`, [550, 3, 3, 2]);
    commit('F', 4, 'writing', words(530), [530, 4, 3, 2]);
    commit('F', 5, 'writing', words(530), [530, 4, 3, 2]);
    commit('G', 5, 'writing', words(540), [540, 5, 4, 2]);
    expect(activitySummary(JSON.parse(JSON.stringify(events)), calendar, '2026-12-05'))
      .toEqual({ events: 5, writtenDays: 4, streak: 2 });
  });
});

describe('commit-time activity and calendar boundaries', () => {
  it('does not count identical text, styles, import or restoration', () => {
    for (const origin of ['writing', 'import', 'restore'] as const) {
      expect(writingActivity({ mutationId: 'x', origin, beforeText: 'texte', afterText: origin === 'writing' ? 'texte' : 'autre',
        committedAt: new Date('2026-12-01T12:00:00Z'), timeZone: 'UTC' })).toBeNull();
    }
  });
  it('uses the server commit day at midnight, including DST and prospective zones', () => {
    expect(localDateAt(new Date('2026-12-01T23:01:00Z'), 'Europe/Paris')).toBe('2026-12-02');
    expect(localDateAt(new Date('2026-12-01T23:01:00Z'), 'America/New_York')).toBe('2026-12-01');
    expect(localDateAt(new Date('2026-03-29T22:30:00Z'), 'Europe/Paris')).toBe('2026-03-30');
    expect(localDateAt(new Date('2026-10-25T23:30:00Z'), 'Europe/Paris')).toBe('2026-10-26');
  });
  it('rejects invalid counts, dates, time zones and incomplete calendars', () => {
    expect(() => dailyGoal(-1, 0, 1)).toThrow('INVALID_COUNT');
    expect(() => manuscriptQuota(NaN, 2000)).toThrow('INVALID_COUNT');
    expect(() => localDateAt(new Date(), 'invented')).toThrow();
    expect(() => activitySummary([], [], '2026-02-30')).toThrow('INVALID_LOCAL_DATE');
    expect(() => activitySummary([], [calendar[0], calendar[2]], '2026-12-03')).toThrow('NON_CONTIGUOUS_CALENDAR');
  });
  it('rejects inconsistent duplicate events instead of silently rewriting history', () => {
    const event = writingActivity({ mutationId: 'x', origin: 'writing', beforeText: '', afterText: 'texte',
      committedAt: new Date('2026-12-01T12:00:00Z'), timeZone: 'UTC' })!;
    expect(() => activitySummary([event, { ...event, committedAt: '2026-12-01T13:00:00.000Z' }], calendar, '2026-12-05'))
      .toThrow('CONFLICTING_ACTIVITY_EVENT');
  });
});

describe('personal goal and commercial quota remain independent', () => {
  it('rounds upward, treats achieved goals and zero remaining days explicitly', () => {
    expect(dailyGoal(40000, 1000, 30).wordsPerDay).toBe(1300);
    expect(dailyGoal(2001, 1000, 3).wordsPerDay).toBe(334);
    expect(dailyGoal(100, 200, 0)).toEqual({ remainingWords: 0, wordsPerDay: 0, needsSchedule: false });
    expect(dailyGoal(2000, 1000, 0)).toEqual({ remainingWords: 1000, wordsPerDay: null, needsSchedule: true });
    expect(manuscriptQuota(2001, 2000)).toEqual({ allowed: false, excessWords: 1 });
    expect(manuscriptQuota(2000, 2000).allowed).toBe(true);
    expect(manuscriptQuota(1999, 2000).allowed).toBe(true);
  });
});
