import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useSidebarCollapse } from '@/hooks/useSidebarCollapse';
import { AdminSidebarMenu } from '@/components/ui/AdminSidebarMenu';
import { AdminTopNavbar } from '@/components/ui/AdminTopNavbar';
import { SidebarBrandHeader } from '@/components/ui/SidebarBrandHeader';
import { LogOut, X } from 'lucide-react';

interface AdminLayoutProps {
  children: ReactNode;
}

export const AdminLayout = ({ children }: AdminLayoutProps) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null);
  const { isSidebarCollapsed, toggleSidebarCollapse } = useSidebarCollapse();
  const isMobileMenuOpen = mobileMenuPath === location.pathname;
  const setIsMobileMenuOpen = (open: boolean) => setMobileMenuPath(open ? location.pathname : null);

  const handleLogout = async () => {
    await logout();
    navigate('/auth/login');
  };

  const normalizedRole = user?.role?.toUpperCase() || 'PEGAWAI';
  const prefix =
    normalizedRole === 'SUPER_ADMIN'
      ? '/super-admin'
      : normalizedRole === 'APPROVAL'
        ? '/approval'
        : '/admin';

  return (
    <div className="h-screen overflow-hidden bg-[#F5F7FB]">
      <div className="flex h-full">
        {/* ====== SIDEBAR DESKTOP (Deep Indigo Melengkung) ====== */}
        <aside
          className={`relative hidden h-full shrink-0 flex-col bg-[#F5F7FB] transition-all duration-200 lg:flex ${
            isSidebarCollapsed ? 'w-20' : 'w-64'
          }`}
        >
          <SidebarBrandHeader
            to={`${prefix}/dashboard`}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={toggleSidebarCollapse}
          />

          <div className="relative flex-1 min-h-0 overflow-hidden rounded-tr-[36px] shadow-[6px_0_28px_-12px_rgba(90,129,250,0.16)]">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#FAF9F5]">
              <div className="absolute -top-12 -left-10 h-56 w-56 rounded-full bg-[#F2F5FF]/85 blur-2xl" />
              <div className="absolute top-1/3 -right-12 h-52 w-52 rounded-full bg-[#CDDEFF]/45 blur-2xl" />
              <div className="absolute -bottom-14 left-6 h-56 w-56 rounded-full bg-[#5A81FA]/25 blur-2xl" />
            </div>

            <div
              className={`relative z-10 flex h-full flex-col justify-between rounded-tr-[36px] border-t border-r border-[#CDDEFF]/40 bg-white/65 py-7 text-[#5A81FA] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] transition-all duration-200 ${
                isSidebarCollapsed ? 'px-2.5' : 'px-4'
              }`}
            >
              <nav className="no-scrollbar flex-1 min-h-0 space-y-1.5 overflow-y-auto">
                <AdminSidebarMenu
                  role={normalizedRole}
                  prefix={prefix}
                  isSidebarCollapsed={isSidebarCollapsed}
                />
              </nav>

              <div className="pt-4 border-t border-[#CDDEFF]/40">
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  title={isSidebarCollapsed ? 'Keluar' : undefined}
                  className={`w-full flex items-center gap-3 rounded-xl border border-transparent py-2.5 text-sm font-medium text-[#5A81FA]/80 hover:border-[#CDDEFF]/70 hover:bg-[#F2F5FF]/60 hover:text-[#5A81FA] transition cursor-pointer ${
                    isSidebarCollapsed ? 'justify-center px-0' : 'px-4'
                  }`}
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  {!isSidebarCollapsed && <span>Keluar</span>}
                </button>
              </div>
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
            <div className="relative flex w-72 max-w-[85vw] flex-col overflow-hidden border-r border-white/80 bg-white/85 p-5 text-slate-700 backdrop-blur-xl shadow-2xl">
              <div className="relative z-10 flex items-center justify-between pb-4 border-b border-slate-200/80">
                <Link
                  to={`${prefix}/dashboard`}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-2.5 py-1.5 shadow-xs"
                >
                  <img
                    src={`${import.meta.env.BASE_URL}images/logos/logo-icon.png`}
                    alt="Logo SIM Penugasan"
                    className="h-9 w-9 object-contain"
                  />
                  <div>
                    <p className="text-[17px] font-black leading-[0.95] tracking-tight text-[#0038FF]">SIM</p>
                    <p className="text-[14px] font-extrabold leading-none tracking-tight text-[#F97316]">Penugasan</p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/60 hover:text-slate-800"
                  aria-label="Tutup menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="no-scrollbar relative z-10 mt-6 flex-1 space-y-1.5 overflow-y-auto">
                <AdminSidebarMenu
                  role={normalizedRole}
                  prefix={prefix}
                  isSidebarCollapsed={false}
                  onNavigate={() => setIsMobileMenuOpen(false)}
                />
              </nav>

              <div className="relative z-10 pt-4 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white/70 px-3 py-2.5 text-sm font-semibold text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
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
            onLogout={() => void handleLogout()}
          />
          <main className="p-4 sm:p-6">{children}</main>
        </div>
      </div>
    </div>
  );
};
