import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PageLoader } from '@/components/ui/PageLoader';

// Lazy-loaded pages
const DashboardPage = lazy(() => import('@/pages/shared/AdminDashboardPage').then(m => ({ default: m.DashboardPage })));
const AnggotaPage = lazy(() => import('@/pages/shared/AnggotaPage').then(m => ({ default: m.AnggotaPage })));
const AbsensiPage = lazy(() => import('@/pages/shared/AbsensiPage').then(m => ({ default: m.AbsensiPage })));
const TugasPage = lazy(() => import('@/pages/admin/TugasPage').then(m => ({ default: m.TugasPage })));
const PemetaanPage = lazy(() => import('@/pages/shared/PemetaanPage').then(m => ({ default: m.PemetaanPage })));
const NotifikasiPage = lazy(() => import('@/pages/shared/NotifikasiPage').then(m => ({ default: m.NotifikasiPage })));
const ProfilePage = lazy(() => import('@/pages/shared/ProfilePage').then(m => ({ default: m.ProfilePage })));
const RekapPenugasanPage = lazy(() => import('@/pages/shared/RekapPenugasanPage').then(m => ({ default: m.RekapPenugasanPage })));

const DetailPegawaiPage = lazy(() => import('@/pages/admin/DetailPegawaiPage').then(m => ({ default: m.DetailPegawaiPage })));
const BuatTugasPage = lazy(() => import('@/pages/shared/BuatTugasPage').then(m => ({ default: m.BuatTugasPage })));
const EditTugasPage = lazy(() => import('@/pages/shared/EditTugasPage').then(m => ({ default: m.EditTugasPage })));
const MonitoringTugasPage = lazy(() => import('@/pages/shared/MonitoringTugasPage').then(m => ({ default: m.MonitoringTugasPage })));
const UploadSuratPage = lazy(() => import('@/pages/admin/UploadSuratPage').then(m => ({ default: m.UploadSuratPage })));
const TemplateSuratPage = lazy(() => import('@/pages/admin/TemplateSuratPage').then(m => ({ default: m.TemplateSuratPage })));
const VerifikasiAbsensiPage = lazy(() => import('@/pages/shared/ApprovalCutiPage').then(m => ({ default: m.ApprovalCutiPage })));
const ArsipSuratLaporanPage = lazy(() => import('@/pages/shared/ArsipSuratLaporanPage').then(m => ({ default: m.ArsipSuratLaporanPage })));

export const AdminRoutes = () => {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="anggota" element={<AnggotaPage />} />
        
        {/* Pegawai / Template / Rekap */}
        <Route path="pegawai/detail" element={<DetailPegawaiPage />} />
        <Route path="template-surat" element={<TemplateSuratPage />} />
        <Route path="rekap-penugasan" element={<RekapPenugasanPage />} />
        
        {/* Absensi */}
        <Route path="absensi" element={<AbsensiPage />} />
        <Route path="absensi/verifikasi" element={<VerifikasiAbsensiPage />} />
        
        {/* Tugas / Penugasan */}
        <Route path="tugas" element={<TugasPage />} />
        <Route path="tugas/buat" element={<BuatTugasPage />} />
        <Route path="tugas/edit" element={<EditTugasPage />} />
        <Route path="tugas/monitoring" element={<MonitoringTugasPage />} />
        <Route path="monitoring" element={<Navigate to="/admin/tugas/monitoring" replace />} />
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
