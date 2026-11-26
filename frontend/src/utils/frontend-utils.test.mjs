import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const frontendSrcDir = path.resolve(currentDir, '..');
const frontendRequire = createRequire(path.resolve(frontendSrcDir, '../package.json'));
const ts = frontendRequire('typescript');

const resolveTsCandidate = (basePath) => {
  for (const candidate of [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    path.join(basePath, 'index.ts'),
  ]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const resolved = resolveTsCandidate(path.resolve(frontendSrcDir, specifier.slice(2)));
      if (resolved) return nextResolve(resolved, context);
    } else if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.startsWith('file://')
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const resolved = resolveTsCandidate(path.resolve(parentDir, specifier));
      if (resolved) return nextResolve(resolved, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith('file://') && (url.endsWith('.ts') || url.endsWith('.tsx'))) {
      const source = fs.readFileSync(fileURLToPath(url), 'utf8');
      const transpiled = ts.transpileModule(source, {
        fileName: fileURLToPath(url),
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2023,
          jsx: ts.JsxEmit.ReactJSX,
        },
      });
      return { format: 'module', shortCircuit: true, source: transpiled.outputText };
    }
    return nextLoad(url, context);
  },
});

const formatter = await import('./formatter.ts');
const penugasanHelpers = await import('./penugasanHelpers.ts');

