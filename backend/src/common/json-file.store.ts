import * as fs from 'node:fs';
import * as path from 'node:path';

export const readJsonArrayFile = <T>(
  dir: string,
  fileName: string,
  fallback: T[] = [],
  requireNonEmpty = false,
): T[] => {
  try {
    const filePath = path.join(dir, fileName);
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed) && (!requireNonEmpty || parsed.length > 0)) {
        return parsed as T[];
      }
    }
  } catch {
    // use fallback
  }
  return [...fallback];
};

export const writeJsonArrayFile = <T>(
  dir: string,
  fileName: string,
  data: T[],
): void => {
  try {
    fs.writeFileSync(
      path.join(dir, fileName),
      JSON.stringify(data, null, 2),
      'utf-8',
    );
  } catch (error) {
    console.error(`[Storage] Gagal menyimpan ${fileName}:`, error);
  }
};
