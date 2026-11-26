import { useState } from 'react';
import {
  Bell,
  CalendarCheck,
  CheckCheck,
  Clock,
  FileText,
  Filter,
  ShieldCheck,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useRoleNotifications } from '@/hooks/useRoleNotifications';
import type { AppNotificationItem } from '@/types';

const ROLE_STORAGE_KEYS: Record<string, string> = {
  SUPER_ADMIN: 'sim_superadmin_notifications',
  ADMIN: 'sim_admin_notifications',
  APPROVAL: 'sim_approval_notifications',
  USER: 'sim_user_notifications',
};

const ROLE_CATEGORIES: Record<string, string[]> = {
  SUPER_ADMIN: ['ALL', 'TUGAS', 'ABSENSI', 'AKUN', 'SISTEM'],
  ADMIN: ['ALL', 'TUGAS', 'ABSENSI', 'APPROVAL', 'SISTEM'],
  APPROVAL: ['ALL', 'TUGAS', 'APPROVAL', 'SISTEM'],
  USER: ['ALL', 'TUGAS', 'ABSENSI', 'SISTEM'],
};

const getCategoryIcon = (category: string) => {
  switch (category) {
    case 'TUGAS':
      return <FileText className="w-5 h-5 text-blue-600" />;
    case 'ABSENSI':
      return <CalendarCheck className="w-5 h-5 text-emerald-600" />;
    case 'APPROVAL':
      return <ShieldCheck className="w-5 h-5 text-amber-600" />;
    case 'AKUN':
      return <UserCog className="w-5 h-5 text-purple-600" />;
    default:
      return <Bell className="w-5 h-5 text-slate-600" />;
  }
};

export const NotifikasiPage = () => {
  const { user } = useAuth();
  const normalizedRole =
    user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN' || user?.role === 'APPROVAL'
      ? user.role
      : 'USER';
  const storageKey = ROLE_STORAGE_KEYS[normalizedRole] || 'sim_user_notifications';
  const categories = ROLE_CATEGORIES[normalizedRole] || ROLE_CATEGORIES.USER;

  const {
    notifications,
    unreadCount,
    errorMsg,
    clearError,
    markAllRead,
    toggleRead,
    deleteNotification,
    clearAll,
  } = useRoleNotifications<AppNotificationItem>(normalizedRole, storageKey);

  const [activeFilter, setActiveFilter] = useState<string>('ALL');

  const filteredNotifications = notifications.filter((n) =>
    activeFilter === 'ALL' ? true : n.category === activeFilter,
  );

  return (
    <div className="p-2 sm:p-4 max-w-5xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1 pt-1">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#ECF2FF] text-[#5D87FF] flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">Pusat Notifikasi</h1>
              {unreadCount > 0 && (
                <span className="bg-rose-100 text-rose-600 text-[11px] font-bold px-2 py-0.5 rounded-full">
                  {unreadCount} Belum Dibaca
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Pemberitahuan aktivitas penugasan, persetujuan, dan sistem.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={markAllRead}
            disabled={unreadCount === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-semibold rounded-xl transition cursor-pointer"
          >
            <CheckCheck className="w-4 h-4 text-blue-600" />
            Tandai Semua Dibaca
          </button>
          <button
            type="button"
            onClick={() => clearAll('Apakah Anda yakin ingin menghapus semua notifikasi?')}
            disabled={notifications.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-600 text-xs font-semibold rounded-xl transition cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Bersihkan
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={clearError}
            className="rounded-lg p-1 text-rose-600 hover:bg-rose-100 cursor-pointer"
            aria-label="Tutup pesan error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-[0_6px_24px_-6px_rgba(30,64,175,0.08)] border border-slate-100 overflow-hidden">
        <div className="flex items-center gap-2 px-5 py-3.5 border-b border-slate-100 overflow-x-auto">
          <Filter className="w-4 h-4 text-slate-400 mr-1 shrink-0" />
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveFilter(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                activeFilter === cat
                  ? 'bg-[#5D87FF] text-white shadow-2xs'
                  : 'bg-[#F8FAFD] text-slate-600 hover:bg-slate-100'
              }`}
            >
              {cat === 'ALL' ? 'Semua' : cat}
            </button>
          ))}
        </div>

        <div className="divide-y divide-slate-100">
          {filteredNotifications.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mx-auto text-slate-300">
                <Bell className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-700">Tidak Ada Notifikasi</h3>
              <p className="text-xs text-slate-400">
                Belum ada riwayat notifikasi untuk kategori yang dipilih.
              </p>
            </div>
          ) : (
            filteredNotifications.map((item) => (
              <div
                key={item.id}
                onClick={() => toggleRead(item.id)}
                className={`p-4 sm:p-5 flex items-start justify-between gap-4 transition-colors cursor-pointer ${
                  item.unread ? 'bg-blue-50/30 hover:bg-blue-50/50' : 'hover:bg-slate-50/80'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 shrink-0 mt-0.5">
                    {getCategoryIcon(item.category)}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4
                        className={`text-sm ${
                          item.unread ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'
                        }`}
                      >
                        {item.title}
                      </h4>
                      {item.unread && <span className="w-2 h-2 rounded-full bg-blue-600" />}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 pt-0.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{item.time}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteNotification(item.id);
                  }}
                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0 cursor-pointer"
                  title="Hapus Notifikasi"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

