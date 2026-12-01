import { useEffect, useState } from 'react';
import { StoreProvider, useStore } from './store';
import { RosterPage } from './pages/RosterPage';
import { IssuesPage } from './pages/IssuesPage';
import { ChangePage } from './pages/ChangePage';
import { TeamPage } from './pages/TeamPage';
import { BrandsPage } from './pages/BrandsPage';
import { LeavePage } from './pages/LeavePage';
import { SettingsPage } from './pages/SettingsPage';
import { errorCount } from './core';

const PAGES = [
  { id: 'roster', label: 'Roster', el: RosterPage },
  { id: 'issues', label: 'Issues', el: IssuesPage },
  { id: 'change', label: 'Handle a change', el: ChangePage },
  { id: 'team', label: 'Team & pods', el: TeamPage },
  { id: 'brands', label: 'Brands & rules', el: BrandsPage },
  { id: 'leave', label: 'Leave & holidays', el: LeavePage },
  { id: 'settings', label: 'Settings', el: SettingsPage },
] as const;

const current = () => window.location.hash.replace(/^#\/?/, '') || 'roster';

function Shell() {
  const [page, setPage] = useState(current());
  const { issues, roster } = useStore();
  useEffect(() => {
    const on = () => {
      setPage(current());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const P = PAGES.find((p) => p.id === page) ?? PAGES[0];
  const errs = errorCount(issues);
  return (
    <div className="app">
      <header className="masthead">
        <a className="wordmark" href="#/roster" aria-label="Smart Roster home">
          <span className="wm-mark" aria-hidden="true">
            <i /><i /><i /><i />
          </span>
          <span className="wm-text">
            Smart Roster<small>Ops planning</small>
          </span>
        </a>
        <nav className="topnav" aria-label="Sections">
          {PAGES.map((p) => (
            <a key={p.id} href={`#/${p.id}`} className={P.id === p.id ? 'on' : ''} aria-current={P.id === p.id ? 'page' : undefined} data-testid={`nav-${p.id}`}>
              {p.label}
              {p.id === 'issues' && roster && <span className={`count ${errs ? 'bad' : 'ok'}`} data-testid="nav-errors">{errs}</span>}
            </a>
          ))}
        </nav>
      </header>
      <main className="main">
        <P.el />
      </main>
      <footer className="foot">Data is stored in this browser only · Sample brands and people are fictional</footer>
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
