import { sql } from 'drizzle-orm';
import { customType, timestamp, uuid } from 'drizzle-orm/pg-core';
import { z } from 'zod';

const localizedString = z.string().trim().min(1);

export const i18nTextSchema = z.object({
  uz: localizedString,
  ru: localizedString.optional(),
  en: localizedString.optional(),
});

export type I18nText = z.infer<typeof i18nTextSchema>;

export const I18N_OPTIONS_COUNT = 4;

export const i18nOptionsSchema = z.array(i18nTextSchema).length(I18N_OPTIONS_COUNT);

export type I18nOptions = z.infer<typeof i18nOptionsSchema>;

function jsonbOf<T>(schema: z.ZodType<T>) {
  return customType<{ data: T; driverData: string }>({
    dataType: () => 'jsonb',
    toDriver: (value) => JSON.stringify(schema.parse(value)),
    fromDriver: (value) => schema.parse(typeof value === 'string' ? JSON.parse(value) : value),
  });
}

export const i18nText = jsonbOf<I18nText>(i18nTextSchema);
export const i18nOptions = jsonbOf<I18nOptions>(i18nOptionsSchema);

export const citext = customType<{ data: string }>({
  dataType: () => 'citext',
});

export const id = () =>
  uuid()
    .primaryKey()
    .default(sql`uuidv7()`);

export const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const updatedAt = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => sql`now()`);

export const timestamps = () => ({ createdAt: createdAt(), updatedAt: updatedAt() });

export const deletedAt = () => timestamp({ withTimezone: true });

export const softDelete = () => ({ deletedAt: deletedAt() });

export const timestamptz = (name?: string) =>
  name === undefined ? timestamp({ withTimezone: true }) : timestamp(name, { withTimezone: true });
