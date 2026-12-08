import { Link } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';

interface SidebarBrandHeaderProps {
  to: string;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const SidebarBrandHeader = ({
  to,
  isCollapsed,
  onToggleCollapse,
}: SidebarBrandHeaderProps) => {
  return (
    <div
      className={`flex h-20 shrink-0 items-center bg-[#F5F7FB] transition-all duration-200 ${
        isCollapsed ? 'justify-center gap-1 px-1.5' : 'justify-between gap-2 px-4'
      }`}
    >
      <Link
        to={to}
        title="SIM Penugasan"
        className={`flex items-center min-w-0 transition ${
          isCollapsed
            ? 'h-9 w-9 shrink-0 justify-center rounded-lg hover:bg-white/80'
            : 'gap-1.5'
        }`}
      >
        <img
          src={`${import.meta.env.BASE_URL}images/logos/logo-icon.png`}
          alt="Logo SIM Penugasan"
          className={isCollapsed ? 'h-8 w-8 object-contain' : 'h-12 w-12 shrink-0 object-contain'}
        />
        {!isCollapsed && (
          <div className="min-w-0 select-none">
            <p className="text-[20px] font-black leading-[0.95] tracking-tight text-[#0038FF]">
              SIM
            </p>
            <p className="text-[17px] font-extrabold leading-none tracking-tight text-[#F97316]">
              Penugasan
            </p>
          </div>
        )}
      </Link>

      <button
        type="button"
        onClick={onToggleCollapse}
        title={isCollapsed ? 'Perlebar sidebar' : 'Kecilkan sidebar'}
        aria-label={isCollapsed ? 'Perlebar sidebar' : 'Kecilkan sidebar'}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-white hover:text-[#5A81FA] hover:shadow-2xs transition cursor-pointer"
      >
        {isCollapsed ? (
          <PanelLeftOpen className="h-4 w-4" />
        ) : (
          <PanelLeftClose className="h-4 w-4" />
        )}
      </button>
    </div>
  );
};
