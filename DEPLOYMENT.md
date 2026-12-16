# Panduan Deployment & Konfigurasi Mode Production — SIM-Penugasan

Dokumen ini merangkum konfigurasi, pengaman runtime, dan langkah deployment **SIM-Penugasan** untuk server **production** dengan arsitektur:
- **PostgreSQL** di dalam container Docker (`docker-compose.yml`, port hanya terbuka ke `localhost`).
- **Backend (NestJS)** dijalankan di host/VPS menggunakan Node.js + **PM2** atau **systemd**.
- **Frontend (React + Vite)** hasil `npm run build` disajikan langsung oleh **Nginx** + HTTPS.

---

## 1. Perilaku Keamanan saat `NODE_ENV=production`

Saat variabel `NODE_ENV=production` aktif pada backend, mekanisme berikut berlaku otomatis:

1. **`JWT_SECRET` Wajib Terisi dan Kuat (`crypto.util.ts` & `main.ts`)**
   - Server menolak start jika `JWT_SECRET` kosong, hanya spasi, atau kurang dari 32 karakter.
2. **Penolakan Password Non-Hash (`crypto.util.ts` & `pegawai.repo.ts`)**
   - `verifyPassword()` menolak seluruh password yang belum berformat hash `scrypt:`.
   - Pembuatan akun baru via API mewajibkan password eksplisit minimal 8 karakter dengan kombinasi huruf dan angka.
3. **Proteksi Brute-Force Login & Proxy (`auth.service.ts`, `proxy-config.util.ts`)**
   - Lockout dua tingkat aktif (per IP+akun maks `3x`, per IP maks `15x` selama `30 detik`) dan cache menjaga entri yang masih terkunci saat cache penuh (`MAX_ATTEMPT_CACHE_SIZE = 500`, `HARD_MAX_ATTEMPT_CACHE_SIZE = 2000`).
   - Jika backend berjalan di belakang Nginx/Cloudflare, `TRUST_PROXY` wajib dikonfigurasi agar `req.ip` membaca IP klien asli.
4. **Pembatasan CORS (`main.ts`)**
   - Origin default hanya mengizinkan `localhost:5173`. Origin/domain HTTPS production wajib didaftarkan di `CORS_ORIGIN`.
5. **Fail-Closed Database & Kredensial Default (`prisma.service.ts`, `default-credentials.util.ts`)**
   - Backend menolak startup jika `DATABASE_URL` tidak valid, password database masih default, atau PostgreSQL tidak dapat dihubungi; fallback JSON lokal hanya untuk development.
   - Backend juga menolak startup jika masih menemukan akun demo dengan password default.

---

## 2. Konfigurasi Environment Backend (`backend/.env`)

Buat file `backend/.env` langsung di server target (jangan pernah di-commit ke Git):

```env
# Mode runtime server
NODE_ENV=production

# Port aplikasi NestJS
PORT=3001

# Koneksi PostgreSQL server target (ganti placeholder sesuai server Anda)
DATABASE_URL="postgresql://USER_DB:PASSWORD_DB_KUAT@127.0.0.1:5432/sim_penugasan?schema=public"

# Secret penandatangan JWT (WAJIB diisi nilai acak kuat, misal: openssl rand -hex 32)
JWT_SECRET=GANTI_DENGAN_SECRET_ACAK_MIN_32_BYTE

# Origin frontend yang diizinkan (pisahkan koma jika lebih dari satu, tanpa trailing slash)
CORS_ORIGIN=https://domain-instansi.example

# Aktifkan hanya jika backend di belakang reverse proxy (Nginx / Caddy / Cloudflare)
# Gunakan 1 untuk 1 hop reverse proxy, atau false / kosongkan jika diakses langsung.
TRUST_PROXY=1
```

> Pastikan PostgreSQL pada server production aktif dan dapat diakses sebelum layanan menerima trafik pengguna agar aplikasi tidak jatuh ke fallback penyimpanan JSON lokal.

---

## 3. Konfigurasi Frontend Production (`frontend/`)

Variabel lingkungan Vite (`VITE_*`) dibaca **saat `npm run build`**, bukan saat runtime browser.

### A. Endpoint API (`frontend/.env.production`)
Siapkan variabel lingkungan build sesuai domain production Anda:

```env
# Alamat endpoint API backend production yang diakses browser pengguna
VITE_API_URL=https://domain-instansi.example/api

# Opsional — hanya jika integrasi notifikasi/reset email EmailJS digunakan:
# VITE_EMAILJS_SERVICE_ID=...
# VITE_EMAILJS_TEMPLATE_ID=...
# VITE_EMAILJS_RESET_TEMPLATE_ID=...
# VITE_EMAILJS_PUBLIC_KEY=...
```

