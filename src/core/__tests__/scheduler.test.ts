import { describe, expect, it } from 'vitest';
import {
  autoResolve,
  coverers,
  generateRoster,
  Index,
  markUnavailable,
  monthDates,
  monthWeeks,
  operates,
  sampleDataset,
  setCell,
  validate,
  weekday,
  weekOwesOff,
  applyAction,
  errorCount,
} from '..';
import type { Assignment, CalendarType, CoverageRule, Dataset, Employee } from '..';

// ---- tiny dataset builder ----------------------------------------------
const emp = (id: string, pref: number[] = []): Employee => ({
  id,
  name: id.toUpperCase(),
  podId: 'p',
  isLead: false,
  active: true,
  preferredOffDays: pref as Employee['preferredOffDays'],
  weeklyOffsPerWeek: 1,
});
const rule = (brandId: string, processId: string, calendar: CalendarType, min = 1, extra: Partial<CoverageRule> = {}): CoverageRule => ({
  id: `${brandId}-${processId}`,
  brandId,
  processId,
  calendar,
  minStaff: min,
  minStaffByWeekday: {},
  dateOverrides: [],
  shiftStart: '10:00',
  shiftEnd: '19:00',
  ...extra,
});
let n = 0;
const asg = (employeeId: string, brandId: string, processId: string, role: 'PRIMARY' | 'BACKUP' = 'PRIMARY'): Assignment => ({
  id: `a${++n}`,
  employeeId,
  brandId,
  processId,
  role,
  allocationPct: role === 'PRIMARY' ? 50 : 0,
});
function dataset(p: Partial<Dataset>): Dataset {
  return {
    pods: [{ id: 'p', name: 'Pod', leadId: null }],
    employees: [],
    processes: [
      { id: 'CS', code: 'CS', name: 'Customer Support' },
      { id: 'NDR', code: 'NDR', name: 'NDR' },
    ],
    brands: [
      { id: 'A', name: 'Brand A', podId: 'p' },
      { id: 'B', name: 'Brand B', podId: 'p' },
    ],
    rules: [],
    assignments: [],
    leaves: [],
    compOffs: [],
    holidays: [{ date: '2026-12-25', name: 'Christmas', scope: 'NATIONAL' }],
    settings: { maxShiftHours: 10, maxConsecutiveDays: 6, maxBackupCoversPerDay: 2 },
    ...p,
  };
}
const DEC = monthDates(2026, 12);
const gaps = (ds: Dataset, r: ReturnType<typeof generateRoster>) =>
  validate(ds, r).filter((i) => i.type === 'COVERAGE_GAP' || i.type === 'UNDERSTAFFED');

// ---- operating calendars ---------------------------------------------
describe('operating calendars', () => {
  it('365-day processes run on Sundays and public holidays', () => {
    expect(operates('ALL_DAYS', '2026-12-25', true)).toBe(true);
    expect(operates('ALL_DAYS', '2026-12-27', false)).toBe(true);
  });
  it('daily-except-PH runs Sundays but not holidays', () => {
    expect(operates('DAILY_EXCEPT_PH', '2026-12-27', false)).toBe(true);
    expect(operates('DAILY_EXCEPT_PH', '2026-12-25', true)).toBe(false);
  });
  it('Mon–Sat closes on Sundays and holidays', () => {
    expect(weekday('2026-12-27')).toBe(0);
    expect(operates('MON_SAT_EXCEPT_PH', '2026-12-27', false)).toBe(false);
    expect(operates('MON_SAT_EXCEPT_PH', '2026-12-25', true)).toBe(false);
    expect(operates('MON_SAT_EXCEPT_PH', '2026-12-26', false)).toBe(true);
  });
  it('weeks are owned by the month containing their Sunday', () => {
    const w = monthWeeks(2026, 12);
    expect(w[0][0]).toBe('2026-12-01');
    expect(weekOwesOff(w[0])).toBe(true); // Tue 1 – Sun 6
    expect(weekOwesOff(w[w.length - 1])).toBe(false); // Mon 28 – Thu 31, settled in January
  });
});

