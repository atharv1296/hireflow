import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import { COMPANY } from '../../config/company';

export default function Footer() {
  return (
    <footer className="bg-[#0A192F] text-slate-300 border-t border-slate-800">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-sm font-bold text-white">
                HF
              </div>
              <span className="text-lg font-bold tracking-tight text-white">{COMPANY.name}</span>
            </Link>
            <p className="text-xs leading-relaxed text-slate-400">{COMPANY.shortDescription}</p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">Company</h3>
            <ul className="mt-4 space-y-2.5 text-xs">
              <li>
                <Link to="/" className="hover:text-white transition">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-white transition">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/services" className="hover:text-white transition">
                  Services
                </Link>
              </li>
              <li>
                <Link to="/careers" className="hover:text-white transition">
                  Careers Portal
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-white transition">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">Services & Portals</h3>
            <ul className="mt-4 space-y-2.5 text-xs">
              {COMPANY.services.slice(0, 4).map((service) => (
                <li key={service.id}>
                  <Link to={`/services#${service.id}`} className="hover:text-white transition">
                    {service.title}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/employee" className="text-blue-300 hover:text-white transition">
                  Employee Portal
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">Contact</h3>
            <ul className="mt-4 space-y-3 text-xs text-slate-400">
              <li className="flex items-start gap-2">
                <Mail className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
                <span>{COMPANY.contact.supportEmail}</span>
              </li>
              <li className="flex items-start gap-2">
                <Phone className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
                <span>{COMPANY.contact.phone}</span>
              </li>
              <li className="flex items-start gap-2">
                <MapPin className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
                <span>{COMPANY.contact.address}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-6 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} {COMPANY.name}. All rights reserved.</p>
          <div className="flex items-center gap-5">
            <Link to="/privacy" className="hover:text-white transition">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-white transition">
              Terms and Conditions
            </Link>
            <Link to="/employee/login" className="hover:text-white transition">
              Employee Login
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
