import { useCallback, useState } from 'react';

const SIDEBAR_COLLAPSE_KEY = 'sim_penugasan_sidebar_collapsed';

export function useSidebarCollapse() {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebarCollapse = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSE_KEY, String(next));
      } catch {
        // abaikan jika storage tidak tersedia
      }
      return next;
    });
  }, []);

  return { isSidebarCollapsed, toggleSidebarCollapse };
}

