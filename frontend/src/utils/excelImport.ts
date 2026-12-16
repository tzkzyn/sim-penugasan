import { readZipEntries } from '@/utils/docxImport';

export interface ImportedPegawaiRow {
  rowNumber: number;
  nama: string;
  nip: string;
  pangkat: string;
  golongan: string;
  jabatan: string;
  error?: string;
}

const normalizeHeaderKey = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const columnRefToIndex = (ref: string): number => {
  const letters = ref.replace(/[^A-Z]/gi, '').toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
};

const parseCsvLine = (line: string, delimiter: string): string[] => {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
};

const parseCsvMatrix = (text: string): string[][] => {
  const clean = text.replace(/^\uFEFF/, '');
  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  const first = lines[0];
  const delimiter =
    first.split(';').length > first.split(',').length
      ? ';'
      : first.split('\t').length > first.split(',').length
        ? '\t'
        : ',';

  return lines.map((line) => parseCsvLine(line, delimiter));
};

const parseXlsxMatrix = async (buffer: ArrayBuffer): Promise<string[][]> => {
  const entries = await readZipEntries(buffer);
  const decoder = new TextDecoder('utf-8');
  const parser = new DOMParser();

  const sharedStrings: string[] = [];
  const sstBytes = entries.get('xl/sharedStrings.xml');
  if (sstBytes) {
    const sstDoc = parser.parseFromString(decoder.decode(sstBytes), 'application/xml');
    const siNodes = Array.from(sstDoc.getElementsByTagName('si'));
    for (const si of siNodes) {
      const tNodes = Array.from(si.getElementsByTagName('t'));
      sharedStrings.push(tNodes.map((t) => t.textContent || '').join(''));
    }
  }

  let sheetBytes = entries.get('xl/worksheets/sheet1.xml');
  if (!sheetBytes) {
    const firstSheetKey = Array.from(entries.keys()).find(
      (key) => key.startsWith('xl/worksheets/sheet') && key.endsWith('.xml'),
    );
    if (firstSheetKey) {
      sheetBytes = entries.get(firstSheetKey);
    }
  }
  if (!sheetBytes) {
    throw new Error('Worksheet Excel (.xlsx) tidak ditemukan di dalam file.');
  }

  const sheetDoc = parser.parseFromString(decoder.decode(sheetBytes), 'application/xml');
  const rowNodes = Array.from(sheetDoc.getElementsByTagName('row'));
  const matrix: string[][] = [];

  for (const rowNode of rowNodes) {
    const cells = Array.from(rowNode.getElementsByTagName('c'));
    const rowValues: string[] = [];

    for (const cell of cells) {
      const ref = cell.getAttribute('r') || '';
      const colIdx = ref ? columnRefToIndex(ref) : rowValues.length;
      const cellType = cell.getAttribute('t') || '';

      let value: string;
      if (cellType === 'inlineStr') {
        const tNodes = Array.from(cell.getElementsByTagName('t'));
        value = tNodes.map((t) => t.textContent || '').join('');
      } else {
        const vNode = cell.getElementsByTagName('v')[0];
        const raw = vNode?.textContent || '';
        if (cellType === 's') {
          const idx = Number(raw);
          value = Number.isFinite(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
        } else {
          value = raw;
        }
      }

      while (rowValues.length < colIdx) {
        rowValues.push('');
      }
      rowValues[colIdx] = value.trim();
    }

    if (rowValues.some((v) => v.length > 0)) {
      matrix.push(rowValues);
    }
  }

  return matrix;
};

const mapMatrixToPegawaiRows = (matrix: string[][]): ImportedPegawaiRow[] => {
  if (matrix.length < 2) {
    throw new Error('File Excel harus memiliki baris header dan minimal 1 baris data pegawai.');
  }

  const findColInRow = (rowHeaders: string[], aliases: string[]): number =>
    rowHeaders.findIndex((h) => aliases.some((alias) => h === alias || h.includes(alias)));

  let headerRowIdx = 0;
  const maxScan = Math.min(matrix.length - 1, 10);
  for (let r = 0; r < maxScan; r++) {
    const candidate = matrix[r].map(normalizeHeaderKey);
    const hits = [
      findColInRow(candidate, ['namalengkap', 'namapegawai', 'nama']),
      findColInRow(candidate, ['nomorindukpegawai', 'nip']),
      findColInRow(candidate, ['golongan', 'gol']),
      findColInRow(candidate, ['pangkat']),
      findColInRow(candidate, ['jabatan', 'posisi']),
    ].filter((idx) => idx >= 0).length;
    if (hits >= 2) {
      headerRowIdx = r;
      break;
    }
  }

  const headers = matrix[headerRowIdx].map(normalizeHeaderKey);
  const findCol = (aliases: string[]): number => findColInRow(headers, aliases);

  const namaIdx = findCol(['namalengkap', 'namapegawai', 'nama']);
  const nipIdx = findCol(['nomorindukpegawai', 'nip']);
  const pangkatIdx = findCol(['pangkat']);
  const golonganIdx = findCol(['golongan', 'gol']);
  const jabatanIdx = findCol(['jabatan', 'posisi']);

  const firstHeader = headers[0] || '';
  const hasNoCol = firstHeader === 'no' || firstHeader === 'nomor';
  const offset = hasNoCol ? 1 : 0;

  const resolvedNamaIdx = namaIdx >= 0 ? namaIdx : 0 + offset;
  const resolvedNipIdx = nipIdx >= 0 ? nipIdx : 1 + offset;
  const resolvedGolonganIdx = golonganIdx >= 0 ? golonganIdx : 2 + offset;
  const resolvedPangkatIdx = pangkatIdx >= 0 ? pangkatIdx : 3 + offset;
  const resolvedJabatanIdx = jabatanIdx >= 0 ? jabatanIdx : 4 + offset;

  const rows: ImportedPegawaiRow[] = [];
  const seenNipRow = new Map<string, number>();
  for (let i = headerRowIdx + 1; i < matrix.length; i++) {
    const raw = matrix[i];
    const nama = (raw[resolvedNamaIdx] || '').trim();
    const nip = (raw[resolvedNipIdx] || '').replace(/^'+/, '').replace(/\s+/g, '').trim();
    const pangkat = (raw[resolvedPangkatIdx] || '').trim();
    const golongan = (raw[resolvedGolonganIdx] || '').trim();
    const jabatan = (raw[resolvedJabatanIdx] || '').trim();

    if (!nama && !nip && !pangkat && !golongan && !jabatan) {
      continue;
    }

    const rowNumber = i + 1;
    let error: string | undefined;
    if (!nama || !nip || !jabatan) {
      error = 'Nama, NIP, dan Jabatan wajib diisi.';
    } else if (seenNipRow.has(nip)) {
      error = `NIP tidak boleh sama (duplikat dengan baris ${seenNipRow.get(nip)}).`;
    }

    if (nip && !seenNipRow.has(nip)) {
      seenNipRow.set(nip, rowNumber);
    }

    rows.push({
      rowNumber,
      nama,
      nip,
      pangkat,
      golongan,
      jabatan,
      error,
    });
  }

  if (rows.length === 0) {
    throw new Error('Tidak ditemukan baris data pegawai yang dapat diimport.');
  }

  return rows;
};

const parseHtmlTableMatrix = (htmlText: string): string[][] => {
  const doc = new DOMParser().parseFromString(htmlText, 'text/html');
  const rows = Array.from(doc.querySelectorAll('table tr'));
  const matrix: string[][] = [];
  for (const tr of rows) {
    const cells = Array.from(tr.querySelectorAll('th, td')).map((cell) =>
      (cell.textContent || '').replace(/\s+/g, ' ').trim(),
    );
    if (cells.some((c) => c.length > 0)) {
      matrix.push(cells);
    }
  }
  return matrix;
};

const parseSpreadsheetMlMatrix = (xmlText: string): string[][] => {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const rowNodes = Array.from(doc.getElementsByTagName('Row'));
  const matrix: string[][] = [];
  for (const rowNode of rowNodes) {
    const cells = Array.from(rowNode.getElementsByTagName('Cell'));
    const rowValues: string[] = [];
    for (const cell of cells) {
      const idxAttr = cell.getAttribute('ss:Index') || cell.getAttribute('Index');
      if (idxAttr) {
        const targetIdx = Math.max(0, Number(idxAttr) - 1);
        while (rowValues.length < targetIdx) rowValues.push('');
      }
      const dataNode = cell.getElementsByTagName('Data')[0];
      rowValues.push((dataNode?.textContent || cell.textContent || '').trim());
    }
    if (rowValues.some((v) => v.length > 0)) {
      matrix.push(rowValues);
    }
  }
  return matrix;
};

const readOle2WorkbookStream = (buffer: ArrayBuffer): Uint8Array => {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const sectorSize = 1 << view.getUint16(30, true);
  const miniSectorSize = 1 << view.getUint16(32, true);
  const totalFatSectors = view.getUint32(44, true);
  const firstDirSector = view.getUint32(48, true);
  const miniCutoff = view.getUint32(56, true);
  const firstMiniFatSector = view.getUint32(60, true);
  const firstDifatSector = view.getUint32(68, true);

  const sectorOffset = (sec: number): number => (sec + 1) * sectorSize;

  const difat: number[] = [];
  for (let i = 0; i < 109 && difat.length < totalFatSectors; i++) {
    const s = view.getUint32(76 + i * 4, true);
    if (s < 0xfffffffa) difat.push(s);
  }
  let difatSec = firstDifatSector;
  let guard = 0;
  while (difatSec < 0xfffffffa && difat.length < totalFatSectors && guard < 1024) {
    const off = sectorOffset(difatSec);
    const entriesPerSec = sectorSize / 4 - 1;
    for (let i = 0; i < entriesPerSec && difat.length < totalFatSectors; i++) {
      const s = view.getUint32(off + i * 4, true);
      if (s < 0xfffffffa) difat.push(s);
    }
    difatSec = view.getUint32(off + sectorSize - 4, true);
    guard++;
  }

  const fat: number[] = [];
  for (const fatSec of difat) {
    const off = sectorOffset(fatSec);
    if (off + sectorSize > bytes.length) break;
    for (let i = 0; i < sectorSize; i += 4) {
      fat.push(view.getUint32(off + i, true));
    }
  }

  const readSectorChain = (startSec: number, expectedSize?: number): Uint8Array => {
    const chunks: Uint8Array[] = [];
    let sec = startSec;
    let steps = 0;
    while (sec < 0xfffffffa && steps < fat.length) {
      const off = sectorOffset(sec);
      if (off + sectorSize <= bytes.length) {
        chunks.push(bytes.subarray(off, off + sectorSize));
      }
      sec = fat[sec] ?? 0xfffffffe;
      steps++;
    }
    const total = chunks.reduce((s, c) => s + c.length, 0);
    const out = new Uint8Array(expectedSize !== undefined ? Math.min(expectedSize, total) : total);
    let pos = 0;
    for (const c of chunks) {
      const take = Math.min(c.length, out.length - pos);
      if (take <= 0) break;
      out.set(c.subarray(0, take), pos);
      pos += take;
    }
    return out;
  };

  const dirBytes = readSectorChain(firstDirSector);
  const dirView = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength);
  let rootStartSector = 0xfffffffe;
  let workbookStartSector = 0xfffffffe;
  let workbookSize = 0;

  for (let off = 0; off + 128 <= dirBytes.length; off += 128) {
    const nameLen = dirView.getUint16(off + 64, true);
    const entryType = dirBytes[off + 66];
    if (entryType === 0 || nameLen < 2 || nameLen > 64) continue;
    let name = '';
    for (let i = 0; i < nameLen - 2; i += 2) {
      name += String.fromCharCode(dirView.getUint16(off + i, true));
    }
    const startSec = dirView.getUint32(off + 116, true);
    const size = dirView.getUint32(off + 120, true);
    if (entryType === 5) {
      rootStartSector = startSec;
    } else if (name.toLowerCase() === 'workbook' || name.toLowerCase() === 'book') {
      workbookStartSector = startSec;
      workbookSize = size;
      break;
    }
  }

  if (workbookStartSector >= 0xfffffffa) {
    throw new Error('Stream Workbook tidak ditemukan pada file .xls.');
  }

  if (workbookSize < miniCutoff && rootStartSector < 0xfffffffa) {
    const miniStream = readSectorChain(rootStartSector);
    const miniFatBytes = readSectorChain(firstMiniFatSector);
    const mfView = new DataView(
      miniFatBytes.buffer,
      miniFatBytes.byteOffset,
      miniFatBytes.byteLength,
    );
    const miniFat: number[] = [];
    for (let i = 0; i + 4 <= miniFatBytes.length; i += 4) {
      miniFat.push(mfView.getUint32(i, true));
    }
    const out = new Uint8Array(workbookSize);
    let sec = workbookStartSector;
    let pos = 0;
    let steps = 0;
    while (sec < 0xfffffffa && pos < workbookSize && steps < miniFat.length) {
      const off = sec * miniSectorSize;
      const take = Math.min(miniSectorSize, workbookSize - pos);
      if (off + take <= miniStream.length) {
        out.set(miniStream.subarray(off, off + take), pos);
      }
      pos += take;
      sec = miniFat[sec] ?? 0xfffffffe;
      steps++;
    }
    return out;
  }

  return readSectorChain(workbookStartSector, workbookSize);
};

const decodeRkNumber = (rk: number): number => {
  const isInt = (rk & 0x02) !== 0;
  const div100 = (rk & 0x01) !== 0;
  let val: number;
  if (isInt) {
    val = rk >> 2;
  } else {
    const buf = new ArrayBuffer(8);
    const dv = new DataView(buf);
    dv.setUint32(4, rk & 0xfffffffc, true);
    dv.setUint32(0, 0, true);
    val = dv.getFloat64(0, true);
  }
  return div100 ? val / 100 : val;
};

const formatExcelNumeric = (num: number): string => {
  if (!Number.isFinite(num)) return '';
  if (Number.isInteger(num)) return String(num);
  return String(num);
};

const parseBiff8Sst = (records: { id: number; data: Uint8Array }[], startIndex: number): string[] => {
  const sstRecord = records[startIndex];
  const chunks: Uint8Array[] = [sstRecord.data.subarray(8)];
  for (let i = startIndex + 1; i < records.length && records[i].id === 0x003c; i++) {
    chunks.push(records[i].data);
  }

  let chunkIdx = 0;
  let pos = 0;
  const readBytes = (len: number): Uint8Array => {
    const out = new Uint8Array(len);
    let filled = 0;
    while (filled < len && chunkIdx < chunks.length) {
      const avail = chunks[chunkIdx].length - pos;
      if (avail <= 0) {
        chunkIdx++;
        pos = 0;
        continue;
      }
      const take = Math.min(avail, len - filled);
      out.set(chunks[chunkIdx].subarray(pos, pos + take), filled);
      pos += take;
      filled += take;
    }
    return out;
  };
  const readU8 = (): number => readBytes(1)[0] ?? 0;
  const readU16 = (): number => {
    const b = readBytes(2);
    return (b[0] ?? 0) | ((b[1] ?? 0) << 8);
  };
  const readU32 = (): number => {
    const b = readBytes(4);
    return ((b[0] ?? 0) | ((b[1] ?? 0) << 8) | ((b[2] ?? 0) << 16) | ((b[3] ?? 0) << 24)) >>> 0;
  };

  const dv = new DataView(
    sstRecord.data.buffer,
    sstRecord.data.byteOffset,
    sstRecord.data.byteLength,
  );
  const totalUnique = sstRecord.data.length >= 8 ? dv.getUint32(4, true) : 0;
  const strings: string[] = [];
  const latin1 = new TextDecoder('latin1');
  const utf16 = new TextDecoder('utf-16le');

  for (let s = 0; s < totalUnique && chunkIdx < chunks.length; s++) {
    const charCount = readU16();
    let flags = readU8();
    const isRich = (flags & 0x08) !== 0;
    const isExt = (flags & 0x04) !== 0;
    const richRuns = isRich ? readU16() : 0;
    const extSize = isExt ? readU32() : 0;

    let text = '';
    let remaining = charCount;
    while (remaining > 0 && chunkIdx < chunks.length) {
      if (pos >= chunks[chunkIdx].length) {
        chunkIdx++;
        pos = 0;
        if (chunkIdx < chunks.length) {
          flags = chunks[chunkIdx][0] ?? 0;
          pos = 1;
        }
        continue;
      }
      const isUtf16 = (flags & 0x01) !== 0;
      const bytesPerChar = isUtf16 ? 2 : 1;
      const availChars = Math.floor((chunks[chunkIdx].length - pos) / bytesPerChar);
      const takeChars = Math.min(remaining, Math.max(0, availChars));
      if (takeChars === 0) {
        chunkIdx++;
        pos = 0;
        continue;
      }
      const slice = chunks[chunkIdx].subarray(pos, pos + takeChars * bytesPerChar);
      text += isUtf16 ? utf16.decode(slice) : latin1.decode(slice);
      pos += takeChars * bytesPerChar;
      remaining -= takeChars;
    }

    if (richRuns > 0) readBytes(richRuns * 4);
    if (extSize > 0) readBytes(extSize);
    strings.push(text.trim());
  }

  return strings;
};

const parseBiff8Matrix = (buffer: ArrayBuffer): string[][] => {
  const stream = readOle2WorkbookStream(buffer);
  const dv = new DataView(stream.buffer, stream.byteOffset, stream.byteLength);
  const records: { id: number; data: Uint8Array }[] = [];

  for (let off = 0; off + 4 <= stream.length; ) {
    const id = dv.getUint16(off, true);
    const len = dv.getUint16(off + 2, true);
    const dataStart = off + 4;
    if (dataStart + len > stream.length) break;
    records.push({ id, data: stream.subarray(dataStart, dataStart + len) });
    off = dataStart + len;
  }

  let sharedStrings: string[] = [];
  for (let i = 0; i < records.length; i++) {
    if (records[i].id === 0x00fc) {
      sharedStrings = parseBiff8Sst(records, i);
      break;
    }
  }

  const rowsMap = new Map<number, string[]>();
  const setCell = (r: number, c: number, val: string) => {
    const existing = rowsMap.get(r) || [];
    while (existing.length < c) existing.push('');
    existing[c] = val.trim();
    rowsMap.set(r, existing);
  };

  let inFirstWorksheet = false;
  let parsedFirstSheet = false;
  const latin1 = new TextDecoder('latin1');
  const utf16 = new TextDecoder('utf-16le');

  for (const rec of records) {
    if (rec.id === 0x0809) {
      const bofView = new DataView(
        rec.data.buffer,
        rec.data.byteOffset,
        rec.data.byteLength,
      );
      const substreamType = rec.data.length >= 4 ? bofView.getUint16(2, true) : 0;
      inFirstWorksheet = substreamType === 0x0010 && !parsedFirstSheet;
      continue;
    }
    if (rec.id === 0x000a) {
      if (inFirstWorksheet) {
        parsedFirstSheet = true;
        inFirstWorksheet = false;
      }
      continue;
    }
    if (parsedFirstSheet || !inFirstWorksheet || rec.data.length < 6) continue;

    const rdv = new DataView(rec.data.buffer, rec.data.byteOffset, rec.data.byteLength);
    const row = rdv.getUint16(0, true);
    const col = rdv.getUint16(2, true);

    if (rec.id === 0x00fd && rec.data.length >= 10) {
      const sstIdx = rdv.getUint32(6, true);
      setCell(row, col, sharedStrings[sstIdx] || '');
    } else if (rec.id === 0x027e && rec.data.length >= 10) {
      const rk = rdv.getInt32(6, true);
      setCell(row, col, formatExcelNumeric(decodeRkNumber(rk)));
    } else if (rec.id === 0x00bd && rec.data.length >= 10) {
      const count = Math.floor((rec.data.length - 6) / 6);
      for (let idx = 0; idx < count; idx++) {
        const rk = rdv.getInt32(4 + idx * 6 + 2, true);
        setCell(row, col + idx, formatExcelNumeric(decodeRkNumber(rk)));
      }
    } else if (rec.id === 0x0203 && rec.data.length >= 14) {
      const num = rdv.getFloat64(6, true);
      setCell(row, col, formatExcelNumeric(num));
    } else if (rec.id === 0x0204 && rec.data.length >= 9) {
      const strLen = rdv.getUint16(6, true);
      const flags = rec.data[8] ?? 0;
      const isUtf16 = (flags & 0x01) !== 0;
      const slice = rec.data.subarray(9, 9 + strLen * (isUtf16 ? 2 : 1));
      setCell(row, col, isUtf16 ? utf16.decode(slice) : latin1.decode(slice));
    }
  }

  return Array.from(rowsMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, cells]) => cells)
    .filter((cells) => cells.some((c) => c.length > 0));
};

