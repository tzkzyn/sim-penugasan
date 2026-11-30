import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { AdminSidebarMenu } from '@/components/ui/AdminSidebarMenu';
import { AdminTopNavbar } from '@/components/ui/AdminTopNavbar';
import { LogOut, X } from 'lucide-react';

interface AdminLayoutProps {
  children: ReactNode;
}

export const AdminLayout = ({ children }: AdminLayoutProps) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null);
  const isMobileMenuOpen = mobileMenuPath === location.pathname;
  const setIsMobileMenuOpen = (open: boolean) => setMobileMenuPath(open ? location.pathname : null);

  const handleLogout = () => {
    logout();
    navigate('/auth/login');
  };

  const normalizedRole = user?.role?.toUpperCase() || 'PEGAWAI';
  const prefix =
    normalizedRole === 'SUPER_ADMIN'
      ? '/super-admin'
      : normalizedRole === 'APPROVAL'
        ? '/approval'
        : '/admin';
  const panelLabel =
    normalizedRole === 'SUPER_ADMIN'
      ? 'Panel Super Admin'
      : normalizedRole === 'APPROVAL'
        ? 'Panel Approval'
        : 'Panel Admin';

  return (
    <div className="h-screen overflow-hidden bg-[#F5F7FB]">
      <div className="flex h-full">
        {/* ====== SIDEBAR DESKTOP (Deep Indigo Melengkung) ====== */}
        <aside className="relative hidden h-full w-64 shrink-0 flex-col bg-[#F5F7FB] lg:flex">
          <Link
            to={`${prefix}/dashboard`}
            className="flex h-20 shrink-0 items-center gap-3 bg-white px-6"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F7FB] border border-slate-200/70">
              <img
                src={`${import.meta.env.BASE_URL}logo-bmti.png`}
                alt="Logo"
                className="h-7 w-7 object-contain"
              />
            </div>
            <div className="overflow-hidden whitespace-nowrap">
              <p className="text-sm font-extrabold tracking-tight text-[#29226D]">
                SIM <span className="text-[#F59E0B]">Tugas</span>
              </p>
              <p className="text-[11px] font-medium text-slate-400">{panelLabel}</p>
            </div>
          </Link>

          <div className="flex flex-1 min-h-0 flex-col justify-between overflow-hidden rounded-tr-[36px] bg-[#29226D] px-4 py-7 text-indigo-100 shadow-[6px_0_28px_-10px_rgba(41,34,109,0.45)]">
            <nav className="flex-1 min-h-0 space-y-1.5 overflow-y-auto pr-0.5">
              <AdminSidebarMenu
                role={normalizedRole}
                prefix={prefix}
                isSidebarCollapsed={false}
              />
            </nav>

            <div className="pt-4 border-t border-white/10">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-indigo-200/80 hover:bg-white/10 hover:text-white transition cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </aside>

        {/* ====== DRAWER MOBILE ====== */}
        {isMobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
              onClick={() => setIsMobileMenuOpen(false)}
            />
            <div className="relative flex w-72 max-w-[85vw] flex-col overflow-hidden bg-[#29226D] p-5 text-indigo-100 shadow-2xl">
              <div className="relative z-10 flex items-center justify-between pb-4 border-b border-white/15">
                <Link
                  to={`${prefix}/dashboard`}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center gap-3"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white shadow-xs">
                    <img
                      src={`${import.meta.env.BASE_URL}logo-bmti.png`}
                      alt="Logo"
                      className="h-7 w-7 object-contain"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-white">SIM Tugas</p>
                    <p className="text-xs text-indigo-200/80">{panelLabel}</p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="rounded-lg p-1.5 text-indigo-200 hover:bg-white/10 hover:text-white"
                  aria-label="Tutup menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="relative z-10 mt-6 flex-1 space-y-1.5 overflow-y-auto">
                <AdminSidebarMenu
                  role={normalizedRole}
                  prefix={prefix}
                  isSidebarCollapsed={false}
                  onNavigate={() => setIsMobileMenuOpen(false)}
                />
              </nav>

              <div className="relative z-10 pt-4 border-t border-white/15">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-sm font-semibold text-white hover:bg-rose-500/80 transition cursor-pointer"
                >
                  <LogOut className="h-4 w-4" /> Keluar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ====== KONTEN UTAMA ====== */}
        <div className="flex-1 min-w-0 h-full overflow-y-auto bg-[#F5F7FB]">
          <AdminTopNavbar
            user={user}
            prefix={prefix}
            onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
            onLogout={handleLogout}
          />
          <main className="p-4 sm:p-6">{children}</main>
        </div>
      </div>
    </div>
  );
};
