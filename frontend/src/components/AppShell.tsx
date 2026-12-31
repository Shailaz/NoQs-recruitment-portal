import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { roleHomePath, roleLabel, useAuth } from '../auth/AuthContext';
import { USE_MOCKS } from '../api/client';
import RoleChatbot from './RoleChatbot';
import GlobalSearch from './GlobalSearch';
import type { Role } from '../types/api';

type IconName =
  | 'grid'
  | 'briefcase'
  | 'file'
  | 'users'
  | 'video'
  | 'calendar'
  | 'chart'
  | 'clock'
  | 'user'
  | 'settings';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

const SIDEBAR_ITEMS: Record<Role, NavItem[]> = {
  CAN: [
    { to: '/candidate', label: 'My Applications', icon: 'file', end: true },
    { to: '/jobs', label: 'Browse Jobs', icon: 'briefcase' },
    { to: '/candidate/interviews', label: 'Interviews', icon: 'video' },
    { to: '/candidate/calendar', label: 'Calendar', icon: 'calendar' },
    { to: '/candidate/profile', label: 'Profile', icon: 'user' },
  ],
  HR: [
    { to: '/hr', label: 'Overview', icon: 'grid', end: true },
    { to: '/hr/jobs', label: 'Job Openings', icon: 'briefcase' },
    { to: '/hr/applications', label: 'Applications', icon: 'file' },
    { to: '/hr/interviews', label: 'Interviews', icon: 'video' },
    { to: '/hr/calendar', label: 'Calendar', icon: 'calendar' },
    { to: '/hr/interviewers', label: 'Interviewers', icon: 'users' },
    { to: '/hr/analytics', label: 'Analytics', icon: 'chart' },
    { to: '/hr/settings', label: 'Settings', icon: 'settings' },
  ],
  INT: [
    { to: '/interviewer', label: 'Dashboard', icon: 'grid', end: true },
    { to: '/interviewer/candidates', label: 'Assigned Candidates', icon: 'users' },
    { to: '/interviewer/availability', label: 'My Availability', icon: 'clock' },
    { to: '/interviewer/calendar', label: 'Calendar', icon: 'calendar' },
    { to: '/interviewer/settings', label: 'Profile', icon: 'settings' },
  ],
};

const QUICK_TOP_LINKS: Record<Role, NavItem[]> = {
  CAN: [
    { to: '/jobs', label: 'Jobs', icon: 'briefcase' },
    { to: '/candidate/calendar', label: 'Calendar', icon: 'calendar' },
    { to: '/candidate/interviews', label: 'Interviews', icon: 'video' },
  ],
  HR: [
    { to: '/hr/applications', label: 'Applications', icon: 'file' },
    { to: '/hr/calendar', label: 'Calendar', icon: 'calendar' },
    { to: '/hr/analytics', label: 'Analytics', icon: 'chart' },
  ],
  INT: [
    { to: '/interviewer/candidates', label: 'Candidates', icon: 'users' },
    { to: '/interviewer/availability', label: 'Availability', icon: 'clock' },
    { to: '/interviewer/calendar', label: 'Calendar', icon: 'calendar' },
  ],
};

