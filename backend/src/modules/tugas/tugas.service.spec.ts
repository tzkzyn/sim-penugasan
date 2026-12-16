import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService, type SuratTugasEntity } from '../../prisma.service';
import { TugasController, matchesTaskParticipant } from './tugas.controller';
import { TugasService } from './tugas.service';

const baseTask: SuratTugasEntity = {
  id: 'st-1',
  nomorSurat: 'ST/001/2026',
  perihal: 'Monitoring',
  unitKerja: 'RBI',
  tanggalMulai: '2026-12-01',
  tanggalSelesai: '2026-12-02',
  jamMulai: '08:00',
  jamSelesai: '12:00',
  lokasiPenugasan: 'Sleman',
  status: 'VERIFIKASI_SUBBAGIAN',
  pegawaiDitugaskan: [
    { id: 'peg-04', nama: 'Drs. H. Mulyadi, M.Si.', nip: '197805122002121003' },
  ],
};

describe('TugasService', () => {
  let service: TugasService;
  let findMany: jest.Mock;
  let findUnique: jest.Mock;
  let createTask: jest.Mock;
  let updateTask: jest.Mock;
  let auditRecord: jest.Mock;

  beforeEach(() => {
    findMany = jest.fn().mockResolvedValue([baseTask]);
    findUnique = jest.fn().mockResolvedValue(baseTask);
    createTask = jest.fn((args: { data: Record<string, unknown> }) =>
      Promise.resolve({ id: 'st-new', ...args.data }),
    );
    updateTask = jest.fn(
      (args: { where: { id: string }; data: Record<string, unknown> }) =>
        Promise.resolve({ ...baseTask, ...args.data, id: args.where.id }),
    );
    auditRecord = jest.fn().mockResolvedValue(undefined);

    const prismaMock = {
      auditLog: {
        record: auditRecord,
      },
      suratTugas: {
        findMany,
        findUnique,
        create: createTask,
        update: updateTask,
        delete: jest.fn(),
      },
      pegawai: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'peg-01',
            nama: 'Taryadi, S.KM., M.Kes.',
            nip: '197001011995031001',
            role: 'SUPER_ADMIN',
          },
          {
            id: 'peg-02',
            nama: 'Pimpinan Approval',
            nip: '197505122000031002',
            role: 'APPROVAL',
          },
          {
            id: 'peg-03',
            nama: 'Admin Penugasan',
            nip: '198001012005011003',
            role: 'ADMIN',
          },
          {
            id: 'peg-04',
            nama: 'Drs. H. Mulyadi, M.Si.',
            nip: '197805122002121003',
            role: 'USER',
          },
        ]),
      },
    } as unknown as PrismaService;

    service = new TugasService(prismaMock);
  });

  it('menolak status tidak valid dan nomor surat duplikat non-draft', async () => {
    await expect(
      service.create({ ...baseTask, status: 'STATUS_NGACO' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.create({
        ...baseTask,
        id: 'st-2',
        nomorSurat: 'st/001/2026',
        status: 'DRAFT',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('menolak file tugas yang melebihi batas ukuran data URL', async () => {
    await expect(
      service.create({
        ...baseTask,
        id: 'st-oversize',
        nomorSurat: 'ST/OVERSIZE/2026',
        fileLaporanUrl: `data:application/pdf;base64,${'A'.repeat(4_500_000)}`,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('mencatat audit pembuatan tugas beserta aktor', async () => {
    const created = await service.create(
      {
        ...baseTask,
        id: 'st-audit',
        nomorSurat: 'ST/AUDIT/2026',
        tanggalMulai: '2026-12-10',
        tanggalSelesai: '2026-12-11',
      },
      'ADMIN',
      { id: 'peg-03', nama: 'Admin Penugasan', role: 'ADMIN' },
    );

    expect(created.id).toBe('st-audit');
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'peg-03',
        actorNama: 'Admin Penugasan',
        action: 'TUGAS_CREATED',
        targetId: 'st-audit',
      }),
    );
  });

  it('mendeteksi bentrok jadwal lintas hari namun mengizinkan jam tidak tumpang tindih', async () => {
    await expect(
      service.create({
        id: 'st-bentrok',
        nomorSurat: 'ST/002/2026',
        tanggalMulai: '2026-12-02',
        tanggalSelesai: '2026-12-03',
        jamMulai: '10:00',
        jamSelesai: '15:00',
        status: 'PERSETUJUAN_PIMPINAN',
        pegawaiDitugaskan: [{ id: 'peg-04', nama: 'Drs. H. Mulyadi, M.Si.' }],
      }),
    ).rejects.toThrow(ConflictException);

    const created = await service.create({
      id: 'st-aman',
      nomorSurat: 'ST/003/2026',
      tanggalMulai: '2026-12-02',
      tanggalSelesai: '2026-12-02',
      jamMulai: '13:00',
      jamSelesai: '17:00',
      status: 'VERIFIKASI_SUBBAGIAN',
      pegawaiDitugaskan: [{ id: 'peg-04', nama: 'Drs. H. Mulyadi, M.Si.' }],
    });
    expect(created.nomorSurat).toBe('ST/003/2026');
  });

  it('mencegah false match bentrok untuk data lama peg-01 non-Taryadi', async () => {
    findMany.mockResolvedValue([
      {
        ...baseTask,
        id: 'st-legacy',
        pegawaiDitugaskan: [{ id: 'peg-01', nama: 'Pegawai Lain' }],
      },
    ]);

    const created = await service.create({
      id: 'st-taryadi',
      nomorSurat: 'ST/004/2026',
      tanggalMulai: '2026-12-01',
      tanggalSelesai: '2026-12-01',
      jamMulai: '08:00',
      jamSelesai: '12:00',
      status: 'SURAT_TERBIT',
      pegawaiDitugaskan: [{ id: 'peg-01', nama: 'Taryadi' }],
    });
    expect(created.id).toBe('st-taryadi');
  });

  it('menjaga aturan transisi status SURAT_TERBIT dan DITOLAK', async () => {
    findUnique.mockResolvedValueOnce({ ...baseTask, status: 'SURAT_TERBIT' });
    await expect(service.update('st-1', { status: 'DRAFT' })).rejects.toThrow(
      ConflictException,
    );

    findUnique.mockResolvedValueOnce({ ...baseTask, status: 'DITOLAK' });
    await expect(
      service.update('st-1', { status: 'SURAT_TERBIT' }),
    ).rejects.toThrow(ConflictException);

    findUnique.mockResolvedValueOnce({ ...baseTask, status: 'DITOLAK' });
    const reopened = await service.update('st-1', { status: 'DRAFT' });
    expect(reopened?.status).toBe('DRAFT');
  });

  it('menolak duplikasi nomorSurat pada update tugas lain dan melempar 404 pada delete missing', async () => {
    findUnique.mockResolvedValueOnce({
      ...baseTask,
      id: 'st-2',
      nomorSurat: 'DRAFT-ST/002',
      status: 'DRAFT',
    });

    await expect(
      service.update('st-2', { nomorSurat: 'ST/001/2026' }),
    ).rejects.toThrow(ConflictException);

    await expect(
      service.update('st-2', { fileLaporanUrl: 'javascript:alert(1)' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.create({
        ...baseTask,
        id: 'st-xss',
        nomorSurat: 'ST/XSS/2026',
        filePerbaikanUrl: 'data:text/html,<script>alert(1)</script>',
      }),
    ).rejects.toThrow(BadRequestException);

    findUnique.mockResolvedValueOnce(null);
    await expect(service.delete('st-missing')).rejects.toThrow(
      'Surat tugas tidak ditemukan.',
    );
  });

  it('menolak rentang tanggal terbalik dan mendeteksi bentrok saat edit jadwal aktif tanpa field status', async () => {
    await expect(
      service.create({
        ...baseTask,
        id: 'st-bad-date',
        nomorSurat: 'ST/BAD-DATE/2026',
        tanggalMulai: '2026-12-05',
        tanggalSelesai: '2026-12-03',
      }),
    ).rejects.toThrow(BadRequestException);

    findMany.mockResolvedValue([
      baseTask,
      {
        ...baseTask,
        id: 'st-active-2',
        nomorSurat: 'ST/005/2026',
        tanggalMulai: '2026-12-10',
        tanggalSelesai: '2026-12-10',
        jamMulai: '08:00',
        jamSelesai: '12:00',
        status: 'SURAT_TERBIT',
      },
    ]);
    findUnique.mockResolvedValueOnce({
      ...baseTask,
      id: 'st-active-2',
      nomorSurat: 'ST/005/2026',
      tanggalMulai: '2026-12-10',
      tanggalSelesai: '2026-12-10',
      jamMulai: '08:00',
      jamSelesai: '12:00',
      status: 'SURAT_TERBIT',
    });

    await expect(
      service.update('st-active-2', {
        tanggalMulai: '2026-12-01',
        tanggalSelesai: '2026-12-01',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('mengisi terbitAt otomatis saat status menjadi SURAT_TERBIT dan mempertahankannya jika sudah ada', async () => {
    findUnique.mockResolvedValueOnce({
      ...baseTask,
      status: 'PERSETUJUAN_PIMPINAN',
    });
    const published = await service.update('st-1', { status: 'SURAT_TERBIT' });
    expect(typeof published?.['terbitAt']).toBe('string');
    expect(String(published?.['terbitAt']).length).toBeGreaterThan(10);

    const existingTerbitAt = '2026-11-26T03:00:00.000Z';
    findUnique.mockResolvedValueOnce({
      ...baseTask,
      status: 'PERSETUJUAN_PIMPINAN',
      terbitAt: existingTerbitAt,
    });
    const preserved = await service.update('st-1', { status: 'SURAT_TERBIT' });
    expect(preserved?.['terbitAt']).toBe(existingTerbitAt);
  });

  it('membatasi visibilitas dan aksi DRAFT hanya untuk role ADMIN', async () => {
    const draftTask: SuratTugasEntity = {
      ...baseTask,
      id: 'st-draft',
      nomorSurat: 'DRAFT-ST/001',
      status: 'DRAFT',
    };
    findMany.mockResolvedValue([draftTask, baseTask]);
    findUnique.mockResolvedValue(draftTask);

    const adminList = await service.findAll('ADMIN');
    expect(adminList.map((t) => t.id)).toEqual(['st-draft', 'st-1']);

    const superAdminList = await service.findAll('SUPER_ADMIN');
    expect(superAdminList.map((t) => t.id)).toEqual(['st-1']);

    const approvalList = await service.findAll('APPROVAL');
    expect(approvalList.map((t) => t.id)).toEqual(['st-1']);

    const userList = await service.findAll('USER');
    expect(userList.map((t) => t.id)).toEqual(['st-1']);

    await expect(service.findOne('st-draft', 'SUPER_ADMIN')).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.findOne('st-draft', 'APPROVAL')).rejects.toThrow(
      ForbiddenException,
    );
    const adminDraft = await service.findOne('st-draft', 'ADMIN');
    expect(adminDraft?.id).toBe('st-draft');

    await expect(
      service.create(
        {
          ...baseTask,
          id: 'st-new-draft',
          nomorSurat: 'DRAFT-ST/002',
          status: 'DRAFT',
        },
        'SUPER_ADMIN',
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.update('st-draft', { perihal: 'Ubah Draft' }, 'SUPER_ADMIN'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('menolak penugasan akun SUPER_ADMIN dan APPROVAL tetapi mengizinkan ADMIN dan USER', async () => {
    await expect(
      service.create(
        {
          ...baseTask,
          id: 'st-lock-sa',
          nomorSurat: 'ST/LOCK-SA/2026',
          pegawaiDitugaskan: [{ id: 'peg-01', nama: 'Taryadi, S.KM., M.Kes.' }],
        },
        'ADMIN',
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.update(
        'st-1',
        {
          pegawaiDitugaskan: [{ id: 'peg-02', nama: 'Pimpinan Approval' }],
        },
        'ADMIN',
      ),
    ).rejects.toThrow(BadRequestException);

    findMany.mockResolvedValue([]);
    const createdForAdminUser = await service.create(
      {
        ...baseTask,
        id: 'st-allow',
        nomorSurat: 'ST/ALLOW/2026',
        pegawaiDitugaskan: [
          { id: 'peg-03', nama: 'Admin Penugasan' },
          { id: 'peg-04', nama: 'Drs. H. Mulyadi, M.Si.' },
        ],
      },
      'ADMIN',
    );
    expect(createdForAdminUser.id).toBe('st-allow');
  });

  it('menegakkan aturan transisi status berdasarkan role (ADMIN vs APPROVAL/SUPER_ADMIN)', async () => {
    await expect(
      service.create(
        {
          ...baseTask,
          id: 'st-admin-terbit',
          nomorSurat: 'ST/ADMIN-TERBIT/2026',
          status: 'SURAT_TERBIT',
        },
        'ADMIN',
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.create(
        {
          ...baseTask,
          id: 'st-admin-tolak',
          nomorSurat: 'ST/ADMIN-TOLAK/2026',
          status: 'DITOLAK',
        },
        'ADMIN',
      ),
    ).rejects.toThrow(ForbiddenException);

    findUnique.mockResolvedValueOnce({
      ...baseTask,
      status: 'PERSETUJUAN_PIMPINAN',
    });
    await expect(
      service.update('st-1', { status: 'SURAT_TERBIT' }, 'ADMIN'),
    ).rejects.toThrow(ForbiddenException);

    findUnique.mockResolvedValueOnce({
      ...baseTask,
      status: 'PERSETUJUAN_PIMPINAN',
    });
    await expect(
      service.update('st-1', { status: 'DITOLAK' }, 'ADMIN'),
    ).rejects.toThrow(ForbiddenException);

    findUnique.mockResolvedValueOnce({
      ...baseTask,
      status: 'DRAFT',
    });
    await expect(
      service.update('st-1', { status: 'SURAT_TERBIT' }, 'ADMIN'),
    ).rejects.toThrow(ForbiddenException);

    findUnique.mockResolvedValueOnce({
      ...baseTask,
      status: 'DITOLAK',
    });
    await expect(
      service.update('st-1', { status: 'PERSETUJUAN_PIMPINAN' }, 'APPROVAL'),
    ).rejects.toThrow(ForbiddenException);

    findUnique.mockResolvedValueOnce({
      ...baseTask,
      status: 'PERSETUJUAN_PIMPINAN',
    });
    const approvedByPimpinan = await service.update(
      'st-1',
      { status: 'SURAT_TERBIT' },
      'APPROVAL',
    );
    expect(approvedByPimpinan?.status).toBe('SURAT_TERBIT');

    findUnique.mockResolvedValueOnce({
      ...baseTask,
      status: 'VERIFIKASI_SUBBAGIAN',
    });
    const approvedBySuperAdmin = await service.update(
      'st-1',
      { status: 'SURAT_TERBIT' },
      'SUPER_ADMIN',
    );
    expect(approvedBySuperAdmin?.status).toBe('SURAT_TERBIT');

    findUnique.mockResolvedValueOnce({
      ...baseTask,
      status: 'DRAFT',
    });
    const submittedByAdmin = await service.update(
      'st-1',
      { status: 'PERSETUJUAN_PIMPINAN' },
      'ADMIN',
    );
    expect(submittedByAdmin?.status).toBe('PERSETUJUAN_PIMPINAN');

    findUnique.mockResolvedValueOnce({
      ...baseTask,
      status: 'DITOLAK',
    });
    const resentByAdmin = await service.update(
      'st-1',
      { status: 'PERSETUJUAN_PIMPINAN' },
      'ADMIN',
    );
    expect(resentByAdmin?.status).toBe('PERSETUJUAN_PIMPINAN');

    findUnique.mockResolvedValueOnce({
      ...baseTask,
      status: 'PERSETUJUAN_PIMPINAN',
    });
    await expect(
      service.update('st-1', { status: '   ' }, 'ADMIN'),
    ).rejects.toThrow(BadRequestException);

    findUnique.mockResolvedValueOnce({
      ...baseTask,
      id: 'st-draft-del',
      status: 'DRAFT',
    });
    await expect(service.delete('st-draft-del', 'SUPER_ADMIN')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('membuang field password pada payload tugas serta menyaring data sensitif pegawai lain untuk role USER', async () => {
    findMany.mockResolvedValueOnce([]);
    const created = await service.create(
      {
        ...baseTask,
        id: 'st-sanitize',
        nomorSurat: 'ST/SAFE/2026',
        pengaju: {
          id: 'peg-02',
          nama: 'Admin Operasional',
          nip: '198503122010011002',
          unitKerja: 'RBI',
          jabatan: 'Admin',
          email: 'admin@pemda.go.id',
          telepon: '081234567891',
          password: 'password123',
          role: 'ADMIN',
        },
        pegawaiDitugaskan: [
          {
            id: 'peg-04',
            nama: 'Drs. H. Mulyadi, M.Si.',
            nip: '197805122002121003',
            unitKerja: 'RBI',
            jabatan: 'Kepala Subbagian',
            email: 'mulyadi@pemda.go.id',
            telepon: '081299990000',
            password: 'password123',
            role: 'USER',
          },
        ],
      },
      'ADMIN',
    );

    const lastCall = createTask.mock.calls[
      createTask.mock.calls.length - 1
    ] as [{ data: Record<string, unknown> }];
    const savedArg = lastCall[0];
    expect(
      (savedArg.data.pengaju as Record<string, unknown>).password,
    ).toBeUndefined();
    expect(
      (savedArg.data.pegawaiDitugaskan as Array<Record<string, unknown>>)[0]
        .password,
    ).toBeUndefined();
    expect(
      (created['pengaju'] as Record<string, unknown>).password,
    ).toBeUndefined();

    findMany.mockResolvedValueOnce([
      {
        ...baseTask,
        id: 'st-leak-check',
        pengaju: {
          id: 'peg-02',
          nama: 'Admin Operasional',
          nip: '198503122010011002',
          unitKerja: 'RBI',
          jabatan: 'Admin',
          email: 'admin@pemda.go.id',
          telepon: '081234567891',
          username: 'admin',
          password: 'password123',
          role: 'ADMIN',
        },
        pegawaiDitugaskan: [
          {
            id: 'peg-04',
            nama: 'Drs. H. Mulyadi, M.Si.',
            nip: '197805122002121003',
            unitKerja: 'RBI',
            jabatan: 'Kepala Subbagian',
            email: 'mulyadi@pemda.go.id',
            telepon: '081299990000',
            password: 'password123',
            role: 'USER',
          },
          {
            id: 'peg-05',
            nama: 'Rahmat Hidayat, S.STP.',
            nip: '198801012012011005',
            unitKerja: 'RBI',
            jabatan: 'Pelaksana',
            pangkat: 'Penata',
            golongan: 'III/c',
            email: 'rahmat@pemda.go.id',
            telepon: '081300001111',
            username: 'rahmat.hidayat',
            password: 'password123',
            role: 'USER',
          },
        ],
      },
      {
        ...baseTask,
        id: 'st-other-team',
        nomorSurat: 'ST/OTHER/2026',
        pengaju: {
          id: 'peg-02',
          nama: 'Admin Operasional',
          nip: '198503122010011002',
          unitKerja: 'RBI',
          jabatan: 'Admin',
          password: 'password123',
          role: 'ADMIN',
        },
        pegawaiDitugaskan: [
          {
            id: 'peg-05',
            nama: 'Rahmat Hidayat, S.STP.',
            nip: '198801012012011005',
            unitKerja: 'RBI',
            jabatan: 'Pelaksana',
            pangkat: 'Penata',
            golongan: 'III/c',
            email: 'rahmat@pemda.go.id',
            telepon: '081300001111',
            password: 'password123',
            role: 'USER',
          },
        ],
      },
    ]);

    const userVisible = await service.findAll('USER', 'peg-04');
    const row = userVisible[0] as Record<string, unknown>;
    const pengajuForUser = row.pengaju as Record<string, unknown>;
    const listForUser = row.pegawaiDitugaskan as Array<Record<string, unknown>>;

    expect(pengajuForUser.password).toBeUndefined();
    expect(pengajuForUser.email).toBeUndefined();
    expect(pengajuForUser.telepon).toBeUndefined();
    expect(pengajuForUser.nip).toBe('-');

    expect(listForUser[0].password).toBeUndefined();
    expect(listForUser[0].nip).toBe('197805122002121003');
    expect(listForUser[0].email).toBe('mulyadi@pemda.go.id');

    // Rekan satu tim (Opsi B): NIP, pangkat, dan golongan tampil untuk cetak SPT resmi,
    // sedangkan kredensial & kontak pribadi tetap terhapus.
    expect(listForUser[1].password).toBeUndefined();
    expect(listForUser[1].nip).toBe('198801012012011005');
    expect(listForUser[1].pangkat).toBe('Penata');
    expect(listForUser[1].golongan).toBe('III/c');
    expect(listForUser[1].email).toBeUndefined();
    expect(listForUser[1].telepon).toBeUndefined();
    expect(listForUser[1].username).toBeUndefined();

    // Tugas tim lain yang tidak melibatkan peg-04 tetap disamarkan penuh
    const otherRow = userVisible[1] as Record<string, unknown>;
    const otherList = otherRow.pegawaiDitugaskan as Array<
      Record<string, unknown>
    >;
    expect(otherList[0].password).toBeUndefined();
    expect(otherList[0].nip).toBe('-');
    expect(otherList[0].pangkatGolongan).toBeUndefined();
    expect(otherList[0].email).toBeUndefined();
    expect(otherList[0].telepon).toBeUndefined();
  });

  it('menormalisasi status lowercase/campuran menjadi uppercase secara konsisten di create dan update', async () => {
    findMany.mockResolvedValueOnce([]);
    const created = await service.create(
      {
        ...baseTask,
        id: 'st-lower',
        nomorSurat: 'ST/LOWER/2026',
        status: ' persetujuan_pimpinan ',
      },
      'ADMIN',
    );
    expect(created.status).toBe('PERSETUJUAN_PIMPINAN');

    await expect(
      service.create(
        {
          ...baseTask,
          id: 'st-lower-block',
          nomorSurat: 'ST/LOWER-BLOCK/2026',
          status: 'surat_terbit',
        },
        'ADMIN',
      ),
    ).rejects.toThrow(ForbiddenException);

    findUnique.mockResolvedValueOnce({
      ...baseTask,
      status: 'persetujuan_pimpinan',
    });
    const updated = await service.update(
      'st-1',
      { status: ' surat_terbit ' },
      'APPROVAL',
    );
    expect(updated?.status).toBe('SURAT_TERBIT');
  });

  it('memprioritaskan pencocokan id pelaksana sehingga dua pegawai bernama sama tidak saling menimpa laporan', async () => {
    expect(
      matchesTaskParticipant(
        { id: 'peg-99', nama: 'Drs. H. Mulyadi, M.Si.' },
        'peg-04',
        'Drs. H. Mulyadi, M.Si.',
      ),
    ).toBe(false);
    expect(
      matchesTaskParticipant(
        { id: 'peg-04', nama: 'Nama Berbeda' },
        'peg-04',
        'Drs. H. Mulyadi, M.Si.',
      ),
    ).toBe(true);
    expect(
      matchesTaskParticipant(
        { nama: 'Drs. H. Mulyadi, M.Si.' },
        'peg-04',
        'Drs. H. Mulyadi, M.Si.',
      ),
    ).toBe(true);

    const controller = new TugasController(service);
    findUnique.mockResolvedValueOnce({
      ...baseTask,
      id: 'st-same-name',
      pegawaiDitugaskan: [{ id: 'peg-99', nama: 'Drs. H. Mulyadi, M.Si.' }],
    });
    await expect(
      controller.updateTugas(
        'st-same-name',
        { catatanLaporan: 'Ubah ilegal' },
        {
          user: {
            sub: 'peg-04',
            role: 'USER',
            unitKerja: 'RBI',
            nama: 'Drs. H. Mulyadi, M.Si.',
            iat: 0,
            exp: 9999999999,
          },
        } as never,
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
