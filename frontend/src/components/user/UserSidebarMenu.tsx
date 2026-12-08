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
  isSidebarCollapsed?: boolean;
  onNavigate?: () => void;
}

export const UserSidebarMenu = ({
  isSidebarCollapsed = false,
  onNavigate,
}: UserSidebarMenuProps) => {
  const renderLink = ({ to, label, icon: Icon }: UserMenuLink) => (
    <NavLink
      key={to}
      to={to}
      onClick={onNavigate}
      title={isSidebarCollapsed ? label : undefined}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl border py-2.5 text-sm transition-all active:scale-[0.98] ${
          isSidebarCollapsed ? 'justify-center px-0' : 'px-4'
        } ${
          isActive
            ? 'border-[#5A81FA] bg-[#5A81FA] text-white font-semibold shadow-md shadow-[#5A81FA]/25'
            : 'border-transparent text-slate-600 hover:border-[#CDDEFF]/70 hover:bg-[#F2F5FF]/55 hover:text-[#5A81FA]'
        }`
      }
    >
      <Icon className="h-4 w-4 shrink-0" />
      {!isSidebarCollapsed && (
        <span className="overflow-hidden whitespace-nowrap">{label}</span>
      )}
    </NavLink>
  );

  return (
    <>
      {!isSidebarCollapsed && (
        <p className="px-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Menu Utama
        </p>
      )}
      <div className="space-y-1">{MAIN_LINKS.map(renderLink)}</div>

      {!isSidebarCollapsed ? (
        <p className="px-4 pt-5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Kehadiran
        </p>
      ) : (
        <div className="my-2 border-t border-slate-200/80" />
      )}
      <div className="space-y-1">{KEHADIRAN_LINKS.map(renderLink)}</div>
    </>
  );
};
