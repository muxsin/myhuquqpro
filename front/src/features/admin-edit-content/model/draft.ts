import { z } from 'zod';
import type { ContentField } from './types';

export const CONTENT_LOCALES = ['uz', 'ru', 'en'] as const;

export type Draft = Record<string, string>;
export type DraftErrorCode = 'required' | 'tooLong' | 'number' | 'invalid';
export type DraftErrors = Record<string, DraftErrorCode>;

export function draftKeys(field: ContentField): string[] {
  if (field.kind === 'i18n' || field.kind === 'i18nArea') {
    return CONTENT_LOCALES.map((locale) => `${field.name}.${locale}`);
  }
  return [field.name];
}

export function emptyDraft(fields: readonly ContentField[]): Draft {
  const draft: Draft = {};
  for (const field of fields) {
    for (const key of draftKeys(field)) {
      draft[key] = field.kind === 'checkbox' ? 'true' : '';
    }
  }
  return draft;
}

function asText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

export function draftFromSource(
  fields: readonly ContentField[],
  source: Record<string, unknown>,
): Draft {
  const draft = emptyDraft(fields);
  for (const field of fields) {
    const value = source[field.name];
    if (field.kind === 'i18n' || field.kind === 'i18nArea') {
      const record = typeof value === 'object' && value !== null ? value : {};
      for (const locale of CONTENT_LOCALES) {
        draft[`${field.name}.${locale}`] = asText((record as Record<string, unknown>)[locale]);
      }
    } else {
      draft[field.name] = asText(value);
    }
  }
  return draft;
}

export const DEFAULT_TEXT_MAX = 300;

export type PayloadResult =
  { ok: true; payload: Record<string, unknown> } | { ok: false; errors: DraftErrors };

function checkLength(value: string, field: ContentField): DraftErrorCode | null {
  if (value.length > (field.maxLength ?? DEFAULT_TEXT_MAX)) return 'tooLong';
  return null;
}

export function buildPayload(fields: readonly ContentField[], draft: Draft): PayloadResult {
  const payload: Record<string, unknown> = {};
  const errors: DraftErrors = {};

  for (const field of fields) {
    if (field.kind === 'i18n' || field.kind === 'i18nArea') {
      const value: Record<string, string> = {};
      for (const locale of CONTENT_LOCALES) {
        const key = `${field.name}.${locale}`;
        const text = (draft[key] ?? '').trim();
        const lengthError = checkLength(text, field);
        if (lengthError) errors[key] = lengthError;
        if (text) value[locale] = text;
        else if (locale === 'uz') errors[key] = 'required';
      }
      payload[field.name] = value;
      continue;
    }

    const raw = (draft[field.name] ?? '').trim();

    if (field.kind === 'checkbox') {
      payload[field.name] = draft[field.name] === 'true';
      continue;
    }

    if (field.kind === 'number') {
      const parsed = z
        .number()
        .int()
        .min(field.min ?? 0)
        .max(field.max ?? Number.MAX_SAFE_INTEGER)
        .safeParse(raw === '' ? Number.NaN : Number(raw));
      if (parsed.success) payload[field.name] = parsed.data;
      else errors[field.name] = 'number';
      continue;
    }

    if (raw === '') {
      if (field.required) errors[field.name] = 'required';
      else if (field.nullable) payload[field.name] = null;
      continue;
    }

    const lengthError = checkLength(raw, field);
    if (lengthError) errors[field.name] = lengthError;
    payload[field.name] = raw;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, payload };
}

const ServerDetailsSchema = z.array(z.object({ path: z.string() }));

export function serverFieldErrors(details: unknown, fields: readonly ContentField[]): DraftErrors {
  const parsed = ServerDetailsSchema.safeParse(details);
  if (!parsed.success) return {};
  const known = new Set(fields.flatMap(draftKeys));
  const errors: DraftErrors = {};
  for (const { path } of parsed.data) {
    if (known.has(path)) errors[path] = 'invalid';
    else if (known.has(`${path}.uz`)) errors[`${path}.uz`] = 'invalid';
  }
  return errors;
}
