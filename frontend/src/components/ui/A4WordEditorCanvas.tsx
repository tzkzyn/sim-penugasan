import React, { useEffect, useRef, useState } from 'react';
import type {
  KategoriTemplateSurat,
  Pegawai,
  TemplateSuratResmi,
} from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { exportEditorToDocx } from '@/utils/docxExport';
import { renderApprovalTemplateHtml } from '@/utils/docxImport';
import {
  resolveKategoriTemplate,
} from '@/utils/penugasanHelpers';
import {
  buildA4DocumentHtml,
  buildPegawaiTableHtml,
  enforceSignatureIntegrityHtml,
  escapeHtml,
  extractSignaturesFromHtml,
  looksLikeHtmlDocument,
  normalizeNomorSuratHtml,
  prepareDocumentSignatureSlotsHtml,
  sanitizeSafeHtml,
  type A4DocumentData,
  type SignatureRole,
} from '@/utils/suratHtmlHelpers';
import {
  Printer,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  FileDown,
  RotateCcw,
  Users,
  User,
  UserPlus,
  ChevronDown,
  Search,
} from 'lucide-react';

export type { A4DocumentData, SignatureRole };

export interface A4WordEditorCanvasProps {
  data: A4DocumentData;
  initialHtml?: string;
  customTemplate?: TemplateSuratResmi | null;
  onChangeHtml?: (html: string) => void;
  autoSyncFromData?: boolean;
  maxHeightClass?: string;
  showSyncButton?: boolean;
  editorRef?: React.RefObject<HTMLDivElement | null>;
  signerDefaultName?: string;
  defaultSignatureRole?: SignatureRole;
  embedded?: boolean;
  readOnly?: boolean;
  pegawaiOptions?: Pegawai[];
  showPegawaiInserter?: boolean;
}

