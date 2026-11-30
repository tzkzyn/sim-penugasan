import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PageLoader } from '@/components/ui/PageLoader';

const DashboardPage = lazy(() => import('@/pages/approval/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const ApprovalTugasPage = lazy(() => import('@/pages/approval/ApprovalTugasPage').then((m) => ({ default: m.ApprovalTugasPage })));
const ApprovalCutiPage = lazy(() => import('@/pages/shared/ApprovalCutiPage').then((m) => ({ default: m.ApprovalCutiPage })));
const SuratTugasPage = lazy(() => import('@/pages/approval/SuratTugasPage').then((m) => ({ default: m.SuratTugasPage })));
const RiwayatApprovalPage = lazy(() => import('@/pages/approval/RiwayatApprovalPage').then((m) => ({ default: m.RiwayatApprovalPage })));
const NotifikasiPage = lazy(() => import('@/pages/shared/NotifikasiPage').then((m) => ({ default: m.NotifikasiPage })));
const ProfilePage = lazy(() => import('@/pages/shared/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const ArsipSuratLaporanPage = lazy(() => import('@/pages/shared/ArsipSuratLaporanPage').then((m) => ({ default: m.ArsipSuratLaporanPage })));

export const ApprovalRoutes = () => {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<Navigate to="/approval/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="tugas" element={<Navigate to="/approval/approval-tugas" replace />} />
        <Route path="approval-tugas" element={<ApprovalTugasPage />} />
        <Route path="approval-cuti" element={<ApprovalCutiPage />} />
        <Route path="surat-tugas" element={<SuratTugasPage />} />
        <Route path="arsip" element={<ArsipSuratLaporanPage />} />
        <Route path="template-surat" element={<Navigate to="/approval/dashboard" replace />} />
        <Route path="riwayat-approval" element={<RiwayatApprovalPage />} />
        <Route path="notifikasi" element={<NotifikasiPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/approval/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
};
