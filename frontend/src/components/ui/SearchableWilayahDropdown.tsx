import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import type { Wilayah } from '@/hooks/useWilayahIndonesia';

export interface SearchableWilayahDropdownProps {
  options: Wilayah[];
  value: string;
  onChange: (nextId: string) => void;
  placeholder: string;
  searchPlaceholder: string;
  emptyMessage?: string;
  disabled?: boolean;
  isLoading?: boolean;
  size?: 'compact' | 'comfortable';
}

export const SearchableWilayahDropdown = ({
  options,
  value,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyMessage = 'Wilayah tidak ditemukan.',
  disabled = false,
  isLoading = false,
  size = 'compact',
}: SearchableWilayahDropdownProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(
    () => options.find((item) => item.id === value) || null,
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return options;
    return options.filter((item) => item.name.toLowerCase().includes(query));
  }, [options, searchTerm]);

  useEffect(() => {
    if (isOpen) {
      searchInputRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const activeItem = listboxRef.current?.children[highlightedIndex];
    if (activeItem instanceof HTMLElement) {
      activeItem.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, highlightedIndex]);

  const closeDropdown = () => {
    setIsOpen(false);
    setSearchTerm('');
    setHighlightedIndex(0);
  };

  const toggleDropdown = () => {
    if (disabled || isLoading) return;
    if (isOpen) {
      closeDropdown();
      return;
    }
    setSearchTerm('');
    setHighlightedIndex(0);
    setIsOpen(true);
  };

  const handleSelectOption = (nextId: string) => {
    onChange(nextId);
    closeDropdown();
  };

  const triggerPaddingClass =
    size === 'comfortable'
      ? 'px-4 py-3 bg-white hover:border-blue-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-200'
      : 'px-3 py-2 bg-slate-50 hover:bg-white hover:border-blue-400 focus:ring-2 focus:ring-blue-500';

  const triggerLabel = isLoading
    ? 'Memuat data wilayah...'
    : selectedOption
      ? selectedOption.name
      : placeholder;

  return (
    <div className="relative">
      <button
        type="button"
        disabled={disabled || isLoading}
        onClick={toggleDropdown}
        aria-expanded={isOpen && !disabled && !isLoading}
        aria-haspopup="listbox"
        className={`flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 text-left text-sm transition-colors focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer ${triggerPaddingClass} ${
          selectedOption ? 'text-slate-800 font-medium' : 'text-slate-500'
        }`}
      >
        <span className="truncate">{triggerLabel}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && !disabled && !isLoading && (
        <>
          <div className="fixed inset-0 z-40" onClick={closeDropdown} />
          <div className="absolute left-0 right-0 z-50 mt-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-2 pb-1.5 text-[11px]">
              <span className="font-semibold text-slate-500">
                {filteredOptions.length} wilayah
              </span>
              {value && (
                <button
                  type="button"
                  onClick={() => handleSelectOption('')}
                  className="font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="relative mt-2 mb-1.5">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setHighlightedIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    closeDropdown();
                    return;
                  }
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (filteredOptions.length > 0) {
                      setHighlightedIndex((prev) => (prev + 1) % filteredOptions.length);
                    }
                    return;
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (filteredOptions.length > 0) {
                      setHighlightedIndex((prev) =>
                        prev <= 0 ? filteredOptions.length - 1 : prev - 1,
                      );
                    }
                    return;
                  }
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const picked = filteredOptions[highlightedIndex] || filteredOptions[0];
                    if (picked) {
                      handleSelectOption(picked.id);
                    }
                  }
                }}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-7 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setHighlightedIndex(0);
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div
              ref={listboxRef}
              role="listbox"
              className="max-h-56 overflow-y-auto space-y-0.5 pt-0.5"
            >
              {filteredOptions.length > 0 ? (
                filteredOptions.map((item, idx) => {
                  const isSelected = item.id === value;
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleSelectOption(item.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#ECF2FF] text-[#1D4ED8] font-semibold'
                          : isHighlighted
                            ? 'bg-slate-100 text-slate-900'
                            : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">{item.name}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-[#1D4ED8]" />}
                    </button>
                  );
                })
              ) : (
                <p className="px-2.5 py-4 text-center text-xs text-slate-400">
                  {emptyMessage}
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