function NavIcon({ name }: { name: IconName }) {
  const props = {
    width: 17,
    height: 17,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: 'nav-icon',
    'aria-hidden': true as const,
  };
  switch (name) {
    case 'grid':
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'briefcase':
      return (
        <svg {...props}>
          <rect x="2" y="7" width="20" height="14" rx="2" />
          <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
        </svg>
      );
    case 'file':
      return (
        <svg {...props}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 13h8M8 17h5" />
        </svg>
      );
    case 'users':
      return (
        <svg {...props}>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'video':
      return (
        <svg {...props}>
          <rect x="2" y="5" width="14" height="14" rx="2" />
          <path d="m16 10 6-3v10l-6-3z" />
        </svg>
      );
    case 'calendar':
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
    case 'chart':
      return (
        <svg {...props}>
          <path d="M3 3v18h18" />
          <path d="M7 16v-5M12 16V8M17 16v-3" />
        </svg>
      );
    case 'clock':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case 'user':
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20a8 8 0 0 1 16 0" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
  }
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'U';
}

interface AppShellProps {
  children: ReactNode;
  showSidebar?: boolean;
}

export default function AppShell({ children, showSidebar = false }: AppShellProps) {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('hf_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [boxedLayout, setBoxedLayout] = useState<boolean>(() => {
    try {
      return localStorage.getItem('hf_layout_boxed') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const toggleSidebar = () => {
    if (window.innerWidth <= 920) {
      setMobileMenuOpen((prev) => !prev);
      return;
    }
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('hf_sidebar_collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const toggleLayoutWidth = () => {
    setBoxedLayout((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('hf_layout_boxed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = user ? SIDEBAR_ITEMS[user.role] : [];
  const topQuickLinks = user ? QUICK_TOP_LINKS[user.role] : [];
  const hasSidebar = Boolean(showSidebar && user);

  return (
    <div className={`app-frame${boxedLayout ? ' is-boxed' : ''}`}>
      <header className="topbar">
        <div className="topbar__inner">
          <div className="topbar__left">
            {hasSidebar && (
              <button
                type="button"
                className="hamburger-btn"
                onClick={toggleSidebar}
                aria-label="Toggle navigation menu"
                title="Toggle sidebar"
              >
                <span />
                <span />
                <span />
              </button>
            )}
            <Link to={user ? roleHomePath(user.role) : '/jobs'} className="brand">
              <img src="/noqs-logo.jpg" alt="NoQs Digital" className="brand__logo" />
              <div className="brand__copy">
                <span className="brand__name">NoQs HireFlow</span>
                <span className="brand__tag">AI Recruitment Suite</span>
              </div>
            </Link>
            {USE_MOCKS && <span className="env-pill">Demo Mode</span>}
          </div>

          <div className="topbar__search-wrap">
            <GlobalSearch />
          </div>

          <nav className="topbar__nav" aria-label="Main navigation">
            {isAuthenticated && user ? (
              <>
                <div className="topbar__pills">
                  {topQuickLinks.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) => `top-pill ${isActive ? 'is-active' : ''}`}
                    >
                      <NavIcon name={item.icon} />
                      <span>{item.label}</span>
                    </NavLink>
                  ))}
                </div>

                <button
                  type="button"
                  className="topbar-tool-btn"
                  onClick={toggleLayoutWidth}
                  title={boxedLayout ? 'Switch to full-width layout' : 'Switch to centered layout'}
                >
                  {boxedLayout ? 'Full Width' : 'Compact'}
                </button>

                <div className="user-pill">
                  <span className="user-avatar" aria-hidden="true">
                    {getInitials(user.name)}
                  </span>
                  <div className="user-pill__meta">
                    <span className="user-pill__name">{user.name}</span>
                    <span className="user-pill__role">{roleLabel(user.role)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn--topbar-signout btn--sm"
                  onClick={handleLogout}
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <NavLink
                  to="/jobs"
                  className={({ isActive }) => `top-pill ${isActive ? 'is-active' : ''}`}
                >
                  Jobs
                </NavLink>
                <NavLink
                  to="/login"
                  className={({ isActive }) => `top-pill ${isActive ? 'is-active' : ''}`}
                >
                  Sign in
                </NavLink>
                <Link to="/register" className="btn btn--gold btn--sm">
                  Create account
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <div
        className={
          hasSidebar
            ? `workspace-layout${sidebarCollapsed ? ' is-collapsed' : ''}${boxedLayout ? ' is-boxed' : ''}`
            : `page-container${boxedLayout ? ' is-boxed' : ''}`
        }
      >
        {hasSidebar && user && (
          <>
            <div
              className={`sidebar-backdrop${mobileMenuOpen ? ' is-open' : ''}`}
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside
              className={`sidebar${sidebarCollapsed ? ' is-collapsed' : ''}${mobileMenuOpen ? ' is-mobile-open' : ''}`}
              aria-label="Portal navigation"
            >
              <div className="sidebar__head">
                <div className="sidebar__role-badge">
                  <span className="sidebar__role-dot" />
                  <span className="sidebar__role-text">{roleLabel(user.role)} Portal</span>
                </div>
              </div>

              <nav className="sidebar__nav">
                {navItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={({ isActive }) => `sidebar__link ${isActive ? 'is-active' : ''}`}
                  >
                    <NavIcon name={item.icon} />
                    <span className="sidebar__link-text">{item.label}</span>
                  </NavLink>
                ))}
              </nav>

              <div className="sidebar__footer">
                <button
                  type="button"
                  className="sidebar__collapse-btn"
                  onClick={toggleSidebar}
                  title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                >
                  <span>{sidebarCollapsed ? '»' : '«'}</span>
                  <span className="sidebar__link-text">
                    {sidebarCollapsed ? '' : 'Collapse menu'}
                  </span>
                </button>
              </div>
            </aside>
          </>
        )}

        <main className="main-content">{children}</main>
      </div>

      <RoleChatbot />
    </div>
  );
}
