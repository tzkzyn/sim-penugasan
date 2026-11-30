import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PageLoader } from '@/components/ui/PageLoader';

const DashboardPage = lazy(() => import('@/pages/user/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const TugasPage = lazy(() => import('@/pages/user/TugasPage').then((m) => ({ default: m.TugasPage })));
const LaporanTugasPage = lazy(() => import('@/pages/user/LaporanTugasPage').then((m) => ({ default: m.LaporanTugasPage })));
const UploadSuratPage = lazy(() => import('@/pages/user/UploadSuratPage').then((m) => ({ default: m.UploadSuratPage })));
const AbsensiPage = lazy(() => import('@/pages/shared/AbsensiPage').then((m) => ({ default: m.AbsensiPage })));
const CutiPage = lazy(() => import('@/pages/user/CutiPage').then((m) => ({ default: m.CutiPage })));
const NotifikasiPage = lazy(() => import('@/pages/shared/NotifikasiPage').then((m) => ({ default: m.NotifikasiPage })));
const ProfilePage = lazy(() => import('@/pages/shared/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const PemetaanPage = lazy(() => import('@/pages/shared/PemetaanPage').then((m) => ({ default: m.PemetaanPage })));
const ArsipSuratLaporanPage = lazy(() => import('@/pages/shared/ArsipSuratLaporanPage').then((m) => ({ default: m.ArsipSuratLaporanPage })));

export const UserRoutes = () => {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<Navigate to="/user/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />

        {/* Sub-menu Tugas */}
        <Route path="tugas" element={<Navigate to="/user/tugas/pengajuan" replace />} />
        <Route path="tugas/pengajuan" element={<TugasPage />} />
        <Route path="tugas/laporan" element={<LaporanTugasPage />} />

        {/* Sub-menu Absensi */}
        <Route path="absensi" element={<Navigate to="/user/absensi/kehadiran" replace />} />
        <Route path="absensi/kehadiran" element={<AbsensiPage />} />
        <Route path="absensi/cuti" element={<CutiPage />} />

        {/* Fitur Lainnya */}
        <Route path="upload-surat" element={<UploadSuratPage />} />
        <Route path="pemetaan" element={<PemetaanPage />} />
        <Route path="arsip" element={<ArsipSuratLaporanPage />} />
        <Route path="notifikasi" element={<NotifikasiPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/user/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
};