void test('Unit Test Utilitas Frontend', async (t) => {
  await t.test('formatter.ts: tanggal lokal bebas pergeseran UTC', () => {
    const earlyMorningLocal = new Date(2026, 10, 23, 0, 5, 0);
    assert.equal(formatter.toIsoDateString(earlyMorningLocal), '2026-11-23');

    const yearEnd = new Date(2026, 11, 31, 0, 5, 0);
    yearEnd.setDate(yearEnd.getDate() + 1);
    assert.equal(formatter.toIsoDateString(yearEnd), '2027-01-01');

    const parsed = formatter.parseLocalDate('2026-11-23');
    assert.ok(parsed);
    assert.equal(parsed.getFullYear(), 2026);
    assert.equal(parsed.getMonth(), 10);
    assert.equal(parsed.getDate(), 23);
    assert.equal(formatter.parseLocalDate('bukan-tanggal'), null);
  });

  await t.test('formatter.ts: format rentang tanggal, lokasi, dan role routing', () => {
    assert.equal(formatter.formatDate(undefined, '-'), '-');
    assert.equal(formatter.formatDate('invalid', '-'), 'invalid');
    assert.equal(formatter.formatShortDate('2026-11-23'), '23/11/2026');
    assert.equal(formatter.formatDateRange('2026-11-23', '2026-11-23'), '23/11/2026');
    assert.equal(
      formatter.formatDateRange('2026-11-23', '2026-11-25'),
      '23/11/2026 s/d 25/11/2026',
    );

    assert.equal(formatter.formatLokasiDisplay('  '), '');
    assert.equal(formatter.formatLokasiDisplay('Kota Bandung'), 'Kota Bandung, Jawa Barat');
    assert.equal(
      formatter.formatLokasiDisplay('Kota Cimahi, Jawa Barat'),
      'Kota Cimahi, Jawa Barat',
    );
    assert.equal(
      formatter.formatLokasiDisplay('KABUPATEN NIAS, SUMATERA UTARA'),
      'KABUPATEN NIAS, SUMATERA UTARA',
    );
    assert.equal(
      formatter.formatLokasiDisplay('KOTA JAKARTA TIMUR, DKI JAKARTA'),
      'KOTA JAKARTA TIMUR, DKI JAKARTA',
    );
    assert.equal(
      formatter.formatLokasiKhusus('Kabupaten MANDAILING NATAL, SUMATERA UTARA'),
      'Kabupaten MANDAILING NATAL, SUMATERA UTARA',
    );
    assert.equal(
      formatter.getDisplayFirstName('Hj. Anita Purnamasari, S.Kom., M.T.', 'Admin'),
      'Anita',
    );
    assert.equal(
      formatter.getDisplayFirstName('Dr. H. Bambang Setiawan', 'Admin'),
      'Bambang',
    );
    assert.equal(formatter.getInitials('Taryadi'), 'TA');
    assert.equal(formatter.getInitials('Hj. Anita Purnamasari, S.Kom., M.T.'), 'AP');
    assert.equal(formatter.sanitizeCustomAvatar('/kp-26-sim-penugasan/pp-navbar-2.jpg'), undefined);
    assert.equal(
      formatter.sanitizeCustomAvatar('https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150'),
      undefined,
    );
    assert.equal(
      formatter.sanitizeCustomAvatar('data:image/png;base64,abc123'),
      'data:image/png;base64,abc123',
    );

    assert.equal(formatter.getRoleBasePath('SUPER_ADMIN'), '/super-admin');
    assert.equal(formatter.getRoleBasePath('ADMIN'), '/admin');
    assert.equal(formatter.getRoleBasePath('APPROVAL'), '/approval');
    assert.equal(formatter.getRoleBasePath('PEGAWAI'), '/user');
    assert.equal(formatter.getAdminBasePath('SUPER_ADMIN'), '/super-admin');
    assert.equal(formatter.getAdminBasePath('ADMIN'), '/admin');

    const localTs = formatter.formatLocalTimestamp(new Date(2026, 10, 24, 5, 7, 0));
    assert.equal(localTs, '2026-11-24 05:07');
  });

  await t.test('penugasanHelpers.ts: validasi URL berkas yang aman', () => {
    assert.equal(penugasanHelpers.isSafeFileUrl('https://example.com/file.pdf'), true);
    assert.equal(penugasanHelpers.isSafeFileUrl('/kp-26-sim-penugasan/surat.pdf'), true);
    assert.equal(
      penugasanHelpers.isSafeFileUrl('data:application/pdf;base64,JVBERi0='),
      true,
    );
    assert.equal(penugasanHelpers.isSafeFileUrl('javascript:alert(1)'), false);
    assert.equal(
      penugasanHelpers.isSafeFileUrl('data:text/html,<script>alert(1)</script>'),
      false,
    );
    assert.equal(penugasanHelpers.isSafeFileUrl('//evil.example/a.pdf'), false);
  });

  await t.test('penugasanHelpers.ts: isSamePegawai & guard peg-01', () => {
    const taryadi = {
      id: 'peg-01',
      nama: 'Taryadi',
      nip: '2350081041',
      unitKerja: 'RBI',
      jabatan: 'Super Admin',
      role: 'SUPER_ADMIN',
    };
    const legacyNonTaryadi = {
      id: 'peg-01',
      nama: 'Pegawai Lama',
      nip: '19900101',
      unitKerja: 'RBI',
      jabatan: 'Staf',
      role: 'USER',
    };
    const mulyadiOld = {
      id: 'legacy-4',
      nama: 'Drs. H. Mulyadi, M.Si.',
      nip: '197805122002121003',
      unitKerja: 'RBI',
      jabatan: 'Kasubbag',
      role: 'USER',
    };
    const mulyadiLive = {
      id: 'peg-04',
      nama: 'Mulyadi (Updated)',
      nip: '197805122002121003',
      unitKerja: 'RBI',
      jabatan: 'Kasubbag',
      role: 'USER',
    };

    assert.equal(penugasanHelpers.isSamePegawai(taryadi, legacyNonTaryadi), false);
    assert.equal(penugasanHelpers.isSamePegawai(mulyadiOld, mulyadiLive), true);
    assert.equal(penugasanHelpers.isSamePegawai(null, taryadi), false);
  });

  await t.test('penugasanHelpers.ts: deteksi bentrok jadwal & statistik dinas', () => {
    const pegawai = {
      id: 'peg-04',
      nama: 'Mulyadi',
      nip: '197805122002121003',
      unitKerja: 'RBI',
      jabatan: 'Kasubbag',
      role: 'USER',
    };
    const existingTasks = [
      {
        id: 't-1',
        nomorSurat: 'ST/01',
        perihal: 'Aktif',
        pengaju: pegawai,
        pegawaiDitugaskan: [pegawai],
        unitKerja: 'RBI',
        tanggalMulai: '2026-11-23',
        tanggalSelesai: '2026-11-24',
        jamMulai: '08:00',
        jamSelesai: '12:00',
        lokasiPenugasan: 'Bandung',
        deskripsi: '',
        status: 'SURAT_TERBIT',
        workflow: [],
      },
      {
        id: 't-rejected',
        nomorSurat: 'ST/02',
        perihal: 'Ditolak',
        pengaju: pegawai,
        pegawaiDitugaskan: [pegawai],
        unitKerja: 'RBI',
        tanggalMulai: '2026-11-25',
        tanggalSelesai: '2026-11-25',
        jamMulai: '08:00',
        jamSelesai: '17:00',
        lokasiPenugasan: 'Bandung',
        deskripsi: '',
        status: 'DITOLAK',
        workflow: [],
      },
    ];

    const conflicts = penugasanHelpers.detectScheduleConflicts(
      {
        tanggalMulai: '2026-11-24',
        tanggalSelesai: '2026-11-24',
        jamMulai: '10:00',
        jamSelesai: '14:00',
        pegawaiDitugaskan: [pegawai],
      },
      existingTasks,
    );
    assert.equal(conflicts.length, 1);

    const noConflictSameDay = penugasanHelpers.detectScheduleConflicts(
      {
        tanggalMulai: '2026-11-24',
        tanggalSelesai: '2026-11-24',
        jamMulai: '13:00',
        jamSelesai: '16:00',
        pegawaiDitugaskan: [pegawai],
      },
      existingTasks,
    );
    assert.equal(noConflictSameDay.length, 0);

    const stats = penugasanHelpers.getPegawaiDinasStats(
      pegawai,
      existingTasks,
      '2026-11-23',
    );
    assert.equal(stats.totalDinas, 1);
    assert.equal(stats.dinasMingguIni, 1);
    assert.equal(stats.dinasBulanIni, 1);

    assert.equal(penugasanHelpers.resolveKategoriTemplate(1), 'INDIVIDU');
    assert.equal(penugasanHelpers.resolveKategoriTemplate(2), 'BERDUA');
    assert.equal(penugasanHelpers.resolveKategoriTemplate(4), 'KELOMPOK');
    assert.equal(penugasanHelpers.hasLaporan(existingTasks[0]), false);
    assert.equal(penugasanHelpers.getJenisDinas('Zoom Meeting Daring'), 'Daring');
  });

  await t.test('formatter & penugasanHelpers: parsing jam peluncuran & pengurutan terbaru', () => {
    const localTs = formatter.parseTimestampWithTime('2026-11-26 10:42');
    assert.ok(localTs);
    assert.equal(formatter.formatLaunchDateTime(localTs), '26 Nov 2026 • 10:42 WIB');
    assert.equal(formatter.parseTimestampWithTime('2026-11-26'), null);

    const pegawai = {
      id: 'peg-02',
      nama: 'Admin Operasional',
      nip: '198503122010011002',
      unitKerja: 'RBI',
      jabatan: 'Admin',
    };

    const olderTask = {
      id: 'st-older',
      nomorSurat: 'ST/OLD/001',
      perihal: 'Tugas Lama',
      pengaju: pegawai,
      pegawaiDitugaskan: [pegawai],
      unitKerja: 'RBI',
      tanggalMulai: '2026-11-20',
      tanggalSelesai: '2026-11-20',
      lokasiPenugasan: 'Bandung',
      koordinat: [-6.9, 107.6],
      deskripsi: '',
      status: 'PERSETUJUAN_PIMPINAN',
      createdAt: '2026-11-20 08:15',
      workflow: [],
    };

    const newerPublishedTask = {
      id: 'st-newer',
      nomorSurat: 'ST/NEW/002',
      perihal: 'Tugas Baru Terbit',
      pengaju: pegawai,
      pegawaiDitugaskan: [pegawai],
      unitKerja: 'RBI',
      tanggalMulai: '2026-11-26',
      tanggalSelesai: '2026-11-26',
      lokasiPenugasan: 'Cimahi',
      koordinat: [-6.9, 107.6],
      deskripsi: '',
      status: 'SURAT_TERBIT',
      createdAt: '2026-11-26 09:30',
      terbitAt: '2026-11-26 10:15',
      workflow: [],
    };

    const metaNew = penugasanHelpers.getTaskLaunchMeta(
      newerPublishedTask,
      new Date(2026, 10, 26, 11, 0, 0),
    );
    assert.equal(metaNew.launchedLabel, '26 Nov 2026 • 09:30 WIB');
    assert.equal(metaNew.publishedLabel, '26 Nov 2026 • 10:15 WIB');
    assert.equal(metaNew.isNewToday, true);

    const metaOld = penugasanHelpers.getTaskLaunchMeta(
      olderTask,
      new Date(2026, 10, 26, 11, 0, 0),
    );
    assert.equal(metaOld.launchedLabel, '20 Nov 2026 • 08:15 WIB');
    assert.equal(metaOld.publishedLabel, null);
    assert.equal(metaOld.isNewToday, false);

    const sorted = penugasanHelpers.sortTasksNewestFirst([olderTask, newerPublishedTask]);
    assert.equal(sorted[0].id, 'st-newer');
    assert.equal(sorted[1].id, 'st-older');
  });

  await t.test('mengunci role SUPER_ADMIN & APPROVAL dari penugasan dan mengecek role ADMIN', () => {
    const daftarPegawai = [
      { id: 'peg-sa', nama: 'Super Admin', role: 'SUPER_ADMIN' },
      { id: 'peg-ap', nama: 'Approval', role: 'APPROVAL' },
      { id: 'peg-ad', nama: 'Admin', role: 'ADMIN' },
      { id: 'peg-us', nama: 'Pegawai', role: 'USER' },
    ];

    assert.equal(penugasanHelpers.isPegawaiLockedFromTask(daftarPegawai[0]), true);
    assert.equal(penugasanHelpers.isPegawaiLockedFromTask(daftarPegawai[1]), true);
    assert.equal(penugasanHelpers.isPegawaiLockedFromTask(daftarPegawai[2]), false);
    assert.equal(penugasanHelpers.isPegawaiLockedFromTask(daftarPegawai[3]), false);

    const assignable = penugasanHelpers.getAssignablePegawaiList(daftarPegawai);
    assert.deepEqual(
      assignable.map((p) => p.id),
      ['peg-ad', 'peg-us'],
    );

    assert.equal(penugasanHelpers.isAdminRole('ADMIN'), true);
    assert.equal(penugasanHelpers.isAdminRole('admin'), true);
    assert.equal(penugasanHelpers.isAdminRole('SUPER_ADMIN'), false);
    assert.equal(penugasanHelpers.isAdminRole('APPROVAL'), false);
    assert.equal(penugasanHelpers.isAdminRole('USER'), false);
  });

  await t.test('filter jenis penugasan INDIVIDU vs BERKELOMPOK pada arsip', () => {
    const tugasIndividu = {
      kategoriTemplate: 'INDIVIDU',
      pegawaiDitugaskan: [{ id: 'peg-04', nama: 'Mulyadi' }],
    };
    const tugasBerdua = {
      kategoriTemplate: 'BERDUA',
      pegawaiDitugaskan: [
        { id: 'peg-02', nama: 'Admin' },
        { id: 'peg-04', nama: 'Mulyadi' },
      ],
    };
    const tugasTimLama = {
      pegawaiDitugaskan: [
        { id: 'peg-02', nama: 'Admin' },
        { id: 'peg-04', nama: 'Mulyadi' },
        { id: 'peg-05', nama: 'Rahmat' },
      ],
    };

    assert.equal(penugasanHelpers.isTaskBerkelompok(tugasIndividu), false);
    assert.equal(penugasanHelpers.isTaskBerkelompok(tugasBerdua), true);
    assert.equal(penugasanHelpers.isTaskBerkelompok(tugasTimLama), true);

    assert.equal(penugasanHelpers.matchesJenisPenugasanFilter(tugasIndividu, 'INDIVIDU'), true);
    assert.equal(penugasanHelpers.matchesJenisPenugasanFilter(tugasIndividu, 'BERKELOMPOK'), false);
    assert.equal(penugasanHelpers.matchesJenisPenugasanFilter(tugasBerdua, 'BERKELOMPOK'), true);
    assert.equal(penugasanHelpers.matchesJenisPenugasanFilter(tugasTimLama, 'BERKELOMPOK'), true);
    assert.equal(penugasanHelpers.matchesJenisPenugasanFilter(tugasTimLama, 'ALL'), true);
  });

  await t.test('buildUnitKerjaOptions menggabungkan POKJA database dan unit ekstra tanpa duplikat', () => {
    const dbPokjas = [
      { kode: 'RBI', nama: 'Reformasi Birokrasi' },
      { kode: 'POKJA-4', nama: 'Engineering' },
    ];
    const options = penugasanHelpers.buildUnitKerjaOptions(dbPokjas, ['rbi', 'UNIT-BARU', '']);
    assert.deepEqual(options, [
      { kode: 'RBI', nama: 'Reformasi Birokrasi', label: 'RBI (Reformasi Birokrasi)' },
      { kode: 'POKJA-4', nama: 'Engineering', label: 'POKJA-4 (Engineering)' },
      { kode: 'UNIT-BARU', nama: '', label: 'UNIT-BARU' },
    ]);

    const fallbackOptions = penugasanHelpers.buildUnitKerjaOptions([]);
    assert.equal(fallbackOptions.length, 4);
    assert.equal(fallbackOptions[0].kode, 'RBI');
  });
});
