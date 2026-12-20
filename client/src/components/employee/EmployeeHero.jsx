import { ArrowRight, CalendarCheck, Kanban, Lock, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABELS } from '../../utils/formatters';
import Button from '../common/Button';

const ROLE_ACCESS = [
  {
    icon: ShieldCheck,
    role: 'Admin',
    summary: 'System administration, user provisioning, job approvals, analytics, and audit logs.',
  },
  {
    icon: Users,
    role: 'HR Team',
    summary: 'Full recruitment lifecycle, candidate pipelines, scheduling, offers, and contact enquiries.',
  },
  {
    icon: Kanban,
    role: 'Hiring Manager',
    summary: 'Requisition requests, candidate profile reviews, interview progress, and hiring input.',
  },
  {
    icon: CalendarCheck,
    role: 'Interviewer',
    summary: 'Assigned interview schedules, preparation context, and structured feedback submission.',
  },
];

export default function EmployeeHero() {
  const { user } = useAuth();

  return (
    <div className="flex-1">
      <section className="relative overflow-hidden bg-gradient-to-br from-[#061224] via-[#0A192F] to-[#112A4C] text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(148, 163, 184, 0.45) 1px, transparent 0)',
            backgroundSize: '26px 26px',
          }}
        />

        <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-5 animate-fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/15 px-3.5 py-1 text-xs font-semibold text-blue-200">
                <Lock className="h-3.5 w-3.5 text-blue-300" />
                HireFlow Internal Workforce & ATS Portal
              </span>

              <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl leading-[1.15]">
                Your Workplace, Connected.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-300">
                Access your recruitment workspace, manage hiring activities, review candidates, and
                collaborate securely with your team through the HireFlow employee portal.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {user ? (
                  <Button to="/employee/dashboard" variant="primary" size="lg">
                    Open {ROLE_LABELS[user.role] || 'Employee'} Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button to="/employee/login" variant="primary" size="lg">
                    Employee Login
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                )}
                <Button to="/careers" variant="outlineWhite" size="lg">
                  View Public Careers
                </Button>
              </div>
            </div>

            <div className="lg:col-span-5 animate-fade-up">
              <div className="rounded-2xl border border-white/15 bg-white/5 p-6 backdrop-blur-md shadow-2xl space-y-4">
                <div className="flex items-center gap-2.5 border-b border-white/10 pb-3">
                  <UserCheck className="h-5 w-5 text-blue-300" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-blue-200">
                    Security & Access Governance
                  </span>
                </div>

                <ul className="space-y-3 text-xs leading-relaxed text-slate-300">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
                    <span>
                      Strictly restricted to authorized internal employees with active company credentials.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
                    <span>
                      Public self-registration is disabled; accounts are created and managed by Admin or
                      HR.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
                    <span>
                      After sign-in, permissions and dashboards adapt automatically to your assigned role.
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
        <div className="mb-8">
          <h2 className="text-xl font-bold text-[#0A192F]">Role-Scoped Workspaces</h2>
          <p className="mt-1 text-sm text-slate-600">
            Every internal route is protected by JWT authentication and backend role enforcement.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ROLE_ACCESS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.role} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="mt-3.5 text-sm font-bold text-[#0A192F]">{item.role}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.summary}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
