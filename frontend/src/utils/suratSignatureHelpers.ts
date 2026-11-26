import { toIsoDateString } from '@/utils/formatter';
import {
  escapeHtml,
  formatTanggalIndo,
  sanitizeSafeHtml,
  type A4DocumentData,
} from '@/utils/suratHtmlHelpers';

export type SignatureRole = 'user' | 'approval';

const VALID_SIGNATURE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i;

const isValidSignatureDataUrl = (value?: string): value is string =>
  Boolean(value && VALID_SIGNATURE_DATA_URL_RE.test(value.trim()));

const buildSignatureSlotHtml = (
  role: SignatureRole,
  png?: string,
  signedAt?: string,
  signerName?: string,
  canEdit = true,
): string => {
  const slotId = role === 'user' ? 'a4-signature-slot-user' : 'a4-signature-slot-approval';
  const roleLabel = role === 'user' ? 'Pengaju / Pelaksana' : 'Pejabat Approval';
  const placeholderText = canEdit
    ? role === 'user'
      ? '[ Klik untuk TTD Pegawai / Pengaju ]'
      : '[ Klik untuk TTD Pejabat Approval ]'
    : role === 'user'
      ? '[ Belum ditandatangani Pengaju ]'
      : '[ Menunggu TTD Pejabat Approval ]';

  const interactiveCursor = canEdit ? 'cursor:pointer;' : 'cursor:default;';
  const titleText = canEdit
    ? png
      ? `Klik untuk mengubah tanda tangan ${roleLabel}`
      : `Klik untuk membubuhkan tanda tangan ${roleLabel}`
    : `Kolom TTD ${roleLabel} (khusus akun ${role === 'user' ? 'User / Pemohon' : 'Approval'})`;

  if (isValidSignatureDataUrl(png)) {
    const metaParts = [signerName, signedAt].filter(Boolean).join(' • ');
    const caption = metaParts
      ? `<div style="font-size:8.5px;color:#059669;font-family:sans-serif;margin-top:2px;">&#10003; TTE: ${escapeHtml(metaParts)}</div>`
      : '';
    return `<div id="${slotId}" data-sig-slot="true" data-sig-role="${role}" contenteditable="false" title="${escapeHtml(titleText)}" style="min-height:66px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px 0;${interactiveCursor}user-select:none;"><img src="${escapeHtml(png.trim())}" alt="Tanda Tangan Digital" style="max-height:58px;max-width:190px;height:52px;width:auto;object-fit:contain;display:block;margin:0 auto;" />${caption}</div>`;
  }
  const boxStyle = canEdit
    ? 'border:1px dashed #7c3aed;color:#4c1d95;background:#f5f3ff;'
    : 'border:1px dashed #cbd5e1;color:#64748b;background:#f8fafc;';
  return `<div id="${slotId}" data-sig-slot="true" data-sig-role="${role}" contenteditable="false" title="${escapeHtml(titleText)}" style="height:60px;display:flex;align-items:center;justify-content:center;font-size:10px;font-style:italic;border-radius:6px;margin:4px auto;max-width:230px;padding:0 8px;${boxStyle}${interactiveCursor}user-select:none;">${escapeHtml(placeholderText)}</div>`;
};

