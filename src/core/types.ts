// Core domain model. Everything the scheduler needs is plain data so it can be
// stored in localStorage, edited from the UI and unit-tested without a browser.

export type ISODate = string; // 'YYYY-MM-DD'
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday (JS convention)

export interface Pod {
  id: string;
  name: string;
  leadId: string | null; // employee id of the pod lead
}

export interface Employee {
  id: string;
  name: string;
  podId: string;
  isLead: boolean;
  active: boolean;
  /** Soft preference: days the employee would like as weekly off. */
  preferredOffDays: Weekday[];
  /** Weekly offs owed per Mon–Sun week (company policy default is 1). */
  weeklyOffsPerWeek: number;
}

export interface Process {
  id: string;
  code: string; // CS, ACC, NDR, RET ...
  name: string;
}

export interface Brand {
  id: string;
  name: string;
  podId: string;
}

/**
 * Operating calendar of a brand+process. This is the *brand's* calendar and
 * is deliberately separate from any employee's working pattern.
 */
export type CalendarType =
  | 'ALL_DAYS' //            365 days incl. Sundays and public holidays
  | 'DAILY_EXCEPT_PH' //     every day, closed on public holidays
  | 'MON_SAT_EXCEPT_PH' //   Sundays and public holidays off
  | 'MON_FRI_EXCEPT_PH'; //  weekends and public holidays off

export interface CoverageRule {
  id: string;
  brandId: string;
  processId: string;
  calendar: CalendarType;
  /** Minimum people needed on an operating day. */
  minStaff: number;
  /** Optional per-weekday minimum (e.g. Monday backlog needs 2). */
  minStaffByWeekday: Partial<Record<Weekday, number>>;
  /** Optional date-specific minimum (sale days). 0 closes the process that day. */
  dateOverrides: { date: ISODate; minStaff: number; note?: string }[];
  /** Hours the process must be staffed, 'HH:MM'. */
  shiftStart: string;
  shiftEnd: string;
}

export type AssignmentRole = 'PRIMARY' | 'BACKUP';

export interface Assignment {
  id: string;
  employeeId: string;
  brandId: string;
  processId: string;
  /** PRIMARY counts toward coverage every working day. BACKUP is trained to cover on demand. */
  role: AssignmentRole;
  /** Share of the employee's day spent on this (primary only). */
  allocationPct: number;
}

export type LeaveType = 'PLANNED' | 'SICK' | 'UNPLANNED';

export interface Leave {
  id: string;
  employeeId: string;
  start: ISODate;
  end: ISODate;
  type: LeaveType;
  note?: string;
}

export interface CompOff {
  id: string;
  employeeId: string;
  date: ISODate; // day the comp-off is taken
  note?: string;
}

export interface Holiday {
  date: ISODate;
  name: string;
  scope: 'NATIONAL' | 'MAHARASHTRA' | 'COMPANY';
}

export interface Settings {
  maxShiftHours: number; // longest day one person can be asked to span
  maxConsecutiveDays: number;
  maxBackupCoversPerDay: number;
}

export interface Dataset {
  pods: Pod[];
  employees: Employee[];
  processes: Process[];
  brands: Brand[];
  rules: CoverageRule[];
  assignments: Assignment[];
  leaves: Leave[];
  compOffs: CompOff[];
  holidays: Holiday[];
  settings: Settings;
}

/** W = working, WO = weekly off, PH = public holiday off, L = leave, CO = comp-off. */
export type CellStatus = 'W' | 'WO' | 'PH' | 'L' | 'CO';

export interface Cell {
  s: CellStatus;
  /** Brand+process keys this person is covering as a backup today. */
  covers?: string[];
  /** Set when a manager edited the cell; regeneration keeps locked cells. */
  locked?: boolean;
}

export interface Roster {
  year: number;
  month: number; // 1-12
  cells: Record<string, Record<ISODate, Cell>>; // employeeId -> date -> cell
  status: 'DRAFT' | 'PUBLISHED';
  generatedAt: string;
}

export type Severity = 'ERROR' | 'WARNING' | 'INFO';

export type IssueType =
  | 'COVERAGE_GAP'
  | 'UNDERSTAFFED'
  | 'NO_ASSIGNEE'
  | 'INVALID_RULE'
  | 'MULTI_BRAND_GAP'
  | 'SHIFT_CONFLICT'
  | 'OVER_ALLOCATION'
  | 'NO_WEEKLY_OFF'
  | 'WORKING_ON_LEAVE'
  | 'INVALID_COVER'
  | 'UNRECORDED_ABSENCE'
  | 'CONSECUTIVE_DAYS'
  | 'PREFERENCE_NOT_MET'
  | 'HOLIDAY_WORKED';

export type Action =
  | { kind: 'ADD_COVER'; employeeId: string; date: ISODate; bpKey: string }
  | { kind: 'MOVE_OFF'; employeeId: string; from: ISODate; to: ISODate; thenCover?: string };

export interface Suggestion {
  label: string;
  detail: string;
  action: Action;
  /** True when it only uses trained backups or moves a weekly off; safe for auto-resolve. */
  safe: boolean;
  /** Errors in the month after applying, compared to before (filled by the evaluator). */
  errorDelta?: number;
}

export interface Issue {
  id: string;
  type: IssueType;
  severity: Severity;
  date?: ISODate;
  employeeId?: string;
  brandId?: string;
  processId?: string;
  title: string;
  explanation: string;
  suggestions?: Suggestion[];
}

export const bpKey = (brandId: string, processId: string) => `${brandId}|${processId}`;
export const splitBp = (key: string) => {
  const [brandId, processId] = key.split('|');
  return { brandId, processId };
};
