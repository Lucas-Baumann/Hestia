import type { IrisCheckinStatus, IrisRecurrenceType } from './iris.schemas.js';

export interface RecurrenceRule {
  recurrenceType: IrisRecurrenceType;
  recurrenceInterval?: number;
  recurrenceDaysOfWeek?: number[];
  recurrenceDayOfMonth?: number | null;
  recurrenceUntilLocalDate?: string | null;
}

export interface StreakResult {
  currentStreak: number;
  bestStreak: number;
  doneCount: number;
  skippedCount: number;
  scheduledCount: number;
  adherenceRate: number;
}

const MS_PER_DAY = 86_400_000;

function parseLocalDate(localDate: string): { year: number; month: number; day: number } {
  const parts = localDate.split('-');
  return {
    year: Number(parts[0]),
    month: Number(parts[1]),
    day: Number(parts[2]),
  };
}

function localDateToUtcMs(localDate: string): number {
  const { year, month, day } = parseLocalDate(localDate);
  return Date.UTC(year, month - 1, day);
}

function formatLocalDateFromUtcMs(utcMs: number): string {
  const d = new Date(utcMs);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate(),
  ).padStart(2, '0')}`;
}

export function addDaysLocalDate(localDate: string, days: number): string {
  return formatLocalDateFromUtcMs(localDateToUtcMs(localDate) + days * MS_PER_DAY);
}

export function diffDaysLocalDate(fromLocalDate: string, toLocalDate: string): number {
  return Math.round((localDateToUtcMs(toLocalDate) - localDateToUtcMs(fromLocalDate)) / MS_PER_DAY);
}

function getDayOfWeekLocalDate(localDate: string): number {
  return new Date(localDateToUtcMs(localDate)).getUTCDay();
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function listLocalDatesBetween(fromLocalDate: string, toLocalDate: string): string[] {
  const diff = diffDaysLocalDate(fromLocalDate, toLocalDate);
  if (diff < 0) return [];
  const dates: string[] = [];
  const startMs = localDateToUtcMs(fromLocalDate);
  for (let i = 0; i <= diff; i++) {
    dates.push(formatLocalDateFromUtcMs(startMs + i * MS_PER_DAY));
  }
  return dates;
}

export function getTodayLocalDateInTimezone(timezone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function matchesRecurrence(
  rule: RecurrenceRule,
  startLocalDate: string,
  targetLocalDate: string,
): boolean {
  if (targetLocalDate < startLocalDate) return false;
  if (rule.recurrenceUntilLocalDate && targetLocalDate > rule.recurrenceUntilLocalDate) {
    return false;
  }

  const interval = Math.max(1, rule.recurrenceInterval ?? 1);
  const diffDays = diffDaysLocalDate(startLocalDate, targetLocalDate);

  switch (rule.recurrenceType) {
    case 'NONE':
      return targetLocalDate === startLocalDate;
    case 'DAILY':
      return diffDays % interval === 0;
    case 'WEEKDAYS': {
      const dow = getDayOfWeekLocalDate(targetLocalDate);
      return dow >= 1 && dow <= 5;
    }
    case 'WEEKLY': {
      const targetDow = getDayOfWeekLocalDate(targetLocalDate);
      const allowedDays =
        rule.recurrenceDaysOfWeek && rule.recurrenceDaysOfWeek.length > 0
          ? rule.recurrenceDaysOfWeek
          : [getDayOfWeekLocalDate(startLocalDate)];
      if (!allowedDays.includes(targetDow)) return false;

      const startDow = getDayOfWeekLocalDate(startLocalDate);
      const startWeekSundayMs = localDateToUtcMs(startLocalDate) - startDow * MS_PER_DAY;
      const targetWeekSundayMs = localDateToUtcMs(targetLocalDate) - targetDow * MS_PER_DAY;
      const diffWeeks = Math.round((targetWeekSundayMs - startWeekSundayMs) / (7 * MS_PER_DAY));
      return diffWeeks % interval === 0;
    }
    case 'MONTHLY': {
      const start = parseLocalDate(startLocalDate);
      const target = parseLocalDate(targetLocalDate);
      const diffMonths = (target.year - start.year) * 12 + (target.month - start.month);
      if (diffMonths < 0 || diffMonths % interval !== 0) return false;
      const desiredDay = rule.recurrenceDayOfMonth ?? start.day;
      const effectiveDay = Math.min(desiredDay, daysInMonth(target.year, target.month));
      return target.day === effectiveDay;
    }
    default:
      return false;
  }
}

export function calculateRoutineStreak(
  rule: RecurrenceRule,
  startLocalDate: string,
  checkinsByDate: ReadonlyMap<string, IrisCheckinStatus>,
  todayLocalDate: string,
  windowDays: number = 30,
): StreakResult {
  if (todayLocalDate < startLocalDate) {
    return {
      currentStreak: 0,
      bestStreak: 0,
      doneCount: 0,
      skippedCount: 0,
      scheduledCount: 0,
      adherenceRate: 0,
    };
  }

  const allDates = listLocalDatesBetween(startLocalDate, todayLocalDate);
  const scheduledDates = allDates.filter((d) => matchesRecurrence(rule, startLocalDate, d));

  let bestStreak = 0;
  let running = 0;
  for (const date of scheduledDates) {
    const status = checkinsByDate.get(date);
    if (status === 'DONE') {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (status !== 'SKIPPED') {
      running = 0;
    }
  }

  let currentStreak = 0;
  for (let i = scheduledDates.length - 1; i >= 0; i--) {
    const date = scheduledDates[i]!;
    const status = checkinsByDate.get(date);
    if (date === todayLocalDate && !status) continue;
    if (status === 'DONE') currentStreak += 1;
    else if (status === 'SKIPPED') continue;
    else break;
  }

  const windowStart = addDaysLocalDate(todayLocalDate, -(Math.max(1, windowDays) - 1));
  const effectiveWindowStart = windowStart > startLocalDate ? windowStart : startLocalDate;
  const windowScheduled = scheduledDates.filter((d) => d >= effectiveWindowStart);

  let doneCount = 0;
  let skippedCount = 0;
  for (const date of windowScheduled) {
    const status = checkinsByDate.get(date);
    if (status === 'DONE') doneCount += 1;
    else if (status === 'SKIPPED') skippedCount += 1;
  }

  const denominator = windowScheduled.length - skippedCount;
  const adherenceRate = denominator > 0 ? Math.round((doneCount / denominator) * 100) : 0;

  return {
    currentStreak,
    bestStreak,
    doneCount,
    skippedCount,
    scheduledCount: windowScheduled.length,
    adherenceRate,
  };
}

export function detectTimeConflicts(
  items: ReadonlyArray<{ id: string; allDay: boolean; startAt: string; endAt: string }>,
): Set<string> {
  const conflictedIds = new Set<string>();
  const timed = items
    .filter((i) => !i.allDay)
    .map((i) => ({
      id: i.id,
      start: new Date(i.startAt).getTime(),
      end: new Date(i.endAt).getTime(),
    }))
    .filter((i) => i.end > i.start)
    .sort((a, b) => a.start - b.start);

  for (let i = 0; i < timed.length; i++) {
    const current = timed[i]!;
    for (let j = i + 1; j < timed.length; j++) {
      const next = timed[j]!;
      if (next.start < current.end) {
        conflictedIds.add(current.id);
        conflictedIds.add(next.id);
      } else {
        break;
      }
    }
  }

  return conflictedIds;
}
