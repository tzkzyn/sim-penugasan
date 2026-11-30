import { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Bell, Calendar, ChevronDown, LogOut, Menu, Settings, UserCircle2 } from 'lucide-react';
import type { Pegawai } from '@/types';
import { PegawaiAvatar } from '@/components/ui/PegawaiAvatar';
import { formatDate, getDisplayFirstName, toIsoDateString } from '@/utils/formatter';

interface UserTopNavbarProps {
  user: Pegawai | null;
  onOpenMobileMenu: () => void;
  onLogout: () => void;
}

export const UserTopNavbar = ({ user, onOpenMobileMenu, onLogout }: UserTopNavbarProps) => {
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

  const firstName = getDisplayFirstName(user?.nama, 'Pegawai');
  const todayLabel = formatDate(toIsoDateString());

  return (
    <header className="bg-[#F5F7FB]/90 backdrop-blur-sm px-4 py-3.5 sm:px-6 sticky top-0 z-30">
      <div className="flex items-center justify-between gap-3">
        {/* Kiri: Tombol Menu Mobile + Chip Tanggal */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="rounded-xl bg-white p-2 text-slate-600 shadow-xs hover:text-[#29226D] transition lg:hidden cursor-pointer"
            aria-label="Buka menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="hidden sm:inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2 text-xs font-semibold text-slate-600 shadow-[0_4px_14px_-6px_rgba(41,34,109,0.12)]">
            <Calendar className="h-3.5 w-3.5 text-[#29226D]" />
            <span>Hari ini • {todayLabel}</span>
          </div>
        </div>

        {/* Kanan: Pengaturan Profil, Notifikasi & Profil */}
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            to="/user/profile"
            aria-label="Pengaturan Profil"
            title="Pengaturan Profil"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-500 shadow-xs hover:text-[#29226D] transition"
          >
            <Settings className="h-[17px] w-[17px]" />
          </Link>

          <NavLink
            to="/user/notifikasi"
            aria-label="Notifikasi"
            title="Notifikasi"
            className={({ isActive }) =>
              `relative flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-xs transition ${
                isActive ? 'text-[#29226D] ring-2 ring-[#29226D]/20' : 'text-slate-500 hover:text-[#29226D]'
              }`
            }
          >
            <Bell className="h-[17px] w-[17px]" />
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#F59E0B] ring-2 ring-white" />
          </NavLink>

          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setIsProfileOpen((prev) => !prev)}
              className="flex items-center gap-2.5 rounded-2xl bg-white py-1.5 pl-3 pr-2 shadow-xs hover:shadow-sm transition cursor-pointer"
            >
              <div className="text-right hidden sm:block">
                <p className="text-xs font-bold text-slate-800 leading-tight">{firstName}</p>
                <p className="text-[10px] text-slate-400 leading-tight">
                  {user?.unitKerja || 'Unit'} • Pegawai
                </p>
              </div>
              <PegawaiAvatar
                nama={user?.nama || 'Pegawai'}
                src={user?.fotoAvatar}
                className="w-8 h-8"
                textClassName="text-xs"
              />
              <ChevronDown className="h-3.5 w-3.5 text-slate-400 hidden sm:block" />
            </button>

            {isProfileOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-slate-200 z-50 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 bg-slate-50">
                  <p className="text-sm font-bold text-slate-800 truncate">{user?.nama || 'Pegawai'}</p>
                  <p className="text-xs text-slate-500 truncate">{user?.unitKerja || 'Unit'} • {user?.role || 'PEGAWAI'}</p>
                </div>
                <div className="py-1">
                  <Link
                    to="/user/profile"
                    onClick={() => setIsProfileOpen(false)}
                    className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-[#ECF2FF] hover:text-[#5D87FF] transition-colors"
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
