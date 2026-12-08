import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, ChevronDown, LogOut, Menu, Settings, UserCircle2 } from 'lucide-react';
import type { Pegawai } from '@/types';
import { PegawaiAvatar } from '@/components/ui/PegawaiAvatar';
import { NavbarNotificationBell } from '@/components/ui/NavbarNotificationBell';
import { formatDate, getDisplayFirstName, toIsoDateString } from '@/utils/formatter';

interface AdminTopNavbarProps {
  user: Pegawai | null;
  prefix: string;
  onOpenMobileMenu: () => void;
  onLogout: () => void;
}

export const AdminTopNavbar = ({
  user,
  prefix,
  onOpenMobileMenu,
  onLogout,
}: AdminTopNavbarProps) => {
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const firstName = getDisplayFirstName(user?.nama, 'Admin');
  const todayLabel = formatDate(toIsoDateString());

  return (
    <header className="sticky top-0 z-40 bg-[#F5F7FB]/90 backdrop-blur-sm">
      <div className="flex items-center justify-between px-4 py-3.5 sm:px-6">
        {/* Kiri: Tombol Menu Mobile + Chip Tanggal */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="rounded-xl bg-white p-2 text-slate-600 shadow-xs hover:text-[#5A81FA] transition lg:hidden cursor-pointer"
            aria-label="Buka menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="hidden sm:inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2 text-xs font-semibold text-slate-600 shadow-[0_4px_14px_-6px_rgba(90,129,250,0.12)]">
            <Calendar className="h-3.5 w-3.5 text-[#5A81FA]" />
            <span>Hari ini • {todayLabel}</span>
          </div>
        </div>

        {/* Kanan: Profil Settings, Notifikasi + Profil */}
        <div className="flex items-center gap-2 sm:gap-3 ml-auto">
          <Link
            to={`${prefix}/profile`}
            aria-label="Pengaturan Profil"
            title="Pengaturan Profil"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-500 shadow-xs hover:text-[#5A81FA] transition"
          >
            <Settings className="h-[17px] w-[17px]" />
          </Link>

          <NavbarNotificationBell role={user?.role} prefix={prefix} />

          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setIsProfileOpen((prev) => !prev)}
              className="flex items-center gap-2.5 rounded-2xl bg-white py-1.5 pl-3 pr-2 shadow-xs hover:shadow-sm transition cursor-pointer"
            >
              <div className="text-right hidden sm:block">
                <p className="text-xs font-bold text-slate-800 leading-tight">{firstName}</p>
                <p className="text-[10px] text-slate-400 leading-tight">
                  {user?.role?.replace('_', ' ') || 'Admin'}
                </p>
              </div>
              <PegawaiAvatar
                nama={user?.nama || 'Administrator'}
                src={user?.fotoAvatar}
                className="w-8 h-8"
                textClassName="text-xs"
              />
              <ChevronDown className="h-3.5 w-3.5 text-slate-400 hidden sm:block" />
            </button>

            {isProfileOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-lg border border-slate-200/80 z-50 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 bg-slate-50">
                  <p className="text-sm font-bold text-slate-800 truncate">{user?.nama || 'Administrator'}</p>
                  <p className="text-xs text-slate-500 truncate">{user?.role?.replace('_', ' ') || 'Admin'}</p>
                </div>
                <div className="py-1">
                  <Link
                    to={`${prefix}/profile`}
                    onClick={() => setIsProfileOpen(false)}
                    className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-[#5A81FA]/5 hover:text-[#5A81FA] transition-colors"
                  >
                    <UserCircle2 className="w-4 h-4" />
                    Profil Saya
                  </Link>
                </div>
                <div className="py-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={onLogout}
                    className="w-full flex items-center gap-3 px-4 py-2 text-sm text-rose-600 hover:bg-rose-50 transition-colors font-medium cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Keluar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
