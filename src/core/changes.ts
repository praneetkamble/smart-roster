import { inRange, monthDates } from './dates';
import { cloneRoster } from './model';
import { applyAction } from './actions';
import { errorCount, validate } from './validate';
import type { Dataset, ISODate, Issue, LeaveType, Roster } from './types';

export interface ChangeResult {
  ds: Dataset;
  roster: Roster;
  before: Issue[];
  after: Issue[];
  newIssues: Issue[];
  resolvedIssues: Issue[];
}

export function diffIssues(before: Issue[], after: Issue[]) {
  const b = new Set(before.map((i) => i.id));
  const a = new Set(after.map((i) => i.id));
  return {
    newIssues: after.filter((i) => !b.has(i.id)),
    resolvedIssues: before.filter((i) => !a.has(i.id)),
  };
}

/**
 * Records that an employee cannot work (leave, sickness) after the roster
 * exists. Only the affected days change; everything else stays as published
 * so the rest of the team is not reshuffled.
 */
export function markUnavailable(
  ds: Dataset,
  r: Roster,
  employeeId: string,
  start: ISODate,
  end: ISODate,
  type: LeaveType,
  note?: string,
): ChangeResult {
  const before = validate(ds, r);
  const nds: Dataset = {
    ...ds,
    leaves: [...ds.leaves, { id: `lv-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4)}`, employeeId, start, end, type, note }],
  };
  const n = cloneRoster(r);
  for (const d of monthDates(r.year, r.month)) {
    if (!inRange(d, start, end) || !n.cells[employeeId]) continue;
    n.cells[employeeId][d] = { s: 'L' };
  }
  const after = validate(nds, n, { suggestions: true });
  return { ds: nds, roster: n, before, after, ...diffIssues(before, after) };
}

/**
 * Applies the best simulated *safe* suggestion (trained backup or a moved
 * weekly off) to each gap, one at a time, and only when it strictly reduces
 * the number of errors. Using untrained people or the pod lead is left to the
 * manager.
 */
export function autoResolve(ds: Dataset, r: Roster, onlyDates?: ISODate[]): { roster: Roster; applied: string[] } {
  let cur = r;
  const applied: string[] = [];
  for (let guard = 0; guard < 200; guard++) {
    const issues = validate(ds, cur, { suggestions: true });
    const base = errorCount(issues);
    const gap = issues.find(
      (i) =>
        (i.type === 'COVERAGE_GAP' || i.type === 'UNDERSTAFFED') &&
        (!onlyDates || onlyDates.includes(i.date!)) &&
        i.suggestions?.some((s) => s.safe && (s.errorDelta ?? 0) < 0),
    );
    if (!gap) break;
    const s = gap.suggestions!.find((x) => x.safe && (x.errorDelta ?? 0) < 0)!;
    const next = applyAction(cur, s.action);
    if (errorCount(validate(ds, next)) >= base) break;
    cur = next;
    applied.push(`${gap.title}: ${s.label}`);
  }
  return { roster: cur, applied };
}
