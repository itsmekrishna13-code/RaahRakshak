import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Camera,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  ScanSearch,
  Search,
  Settings,
  User,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { apiClient } from '../../api/client';
import { useApp } from '../../context/AppContext';
import type { InspectionRecord } from '../../types/api';
import { formatRelativeTime } from '../../utils/format';
import { SeverityBadge } from '../ui/SeverityBadge';
import { ToastContainer } from '../ui/ToastContainer';

const NAV_ITEMS = [
  { to: '/', label: 'Command Dashboard', icon: LayoutDashboard, end: true },
  { to: '/studio', label: 'AI Detection Studio', icon: ScanSearch },
  { to: '/live', label: 'Live Investigation', icon: Camera },
  { to: '/360', label: '360° Road View', icon: Compass },
  { to: '/map', label: 'Infrastructure Map', icon: MapIcon },
  { to: '/analytics', label: 'Analytics & Insights', icon: BarChart3 },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/help', label: 'Help & Documentation', icon: HelpCircle },
];

export const AppShell: React.FC = () => {
  const {
    operator,
    logoutOperator,
    backendOnline,
    checkingHealth,
    latencyMs,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    pushToast,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<InspectionRecord[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileNavOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
        setSearchOpen(false);
        setMobileNavOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || !backendOnline) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await apiClient.getInspections({ search: q, page_size: 5 }, controller.signal);
        setSearchResults(res.items);
        setSearchOpen(true);
      } catch {
        // ignore abort/errors
      } finally {
        setSearching(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, backendOnline]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearchOpen(false);
    navigate(`/reports?search=${encodeURIComponent(q)}`);
  };

  return (
    <div className="flex min-h-screen bg-[#F7F7F5] text-[#111111]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Mobile backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/35 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Persistent Editorial Sidebar */}
      <aside
        aria-label="Primary Navigation"
        className={`no-print fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[#E4E4E0] bg-white transition-[width,transform] duration-250 ease-out lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'w-[78px]' : 'w-72'}`}
      >
        {/* Brand Header (Top-Left Corner) */}
        <div className="flex h-20 items-center justify-between border-b border-[#E4E4E0] px-4">
          <Link to="/" className="flex items-center gap-3.5 overflow-hidden">
            <img
              src="/logo-raahrakshak.jpeg"
              alt="RAAHRAKSHAK logo"
              className="h-12 w-12 shrink-0 rounded-xl border border-[#E4E4E0] bg-white object-cover shadow-xs"
            />
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-heading truncate text-xl font-bold tracking-tight text-[#111111]">
                  RAAHRAKSHAK
                </div>
                <div className="truncate font-mono text-[11px] font-medium tracking-wide text-[#5C5F66]">
                  DETECT · MONITOR · PROTECT
                </div>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-[#5C5F66] hover:bg-[#F7F7F5] hover:text-[#111111] lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `group flex items-center gap-3.5 rounded-xl px-3.5 py-3 text-[15px] font-semibold transition-colors duration-150 ${
                    isActive
                      ? 'bg-[#E4FF97] text-[#111111] font-bold'
                      : 'text-[#4B4E54] hover:bg-[#F7F7F5] hover:text-[#111111]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`h-5 w-5 shrink-0 transition-colors ${
                        isActive ? 'text-[#111111]' : 'text-[#5C5F66] group-hover:text-[#111111]'
                      }`}
                      aria-hidden="true"
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Sidebar Footer (Left Bottom Corner): Log Out + Collapse Toggle */}
        <div className="space-y-2 border-t border-[#E4E4E0] p-3.5">
          <button
            type="button"
            data-testid="sidebar-logout-btn"
            title={collapsed ? 'Log Out' : undefined}
            aria-label="Log Out"
            onClick={() => {
              logoutOperator();
              pushToast({ title: 'Signed out', variant: 'info' });
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#FECAD0] bg-[#FFF1F3] py-2.5 text-sm font-semibold text-[#C01F32] transition-colors hover:bg-[#FFE4E8]"
          >
            <LogOut className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Log Out</span>}
          </button>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            className="hidden w-full items-center justify-center gap-2 rounded-xl border border-[#E4E4E0] bg-[#FAFAF8] py-2.5 text-sm font-medium text-[#5C5F66] transition-colors hover:border-[#111111] hover:text-[#111111] lg:flex"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="no-print sticky top-0 z-30 flex h-20 items-center justify-between gap-3 border-b border-[#E4E4E0] bg-white/95 px-4 backdrop-blur-sm sm:px-7">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-2 text-[#111111] hover:border-[#111111] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            {/* Global Search */}
            <div ref={searchRef} className="relative w-full max-w-md">
              <form onSubmit={handleSearchSubmit} role="search" aria-label="Global inspection search">
                <label htmlFor="global-search" className="sr-only">
                  Search inspections, corridors, or cities
                </label>
                <div className="relative flex items-center">
                  <Search
                    className="pointer-events-none absolute left-3 h-4 w-4 text-[#5C5F66]"
                    aria-hidden="true"
                  />
                  <input
                    id="global-search"
                    type="search"
                    value={searchQuery}
                    onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search ID, highway, city, or defect..."
                    className="h-10 w-full rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] pl-9 pr-3 text-sm font-medium text-[#111111] placeholder:text-[#5C5F66]/75 focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
              </form>

              {searchOpen && (searchResults.length > 0 || searching) && (
                <div className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-[#E4E4E0] bg-white p-1.5 shadow-xl">
                  {searching ? (
                    <div className="px-3 py-2.5 text-xs text-[#5C5F66]">Searching records...</div>
                  ) : (
                    <>
                      {searchResults.map((rec) => (
                        <button
                          key={rec.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            navigate(`/reports?highlight=${encodeURIComponent(rec.id)}`);
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-[#F7F7F5]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-[#111111]">
                                {rec.id}
                              </span>
                              <span className="truncate text-xs font-medium text-[#111111]">
                                {rec.location_name}
                              </span>
                            </div>
                            <p className="truncate text-[11px] text-[#5C5F66]">
                              {rec.primary_category} · {rec.city}
                            </p>
                          </div>
                          <SeverityBadge severity={rec.severity} />
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(`/reports?search=${encodeURIComponent(searchQuery.trim())}`);
                        }}
                        className="mt-1 w-full rounded-lg border-t border-[#E4E4E0] px-3 py-2 text-center text-xs font-semibold text-[#0D99FF] hover:bg-[#F7F7F5]"
                      >
                        View all results in Reports
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Status + Notifications + Profile */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Backend Connectivity Pill */}
            <Link
              to="/settings"
              title="View backend connectivity diagnostics"
              className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors ${
                checkingHealth
                  ? 'border-[#E4E4E0] bg-[#F7F7F5] text-[#5C5F66]'
                  : backendOnline
                    ? 'border-[#A6F4C5] bg-[#ECFDF3] text-[#0E7A4B]'
                    : 'border-[#FECAD0] bg-[#FFF1F3] text-[#C01F32]'
              }`}
            >
              {backendOnline ? (
                <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {checkingHealth ? 'Checking API' : backendOnline ? 'API Connected' : 'API Offline'}
              </span>
              {backendOnline && latencyMs !== null && (
                <span className="hidden font-mono text-[11px] opacity-80 md:inline">
                  {latencyMs}ms
                </span>
              )}
            </Link>

            {/* Notification Centre */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                aria-label={`Notifications (${unreadCount} unread)`}
                aria-expanded={notifOpen}
                className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] text-[#111111] transition-colors hover:border-[#111111]"
              >
                <Bell className="h-4.5 w-4.5" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C01F32] px-1 font-mono text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="region"
                  aria-label="Notification Centre"
                  className="absolute right-0 top-11 z-40 w-80 sm:w-96 rounded-xl border border-[#E4E4E0] bg-white shadow-xl"
                >
                  <div className="flex items-center justify-between border-b border-[#E4E4E0] px-4 py-3">
                    <span className="text-sm font-semibold text-[#111111]">
                      Alert Centre ({unreadCount} unread)
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsRead()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0D99FF] hover:underline"
                      >
                        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 divide-y divide-[#E4E4E0] overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-[#5C5F66]">
                        No notifications from backend.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`px-4 py-3 transition-colors ${
                            n.read ? 'opacity-65' : 'bg-[#FAFAF8]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <SeverityBadge severity={n.severity} />
                            <span className="font-mono text-[11px] text-[#5C5F66]">
                              {formatRelativeTime(n.created_at)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs font-semibold text-[#111111]">{n.title}</p>
                          <p className="mt-0.5 text-xs text-[#5C5F66]">{n.message}</p>
                          <div className="mt-2 flex items-center gap-3">
                            {n.inspection_id && (
                              <button
                                type="button"
                                onClick={() => {
                                  void markNotificationRead(n.id);
                                  setNotifOpen(false);
                                  navigate(
                                    `/reports?highlight=${encodeURIComponent(n.inspection_id!)}`
                                  );
                                }}
                                className="text-[11px] font-semibold text-[#0D99FF] hover:underline"
                              >
                                Inspect Record
                              </button>
                            )}
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() => void markNotificationRead(n.id)}
                                className="text-[11px] text-[#5C5F66] hover:text-[#111111]"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Menu */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                aria-label="Operator profile menu"
                aria-expanded={profileOpen}
                className="flex h-10 items-center gap-2.5 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 text-left transition-colors hover:border-[#111111]"
              >
                <div className="flex h-6.5 w-6.5 items-center justify-center rounded-md bg-[#111111] text-[#E4FF97]">
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                <div className="hidden md:block">
                  <div className="text-sm font-semibold leading-none text-[#111111]">
                    {operator?.name ?? 'Command Ops'}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] leading-none text-[#5C5F66]">
                    NHAI-ZONE-01
                  </div>
                </div>
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-11 z-40 w-56 rounded-xl border border-[#E4E4E0] bg-white p-1.5 shadow-xl"
                >
                  <div className="border-b border-[#E4E4E0] px-3 py-2">
                    <p className="truncate text-xs font-semibold text-[#111111]">
                      {operator?.name ?? 'Infrastructure Command'}
                    </p>
                    <p className="truncate font-mono text-[11px] text-[#5C5F66]">
                      {operator?.email ?? 'Lead Inspector'}
                    </p>
                  </div>
                  <Link
                    to="/studio"
                    role="menuitem"
                    className="mt-1 flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#111111] hover:bg-[#F7F7F5]"
                  >
                    <ScanSearch className="h-3.5 w-3.5 text-[#0D99FF]" aria-hidden="true" />
                    New AI Inspection
                  </Link>
                  <Link
                    to="/settings"
                    role="menuitem"
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#111111] hover:bg-[#F7F7F5]"
                  >
                    <Settings className="h-3.5 w-3.5 text-[#5C5F66]" aria-hidden="true" />
                    System Settings
                  </Link>
                  <Link
                    to="/help"
                    role="menuitem"
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#111111] hover:bg-[#F7F7F5]"
                  >
                    <HelpCircle className="h-3.5 w-3.5 text-[#5C5F66]" aria-hidden="true" />
                    Help & API Docs
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileOpen(false);
                      logoutOperator();
                      pushToast({ title: 'Signed out', variant: 'info' });
                    }}
                    className="mt-1 flex w-full items-center gap-2.5 rounded-lg border-t border-[#E4E4E0] px-3 py-2 text-left text-xs font-medium text-[#C01F32] hover:bg-[#FFF1F3]"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main id="main-content" className="flex-1 p-5 sm:p-7">
          <div key={location.pathname} className="animate-page-enter mx-auto max-w-[1520px]">
            <Outlet />
          </div>
        </main>
      </div>

      <ToastContainer />
    </div>
  );
};
