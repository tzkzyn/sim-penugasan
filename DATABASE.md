# Database Schema & Data Models (DATABASE.md)
## SIM-Penugasan

Dokumen ini menjelaskan struktur 6 tabel aktif di PostgreSQL yang diinisialisasi otomatis oleh [prisma.service.ts](file:///home/lazy/Downloads/kp-26-sim-penugasan/backend/src/prisma.service.ts) dan direpresentasikan pada [schema.prisma](file:///home/lazy/Downloads/kp-26-sim-penugasan/backend/prisma/schema.prisma).

---

### 1. Daftar Tabel Aktif di PostgreSQL (`public`)

| No | Nama Tabel | Fungsi Utama | Modul Backend |
| :--- | :--- | :--- | :--- |
| 1 | `pegawai` | Data pegawai & kredensial login semua role (`SUPER_ADMIN`, `ADMIN`, `APPROVAL`, `USER`) | `modules/pegawai/`, `modules/auth/` |
| 2 | `surat_tugas` | Dokumen surat tugas, pelaksana, berkas laporan, tanda tangan, & riwayat workflow (`payload JSONB`) | `modules/tugas/` |
| 3 | `template_surat` | Template naskah surat tugas resmi (`INDIVIDU` / `KOLEKTIF`) | `modules/templates/` |
| 4 | `pengajuan_cuti` | Permohonan izin, sakit, & cuti tahunan pegawai beserta status persetujuan | `modules/cuti/` |
| 5 | `pokja` | Master data Kelompok Kerja (POKJA) | `modules/pokja/` |
| 6 | `notifikasi` | Riwayat pemberitahuan terkelompok per role (`target_role`) | `modules/notifikasi/` |

---

### 2. Spesifikasi Kolom Tabel

#### A. Tabel `pegawai`
* `id` (`VARCHAR(40)`, Primary Key)
* `nama` (`VARCHAR(120)`, Not Null)
* `nip` (`VARCHAR(25)`, Unique, Not Null)
* `unit_kerja` (`VARCHAR(20)`, Not Null): `RBI`, `Fastingkom`, `Kepeg`, `PM`
* `jabatan` (`VARCHAR(120)`, Not Null)
* `pangkat_golongan` (`VARCHAR(50)`, Nullable)
* `telepon` (`VARCHAR(20)`, Nullable)
* `email` (`VARCHAR(100)`, Nullable)
* `foto_avatar` (`TEXT`, Nullable)
* `username` (`VARCHAR(50)`, Nullable)
* `password` (`VARCHAR(180)`, Not Null): Disimpan dalam format hash `scrypt:<salt>:<hash>` (168 karakter) dan tidak pernah dikembalikan pada response `GET /api/pegawai`.
* `role` (`VARCHAR(20)`, Not Null): `SUPER_ADMIN`, `ADMIN`, `APPROVAL`, `USER` (ditampilkan di UI sebagai `PEGAWAI`).
* `created_at` & `updated_at` (`TIMESTAMPTZ`, Not Null)

#### B. Tabel `surat_tugas`
* `id` (`VARCHAR(40)`, Primary Key)
* `nomor_surat` (`VARCHAR(80)`, Not Null)
* `perihal` (`VARCHAR(200)`, Not Null)
* `unit_kerja` (`VARCHAR(20)`, Not Null)
* `tanggal_mulai` & `tanggal_selesai` (`VARCHAR(15)`, Not Null)
* `lokasi_penugasan` (`VARCHAR(200)`, Not Null)
* `status` (`VARCHAR(30)`, Not Null): `DRAFT`, `VERIFIKASI_SUBBAGIAN`, `PERSETUJUAN_PIMPINAN`, `SURAT_TERBIT`, `DITOLAK`
* `payload` (`JSONB`, Not Null): Menyimpan objek lengkap `AjuanSuratTugas` (termasuk `jamMulai`, `jamSelesai`, `pegawaiDitugaskan`, `dasarSurat*`, `sumberBiaya`, `fileLaporan*`, `ttd*`, dan `workflow`).
* `created_at` & `updated_at` (`TIMESTAMPTZ`, Not Null)

#### C. Tabel `template_surat`
* `id` (`VARCHAR(40)`, Primary Key)
* `nama_template` (`VARCHAR(150)`, Not Null)
* `kategori_template` (`VARCHAR(30)`, Not Null): `INDIVIDU` / `KOLEKTIF`
* `aktif` (`BOOLEAN`, Not Null)
* `payload` (`JSONB`, Not Null)
* `created_at` & `updated_at` (`TIMESTAMPTZ`, Not Null)

#### D. Tabel `pengajuan_cuti`
* `id` (`VARCHAR(40)`, Primary Key)
* `nip` (`VARCHAR(25)`, Not Null)
* `nama` (`VARCHAR(120)`, Not Null)
* `unit_kerja` (`VARCHAR(20)`, Not Null)
* `jenis` (`VARCHAR(20)`, Not Null): `CUTI`, `IZIN`, `SAKIT`, `DINAS_LUAR`
* `mulai` & `selesai` (`VARCHAR(15)`, Not Null)
* `status` (`VARCHAR(20)`, Not Null): `MENUNGGU`, `DISETUJUI`, `DITOLAK`
* `payload` (`JSONB`, Not Null)
* `created_at` & `updated_at` (`TIMESTAMPTZ`, Not Null)

#### E. Tabel `pokja`
* `id` (`VARCHAR(40)`, Primary Key)
* `kode` (`VARCHAR(20)`, Unique, Not Null)
* `nama` (`VARCHAR(120)`, Not Null)
* `created_at` & `updated_at` (`TIMESTAMPTZ`, Not Null)

#### F. Tabel `notifikasi`
* `id` (`VARCHAR(40)`, Primary Key)
* `target_role` (`VARCHAR(20)`, Not Null)
* `title` (`VARCHAR(150)`, Not Null)
* `description` (`TEXT`, Not Null)
* `time_label` (`VARCHAR(40)`, Not Null)
* `unread` (`BOOLEAN`, Not Null)
* `category` (`VARCHAR(20)`, Not Null)
* `created_at` & `updated_at` (`TIMESTAMPTZ`, Not Null)
