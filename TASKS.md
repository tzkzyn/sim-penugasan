# Tasks & Development Roadmap (TASKS.md)
## SIM-Penugasan

Dokumen ini memetakan rincian tahapan pengerjaan proyek dari awal, status penyelesaian setiap fitur, hingga langkah-langkah berikutnya (*upcoming tasks*) agar pengembang dan asisten AI memiliki panduan kerja yang terstruktur.

---

### Status Ringkas Proyek
* **Tahap Saat Ini:** Tahap Uji Coba & Hardening Keamanan (Branch `dev`)
* **Kompilasi Frontend (Vite + TypeScript):** ✅ **Lulus 100% (Exit Code: 0)**
* **Kompilasi & Unit Test Backend (NestJS + Jest):** ✅ **Lulus 100% (`9 suites / 49 tests passed`, Exit Code: 0)**

---

### Roadmap Pengerjaan & Rincian Tugas

#### 🏁 Fase 1: Analisis Sistem & Identifikasi Gap (SELESAI ✅)
- [x] Analisis mendalam seluruh repositori `frontend` dan `backend`.
- [x] Menemukan rute-rute *dead link* dan tombol yang belum terpasang fungsinya.
- [x] Menyusun dokumen laporan analisis awal di `Hasil_analisis.txt`.

#### 🏁 Fase 2: Perbaikan Routing & Hak Akses (RBAC) (SELESAI ✅)
- [x] Memperbaiki `ProtectedRoute.tsx` untuk mengevaluasi hak akses role `APPROVAL` dan `USER` secara ketat.
- [x] Memperbaiki rute submenu tugas pegawai:
  - `/user/tugas/pengajuan` (Pengajuan & status tugas pegawai)
  - `/user/tugas/laporan` (Rekapitulasi jam tugas / JP)
- [x] Mengaktifkan rute presensi dan pengajuan cuti pegawai (`/user/absensi/cuti`).
- [x] Memperbaiki tautan tombol *"Lihat Semua"* di Dashboard Approval agar tidak mental ke dashboard.
- [x] Mengaktifkan rute peta sebaran tugas interaktif Leaflet di portal pegawai (`/user/pemetaan`).

#### 🏁 Fase 3: Fungsionalitas Halaman Placeholder & Aksi Tombol (SELESAI ✅)
- [x] Mengganti teks placeholder `StatusApprovalPage.tsx` menjadi stepper visual 4 tahap approval (lalu dikonsolidasikan ke `pages/user/TugasPage.tsx`).
- [x] Mengganti teks placeholder `UploadSuratPage.tsx` di User menjadi formulir upload laporan tugas riil.
- [x] Memperbaiki tombol *"Simpan & Unggah Dokumen"* di Admin `UploadSuratPage.tsx` dengan menambahkan handler `handleSubmitUpload`.
- [x] Mengaktifkan tombol *"Setujui"* dan *"Tolak"* di `ApprovalTugasPage.tsx` agar memutasi status tugas secara riil.
- [x] Membangun halaman arsip surat tugas (`SuratTugasPage.tsx`) dan log riwayat keputusan (`RiwayatApprovalPage.tsx`).
- [x] Membangun pusat notifikasi dinamis per peran di `NotifikasiPage.tsx`.

#### 🏁 Fase 4: Integrasi Data Real-Time & Arsitektur Terpusat (SELESAI ✅)
- [x] Membangun `PenugasanContext.tsx` di root aplikasi sebagai *Single Source of Truth*.
- [x] Mengintegrasikan `apiService.ts` untuk pemanggilan REST API backend NestJS (`/api/tugas`, `/api/dashboard`, `/api/absensi`).
- [x] Mengaktifkan mekanisme *safe fallback* otomatis agar aplikasi tetap berjalan lancar saat backend offline.
- [x] Memastikan pengajuan tugas oleh Pegawai seketika muncul di layar Approval Pimpinan secara *real-time*.

