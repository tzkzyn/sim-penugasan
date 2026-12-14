import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PageLoader } from '@/components/ui/PageLoader';

// Lazy-loaded pages
const DashboardPage = lazy(() => import('@/pages/shared/AdminDashboardPage').then(m => ({ default: m.DashboardPage })));
const PemetaanPage = lazy(() => import('@/pages/shared/PemetaanPage').then(m => ({ default: m.PemetaanPage })));
const ProfilePage = lazy(() => import('@/pages/shared/ProfilePage').then(m => ({ default: m.ProfilePage })));
const NotifikasiPage = lazy(() => import('@/pages/shared/NotifikasiPage').then(m => ({ default: m.NotifikasiPage })));

// Superadmin management pages
const AkunPage = lazy(() => import('@/pages/super-admin/AkunPage').then(m => ({ default: m.AkunPage })));
const PokjaPage = lazy(() => import('@/pages/super-admin/PokjaPage').then(m => ({ default: m.PokjaPage })));

// Administrator pages
const RekapPenugasanPage = lazy(() => import('@/pages/shared/RekapPenugasanPage').then(m => ({ default: m.RekapPenugasanPage })));

// Anggota management sub-pages
const AnggotaPage = lazy(() => import('@/pages/shared/AnggotaPage').then(m => ({ default: m.AnggotaPage })));
const TambahAnggotaPage = lazy(() => import('@/pages/super-admin/TambahAnggotaPage').then(m => ({ default: m.TambahAnggotaPage })));
const EditAnggotaPage = lazy(() => import('@/pages/super-admin/EditAnggotaPage').then(m => ({ default: m.EditAnggotaPage })));
const HapusAnggotaPage = lazy(() => import('@/pages/super-admin/HapusAnggotaPage').then(m => ({ default: m.HapusAnggotaPage })));

// Tugas sub-pages (Super Admin khusus monitoring & arsip)
const ArsipSuratLaporanPage = lazy(() => import('@/pages/shared/ArsipSuratLaporanPage').then(m => ({ default: m.ArsipSuratLaporanPage })));

export const SuperAdminRoutes = () => {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<Navigate to="/super-admin/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />

        {/* Anggota Management */}
        <Route path="anggota" element={<AnggotaPage />} />
        <Route path="anggota/tambah" element={<TambahAnggotaPage />} />
        <Route path="anggota/edit" element={<EditAnggotaPage />} />
        <Route path="anggota/hapus" element={<HapusAnggotaPage />} />

        {/* Redirect rute absensi/cuti lama ke dashboard */}
        <Route path="absensi" element={<Navigate to="/super-admin/dashboard" replace />} />
        <Route path="absensi/verifikasi" element={<Navigate to="/super-admin/dashboard" replace />} />

        {/* Tugas / Penugasan (diarahkan ke arsip) */}
        <Route path="tugas" element={<Navigate to="/super-admin/arsip" replace />} />
        <Route path="tugas/buat" element={<Navigate to="/super-admin/arsip" replace />} />
        <Route path="tugas/edit" element={<Navigate to="/super-admin/arsip" replace />} />
        <Route path="tugas/upload-surat" element={<Navigate to="/super-admin/arsip" replace />} />
        <Route path="tugas/monitoring" element={<Navigate to="/super-admin/arsip" replace />} />
        <Route path="monitoring" element={<Navigate to="/super-admin/arsip" replace />} />

        {/* Pemetaan & Arsip */}
        <Route path="pemetaan" element={<PemetaanPage />} />
        <Route path="arsip" element={<ArsipSuratLaporanPage />} />

        {/* Superadmin Management */}
        <Route path="akun" element={<AkunPage />} />
        <Route path="pokja" element={<PokjaPage />} />

        {/* Administrator */}
        <Route path="rekap-penugasan" element={<RekapPenugasanPage />} />

        {/* Other */}
        <Route path="notifikasi" element={<NotifikasiPage />} />
        <Route path="profile" element={<ProfilePage />} />

        <Route path="*" element={<Navigate to="/super-admin/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
};
