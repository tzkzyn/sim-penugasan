# Technical Architecture & Tech Stack (ARCHITECTURE.md)
## SIM-Penugasan

---

### 1. Gambaran Umum Arsitektur (*High-Level Architecture*)

Sistem dibangun menggunakan pola **Client-Server terpisah (Decoupled Architecture)**:
* **Frontend**: Single Page Application (SPA) berbasis **React 19**, **TypeScript**, **Vite**, dan **Tailwind CSS v4**.
* **Backend**: RESTful API berbasis **NestJS 11** (prefix `/api`, RBAC Guard `@Roles`, keamanan header HTTP) dengan **Prisma Schema**, driver **PostgreSQL (`postgres.js`)**, dan *fallback* penyimpanan JSON lokal saat database nonaktif.

```mermaid
flowchart TD
    subgraph Client["Klien Web Browser (Frontend React 19)"]
        UI["Antarmuka Pengguna (UI Pages, Hooks & Layouts)"]
        AuthCtx["AuthContext (Manajemen Sesi JWT & Role RBAC)"]
        TaskCtx["PenugasanContext (Single Source of Truth)"]
        APIService["apiService.ts (Axios HTTP Client)"]

        UI --> AuthCtx
        UI --> TaskCtx
        TaskCtx --> APIService
    end

    subgraph Server["Layanan Server (Backend NestJS)"]
        APIRoute["/api Endpoints & AuthGuard"]
        AuthMod["AuthModule (JWT & Lockout)"]
        TugasMod["Tugas, Pegawai & Templates Modules"]
        SupportMod["Cuti, Pokja & Notifikasi Modules"]
        RepoLayer["PrismaService & common/*.repo.ts"]

        APIRoute --> AuthMod
        APIRoute --> TugasMod
        APIRoute --> SupportMod
        AuthMod --> RepoLayer
        TugasMod --> RepoLayer
        SupportMod --> RepoLayer
    end

    subgraph Storage["Penyimpanan Data"]
        DB[("PostgreSQL / Fallback *_storage.json")]
        RepoLayer --> DB
    end

    APIService <-->|"HTTP / JSON REST API"| APIRoute
```

---

### 2. Struktur Direktori Proyek (*Directory Structure*)

