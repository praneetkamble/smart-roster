import { describe, expect, it } from 'vitest';
import {
  applyAction,
  autoResolve,
  errorCount,
  generateRoster,
  Index,
  markUnavailable,
  monthDates,
  rosterToCsv,
  sampleDataset,
  setCell,
  validate,
} from '..';
import type { Dataset } from '..';

const months: [number, number][] = [];
for (let y = 2026; y <= 2028; y++) for (let m = 1; m <= 12; m++) months.push([y, m]);

describe('every month from Jan 2026 to Dec 2028 (incl. leap Feb 2028)', () => {
  const ds = sampleDataset();
  it.each(months)('%i-%i: full grid, rest days, leave respected', (y, m) => {
    const r = generateRoster(ds, y, m);
    const dates = monthDates(y, m);
    if (m === 2) expect(dates.length).toBe(y === 2028 ? 29 : 28);
    for (const e of ds.employees) expect(Object.keys(r.cells[e.id]).sort()).toEqual(dates);
    const issues = validate(ds, r);
    expect(issues.filter((i) => i.type === 'NO_WEEKLY_OFF' || i.type === 'WORKING_ON_LEAVE' || i.type === 'INVALID_COVER')).toEqual([]);
    // Every remaining error is one of the seeded, explainable kinds.
    for (const i of issues.filter((x) => x.severity === 'ERROR')) expect(['COVERAGE_GAP', 'UNDERSTAFFED', 'SHIFT_CONFLICT']).toContain(i.type);
  });
});

