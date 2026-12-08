import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronsLeft, ChevronsRight, Home, LogOut, Milk, Search } from 'lucide-react';
import { ALL_PAGES, NAV } from '../lib/nav';
import { authApi } from '../api';
import { tokenStore } from '../api/client';
import { USE_MOCK } from '../api/config';
import { Avatar, cx } from './ui';
import { LoginBriefing } from './LoginBriefing';

const ALL = ALL_PAGES;

export function Layout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const me = useQuery({ queryKey: ['me'], queryFn: authApi.me, enabled: !!tokenStore.get() });
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('mf_nav_collapsed') === '1');
  useEffect(() => localStorage.setItem('mf_nav_collapsed', collapsed ? '1' : '0'), [collapsed]);

  if (!tokenStore.get()) return <Navigate to="/login" replace />;
  const current = ALL.find((i) => (i.end ? pathname === i.to : pathname.startsWith(i.to))) ?? ALL[0];

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Sidebar */}
      <aside className={cx('sticky top-0 flex h-screen shrink-0 flex-col border-r border-slate-200 bg-white transition-[width]', collapsed ? 'w-[68px]' : 'w-64')}>
        <div className={cx('flex h-16 items-center border-b border-slate-100', collapsed ? 'justify-center' : 'justify-between px-4')}>
          <Link to="/" className="flex items-center gap-2.5">
            <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm">
              <Milk className="size-5" />
            </div>
            {!collapsed && (
              <div className="leading-tight">
                <div className="font-semibold text-slate-900">MilkoFresh</div>
                <div className="text-[11px] text-slate-500">Operations admin</div>
              </div>
            )}
          </Link>
          {!collapsed && (
            <button onClick={() => setCollapsed(true)} className="grid size-7 place-items-center rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200" aria-label="Collapse sidebar">
              <ChevronsLeft className="size-4" />
            </button>
          )}
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {collapsed && (
            <button onClick={() => setCollapsed(false)} className="mx-auto grid size-8 place-items-center rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200" aria-label="Expand sidebar">
              <ChevronsRight className="size-4" />
            </button>
          )}
          {NAV.map((g) => (
            <div key={g.group}>
              {!collapsed && <div className="mb-1.5 px-3 text-[10px] font-semibold tracking-[0.1em] text-slate-400 uppercase">{g.group}</div>}
              <div className="space-y-0.5">
                {g.items.map(({ to, label, icon: I, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    title={collapsed ? label : undefined}
                    className={({ isActive }) =>
                      cx(
                        'flex items-center gap-3 rounded-xl text-sm transition-colors',
                        collapsed ? 'justify-center p-2.5' : 'px-3 py-2',
                        isActive ? 'bg-brand-50 font-medium text-brand-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                      )
                    }
                  >
                    <I className="size-[18px] shrink-0" />
                    {!collapsed && label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-100 p-3">
          <button
            onClick={() => {
              authApi.logout();
              navigate('/login');
            }}
            title="Sign out"
            className={cx('flex w-full items-center gap-3 rounded-xl text-sm text-slate-600 hover:bg-slate-50', collapsed ? 'justify-center p-2.5' : 'px-3 py-2')}
          >
            <LogOut className="size-[18px]" /> {!collapsed && 'Sign out'}
          </button>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-slate-200 bg-white/90 px-6 backdrop-blur">
          <nav className="flex min-w-0 items-center gap-2 text-sm text-slate-500" aria-label="Breadcrumb">
            <Link to="/" className="text-slate-400 hover:text-slate-700"><Home className="size-4" /></Link>
            <span className="text-slate-300">/</span>
            {current.group !== current.label && (
              <>
                <span>{current.group}</span>
                <span className="text-slate-300">/</span>
              </>
            )}
            {pathname !== current.to && current.to !== '/' ? (
              <>
                <Link to={current.to} className="hover:text-slate-700">{current.label}</Link>
                <span className="text-slate-300">/</span>
                <span className="truncate font-medium text-slate-700">{current.label === 'Customers' ? 'Customer details' : 'Details'}</span>
              </>
            ) : (
              <span className="truncate font-medium text-slate-700">{current.label}</span>
            )}
          </nav>
          <div className="flex-1" />
          <GlobalSearch />
          {USE_MOCK && (
            <span className="hidden items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 lg:inline-flex">
              <span className="size-1.5 rounded-full bg-amber-500" /> Mock data
            </span>
          )}
          <div className="flex items-center gap-2.5 border-l border-slate-200 pl-4">
            <Avatar name={me.data?.name ?? 'Admin'} />
            <div className="hidden leading-tight md:block">
              <div className="text-sm font-medium text-slate-800">{me.data?.name ?? '…'}</div>
              <div className="text-[11px] text-slate-500">Full access</div>
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-6">
          <Outlet />
        </main>
        <LoginBriefing />
      </div>
    </div>
  );
}

/** Ctrl+K / ⌘K focuses; Enter searches customers by name, phone or address */
function GlobalSearch() {
  const navigate = useNavigate();
  const ref = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        // A page can own Ctrl+K (the dashboard's "jump to page" box)
        const pageSearch = document.getElementById('jump-search') as HTMLInputElement | null;
        (pageSearch ?? ref.current)?.focus();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  function submit(e: FormEvent) {
    e.preventDefault();
    navigate(`/customers?q=${encodeURIComponent(q.trim())}`);
    ref.current?.blur();
  }
  return (
    <form onSubmit={submit} className="relative hidden w-80 md:block">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
      <input
        ref={ref}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search customers"
        className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-16 pl-9 text-sm placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 focus:outline-none"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-sans text-[10px] text-slate-500">Ctrl+K</kbd>
    </form>
  );
}
