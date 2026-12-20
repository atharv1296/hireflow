import { Outlet } from 'react-router-dom';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';

export default function CareersLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar portalLabel="Careers Portal" />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
