import { NavLink } from 'react-router-dom';
import { BarChart3, Bell, Home, User } from 'lucide-react';
import { useJumlahBelumDibaca } from '../data/hooks';

const ITEMS = [
  { to: '/', label: 'Beranda', Icon: Home, end: true },
  { to: '/laporan', label: 'Laporan', Icon: BarChart3 },
  { to: '/notifikasi', label: 'Notifikasi', Icon: Bell, badge: true },
  { to: '/profil', label: 'Profil', Icon: User },
];

export function BottomNav() {
  const unread = useJumlahBelumDibaca() ?? 0;
  return (
    <nav
      className="fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 rounded-t-[26px] border-t border-line bg-white/95 pb-safe shadow-[0_-6px_24px_rgba(20,60,140,0.10)] backdrop-blur md:max-w-[520px]"
      aria-label="Navigasi utama"
    >
      <ul className="grid grid-cols-4">
        {ITEMS.map(({ to, label, Icon, end, badge }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `relative flex min-h-[68px] flex-col items-center justify-center gap-0.5 text-[13px] font-semibold transition ${isActive ? 'text-primary-600' : 'text-ink-400'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="relative">
                    <Icon className="size-[26px]" fill={isActive ? 'currentColor' : 'none'} strokeWidth={isActive ? 1.6 : 2} />
                    {badge && unread > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-white bg-danger-600 px-1 text-[10px] font-bold text-white">
                        {unread > 99 ? '99+' : unread}
                      </span>
                    )}
                  </span>
                  {label}
                  {isActive && <span className="absolute bottom-1.5 h-1 w-12 rounded-full bg-primary-600" />}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
