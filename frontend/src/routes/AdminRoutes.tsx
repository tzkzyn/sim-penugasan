import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PageLoader } from '@/components/ui/PageLoader';

// Lazy-loaded pages
const DashboardPage = lazy(() => import('@/pages/shared/AdminDashboardPage').then(m => ({ default: m.DashboardPage })));
const AnggotaPage = lazy(() => import('@/pages/shared/AnggotaPage').then(m => ({ default: m.AnggotaPage })));
const PemetaanPage = lazy(() => import('@/pages/shared/PemetaanPage').then(m => ({ default: m.PemetaanPage })));
const NotifikasiPage = lazy(() => import('@/pages/shared/NotifikasiPage').then(m => ({ default: m.NotifikasiPage })));
const ProfilePage = lazy(() => import('@/pages/shared/ProfilePage').then(m => ({ default: m.ProfilePage })));

const DetailPegawaiPage = lazy(() => import('@/pages/admin/DetailPegawaiPage').then(m => ({ default: m.DetailPegawaiPage })));
const EditTugasPage = lazy(() => import('@/pages/shared/EditTugasPage').then(m => ({ default: m.EditTugasPage })));
const UploadSuratPage = lazy(() => import('@/pages/admin/UploadSuratPage').then(m => ({ default: m.UploadSuratPage })));
const ArsipSuratLaporanPage = lazy(() => import('@/pages/shared/ArsipSuratLaporanPage').then(m => ({ default: m.ArsipSuratLaporanPage })));
const RekapPenugasanPage = lazy(() => import('@/pages/shared/RekapPenugasanPage').then(m => ({ default: m.RekapPenugasanPage })));

export const AdminRoutes = () => {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="anggota" element={<AnggotaPage />} />
        
        {/* Pegawai / Template / Rekap */}
        <Route path="pegawai/detail" element={<DetailPegawaiPage />} />
        <Route path="template-surat" element={<Navigate to="/admin/rekap-penugasan" replace />} />
        <Route path="rekap-penugasan" element={<RekapPenugasanPage />} />
        
        {/* Redirect rute absensi/cuti lama ke dashboard */}
        <Route path="absensi" element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="absensi/verifikasi" element={<Navigate to="/admin/dashboard" replace />} />
        
        {/* Tugas / Penugasan */}
        <Route path="tugas" element={<Navigate to="/admin/arsip" replace />} />
        <Route path="tugas/buat" element={<Navigate to="/admin/rekap-penugasan" replace />} />
        <Route path="tugas/edit" element={<EditTugasPage />} />
        <Route path="tugas/monitoring" element={<Navigate to="/admin/arsip" replace />} />
        <Route path="monitoring" element={<Navigate to="/admin/arsip" replace />} />
        <Route path="tugas/upload-surat" element={<UploadSuratPage />} />

        {/* Other Pages */}
        <Route path="pemetaan" element={<PemetaanPage />} />
        <Route path="arsip" element={<ArsipSuratLaporanPage />} />
        <Route path="notifikasi" element={<NotifikasiPage />} />
        <Route path="profile" element={<ProfilePage />} />
        
        <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
};
