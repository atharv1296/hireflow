import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ArrowRight, Lock, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { COMPANY } from '../../config/company';

const LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/about', label: 'About Us' },
  { to: '/services', label: 'Services' },
  { to: '/careers', label: 'Careers' },
  { to: '/contact', label: 'Contact Us' },
];

export default function Navbar({ portalLabel = '' }) {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5 focus:outline-none">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0A192F] text-sm font-bold text-white shadow-sm ring-1 ring-blue-500/30">
            HF
          </div>
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-[#0A192F]">{COMPANY.name}</span>
            {portalLabel && (
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-600">
                {portalLabel}
              </span>
            )}
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1">
          {LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                  isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-2.5">
          <Link
            to="/employee"
            className="rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
          >
            Employee Portal
          </Link>
          <Link
            to={user ? '/employee/dashboard' : '/employee/login'}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#132B4D] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          >
            <Lock className="h-3.5 w-3.5 text-blue-300" />
            {user ? 'Open ATS Workspace' : 'Employee Login'}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Mobile Hamburger */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
            {LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2.5 text-sm font-medium ${
                    isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="pt-3 mt-2 border-t border-slate-100 flex flex-col gap-2">
              <Link
                to="/employee"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-center text-sm font-medium text-slate-700"
              >
                Employee Portal
              </Link>
              <Link
                to={user ? '/employee/dashboard' : '/employee/login'}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg bg-[#0A192F] px-3 py-2.5 text-center text-sm font-semibold text-white"
              >
                {user ? 'Open ATS Workspace' : 'Employee Login'}
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
