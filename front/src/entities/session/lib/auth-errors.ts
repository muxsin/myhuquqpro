import { ApiError } from '@/shared/api';

export type AuthErrorKey =
  | 'errors.invalidCredentials'
  | 'errors.emailTaken'
  | 'errors.rateLimited'
  | 'errors.resetTokenInvalid'
  | 'errors.googleFailed'
  | 'errors.googleUnavailable'
  | 'errors.validationFailed'
  | 'errors.network'
  | 'errors.generic';

export type AuthValidationKey =
  | 'validation.emailInvalid'
  | 'validation.passwordRequired'
  | 'validation.passwordMin'
  | 'validation.nameLength'
  | 'validation.tokenRequired';

export type AuthTranslator = (key: AuthErrorKey | AuthValidationKey) => string;

const ERROR_CODE_KEY_MAP: Readonly<Record<string, AuthErrorKey>> = {
  INVALID_CREDENTIALS: 'errors.invalidCredentials',
  CONFLICT: 'errors.emailTaken',
  EMAIL_TAKEN: 'errors.emailTaken',
  EMAIL_ALREADY_EXISTS: 'errors.emailTaken',
  RATE_LIMITED: 'errors.rateLimited',
  RESET_TOKEN_INVALID: 'errors.resetTokenInvalid',
  TOKEN_INVALID: 'errors.resetTokenInvalid',
  TOKEN_EXPIRED: 'errors.resetTokenInvalid',
  GOOGLE_EMAIL_UNVERIFIED: 'errors.googleFailed',
  GOOGLE_TOKEN_INVALID: 'errors.googleFailed',
  VALIDATION_ERROR: 'errors.validationFailed',
  NETWORK_ERROR: 'errors.network',
};

const FIELD_VALIDATION_KEY_MAP: Readonly<Record<string, AuthValidationKey>> = {
  email: 'validation.emailInvalid',
  password: 'validation.passwordMin',
  name: 'validation.nameLength',
  token: 'validation.tokenRequired',
};

export function extractValidationFields(details: unknown): string[] {
  if (Array.isArray(details)) {
    const fields: string[] = [];
    for (const item of details) {
      if (
        typeof item === 'object' &&
        item !== null &&
        'path' in item &&
        typeof item.path === 'string' &&
        item.path.length > 0
      ) {
        fields.push(item.path);
      }
    }
    return fields;
  }

  if (typeof details === 'object' && details !== null && 'fieldErrors' in details) {
    const fieldErrors = (details as { fieldErrors?: unknown }).fieldErrors;
    if (typeof fieldErrors === 'object' && fieldErrors !== null) {
      return Object.entries(fieldErrors)
        .filter(([, value]) => Array.isArray(value) && value.length > 0)
        .map(([key]) => key);
    }
  }

  return [];
}

export type MappedAuthError<TField extends string> = {
  fieldErrors: Partial<Record<TField, string>>;
  formError: string | null;
};

export function mapAuthApiError<TField extends string>(
  error: unknown,
  t: AuthTranslator,
  allowedFields: readonly TField[],
  options?: {
    context?: 'login' | 'register' | 'google' | 'forgot' | 'reset';
  },
): MappedAuthError<TField> {
  if (!(error instanceof ApiError)) {
    return { fieldErrors: {}, formError: t('errors.generic') };
  }

  if (error.status === 0 || error.code === 'NETWORK_ERROR') {
    return { fieldErrors: {}, formError: t('errors.network') };
  }

  if (error.status === 429 || error.code === 'RATE_LIMITED') {
    return { fieldErrors: {}, formError: t('errors.rateLimited') };
  }

  if (error.status === 409) {
    return { fieldErrors: {}, formError: t('errors.emailTaken') };
  }

  if (error.status === 422 || error.code === 'VALIDATION_ERROR') {
    const fields = extractValidationFields(error.details);
    const fieldErrors: Partial<Record<TField, string>> = {};
    let hasMappedField = false;

    for (const field of fields) {
      if ((allowedFields as readonly string[]).includes(field)) {
        const typedField = field as TField;
        const validationKey = FIELD_VALIDATION_KEY_MAP[field];
        if (validationKey) {
          fieldErrors[typedField] =
            options?.context === 'login' && field === 'password'
              ? t('validation.passwordRequired')
              : t(validationKey);
          hasMappedField = true;
        }
      }
    }

    if (hasMappedField) {
      return { fieldErrors, formError: null };
    }
    if (options?.context === 'reset') {
      return { fieldErrors: {}, formError: t('errors.resetTokenInvalid') };
    }
    return { fieldErrors: {}, formError: t('errors.validationFailed') };
  }

  const mappedKey = ERROR_CODE_KEY_MAP[error.code];
  if (mappedKey) {
    return { fieldErrors: {}, formError: t(mappedKey) };
  }

  if (error.status === 401) {
    if (options?.context === 'google') {
      return { fieldErrors: {}, formError: t('errors.googleFailed') };
    }
    if (options?.context === 'login') {
      return { fieldErrors: {}, formError: t('errors.invalidCredentials') };
    }
    return { fieldErrors: {}, formError: t('errors.generic') };
  }

  if (options?.context === 'reset' && (error.status === 400 || error.status === 404)) {
    return { fieldErrors: {}, formError: t('errors.resetTokenInvalid') };
  }

  if (options?.context === 'google') {
    if (error.status === 503 || error.code === 'SERVICE_UNAVAILABLE') {
      return { fieldErrors: {}, formError: t('errors.googleUnavailable') };
    }
    return { fieldErrors: {}, formError: t('errors.googleFailed') };
  }

  return { fieldErrors: {}, formError: t('errors.generic') };
}
