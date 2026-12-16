# SIM-Penugasan (Sistem Informasi Manajemen Penugasan Pegawai)

[![React](https://img.shields.io/badge/React-19-blue.svg?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7+-blue.svg?logo=typescript)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.1+-purple.svg?logo=vite)](https://vitejs.dev/)
[![NestJS](https://img.shields.io/badge/NestJS-11+-red.svg?logo=nestjs)](https://nestjs.com/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4-38bdf8.svg?logo=tailwindcss)](https://tailwindcss.com/)
[![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748.svg?logo=prisma)](https://www.prisma.io/)

Sistem Informasi Manajemen Penugasan Pegawai (**SIM-Penugasan**) adalah aplikasi web untuk monitoring beban tugas, deteksi bentrokan jadwal, pencatatan penugasan manual (termasuk surat eksternal dari SINDE), arsip tugas per pegawai, serta pemetaan lokasi penugasan berbasis GIS (Leaflet).

---

## 📌 Fitur Utama Sistem

### 1. Access Control (RBAC — 2 Role Login)
Sistem memiliki 2 portal hak akses terpisah dengan autentikasi JWT:
* **Super Admin (`/super-admin/*`)**: Monitoring menyeluruh (Dashboard, Rekap Penugasan, Arsip, Pemetaan), pengelolaan penuh Data Pegawai (+ Import Massal Excel `.xls`, `.xlsx`, `.csv`), Kelola Akun (`ADMIN` / `SUPER_ADMIN`), serta Data POKJA.
* **Admin (`/admin/*`)**: Operasional monitoring harian: Dashboard, Cek Jadwal & Bentrokan Pegawai, Input Penugasan Manual (+ unggah berkas surat SINDE), Rekap Penugasan, Arsip & Rekap Tugas (+ unggah laporan), melihat Data Pegawai, dan Pemetaan.

### 2. Fitur Unggulan
* **Cek Jadwal & Deteksi Bentrokan Otomatis**: Memeriksa riwayat tugas dan mendeteksi bentrokan tanggal/jam pegawai sebelum penugasan dicatat atau dibuat di SINDE.
* **Input Penugasan Manual & Arsip Terpusat**: Pencatatan penugasan beserta berkas surat SINDE yang langsung masuk ke **Rekap Penugasan**, **Arsip & Rekap Tugas** (folder per pegawai), **Pemetaan**, dan **Dashboard**.
* **Data Pegawai & Import Massal Excel**: Pengelolaan data kepegawaian ringkas (**Nama**, **NIP**, **Golongan**, **Pangkat**, **Jabatan**) lengkap dengan unduh template `.xlsx` dan import `.xls`, `.xlsx`, `.csv` langsung ke database PostgreSQL.
* **Kelola Akun Terpisah**: Memilih pegawai dari Data Pegawai untuk diberikan akses akun login `ADMIN` atau `SUPER_ADMIN`, reset password, ubah role (mendukung pergantian Super Admin selama minimal 1 Super Admin aktif), serta cabut akses login tanpa menghapus data pegawai.
* **Peta Interaktif Sebaran Penugasan (Leaflet GIS)**: Visualisasi geografis lokasi penugasan pegawai secara *real-time* dengan filter semua data, per unit kerja, maupun per individu.
* **Sinkronisasi Database PostgreSQL**: Terhubung langsung antara Frontend React dan Backend NestJS melalui arsitektur `PenugasanContext` terpusat.

---

## 🛠️ Tech Stack & Pustaka

| Lapisan | Teknologi | Deskripsi |
| :--- | :--- | :--- |
| **Frontend Framework** | React 19, TypeScript | Antarmuka komponen modern dengan pengetikan ketat (*Type Safety*) |
| **Build Tool** | Vite 8.1+ | Bundler ultra-cepat dengan Hot Module Replacement (HMR) |
| **Routing** | React Router DOM v7 | Manajemen navigasi dan proteksi hak akses rute (*Guarded Routes*) |
| **Styling & UI** | Tailwind CSS v4, Lucide React | Desain antarmuka responsif dan ikonografi standar modern |
| **Peta & GIS** | Leaflet | Pustaka peta interaktif open-source |
| **Backend Framework** | NestJS v11 (Node.js) | Arsitektur backend modular berstandar industri |
| **Database ORM** | Prisma ORM | Pemetaan objek ke basis data yang aman dari SQL Injection |
| **HTTP Client** | Axios | Komunikasi data asinkron antara frontend dan backend |

---

## 🚀 Panduan Menjalankan Aplikasi

### 1. Clone Repositori
```bash
git clone https://github.com/tzkzyn/sim-penugasan.git
cd sim-penugasan
```

### 2. Menjalankan Backend (NestJS)
```bash
cd backend
cp .env.example .env # Sesuaikan DATABASE_URL, JWT_SECRET, dan TRUST_PROXY (opsional)
npm install
npm run start:dev
```
Backend berjalan di: `http://localhost:3001` (prefix endpoint: `/api`)

### 3. Menjalankan Frontend (React + Vite)
Buka terminal baru:
```bash
cd frontend
npm install
npm run dev
```
Frontend berjalan di: `http://localhost:5173/kp-26-sim-penugasan/`

---

## 👥 Autentikasi & Sumber Data Akun

Seluruh data pegawai dan akun login (`ADMIN` & `SUPER_ADMIN`) sepenuhnya diambil dari tabel `pegawai` pada database PostgreSQL (tidak ada akun *hardcoded* di kode backend). Akun login dikelola melalui menu **Kelola Akun** pada portal Super Admin. Kredensial demo tidak lagi ditampilkan atau diisikan otomatis pada halaman login.

> **Catatan Keamanan:** Saat `NODE_ENV=production`, backend menolak startup jika `JWT_SECRET` belum diisi, database PostgreSQL tidak dapat dihubungi, atau masih ada akun demo dengan password default. Password baru minimal 8 karakter dan wajib mengandung huruf serta angka.

---

## 📂 Struktur Modular Frontend (Pola 1)

Kode frontend dipisahkan per role (*Strict Per-Role Separation*) agar mudah dirawat dan ditambah fiturnya:

- `frontend/src/pages/<role>/` — Halaman utama masing-masing role (`admin`, `super-admin`, `approval`, `user`, `auth`) serta `shared/` untuk halaman bersama lintas role (`AdminDashboardPage`, `ArsipSuratLaporanPage`, `MonitoringTugasPage`, `RekapPenugasanPage`).
- `frontend/src/components/<role>/` — Sub-komponen, tab, form, dan modal khusus tiap role (`admin/`, `super-admin/`, `approval/`, `user/`).
- `frontend/src/components/ui/` — Komponen UI bersama lintas role (`A4WordEditorCanvas`, `CetakSuratTugasModal`, `DashboardAjuanDetailModal`, `signature-pad`, navbar/sidebar).
- `frontend/src/utils/` — Helper murni non-UI (generator HTML A4, geometri tanda tangan, normalisasi data API, dan ekspor/impor `.docx`).

Lihat detail lengkap struktur direktori di [ARCHITECTURE.md](./ARCHITECTURE.md) dan panduan pengembangan frontend di [frontend/README.md](./frontend/README.md).

---

## 📄 Lisensi
Hak Cipta © 2026 Tim Pengembang SIM-Penugasan. Dikembangkan untuk keperluan kedinasan dan kerja praktik.

