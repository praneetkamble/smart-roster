import { inRange, minutes, weekday } from './dates';
import type { Assignment, CalendarType, Cell, CoverageRule, Dataset, ISODate, Roster } from './types';
import { bpKey } from './types';

export const CALENDAR_LABEL: Record<CalendarType, string> = {
  ALL_DAYS: '365 days (incl. Sundays & public holidays)',
  DAILY_EXCEPT_PH: 'Daily, public holidays off',
  MON_SAT_EXCEPT_PH: 'Mon–Sat, Sundays & public holidays off',
  MON_FRI_EXCEPT_PH: 'Mon–Fri, weekends & public holidays off',
};

export const CALENDAR_SHORT: Record<CalendarType, string> = {
  ALL_DAYS: '365',
  DAILY_EXCEPT_PH: 'Daily ex-PH',
  MON_SAT_EXCEPT_PH: 'Mon–Sat ex-PH',
  MON_FRI_EXCEPT_PH: 'Mon–Fri ex-PH',
};

export function isHoliday(ds: Dataset, date: ISODate) {
  return ds.holidays.some((h) => h.date === date);
}

export function holidayName(ds: Dataset, date: ISODate) {
  return ds.holidays.find((h) => h.date === date)?.name;
}

/** Does the brand+process operate on this date according to its calendar? */
export function operates(calendar: CalendarType, date: ISODate, holiday: boolean): boolean {
  const wd = weekday(date);
  switch (calendar) {
    case 'ALL_DAYS':
      return true;
    case 'DAILY_EXCEPT_PH':
      return !holiday;
    case 'MON_SAT_EXCEPT_PH':
      return !holiday && wd !== 0;
    case 'MON_FRI_EXCEPT_PH':
      return !holiday && wd !== 0 && wd !== 6;
  }
}

