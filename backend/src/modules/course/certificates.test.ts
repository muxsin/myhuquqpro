import { randomUUID } from 'node:crypto';
import pg from 'pg';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../../tests/helpers/fake-db.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import {
  CERTIFICATE_CODE_ALPHABET,
  CERTIFICATE_CODE_RE,
  CERTIFICATE_VERIFY_RATE_LIMIT,
} from '../../core/config/constants.js';
import { users } from '../../core/db/schema/accounts.js';
import { certificates } from '../../core/db/schema/activity.js';
import type { RootDatabase, Tx } from '../../core/db/tx.js';
import { generateCertificateCode } from './certificate-code.js';
import { issueCourseCertificateInTx } from './certificates.service.js';
import { publicCertificateSchema } from './course.schema.js';

function makePgUniqueError(constraint: string): Error {
  const pgErr = new pg.DatabaseError('duplicate key value violates unique constraint', 0, 'error');
  pgErr.code = '23505';
  pgErr.constraint = constraint;
  return new Error('Query failed', { cause: pgErr });
}

function makeFakeRootDbForVerify(row?: {
  publicCode: string;
  holderName: string;
  topicId: string;
  topicName: { uz: string };
  percent: number;
  issuedAt: Date;
}): RootDatabase {
  const select = vi.fn().mockImplementation(() => ({
    from: vi.fn().mockReturnValue({
      innerJoin: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(row ? [row] : []),
      }),
    }),
  }));
  return { select } as unknown as RootDatabase;
}

describe('certificate code generator (unit)', () => {
  it('generates codes matching MHP-XXXX-XXXX over the 32-character ambiguity-free alphabet', () => {
    expect(CERTIFICATE_CODE_ALPHABET).toHaveLength(32);
    for (const ambiguous of ['0', '1', 'I', 'O']) {
      expect(CERTIFICATE_CODE_ALPHABET).not.toContain(ambiguous);
    }
    for (let i = 0; i < 200; i += 1) {
      const code = generateCertificateCode();
      expect(code).toMatch(CERTIFICATE_CODE_RE);
    }
  });
});

describe('certificates routes (unit)', () => {
  it('normalizes lowercase certificate code before regex and omits id, userId, email, attemptId', async () => {
    const issuedAt = new Date('2026-06-01T12:00:00.000Z');
    const fakeRow = {
      publicCode: 'MHP-ABCD-2345',
      holderName: 'Ali Valiyev',
      topicId: 'konstitutsiya',
      topicName: { uz: 'Konstitutsiya' },
      percent: 95,
      issuedAt,
    };
    const { app } = buildTestApp({
      db: { ...fakeDb(), db: makeFakeRootDbForVerify(fakeRow) },
    });

    const res = await request(app).get('/api/certificates/mhp-abcd-2345');
    expect(res.status).toBe(200);
    expect(publicCertificateSchema.parse(res.body)).toEqual({
      publicCode: 'MHP-ABCD-2345',
      holderName: 'Ali Valiyev',
      topicId: 'konstitutsiya',
      topicName: { uz: 'Konstitutsiya' },
      percent: 95,
      grade: 'A+',
      issuedAt: issuedAt.toISOString(),
    });
    expect(res.body).not.toHaveProperty('id');
    expect(res.body).not.toHaveProperty('userId');
    expect(res.body).not.toHaveProperty('email');
    expect(res.body).not.toHaveProperty('attemptId');
  });

  it('rejects malformed codes with 422, unknown valid code with 404, and requires auth on /me/certificates', async () => {
    const { app } = buildTestApp({
      db: { ...fakeDb(), db: makeFakeRootDbForVerify(undefined) },
    });

    for (const badCode of [
      'bad',
      'MHP-0000-2222',
      'MHP-1111-2222',
      'MHP-IIII-2222',
      'MHP-OOOO-2222',
      'MHP-ABC-2222',
      "' OR 1=1 --",
    ]) {
      const res = await request(app).get(`/api/certificates/${encodeURIComponent(badCode)}`);
      expect(res.status).toBe(422);
      expect(errorBody(res).error.code).toBe('VALIDATION_ERROR');
    }

    const notFound = await request(app).get('/api/certificates/MHP-2345-6789');
    expect(notFound.status).toBe(404);
    expect(errorBody(notFound).error.code).toBe('NOT_FOUND');

    const myGuest = await request(app).get('/api/me/certificates');
    expect(myGuest.status).toBe(401);
    expect(errorBody(myGuest).error.code).toBe('UNAUTHORIZED');
  });

  it('rate limits GET /api/certificates/:code at 30 req/min per IP (31st -> 429)', async () => {
    const { app } = buildTestApp({
      db: { ...fakeDb(), db: makeFakeRootDbForVerify(undefined) },
      env: { TRUST_PROXY: 1 },
    });

    for (let i = 0; i < CERTIFICATE_VERIFY_RATE_LIMIT; i += 1) {
      const res = await request(app)
        .get('/api/certificates/MHP-2345-6789')
        .set('X-Forwarded-For', '203.0.113.50');
      expect(res.status).toBe(404);
    }

    const blocked = await request(app)
      .get('/api/certificates/MHP-2345-6789')
      .set('X-Forwarded-For', '203.0.113.50');
    expect(blocked.status).toBe(429);
    expect(errorBody(blocked).error.code).toBe('RATE_LIMITED');

    const otherIp = await request(app)
      .get('/api/certificates/MHP-2345-6789')
      .set('X-Forwarded-For', '203.0.113.51');
    expect(otherIp.status).toBe(404);
  });
});

