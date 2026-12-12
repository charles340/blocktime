import { NavLink, Outlet } from 'react-router';
import { AccountMenu } from './components/AccountMenu';
import { RulesSwitch } from './components/RulesSwitch';

const links = [
  { to: '/', label: 'Logbook' },
  { to: '/aircraft', label: 'Aircraft' },
  { to: '/totals', label: 'Totals' },
  { to: '/weather', label: 'Weather' },
];

export function Layout() {
  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-3 px-4 py-3">
          <span className="text-lg font-semibold tracking-tight">
            Blocktime
          </span>
          {/* On a narrow screen the links get a row of their own. */}
          <nav
            aria-label="Main"
            className="order-last flex w-full gap-1 text-sm sm:order-none sm:w-auto"
          >
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) =>
                  isActive
                    ? 'rounded-md bg-slate-100 px-3 py-1.5 font-medium text-slate-900'
                    : 'rounded-md px-3 py-1.5 text-slate-600 hover:text-slate-900'
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4">
            <RulesSwitch />
            <AccountMenu />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8">
        <Outlet />
      </main>
    </>
  );
}