describe('fix scoring', () => {
  it('scoped error delta equals a full re-validation for every suggestion', () => {
    const ds = sampleDataset();
    let r = generateRoster(ds, 2026, 12);
    const res = markUnavailable(ds, r, 'e-priya', '2026-12-09', '2026-12-11', 'SICK');
    r = res.roster;
    const before = errorCount(validate(res.ds, r));
    let checked = 0;
    for (const i of validate(res.ds, r, { suggestions: true })) {
      for (const s of i.suggestions ?? []) {
        expect(s.errorDelta).toBe(errorCount(validate(res.ds, applyAction(r, s.action))) - before);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(5);
  });

  it('auto-resolve only uses safe fixes and never increases errors', () => {
    const ds = sampleDataset();
    const res = markUnavailable(ds, generateRoster(ds, 2026, 12), 'e-sneha', '2026-12-14', '2026-12-18', 'PLANNED');
    const out = autoResolve(res.ds, res.roster);
    expect(errorCount(validate(res.ds, out.roster))).toBeLessThanOrEqual(errorCount(res.after));
    for (const line of out.applied) expect(line).not.toMatch(/Pod lead|another brand/);
  });

  it('auto-resolve stays fast when many gaps exist', () => {
    const ds = sampleDataset();
    ds.assignments = ds.assignments.filter((a) => a.role === 'PRIMARY'); // no backups at all
    const r = generateRoster(ds, 2026, 12);
    const t = performance.now();
    autoResolve(ds, r);
    validate(ds, r, { suggestions: true });
    expect(performance.now() - t).toBeLessThan(5000);
  });
});

describe('edits to master data after a roster exists', () => {
  it('a removed employee no longer counts as cover', () => {
    const ds = sampleDataset();
    const r = generateRoster(ds, 2026, 12);
    const ix = new Index(ds);
    const d = monthDates(2026, 12).find((x) => r.cells['e-kabir'][x].covers?.includes('b-saffron|CS'))!;
    expect(d).toBeTruthy();
    const ds2: Dataset = { ...ds, employees: ds.employees.filter((e) => e.id !== 'e-kabir'), assignments: ds.assignments.filter((a) => a.employeeId !== 'e-kabir') };
    expect(validate(ds2, r).some((i) => i.type === 'COVERAGE_GAP' && i.date === d && i.brandId === 'b-saffron')).toBe(true);
    expect(ix.empName('e-kabir')).toBe('Kabir Sethi');
  });

  it('an inactive employee is ignored by generation and checks', () => {
    const ds = sampleDataset();
    ds.employees = ds.employees.map((e) => (e.id === 'e-imran' ? { ...e, active: false } : e));
    const r = generateRoster(ds, 2026, 12);
    expect(r.cells['e-imran']).toBeUndefined();
    // Imran was the only NDR person for Monsoon Threads; his backup (Sneha) can't cover every day -> reported.
    expect(validate(ds, r).some((i) => i.brandId === 'b-monsoon' && i.processId === 'NDR')).toBe(true);
  });

  it('a deleted brand with leftover covers does not crash or count', () => {
    const ds = sampleDataset();
    const r = generateRoster(ds, 2026, 12);
    const ds2: Dataset = { ...ds, brands: ds.brands.filter((b) => b.id !== 'b-saffron'), rules: ds.rules.filter((x) => x.brandId !== 'b-saffron'), assignments: ds.assignments.filter((a) => a.brandId !== 'b-saffron') };
    expect(() => validate(ds2, r, { suggestions: true })).not.toThrow();
    expect(() => rosterToCsv(ds2, r)).not.toThrow();
  });

  it('invalid rule hours and negative minimums are reported, not silently used', () => {
    const ds = sampleDataset();
    ds.rules = ds.rules.map((r) => (r.id === 'r-neel-cs' ? { ...r, shiftStart: '19:00', shiftEnd: '10:00' } : r.id === 'r-haldi-cs' ? { ...r, minStaff: -1 } : r));
    const issues = validate(ds, generateRoster(ds, 2026, 12));
    expect(issues.filter((i) => i.type === 'INVALID_RULE').map((i) => i.brandId).sort()).toEqual(['b-haldi', 'b-neel']);
  });

  it('a brand with rules but no people is flagged once, not per day', () => {
    const ds = sampleDataset();
    ds.brands.push({ id: 'b-new', name: 'New Brand', podId: 'alpha' });
    ds.rules.push({ id: 'r-new', brandId: 'b-new', processId: 'CS', calendar: 'ALL_DAYS', minStaff: 1, minStaffByWeekday: {}, dateOverrides: [], shiftStart: '10:00', shiftEnd: '19:00' });
    const issues = validate(ds, generateRoster(ds, 2026, 12));
    expect(issues.filter((i) => i.brandId === 'b-new').map((i) => i.type)).toEqual(['NO_ASSIGNEE']);
  });

  it('minimum 0 means nothing is required', () => {
    const ds = sampleDataset();
    ds.rules = ds.rules.map((r) => (r.brandId === 'b-lumen' ? { ...r, minStaff: 0 } : r));
    expect(validate(ds, generateRoster(ds, 2026, 12)).some((i) => i.brandId === 'b-lumen')).toBe(false);
  });

  it('an employee with no assignments still gets weekly offs and no errors', () => {
    const ds = sampleDataset();
    ds.employees.push({ id: 'e-new', name: 'New Joiner', podId: 'beta', isLead: false, active: true, preferredOffDays: [], weeklyOffsPerWeek: 1 });
    const r = generateRoster(ds, 2026, 12);
    expect(Object.values(r.cells['e-new']).filter((c) => c.s === 'WO').length).toBe(4);
    expect(validate(ds, r).some((i) => i.employeeId === 'e-new' && i.severity === 'ERROR')).toBe(false);
  });

  it('covering while off is flagged', () => {
    const ds = sampleDataset();
    let r = generateRoster(ds, 2026, 12);
    r = setCell(r, 'e-aarav', '2026-12-09', 'W', ['b-monsoon|ACC']);
    r.cells['e-aarav']['2026-12-09'].s = 'WO';
    expect(validate(ds, r).some((i) => i.type === 'INVALID_COVER')).toBe(true);
  });
});

describe('absence records vs roster cells', () => {
  it('holiday-off on a normal day is an error; leave/comp-off without a record is a warning', async () => {
    const { cancelLeaveDay } = await import('..');
    const ds = sampleDataset();
    let r = generateRoster(ds, 2026, 12);
    r = setCell(r, 'e-aarav', '2026-12-09', 'PH');
    r = setCell(r, 'e-imran', '2026-12-09', 'L');
    r = setCell(r, 'e-imran', '2026-12-10', 'CO');
    const issues = validate(ds, r).filter((i) => i.type === 'UNRECORDED_ABSENCE');
    expect(issues.map((i) => i.severity).sort()).toEqual(['ERROR', 'WARNING', 'WARNING']);
    // Cancelling one day out of a 3-day leave splits it.
    const ds2 = cancelLeaveDay(ds, 'e-sneha', '2026-12-22');
    expect(ds2.leaves.filter((l) => l.employeeId === 'e-sneha').map((l) => [l.start, l.end])).toEqual([
      ['2026-12-21', '2026-12-21'],
      ['2026-12-23', '2026-12-23'],
    ]);
  });
});
