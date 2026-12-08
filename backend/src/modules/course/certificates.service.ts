import { computeGrade } from '../../core/attempts/policy.js';
import { PG_ERROR, isPgError } from '../../core/db/errors.js';
import type { Certificate } from '../../core/db/schema/activity.js';
import type { RootDatabase, Tx } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import { generateCertificateCode } from './certificate-code.js';
import {
  findCertificateByUserAndTopic,
  findCertificatesByUser,
  findPublicCertificateByCode,
  findUserHolderName,
  insertCertificateInSavepoint,
} from './certificates.repository.js';
import type { MyCertificatesResponse, PublicCertificateView } from './course.schema.js';

const MAX_CODE_RETRIES = 5;
const PUBLIC_CODE_UNIQUE_CONSTRAINT = 'certificates_public_code_unique';
const USER_TOPIC_UNIQUE_CONSTRAINT = 'certificates_user_topic_key';

export type IssueCertificateInput = {
  userId: string;
  topicId: string;
  attemptId: string;
  percent: number;
  issuedAt: Date;
};

export type IssueCertificateDeps = {
  generateCode?: (() => string) | undefined;
};

export type CertificatesServiceDeps = {
  db: RootDatabase;
};

export type CertificatesService = {
  verifyByCode: (code: string) => Promise<PublicCertificateView>;
  listMine: (userId: string) => Promise<MyCertificatesResponse>;
};

export async function issueCourseCertificateInTx(
  tx: Tx,
  input: IssueCertificateInput,
  deps: IssueCertificateDeps = {},
): Promise<Certificate> {
  const generateCode = deps.generateCode ?? generateCertificateCode;
  const userRow = await findUserHolderName(tx, input.userId);
  if (!userRow) {
    throw new AppError('NOT_FOUND', 'User not found');
  }

  const holderName = userRow.name.trim();
  if (holderName.length === 0) {
    throw new AppError(
      'PROFILE_NAME_REQUIRED',
      'Profile name is required before receiving a certificate',
    );
  }

  for (let attempt = 0; ; attempt += 1) {
    const publicCode = generateCode();
    try {
      return await insertCertificateInSavepoint(tx, {
        publicCode,
        userId: input.userId,
        topicId: input.topicId,
        attemptId: input.attemptId,
        holderName,
        percent: input.percent,
        issuedAt: input.issuedAt,
      });
    } catch (error) {
      if (isPgError(error, PG_ERROR.uniqueViolation, USER_TOPIC_UNIQUE_CONSTRAINT)) {
        const existing = await findCertificateByUserAndTopic(tx, input.userId, input.topicId);
        if (!existing) {
          throw error;
        }
        return existing;
      }
      if (
        isPgError(error, PG_ERROR.uniqueViolation, PUBLIC_CODE_UNIQUE_CONSTRAINT) &&
        attempt < MAX_CODE_RETRIES
      ) {
        continue;
      }
      throw error;
    }
  }
}

export function createCertificatesService({ db }: CertificatesServiceDeps): CertificatesService {
  return {
    async verifyByCode(code) {
      const normalized = code.trim().toUpperCase();
      const row = await findPublicCertificateByCode(db, normalized);
      if (!row) {
        throw new AppError('NOT_FOUND', 'Certificate not found');
      }
      return {
        publicCode: row.publicCode,
        holderName: row.holderName,
        topicId: row.topicId,
        topicName: row.topicName,
        percent: row.percent,
        grade: computeGrade(row.percent),
        issuedAt: row.issuedAt.toISOString(),
      };
    },

    async listMine(userId) {
      const rows = await findCertificatesByUser(db, userId);
      return {
        items: rows.map((row) => ({
          id: row.id,
          publicCode: row.publicCode,
          topicId: row.topicId,
          topicName: row.topicName,
          attemptId: row.attemptId,
          holderName: row.holderName,
          percent: row.percent,
          grade: computeGrade(row.percent),
          issuedAt: row.issuedAt.toISOString(),
        })),
      };
    },
  };
}
