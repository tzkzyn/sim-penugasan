import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CalendarCheck, CheckCheck, Clock, FileText, ShieldCheck, UserCog } from 'lucide-react';
import type { AppNotificationItem } from '@/types';
import {
  normalizeNotificationRole,
  ROLE_NOTIF_STORAGE_KEYS,
  useRoleNotifications,
} from '@/hooks/useRoleNotifications';

interface NavbarNotificationBellProps {
  role?: string;
  prefix: string;
}

const getBellCategoryIcon = (category: string) => {
  switch (category) {
    case 'TUGAS':
      return <FileText className="w-4 h-4 text-[#5A81FA]" />;
    case 'ABSENSI':
      return <CalendarCheck className="w-4 h-4 text-emerald-600" />;
    case 'APPROVAL':
      return <ShieldCheck className="w-4 h-4 text-amber-600" />;
    case 'AKUN':
      return <UserCog className="w-4 h-4 text-purple-600" />;
    default:
      return <Bell className="w-4 h-4 text-slate-500" />;
  }
};

const resolveNotificationTarget = (
  normalizedRole: string,
  prefix: string,
  item: AppNotificationItem,
): string => {
  const { category, title, desc } = item;
  const isRejected =
    title.toLowerCase().includes('ditolak') ||
    desc.toLowerCase().includes('ditolak');

  if (normalizedRole === 'APPROVAL') {
    if (category === 'ABSENSI') return '/approval/approval-cuti';
    if (category === 'TUGAS' || category === 'APPROVAL') return '/approval/approval-tugas';
    return '/approval/notifikasi';
  }
  if (normalizedRole === 'USER') {
    if (category === 'ABSENSI') return '/user/absensi/cuti';
    if (category === 'TUGAS') return '/user/arsip';
    return '/user/notifikasi';
  }
  if (category === 'ABSENSI') return `${prefix}/absensi/verifikasi`;
  if (isRejected) return `${prefix}/tugas/monitoring?status=DITOLAK`;
  if (category === 'TUGAS' || category === 'APPROVAL') return `${prefix}/tugas/monitoring`;
  return `${prefix}/notifikasi`;
};

export const NavbarNotificationBell = ({ role, prefix }: NavbarNotificationBellProps) => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const normalizedRole = normalizeNotificationRole(role);
  const storageKey = ROLE_NOTIF_STORAGE_KEYS[normalizedRole] || 'sim_user_notifications';

  const { notifications, unreadCount, refresh, markAllRead, toggleRead } =
    useRoleNotifications<AppNotificationItem>(normalizedRole, storageKey);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const recentNotifications = notifications.slice(0, 8);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const nextOpen = !isOpen;
          setIsOpen(nextOpen);
          if (nextOpen) {
            void refresh();
          }
        }}
        className="relative flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-500 shadow-xs hover:text-[#5A81FA] transition cursor-pointer"
        aria-label="Notifikasi"
        title={unreadCount > 0 ? `${unreadCount} notifikasi belum dibaca` : 'Notifikasi'}
      >
        <Bell className="w-[17px] h-[17px]" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full bg-[#F97316] text-[10px] font-bold text-white ring-2 ring-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200/80 z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex justify-between items-center bg-[#F5F7FB]">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-slate-800 text-sm">Notifikasi</h3>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#F2F5FF] px-2 py-0.5 text-[10px] font-bold text-[#5A81FA]">
                  {unreadCount} baru
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={() => void markAllRead()}
              className="inline-flex items-center gap-1 text-xs text-[#5A81FA] hover:underline cursor-pointer font-semibold disabled:opacity-40 disabled:cursor-default disabled:no-underline"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Tandai semua dibaca
            </button>
          </div>

          <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100">
            {recentNotifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                <Bell className="mx-auto h-8 w-8 text-slate-300 mb-2" />
                <p>Tidak ada notifikasi saat ini.</p>
              </div>
            ) : (
              recentNotifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.unread) {
                      void toggleRead(item.id);
                    }
                    setIsOpen(false);
                    navigate(resolveNotificationTarget(normalizedRole, prefix, item));
                  }}
                  className={`w-full text-left px-4 py-3 flex items-start gap-3 transition cursor-pointer hover:bg-[#F5F7FB] ${
                    item.unread ? 'bg-[#F2F5FF]/60' : 'bg-white'
                  }`}
                >
                  <div className="w-8 h-8 rounded-xl bg-white border border-slate-100 shadow-2xs flex items-center justify-center shrink-0 mt-0.5">
                    {getBellCategoryIcon(item.category)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-xs truncate ${
                          item.unread ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'
                        }`}
                      >
                        {item.title}
                      </p>
                      {item.unread && (
                        <span className="w-2 h-2 rounded-full bg-[#5A81FA] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5 leading-relaxed">
                      {item.desc}
                    </p>
                    <p className="inline-flex items-center gap-1 text-[10px] text-slate-400 mt-1">
                      <Clock className="w-3 h-3" /> {item.time}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="p-2.5 text-center bg-[#F5F7FB] border-t border-slate-100">
            <Link
              to={`${prefix}/notifikasi`}
              onClick={() => setIsOpen(false)}
              className="inline-block text-xs font-bold text-[#2C3D8F] hover:text-[#5A81FA] py-0.5 transition"
            >
              Lihat Semua Notifikasi
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};

