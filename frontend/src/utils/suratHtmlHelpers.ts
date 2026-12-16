import type { KategoriTemplateSurat, Pegawai } from '@/types';
import { formatDate } from '@/utils/formatter';
import { resolveKategoriTemplate } from '@/utils/penugasanHelpers';

export {
  enforceSignatureIntegrityHtml,
  extractSignaturesFromHtml,
  prepareDocumentSignatureSlotsHtml,
  type ExtractedSignatures,
  type SignatureRole,
} from '@/utils/suratSignatureHelpers';

export interface A4DocumentData {
  id?: string;
  nomorSurat: string;
  perihal: string;
  unitKerja: string;
  kategoriTemplate?: KategoriTemplateSurat;
  tanggalMulai: string;
  tanggalSelesai: string;
  jamMulai?: string;
  jamSelesai?: string;
  lokasiPenugasan: string;
  lokasiSpesifik?: string;
  deskripsi?: string;
  dasarSuratDari?: string;
  dasarSuratNomor?: string;
  dasarSuratTanggal?: string;
  sumberBiaya?: 'PENYELENGGARA' | 'DIPA' | 'LAINNYA' | (string & {});
  namaKepala?: string;
  pengaju?: Pegawai;
  pegawaiDitugaskan: Pegawai[];
  ttdDigitalPng?: string;
  ttdSignerName?: string;
  ttdSignedAt?: string;
  ttdUserPng?: string;
  ttdUserSignerName?: string;
  ttdUserSignedAt?: string;
  ttdApprovalPng?: string;
  ttdApprovalSignerName?: string;
  ttdApprovalSignedAt?: string;
}

const VALID_SIGNATURE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i;

export const escapeHtml = (value?: string): string => {
  if (!value) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

export const sanitizeSafeHtml = (rawHtml: string): string => {
  if (!rawHtml) return '';
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, 'text/html');
    const forbiddenTags = [
      'script',
      'iframe',
      'object',
      'embed',
      'form',
      'input',
      'textarea',
      'button',
      'link',
      'meta',
      'style',
      'svg',
      'math',
      'base',
      'template',
      'audio',
      'video',
      'source',
    ];
    forbiddenTags.forEach((tag) => {
      doc.querySelectorAll(tag).forEach((el) => el.remove());
    });

    doc.body.querySelectorAll('*').forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        const attrName = attr.name.toLowerCase();
        const normalizedVal = attr.value
          .split('')
          .filter((ch) => ch.charCodeAt(0) > 32)
          .join('')
          .toLowerCase();
        if (attrName.startsWith('on') || attrName === 'srcdoc') {
          el.removeAttribute(attr.name);
        } else if (
          attrName === 'href' ||
          attrName === 'src' ||
          attrName === 'action' ||
          attrName === 'formaction'
        ) {
          const isDangerousProtocol =
            normalizedVal.startsWith('javascript:') ||
            normalizedVal.startsWith('vbscript:') ||
            (normalizedVal.startsWith('data:') && !VALID_SIGNATURE_DATA_URL_RE.test(attr.value.trim()));
          if (isDangerousProtocol) {
            el.removeAttribute(attr.name);
          }
        }
      });
    });

    return doc.body.innerHTML;
  } catch {
    return escapeHtml(rawHtml).replace(/\n/g, '<br/>');
  }
};

export const formatTanggalIndo = (
  tglStr?: string,
  fallback = '....................',
): string => formatDate(tglStr, fallback);

const DRAFT_NOMOR_SURAT_RE = /^draft-st\b/i;

/**
 * Nomor surat internal (mis. `DRAFT-ST/RBI/2026/001`) tidak ditampilkan pada
 * dokumen resmi. Bagian nomor cukup diisi titik-titik agar dapat ditulis tangan
 * atau diisi saat penomoran resmi diterbitkan.
 */
export const formatNomorSuratDisplay = (nomorSurat?: string): string => {
  const trimmed = (nomorSurat || '').trim();
  if (!trimmed || DRAFT_NOMOR_SURAT_RE.test(trimmed)) return '.....';
  return trimmed;
};

/**
 * Normalisasi teks nomor surat draft yang sudah tersimpan di HTML lama menjadi
 * `Nomor: .....`, termasuk saat memulihkan autosave atau template kustom.
 */
export const normalizeNomorSuratHtml = (html: string): string =>
  html.replace(/\bNomor\s*:?\s*DRAFT-ST\b[^<\s]*/gi, 'Nomor: .....');

