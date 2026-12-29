import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookMarked,
  Check,
  ChevronDown,
  Home,
  Inbox,
  LogOut,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { COSMIC_THEMES, THEME_MAP } from '../../styles/themeCatalog';
import { BrandLogo } from '../common/BrandLogo';
import { SyncStatusBadge } from '../common/SyncStatusBadge';
import { CosmicBackdrop } from './CosmicBackdrop';

interface AppShellProps {
  children: React.ReactNode;
  onOpenQuickSave: () => void;
}

export function AppShell({ children, onOpenQuickSave }: AppShellProps) {
  const { user, authMode, logout, updateUserProfile } = useAuth();
  const { theme, setTheme } = useTheme();
  const {
    resources,
    activeUploads,
    conflicts,
    syncState,
    lastSyncError,
    syncNow,
    resolveConflict,
    retryFileUpload,
    cancelFileUpload,
  } = useWorkspace();

  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    Boolean(user?.preferences.sidebarCollapsed),
  );
  const [searchText, setSearchText] = useState('');
  const [themePopoverOpen, setThemePopoverOpen] = useState(false);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const inboxCount = resources.filter((r) => r.subjectId === null).length;
  const uploadList = Object.values(activeUploads);
  const hasSyncAlert = syncState === 'error' || Boolean(lastSyncError);
  const attentionCount = uploadList.length + conflicts.length + (hasSyncAlert ? 1 : 0);
  const activeThemeMeta = THEME_MAP[theme];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleCollapse = () => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    void updateUserProfile({ preferences: { sidebarCollapsed: next } });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  const handleSelectTheme = (nextTheme: (typeof COSMIC_THEMES)[number]['id']) => {
    setTheme(nextTheme);
    void updateUserProfile({ preferences: { theme: nextTheme } });
    setThemePopoverOpen(false);
  };

  const navItems = [
    { to: '/', label: 'Home', icon: Home, end: true },
    { to: '/inbox', label: 'Inbox', icon: Inbox, badge: inboxCount },
    { to: '/search', label: 'Search', icon: Search },
    { to: '/subjects', label: 'Subjects', icon: BookMarked },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  const initials = (user?.displayName || 'S')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      <CosmicBackdrop />
      <div className="relative z-10 flex min-h-screen w-full text-[var(--sv-text-primary)] md:gap-5 md:p-4 lg:p-5">

      {/* Floating Glass Sidebar (Desktop) */}
      <aside
        className={`sv-glass sv-backdrop sv-transition sticky top-4 hidden h-[calc(100vh-2rem)] shrink-0 flex-col rounded-3xl lg:top-5 lg:h-[calc(100vh-2.5rem)] md:flex ${
          sidebarCollapsed ? 'w-[78px] px-2.5' : 'w-60 px-4'
        } py-5`}
        style={{ background: 'var(--sv-sidebar-bg)' }}
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <NavLink to="/" className="focus:outline-none">
            <BrandLogo compact={sidebarCollapsed} size="md" />
          </NavLink>
          <button
            type="button"
            onClick={handleToggleCollapse}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-xl p-1.5 text-[var(--sv-text-secondary)] hover:bg-white/10 hover:text-[var(--sv-text-primary)]"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Sidebar Navigation Links */}
        <nav aria-label="Primary navigation" className="mt-7 flex flex-1 flex-col gap-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `sv-transition group relative flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium ${
                    isActive
                      ? 'text-white shadow-lg'
                      : 'text-[var(--sv-text-secondary)] hover:bg-white/10 hover:text-[var(--sv-text-primary)]'
                  } ${sidebarCollapsed ? 'justify-center px-0' : ''}`
                }
                style={({ isActive }) =>
                  isActive ? { background: 'var(--sv-accent-pill)' } : undefined
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span className="flex-1">{item.label}</span>}
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`inline-flex min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 py-0.5 text-[11px] font-semibold text-white shadow ${
                      sidebarCollapsed ? 'absolute right-1.5 top-1' : ''
                    }`}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}

          <div className="mt-4 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={onOpenQuickSave}
              className={`sv-transition flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-semibold text-white shadow-lg hover:brightness-110 active:scale-[0.98] ${
                sidebarCollapsed ? 'px-0' : 'px-3.5'
              }`}
              style={{ background: 'var(--sv-cta-gradient)' }}
            >
              <Zap className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && <span>Quick Save</span>}
            </button>
          </div>
        </nav>

        {/* Bottom User Profile Card */}
        <div className="relative mt-auto pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={() => setProfileMenuOpen((v) => !v)}
            className={`sv-transition flex w-full items-center gap-2.5 rounded-2xl p-2 text-left hover:bg-white/10 ${
              sidebarCollapsed ? 'justify-center' : ''
            }`}
          >
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/30"
              />
            ) : (
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ring-1 ring-white/30 shadow"
                style={{ background: 'var(--sv-accent-pill)' }}
              >
                {initials}
              </div>
            )}
            {!sidebarCollapsed && (
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--sv-text-primary)]">
                    {user?.displayName || 'Student'}
                  </p>
                  <p className="truncate text-[11px] text-[var(--sv-text-muted)]">
                    {user?.roleLabel || (authMode === 'local-dev' ? 'Local Workspace' : 'Student')}
                  </p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--sv-text-muted)]" />
              </>
            )}
          </button>

          {profileMenuOpen && (
            <div className="sv-modal-panel sv-backdrop absolute bottom-16 left-0 z-40 w-52 rounded-2xl p-2 text-sm shadow-2xl">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  navigate('/settings');
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[var(--sv-text-secondary)] hover:bg-white/10 hover:text-[var(--sv-text-primary)]"
              >
                <Settings className="h-4 w-4" />
                <span>Settings &amp; Themes</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  void logout();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-rose-300 hover:bg-rose-500/15"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col pb-24 md:pb-4">
        {/* Floating Pill Global Search & Utility Bar */}
        <header className="relative px-4 pt-3 pb-2 md:sticky md:top-0 md:z-30 md:px-0 md:pt-0 md:pb-4">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div className="flex items-center gap-2 md:hidden">
              <NavLink to="/">
                <BrandLogo compact size="sm" />
              </NavLink>
            </div>

            <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-xl">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sv-text-muted)]" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search anything... (e.g., Java, notes, videos)"
                aria-label="Global search"
                className="sv-glass sv-backdrop sv-transition w-full rounded-full py-2.5 pl-11 pr-16 text-sm text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-muted)] focus:border-[var(--sv-border-strong)] focus:outline-none"
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] text-[var(--sv-text-muted)] sm:inline">
                Ctrl K
              </span>
            </form>

            <div className="flex items-center gap-2">
              {syncState !== 'synced' && syncState !== 'local-only' && (
                <div className="lg:hidden">
                  <SyncStatusBadge compact />
                </div>
              )}
              <div className="hidden lg:block">
                <SyncStatusBadge />
              </div>

              <button
                type="button"
                onClick={() => navigate('/search?favorites=1')}
                title="Favorites"
                aria-label="Favorites"
                className="sv-glass sv-backdrop flex h-10 w-10 items-center justify-center rounded-full text-[var(--sv-text-secondary)] hover:text-amber-300"
              >
                <Star className="h-4 w-4" />
              </button>

              {/* Notifications / Active Uploads / Sync Conflicts */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifPopoverOpen((v) => !v);
                    setThemePopoverOpen(false);
                  }}
                  title="Notifications and sync activity"
                  aria-label="Notifications"
                  className="sv-glass sv-backdrop relative flex h-10 w-10 items-center justify-center rounded-full text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)]"
                >
                  <Bell className="h-4 w-4" />
                  {attentionCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                      {attentionCount}
                    </span>
                  )}
                </button>

                {notifPopoverOpen && (
                  <div className="sv-modal-panel sv-backdrop absolute right-0 top-12 z-50 w-80 rounded-2xl p-4 shadow-2xl">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">Activity &amp; Sync</h3>
                      <button
                        type="button"
                        onClick={() => setNotifPopoverOpen(false)}
                        className="rounded-lg p-1 text-[var(--sv-text-muted)] hover:bg-white/10"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-3 max-h-72 space-y-2.5 overflow-y-auto">
                      {hasSyncAlert && (
                        <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 p-2.5 text-xs text-rose-100">
                          <div className="flex items-center justify-between gap-2 font-semibold text-rose-200">
                            <span>Cloud Sync Error</span>
                            <button
                              type="button"
                              onClick={() => void syncNow()}
                              className="rounded-lg bg-rose-500/25 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-rose-500/40"
                            >
                              Retry Sync
                            </button>
                          </div>
                          {lastSyncError && (
                            <p className="mt-1 leading-relaxed text-[11px] text-rose-100/90">
                              {lastSyncError}
                            </p>
                          )}
                        </div>
                      )}
                      {uploadList.length === 0 && conflicts.length === 0 && !hasSyncAlert && (
                        <p className="py-4 text-center text-xs text-[var(--sv-text-muted)]">
                          No active uploads or sync conflicts.
                        </p>
                      )}
                      {uploadList.map((u) => (
                        <div
                          key={u.resourceId}
                          className="rounded-xl border border-[var(--sv-border-glass)] bg-white/5 p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium">{u.filename}</span>
                            <span className="text-[var(--sv-text-muted)]">{u.progress}%</span>
                          </div>
                          {u.status === 'uploading' && (
                            <div className="mt-1.5 flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                                <div
                                  className="h-full rounded-full bg-indigo-400"
                                  style={{ width: `${u.progress}%` }}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => cancelFileUpload(u.resourceId)}
                                className="text-rose-300 hover:underline"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                          {(u.status === 'error' || u.status === 'cancelled') && (
                            <div className="mt-1.5 flex items-center justify-between">
                              <span className="text-rose-300">{u.errorMessage}</span>
                              <button
                                type="button"
                                onClick={() => void retryFileUpload(u.resourceId)}
                                className="font-medium text-sky-300 hover:underline"
                              >
                                Retry
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                      {conflicts.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-2.5 text-xs"
                        >
                          <p className="font-medium text-amber-200">
                            Sync conflict ({c.entityType})
                          </p>
                          <p className="mt-0.5 text-[var(--sv-text-secondary)]">
                            Cloud and local copies changed independently.
                          </p>
                          <div className="mt-2 flex gap-2">
                            <button
                              type="button"
                              onClick={() => void resolveConflict(c.id, 'local')}
                              className="rounded-lg bg-white/15 px-2.5 py-1 font-medium hover:bg-white/25"
                            >
                              Keep Local
                            </button>
                            <button
                              type="button"
                              onClick={() => void resolveConflict(c.id, 'remote')}
                              className="rounded-lg bg-indigo-500/30 px-2.5 py-1 font-medium hover:bg-indigo-500/50"
                            >
                              Use Cloud
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Quick Cosmic Glass Theme Switcher Pill */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setThemePopoverOpen((v) => !v);
                    setNotifPopoverOpen(false);
                  }}
                  title="Switch Cosmic Glass Theme"
                  aria-label="Switch Cosmic Glass Theme"
                  className="sv-glass sv-backdrop flex h-10 items-center gap-2 rounded-full px-3 text-xs font-medium text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)]"
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-white/40"
                    style={{ background: activeThemeMeta.previewBg }}
                  />
                  <span className="hidden xl:inline">{activeThemeMeta.name}</span>
                  <Palette className="h-3.5 w-3.5 xl:hidden" />
                </button>

                {themePopoverOpen && (
                  <div className="sv-modal-panel sv-backdrop absolute right-0 top-12 z-50 w-72 rounded-2xl p-3 shadow-2xl">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
                        Cosmic Glass Themes
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setThemePopoverOpen(false);
                          navigate('/settings');
                        }}
                        className="text-xs text-indigo-300 hover:underline"
                      >
                        All options
                      </button>
                    </div>
                    <div className="space-y-1">
                      {COSMIC_THEMES.map((item) => {
                        const active = item.id === theme;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectTheme(item.id)}
                            className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs ${
                              active
                                ? 'bg-white/15 text-[var(--sv-text-primary)]'
                                : 'text-[var(--sv-text-secondary)] hover:bg-white/10'
                            }`}
                          >
                            <span
                              className="h-5 w-5 shrink-0 rounded-full border border-white/30"
                              style={{ background: item.previewBg }}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-medium">
                                {item.name}
                                {item.isDefault ? ' (Default)' : ''}
                              </p>
                              <p className="truncate text-[11px] text-[var(--sv-text-muted)]">
                                {item.tagline}
                              </p>
                            </div>
                            {active && <Check className="h-3.5 w-3.5 text-indigo-300" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => navigate('/settings')}
                aria-label="Settings"
                className="sv-glass sv-backdrop flex h-10 w-10 items-center justify-center rounded-full text-[var(--sv-text-secondary)] md:hidden"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Active Page Body */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-3 pb-24 md:px-1 md:py-0 md:pb-8">
          {children}
        </main>
      </div>

      {/* Floating Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="sv-glass sv-backdrop fixed bottom-3 left-3 right-3 z-40 flex items-center justify-around rounded-2xl px-2 py-2 md:hidden"
        style={{ background: 'var(--sv-sidebar-bg)' }}
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-medium ${
              isActive ? 'text-white' : 'text-[var(--sv-text-muted)]'
            }`
          }
        >
          <Home className="h-4 w-4" />
          <span>Home</span>
        </NavLink>

        <NavLink
          to="/inbox"
          className={({ isActive }) =>
            `relative flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-medium ${
              isActive ? 'text-white' : 'text-[var(--sv-text-muted)]'
            }`
          }
        >
          <Inbox className="h-4 w-4" />
          <span>Inbox</span>
          {inboxCount > 0 && (
            <span className="absolute right-1.5 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
              {inboxCount > 99 ? '99+' : inboxCount}
            </span>
          )}
        </NavLink>

        <button
          type="button"
          onClick={onOpenQuickSave}
          aria-label="Quick Save"
          className="-mt-5 flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-xl ring-2 ring-white/25"
          style={{ background: 'var(--sv-cta-gradient)' }}
        >
          <Zap className="h-5 w-5" />
        </button>

        <NavLink
          to="/search"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-medium ${
              isActive ? 'text-white' : 'text-[var(--sv-text-muted)]'
            }`
          }
        >
          <Search className="h-4 w-4" />
          <span>Search</span>
        </NavLink>

        <NavLink
          to="/subjects"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-medium ${
              isActive || location.pathname.startsWith('/subjects/')
                ? 'text-white'
                : 'text-[var(--sv-text-muted)]'
            }`
          }
        >
          <BookMarked className="h-4 w-4" />
          <span>Subjects</span>
        </NavLink>
      </nav>
      </div>
    </>
  );
}
