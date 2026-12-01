import { applyAction, fmtDate } from '../core';
import type { Issue } from '../core';
import { useStore } from '../store';

const TYPE_LABEL: Record<string, string> = {
  COVERAGE_GAP: 'Coverage gap',
  UNDERSTAFFED: 'Short-staffed',
  NO_ASSIGNEE: 'No one assigned',
  MULTI_BRAND_GAP: 'Multi-brand impact',
  SHIFT_CONFLICT: 'Incompatible shifts',
  OVER_ALLOCATION: 'Over-allocated',
  NO_WEEKLY_OFF: 'Missing weekly off',
  WORKING_ON_LEAVE: 'Rostered on leave',
  INVALID_COVER: 'Invalid cover',
  CONSECUTIVE_DAYS: 'Long stretch',
  PREFERENCE_NOT_MET: 'Preference not met',
  HOLIDAY_WORKED: 'Holiday worked',
  INVALID_RULE: 'Invalid rule',
  UNRECORDED_ABSENCE: 'Unrecorded absence',
};

export function IssueCard({ issue, compact }: { issue: Issue; compact?: boolean }) {
  const { roster, dispatch } = useStore();
  return (
    <div data-testid="issue" className={`issue sev-${issue.severity.toLowerCase()} ${compact ? 'compact' : ''}`}>
      <div className="issue-h">
        <span className={`sev sev-${issue.severity.toLowerCase()}`}>{issue.severity === 'ERROR' ? 'Must fix' : issue.severity === 'WARNING' ? 'Warning' : 'Info'}</span>
        <span className="issue-type">{TYPE_LABEL[issue.type]}</span>
        {issue.date && !compact && <span className="muted small">{fmtDate(issue.date)}</span>}
      </div>
      <div className="issue-title">{issue.title}</div>
      <div className="issue-exp">{issue.explanation}</div>
      {issue.suggestions && issue.suggestions.length > 0 && roster && (
        <div className="sugs">
          <div className="eyebrow">Possible fixes</div>
          {issue.suggestions.map((s, i) => (
            <div className="sug" key={i}>
              <div>
                <div className="sug-l">
                  {s.label} {!s.safe && <em className="tag warn">needs judgement</em>}
                </div>
                <div className="muted small">
                  {s.detail} {s.errorDelta !== undefined && <span className={s.errorDelta < 0 ? 'good' : 'bad'}>({s.errorDelta < 0 ? `${-s.errorDelta} fewer` : s.errorDelta === 0 ? 'no change in' : `${s.errorDelta} more`} errors)</span>}
                </div>
              </div>
              <button
                className="btn sm"
                data-testid="apply-fix"
                onClick={() => dispatch({ type: 'setRoster', roster: { ...applyAction(roster, s.action), status: 'DRAFT' }, log: `Applied fix: ${s.label} (${issue.title})`, keepVersion: true })}
              >
                Apply
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
