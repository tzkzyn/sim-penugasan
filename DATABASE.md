# Database Schema & Data Models (DATABASE.md)
## SIM-Penugasan

Dokumen ini menjelaskan struktur **4 tabel aktif** di PostgreSQL yang diinisialisasi dan dimigrasikan otomatis oleh [db-schema.util.ts](file:///home/lazy/Downloads/kp-26-sim-penugasan/backend/src/common/db-schema.util.ts) / [prisma.service.ts](file:///home/lazy/Downloads/kp-26-sim-penugasan/backend/src/prisma.service.ts) serta direpresentasikan pada [schema.prisma](file:///home/lazy/Downloads/kp-26-sim-penugasan/backend/prisma/schema.prisma).

---

### 1. Daftar Tabel Aktif di PostgreSQL (`public`)

| No | Nama Tabel | Fungsi Utama | Modul Backend |
| :--- | :--- | :--- | :--- |
| 1 | `pegawai` | Data master pegawai (`PEGAWAI`) sekaligus kredensial login akun (`SUPER_ADMIN`, `ADMIN`) | `modules/pegawai/`, `modules/auth/` |
| 2 | `surat_tugas` | Dokumen/riwayat penugasan, pelaksana, berkas surat SINDE, laporan, & metadata (`payload JSONB`) | `modules/tugas/` |
| 3 | `pokja` | Master data Kelompok Kerja (POKJA) | `modules/pokja/` |
| 4 | `notifikasi` | Riwayat pemberitahuan terkelompok per role (`target_role`) | `modules/notifikasi/` |

---

### 2. Spesifikasi Kolom Tabel

#### A. Tabel `pegawai`
* `id` (`VARCHAR(40)`, Primary Key)
* `nama` (`VARCHAR(120)`, Not Null)
* `nip` (`VARCHAR(25)`, Unique, Not Null)
* `golongan` (`VARCHAR(30)`, Nullable)
* `pangkat` (`VARCHAR(60)`, Nullable)
* `jabatan` (`VARCHAR(120)`, Not Null)
* `username` (`VARCHAR(50)`, Nullable)
* `password` (`VARCHAR(180)`, Not Null, default `''`): Disimpan dalam format hash `scrypt:<salt>:<hash>` untuk akun aktif (`ADMIN`/`SUPER_ADMIN`), kosong (`''`) untuk pegawai non-login (`PEGAWAI`), dan tidak pernah dikembalikan pada response `GET /api/pegawai`.
* `role` (`VARCHAR(20)`, Not Null, default `'PEGAWAI'`):
  * `SUPER_ADMIN`: Akses penuh (termasuk Kelola Akun, Data Pegawai, Data POKJA, dan seluruh monitoring).
  * `ADMIN`: Akses operasional (Dashboard, Rekap Penugasan, Input Manual, Arsip, Data Pegawai read-only, Pemetaan).
  * `PEGAWAI`: Data master pegawai untuk penugasan (tidak memiliki akses login web).
* `created_at` & `updated_at` (`TIMESTAMPTZ`, Not Null)

#### B. Tabel `surat_tugas`
* `id` (`VARCHAR(40)`, Primary Key)
* `nomor_surat` (`VARCHAR(80)`, Not Null)
* `perihal` (`VARCHAR(200)`, Not Null)
* `unit_kerja` (`VARCHAR(20)`, Not Null)
* `tanggal_mulai` & `tanggal_selesai` (`VARCHAR(15)`, Not Null)
* `lokasi_penugasan` (`VARCHAR(200)`, Not Null)
* `status` (`VARCHAR(30)`, Not Null): `DRAFT`, `VERIFIKASI_SUBBAGIAN`, `PERSETUJUAN_PIMPINAN`, `SURAT_TERBIT`, `DITOLAK` (input manual penugasan langsung tersimpan sebagai `SURAT_TERBIT`)
* `payload` (`JSONB`, Not Null): Menyimpan objek lengkap `AjuanSuratTugas` (termasuk `jamMulai`, `jamSelesai`, `pegawaiDitugaskan`, `lokasiSpesifik`, `koordinat`, `sumberBiaya`, `isExternalSinde`, `fileDraft*`, `fileLaporan*`, `terbitAt`).
* `created_at` & `updated_at` (`TIMESTAMPTZ`, Not Null)

#### C. Tabel `pokja`
* `id` (`VARCHAR(40)`, Primary Key)
* `kode` (`VARCHAR(20)`, Unique, Not Null)
* `nama` (`VARCHAR(120)`, Not Null)
* `created_at` & `updated_at` (`TIMESTAMPTZ`, Not Null)

#### D. Tabel `notifikasi`
* `id` (`VARCHAR(40)`, Primary Key)
* `target_role` (`VARCHAR(20)`, Not Null)
* `target_user_id` (`VARCHAR(80)`, Nullable)
* `target_nip` (`VARCHAR(40)`, Nullable)
* `title` (`VARCHAR(150)`, Not Null)
* `description` (`TEXT`, Not Null)
* `time_label` (`VARCHAR(40)`, Not Null)
* `unread` (`BOOLEAN`, Not Null)
* `category` (`VARCHAR(20)`, Not Null)
* `created_at` & `updated_at` (`TIMESTAMPTZ`, Not Null)