// ---- generation ------------------------------------------------------
describe('roster generation', () => {
  it('gives everyone their weekly off and keeps a Mon–Sat single-resource brand fully covered', () => {
    const ds = dataset({
      employees: [emp('x')],
      rules: [rule('A', 'CS', 'MON_SAT_EXCEPT_PH')],
      assignments: [asg('x', 'A', 'CS')],
    });
    const r = generateRoster(ds, 2026, 12);
    for (const w of monthWeeks(2026, 12).filter(weekOwesOff)) expect(w.filter((d) => r.cells.x[d].s === 'WO')).toHaveLength(1);
    // The weekly off lands on the closed Sunday, so no gaps at all.
    expect(DEC.filter((d) => r.cells.x[d].s === 'WO').every((d) => weekday(d) === 0)).toBe(true);
    expect(gaps(ds, r)).toHaveLength(0);
  });

  it('public holiday: closed processes give the day off, 365 processes keep the minimum and log a comp-off', () => {
    const ds = dataset({
      employees: [emp('x'), emp('y'), emp('z')],
      rules: [rule('A', 'CS', 'ALL_DAYS'), rule('B', 'CS', 'MON_SAT_EXCEPT_PH')],
      assignments: [asg('x', 'A', 'CS'), asg('y', 'A', 'CS'), asg('z', 'B', 'CS')],
    });
    const r = generateRoster(ds, 2026, 12);
    expect(r.cells.z['2026-12-25'].s).toBe('PH');
    const working = ['x', 'y'].filter((id) => r.cells[id]['2026-12-25'].s === 'W');
    expect(working).toHaveLength(1); // only the minimum is called in
    expect(validate(ds, r).some((i) => i.type === 'HOLIDAY_WORKED' && i.employeeId === working[0])).toBe(true);
  });

  it('approved leave and comp-off are never overridden', () => {
    const ds = dataset({
      employees: [emp('x'), emp('y')],
      rules: [rule('A', 'CS', 'ALL_DAYS')],
      assignments: [asg('x', 'A', 'CS'), asg('y', 'A', 'CS')],
      leaves: [{ id: 'l', employeeId: 'x', start: '2026-12-10', end: '2026-12-12', type: 'PLANNED' }],
      compOffs: [{ id: 'c', employeeId: 'y', date: '2026-12-16' }],
    });
    const r = generateRoster(ds, 2026, 12);
    expect(['2026-12-10', '2026-12-11', '2026-12-12'].map((d) => r.cells.x[d].s)).toEqual(['L', 'L', 'L']);
    expect(r.cells.y['2026-12-16'].s).toBe('CO');
  });

  it('two people sharing a 365 process never take the same day off', () => {
    const ds = dataset({
      employees: [emp('x', [0]), emp('y', [0])], // both want Sunday
      rules: [rule('A', 'CS', 'ALL_DAYS')],
      assignments: [asg('x', 'A', 'CS'), asg('y', 'A', 'CS')],
    });
    const r = generateRoster(ds, 2026, 12);
    for (const d of DEC) expect(r.cells.x[d].s === 'WO' && r.cells.y[d].s === 'WO').toBe(false);
    expect(gaps(ds, r)).toHaveLength(0);
    // Preference loses to coverage, and that is reported, not hidden.
    expect(validate(ds, r).some((i) => i.type === 'PREFERENCE_NOT_MET')).toBe(true);
  });

  it('single-resource 365 brand: the weekly off is covered by the trained backup', () => {
    const ds = dataset({
      employees: [emp('x'), emp('b')],
      rules: [rule('A', 'CS', 'ALL_DAYS'), rule('B', 'CS', 'MON_SAT_EXCEPT_PH')],
      assignments: [asg('x', 'A', 'CS'), asg('b', 'B', 'CS'), asg('b', 'A', 'CS', 'BACKUP')],
    });
    const r = generateRoster(ds, 2026, 12);
    const ix = new Index(ds);
    for (const d of DEC.filter((d) => r.cells.x[d].s === 'WO')) {
      expect(r.cells.b[d].covers).toContain('A|CS');
      expect(coverers(ix, r, 'A|CS', d).map((c) => c.id)).toEqual(['b']);
    }
    expect(gaps(ds, r)).toHaveLength(0);
  });

  it('single-resource 365 brand without a backup: gaps are reported, rest day is still given', () => {
    const ds = dataset({
      employees: [emp('x')],
      rules: [rule('A', 'CS', 'ALL_DAYS')],
      assignments: [asg('x', 'A', 'CS')],
    });
    const r = generateRoster(ds, 2026, 12);
    const issues = validate(ds, r);
    expect(issues.some((i) => i.type === 'NO_WEEKLY_OFF')).toBe(false);
    const g = issues.filter((i) => i.type === 'COVERAGE_GAP');
    expect(g.length).toBe(DEC.filter((d) => r.cells.x[d].s === 'WO').length);
    expect(g[0].explanation).toMatch(/weekly off/);
    expect(g[0].explanation).toMatch(/No trained backup/);
  });

  it('respects per-weekday and per-date minimum staffing', () => {
    const ds = dataset({
      employees: [emp('x'), emp('y'), emp('z')],
      rules: [rule('A', 'CS', 'ALL_DAYS', 1, { minStaffByWeekday: { 1: 2 }, dateOverrides: [{ date: '2026-12-31', minStaff: 3 }] })],
      assignments: [asg('x', 'A', 'CS'), asg('y', 'A', 'CS'), asg('z', 'A', 'CS')],
    });
    const r = generateRoster(ds, 2026, 12);
    const ix = new Index(ds);
    for (const d of DEC.filter((d) => weekday(d) === 1)) expect(coverers(ix, r, 'A|CS', d).length).toBeGreaterThanOrEqual(2);
    expect(coverers(ix, r, 'A|CS', '2026-12-31').length).toBe(3);
  });

  it('keeps manager-locked cells when regenerating', () => {
    const ds = dataset({
      employees: [emp('x'), emp('y')],
      rules: [rule('A', 'CS', 'ALL_DAYS')],
      assignments: [asg('x', 'A', 'CS'), asg('y', 'A', 'CS')],
    });
    const r1 = setCell(generateRoster(ds, 2026, 12), 'x', '2026-12-09', 'WO');
    const r2 = generateRoster(ds, 2026, 12, r1);
    expect(r2.cells.x['2026-12-09']).toMatchObject({ s: 'WO', locked: true });
  });

  it('is deterministic', () => {
    const ds = sampleDataset();
    const a = generateRoster(ds, 2026, 12);
    const b = generateRoster(ds, 2026, 12);
    expect(a.cells).toEqual(b.cells);
  });
});

