import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  CalendarDays,
  ChevronDown,
  Clock,
  CreditCard,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Pill,
  Search,
  ShieldCheck,
  Stethoscope,
  Sun,
  UserCircle,
  Users,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { apiRequest } from '@/lib/api';
import { MediCareLogo } from '@/components/shared/Common';
import { Badge, Button } from '@/components/ui/primitives';
import { cn, getInitials } from '@/lib/utils';
import type { Role } from '@/types/hms';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
}

export function DashboardShell() {
  const { user, logout, primaryRole, dashboardPath } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);

  const roleNav: NavItem[] = [
    { to: dashboardPath, label: 'Dashboard', icon: LayoutDashboard, roles: ['ADMIN', 'DOCTOR', 'PATIENT', 'RECEPTIONIST', 'BILLING_STAFF'] },
    { to: '/app/appointments', label: 'Appointments', icon: CalendarDays, roles: ['ADMIN', 'DOCTOR', 'PATIENT', 'RECEPTIONIST'] },
    { to: '/app/patients', label: 'Patients', icon: Users, roles: ['ADMIN', 'DOCTOR', 'RECEPTIONIST', 'BILLING_STAFF'] },
    { to: '/app/doctors', label: 'Doctors', icon: Stethoscope, roles: ['ADMIN', 'RECEPTIONIST', 'PATIENT'] },
    { to: '/app/departments', label: 'Departments', icon: Building2, roles: ['ADMIN'] },
    { to: '/app/availability', label: 'Availability', icon: Clock, roles: ['DOCTOR', 'ADMIN'] },
    { to: '/app/medical-records', label: 'Medical Records', icon: FileText, roles: ['ADMIN', 'DOCTOR', 'PATIENT'] },
    { to: '/app/prescriptions', label: 'Prescriptions', icon: Pill, roles: ['ADMIN', 'DOCTOR', 'PATIENT'] },
    { to: '/app/billing', label: 'Billing & Payments', icon: CreditCard, roles: ['ADMIN', 'BILLING_STAFF', 'PATIENT'] },
    { to: '/app/history', label: 'Medical History', icon: History, roles: ['PATIENT', 'DOCTOR', 'ADMIN'] },
    { to: '/app/notifications', label: 'Notifications', icon: Bell, roles: ['ADMIN', 'DOCTOR', 'PATIENT', 'RECEPTIONIST', 'BILLING_STAFF'] },
    { to: '/app/admin-system', label: 'Users & Audit', icon: ShieldCheck, roles: ['ADMIN'] },
    { to: '/app/profile', label: 'My Profile', icon: UserCircle, roles: ['ADMIN', 'DOCTOR', 'PATIENT', 'RECEPTIONIST', 'BILLING_STAFF'] },
  ];

  const allowedNav = roleNav.filter((item) => user && item.roles.some((r) => user.roles.includes(r)));

  useEffect(() => {
    if (!user) return;
    apiRequest<{ data: Array<{ isRead: boolean }> }>(`/api/notifications/${user.id}`)
      .then((res) => setUnreadCount((res.data || []).filter((n) => !n.isRead).length))
      .catch(() => {});
  }, [user]);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    if (user?.roles.includes('PATIENT')) {
      navigate(`/doctors?search=${encodeURIComponent(q)}`);
    } else {
      navigate(`/app/patients?search=${encodeURIComponent(q)}`);
    }
  };

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col border-r bg-card shrink-0 transition-all duration-200 sticky top-0 h-screen',
          collapsed ? 'w-[76px]' : 'w-64'
        )}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b">
          <Link to="/" className="overflow-hidden">
            <MediCareLogo compact={collapsed} />
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {allowedNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  collapsed && 'justify-center px-2'
                )
              }
              title={collapsed ? item.label : undefined}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
              {!collapsed && item.to === '/app/notifications' && unreadCount > 0 && (
                <span className="ml-auto rounded-full bg-teal-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t space-y-2">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-center"
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <><PanelLeftClose className="h-4 w-4" /> Collapse</>}
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 flex w-72 flex-col bg-card border-r h-full shadow-xl">
            <div className="h-16 flex items-center justify-between px-4 border-b">
              <Link to="/" onClick={() => setMobileOpen(false)}><MediCareLogo /></Link>
              <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-lg hover:bg-muted">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {allowedNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                      isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    )
                  }
                >
                  <item.icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 border-b glass-surface px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)}>
              <Menu className="h-5 w-5" />
            </Button>
            <form onSubmit={handleGlobalSearch} className="relative hidden sm:block w-full max-w-md">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search patients, doctors, or records..."
                className="w-full h-9 rounded-xl border border-input bg-muted/40 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </form>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="info" className="hidden sm:inline-flex">
              {(primaryRole || '').replace(/_/g, ' ')}
            </Badge>

            <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle dark mode">
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="relative"
              onClick={() => navigate('/app/notifications')}
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-teal-500" />
              )}
            </Button>

            <div className="relative">
              <button
                onClick={() => setProfileOpen(!profileOpen)}
                className="flex items-center gap-2 rounded-xl border bg-card px-2.5 py-1.5 hover:bg-muted/60 transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-teal-500 text-xs font-bold text-white">
                  {getInitials(user?.fullName)}
                </div>
                <span className="hidden md:inline text-xs font-semibold max-w-[130px] truncate">{user?.fullName}</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>

              {profileOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setProfileOpen(false)} />
                  <div className="absolute right-0 mt-2 w-56 z-20 rounded-2xl border bg-card p-1.5 shadow-xl">
                    <div className="px-3 py-2 border-b mb-1">
                      <p className="text-xs font-bold truncate">{user?.fullName}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{user?.email}</p>
                    </div>
                    <button
                      onClick={() => { setProfileOpen(false); navigate('/app/profile'); }}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-muted text-left"
                    >
                      <UserCircle className="h-4 w-4" /> My Profile
                    </button>
                    <button
                      onClick={() => { setProfileOpen(false); navigate('/'); }}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-muted text-left"
                    >
                      <LayoutDashboard className="h-4 w-4" /> Public Hospital Site
                    </button>
                    <button
                      onClick={async () => {
                        setProfileOpen(false);
                        await logout();
                        navigate('/login');
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 text-left"
                    >
                      <LogOut className="h-4 w-4" /> Logout
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
