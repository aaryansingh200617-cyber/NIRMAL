import {
  Bell, BookOpen, CalendarCheck, FlaskConical, Home, House, Leaf, Map,
  MapPin, Menu, MoreHorizontal, RefreshCw, Settings, Type, Users, WifiOff, Wind, X,
  type LucideIcon,
} from 'lucide-react';
import { Suspense, useEffect, useReducer, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { useEnvironment } from '../../context/EnvironmentContext';
import type { StringKey } from '../../i18n';
import { fmtDateTime } from '../../utils/format';
import {
  applyServiceWorkerUpdate,
  initialUpdateState,
  reduceUpdatePrompt,
  shouldShowUpdatePrompt,
  subscribeSwUpdate,
  useOnlineStatus,
} from '../../utils/pwa';
import { cn } from '@/utils/cn';
import { Disclaimer, EmptyState, Notice, Skeleton } from '../common';
import { LocationPicker, LocationSearch } from '../common/Location';
import { Button } from '../ui/button';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../ui/dialog';
import { AiAssistantFab } from '../ai/AiAssistantFab';

export const Logo = ({ to = '/', className }: { to?: string; className?: string }) => (
  <Link to={to} className={cn('flex items-center gap-2.5 text-lg font-bold tracking-tight', className)}>
    <img src="/brand/logo-mark.svg" alt="" aria-hidden="true" className="size-9 shrink-0 object-contain" />
    <span>NIRMAL</span>
  </Link>
);

/* Assistant is intentionally omitted — accessed via the floating FAB button */
const NAV: { to: string; key: StringKey; icon: LucideIcon }[] = [
  { to: '/app',          key: 'nav.overview', icon: Home          },
  { to: '/app/air',      key: 'nav.air',      icon: Wind          },
  { to: '/app/indoor',   key: 'nav.indoor',   icon: House         },
  { to: '/app/planner',  key: 'nav.planner',  icon: CalendarCheck },
  { to: '/app/map',      key: 'nav.map',      icon: Map           },
  { to: '/app/family',   key: 'nav.family',   icon: Users         },
  { to: '/app/learn',    key: 'nav.learn',    icon: BookOpen      },
  { to: '/app/impact',   key: 'nav.impact',   icon: Leaf          },
  { to: '/app/settings', key: 'nav.settings', icon: Settings      },
];

/* Bottom mobile bar: Overview · Air · Map (middle) · Planner · More */
const MOBILE = [NAV[0]!, NAV[1]!, NAV[4]!, NAV[3]!];

/* ---------------------------------------------------------------- Notifications */
function Notifications() {
  const { data, update } = useApp();
  const unread = data.alerts.filter((a) => !a.read).length;
  return (
    <Dialog
      onOpenChange={(open) =>
        !open && unread && update((d) => ({ alerts: d.alerts.map((a) => ({ ...a, read: true })) }))
      }
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative shrink-0"
          aria-label={`Notifications, ${unread} unread`}
        >
          <Bell />
          {unread > 0 && (
            <span
              className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-danger-ink px-1 text-[10px] font-bold text-white"
              aria-hidden
            >
              {unread}
            </span>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent title="Alerts">
        {data.alerts.length === 0 ? (
          <EmptyState icon={Bell} title="No alerts yet">
            Turn on air quality alerts in{' '}
            <DialogClose asChild>
              <Link to="/app/settings" className="font-medium text-primary-dark underline">
                Settings
              </Link>
            </DialogClose>
            .
          </EmptyState>
        ) : (
          <>
            <ul className="space-y-2">
              {[...data.alerts].reverse().map((a) => (
                <li
                  key={a.id}
                  className={cn(
                    'rounded-2xl border border-line p-3 text-sm',
                    !a.read && 'bg-warning-soft',
                  )}
                >
                  <p className="font-semibold">
                    {!a.read && <span className="sr-only">Unread: </span>}
                    {a.title}
                  </p>
                  <p>{a.body}</p>
                  <p className="mt-1 text-xs text-muted">{fmtDateTime(a.createdAt)}</p>
                </li>
              ))}
            </ul>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => update(() => ({ alerts: [] }))}
            >
              Clear all
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------- TopBar */
function TopBar({
  navHidden,
  onDesktopToggle,
  onMobileOpen,
}: {
  navHidden: boolean;
  onDesktopToggle: () => void;
  onMobileOpen: () => void;
}) {
  const { prefs, setPrefs } = useApp();
  const { location, setLocation, refresh, loading } = useEnvironment();
  const online = useOnlineStatus();
  const [open, setOpen] = useState(false);
  const choose = (l: Parameters<typeof setLocation>[0]) => { setLocation(l); setOpen(false); };

  return (
    <header className="sticky top-0 z-[900] flex items-center gap-1.5 border-b border-line bg-surface/95 px-3 py-2.5 backdrop-blur sm:gap-2 sm:px-4 lg:px-8">
      {/* 3-lines button — mobile: opens full nav drawer */}
      <Button
        variant="ghost"
        size="icon"
        className="shrink-0 lg:hidden"
        onClick={onMobileOpen}
        aria-label="Open navigation menu"
      >
        <Menu />
      </Button>

      {/* 3-lines button — desktop: visible in TopBar only when sidebar is hidden */}
      {navHidden && (
        <Button
          variant="ghost"
          size="icon"
          className="hidden shrink-0 lg:inline-flex"
          onClick={onDesktopToggle}
          aria-label="Show navigation bar"
          aria-pressed={navHidden}
        >
          <Menu />
        </Button>
      )}

      {/* Logo — mobile, or desktop when sidebar is hidden */}
      <div className={cn('shrink-0', !navHidden && 'lg:hidden')}>
        <Link to="/" aria-label="NIRMAL home" className="flex items-center gap-1.5 font-bold">
          <img src="/brand/logo-mark.svg" alt="NIRMAL" className="size-8 shrink-0 object-contain sm:size-9" />
          {navHidden && <span className="hidden lg:inline">NIRMAL</span>}
        </Link>
      </div>

      {/* Location picker button */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button
            variant="outline"
            className="min-w-0 max-w-[7rem] justify-start min-[380px]:max-w-[11rem] sm:max-w-[14rem]"
            aria-label={`Location: ${location?.name ?? 'not set'}. Change location`}
          >
            <MapPin className="shrink-0" />
            <span className="truncate">{location?.name ?? 'Set location'}</span>
          </Button>
        </DialogTrigger>
        <DialogContent title="Change location">
          <LocationPicker onSelect={choose} />
        </DialogContent>
      </Dialog>

      {/* Search bar — desktop */}
      <LocationSearch className="hidden max-w-sm flex-1 md:block" onSelect={setLocation} />

      {/* Right-side controls */}
      <div className="ml-auto flex items-center gap-0.5">
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0"
          aria-label={online ? 'Refresh data' : 'Refresh unavailable offline'}
          title={online ? 'Refresh data' : 'Unavailable offline'}
          onClick={refresh}
          disabled={!location || !online}
        >
          <RefreshCw className={loading ? 'animate-spin' : ''} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Accessibility mode: larger text"
          aria-pressed={prefs.largeText}
          className={cn('max-sm:hidden shrink-0', prefs.largeText && 'bg-mint')}
          onClick={() => setPrefs({ largeText: !prefs.largeText })}
        >
          <Type />
        </Button>
        <Notifications />
        <Button asChild variant="ghost" size="icon" className="shrink-0">
          <Link to="/app/settings" aria-label="Settings">
            <Settings />
          </Link>
        </Button>
      </div>
    </header>
  );
}

/* ----------------------------------------------------------------- AppLayout */
export default function AppLayout() {
  const { t, demo, setDemo, syncError, prefs, setPrefs } = useApp();
  const { pathname } = useLocation();
  const [more, setMore] = useState(false);
  const [navHidden, setNavHidden] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const online = useOnlineStatus();
  const [updateState, dispatchUpdate] = useReducer(reduceUpdatePrompt, undefined, initialUpdateState);

  useEffect(() => subscribeSwUpdate(() => dispatchUpdate({ type: 'UPDATE_FOUND' })), []);

  useEffect(() => {
    window.scrollTo(0, 0);
    setMobileMenuOpen(false);
    const item = NAV.find((n) => n.to === pathname);
    document.title = item ? `${t(item.key)} · NIRMAL` : 'NIRMAL';
  }, [pathname, t]);

  return (
    <div className={cn('min-h-screen', !navHidden && 'lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]')}>
      <a href="#main" className="skip-link">Skip to content</a>

      {/* ── Sidebar (desktop only, collapsible via 3-lines button) ── */}
      <aside className={cn('sticky top-0 hidden h-screen flex-col gap-4 overflow-y-auto border-r border-line bg-surface p-4', !navHidden && 'lg:flex')}>
        <div className="flex items-center justify-between gap-2">
          <Logo />
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            onClick={() => setNavHidden(true)}
            aria-label="Hide navigation bar"
          >
            <Menu />
          </Button>
        </div>
        <nav aria-label="Main" className="flex flex-col gap-1">
          {NAV.map(({ to, key, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/app'}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium',
                  isActive ? 'bg-mint text-primary-dark' : 'text-ink hover:bg-bg',
                )
              }
            >
              <Icon className="size-[1.1rem] shrink-0" aria-hidden />
              {t(key)}
            </NavLink>
          ))}
        </nav>
        <Disclaimer className="mt-auto" />
      </aside>

      {/* ── Main column ── */}
      <div className="flex min-w-0 flex-col">
        <TopBar
          navHidden={navHidden}
          onDesktopToggle={() => setNavHidden((v) => !v)}
          onMobileOpen={() => setMobileMenuOpen(true)}
        />

        {/* Offline banner */}
        {!online && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-center gap-2 border-b border-warning bg-warning-soft px-4 py-2 text-center text-sm"
          >
            <WifiOff className="size-4 shrink-0" aria-hidden />
            <strong>You are offline.</strong> Showing the last saved reading only; live updates and search are disabled.
          </div>
        )}

        {/* Service worker update prompt */}
        {shouldShowUpdatePrompt(updateState) && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-center gap-3 border-b border-line bg-mint px-4 py-2 text-center text-sm text-primary-dark"
          >
            <span>A new version is available.</span>
            <button
              type="button"
              className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white hover:bg-primary-dark"
              onClick={() => {
                dispatchUpdate({ type: 'APPLIED' });
                applyServiceWorkerUpdate();
              }}
            >
              Reload
            </button>
            <button
              type="button"
              className="text-xs font-medium underline"
              onClick={() => dispatchUpdate({ type: 'DISMISS' })}
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Demo banner */}
        {demo && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-center gap-2 border-b border-warning bg-warning-soft px-4 py-2 text-center text-sm"
          >
            <FlaskConical className="size-4" aria-hidden />
            <strong>Demo mode · Illustrative, not live.</strong> Sample data for New Delhi.
            <button type="button" className="font-semibold underline" onClick={() => setDemo(false)}>
              Exit demo
            </button>
          </div>
        )}

        {/* Page content */}
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 p-3 pb-44 sm:p-4 sm:pb-44 lg:p-8 lg:pb-10"
        >
          {syncError && <Notice tone="warning" className="mb-4">{syncError}</Notice>}
          <Suspense
            fallback={
              <div role="status" aria-label="Loading page" className="space-y-4">
                <Skeleton className="h-10 w-1/3" />
                <Skeleton className="h-72" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
          <Disclaimer className="mt-8 text-center lg:hidden" />
          <p className="mt-6 text-center text-xs text-muted">
            Data:{' '}
            <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Weather data by Open-Meteo.com
            </a>{' '}
            (CC BY 4.0), Copernicus Atmosphere Monitoring Service,{' '}
            <a className="underline" href="https://www.data.gov.in/" target="_blank" rel="noreferrer">
              CPCB via data.gov.in
            </a>
            ,{' '}
            <a className="underline" href="https://openaq.org/" target="_blank" rel="noreferrer">
              OpenAQ
            </a>
            .
          </p>
        </main>
      </div>

      {/* ── Mobile full-nav slide-over drawer (opened by 3-lines button) ── */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-[1050] bg-ink/40 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Mobile navigation"
        aria-hidden={!mobileMenuOpen}
        className={cn(
          'fixed inset-y-0 left-0 z-[1060] flex w-[min(18.5rem,85vw)] flex-col gap-4 overflow-y-auto border-r border-line bg-surface p-4 shadow-2xl transition-transform duration-300 ease-in-out lg:hidden',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <Logo />
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <X />
          </Button>
        </div>
        <nav aria-label="All pages" className="flex flex-col gap-1">
          {NAV.map(({ to, key, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/app'}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                  isActive ? 'bg-mint text-primary-dark' : 'text-ink hover:bg-bg',
                )
              }
            >
              <Icon className="size-5 shrink-0" aria-hidden />
              {t(key)}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-3 border-t border-line pt-3">
          <button
            type="button"
            onClick={() => setPrefs({ largeText: !prefs.largeText })}
            aria-pressed={prefs.largeText}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-sm font-medium',
              prefs.largeText ? 'bg-mint text-primary-dark' : 'text-ink hover:bg-bg',
            )}
          >
            <Type className="size-4 shrink-0" aria-hidden />
            Larger text: {prefs.largeText ? 'On' : 'Off'}
          </button>
          <Disclaimer />
        </div>
      </aside>

      {/* ── Mobile bottom nav ── */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-[950] grid grid-cols-5 gap-1 border-t border-line bg-surface px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        {MOBILE.map(({ to, key, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/app'}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-center text-[0.68rem] font-medium leading-tight transition-colors sm:text-xs',
                isActive ? 'bg-mint text-primary-dark' : 'text-ink hover:bg-bg',
              )
            }
          >
            <Icon className="size-5 shrink-0" aria-hidden />
            <span className="hidden max-w-full truncate min-[320px]:block">{t(key)}</span>
          </NavLink>
        ))}

        {/* More drawer */}
        <Dialog open={more} onOpenChange={setMore}>
          <DialogTrigger asChild>
            <button
              type="button"
              className="flex flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-[0.68rem] font-medium leading-tight text-ink transition-colors hover:bg-bg sm:text-xs"
            >
              <MoreHorizontal className="size-5 shrink-0" aria-hidden />
              <span className="hidden max-w-full truncate min-[320px]:block">{t('nav.more')}</span>
            </button>
          </DialogTrigger>
          <DialogContent title={t('nav.more')}>
            <div className="grid grid-cols-2 gap-2">
              {NAV.filter((n) => !MOBILE.includes(n)).map(({ to, key, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMore(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2 rounded-2xl border border-line p-3 text-sm font-medium',
                      isActive && 'bg-mint',
                    )
                  }
                >
                  <Icon className="size-5 text-primary" aria-hidden />
                  {t(key)}
                </NavLink>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      </nav>

      {/* ── Floating AI assistant button ── */}
      <AiAssistantFab />
    </div>
  );
}
