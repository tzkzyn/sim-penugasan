# System Architecture & Directory Structure (ARCHITECTURE.md)
## SIM-Penugasan

Dokumen ini menjelaskan arsitektur aplikasi *full-stack* **SIM-Penugasan**, struktur direktori, serta alur komunikasi data antar lapisan.

---

### 1. Gambaran Umum Arsitektur (*High-Level Architecture*)

Aplikasi dibangun menggunakan pola **Decoupled Client-Server**:
* **Frontend (SPA):** React 19 + TypeScript + Vite + Tailwind CSS v4.
* **Backend (REST API):** NestJS 11 + TypeScript + PostgreSQL (`postgres` client & skema Prisma) dengan cadangan penyimpanan JSON lokal.

```mermaid
flowchart TB
    subgraph Client ["Frontend (React 19 SPA - Vite)"]
        UI["Pages & Components (Admin & Super Admin)"]
        Context["PenugasanContext & AuthContext"]
        Axios["apiService (Axios + JWT Interceptor)"]
    end

    subgraph Server ["Backend (NestJS REST API)"]
        Auth["AuthModule & JWT AuthGuard"]
        Tugas["TugasModule (Monitoring, Input Manual & Arsip)"]
        Pegawai["PegawaiModule (Data Pegawai, Bulk Import & Kelola Akun)"]
        SupportMod["PokjaModule & NotifikasiModule"]
        Prisma["PrismaService & PostgreSQL Repositories"]
    end

    DB[("PostgreSQL Database (4 Tabel)")]

    UI --> Context
    Context --> Axios
    Axios -- "HTTP REST + Bearer JWT (/api/*)" --> Auth
    Auth --> Tugas & Pegawai & SupportMod
    Tugas & Pegawai & SupportMod --> Prisma
    Prisma --> DB
```

---

### 2. Struktur Direktori (*Directory Structure*)

```text
kp-26-sim-penugasan/
├── backend/                        # Server REST API NestJS
│   ├── prisma/
│   │   └── schema.prisma           # Definisi 4 model tabel PostgreSQL
│   └── src/
│       ├── common/                 # Repository & skema DB (db-entities, db-schema.util, pegawai.repo, tugas.repo, dll.)
│       ├── modules/
│       │   ├── auth/               # Login (NIP/Username), JWT Guard, Ganti Password, Crypto scrypt
│       │   ├── notifikasi/         # Notifikasi per role
│       │   ├── pegawai/            # CRUD Data Pegawai, Bulk Import Excel, & Kelola Akun
│       │   ├── pokja/              # CRUD Master POKJA / Unit Kerja
│       │   └── tugas/              # Monitoring Penugasan, Deteksi Bentrok Jadwal, Input Manual, & Arsip
│       ├── app.module.ts
│       ├── main.ts
│       └── prisma.service.ts
│
├── frontend/                       # Aplikasi Web React + Vite
│   └── src/
│       ├── api/                    # Konfigurasi Axios & apiService
│       ├── components/             # Komponen UI (admin, map, penugasan, super-admin, ui)
│       │   ├── penugasan/          # InputPenugasanManualModal, CekKetersediaanPegawaiPanel, TopPegawaiChart, dll.
│       │   └── ui/                 # AdminSidebarMenu, DashboardAjuanDetailModal, DashboardWidgets, dll.
│       ├── context/                # AuthContext & PenugasanContext (Single Source of Truth)
│       ├── data/                   # Data referensi wilayah & konstanta warna unit
│       ├── hooks/                  # Custom hooks (useAuth, usePokja, useRoleNotifications, useWilayahIndonesia, dll.)
│       ├── layouts/                # AdminLayout & SuperAdminLayout
│       ├── pages/
│       │   ├── admin/              # Halaman khusus Admin (UploadSuratPage)
│       │   ├── auth/               # LoginPage
│       │   ├── shared/             # Halaman bersama (AdminDashboardPage, RekapPenugasanPage, ArsipSuratLaporanPage, AnggotaPage, PemetaanPage, NotifikasiPage, ProfilePage, EditTugasPage)
│       │   └── super-admin/        # Portal Super Admin (AkunPage, TambahAnggotaPage + Import Excel, EditAnggotaPage, HapusAnggotaPage, PokjaPage)
│       ├── routes/                 # AppRoutes, ProtectedRoute, AdminRoutes, SuperAdminRoutes
│       ├── types/                  # Definisi tipe TypeScript (index.ts)
│       └── utils/                  # Helper (excelImport, formatter, penugasanHelpers, dll.)
│
└── docker-compose.yml              # Kontainer PostgreSQL 16 Alpine
```

---

### 3. Manajemen State & Autentikasi

1. **AuthContext (`frontend/src/context/AuthContext.tsx`):**
   * Menyimpan sesi akun aktif (`ADMIN` atau `SUPER_ADMIN`) dan token JWT (`sim_penugasan_jwt`).
2. **PenugasanContext (`frontend/src/context/PenugasanContext.tsx`):**
   * *Single Source of Truth* untuk daftar penugasan (`tasks`), data master pegawai & akun (`pegawaiList`), mutasi CRUD, serta bulk import pegawai dari Excel (`importPegawaiBulk`).
3. **Proteksi Rute (`ProtectedRoute.tsx`):**
   * Memastikan hanya role `ADMIN` dan `SUPER_ADMIN` yang dapat mengakses rute masing-masing (`/admin/*` dan `/super-admin/*`).