const parseXlsBufferMatrix = async (buffer: ArrayBuffer): Promise<string[][]> => {
  const bytes = new Uint8Array(buffer);
  const isZip =
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;
  if (isZip) {
    return parseXlsxMatrix(buffer);
  }

  const isOle2 =
    bytes.length >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0;
  if (isOle2) {
    return parseBiff8Matrix(buffer);
  }

  const text = new TextDecoder('utf-8').decode(bytes);
  const lower = text.toLowerCase();
  if (lower.includes('<table') && lower.includes('<tr')) {
    return parseHtmlTableMatrix(text);
  }
  if (lower.includes('<workbook') && lower.includes('<row')) {
    return parseSpreadsheetMlMatrix(text);
  }
  return parseCsvMatrix(text);
};

export const parsePegawaiExcelFile = async (file: File): Promise<ImportedPegawaiRow[]> => {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.xlsx')) {
    const buffer = await file.arrayBuffer();
    const matrix = await parseXlsxMatrix(buffer);
    return mapMatrixToPegawaiRows(matrix);
  }
  if (lowerName.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    const matrix = await parseXlsBufferMatrix(buffer);
    return mapMatrixToPegawaiRows(matrix);
  }
  if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv')) {
    const text = await file.text();
    const matrix = parseCsvMatrix(text);
    return mapMatrixToPegawaiRows(matrix);
  }
  throw new Error('Format file tidak didukung. Gunakan file .xls, .xlsx, atau .csv.');
};

