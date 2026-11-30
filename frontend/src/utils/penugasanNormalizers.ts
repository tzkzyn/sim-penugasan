import type {
  AjuanSuratTugas,
  Pegawai,
  StatusSuratTugas,
  TemplateSuratResmi,
  UnitKerjaType,
  WorkflowStep,
} from '@/types';
import { dummyAjuanSuratTugas, dummyPegawaiList } from '@/data/dummyData';
import { DEFAULT_STARTER_TEMPLATE_HTML } from '@/utils/docxImport';
import { formatLocalTimestamp } from '@/utils/formatter';
import { isSamePegawai } from '@/utils/penugasanHelpers';

export const TEMPLATE_STORAGE_KEY = 'sim_penugasan_approval_templates';

export const isPegawaiMatch = isSamePegawai;

const normalizeTaskRecord = (raw: unknown): AjuanSuratTugas | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Partial<AjuanSuratTugas> & Record<string, unknown>;
  const id = typeof rec.id === 'string' ? rec.id : typeof rec.id === 'number' ? String(rec.id) : '';
  const perihal = typeof rec.perihal === 'string' ? rec.perihal : 'Penugasan';
  if (!id) return null;

  const fallbackPengaju = dummyPegawaiList[0];
  const rawPengaju = rec.pengaju && typeof rec.pengaju === 'object' ? (rec.pengaju as Pegawai) : fallbackPengaju;
  const pegawaiDitugaskan = Array.isArray(rec.pegawaiDitugaskan)
    ? rec.pegawaiDitugaskan.filter((p): p is Pegawai => Boolean(p && typeof p === 'object'))
    : [];
  const status = (typeof rec.status === 'string' && rec.status ? rec.status : 'DRAFT') as StatusSuratTugas;
  const terbitTimestamp =
    typeof rec.terbitAt === 'string' && rec.terbitAt
      ? formatLocalTimestamp(new Date(rec.terbitAt))
      : typeof rec.updatedAt === 'string' && rec.updatedAt
        ? formatLocalTimestamp(new Date(rec.updatedAt))
        : 'Selesai';
  const rawWorkflow = Array.isArray(rec.workflow)
    ? rec.workflow.filter((w): w is WorkflowStep => Boolean(w && typeof w === 'object'))
    : [];
  const cleanWorkflowNote = (note: string | undefined, isDone: boolean): string | undefined => {
    if (!note) return note;
    if (/draft baru/i.test(note)) return 'Surat tugas telah diajukan ke sistem.';
    if (isDone && /menunggu review dokumen/i.test(note)) return 'Dokumen persyaratan telah diverifikasi.';
    if (isDone && /menunggu (persetujuan|peninjauan ulang) pimpinan/i.test(note)) {
      return 'Disetujui oleh Pimpinan.';
    }
    return note;
  };
  let workflow: WorkflowStep[] = rawWorkflow.map((step) => {
    const cleanLabel =
      step.label === 'Pengajuan Draft ST' ? 'Pengajuan Surat Tugas' : step.label;
    const isCompleted = status === 'SURAT_TERBIT' || step.status === 'COMPLETED';
    return {
      ...step,
      label: cleanLabel,
      status: status === 'SURAT_TERBIT' ? 'COMPLETED' : step.status,
      tanggal:
        status === 'SURAT_TERBIT' ? step.tanggal || terbitTimestamp : step.tanggal,
      catatan: cleanWorkflowNote(step.catatan, isCompleted),
    };
  });
  if (status === 'SURAT_TERBIT') {
    const hasApprovalStep = workflow.some((s) => s.stage === 'PERSETUJUAN_PIMPINAN');
    if (!hasApprovalStep) {
      workflow.push({
        stage: 'PERSETUJUAN_PIMPINAN',
        label: 'Persetujuan Pimpinan',
        actor: 'Pimpinan',
        tanggal: terbitTimestamp,
        status: 'COMPLETED',
        catatan: 'Disetujui oleh Pimpinan.',
      });
    }
    const terbitSteps = workflow.filter((s) => s.stage === 'SURAT_TERBIT');
    const nonTerbitSteps = workflow.filter((s) => s.stage !== 'SURAT_TERBIT');
    const finalTerbitStep: WorkflowStep = terbitSteps[terbitSteps.length - 1] ?? {
      stage: 'SURAT_TERBIT',
      label: 'Penerbitan Surat Resmi',
      actor: 'Tata Usaha',
      tanggal: terbitTimestamp,
      status: 'COMPLETED',
    };
    workflow = [...nonTerbitSteps, { ...finalTerbitStep, status: 'COMPLETED', tanggal: finalTerbitStep.tanggal || terbitTimestamp }];
  }
  const koordinat: [number, number] =
    Array.isArray(rec.koordinat) &&
    rec.koordinat.length === 2 &&
    typeof rec.koordinat[0] === 'number' &&
    typeof rec.koordinat[1] === 'number'
      ? [rec.koordinat[0], rec.koordinat[1]]
      : [-6.9147, 107.6098];

  return {
    ...rec,
    id,
    nomorSurat: typeof rec.nomorSurat === 'string' ? rec.nomorSurat : '-',
    perihal,
    pengaju: rawPengaju,
    pegawaiDitugaskan,
    unitKerja: (typeof rec.unitKerja === 'string' && rec.unitKerja ? rec.unitKerja : 'RBI') as UnitKerjaType,
    tanggalMulai: typeof rec.tanggalMulai === 'string' ? rec.tanggalMulai : '',
    tanggalSelesai: typeof rec.tanggalSelesai === 'string' ? rec.tanggalSelesai : '',
    lokasiPenugasan: typeof rec.lokasiPenugasan === 'string' ? rec.lokasiPenugasan : '',
    deskripsi: typeof rec.deskripsi === 'string' ? rec.deskripsi : '',
    koordinat,
    status,
    workflow,
  };
};

export const normalizeTaskList = (rawList: unknown): AjuanSuratTugas[] => {
  if (!Array.isArray(rawList)) return dummyAjuanSuratTugas;
  return rawList.map(normalizeTaskRecord).filter((t): t is AjuanSuratTugas => t !== null);
};

export const normalizeTemplateList = (rawList: unknown): TemplateSuratResmi[] => {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item): item is TemplateSuratResmi => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
      const rec = item as Partial<TemplateSuratResmi>;
      return typeof rec.id === 'string' && typeof rec.namaTemplate === 'string' && typeof rec.kontenHtml === 'string';
    })
    .map((item) => {
      const needsCleanHtml =
        !item.kontenHtml.trim() || item.kontenHtml.includes('data:image/');
      return {
        ...item,
        hasFileDocx: Boolean(item.hasFileDocx || item.fileDocxDataUrl || item.fileNamaAsli),
        kontenHtml: needsCleanHtml ? DEFAULT_STARTER_TEMPLATE_HTML : item.kontenHtml,
        sertakanKopResmi: needsCleanHtml ? true : item.sertakanKopResmi,
      };
    });
};

