import { Link, Outlet } from 'react-router-dom';
import { ArrowLeft, Briefcase, ShieldCheck } from 'lucide-react';
import { COMPANY } from '../config/company';

export default function EmployeeLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/employee" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0A192F] text-sm font-bold text-white shadow-sm">
              HF
            </div>
            <div>
              <span className="block text-sm font-bold tracking-tight text-[#0A192F]">{COMPANY.name}</span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-600">
                Employee Portal
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3 text-xs font-medium">
            <Link to="/" className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900">
              <ArrowLeft className="h-3.5 w-3.5" />
              Company Website
            </Link>
            <Link to="/careers" className="hidden sm:inline-flex items-center gap-1 text-slate-600 hover:text-slate-900">
              <Briefcase className="h-3.5 w-3.5" />
              Careers
            </Link>
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-100 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Authorized Staff
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-6xl px-4 flex flex-wrap items-center justify-between gap-2">
          <span>© {new Date().getFullYear()} {COMPANY.name}. Internal Employee Access.</span>
          <div className="flex gap-4">
            <Link to="/privacy" className="hover:text-slate-800">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-slate-800">
              Terms and Conditions
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