const buildDualSignatureBlockHtml = (
  data: A4DocumentData,
  docId: string,
  tglTtd: string,
  isNota = false,
  editableRole: SignatureRole = 'user',
): string => {
  const unitKerja = escapeHtml(data.unitKerja || 'Fastingkom');
  const pemohon = data.pengaju || data.pegawaiDitugaskan?.[0];
  const pemohonNama = escapeHtml(pemohon?.nama || data.ttdUserSignerName || 'Pegawai Pelaksana / Pengaju');
  const pemohonNip = pemohon?.nip ? `NIP. ${escapeHtml(pemohon.nip)}` : 'Pelaksana Tugas';

  const userSlotHtml = buildSignatureSlotHtml(
    'user',
    data.ttdUserPng,
    data.ttdUserSignedAt,
    data.ttdUserSignerName,
    editableRole === 'user',
  );

  const approvalSlotHtml = buildSignatureSlotHtml(
    'approval',
    data.ttdApprovalPng,
    data.ttdApprovalSignedAt,
    data.ttdApprovalSignerName,
    editableRole === 'approval',
  );

  const leftTitle = isNota
    ? `Pengusul / Koordinator Unit ${unitKerja},`
    : 'Yang Mengajukan / Pegawai Pelaksana,';

  const rightHeader = isNota
    ? `<div style="font-weight:700;">Mengetahui / Menyetujui,</div>
       <div style="font-weight:600;color:#334155;">Kepala Bidang / Pejabat Approval</div>`
    : `<div>Ditetapkan di Yogyakarta, ${tglTtd}</div>
       <div style="font-weight:700;text-transform:uppercase;margin-top:4px;">An. KEPALA DINAS KOMUNIKASI DAN INFORMATIKA</div>
       <div style="font-weight:600;color:#334155;">Pejabat Approval / Pembimbing Teknis</div>`;

  return `
    <table id="a4-dual-signature-table" class="spt-layout-table" style="font-size:12px;margin-top:22px;">
      <tr>
        <td style="width:48%;text-align:center;vertical-align:bottom;padding-right:10px;">
          <div style="color:#475569;">Pemohon Penugasan</div>
          <div style="font-weight:700;margin-top:4px;">${leftTitle}</div>
          ${userSlotHtml}
          <div id="a4-user-signer-name" style="font-weight:700;text-decoration:underline;font-size:12.5px;">${pemohonNama}</div>
          <div style="font-family:monospace;font-size:11px;">${pemohonNip}</div>
        </td>
        <td style="width:4%;"></td>
        <td style="width:48%;text-align:center;vertical-align:bottom;padding-left:10px;">
          ${rightHeader}
          ${approvalSlotHtml}
          <div id="a4-approval-signer-name" style="font-weight:700;text-decoration:underline;font-size:12.5px;">Hj. Anita Purnamasari, S.Kom., M.T.</div>
          <div style="font-family:monospace;font-size:11px;">NIP. 198106142006042011</div>
        </td>
      </tr>
    </table>
    <div style="margin-top:16px;border:1px solid #cbd5e1;background:#f8fafc;padding:6px 12px;border-radius:6px;display:flex;align-items:center;justify-content:space-between;font-size:9.5px;color:#475569;">
      <span><strong style="color:#1e3a8a;">DIVERIFIKASI DIGITAL</strong> &bull; Sistem SIM-Penugasan Diskominfo DIY</span>
      <span style="font-family:monospace;font-weight:700;color:#0f172a;">TTE-QR-${escapeHtml(docId)}</span>
    </div>
  `;
};

export const prepareDocumentSignatureSlotsHtml = (
  html: string,
  data: A4DocumentData,
  editableRole: SignatureRole,
): string => {
  if (!html) return html;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    if (!doc.getElementById('a4-signature-slot-user') && doc.getElementById('a4-signature-slot')) {
      const legacySlot = doc.getElementById('a4-signature-slot');
      let existingUserPng = data.ttdUserPng;
      let existingUserCaption = data.ttdUserSignedAt;
      if (legacySlot && !existingUserPng) {
        const legacyImg = legacySlot.querySelector('img');
        const src = legacyImg?.getAttribute('src') || '';
        if (isValidSignatureDataUrl(src)) {
          existingUserPng = src;
          existingUserCaption = legacySlot.textContent?.replace(/✓\s*TTE:\s*/i, '').trim() || undefined;
        }
      }

      const legacyTable = legacySlot?.closest('table');
      const docId = (data.id || 'DRAFT-NEW').slice(0, 14);
      const tglTtd = formatTanggalIndo(data.tanggalMulai || toIsoDateString());
      const migratedBlock = buildDualSignatureBlockHtml(
        {
          ...data,
          ttdUserPng: existingUserPng,
          ttdUserSignedAt: existingUserCaption,
        },
        docId,
        tglTtd,
        false,
        editableRole,
      );

      if (legacyTable) {
        legacyTable.outerHTML = sanitizeSafeHtml(migratedBlock);
        return doc.body.innerHTML;
      }
    }

    (['user', 'approval'] as const).forEach((role) => {
      const slot = doc.querySelector(`#a4-signature-slot-${role}, [data-sig-role="${role}"]`);
      if (!slot) return;
      const canEdit = role === editableRole;
      slot.setAttribute('contenteditable', 'false');
      const hasImg = Boolean(slot.querySelector('img'));
      if (!hasImg) {
        const replacementHtml = buildSignatureSlotHtml(role, undefined, undefined, undefined, canEdit);
        slot.outerHTML = sanitizeSafeHtml(replacementHtml);
      } else {
        const currentStyle = slot.getAttribute('style') || '';
        const cleanedStyle = currentStyle.replace(/cursor\s*:\s*[^;]+;?/gi, '').trim();
        slot.setAttribute(
          'style',
          `${cleanedStyle ? `${cleanedStyle};` : ''}cursor:${canEdit ? 'pointer' : 'default'};user-select:none;`,
        );
        slot.setAttribute(
          'title',
          canEdit
            ? `Klik untuk mengubah tanda tangan ${role === 'user' ? 'Pengaju' : 'Pejabat Approval'}`
            : `Kolom TTD ${role === 'user' ? 'Pengaju' : 'Pejabat Approval'} (terkunci untuk akun Anda)`,
        );
      }
    });

    return doc.body.innerHTML;
  } catch {
    return html;
  }
};

