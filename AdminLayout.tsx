import { NavLink, Outlet } from 'react-router-dom';
import { FileText, History, Landmark, Mail, ScrollText, Settings2, Users } from 'lucide-react';
import { PageHeader } from '../../components/Layout';

const TABS = [
  { to: '/verwaltung/benutzer', label: 'Benutzer', icon: Users },
  { to: '/verwaltung/empfaenger', label: 'E-Mail-Empfänger', icon: Mail },
  { to: '/verwaltung/einstellungen', label: 'Einstellungen', icon: Settings2 },
  { to: '/verwaltung/versandprotokoll', label: 'Versandprotokoll', icon: ScrollText },
  { to: '/verwaltung/verlauf', label: 'Änderungsverlauf', icon: History },
  { to: '/verwaltung/zweitwohnungssteuer', label: 'Zweitwohnungssteuer', icon: Landmark },
  { to: '/verwaltung/dokumente', label: 'Dokumente', icon: FileText },
];

export function AdminLayout() {
  return (
    <div>
      <PageHeader eyebrow="Administrator" title="Verwaltung" />
      <nav className="scroll-thin glass mb-5 flex gap-1 overflow-x-auto rounded-full p-1.5" aria-label="Verwaltung">
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            className={({ isActive }) =>
              `flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${isActive ? 'bg-white text-night-900 shadow' : 'text-ice-100 hover:bg-white/10'}`
            }
          >
            <t.icon className="h-4 w-4" /> {t.label}
          </NavLink>
        ))}
      </nav>
      <div className="animate-fade-in">
        <Outlet />
      </div>
    </div>
  );
}