```text
kp-26-sim-penugasan/
├── backend/                        # Backend Server (NestJS)
│   ├── src/
│   │   ├── common/                 # Lapisan Data & Repository Modular (db-entities, db-schema.util, db-jsonb.helper, db-primary.repos, db-secondary.repos, json-file.store, pegawai.repo, proxy-config.util, template.repo, tugas.repo)
│   │   ├── modules/
│   │   │   ├── auth/               # Autentikasi JWT (JWT_SECRET wajib di prod), RBAC Guard (@Roles), crypto scrypt, brute-force lockout tahan eviction
│   │   │   ├── cuti/               # Controller & Service Pengajuan Cuti/Izin
│   │   │   ├── notifikasi/         # Controller & Service Notifikasi Lintas Role
│   │   │   ├── pegawai/            # Controller & Service Master Pegawai & Profil (sanitasi field sensitif untuk USER)
│   │   │   ├── pokja/              # Controller & Service Master Unit Kerja / POKJA
│   │   │   ├── templates/          # Controller & Service Template Surat Resmi
│   │   │   └── tugas/              # Controller & Service CRUD Surat Tugas, Validasi Transisi Status, Sanitasi Payload & Pelaporan
│   │   ├── prisma.service.ts       # Koneksi PostgreSQL, inisialisasi skema & koordinator repository
│   │   ├── app.module.ts           # Root Module & Global AuthGuard NestJS
│   │   └── main.ts                 # Entrypoint server (Port 3001, prefix /api, TRUST_PROXY kondisional, security headers)
│   ├── prisma/
│   │   └── schema.prisma           # Skema Basis Data Prisma
│   ├── .env.example                # Templat konfigurasi env (PORT, DATABASE_URL, JWT_SECRET, TRUST_PROXY)
│   └── package.json
│
├── frontend/                       # Frontend Web (React 19 + Vite)
│   ├── src/
│   │   ├── api/
│   │   │   ├── apiService.ts       # Integrasi pemanggilan endpoint backend terpusat
│   │   │   └── axiosInstance.ts    # Konfigurasi dasar Axios + interceptor token JWT
│   │   ├── components/
│   │   │   ├── admin/              # Sub-komponen, form, tab & modal khusus Admin
│   │   │   ├── approval/           # Modal konfirmasi, modal tolak & editor template Approval
│   │   │   ├── super-admin/        # Modal penugasan & ajuan khusus Super Admin
│   │   │   ├── user/               # Navbar/sidebar User, modal ajuan & tab presensi
│   │   │   ├── penugasan/          # Komponen penugasan bersama (DraftAjuanModal, PemetaanFilterBar, ArsipLaporanPreviewModal)
│   │   │   ├── calendar/           # Kalender penugasan (PenugasanCalendar)
│   │   │   ├── map/                # Peta sebaran penugasan (Leaflet)
│   │   │   └── ui/                 # Komponen UI bersama (A4WordEditorCanvas, CetakSuratTugasModal, CheckboxDropdown, DocxPreviewViewer, ErrorBoundary, KalenderRekapDinasModal, PageLoader, DashboardAjuanDetailModal, AdminSidebarMenu, AdminTopNavbar)
│   │   ├── hooks/                  # Custom hooks terpusat (useAuth, useAjuanTableFilter, useBuatTugasAutosave, usePemetaanFilter, usePengajuanCuti, usePokja, usePresensiStorage, useRoleNotifications, useWilayahIndonesia)
│   │   ├── utils/                  # Helper murni (formatter, penugasanHelpers, penugasanNormalizers, suratHtmlHelpers, suratSignatureHelpers, docxImport, docxExport, docxZip.util, emailService)
│   │   ├── context/
│   │   │   ├── AuthContext.tsx     # Otentikasi JWT & penyimpanan role pengguna
│   │   │   └── PenugasanContext.tsx # State terpusat penugasan, pegawai & template
│   │   ├── data/
│   │   │   └── dummyData.ts        # Struktur data fallback awal & konstanta warna unit
│   │   ├── layouts/
│   │   │   ├── AdminLayout.tsx     # Shell layout Admin & Super Admin
│   │   │   ├── AuthLayout.tsx      # Shell layout halaman autentikasi
│   │   │   └── UserLayout.tsx      # Shell layout Pegawai & Approval
│   │   ├── pages/
│   │   │   ├── admin/              # Portal Admin Operasional (Tugas, Upload Surat, Template Surat, Detail Pegawai)
│   │   │   ├── approval/           # Portal Pimpinan (Dashboard, Approval Tugas, Riwayat, Surat Tugas)
│   │   │   ├── auth/               # Halaman Login & Lupa Password
│   │   │   ├── shared/             # Halaman bersama lintas role (AdminDashboardPage, AbsensiPage, AnggotaPage, ApprovalCutiPage, ArsipSuratLaporanPage, BuatTugasPage, EditTugasPage, MonitoringTugasPage, NotifikasiPage, PemetaanPage, ProfilePage, RekapPenugasanPage)
│   │   │   ├── super-admin/        # Portal Master Super Admin (Akun, Pokja, Anggota, Tugas)
│   │   │   └── user/               # Portal Pegawai (Dashboard, Tugas, Cuti, Laporan, Upload Surat)
│   │   ├── routes/
│   │   │   ├── AppRoutes.tsx       # Root Router
│   │   │   ├── ProtectedRoute.tsx  # Guard hak akses berbasis role
│   │   │   ├── AdminRoutes.tsx
│   │   │   ├── ApprovalRoutes.tsx
│   │   │   ├── SuperAdminRoutes.tsx
│   │   │   └── UserRoutes.tsx
│   │   ├── types/
│   │   │   └── index.ts            # Definisi Type & Interface TypeScript
│   │   ├── index.css               # Styling global Tailwind CSS v4 & @media print A4
│   │   └── main.tsx                # Entrypoint React
│   └── package.json
│
├── PRD.md                          # Dokumen Persyaratan Produk
├── DESIGN.md                       # Panduan Desain & Antarmuka
├── ARCHITECTURE.md                 # Dokumen Arsitektur Sistem
├── DATABASE.md                     # Skema & Relasi Basis Data
├── AGENTS.md                       # Standar Penulisan Kode & Panduan Kolaborasi
├── TASKS.md                        # Roadmap & Rincian Tugas Pengerjaan
└── README.md                       # Ringkasan Proyek & Panduan Setup
```

---

### 3. Alur Manajemen Data (*State Management & Data Flow*)

1. **Autentikasi & RBAC (`AuthContext.tsx`)**:
   * Menyimpan sesi akun yang sedang aktif, role (`SUPER_ADMIN`, `ADMIN`, `APPROVAL`, `USER`), unit kerja, serta data NIP/Jabatan.
   * `ProtectedRoute.tsx` memeriksa apakah user memiliki hak akses terhadap rute yang dituju; jika tidak, otomatis dialihkan ke dashboard perannya masing-masing.

2. **Sinkronisasi Tugas (`PenugasanContext.tsx`)**:
   * Menjadi satu-satunya sumber data tugas dinas (*Single Source of Truth*).
   * Ketika pegawai membuat draf tugas di portal User $\rightarrow$ data disimpan via API $\rightarrow$ state otomatis tersinkronisasi $\rightarrow$ tugas langsung muncul di portal Approval pimpinan.
   * Ketika pimpinan mengklik *Setujui* atau *Tolak* $\rightarrow$ status tugas (`SURAT_TERBIT` atau `DITOLAK`) diperbarui via API $\rightarrow$ status di layar User langsung terbit dan pin lokasi di peta Admin langsung aktif.

3. **Komunikasi API & Safe Fallback (`apiService.ts`)**:
   * Menggunakan instance Axios dengan base URL `/api`.
   * Dilengkapi mekanisme *fallback* otomatis: jika backend offline/dalam tahap pemeliharaan, sistem tetap berjalan mulus menggunakan cadangan memori lokal sehingga antarmuka tidak *crash*.