export interface ExtractedSignatures {
  userPng?: string;
  userSignedAt?: string;
  approvalPng?: string;
  approvalSignedAt?: string;
}

export const extractSignaturesFromHtml = (html?: string): ExtractedSignatures => {
  if (!html) return {};
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const result: ExtractedSignatures = {};

    const userSlot =
      doc.querySelector('#a4-signature-slot-user, [data-sig-role="user"]') ||
      doc.getElementById('a4-signature-slot');
    const userImgSrc = userSlot?.querySelector('img')?.getAttribute('src') || '';
    if (isValidSignatureDataUrl(userImgSrc)) {
      result.userPng = userImgSrc.trim();
      const caption = userSlot?.textContent?.replace(/✓\s*TTE:\s*/i, '').trim();
      if (caption) result.userSignedAt = caption;
    }

    const approvalSlot = doc.querySelector('#a4-signature-slot-approval, [data-sig-role="approval"]');
    const approvalImgSrc = approvalSlot?.querySelector('img')?.getAttribute('src') || '';
    if (isValidSignatureDataUrl(approvalImgSrc)) {
      result.approvalPng = approvalImgSrc.trim();
      const caption = approvalSlot?.textContent?.replace(/✓\s*TTE:\s*/i, '').trim();
      if (caption) result.approvalSignedAt = caption;
    }

    return result;
  } catch {
    return {};
  }
};

export const enforceSignatureIntegrityHtml = (
  rawHtml: string,
  data: A4DocumentData,
  allowedRole: SignatureRole,
): string => {
  const clean = sanitizeSafeHtml(rawHtml);
  if (!clean) return clean;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, 'text/html');
    const lockedRole: SignatureRole = allowedRole === 'user' ? 'approval' : 'user';
    const authPng = lockedRole === 'user' ? data.ttdUserPng : data.ttdApprovalPng;
    const authSignedAt = lockedRole === 'user' ? data.ttdUserSignedAt : data.ttdApprovalSignedAt;
    const authSignerName = lockedRole === 'user' ? data.ttdUserSignerName : data.ttdApprovalSignerName;

    const hasUserSlot = Boolean(doc.querySelector('#a4-signature-slot-user, [data-sig-role="user"]'));
    const hasApprovalSlot = Boolean(doc.querySelector('#a4-signature-slot-approval, [data-sig-role="approval"]'));

    if (!hasUserSlot && !hasApprovalSlot) {
      return doc.body.innerHTML;
    }

    const lockedSlot = doc.querySelector(`#a4-signature-slot-${lockedRole}, [data-sig-role="${lockedRole}"]`);
    if (lockedSlot) {
      lockedSlot.outerHTML = sanitizeSafeHtml(
        buildSignatureSlotHtml(lockedRole, authPng, authSignedAt, authSignerName, false),
      );
    }

    const ownSlot = doc.querySelector(`#a4-signature-slot-${allowedRole}, [data-sig-role="${allowedRole}"]`);
    if (ownSlot) {
      ownSlot.setAttribute('contenteditable', 'false');
    }

    return doc.body.innerHTML;
  } catch {
    return clean;
  }
};