#### 🏁 Fase 5: Fitur Cetak SPT & Editor Dokumen di Web (SELESAI ✅)
- [x] Membuat komponen modal naskah dinas resmi: `CetakSuratTugasModal.tsx`.
- [x] Menata styling naskah resmi Pemda DIY Diskominfo (Kop Surat, Nomor SPT, Menimbang/Dasar, Tabel Pegawai, TTD & QR Verifikasi Digital).
- [x] Menambahkan aturan cetak `@media print` A4 Portrait di `index.css` (otomatis menyembunyikan navigasi web).
- [x] Memasang tombol *"Cetak SPT"* di 4 portal (Approval, Super Admin, Admin, dan Pegawai).
- [x] Membangun fitur **Editor Dokumen Langsung di Web** pada form pengajuan draf dengan template SPT dan Nota Usulan otomatis.

#### 🏁 Fase 6: Penyempurnaan Basis Data & Indikator Visual (SELESAI ✅)
- [x] Memperkaya basis data master pegawai menjadi 8 personil lengkap lintas 4 unit kerja (`RBI`, `Fastingkom`, `Kepeg`, `PM`).
- [x] Menambahkan profil **Ibu Hj. Anita Purnamasari, S.Kom., M.T.** sebagai koordinator dan pembimbing teknis.
- [x] Menambahkan penanda visual merah menyala (*attention indicators*) untuk status `TERLAMBAT`, `ALFA`, dan `DITOLAK`.
- [x] Menyusun dokumen rancangan konsultasi teknis di `lembar_konsultasi_teknis_anita_purnamasari.md`.

#### 🏁 Fase 7: Modularisasi Kode, Persistensi PostgreSQL & Hardening Keamanan (SELESAI ✅)
- [x] Mengkonsolidasikan halaman bersama ke `frontend/src/pages/shared/`, custom hooks ke `frontend/src/hooks/`, dan utilitas bersama ke `frontend/src/utils/`.
- [x] Mengintegrasikan 6 tabel PostgreSQL dengan skema Prisma serta cadangan JSON lokal (`backend/src/common/*.ts`), plus master POKJA dinamis (`usePokja`).
- [x] Memperketat aturan akses `DRAFT` (khusus `ADMIN`), mengunci `SUPER_ADMIN`/`APPROVAL` dari daftar pelaksana tugas, serta mengecualikan `DRAFT` dari halaman arsip.
- [x] Hardening autentikasi & otorisasi backend: wajib `JWT_SECRET` di production, hashing `scrypt`, brute-force lockout per IP+akun yang melindungi entri terkunci saat cache penuh, `TRUST_PROXY` kondisional di `main.ts`, validasi transisi status di `TugasService`, serta sanitasi PII/password pada `/api/pegawai` dan payload `surat_tugas`.
- [x] Melengkapi unit test backend (`9 suites / 49 tests` Jest) dan verifikasi build production frontend & backend.

---

### 📋 Tugas Mendatang (*Upcoming Tasks*)

#### ⏳ Tahap Selanjutnya: Uji Coba & Deployment
- [x] **Uji Coba Pengguna (User Acceptance Testing / UAT — Alur Web & Pratinjau Cetak)**:
  - [x] Uji alur lintas 4 role (`SUPER_ADMIN`, pembuatan draf/ajuan tim oleh `ADMIN` $\rightarrow$ ACC oleh `APPROVAL` $\rightarrow$ verifikasi penerbitan & pratinjau cetak SPT kolektif di portal `USER`).
  - [ ] Uji cetak fisik dokumen SPT ke printer atau *Save as PDF* di dialog sistem browser oleh pengguna akhir.
- [ ] **Deployment Staging / Production**:
  - Menjalankan migrasi database server target dan mengisi environment variabel produksi (`DATABASE_URL`, `JWT_SECRET`, `TRUST_PROXY`) di `.env`.
  - Merapikan commit dan menggabungkan (*merge*) branch `dev` ke branch `main` setelah review disetujui.

