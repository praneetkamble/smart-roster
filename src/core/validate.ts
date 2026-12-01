import { weekOwesOff, WEEKDAY_SHORT, fmtDate, monthDates, monthWeeks, weekday } from './dates';
import { CALENDAR_SHORT, Index, cellOf, coverers, dutiesOn, holidayName, isHoliday } from './model';
import { applyAction } from './actions';
import type { Dataset, ISODate, Issue, Roster, Suggestion } from './types';
import { splitBp } from './types';

const STATUS_WORD: Record<string, string> = {
  WO: 'on weekly off',
  PH: 'off for the public holiday',
  L: 'on leave',
  CO: 'on comp-off',
};

export interface ValidateOptions {
  suggestions?: boolean;
}

/**
 * Checks a roster against every rule, independently of how the roster was
 * produced. Generated, hand-edited and partially repaired rosters all go
 * through the same checks.
 */
export function validate(ds: Dataset, r: Roster, opts: ValidateOptions = {}): Issue[] {
  const ix = new Index(ds);
  const dates = monthDates(r.year, r.month);
  const issues: Issue[] = [];
  const emps = ix.activeEmployees().filter((e) => r.cells[e.id]);

  // --- Data-level checks -------------------------------------------------
  for (const rule of ds.rules) {
    const key = `${rule.brandId}|${rule.processId}`;
    if (!ix.primaries(key).length) {
      const needsDays = dates.filter((d) => ix.requiredFor(key, d) > 0).length;
      if (needsDays)
        issues.push({
          id: `NO_ASSIGNEE:${key}`,
          type: 'NO_ASSIGNEE',
          severity: 'ERROR',
          brandId: rule.brandId,
          processId: rule.processId,
          title: `${ix.bpLabel(key)} has no assigned employee`,
          explanation: `This process needs coverage on ${needsDays} days this month but nobody is assigned to it as primary. Add an assignment under Brands & Rules.`,
        });
    }
  }
  for (const e of emps) {
    const total = ds.assignments
      .filter((a) => a.employeeId === e.id && a.role === 'PRIMARY')
      .reduce((s, a) => s + a.allocationPct, 0);
    if (total > 100)
      issues.push({
        id: `OVER_ALLOCATION:${e.id}`,
        type: 'OVER_ALLOCATION',
        severity: 'WARNING',
        employeeId: e.id,
        title: `${e.name} is allocated ${total}%`,
        explanation: `Primary assignments add up to more than a full day (${ix
          .primaryKeys(e.id)
          .map((k) => ix.bpLabel(k))
          .join(', ')}). The roster can still be built but this person has overlapping responsibilities.`,
      });
  }

  // --- Coverage per brand+process per day -------------------------------
  const gapKeysByEmpDay = new Map<string, string[]>();
  for (const d of dates) {
    for (const rule of ds.rules) {
      const key = `${rule.brandId}|${rule.processId}`;
      const need = ix.requiredFor(key, d);
      if (!need || !ix.primaries(key).length) continue;
      const have = coverers(ix, r, key, d);
      if (have.length >= need) continue;
      const absent = ix.primaries(key).filter((id) => cellOf(r, id, d)?.s !== 'W');
      const reasons = absent.map((id) => `${ix.empName(id)} is ${STATUS_WORD[cellOf(r, id, d)?.s ?? ''] ?? 'not rostered'}`);
      for (const id of absent) {
        const k = `${id}|${d}`;
        gapKeysByEmpDay.set(k, [...(gapKeysByEmpDay.get(k) ?? []), key]);
      }
      const ph = holidayName(ds, d);
      const backupNote = ix.backups(key).length
        ? ix
            .backups(key)
            .map((b) => {
              const bc = cellOf(r, b, d);
              if (!bc || bc.s !== 'W') return `Backup ${ix.empName(b)} is ${STATUS_WORD[bc?.s ?? ''] ?? 'not rostered'}.`;
              if ((bc.covers?.length ?? 0) >= ds.settings.maxBackupCoversPerDay) return `Backup ${ix.empName(b)} is already covering ${bc.covers!.length} other process(es).`;
              const span = ix.shiftSpan([...dutiesOn(ix, r, b, d), key]);
              if (span && span.hours > ds.settings.maxShiftHours) return `Backup ${ix.empName(b)}'s hours would stretch to ${span.hours.toFixed(1)} h.`;
              return `Backup ${ix.empName(b)} is working and free to cover (not yet assigned).`;
            })
            .join(' ')
        : 'No trained backup is configured for this process.';
      const issue: Issue = {
        id: `GAP:${d}:${key}`,
        type: have.length === 0 ? 'COVERAGE_GAP' : 'UNDERSTAFFED',
        severity: 'ERROR',
        date: d,
        brandId: rule.brandId,
        processId: rule.processId,
        title:
          have.length === 0
            ? `${ix.bpLabel(key)} uncovered on ${fmtDate(d)}`
            : `${ix.bpLabel(key)} short-staffed on ${fmtDate(d)} (${have.length}/${need})`,
        explanation: `Needs ${need} on this day (${CALENDAR_SHORT[rule.calendar]} process${ph ? `, runs on ${ph}` : ''}), ${have.length} available. ${reasons.join('; ')}. ${backupNote}`,
      };
      if (opts.suggestions) issue.suggestions = suggestFixes(ds, ix, r, d, key);
      issues.push(issue);
    }
  }
  for (const [k, keys] of gapKeysByEmpDay) {
    const brands = [...new Set(keys.map((x) => splitBp(x).brandId))];
    if (brands.length < 2) continue;
    const [empId, d] = k.split('|');
    issues.push({
      id: `MULTI:${k}`,
      type: 'MULTI_BRAND_GAP',
      severity: 'WARNING',
      date: d,
      employeeId: empId,
      title: `${ix.empName(empId)}'s absence on ${fmtDate(d)} hits ${brands.length} brands`,
      explanation: `Being off this day leaves ${brands.map((b) => ix.brandById.get(b)?.name).join(', ')} short. Fixing this person's day fixes all of them at once.`,
    });
  }

  // --- Per-employee checks -----------------------------------------------
  const weeks = monthWeeks(r.year, r.month);
  for (const e of emps) {
    const row = r.cells[e.id];
    // Shift windows that cannot fit in one working day.
    const shiftGroups = new Map<string, ISODate[]>();
    for (const d of dates) {
      const duties = dutiesOn(ix, r, e.id, d);
      const span = ix.shiftSpan(duties);
      if (span && span.hours > ds.settings.maxShiftHours) {
        const sig = duties.slice().sort().join(',');
        shiftGroups.set(sig, [...(shiftGroups.get(sig) ?? []), d]);
      }
    }
    for (const [sig, ds2] of shiftGroups) {
      const keys = sig.split(',');
      const span = ix.shiftSpan(keys)!;
      const windows = keys
        .map((k) => {
          const ru = ix.ruleByKey.get(k)!;
          return `${ix.bpLabel(k)} ${ru.shiftStart}–${ru.shiftEnd}`;
        })
        .join(', ');
      issues.push({
        id: `SHIFT:${e.id}:${sig}`,
        type: 'SHIFT_CONFLICT',
        severity: 'ERROR',
        employeeId: e.id,
        date: ds2[0],
        title: `${e.name} has incompatible shifts on ${ds2.length} day${ds2.length > 1 ? 's' : ''}`,
        explanation: `Duties span ${span.hours.toFixed(1)} h (${windows}), above the ${ds.settings.maxShiftHours} h limit. First affected day ${fmtDate(ds2[0])}. Move one of these processes to someone else or change the process hours.`,
      });
    }

    for (const d of dates) {
      const c = row[d];
      if (!c) continue;
      if (c.s === 'W' && ix.leaveOn(e.id, d))
        issues.push({
          id: `LEAVE:${e.id}:${d}`,
          type: 'WORKING_ON_LEAVE',
          severity: 'ERROR',
          employeeId: e.id,
          date: d,
          title: `${e.name} is rostered on approved leave (${fmtDate(d)})`,
          explanation: 'Approved leave is a hard constraint. Cancel the leave first or set this day back to Leave.',
        });
      if (c.s === 'W' && ix.compOffOn(e.id, d))
        issues.push({
          id: `CO:${e.id}:${d}`,
          type: 'WORKING_ON_LEAVE',
          severity: 'ERROR',
          employeeId: e.id,
          date: d,
          title: `${e.name} is rostered on an approved comp-off (${fmtDate(d)})`,
          explanation: 'Approved comp-offs are treated like leave. Remove the comp-off or mark the day CO.',
        });
      if (c.covers?.length && c.s !== 'W')
        issues.push({
          id: `COVER:${e.id}:${d}`,
          type: 'INVALID_COVER',
          severity: 'ERROR',
          employeeId: e.id,
          date: d,
          title: `${e.name} is set to cover while not working (${fmtDate(d)})`,
          explanation: `Cover for ${c.covers.map((k) => ix.bpLabel(k)).join(', ')} does not count because this person is ${STATUS_WORD[c.s]}.`,
        });
      if (c.s === 'W' && isHoliday(ds, d) && dutiesOn(ix, r, e.id, d).length)
        issues.push({
          id: `PHW:${e.id}:${d}`,
          type: 'HOLIDAY_WORKED',
          severity: 'INFO',
          employeeId: e.id,
          date: d,
          title: `${e.name} works on ${holidayName(ds, d)}`,
          explanation: `Needed for ${dutiesOn(ix, r, e.id, d).map((k) => ix.bpLabel(k)).join(', ')}. Earns one comp-off.`,
        });
    }

    for (const week of weeks) {
      if (!weekOwesOff(week)) continue;
      const offs = week.filter((d) => row[d]?.s === 'WO');
      if (offs.length < e.weeklyOffsPerWeek)
        issues.push({
          id: `NOWO:${e.id}:${week[0]}`,
          type: 'NO_WEEKLY_OFF',
          severity: 'ERROR',
          employeeId: e.id,
          date: week[0],
          title: `${e.name} has ${offs.length}/${e.weeklyOffsPerWeek} weekly off in week of ${fmtDate(week[0])}`,
          explanation: 'Every employee is owed their weekly off. Pick a day in this week where their processes are covered by someone else.',
        });
      if (e.preferredOffDays.length && offs.length && !offs.some((d) => e.preferredOffDays.includes(weekday(d)))) {
        const pref = week.filter((d) => e.preferredOffDays.includes(weekday(d)));
        const why = pref
          .map((d) => {
            const c = row[d];
            if (c.s !== 'W') return `${WEEKDAY_SHORT[weekday(d)]} is already ${STATUS_WORD[c.s]}`;
            const needed = ix.primaryKeys(e.id).filter((k) => {
              const need = ix.requiredFor(k, d);
              return need > 0 && coverers(ix, r, k, d).length <= need;
            });
            return needed.length
              ? `${WEEKDAY_SHORT[weekday(d)]} was needed for ${needed.map((k) => ix.bpLabel(k)).join(', ')}`
              : `${WEEKDAY_SHORT[weekday(d)]} was kept to spread offs within the team`;
          })
          .join('; ');
        issues.push({
          id: `PREF:${e.id}:${week[0]}`,
          type: 'PREFERENCE_NOT_MET',
          severity: 'INFO',
          employeeId: e.id,
          date: offs[0],
          title: `${e.name}'s preferred off (${e.preferredOffDays.map((w) => WEEKDAY_SHORT[w]).join('/')}) not given in week of ${fmtDate(week[0])}`,
          explanation: `Off given on ${offs.map(fmtDate).join(', ')}. ${why || 'Preferred day falls outside this month.'} Coverage takes priority over preferences.`,
        });
      }
    }

    let run = 0;
    for (const d of dates) {
      run = row[d]?.s === 'W' ? run + 1 : 0;
      if (run === ds.settings.maxConsecutiveDays + 1)
        issues.push({
          id: `RUN:${e.id}:${d}`,
          type: 'CONSECUTIVE_DAYS',
          severity: 'WARNING',
          employeeId: e.id,
          date: d,
          title: `${e.name} works more than ${ds.settings.maxConsecutiveDays} days in a row (to ${fmtDate(d)})`,
          explanation: 'Usually caused by a moved weekly off next to a week boundary. Consider shifting one weekly off.',
        });
    }
  }
  return issues;
}

