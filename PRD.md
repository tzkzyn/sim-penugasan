# Product Requirements Document (PRD)
## SIM-Penugasan (Sistem Informasi Manajemen & Monitoring Penugasan Pegawai)

---

### 1. Latar Belakang & Masalah
Dalam operasional instansi, penerbitan surat dinas resmi dilakukan melalui sistem persuratan kementerian (**SINDE**). Namun sistem persuratan tersebut belum menyediakan pemantauan beban kerja dan deteksi bentrokan jadwal pegawai sebelum surat diterbitkan. Oleh karena itu dibutuhkan aplikasi pendukung untuk:
1. **Monitoring Beban & Bentrokan Jadwal Pegawai**: Memastikan pegawai tidak menerima penugasan ganda pada tanggal dan jam yang bentrok sebelum surat tugas dibuat di SINDE.
2. **Pencatatan Penugasan Manual & Arsip Terpusat**: Mencatat penugasan pegawai beserta berkas surat yang sudah diterbitkan oleh SINDE agar terdokumentasi rapi per pegawai.
3. **Pemantauan Spasial**: Memvisualisasikan sebaran lokasi penugasan pegawai di seluruh wilayah Indonesia secara interaktif.

---

### 2. Tujuan Produk (*Product Goals*)
1. Menyediakan fitur **Cek Jadwal Pegawai** dan **Deteksi Bentrokan Otomatis** berdasarkan nama/NIP dan rentang tanggal sebelum penugasan dicatat.
2. Menyediakan formulir **Input Penugasan Manual** (termasuk unggah berkas surat dari SINDE) yang langsung masuk ke **Rekap Penugasan**, **Arsip & Rekap Tugas**, **Pemetaan**, dan **Dashboard**.
3. Menyediakan pengelolaan **Data Pegawai** yang ringkas (**Nama**, **NIP**, **Golongan**, **Pangkat**, **Jabatan**) lengkap dengan **Import Massal dari Excel (`.xls`, `.xlsx`, `.csv`)** langsung ke database PostgreSQL.
4. Memisahkan manajemen **Data Pegawai** dari manajemen **Kelola Akun** (pemilihan pegawai untuk diberikan akses login `ADMIN` atau `SUPER_ADMIN`, ubah role, reset password, dan pencabutan akses).

---

### 3. Profil Pengguna & Peran (*User Personas & RBAC*)

| Peran (Role) | Tanggung Jawab Utama | Akses Halaman |
| :--- | :--- | :--- |
| **Super Admin** | Monitoring keseluruhan (Dashboard, Rekap Penugasan, Arsip, Pemetaan), manajemen penuh Data Pegawai (+ Import Excel), Kelola Akun (`ADMIN`/`SUPER_ADMIN`), dan Data POKJA. | `/super-admin/*` |
| **Admin** | Operasional monitoring penugasan: Dashboard, Rekap Penugasan (+ Input Penugasan Manual), Arsip & Rekap Tugas (+ unggah laporan), melihat Data Pegawai, dan Pemetaan. | `/admin/*` |

*(Catatan: Entri pegawai biasa di Data Pegawai memiliki role `PEGAWAI` sebagai data master pelaksana tugas tanpa akses login web.)*

---

### 4. Lingkup Fitur Utama (*Scope of Features*)

#### A. Modul Monitoring & Input Penugasan
* **Cek Jadwal & Bentrokan**: Pencarian nama/NIP pegawai dan rentang tanggal untuk melihat status tersedia/bentrok beserta riwayat jadwal penugasannya.
* **Input Penugasan Manual (Admin)**: Memilih satu atau lebih pegawai, mengisi kegiatan, unit kerja/POKJA, rentang tanggal & jam, domisili + lokasi spesifik, pembiayaan, serta mengunggah berkas surat dari SINDE; langsung tersimpan sebagai `SURAT_TERBIT`.
* **Rekap Penugasan Pegawai**: Grafik peringkat beban tugas pegawai, ringkasan per unit kerja & per jabatan, rincian penugasan per pegawai, serta ekspor ringkasan.
* **Arsip & Rekap Tugas**: Folder arsip per pegawai dan daftar semua penugasan terbit, detail penugasan, serta unggah/lihat laporan pelaksanaan tugas.

#### B. Modul Kepegawaian & Akun
* **Data Pegawai**: Menyimpan dan mengelola data pegawai (**Nama**, **NIP**, **Golongan**, **Pangkat**, **Jabatan**), termasuk **Import Massal Excel (`.xls`, `.xlsx`, `.csv`)** dengan preview validasi baris sebelum masuk ke database.
* **Kelola Akun (Super Admin)**: Memilih pegawai dari Data Pegawai untuk diberikan akses akun (`ADMIN` / `SUPER_ADMIN`), mengubah role (mendukung pergantian Super Admin selama minimal 1 Super Admin aktif), mereset password, dan mencabut akses login tanpa menghapus data pegawai.
* **Data POKJA**: Pengelolaan master unit kerja / POKJA.

#### C. Modul Geospasial
* **Pemetaan Interaktif Leaflet**: Pin lokasi penugasan dengan filter semua data, per unit kerja, atau per individu pegawai.