const crc32Table = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

const computeCrc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = crc32Table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const buildSimpleZip = (files: { name: string; content: string }[]): Blob => {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const crc = computeCrc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  return new Blob([...localParts, ...centralParts, eocd] as BlobPart[], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
};

const escapeXmlText = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const downloadTemplatePegawaiXlsx = () => {
  const sampleRows = [
    ['Nama', 'NIP', 'Golongan', 'Pangkat', 'Jabatan'],
    ['Dr. H. Bambang Setiawan, M.Ed.', '198507112009021002', 'III/c', 'Penata', 'Pranata Komputer Ahli Muda'],
    ['Siti Aminah, S.Sos.', '199004152015032004', 'III/b', 'Penata Muda Tk. I', 'Analis SDM Aparatur'],
  ];

  const colLetters = ['A', 'B', 'C', 'D', 'E'];
  const rowsXml = sampleRows
    .map((row, rIdx) => {
      const cellsXml = row
        .map(
          (val, cIdx) =>
            `<c r="${colLetters[cIdx]}${rIdx + 1}" t="inlineStr"><is><t>${escapeXmlText(val)}</t></is></c>`,
        )
        .join('');
      return `<row r="${rIdx + 1}">${cellsXml}</row>`;
    })
    .join('');

  const sheetXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetData>${rowsXml}</sheetData>` +
    '</worksheet>';

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '</Types>';

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets><sheet name="Data Pegawai" sheetId="1" r:id="rId1"/></sheets>' +
    '</workbook>';

  const workbookRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '</Relationships>';

  const blob = buildSimpleZip([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
  ]);

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'template_import_pegawai.xlsx';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

