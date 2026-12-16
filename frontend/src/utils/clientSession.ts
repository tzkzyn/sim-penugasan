export const AUTH_STORAGE_KEY = 'sim_penugasan_user';
export const SESSION_EXPIRES_AT_KEY = 'sim_penugasan_session_expires_at';
export const SESSION_EXPIRED_NOTICE_KEY = 'sim_session_expired_notice';

const SESSION_CACHE_PREFIXES = [
  'sim_penugasan_live_tasks',
  'sim_superadmin_notifications',
  'sim_admin_notifications',
  'sim_approval_notifications',
  'sim_user_notifications',
  'sim_penugasan_approval_templates',
  'sim_pengajuan_cuti',
];

const clearSessionCaches = () => {
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (
        !key ||
        key === AUTH_STORAGE_KEY ||
        key === SESSION_EXPIRES_AT_KEY
      ) {
        continue;
      }
      if (SESSION_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // ignore storage errors
  }
};

export const clearStoredSession = () => {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
  } catch {
    // ignore storage errors
  }
  clearSessionCaches();
};