export const errorCount = (issues: Issue[]) => issues.filter((i) => i.severity === 'ERROR').length;

/**
 * Concrete options for a gap, best first. Each one is simulated and the
 * resulting change in error count is shown so the manager can judge it.
 */
export function suggestFixes(ds: Dataset, ix: Index, r: Roster, d: ISODate, key: string): Suggestion[] {
  const { brandId, processId } = splitBp(key);
  const brand = ix.brandById.get(brandId)!;
  const proc = ix.processById.get(processId);
  const out: Suggestion[] = [];
  const already = new Set(coverers(ix, r, key, d).map((c) => c.id));
  const canTake = (id: string, extraKey: string) => {
    const c = cellOf(r, id, d);
    if (!c || c.s !== 'W' || already.has(id)) return false;
    if ((c.covers?.length ?? 0) >= ds.settings.maxBackupCoversPerDay) return false;
    const span = ix.shiftSpan([...dutiesOn(ix, r, id, d), extraKey]);
    return !span || span.hours <= ds.settings.maxShiftHours;
  };

  for (const id of ix.backups(key))
    if (canTake(id, key))
      out.push({
        label: `${ix.empName(id)} covers (trained backup)`,
        detail: `${ix.empName(id)} is working on ${fmtDate(d)} and is a configured backup for ${ix.bpLabel(key)}.`,
        safe: true,
        action: { kind: 'ADD_COVER', employeeId: id, date: d, bpKey: key },
      });

  const week = monthWeeks(r.year, r.month).find((w) => w.includes(d)) ?? [];
  const moveOff = (id: string, role: string) => {
    if (cellOf(r, id, d)?.s !== 'WO' || cellOf(r, id, d)?.locked) return;
    for (const alt of week) {
      if (alt === d || cellOf(r, id, alt)?.s !== 'W') continue;
      const breaks = ix.primaryKeys(id).some((k) => {
        const need = ix.requiredFor(k, alt);
        return need > 0 && coverers(ix, r, k, alt).filter((c) => c.id !== id).length < need;
      });
      if (breaks) continue;
      out.push({
        label: `Move ${ix.empName(id)}'s weekly off to ${fmtDate(alt)}`,
        detail: `${ix.empName(id)} (${role}) is on weekly off ${fmtDate(d)}; ${fmtDate(alt)} can be covered without them.`,
        safe: true,
        action: { kind: 'MOVE_OFF', employeeId: id, from: d, to: alt, thenCover: role === 'backup' ? key : undefined },
      });
      return;
    }
  };
  for (const id of ix.primaries(key)) moveOff(id, 'primary');
  for (const id of ix.backups(key)) moveOff(id, 'backup');

  // Same process for another brand in the same pod: knows the work, needs a brand handover.
  for (const e of ix.activeEmployees()) {
    if (e.podId !== brand.podId || e.isLead || ix.backups(key).includes(e.id)) continue;
    if (!ix.primaryKeys(e.id).some((k) => splitBp(k).processId === processId)) continue;
    if (canTake(e.id, key))
      out.push({
        label: `${e.name} covers (does ${proc?.code} for another brand)`,
        detail: `Same pod and same process, not yet trained on ${brand.name}. Worth adding as a backup if used.`,
        safe: false,
        action: { kind: 'ADD_COVER', employeeId: e.id, date: d, bpKey: key },
      });
  }
  const lead = ix.podById.get(brand.podId)?.leadId;
  if (lead && !ix.backups(key).includes(lead) && canTake(lead, key))
    out.push({
      label: `Pod lead ${ix.empName(lead)} covers`,
      detail: 'Last resort: the pod lead steps in for the day.',
      safe: false,
      action: { kind: 'ADD_COVER', employeeId: lead, date: d, bpKey: key },
    });

  const before = errorCount(validate(ds, r));
  return out.slice(0, 5).map((s) => {
    const after = errorCount(validate(ds, applyAction(r, s.action)));
    return { ...s, errorDelta: after - before };
  }).sort((a, b) => (a.errorDelta ?? 0) - (b.errorDelta ?? 0));
}