### B. Path Hosting (`base` pada `frontend/vite.config.ts`)
- Jika aplikasi diakses di root domain (`https://domain-instansi.example/`), atur `base: '/'` di `frontend/vite.config.ts` atau bangun dengan `npx vite build --base=/`.
- Jika diakses di sub-path (misal `/kp-26-sim-penugasan/`), pertahankan `base` yang sesuai beserta aturan `location` pada Nginx.

---

## 4. Database PostgreSQL (Docker) & Pengamanan Akun Awal

### A. Menjalankan PostgreSQL via Docker pada Server
Gunakan `docker-compose.yml` khusus **PostgreSQL**, dengan penyesuaian keamanan sebelum menjalankan `docker compose up -d`:

1. **Kunci port database ke localhost (`127.0.0.1:5432:5432`)** agar database tidak terbuka ke jaringan publik.
2. **Gunakan password database acak yang kuat** lewat `.env` di server (jangan memakai password bawaan development).

Contoh `docker-compose.yml` untuk server:
```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: sim_penugasan_postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: sim_penugasan
    ports:
      - "127.0.0.1:5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d sim_penugasan"]
      interval: 5s
      timeout: 5s
      retries: 10

volumes:
  postgres_data:
```

Perintah di server:
```bash
docker compose up -d
docker compose ps   # Pastikan status postgres = healthy
```

### B. Skema Database & Akun Awal
1. **Sinkronisasi Skema:**
   - Saat backend terhubung ke PostgreSQL, skema 6 tabel (`pegawai`, `surat_tugas`, `template_surat`, `pengajuan_cuti`, `pokja`, `notifikasi`) otomatis diinisialisasi dan password yang belum berformat `scrypt:` ditingkatkan ke hash `scrypt`.
   - Untuk sinkronisasi skema lewat Prisma CLI:
     ```bash
     cd backend
     npx prisma generate
     npx prisma migrate deploy
     ```
2. **Wajib Ganti Password Akun Seed Bawaan:**
   - Segera ganti seluruh password akun bawaan development setelah login pertama melalui menu **Profil** atau **Kelola Akun (`SUPER_ADMIN`)**.
3. **Bersihkan Data Uji (Opsional):**
   - Hapus data uji UAT / dummy development bila server production dimulai dengan data dinas bersih.

---

## 5. Reverse Proxy & HTTPS (Contoh Nginx)

Batas body parser Express di `backend/src/main.ts` adalah `20mb` (mendukung unggahan dokumen Base64 frontend hingga `10 MB`). Atur `client_max_body_size` Nginx sedikit lebih besar (`25M`).

Contoh konfigurasi Nginx (untuk `base: '/'` di root domain):

```nginx
server {
    listen 80;
    server_name domain-instansi.example;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name domain-instansi.example;

    # Sertifikat SSL (Let's Encrypt atau sertifikat resmi instansi)
    ssl_certificate     /path/to/fullchain.pem;
    ssl_certificate_key /path/to/privkey.pem;

    # Harus >= batas payload JSON backend (20mb)
    client_max_body_size 25M;

    # Hasil build frontend (frontend/dist)
    root /var/www/sim-penugasan/frontend/dist;
    index index.html;

    # Routing SPA React Router
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Proxy REST API ke Backend NestJS
    location /api/ {
        proxy_pass http://127.0.0.1:3001/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## 6. Build & Menjalankan Aplikasi di Server

### Backend (NestJS)
```bash
cd backend
npm ci --omit=dev || npm install
npx prisma generate
npm run build
NODE_ENV=production node dist/src/main
```
*(Disarankan memakai process manager seperti **PM2** atau **systemd** agar service otomatis menyala ulang setelah reboot.)*

### Frontend (React + Vite)
```bash
cd frontend
npm ci || npm install
npm run build
# Salin isi folder frontend/dist/ ke direktori root Nginx
```

---

## 7. Checklist Final Sebelum Go-Live

- [ ] `backend/.env` server berisi `NODE_ENV=production`, `DATABASE_URL` production, `JWT_SECRET` acak kuat, `CORS_ORIGIN` domain HTTPS resmi, dan `TRUST_PROXY` sesuai topologi proxy.
- [ ] File `.env` tidak pernah dimasukkan ke Git.
- [ ] HTTPS aktif penuh pada domain publik.
- [ ] `VITE_API_URL` dan `base` frontend sesuai dengan URL production saat menjalankan `npm run build`.
- [ ] Password database PostgreSQL production diganti dengan nilai acak kuat dan port database hanya di-bind ke `127.0.0.1`.
- [ ] Seluruh password akun bawaan development sudah diganti.
- [ ] Uji fungsi inti pasca-deploy (login per role, buat SPT, ACC pimpinan, cetak/Save as PDF, unggah laporan) serta pastikan data tersimpan ke PostgreSQL.
- [ ] Nonaktifkan/hapus workflow GitHub Pages (`.github/workflows/deploy.yml`) bila tidak dipakai.

