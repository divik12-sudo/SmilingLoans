import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useLogout } from '../../lib/hooks';

const NAV = {
  customer: [
    { href: '/dashboard/customer',              icon: '🏠', label: 'My Case' },
    { href: '/dashboard/customer?tab=documents', icon: '📄', label: 'Documents' },
    { href: '/dashboard/customer?tab=offers',    icon: '🏦', label: 'Bank Offers' },
    { href: '/dashboard/customer?tab=history',   icon: '🔔', label: 'Updates' },
  ],
  employee: [
    { href: '/dashboard/employee',              icon: '📋', label: 'My Leads' },
    { href: '/dashboard/employee?tab=calling',  icon: '📞', label: 'Calling List' },
    { href: '/dashboard/employee?tab=followup', icon: '🔁', label: 'Follow-ups' },
  ],
  docboy: [
    { href: '/dashboard/docboy',                icon: '📦', label: 'Pickups' },
    { href: '/dashboard/docboy?tab=completed',  icon: '✅', label: 'Completed' },
  ],
  coadmin: [
    { href: '/dashboard/coadmin',               icon: '🔥', label: 'Hot Leads' },
    { href: '/dashboard/coadmin?tab=offers',    icon: '🏦', label: 'Bank Offers' },
    { href: '/dashboard/coadmin?tab=analytics', icon: '📊', label: 'Analytics' },
    { href: '/dashboard/coadmin?tab=docboys',   icon: '🚴', label: 'Doc Boys' },
  ],
  admin: [
    { href: '/dashboard/admin',                 icon: '📊', label: 'Overview' },
    { href: '/dashboard/admin?tab=cases',       icon: '📁', label: 'All Cases' },
    { href: '/dashboard/admin?tab=employees',   icon: '👥', label: 'Employees' },
    { href: '/dashboard/admin?tab=docboys',     icon: '🚴', label: 'Doc Boys' },
    { href: '/dashboard/admin?tab=coadmins',    icon: '🛡️',  label: 'Co-Admins' },
    { href: '/dashboard/admin?tab=sessions',    icon: '🔐', label: 'Live Sessions' },
    { href: '/dashboard/admin?tab=cms',         icon: '✏️',  label: 'Website CMS' },
    { href: '/dashboard/admin?tab=config',      icon: '⚙️',  label: 'API Keys & Config' },
    { href: '/dashboard/admin?tab=audit',       icon: '📜', label: 'Audit Log' },
    { href: '/dashboard/admin?tab=analytics',   icon: '📈', label: 'Analytics' },
  ],
};

const ROLE_LABELS = {
  customer: 'Customer Portal',
  employee: 'Advisor Dashboard',
  docboy:   'Doc Boy Dashboard',
  coadmin:  'Co-Admin Dashboard',
  admin:    'Admin Dashboard',
};

const ROLE_COLORS = {
  customer: 'bg-blue-600',
  employee: 'bg-indigo-600',
  docboy:   'bg-teal-600',
  coadmin:  'bg-purple-600',
  admin:    'bg-gray-900',
};

export default function DashboardLayout({ session, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const router = useRouter();
  const logout = useLogout();
  const role = session?.role || 'customer';
  const links = NAV[role] || [];
  const currentTab = router.query.tab || '';

  return (
    <div className="min-h-screen flex bg-gray-50">
      {/* ── Sidebar ─────────────────────────────────────────── */}
      <aside className={`
        fixed inset-y-0 left-0 z-40 flex flex-col w-64 bg-white border-r border-gray-200
        transition-transform duration-200 lg:translate-x-0 lg:static lg:flex
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        {/* Brand */}
        <div className={`flex items-center gap-3 px-5 py-4 ${ROLE_COLORS[role]}`}>
          <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center text-white font-bold text-sm">SL</div>
          <div>
            <div className="text-white font-bold text-sm">SmilingLoans</div>
            <div className="text-white/70 text-xs">{ROLE_LABELS[role]}</div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="ml-auto lg:hidden text-white/70">✕</button>
        </div>

        {/* User Info */}
        <div className="px-5 py-3 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-sm">
              {(session?.name || 'U')[0].toUpperCase()}
            </div>
            <div>
              <div className="text-sm font-semibold text-gray-900 truncate max-w-[140px]">{session?.name || 'Loading...'}</div>
              <div className="text-xs text-gray-400">{session?.phone}</div>
            </div>
          </div>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {links.map((link) => {
            const isActive = router.asPath === link.href || (currentTab && link.href.includes(`tab=${currentTab}`));
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`sidebar-link ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <span>{link.icon}</span>
                <span>{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Logout */}
        <div className="px-3 pb-4">
          <button onClick={logout} className="sidebar-link w-full text-red-500 hover:bg-red-50 hover:text-red-600">
            <span>🚪</span><span>Logout</span>
          </button>
        </div>
      </aside>

      {/* ── Overlay (mobile) ─────────────────────────────────── */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/30 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* ── Main Content ─────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="bg-white border-b border-gray-200 px-4 py-3 flex items-center gap-3 sticky top-0 z-20">
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-gray-500 hover:text-gray-700">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <h1 className="text-base font-semibold text-gray-900 truncate">{ROLE_LABELS[role]}</h1>
          <div className="ml-auto text-xs text-gray-400 hidden sm:block">
            {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
