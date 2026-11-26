import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, type LucideIcon } from 'lucide-react';

export interface TableRowActionItem {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  variant?: 'primary' | 'emerald' | 'default';
}

interface MenuCoords {
  right: number;
  top?: number;
  bottom?: number;
}

interface TableRowActionMenuProps {
  items: TableRowActionItem[];
  buttonLabel?: string;
}

export const TableRowActionMenu = ({
  items,
  buttonLabel = 'Menu',
}: TableRowActionMenuProps) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    const handleClose = () => setIsOpen(false);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleClose, true);
    window.addEventListener('resize', handleClose);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleClose, true);
      window.removeEventListener('resize', handleClose);
    };
  }, [isOpen]);

  if (items.length === 0) {
    return <span className="text-xs text-slate-400">-</span>;
  }

  const handleToggle = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const right = Math.max(window.innerWidth - rect.right, 12);
    const openUpward = window.innerHeight - rect.bottom < 190;
    setCoords(
      openUpward
        ? { right, bottom: window.innerHeight - rect.top + 6 }
        : { right, top: rect.bottom + 6 },
    );
    setIsOpen(true);
  };

  return (
    <div className="inline-block text-left">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
          isOpen
            ? 'border-[#5D87FF]/40 bg-[#ECF2FF] text-[#5D87FF]'
            : 'border-slate-200 bg-white text-slate-700 hover:border-[#5D87FF]/40 hover:bg-[#ECF2FF]/60 hover:text-[#5D87FF]'
        }`}
      >
        <span>{buttonLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && coords && typeof document !== 'undefined' && createPortal(
        <>
          <div
            className="fixed inset-0 z-[65]"
            onClick={() => setIsOpen(false)}
          />
          <div
            role="menu"
            style={{
              position: 'fixed',
              right: `${coords.right}px`,
              ...(coords.top !== undefined ? { top: `${coords.top}px` } : {}),
              ...(coords.bottom !== undefined ? { bottom: `${coords.bottom}px` } : {}),
            }}
            className="z-[70] min-w-[172px] rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl space-y-0.5"
          >
            {items.map((item) => {
              const Icon = item.icon;
              const variantClass =
                item.variant === 'primary'
                  ? 'text-[#5D87FF] bg-[#ECF2FF]/50 hover:bg-[#ECF2FF] font-semibold'
                  : item.variant === 'emerald'
                    ? 'text-emerald-700 hover:bg-emerald-50 font-semibold'
                    : 'text-slate-700 hover:bg-slate-100 font-medium';

              return (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsOpen(false);
                    item.onClick();
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${variantClass}`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </>,
        document.body,
      )}
    </div>
  );
};