export const looksLikeHtmlDocument = (content: string): boolean => {
  const trimmed = content.trim();
  return trimmed.includes('<table') || trimmed.includes('<div') || trimmed.includes('<p');
};

export const buildSumberBiayaText = (
  sumberBiaya?: A4DocumentData['sumberBiaya'],
  tanggalMulai?: string,
): string => {
  if (sumberBiaya === 'DIPA') {
    const yearMatch = /^(\d{4})-/.exec((tanggalMulai || '').trim());
    const tahun = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear() || 2026;
    return `Seluruh biaya perjalanan dinas yang berkaitan dengan kegiatan tersebut dibebankan pada DIPA BBPPMPV BMTI Tahun Anggaran ${tahun}.`;
  }
  if (sumberBiaya === 'LAINNYA') {
    return 'Seluruh biaya perjalanan dinas yang berkaitan dengan kegiatan tersebut dibebankan pada pihak penyelenggara (akomodasi) dan DIPA BBPPMPV BMTI (perjalanan dinas).';
  }
  if (sumberBiaya && sumberBiaya !== 'PENYELENGGARA' && sumberBiaya.trim()) {
    return `Seluruh biaya perjalanan dinas yang berkaitan dengan kegiatan tersebut dibebankan pada ${sumberBiaya.trim()}.`;
  }
  return 'Seluruh biaya perjalanan dinas yang berkaitan dengan kegiatan tersebut dibebankan pada pihak penyelenggara sesuai dengan ketentuan yang berlaku.';
};