describe('issueCourseCertificateInTx savepoint handling (unit)', () => {
  it('retries up to 5 times on certificates_public_code_unique and throws on 6th collision', async () => {
    const userId = randomUUID();
    const attemptId = randomUUID();
    const issuedAt = new Date('2026-06-01T10:00:00.000Z');
    const existingRow = {
      id: randomUUID(),
      publicCode: 'MHP-ZZZZ-9999',
      userId,
      topicId: 'konstitutsiya',
      attemptId,
      holderName: 'Ali',
      percent: 95,
      issuedAt,
    };

    const makeMockTx = (failCount: number) => {
      let insertAttempt = 0;
      const select = vi.fn().mockImplementation(() => ({
        from: vi.fn().mockImplementation((table: unknown) => {
          if (table === users) {
            return { where: vi.fn().mockResolvedValue([{ name: ' Ali ' }]) };
          }
          if (table === certificates) {
            return { where: vi.fn().mockResolvedValue([existingRow]) };
          }
          throw new Error('Unexpected table');
        }),
      }));
      const transaction = vi
        .fn()
        .mockImplementation(async (work: (sp: unknown) => Promise<unknown>) => {
          insertAttempt += 1;
          const sp = {
            insert: vi.fn().mockReturnValue({
              values: vi.fn().mockReturnValue({
                returning: vi.fn().mockImplementation(() => {
                  if (insertAttempt <= failCount) {
                    return Promise.reject(makePgUniqueError('certificates_public_code_unique'));
                  }
                  return Promise.resolve([existingRow]);
                }),
              }),
            }),
          };
          return work(sp);
        });
      return { tx: { select, transaction } as unknown as Tx, transaction };
    };

    const codes = [
      'MHP-2222-2222',
      'MHP-3333-3333',
      'MHP-4444-4444',
      'MHP-5555-5555',
      'MHP-6666-6666',
      'MHP-ZZZZ-9999',
    ];
    let idx = 0;
    const { tx: txOk, transaction: spOk } = makeMockTx(5);
    const cert = await issueCourseCertificateInTx(
      txOk,
      { userId, topicId: 'konstitutsiya', attemptId, percent: 95, issuedAt },
      { generateCode: () => codes[idx++]! },
    );
    expect(cert.publicCode).toBe('MHP-ZZZZ-9999');
    expect(spOk).toHaveBeenCalledTimes(6);

    const { tx: txExhausted, transaction: spExhausted } = makeMockTx(6);
    await expect(
      issueCourseCertificateInTx(
        txExhausted,
        { userId, topicId: 'konstitutsiya', attemptId, percent: 95, issuedAt },
        { generateCode: () => 'MHP-2222-2222' },
      ),
    ).rejects.toThrow('Query failed');
    expect(spExhausted).toHaveBeenCalledTimes(6);
  });

  it('returns existing certificate on certificates_user_topic_key conflict and rejects empty holder name', async () => {
    const userId = randomUUID();
    const existingRow = {
      id: randomUUID(),
      publicCode: 'MHP-FIRST-CERT',
      userId,
      topicId: 'konstitutsiya',
      attemptId: randomUUID(),
      holderName: 'Original Name',
      percent: 90,
      issuedAt: new Date('2026-06-01T10:00:00.000Z'),
    };
    const txDup = {
      select: vi.fn().mockImplementation(() => ({
        from: vi.fn().mockImplementation((table: unknown) => {
          if (table === users) {
            return { where: vi.fn().mockResolvedValue([{ name: 'New Name' }]) };
          }
          if (table === certificates) {
            return { where: vi.fn().mockResolvedValue([existingRow]) };
          }
          throw new Error('Unexpected table');
        }),
      })),
      transaction: vi.fn().mockRejectedValue(makePgUniqueError('certificates_user_topic_key')),
    } as unknown as Tx;

    const returned = await issueCourseCertificateInTx(txDup, {
      userId,
      topicId: 'konstitutsiya',
      attemptId: randomUUID(),
      percent: 100,
      issuedAt: new Date(),
    });
    expect(returned).toEqual(existingRow);

    const txBlankName = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([{ name: '   ' }]),
        }),
      }),
    } as unknown as Tx;

    await expect(
      issueCourseCertificateInTx(txBlankName, {
        userId,
        topicId: 'konstitutsiya',
        attemptId: randomUUID(),
        percent: 95,
        issuedAt: new Date(),
      }),
    ).rejects.toMatchObject({ code: 'PROFILE_NAME_REQUIRED', status: 409 });
  });
});
