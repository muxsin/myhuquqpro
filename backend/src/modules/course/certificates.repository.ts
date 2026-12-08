import { and, desc, eq, isNull } from 'drizzle-orm';
import { users } from '../../core/db/schema/accounts.js';
import { certificates } from '../../core/db/schema/activity.js';
import type { Certificate, NewCertificate } from '../../core/db/schema/activity.js';
import { topics } from '../../core/db/schema/content.js';
import type { Executor, Tx } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';

export type PublicCertificateRow = {
  publicCode: string;
  holderName: string;
  topicId: string;
  topicName: I18nText;
  percent: number;
  issuedAt: Date;
};

export type MyCertificateRow = PublicCertificateRow & {
  id: string;
  attemptId: string;
};

export async function findUserHolderName(
  executor: Executor,
  userId: string,
): Promise<{ name: string } | undefined> {
  const [row] = await executor
    .select({ name: users.name })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)));
  return row;
}

export async function findCertificateByUserAndTopic(
  executor: Executor,
  userId: string,
  topicId: string,
): Promise<Certificate | undefined> {
  const [row] = await executor
    .select()
    .from(certificates)
    .where(and(eq(certificates.userId, userId), eq(certificates.topicId, topicId)));
  return row;
}

export async function findCertificateCodesByUser(
  executor: Executor,
  userId: string,
): Promise<{ topicId: string; publicCode: string }[]> {
  return executor
    .select({
      topicId: certificates.topicId,
      publicCode: certificates.publicCode,
    })
    .from(certificates)
    .where(eq(certificates.userId, userId));
}

export async function findPublicCertificateByCode(
  executor: Executor,
  publicCode: string,
): Promise<PublicCertificateRow | undefined> {
  const [row] = await executor
    .select({
      publicCode: certificates.publicCode,
      holderName: certificates.holderName,
      topicId: certificates.topicId,
      topicName: topics.name,
      percent: certificates.percent,
      issuedAt: certificates.issuedAt,
    })
    .from(certificates)
    .innerJoin(topics, eq(certificates.topicId, topics.id))
    .where(eq(certificates.publicCode, publicCode));
  return row;
}

export async function findCertificatesByUser(
  executor: Executor,
  userId: string,
): Promise<MyCertificateRow[]> {
  return executor
    .select({
      id: certificates.id,
      publicCode: certificates.publicCode,
      holderName: certificates.holderName,
      topicId: certificates.topicId,
      topicName: topics.name,
      attemptId: certificates.attemptId,
      percent: certificates.percent,
      issuedAt: certificates.issuedAt,
    })
    .from(certificates)
    .innerJoin(topics, eq(certificates.topicId, topics.id))
    .where(eq(certificates.userId, userId))
    .orderBy(desc(certificates.issuedAt), desc(certificates.id));
}

export async function insertCertificateInSavepoint(
  tx: Tx,
  values: NewCertificate,
): Promise<Certificate> {
  return tx.transaction(async (sp) => {
    const [row] = await sp.insert(certificates).values(values).returning();
    if (!row) {
      throw new Error('Failed to insert certificate row');
    }
    return row;
  });
}