export const buildPegawaiTableHtml = (
  pegawaiList: Pegawai[],
  kategori: KategoriTemplateSurat,
  defaultUnitKerja: Pegawai['unitKerja'] = 'RBI',
): string => {
  const daftarPegawai =
    pegawaiList.length > 0
      ? pegawaiList
      : [
          {
            id: 'placeholder',
            nama: '...........................',
            nip: '...........................',
            unitKerja: defaultUnitKerja,
            jabatan: '...........................',
            pangkatGolongan: '...........................',
          },
        ];

  const formatPangkatGolongan = (peg: Pegawai): string => {
    const combined = [peg.pangkat, peg.golongan]
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
      .join(', ');
    return combined || peg.pangkatGolongan?.trim() || '-';
  };

  if (kategori === 'INDIVIDU') {
    const peg = daftarPegawai[0];
    return `
      <table class="spt-layout-table" width="100%" style="font-size:11pt;line-height:1.55;margin:6px 0 14px 0;width:100%;border-collapse:collapse;">
        <tr>
          <td width="28" style="width:28px;padding:2px 0;">&nbsp;</td>
          <td width="185" style="width:185px;padding:2px 0;">nama</td>
          <td width="14" style="width:14px;padding:2px 0;">:</td>
          <td style="font-weight:400;padding:2px 0;">${escapeHtml(peg.nama)}</td>
        </tr>
        <tr>
          <td width="28" style="width:28px;padding:2px 0;">&nbsp;</td>
          <td width="185" style="width:185px;padding:2px 0;letter-spacing:1.5px;">N I P</td>
          <td width="14" style="width:14px;padding:2px 0;">:</td>
          <td style="padding:2px 0;">${escapeHtml(peg.nip || '-')}</td>
        </tr>
        <tr>
          <td width="28" style="width:28px;padding:2px 0;">&nbsp;</td>
          <td width="185" style="width:185px;padding:2px 0;">Pangkat dan Golongan</td>
          <td width="14" style="width:14px;padding:2px 0;">:</td>
          <td style="padding:2px 0;">${escapeHtml(formatPangkatGolongan(peg))}</td>
        </tr>
        <tr>
          <td width="28" style="width:28px;padding:2px 0;">&nbsp;</td>
          <td width="185" style="width:185px;padding:2px 0;">jabatan</td>
          <td width="14" style="width:14px;padding:2px 0;">:</td>
          <td style="padding:2px 0;">${escapeHtml(peg.jabatan || '-')}</td>
        </tr>
      </table>
    `;
  }

  if (kategori === 'BERDUA') {
    const pairPegawai = daftarPegawai.slice(0, 2);
    const pairRows = pairPegawai
      .map(
        (peg, idx) => `
        <table class="spt-layout-table" width="100%" style="font-size:11pt;line-height:1.5;margin:0 0 10px 0;border-collapse:collapse;width:100%;">
          <tr>
            <td width="28" style="width:28px;padding:2px 0;">&nbsp;</td>
            <td width="22" style="width:22px;font-weight:400;padding:2px 0;">${idx + 1}.</td>
            <td width="170" style="width:170px;padding:2px 0;">nama</td>
            <td width="14" style="width:14px;padding:2px 0;">:</td>
            <td style="font-weight:400;padding:2px 0;">${escapeHtml(peg.nama)}</td>
          </tr>
          <tr>
            <td width="28" style="width:28px;padding:2px 0;">&nbsp;</td>
            <td width="22" style="width:22px;">&nbsp;</td>
            <td width="170" style="width:170px;padding:2px 0;letter-spacing:1.5px;">N I P</td>
            <td width="14" style="width:14px;">:</td>
            <td style="padding:2px 0;">${escapeHtml(peg.nip || '-')}</td>
          </tr>
          <tr>
            <td width="28" style="width:28px;padding:2px 0;">&nbsp;</td>
            <td width="22" style="width:22px;">&nbsp;</td>
            <td width="170" style="width:170px;padding:2px 0;">Pangkat dan Golongan</td>
            <td width="14" style="width:14px;">:</td>
            <td style="padding:2px 0;">${escapeHtml(formatPangkatGolongan(peg))}</td>
          </tr>
          <tr>
            <td width="28" style="width:28px;padding:2px 0;">&nbsp;</td>
            <td width="22" style="width:22px;">&nbsp;</td>
            <td width="170" style="width:170px;padding:2px 0;">jabatan</td>
            <td width="14" style="width:14px;">:</td>
            <td style="padding:2px 0;">${escapeHtml(peg.jabatan || '-')}</td>
          </tr>
        </table>
      `,
      )
      .join('');

    return `<div style="margin:6px 0 14px 0;">${pairRows}</div>`;
  }

  const rowsHtml = daftarPegawai
    .map(
      (peg, idx) => `
      <tr>
        <td style="text-align:center;font-weight:400;border:1px solid #334155;padding:6px;">${idx + 1}</td>
        <td style="font-weight:400;border:1px solid #334155;padding:6px;">${escapeHtml(peg.nama)}</td>
        <td style="text-align:center;border:1px solid #334155;padding:6px;">${escapeHtml(peg.nip || '-')}</td>
        <td style="text-align:center;border:1px solid #334155;padding:6px;">${escapeHtml(formatPangkatGolongan(peg))}</td>
        <td style="border:1px solid #334155;padding:6px;">${escapeHtml(peg.jabatan || '-')}</td>
      </tr>`,
    )
    .join('');

  return `
    <table class="spt-data-table" style="width:100%;border-collapse:collapse;margin:10px 0 16px 0;font-size:10pt;">
      <thead>
        <tr>
          <th style="width:32px;border:1px solid #334155;padding:6px;background:#f8fafc;">No</th>
          <th style="border:1px solid #334155;padding:6px;background:#f8fafc;">Nama Pegawai &amp; Gelar</th>
          <th style="border:1px solid #334155;padding:6px;background:#f8fafc;">NIP</th>
          <th style="border:1px solid #334155;padding:6px;background:#f8fafc;">Pangkat / Golongan</th>
          <th style="border:1px solid #334155;padding:6px;background:#f8fafc;">Jabatan</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  `;
};