// ---- validation -----------------------------------------------------
describe('validation of edited rosters', () => {
  const base = () =>
    dataset({
      employees: [emp('x'), emp('y')],
      rules: [rule('A', 'CS', 'ALL_DAYS')],
      assignments: [asg('x', 'A', 'CS'), asg('y', 'A', 'CS')],
      leaves: [{ id: 'l', employeeId: 'x', start: '2026-12-15', end: '2026-12-15', type: 'PLANNED' }],
    });

  it('flags a manual edit that removes a weekly off', () => {
    const ds = base();
    let r = generateRoster(ds, 2026, 12);
    const week = monthWeeks(2026, 12)[1];
    const off = week.find((d) => r.cells.y[d].s === 'WO')!;
    r = setCell(r, 'y', off, 'W');
    expect(validate(ds, r).some((i) => i.type === 'NO_WEEKLY_OFF' && i.employeeId === 'y')).toBe(true);
  });

  it('flags someone rostered on approved leave', () => {
    const ds = base();
    const r = setCell(generateRoster(ds, 2026, 12), 'x', '2026-12-15', 'W');
    expect(validate(ds, r).some((i) => i.type === 'WORKING_ON_LEAVE')).toBe(true);
  });

  it('flags shift windows that cannot fit in one working day', () => {
    const ds = dataset({
      employees: [emp('x')],
      rules: [rule('A', 'CS', 'MON_SAT_EXCEPT_PH', 1, { shiftStart: '07:00', shiftEnd: '16:00' }), rule('B', 'CS', 'MON_SAT_EXCEPT_PH', 1, { shiftStart: '12:00', shiftEnd: '21:00' })],
      assignments: [asg('x', 'A', 'CS'), asg('x', 'B', 'CS')],
    });
    const i = validate(ds, generateRoster(ds, 2026, 12)).find((i) => i.type === 'SHIFT_CONFLICT');
    expect(i?.severity).toBe('ERROR');
    expect(i?.explanation).toMatch(/14\.0 h/);
  });

  it('flags a process with requirements but nobody assigned', () => {
    const ds = dataset({ employees: [emp('x')], rules: [rule('A', 'NDR', 'MON_SAT_EXCEPT_PH')] });
    expect(validate(ds, generateRoster(ds, 2026, 12)).some((i) => i.type === 'NO_ASSIGNEE')).toBe(true);
  });

  it('flags one absence that leaves several brands short', () => {
    const ds = dataset({
      employees: [emp('x')],
      rules: [rule('A', 'CS', 'MON_SAT_EXCEPT_PH'), rule('B', 'CS', 'MON_SAT_EXCEPT_PH')],
      assignments: [asg('x', 'A', 'CS'), asg('x', 'B', 'CS')],
    });
    const res = markUnavailable(ds, generateRoster(ds, 2026, 12), 'x', '2026-12-09', '2026-12-09', 'SICK');
    expect(res.newIssues.filter((i) => i.type === 'COVERAGE_GAP')).toHaveLength(2);
    expect(res.newIssues.some((i) => i.type === 'MULTI_BRAND_GAP')).toBe(true);
  });
});

