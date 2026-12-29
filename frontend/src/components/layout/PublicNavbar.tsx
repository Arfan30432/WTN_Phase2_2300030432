import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, Moon, PhoneCall, Sun, X, LayoutDashboard, LogOut, MapPin } from 'lucide-react';
import { MediCareLogo } from '@/components/shared/Common';
import { Button } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { cn } from '@/lib/utils';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/departments', label: 'Specialities' },
  { to: '/doctors', label: 'Doctors' },
  { to: '/services', label: 'Facilities' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

export function PublicNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, dashboardPath, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-40 border-b glass-surface">
      {/* Grounded clinical utility bar — real hospital style */}
      <div className="bg-[#0F2942] text-slate-200 text-[11px] py-2 px-4">
        <div className="container flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-medium text-white">
              <PhoneCall className="h-3.5 w-3.5 text-teal-400" />
              Casualty & Ambulance: <strong className="tracking-wide">108 / 112</strong>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-slate-300">
              <MapPin className="h-3.5 w-3.5 text-teal-400" />
              Indiranagar, Bengaluru · 24×7 Open
            </span>
          </div>
          <div className="hidden md:flex items-center gap-4 text-slate-300">
            <span>ABDM Ready (Demo)</span>
            <span className="text-slate-600">|</span>
            <span>OPD Helpline: <strong className="text-white">+91 80 4567 8000</strong></span>
          </div>
        </div>
      </div>

      <div className="container flex h-[68px] items-center justify-between gap-4">
        <Link to="/" className="shrink-0">
          <MediCareLogo />
        </Link>

        <nav className="hidden lg:flex items-center gap-0.5">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/'}
              className={({ isActive }) =>
                cn(
                  'relative px-3.5 py-2 text-sm font-medium transition-colors rounded-lg',
                  isActive
                    ? 'text-[#0F2942] dark:text-teal-300 font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {link.label}
                  {isActive && (
                    <span className="absolute left-3.5 right-3.5 -bottom-[17px] h-[2.5px] rounded-full bg-teal-600 dark:bg-teal-400" />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          {user ? (
            <>
              <Button variant="outline" size="sm" onClick={() => navigate(dashboardPath)}>
                <LayoutDashboard className="h-4 w-4" /> Portal
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
              >
                <LogOut className="h-4 w-4" /> Sign out
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={() => navigate('/login')}>
                Patient / Staff Login
              </Button>
              <Button variant="teal" size="sm" onClick={() => navigate('/doctors')}>
                Book Appointment
              </Button>
            </>
          )}
        </div>

        <div className="flex md:hidden items-center gap-1">
          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Toggle menu">
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t bg-card px-4 py-4 space-y-1.5">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn('block rounded-lg px-3 py-2.5 text-sm font-medium', isActive ? 'bg-accent text-accent-foreground font-semibold' : 'hover:bg-muted')
              }
            >
              {link.label}
            </NavLink>
          ))}
          <div className="pt-3 mt-2 border-t flex flex-col gap-2">
            {user ? (
              <Button onClick={() => { setMobileOpen(false); navigate(dashboardPath); }}>Open Portal</Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => { setMobileOpen(false); navigate('/login'); }}>Patient / Staff Login</Button>
                <Button variant="teal" onClick={() => { setMobileOpen(false); navigate('/doctors'); }}>Book Appointment</Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