export const buildA4DocumentHtml = (
  data: A4DocumentData,
  kategoriTemplate?: KategoriTemplateSurat,
  customBodyHtml?: string,
): string => {
  const nomorSurat = escapeHtml(formatNomorSuratDisplay(data.nomorSurat));
  const perihal = escapeHtml(data.perihal || '...........................');
  const lokasi = escapeHtml(
    [data.lokasiSpesifik, data.lokasiPenugasan].filter(Boolean).join(', ') ||
      '...........................'
  );
  const tglMulai = formatTanggalIndo(data.tanggalMulai);
  const tglSelesai = formatTanggalIndo(data.tanggalSelesai || data.tanggalMulai);
  const dasarDari = escapeHtml(data.dasarSuratDari || '...........................');
  const dasarNomor = escapeHtml(data.dasarSuratNomor || '...........................');
  const dasarTanggal = data.dasarSuratTanggal ? escapeHtml(data.dasarSuratTanggal) : '';
  const namaKepala = escapeHtml(data.namaKepala || 'Baharudin');

  const daftarPegawai = data.pegawaiDitugaskan ?? [];
  const resolvedKategori = resolveKategoriTemplate(
    daftarPegawai.length || 1,
    kategoriTemplate ?? data.kategoriTemplate,
  );
  const teksBiaya = buildSumberBiayaText(data.sumberBiaya, data.tanggalMulai);
  const kepadaSectionHtml = buildPegawaiTableHtml(
    daftarPegawai,
    resolvedKategori,
    (data.unitKerja || 'RBI') as Pegawai['unitKerja'],
  );

  const kopSuratHtml = `
    <div class="spt-kop-kemendikdasmen" style="margin-bottom:18px;">
      <img src="${import.meta.env.BASE_URL}images/surat/kop-kemendikdasmen.png" alt="Kementerian Pendidikan Dasar dan Menengah - BBPPMPV BMTI" style="width:100%;height:auto;display:block;" />
    </div>
  `;

  if (customBodyHtml) {
    return `<div style="font-family:'Bookman Old Style','URW Bookman','Bookman',serif;color:#0f172a;font-size:11pt;line-height:1.5;">${kopSuratHtml}<div style="line-height:1.65;">${customBodyHtml}</div></div>`;
  }

  const tanggalDiselenggarakan =
    tglSelesai && tglSelesai !== tglMulai
      ? `tanggal ${tglMulai} sampai dengan tanggal ${tglSelesai}`
      : `tanggal ${tglMulai}`;

  const hasDasarInput = Boolean(data.dasarSuratDari || data.dasarSuratNomor || data.dasarSuratTanggal);
  const dasarSuratText = hasDasarInput
    ? `Tugas ini diberikan berdasarkan surat dari ${dasarDari} nomor: ${dasarNomor}${dasarTanggal ? `, tanggal ${dasarTanggal}` : ''}.`
    : 'Tugas ini diberikan berdasarkan surat dari ........................... nomor: ..........................., tanggal ............................';

  return `
    <div style="font-family:'Bookman Old Style','URW Bookman','Bookman',serif;color:#0f172a;font-size:11pt;line-height:1.5;">
      ${kopSuratHtml}

      <div style="text-align:center;margin:18px 0 22px 0;">
        <div style="display:inline-block;text-align:left;">
          <div style="font-size:14pt;font-weight:400;letter-spacing:1px;text-transform:uppercase;">SURAT TUGAS</div>
          <div id="a4-doc-nomor-surat" style="font-size:11pt;margin-top:4px;">Nomor: ${nomorSurat}</div>
        </div>
      </div>

      <div style="text-align:justify;line-height:1.65;margin-bottom:10px;">
        Kepala Balai Besar Pengembangan Penjaminan Mutu Pendidikan Vokasi Bidang Mesin dan Teknik Industri (BBPPMPV BMTI) menugasi
      </div>

      ${kepadaSectionHtml}

      <div style="text-align:justify;line-height:1.65;margin-bottom:12px;">
        sebagai ${perihal}. Kegiatan akan diselenggarakan pada ${tanggalDiselenggarakan} di ${lokasi}. ${dasarSuratText}
      </div>

      <div style="text-align:justify;line-height:1.65;margin-bottom:14px;">
        ${teksBiaya}
      </div>

      <div style="text-align:justify;line-height:1.65;margin-bottom:28px;">
        Surat tugas ini dibuat untuk dilaksanakan dengan penuh tanggung jawab dan yang bersangkutan diharapkan membuat laporan.
      </div>

      <table class="spt-layout-table" width="100%" style="width:100%;border-collapse:collapse;margin-top:24px;">
        <tr>
          <td width="58%" style="width:58%;">&nbsp;</td>
          <td width="42%" style="width:42%;text-align:left;line-height:1.5;">
            <div>${tglMulai}</div>
            <div style="margin-top:2px;">Kepala,</div>
            <div style="height:55px;">&nbsp;</div>
            <div style="font-weight:400;">${namaKepala}</div>
          </td>
        </tr>
      </table>

      <div style="margin-top:40px;">
        <img src="${import.meta.env.BASE_URL}images/surat/footer-bsre.jpg" alt="Catatan Kaki BSrE UU ITE" style="width:100%;height:auto;display:block;" />
      </div>
    </div>
  `;
};