// ---- change handling -------------------------------------------------
describe('handling a change after generation', () => {
  it('single-resource employee unavailable: gap flagged, backup suggested and applied', () => {
    const ds = dataset({
      employees: [emp('x'), emp('b')],
      rules: [rule('A', 'CS', 'MON_SAT_EXCEPT_PH'), rule('A', 'NDR', 'MON_SAT_EXCEPT_PH'), rule('B', 'CS', 'MON_SAT_EXCEPT_PH')],
      assignments: [asg('x', 'A', 'CS'), asg('x', 'A', 'NDR'), asg('b', 'B', 'CS'), asg('b', 'A', 'CS', 'BACKUP'), asg('b', 'A', 'NDR', 'BACKUP')],
    });
    const r = generateRoster(ds, 2026, 12);
    const res = markUnavailable(ds, r, 'x', '2026-12-09', '2026-12-09', 'SICK');
    const g = res.newIssues.filter((i) => i.type === 'COVERAGE_GAP');
    expect(g.map((i) => i.processId).sort()).toEqual(['CS', 'NDR']);
    const s = g[0].suggestions![0];
    expect(s.action).toMatchObject({ kind: 'ADD_COVER', employeeId: 'b' });
    expect(s.errorDelta).toBe(-1);
    // Other days are untouched.
    for (const d of DEC.filter((d) => d !== '2026-12-09')) expect(res.roster.cells.x[d]).toEqual(r.cells.x[d]);
    const fixed = autoResolve(res.ds, res.roster);
    expect(errorCount(validate(res.ds, fixed.roster))).toBe(0);
    expect(fixed.applied).toHaveLength(2);
  });

  it('one of three unavailable: coverage holds when the other two meet the minimum', () => {
    const ds = dataset({
      employees: [emp('x'), emp('y'), emp('z')],
      rules: [rule('A', 'CS', 'MON_SAT_EXCEPT_PH', 1)],
      assignments: [asg('x', 'A', 'CS'), asg('y', 'A', 'CS'), asg('z', 'A', 'CS')],
    });
    const res = markUnavailable(ds, generateRoster(ds, 2026, 12), 'x', '2026-12-08', '2026-12-10', 'PLANNED');
    expect(res.newIssues.filter((i) => i.severity === 'ERROR')).toHaveLength(0);
  });

  it('one of three unavailable: short-staffed when all three are required', () => {
    const ds = dataset({
      employees: [emp('x'), emp('y'), emp('z'), emp('b')],
      rules: [rule('A', 'CS', 'MON_FRI_EXCEPT_PH', 3), rule('B', 'CS', 'MON_SAT_EXCEPT_PH')],
      assignments: [asg('x', 'A', 'CS'), asg('y', 'A', 'CS'), asg('z', 'A', 'CS'), asg('b', 'B', 'CS')],
    });
    const res = markUnavailable(ds, generateRoster(ds, 2026, 12), 'x', '2026-12-09', '2026-12-09', 'SICK');
    const u = res.newIssues.find((i) => i.type === 'UNDERSTAFFED');
    expect(u?.title).toMatch(/2\/3/);
    // b works CS for another brand in the same pod, so is offered (but not auto-applied: not trained).
    expect(u?.suggestions?.[0]).toMatchObject({ safe: false, action: { employeeId: 'b' } });
    expect(autoResolve(res.ds, res.roster).applied).toHaveLength(0);
  });

  it('suggests moving a weekly off when that closes the gap', () => {
    const ds = dataset({
      employees: [emp('x'), emp('y')],
      rules: [rule('A', 'CS', 'ALL_DAYS')],
      assignments: [asg('x', 'A', 'CS'), asg('y', 'A', 'CS')],
    });
    const r = generateRoster(ds, 2026, 12);
    const week = monthWeeks(2026, 12)[2];
    const yOff = week.find((d) => r.cells.y[d].s === 'WO')!;
    const res = markUnavailable(ds, r, 'x', yOff, yOff, 'SICK');
    const g = res.newIssues.find((i) => i.type === 'COVERAGE_GAP')!;
    const mv = g.suggestions!.find((s) => s.action.kind === 'MOVE_OFF')!;
    expect(mv).toBeDefined();
    expect(validate(res.ds, applyAction(res.roster, mv.action)).filter((i) => i.severity === 'ERROR')).toHaveLength(0);
  });
});

