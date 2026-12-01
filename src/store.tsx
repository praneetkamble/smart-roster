import { createContext, useCallback, useContext, useEffect, useMemo, useReducer } from 'react';
import type { ReactNode } from 'react';
import { generateRoster, sampleDataset, validate } from './core';
import type { Dataset, Issue, Roster } from './core';

const KEY = 'smart-roster:v1';

export interface LogEntry {
  at: string;
  text: string;
}

export interface State {
  ds: Dataset;
  dsVersion: number;
  rosters: Record<string, Roster & { dsVersion: number }>;
  month: string; // YYYY-MM
  log: LogEntry[];
}

type Act =
  | { type: 'setDs'; ds: Dataset; log?: string }
  | { type: 'setRoster'; roster: Roster; log?: string; keepVersion?: boolean }
  | { type: 'setMonth'; month: string }
  | { type: 'replace'; state: State }
  | { type: 'log'; text: string };

const monthKey = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`;

export function initialState(): State {
  const ds = sampleDataset();
  const r = generateRoster(ds, 2026, 12);
  return {
    ds,
    dsVersion: 1,
    rosters: { '2026-12': { ...r, dsVersion: 1 } },
    month: '2026-12',
    log: [{ at: new Date().toISOString(), text: 'Loaded sample data and generated December 2026' }],
  };
}

function reducer(s: State, a: Act): State {
  const stamp = (text?: string) => (text ? [{ at: new Date().toISOString(), text }, ...s.log].slice(0, 200) : s.log);
  switch (a.type) {
    case 'setDs':
      return { ...s, ds: a.ds, dsVersion: s.dsVersion + 1, log: stamp(a.log) };
    case 'setRoster': {
      const k = monthKey(a.roster.year, a.roster.month);
      const prev = s.rosters[k];
      const dsVersion = a.keepVersion && prev ? prev.dsVersion : s.dsVersion;
      return { ...s, rosters: { ...s.rosters, [k]: { ...a.roster, dsVersion } }, log: stamp(a.log) };
    }
    case 'setMonth':
      return { ...s, month: a.month };
    case 'replace':
      return a.state;
    case 'log':
      return { ...s, log: stamp(a.text) };
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as State;
  } catch {
    /* fall through to sample data */
  }
  return initialState();
}

interface Ctx {
  state: State;
  roster: (Roster & { dsVersion: number }) | undefined;
  issues: Issue[];
  year: number;
  month: number;
  dispatch: (a: Act) => void;
  updateDs: (fn: (ds: Dataset) => Dataset, log?: string) => void;
}

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);
  const [year, month] = state.month.split('-').map(Number);
  const roster = state.rosters[state.month];
  const issues = useMemo(() => (roster ? validate(state.ds, roster, { suggestions: true }) : []), [state.ds, roster]);
  const updateDs = useCallback(
    (fn: (ds: Dataset) => Dataset, log?: string) => dispatch({ type: 'setDs', ds: fn(state.ds), log }),
    [state.ds],
  );
  return <StoreCtx.Provider value={{ state, roster, issues, year, month, dispatch, updateDs }}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('StoreProvider missing');
  return c;
}

export const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
