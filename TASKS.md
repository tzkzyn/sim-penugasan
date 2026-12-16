# Tasks & Development Roadmap (TASKS.md)
## SIM-Penugasan

Dokumen ini mencatat status terkini fitur, penyederhanaan arsitektur, dan kesiapan aplikasi **SIM-Penugasan**.

---

### Status Ringkas Proyek
* **Tahap Saat Ini:** Siap Uji Coba Akhir & Deployment (Branch `dev`)
* **Kompilasi Frontend (Vite + TypeScript):** ✅ **Lulus 100% (`tsc -b && vite build`, Exit Code: 0)**
* **Kompilasi & Unit Test Backend (NestJS + Jest):** ✅ **Lulus 100% (`7 suites / 44 tests passed`, Exit Code: 0)**

---

### Riwayat Penyelesaian Utama
- [x] **Konsolidasi ke 2 Role Login (`SUPER_ADMIN` & `ADMIN`)**: Menghapus role `USER` dan `APPROVAL`, modul Cuti, Presensi/Absensi, Template Surat, dan Buat Surat Tugas di web maupun database.
- [x] **Fokus Monitoring & Input Penugasan Manual (SINDE)**: Menambahkan fitur Cek Jadwal & Bentrokan Pegawai, Input Penugasan Manual yang langsung berstatus `SURAT_TERBIT` ke Arsip & Rekap Penugasan, grafik beban tugas pegawai, dan detail penugasan tanpa workflow approval.
- [x] **Pemisahan Data Pegawai & Kelola Akun**:
  - Data Pegawai (`PEGAWAI`) disederhanakan hanya menyimpan **Nama**, **NIP**, **Golongan**, **Pangkat**, dan **Jabatan** di form maupun tabel `pegawai` PostgreSQL.
  - Menambahkan **Import Massal Excel (`.xls`, `.xlsx`, `.csv`)** dengan unduh template `.xlsx`, deteksi header otomatis (aman jika ada kolom `No`), preview data, dan endpoint bulk insert `POST /api/pegawai/bulk`.
  - Menghapus akun bawaan hardcoded (`DEFAULT_PEGAWAI_SEED`) sehingga seluruh data murni ditarik dari database.
  - Kelola Akun memilih pegawai dari Data Pegawai untuk diaktifkan sebagai `ADMIN` / `SUPER_ADMIN`, mendukung reset password, pencabutan akses login, serta pergantian `SUPER_ADMIN` selama minimal 1 `SUPER_ADMIN` aktif.

---

### Langkah Selanjutnya
- [ ] Uji coba end-to-end dengan PostgreSQL aktif pada skema tabel `pegawai` terbaru (`nama`, `nip`, `golongan`, `pangkat`, `jabatan`).
- [ ] Merge branch `dev` ke `main` setelah review dan uji coba selesai.