export const A4WordEditorCanvas: React.FC<A4WordEditorCanvasProps> = ({
  data,
  initialHtml,
  customTemplate = null,
  onChangeHtml,
  autoSyncFromData = false,
  maxHeightClass = 'max-h-[72vh]',
  showSyncButton = true,
  editorRef: externalRef,
  defaultSignatureRole,
  embedded = false,
  readOnly = false,
  pegawaiOptions,
  showPegawaiInserter: showPegawaiInserterProp = true,
}) => {
  const { user } = useAuth();
  const internalRef = useRef<HTMLDivElement>(null);
  const editorRef = externalRef || internalRef;
  const [variantOverride, setVariantOverride] = useState<KategoriTemplateSurat | null>(null);
  const templateIdentityKey = `${data.id ?? ''}:${customTemplate?.id ?? ''}:${customTemplate?.diperbaruiPada ?? ''}:${Boolean(initialHtml && initialHtml.trim().length > 0)}`;
  const [manualEditKey, setManualEditKey] = useState<string | null>(() =>
    initialHtml && initialHtml.trim().length > 0 ? templateIdentityKey : null
  );
  const hasManualEdit = manualEditKey === templateIdentityKey;

  const [isPegawaiPickerOpen, setIsPegawaiPickerOpen] = useState(false);
  const [pegawaiQuery, setPegawaiQuery] = useState('');
  const savedSelectionRef = useRef<Range | null>(null);
  const showPegawaiInserter =
    showPegawaiInserterProp && Boolean(pegawaiOptions && pegawaiOptions.length > 0) && !readOnly;

  const rememberEditorSelection = () => {
    if (!editorRef.current) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    if (editorRef.current.contains(range.commonAncestorContainer)) {
      savedSelectionRef.current = range.cloneRange();
    }
  };

  const insertedPegawaiRef = useRef<Pegawai[]>([]);

  const replacePegawaiTableInRoot = (
    root: HTMLElement,
    list: Pegawai[],
    variant: KategoriTemplateSurat,
    unitKerja: A4DocumentData['unitKerja'],
  ): boolean => {
    const newHtml = sanitizeSafeHtml(buildPegawaiTableHtml(list, variant, unitKerja));
    const dataTable = root.querySelector('table.spt-data-table');
    const layoutTables = Array.from(root.querySelectorAll('table.spt-layout-table')).filter((tbl) => {
      const txt = (tbl.textContent || '').toLowerCase();
      return (
        txt.includes('nama') &&
        (txt.includes('n i p') || txt.includes('nip')) &&
        !tbl.querySelector('#a4-signature-slot-user, #a4-signature-slot-approval')
      );
    });

    if (dataTable) {
      dataTable.outerHTML = newHtml;
      return true;
    }

    if (layoutTables.length > 0) {
      const parentDiv = layoutTables[0].parentElement;
      if (
        parentDiv &&
        parentDiv !== root &&
        parentDiv.tagName.toLowerCase() === 'div' &&
        parentDiv.querySelectorAll('table.spt-layout-table').length === layoutTables.length
      ) {
        parentDiv.outerHTML = newHtml;
      } else {
        layoutTables[0].outerHTML = newHtml;
        layoutTables.slice(1).forEach((tbl) => tbl.remove());
      }
      return true;
    }

    return false;
  };

  const handleInsertPegawai = (pegawai: Pegawai) => {
    if (!editorRef.current || readOnly) return;

    const root = editorRef.current;
    const dataTable = root.querySelector('table.spt-data-table');
    const layoutTables = Array.from(root.querySelectorAll('table.spt-layout-table')).filter((tbl) => {
      const txt = (tbl.textContent || '').toLowerCase();
      return (
        txt.includes('nama') &&
        (txt.includes('n i p') || txt.includes('nip')) &&
        !tbl.querySelector('#a4-signature-slot-user, #a4-signature-slot-approval')
      );
    });

    if (activeKategori === 'KELOMPOK' && dataTable) {
      const exists = insertedPegawaiRef.current.some((item) => item.id === pegawai.id);
      const nextList = exists
        ? insertedPegawaiRef.current
        : [...insertedPegawaiRef.current, pegawai];
      insertedPegawaiRef.current = nextList;
      replacePegawaiTableInRoot(root, nextList, 'KELOMPOK', effectiveData.unitKerja);
    } else if (activeKategori === 'BERDUA' && layoutTables.length > 0) {
      const prev = insertedPegawaiRef.current;
      const nextList =
        prev.length === 0
          ? [pegawai]
          : prev.length === 1
            ? [prev[0], pegawai]
            : [prev[1], pegawai];
      insertedPegawaiRef.current = nextList;
      replacePegawaiTableInRoot(root, nextList, 'BERDUA', effectiveData.unitKerja);
    } else if (layoutTables.length > 0) {
      insertedPegawaiRef.current = [pegawai];
      replacePegawaiTableInRoot(root, [pegawai], 'INDIVIDU', effectiveData.unitKerja);
    } else {
      insertedPegawaiRef.current = [pegawai];
      const insertHtml = sanitizeSafeHtml(
        buildPegawaiTableHtml([pegawai], activeKategori, effectiveData.unitKerja),
      );
      root.focus();
      const selection = window.getSelection();
      let range = savedSelectionRef.current;
      if (!range || !root.contains(range.commonAncestorContainer)) {
        range = document.createRange();
        range.selectNodeContents(root);
        range.collapse(false);
      }
      selection?.removeAllRanges();
      selection?.addRange(range);
      document.execCommand('insertHTML', false, insertHtml);
      savedSelectionRef.current = null;
    }

    setIsPegawaiPickerOpen(false);
    setPegawaiQuery('');
    handleEditorInput();
  };

  const filteredPegawaiOptions = (pegawaiOptions || []).filter((p) => {
    const q = pegawaiQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.nama.toLowerCase().includes(q) ||
      (p.nip || '').toLowerCase().includes(q) ||
      (p.jabatan || '').toLowerCase().includes(q) ||
      (p.pangkatGolongan || '').toLowerCase().includes(q)
    );
  });

  const allowedRole: SignatureRole =
    defaultSignatureRole ?? (user?.role?.toUpperCase() === 'APPROVAL' ? 'approval' : 'user');

  const initialExtractedSigs = extractSignaturesFromHtml(initialHtml);

  const effectiveData: A4DocumentData = {
    ...data,
    ttdUserPng: data.ttdUserPng ?? initialExtractedSigs.userPng,
    ttdUserSignedAt: data.ttdUserSignedAt ?? initialExtractedSigs.userSignedAt,
    ttdApprovalPng: data.ttdApprovalPng ?? initialExtractedSigs.approvalPng,
    ttdApprovalSignedAt: data.ttdApprovalSignedAt ?? initialExtractedSigs.approvalSignedAt,
  };

    const activeKategori: KategoriTemplateSurat =
      variantOverride ??
      data.kategoriTemplate ??
      resolveKategoriTemplate(effectiveData.pegawaiDitugaskan.length);

    const buildResolvedHtml = (variant: KategoriTemplateSurat): string => {
      if (customTemplate) {
        return sanitizeSafeHtml(
          renderApprovalTemplateHtml(
            customTemplate,
            { ...effectiveData, kategoriTemplate: variant },
            import.meta.env.BASE_URL || '/',
          ),
        );
      }
      return sanitizeSafeHtml(buildA4DocumentHtml(effectiveData, variant));
    };

    const serializeDataKey = JSON.stringify({
      id: effectiveData.id,
      customTemplateId: customTemplate?.id || null,
      customTemplateUpdatedAt: customTemplate?.diperbaruiPada || null,
      nomorSurat: effectiveData.nomorSurat,
      perihal: effectiveData.perihal,
      unitKerja: effectiveData.unitKerja,
      kategoriTemplate: activeKategori,
      tanggalMulai: effectiveData.tanggalMulai,
      tanggalSelesai: effectiveData.tanggalSelesai,
      jamMulai: effectiveData.jamMulai,
      jamSelesai: effectiveData.jamSelesai,
      lokasiPenugasan: effectiveData.lokasiPenugasan,
      lokasiSpesifik: effectiveData.lokasiSpesifik,
      deskripsi: effectiveData.deskripsi,
      dasarSuratDari: effectiveData.dasarSuratDari,
      dasarSuratNomor: effectiveData.dasarSuratNomor,
      dasarSuratTanggal: effectiveData.dasarSuratTanggal,
      sumberBiaya: effectiveData.sumberBiaya,
      namaKepala: effectiveData.namaKepala,
      pengajuKey: `${effectiveData.pengaju?.id || ''}:${effectiveData.pengaju?.nama || ''}`,
      pegawaiKey: effectiveData.pegawaiDitugaskan
        .map((p) => `${p.id}:${p.nama}:${p.nip}:${p.pangkatGolongan || ''}:${p.jabatan}`)
        .join('|'),
      ttdUserPng: effectiveData.ttdUserPng,
      ttdUserSignerName: effectiveData.ttdUserSignerName,
      ttdUserSignedAt: effectiveData.ttdUserSignedAt,
      ttdApprovalPng: effectiveData.ttdApprovalPng,
      ttdApprovalSignerName: effectiveData.ttdApprovalSignerName,
      ttdApprovalSignedAt: effectiveData.ttdApprovalSignedAt,
      allowedRole,
    });

    // Inisialisasi konten awal saat dokumen dibuka
    useEffect(() => {
      if (!editorRef.current) return;

      const resolveInitialHtml = (): string => {
        if (initialHtml && initialHtml.trim().length > 0) {
          if (looksLikeHtmlDocument(initialHtml)) {
            const prepared = prepareDocumentSignatureSlotsHtml(initialHtml, effectiveData, allowedRole);
            return normalizeNomorSuratHtml(
              enforceSignatureIntegrityHtml(prepared, effectiveData, allowedRole),
            );
          }
          const plainConverted = escapeHtml(initialHtml).replace(/\n/g, '<br/>');
          return buildA4DocumentHtml(effectiveData, activeKategori, plainConverted);
        }
        return buildResolvedHtml(activeKategori);
      };

      const safeHtml = resolveInitialHtml();
      editorRef.current.innerHTML = safeHtml;
      if (onChangeHtml && !initialHtml) {
        onChangeHtml(safeHtml);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data.id, allowedRole]);

    // Sinkronisasi otomatis tabel pegawai & varian template saat daftar pegawai dipilih berubah
    const pegawaiSyncKey = `${effectiveData.pegawaiDitugaskan.map((p) => p.id).join('|')}:${data.kategoriTemplate || ''}`;
    const prevPegawaiSyncKeyRef = useRef<string>(pegawaiSyncKey);
    useEffect(() => {
      if (pegawaiSyncKey === prevPegawaiSyncKeyRef.current) return;
      prevPegawaiSyncKeyRef.current = pegawaiSyncKey;
      if (!editorRef.current || readOnly) return;

      setVariantOverride(null);
      const targetVariant =
        data.kategoriTemplate ?? resolveKategoriTemplate(effectiveData.pegawaiDitugaskan.length);

      if (!hasManualEdit) {
        const freshHtml = buildResolvedHtml(targetVariant);
        editorRef.current.innerHTML = freshHtml;
        if (onChangeHtml) {
          onChangeHtml(freshHtml);
        }
        return;
      }

      if (
        replacePegawaiTableInRoot(
          editorRef.current,
          effectiveData.pegawaiDitugaskan,
          targetVariant,
          effectiveData.unitKerja,
        )
      ) {
        handleEditorInput();
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pegawaiSyncKey]);

    // Sinkronisasi otomatis dari form sebelah kiri bila belum diedit manual di atas kertas A4
    useEffect(() => {
      if (!autoSyncFromData || hasManualEdit || !editorRef.current) return;
      const updatedHtml = buildResolvedHtml(activeKategori);
      editorRef.current.innerHTML = updatedHtml;
      if (onChangeHtml) {
        onChangeHtml(updatedHtml);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [serializeDataKey, autoSyncFromData, hasManualEdit]);

    const handleEditorInput = () => {
      if (readOnly || !editorRef.current) return;
      setManualEditKey(templateIdentityKey);
      if (onChangeHtml) {
        onChangeHtml(enforceSignatureIntegrityHtml(editorRef.current.innerHTML, effectiveData, allowedRole));
      }
    };

    const applyTemplateVariant = (variant: KategoriTemplateSurat) => {
      insertedPegawaiRef.current = [];
      setVariantOverride(variant);
      setManualEditKey(null);
      const freshHtml = buildResolvedHtml(variant);
      if (editorRef.current) {
        editorRef.current.innerHTML = freshHtml;
      }
      if (onChangeHtml) {
        onChangeHtml(freshHtml);
      }
  };

  const handleSyncFromForm = () => {
    insertedPegawaiRef.current = [];
    setVariantOverride(null);
    setManualEditKey(null);
    const syncedVariant =
      data.kategoriTemplate ?? resolveKategoriTemplate(effectiveData.pegawaiDitugaskan.length);
    const freshHtml = buildResolvedHtml(syncedVariant);
    if (editorRef.current) {
      editorRef.current.innerHTML = freshHtml;
    }
    if (onChangeHtml) {
      onChangeHtml(freshHtml);
    }
  };

  const execFormat = (command: string) => {
    if (readOnly) return;
    if (editorRef.current) {
      editorRef.current.focus();
      document.execCommand(command, false);
      handleEditorInput();
    }
  };

  const handleDownloadWord = async () => {
    if (!editorRef.current) return;
    const safeFilename = (data.nomorSurat || 'Surat_Tugas').replace(/[^a-zA-Z0-9_-]/g, '_');
    await exportEditorToDocx({
      editorContainer: editorRef.current,
      filename: safeFilename,
      baseUrl: import.meta.env.BASE_URL || '/',
    });
  };

  const handlePrint = () => {
    if (!editorRef.current) {
      window.print();
      return;
    }
    const rawHtml = enforceSignatureIntegrityHtml(editorRef.current.innerHTML, effectiveData, allowedRole);
    const parser = new DOMParser();
    const parsed = parser.parseFromString(rawHtml, 'text/html');
    parsed.body.querySelectorAll('img').forEach((img) => {
      const srcAttr = img.getAttribute('src') || '';
      if (srcAttr.startsWith('/')) {
        img.setAttribute('src', `${window.location.origin}${srcAttr}`);
      }
    });
    const printableBodyHtml = sanitizeSafeHtml(parsed.body.innerHTML);

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    doc.open();
    doc.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Surat Tugas - ${escapeHtml(data.nomorSurat || 'Draft')}</title>
  <style>
    @page { size: A4 portrait; margin: 15mm 18mm; }
    * {
      box-sizing: border-box;
      font-family: "Bookman Old Style", "URW Bookman", "Bookman", serif !important;
      font-weight: 400 !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: "Bookman Old Style", "URW Bookman", "Bookman", serif;
      font-weight: 400;
      font-size: 11pt;
      line-height: 1.5;
    }
    img { max-width: 100%; height: auto; }
    table.spt-layout-table { width: 100%; border-collapse: collapse; border: none; }
    table.spt-layout-table td, table.spt-layout-table th { border: none; vertical-align: top; }
    table.spt-data-table { width: 100%; border-collapse: collapse; }
    table.spt-data-table th, table.spt-data-table td { border: 1px solid #0f172a; padding: 5px 8px; font-size: 10pt; font-weight: 400; }
    table.spt-data-table th { background-color: #f1f5f9; font-weight: 400; text-align: center; }
  </style>
</head>
<body>${printableBodyHtml}</body>
</html>`);
    doc.close();

    const triggerPrint = () => {
      if (!iframe.contentWindow) return;
      const cleanup = () => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      };
      iframe.contentWindow.onafterprint = cleanup;
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      window.setTimeout(cleanup, 60_000);
    };

    const imgs = Array.from(doc.querySelectorAll('img'));
    const pending = imgs.filter((img) => !img.complete);
    if (pending.length === 0) {
      window.setTimeout(triggerPrint, 80);
    } else {
      let remaining = pending.length;
      const onDone = () => {
        remaining -= 1;
        if (remaining <= 0) {
          window.setTimeout(triggerPrint, 80);
        }
      };
      pending.forEach((img) => {
        img.addEventListener('load', onDone, { once: true });
        img.addEventListener('error', onDone, { once: true });
      });
      window.setTimeout(() => {
        if (remaining > 0) {
          remaining = 0;
          triggerPrint();
        }
      }, 2500);
    }
  };

  return (
    <div
      className={`flex flex-col bg-white overflow-hidden print:border-none print:bg-white print:shadow-none print:overflow-visible ${
        embedded ? '' : 'rounded-3xl border border-slate-200/80 shadow-[0_6px_24px_-8px_rgba(90,129,250,0.08)]'
      }`}
    >
      {/* Header & Toolbar Editor Kertas A4 (2 Baris Terorganisir & Clean) */}
      <div className="no-print border-b border-slate-200 bg-white print:hidden">
        {/* Baris 1: Judul / Status Dokumen & Aksi Utama */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-800">
              {readOnly ? 'Pratinjau Kertas A4' : 'Editor Kertas A4'}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                readOnly
                  ? 'bg-slate-100 text-slate-600 ring-1 ring-slate-200/80'
                  : hasManualEdit
                    ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/80'
                    : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  readOnly ? 'bg-slate-400' : hasManualEdit ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              />
              {readOnly ? 'Mode Baca & Cetak' : hasManualEdit ? 'Diedit Manual' : 'Sinkron Otomatis'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!readOnly && showSyncButton && (
              <button
                type="button"
                onClick={handleSyncFromForm}
                title="Muat ulang data dari isian form sebelah kiri ke kertas A4"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" /> Sinkron Form
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadWord}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F5F7FB] px-3 py-1.5 text-[11px] font-semibold text-[#5A81FA] hover:bg-[#EAEFF9] transition cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" /> Unduh .docx
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#5A81FA] px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#466BE0] shadow-xs transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak / PDF
            </button>
          </div>
        </div>

        {/* Baris 2: Segmented Jenis SPT & Formatting Teks Ringkas */}
        {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F5F7FB]/70 px-3.5 py-2">
          <div className="inline-flex items-center rounded-xl border border-slate-200/80 bg-white p-0.5">
            <button
              type="button"
              onClick={() => applyTemplateVariant('INDIVIDU')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                activeKategori === 'INDIVIDU'
                  ? 'bg-[#5A81FA] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="w-3 h-3" /> Individu
            </button>
            <button
              type="button"
              onClick={() => applyTemplateVariant('BERDUA')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                activeKategori === 'BERDUA'
                  ? 'bg-[#5A81FA] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3 h-3" /> Berdua
            </button>
            <button
              type="button"
              onClick={() => applyTemplateVariant('KELOMPOK')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                activeKategori === 'KELOMPOK'
                  ? 'bg-[#5A81FA] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3 h-3" /> Kelompok
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden 2xl:inline text-[11px] text-slate-400">
              Klik naskah untuk edit langsung
            </span>
            <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => execFormat('italic')}
                title="Miring (Italic)"
                className="rounded p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1D4ED8] cursor-pointer"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => execFormat('underline')}
                title="Garis Bawah (Underline)"
                className="rounded p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1D4ED8] cursor-pointer"
              >
                <Underline className="w-3.5 h-3.5" />
              </button>

              <div className="mx-1 h-4 w-px bg-slate-200" />

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => execFormat('justifyLeft')}
                title="Rata Kiri"
                className="rounded p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1D4ED8] cursor-pointer"
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => execFormat('justifyCenter')}
                title="Rata Tengah"
                className="rounded p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1D4ED8] cursor-pointer"
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => execFormat('justifyRight')}
                title="Rata Kanan"
                className="rounded p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1D4ED8] cursor-pointer"
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => execFormat('justifyFull')}
                title="Rata Kiri-Kanan (Justify)"
                className="rounded p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1D4ED8] cursor-pointer"
              >
                <AlignJustify className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
        )}

        {/* Baris 3: Sisipkan Data Pegawai dari Master (mencegah typo) */}
        {showPegawaiInserter && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-3.5 py-2">
            <span className="text-[11px] font-semibold text-slate-600">
              Sisipkan Data Pegawai
            </span>
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsPegawaiPickerOpen((prev) => !prev)}
                aria-expanded={isPegawaiPickerOpen}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#5A81FA]" />
                <span>Pilih Pegawai</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform ${
                    isPegawaiPickerOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isPegawaiPickerOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsPegawaiPickerOpen(false)}
                  />
                  <div className="absolute left-0 z-50 mt-1.5 w-80 rounded-xl border border-slate-200 bg-white p-2.5 shadow-[0_12px_32px_-8px_rgba(90,129,250,0.18)]">
                    <div className="relative mb-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        autoFocus
                        value={pegawaiQuery}
                        onChange={(e) => setPegawaiQuery(e.target.value)}
                        placeholder="Cari nama, NIP, jabatan, atau pangkat..."
                        className="w-full rounded-xl bg-[#F5F7FB] pl-8 pr-2.5 py-1.5 text-xs text-slate-700 outline-none focus:ring-2 focus:ring-[#5A81FA]/25 focus:bg-white"
                      />
                    </div>
                    <div className="max-h-64 overflow-y-auto space-y-1 pt-1">
                      {filteredPegawaiOptions.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleInsertPegawai(p)}
                          className="flex w-full flex-col items-start gap-0.5 rounded-lg px-2 py-2 text-left text-xs text-slate-700 transition-colors hover:bg-[#F5F7FB] cursor-pointer"
                        >
                          <span className="w-full truncate font-semibold text-slate-800">
                            {p.nama}
                          </span>
                          <span className="w-full truncate text-[10px] text-slate-500">
                            {p.nip || '-'} &bull; {p.jabatan || '-'}
                            {p.pangkatGolongan ? ` • ${p.pangkatGolongan}` : ''}
                          </span>
                        </button>
                      ))}
                      {filteredPegawaiOptions.length === 0 && (
                        <p className="py-4 text-center text-xs text-slate-400">
                          Tidak ada pegawai yang cocok dengan pencarian.
                        </p>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
            <span className="text-[10px] text-slate-400">
              Mengisi nama, NIP, jabatan, dan pangkat ke tabel pegawai pada surat.
            </span>
          </div>
        )}
      </div>

      {/* Area Meja Kerja Kertas A4 (Editable & Printable) */}
      <style>{`
        #printable-spt-document,
        #printable-spt-document * {
          font-family: "Bookman Old Style", "URW Bookman", "Bookman", serif !important;
          font-weight: 400 !important;
        }
      `}</style>
      <div
        className={`overflow-y-auto p-4 sm:p-6 flex justify-center bg-slate-100/90 print:p-0 print:bg-white print:overflow-visible print:max-h-none ${maxHeightClass}`}
      >
        <div
          ref={editorRef}
          id="printable-spt-document"
          contentEditable={!readOnly}
          suppressContentEditableWarning
          onInput={handleEditorInput}
          onBlur={handleEditorInput}
          onMouseUp={rememberEditorSelection}
          onKeyUp={rememberEditorSelection}
          className="a4-paper-sheet w-full max-w-[210mm] min-h-[297mm] bg-white px-7 py-8 sm:px-11 sm:py-10 shadow-[0_10px_30px_-10px_rgba(15,23,42,0.12)] ring-1 ring-slate-200/90 print:shadow-none print:ring-0 print:p-4"
        />
      </div>
    </div>
  );
};

