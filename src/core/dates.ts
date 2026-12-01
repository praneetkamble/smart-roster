import type { ISODate, Weekday } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

export const toISO = (y: number, m: number, d: number): ISODate => `${y}-${pad(m)}-${pad(d)}`;

export function parseISO(d: ISODate): { y: number; m: number; d: number } {
  const [y, m, day] = d.split('-').map(Number);
  return { y, m, d: day };
}

/** Weekday computed in UTC so results never depend on the browser's time zone. */
export function weekday(d: ISODate): Weekday {
  const { y, m, d: day } = parseISO(d);
  return new Date(Date.UTC(y, m - 1, day)).getUTCDay() as Weekday;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function monthDates(y: number, m: number): ISODate[] {
  const out: ISODate[] = [];
  for (let d = 1; d <= daysInMonth(y, m); d++) out.push(toISO(y, m, d));
  return out;
}

export function addDays(d: ISODate, n: number): ISODate {
  const { y, m, d: day } = parseISO(d);
  const t = new Date(Date.UTC(y, m - 1, day + n));
  return toISO(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

export function inRange(d: ISODate, start: ISODate, end: ISODate) {
  return d >= start && d <= end;
}

/**
 * Splits a month into Monday–Sunday weeks, clipped to the month.
 * Weekly-off entitlement is evaluated per segment.
 */
export function monthWeeks(y: number, m: number): ISODate[][] {
  const weeks: ISODate[][] = [];
  let cur: ISODate[] = [];
  for (const d of monthDates(y, m)) {
    if (weekday(d) === 1 && cur.length) {
      weeks.push(cur);
      cur = [];
    }
    cur.push(d);
  }
  if (cur.length) weeks.push(cur);
  return weeks;
}

/**
 * A Mon–Sun week belongs to the month that contains its Sunday. So the
 * weekly off for a week that starts in one month and ends in the next is
 * planned in the later month (inside that month's part of the week).
 */
export const weekOwesOff = (week: ISODate[]) => week.length > 0 && weekday(week[week.length - 1]) === 0;

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const fmtDate = (d: ISODate) => {
  const { m, d: day } = parseISO(d);
  return `${WEEKDAY_SHORT[weekday(d)]} ${day} ${MONTH_NAMES[m - 1].slice(0, 3)}`;
};

export const minutes = (hhmm: string) => {
  const [h, mm] = hhmm.split(':').map(Number);
  return h * 60 + mm;
};
