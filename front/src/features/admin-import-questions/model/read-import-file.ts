import {
  QUESTION_IMPORT_FILE_MAX_BYTES,
  QUESTION_IMPORT_MAX_ITEMS,
} from '@/entities/admin-question';

export type ImportFileError = 'tooLarge' | 'badJson' | 'noItems' | 'tooMany';

export type ReadImportFileResult =
  { ok: true; items: unknown[] } | { ok: false; error: ImportFileError };

export function extractImportItems(parsed: unknown): unknown[] | null {
  if (Array.isArray(parsed)) return parsed;
  if (typeof parsed === 'object' && parsed !== null && 'items' in parsed) {
    const { items } = parsed as { items: unknown };
    return Array.isArray(items) ? items : null;
  }
  return null;
}

export async function readImportFile(file: File): Promise<ReadImportFileResult> {
  if (file.size > QUESTION_IMPORT_FILE_MAX_BYTES) return { ok: false, error: 'tooLarge' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    return { ok: false, error: 'badJson' };
  }
  const items = extractImportItems(parsed);
  if (items === null) return { ok: false, error: 'badJson' };
  if (items.length === 0) return { ok: false, error: 'noItems' };
  if (items.length > QUESTION_IMPORT_MAX_ITEMS) return { ok: false, error: 'tooMany' };
  return { ok: true, items };
}
