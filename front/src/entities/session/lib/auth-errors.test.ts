import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api';
import { extractValidationFields, mapAuthApiError, type AuthTranslator } from './auth-errors';

const t: AuthTranslator = (key) => key;

function apiErr(status: number, code: string, message: string, details?: unknown) {
  return new ApiError({ status, code, message, details });
}

describe('auth-errors', () => {
  it('extracts validation fields from array details and fieldErrors objects', () => {
    expect(
      extractValidationFields([
        { path: 'email' },
        { path: '' },
        { path: 123 },
        null,
        { other: 'x' },
      ]),
    ).toEqual(['email']);

    expect(
      extractValidationFields({
        fieldErrors: {
          email: ['invalid'],
          password: [],
          name: 'not-array',
        },
      }),
    ).toEqual(['email']);

    expect(extractValidationFields({ fieldErrors: null })).toEqual([]);
    expect(extractValidationFields('bad')).toEqual([]);
  });

  it('maps non-ApiError, network, rate-limit, and conflict errors', () => {
    expect(mapAuthApiError(new Error('boom'), t, ['email'])).toEqual({
      fieldErrors: {},
      formError: 'errors.generic',
    });

    expect(mapAuthApiError(apiErr(0, 'NETWORK_ERROR', 'net'), t, ['email'])).toEqual({
      fieldErrors: {},
      formError: 'errors.network',
    });

    expect(mapAuthApiError(apiErr(429, 'RATE_LIMITED', 'slow'), t, ['email'])).toEqual({
      fieldErrors: {},
      formError: 'errors.rateLimited',
    });

    expect(mapAuthApiError(apiErr(409, 'CONFLICT', 'exists'), t, ['email'])).toEqual({
      fieldErrors: {},
      formError: 'errors.emailTaken',
    });
  });

  it('maps 422 validation errors per context and allowedFields', () => {
    expect(
      mapAuthApiError(
        apiErr(422, 'VALIDATION_ERROR', 'bad', [{ path: 'email' }, { path: 'password' }]),
        t,
        ['email', 'password'],
        { context: 'login' },
      ),
    ).toEqual({
      fieldErrors: {
        email: 'validation.emailInvalid',
        password: 'validation.passwordRequired',
      },
      formError: null,
    });

    expect(
      mapAuthApiError(
        apiErr(422, 'VALIDATION_ERROR', 'bad', [{ path: 'password' }, { path: 'unknown' }]),
        t,
        ['email', 'password'],
        { context: 'register' },
      ),
    ).toEqual({
      fieldErrors: { password: 'validation.passwordMin' },
      formError: null,
    });

    expect(
      mapAuthApiError(apiErr(422, 'VALIDATION_ERROR', 'bad', [{ path: 'other' }]), t, ['email'], {
        context: 'reset',
      }),
    ).toEqual({
      fieldErrors: {},
      formError: 'errors.resetTokenInvalid',
    });

    expect(mapAuthApiError(apiErr(422, 'VALIDATION_ERROR', 'bad'), t, ['email'])).toEqual({
      fieldErrors: {},
      formError: 'errors.validationFailed',
    });
  });

  it('maps error codes and status-based contexts (401, reset 400/404, google 503/other)', () => {
    expect(mapAuthApiError(apiErr(400, 'INVALID_CREDENTIALS', 'bad'), t, [])).toEqual({
      fieldErrors: {},
      formError: 'errors.invalidCredentials',
    });

    expect(
      mapAuthApiError(apiErr(401, 'UNAUTHORIZED', 'no'), t, [], { context: 'google' }),
    ).toEqual({
      fieldErrors: {},
      formError: 'errors.googleFailed',
    });

    expect(mapAuthApiError(apiErr(401, 'UNAUTHORIZED', 'no'), t, [], { context: 'login' })).toEqual(
      {
        fieldErrors: {},
        formError: 'errors.invalidCredentials',
      },
    );

    expect(mapAuthApiError(apiErr(401, 'UNAUTHORIZED', 'no'), t, [])).toEqual({
      fieldErrors: {},
      formError: 'errors.generic',
    });

    expect(
      mapAuthApiError(apiErr(404, 'NOT_FOUND', 'missing'), t, [], { context: 'reset' }),
    ).toEqual({
      fieldErrors: {},
      formError: 'errors.resetTokenInvalid',
    });

    expect(
      mapAuthApiError(apiErr(503, 'SERVICE_UNAVAILABLE', 'down'), t, [], {
        context: 'google',
      }),
    ).toEqual({
      fieldErrors: {},
      formError: 'errors.googleUnavailable',
    });

    expect(mapAuthApiError(apiErr(500, 'INTERNAL', 'err'), t, [], { context: 'google' })).toEqual({
      fieldErrors: {},
      formError: 'errors.googleFailed',
    });

    expect(mapAuthApiError(apiErr(500, 'INTERNAL', 'err'), t, [])).toEqual({
      fieldErrors: {},
      formError: 'errors.generic',
    });
  });
});