// ---- sample data ------------------------------------------------------
describe('sample dataset', () => {
  const ds = sampleDataset();
  const ix = new Index(ds);
  it('has 30+ employees across pods with leads', () => {
    expect(ds.employees.length).toBeGreaterThanOrEqual(30);
    for (const p of ds.pods) expect(ds.employees.find((e) => e.id === p.leadId)?.isLead).toBe(true);
  });
  it('about 80% of brands are single-resource; the rest have 2–3 people', () => {
    const counts = ds.brands.map((b) => new Set(ds.assignments.filter((a) => a.brandId === b.id && a.role === 'PRIMARY').map((a) => a.employeeId)).size);
    const single = counts.filter((c) => c === 1).length / counts.length;
    expect(single).toBeGreaterThanOrEqual(0.75);
    expect(single).toBeLessThanOrEqual(0.85);
    expect(counts.filter((c) => c > 1).every((c) => c <= 3)).toBe(true);
  });
  it('includes both split and shared processes on multi-person brands', () => {
    expect(ix.primaries('b-monsoon|NDR')).toHaveLength(1);
    expect(ix.primaries('b-sole|CS')).toHaveLength(2);
  });
  it('December 2026 roster: everyone gets weekly offs and every remaining gap is explained', () => {
    const r = generateRoster(ds, 2026, 12);
    const issues = validate(ds, r, { suggestions: true });
    expect(issues.filter((i) => i.type === 'NO_WEEKLY_OFF')).toHaveLength(0);
    expect(issues.filter((i) => i.type === 'WORKING_ON_LEAVE')).toHaveLength(0);
    for (const g of issues.filter((i) => i.type === 'COVERAGE_GAP')) {
      expect(g.explanation.length).toBeGreaterThan(20);
      expect(g.suggestions!.length).toBeGreaterThan(0);
    }
  });
});