/** Minimum people required for a rule on a date (0 = closed). */
export function required(ds: Dataset, rule: CoverageRule, date: ISODate): number {
  const ov = rule.dateOverrides.find((o) => o.date === date);
  if (ov) return ov.minStaff;
  if (!operates(rule.calendar, date, isHoliday(ds, date))) return 0;
  const byWd = rule.minStaffByWeekday[weekday(date)];
  return byWd ?? rule.minStaff;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Working hours must be HH:MM and end after start (overnight windows are not modelled). */
export function ruleHoursValid(r: CoverageRule) {
  return HHMM.test(r.shiftStart) && HHMM.test(r.shiftEnd) && minutes(r.shiftEnd) > minutes(r.shiftStart);
}

/** Precomputed lookups used by the generator and validator. */
export class Index {
  readonly ds: Dataset;
  readonly ruleByKey = new Map<string, CoverageRule>();
  readonly primariesByKey = new Map<string, string[]>();
  readonly backupsByKey = new Map<string, string[]>();
  readonly primaryKeysByEmp = new Map<string, string[]>();
  readonly backupKeysByEmp = new Map<string, string[]>();
  readonly empById;
  readonly brandById;
  readonly processById;
  readonly podById;

  constructor(ds: Dataset) {
    this.ds = ds;
    this.empById = new Map(ds.employees.map((e) => [e.id, e]));
    this.brandById = new Map(ds.brands.map((b) => [b.id, b]));
    this.processById = new Map(ds.processes.map((p) => [p.id, p]));
    this.podById = new Map(ds.pods.map((p) => [p.id, p]));
    for (const r of ds.rules) this.ruleByKey.set(bpKey(r.brandId, r.processId), r);
    for (const a of ds.assignments) {
      const emp = this.empById.get(a.employeeId);
      if (!emp || !emp.active) continue;
      const k = bpKey(a.brandId, a.processId);
      const byKey = a.role === 'PRIMARY' ? this.primariesByKey : this.backupsByKey;
      const byEmp = a.role === 'PRIMARY' ? this.primaryKeysByEmp : this.backupKeysByEmp;
      if (!byKey.has(k)) byKey.set(k, []);
      if (!byEmp.has(a.employeeId)) byEmp.set(a.employeeId, []);
      if (!byKey.get(k)!.includes(a.employeeId)) byKey.get(k)!.push(a.employeeId);
      if (!byEmp.get(a.employeeId)!.includes(k)) byEmp.get(a.employeeId)!.push(k);
    }
  }

  activeEmployees() {
    return this.ds.employees.filter((e) => e.active);
  }
  primaries(key: string) {
    return this.primariesByKey.get(key) ?? [];
  }
  backups(key: string) {
    return this.backupsByKey.get(key) ?? [];
  }
  primaryKeys(empId: string) {
    return this.primaryKeysByEmp.get(empId) ?? [];
  }
  backupKeys(empId: string) {
    return this.backupKeysByEmp.get(empId) ?? [];
  }
  requiredFor(key: string, date: ISODate) {
    const r = this.ruleByKey.get(key);
    return r ? required(this.ds, r, date) : 0;
  }
  bpLabel(key: string) {
    const [b, p] = key.split('|');
    return `${this.brandById.get(b)?.name ?? b} · ${this.processById.get(p)?.code ?? p}`;
  }
  empName(id: string) {
    return this.empById.get(id)?.name ?? id;
  }

  /** Is the employee on approved leave / comp-off on this date? */
  leaveOn(empId: string, date: ISODate) {
    return this.ds.leaves.find((l) => l.employeeId === empId && inRange(date, l.start, l.end));
  }
  compOffOn(empId: string, date: ISODate) {
    return this.ds.compOffs.find((c) => c.employeeId === empId && c.date === date);
  }

  /**
   * Earliest start / latest end across the brand+process windows an employee
   * must staff today. Returns the span in hours.
   */
  shiftSpan(keys: string[]): { start: number; end: number; hours: number } | null {
    const rules = (keys.map((k) => this.ruleByKey.get(k)).filter(Boolean) as CoverageRule[]).filter(ruleHoursValid);
    if (!rules.length) return null;
    const start = Math.min(...rules.map((r) => minutes(r.shiftStart)));
    const end = Math.max(...rules.map((r) => minutes(r.shiftEnd)));
    return { start, end, hours: (end - start) / 60 };
  }
}

export function cellOf(r: Roster, empId: string, date: ISODate): Cell | undefined {
  return r.cells[empId]?.[date];
}

/** People counted toward a brand+process on a date: working primaries plus backups covering it. */
export function coverers(ix: Index, r: Roster, key: string, date: ISODate): { id: string; asBackup: boolean }[] {
  const out: { id: string; asBackup: boolean }[] = [];
  for (const id of ix.primaries(key)) if (cellOf(r, id, date)?.s === 'W') out.push({ id, asBackup: false });
  for (const [empId, days] of Object.entries(r.cells)) {
    // People removed or deactivated after the roster was built no longer count.
    if (!ix.empById.get(empId)?.active) continue;
    const c = days[date];
    if (c?.s === 'W' && c.covers?.includes(key) && !out.some((o) => o.id === empId)) out.push({ id: empId, asBackup: true });
  }
  return out;
}

/** Keys that an employee is actually responsible for on a date (primary + covers that operate). */
export function dutiesOn(ix: Index, r: Roster, empId: string, date: ISODate): string[] {
  const c = cellOf(r, empId, date);
  if (!c || c.s !== 'W') return [];
  const keys = ix.primaryKeys(empId).filter((k) => ix.requiredFor(k, date) > 0);
  for (const k of c.covers ?? []) if (!keys.includes(k) && ix.ruleByKey.has(k)) keys.push(k);
  return keys;
}

export const assignmentKey = (a: Assignment) => bpKey(a.brandId, a.processId);

export const cloneRoster = (r: Roster): Roster => JSON.parse(JSON.stringify(r));
