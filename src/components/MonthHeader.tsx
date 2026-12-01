import { useMemo } from 'react';
import { Index, MONTH_NAMES, autoResolve, coverers, errorCount, generateRoster, monthDates, rosterToCsv } from '../core';
import { useStore } from '../store';

export function coveragePct(ix: Index, roster: Parameters<typeof coverers>[1]) {
  let need = 0;
  let have = 0;
  for (const d of monthDates(roster.year, roster.month))
    for (const r of ix.ds.rules) {
      const key = `${r.brandId}|${r.processId}`;
      const n = ix.requiredFor(key, d);
      if (!n) continue;
      need += n;
      have += Math.min(n, coverers(ix, roster, key, d).length);
    }
  return need ? (100 * have) / need : 100;
}

export function MonthHeader() {
  const { state, dispatch, roster, issues, year, month } = useStore();
  const ix = useMemo(() => new Index(state.ds), [state.ds]);
  const shift = (n: number) => {
    const t = new Date(Date.UTC(year, month - 1 + n, 1));
    dispatch({ type: 'setMonth', month: `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}` });
  };
  const errors = errorCount(issues);
  const warnings = issues.filter((i) => i.severity === 'WARNING').length;
  const stale = roster && roster.dsVersion < state.dsVersion;
  const pct = useMemo(() => (roster ? coveragePct(ix, roster) : 0), [ix, roster]);
  const generate = () =>
    dispatch({
      type: 'setRoster',
      roster: generateRoster(state.ds, year, month, roster),
      log: `${roster ? 'Regenerated' : 'Generated'} ${MONTH_NAMES[month - 1]} ${year}${roster ? ' (manual edits kept)' : ''}`,
    });
  const fix = () => {
    if (!roster) return;
    const res = autoResolve(state.ds, roster);
    dispatch({
      type: 'setRoster',
      roster: res.applied.length ? { ...res.roster, status: 'DRAFT' } : roster,
      keepVersion: true,
      log: res.applied.length ? `Applied ${res.applied.length} safe fix(es): ${res.applied.join('; ')}` : 'Safe fixes: nothing could be fixed automatically (remaining gaps need a decision)',
    });
  };
  const exportCsv = () => {
    if (!roster) return;
    const blob = new Blob(['\ufeff' + rosterToCsv(state.ds, roster)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roster-${state.month}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const lastLog = state.log[0];
  return (
    <header className="mhead">
      <div className="mhead-top">
        <div className="month-nav">
          <button className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month" data-testid="prev-month">←</button>
          <h1 className="month-name" data-testid="month-name">
            {MONTH_NAMES[month - 1]} <span>{year}</span>
          </h1>
          <button className="icon-btn" onClick={() => shift(1)} aria-label="Next month" data-testid="next-month">→</button>
          {roster && (
            <span className={`stamp ${roster.status === 'PUBLISHED' ? (errors ? 'stamp-warn' : 'stamp-ok') : ''}`} data-testid="status">
              {roster.status === 'PUBLISHED' ? (errors ? 'Published · now has issues' : 'Published') : 'Draft'}
            </span>
          )}
        </div>
        <div className="actions">
          <button className="btn primary" onClick={generate} data-testid="generate">{roster ? 'Regenerate' : 'Generate roster'}</button>
          {roster && <button className="btn" onClick={fix} data-testid="autofix">Apply safe fixes</button>}
          {roster && <button className="btn" onClick={exportCsv} data-testid="export">Export CSV</button>}
          {roster && (
            <button
              className="btn"
              data-testid="publish"
              disabled={errors > 0 || roster.status === 'PUBLISHED'}
              title={errors ? `Fix ${errors} must-fix issue(s) before publishing` : roster.status === 'PUBLISHED' ? 'Already published' : 'Publish this roster'}
              onClick={() => dispatch({ type: 'setRoster', roster: { ...roster, status: 'PUBLISHED' }, keepVersion: true, log: `Published ${MONTH_NAMES[month - 1]} ${year}` })}
            >
              Publish
            </button>
          )}
        </div>
      </div>
      {roster && (
        <dl className="ledger" data-testid="ledger">
          <div><dt>Coverage</dt><dd className={pct < 100 ? 'warn' : 'ok'}>{pct.toFixed(1)}%</dd><span>of required person-days filled</span></div>
          <div><dt>Must fix</dt><dd className={errors ? 'bad' : 'ok'} data-testid="errors">{errors}</dd><span>{errors ? <a href="#/issues">review issues</a> : 'publishable'}</span></div>
          <div><dt>Warnings</dt><dd>{warnings}</dd><span>soft rules</span></div>
          <div><dt>Team</dt><dd>{state.ds.employees.filter((e) => e.active).length}</dd><span>{state.ds.pods.length} pods</span></div>
          <div><dt>Brands</dt><dd>{state.ds.brands.length}</dd><span>{state.ds.rules.length} process rules</span></div>
          <div className="ledger-log"><dt>Last change</dt><span title={lastLog?.text}>{lastLog?.text ?? '—'}</span></div>
        </dl>
      )}
      {stale && (
        <div className="banner" data-testid="stale">
          Team, rules or leave changed after this roster was generated. The checks already use the new data. Regenerate to re-plan; days you edited by hand are kept.
        </div>
      )}
    </header>
  );
}
