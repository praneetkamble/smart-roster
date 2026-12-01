import { useState } from 'react';
import { useStore } from '../store';
import { IssueCard } from '../components/IssueCard';
import { MonthHeader } from '../components/MonthHeader';

export function IssuesPage() {
  const { issues, roster } = useStore();
  const [sev, setSev] = useState<'ALL' | 'ERROR' | 'WARNING' | 'INFO'>('ERROR');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(40);
  const shown = issues
    .filter((i) => sev === 'ALL' || i.severity === sev)
    .filter((i) => !q || `${i.title} ${i.explanation}`.toLowerCase().includes(q.toLowerCase()));
  const n = (s: string) => issues.filter((i) => i.severity === s).length;
  return (
    <div className="page">
      <MonthHeader />
      {!roster ? (
        <div className="empty">Generate a roster first.</div>
      ) : (
        <>
          <div className="viewbar">
            <div className="tabs">
              {(['ERROR', 'WARNING', 'INFO', 'ALL'] as const).map((s) => (
                <button key={s} className={sev === s ? 'on' : ''} onClick={() => { setSev(s); setLimit(40); }} data-testid={`sev-${s}`}>
                  {s === 'ERROR' ? `Must fix (${n('ERROR')})` : s === 'WARNING' ? `Warnings (${n('WARNING')})` : s === 'INFO' ? `Info (${n('INFO')})` : `All (${issues.length})`}
                </button>
              ))}
            </div>
            <input className="search" data-testid="issue-search" placeholder="Filter by name, brand, date…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <p className="meta intro">
            Must-fix issues break a hard rule (coverage, leave, weekly off, shift length) and block publishing. Warnings and info are soft rules and preferences: they are shown so a person can decide, not fixed silently.
          </p>
          <div className="issue-list">
            {shown.length === 0 && <div className="empty">{sev === 'ERROR' && !q ? 'No must-fix issues. Every hard rule is met, so this roster can be published.' : 'Nothing matches.'}</div>}
            {shown.slice(0, limit).map((i) => <IssueCard key={i.id} issue={i} />)}
            {shown.length > limit && (
              <button className="btn" onClick={() => setLimit(limit + 40)} data-testid="more-issues">Show more ({shown.length - limit} left)</button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
