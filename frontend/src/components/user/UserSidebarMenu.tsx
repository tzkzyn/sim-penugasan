import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  UploadCloud,
  Archive,
  CalendarDays,
  CalendarPlus,
  type LucideIcon,
} from 'lucide-react';

interface UserMenuLink {
  to: string;
  label: string;
  icon: LucideIcon;
}

const MAIN_LINKS: UserMenuLink[] = [
  { to: '/user/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/user/arsip', label: 'Arsip Surat & Laporan', icon: Archive },
  { to: '/user/upload-surat', label: 'Upload Laporan', icon: UploadCloud },
];

const KEHADIRAN_LINKS: UserMenuLink[] = [
  { to: '/user/absensi/kehadiran', label: 'Absensi Kehadiran', icon: CalendarDays },
  { to: '/user/absensi/cuti', label: 'Izin & Cuti', icon: CalendarPlus },
];

interface UserSidebarMenuProps {
  onNavigate?: () => void;
}

export const UserSidebarMenu = ({ onNavigate }: UserSidebarMenuProps) => {
  const renderLink = ({ to, label, icon: Icon }: UserMenuLink) => (
    <NavLink
      key={to}
      to={to}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm transition-all ${
          isActive
            ? 'bg-white/15 text-white font-semibold shadow-xs'
            : 'text-indigo-200/75 hover:bg-white/10 hover:text-white'
        }`
      }
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span>{label}</span>
    </NavLink>
  );

  return (
    <>
      <p className="px-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-indigo-300/60">
        Menu Utama
      </p>
      <div className="space-y-1">{MAIN_LINKS.map(renderLink)}</div>

      <p className="px-4 pt-5 pb-1 text-[10px] font-bold uppercase tracking-wider text-indigo-300/60">
        Kehadiran
      </p>
      <div className="space-y-1">{KEHADIRAN_LINKS.map(renderLink)}</div>
    </>
  );
};
