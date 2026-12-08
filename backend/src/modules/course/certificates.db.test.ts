import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { insertTopic, insertUser } from '../../../tests/helpers/db-fixtures.js';
import { errorBody } from '../../../tests/helpers/http.js';
import { buildTestApp } from '../../../tests/helpers/test-app.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { signAccessToken } from '../../core/auth/tokens.js';
import {
  ACCESS_COOKIE_NAME,
  CERTIFICATE_CODE_RE,
  CERTIFICATE_VERIFY_RATE_LIMIT,
  DEV_JWT_ACCESS_SECRET,
} from '../../core/config/constants.js';
import type { Database } from '../../core/db/client.js';
import { users } from '../../core/db/schema/accounts.js';
import {
  attempts,
  attemptItems,
  certificates,
  courseProgress,
  ledger,
} from '../../core/db/schema/activity.js';
import { questions } from '../../core/db/schema/content.js';
import type { Question } from '../../core/db/schema/content.js';
import { attemptViewSchema } from '../practice/attempts.schema.js';
import { createCourseS3Policy } from './course.policies.js';
import { myCertificatesResponseSchema, publicCertificateSchema } from './course.schema.js';

const t = useTestDb();

async function makeAccessCookie(userId: string): Promise<string> {
  const token = await signAccessToken(
    { sub: userId, role: 'user' },
    { secret: DEV_JWT_ACCESS_SECRET, ttlMinutes: 15 },
  );
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

async function seedCourseTopic(db: Database, topicId: string, sort: number) {
  const topic = await insertTopic(db, {
    id: topicId,
    sort,
    name: { uz: `Sertifikat mavzusi ${topicId}` },
    description: { uz: 'Tavsif' },
  });
  const rows = Array.from({ length: 20 }, (_, i) => ({
    id: `${topicId}_q_${String(i + 1).padStart(2, '0')}`,
    topicId: topic.id,
    type: 'mcq' as const,
    bank: i < 10 ? ('practice' as const) : ('cert_y1' as const),
    text: { uz: `Savol ${i + 1}` },
    options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
    correctIndex: 2,
    isActive: true,
  }));
  const inserted = await db.insert(questions).values(rows).returning();
  return {
    topic,
    questionsById: new Map<string, Question>(inserted.map((q) => [q.id, q])),
  };
}

async function seedUnlockedStage3User(db: Database, topicId: string, name: string, now: Date) {
  const user = await insertUser(db, { name });
  await db.insert(courseProgress).values({
    userId: user.id,
    topicId,
    readAt: now,
    s2Best: 90,
    s2PassedAt: now,
  });
  return user;
}

async function answerAllCorrect(
  app: ReturnType<typeof buildTestApp>['app'],
  cookie: string,
  attemptId: string,
  questionsById: Map<string, Question>,
  count: number,
) {
  const dbItems = await t.db
    .select()
    .from(attemptItems)
    .where(eq(attemptItems.attemptId, attemptId));
  for (let pos = 0; pos < count; pos += 1) {
    const item = dbItems.find((i) => i.position === pos)!;
    const q = questionsById.get(item.questionId)!;
    await request(app)
      .post(`/api/attempts/${attemptId}/answers`)
      .set('Cookie', cookie)
      .send({
        position: pos,
        answer: { selectedIndex: item.optionOrder!.indexOf(q.correctIndex!) },
      });
  }
}

describe('certificates module (postgres)', () => {
  it('keeps one certificate per user & topic on duplicate passes and concurrent finishes, and snapshots holder name', async () => {
    const now1 = new Date('2026-06-01T10:00:00.000Z');
    let currentNow = now1;
    const { topic, questionsById } = await seedCourseTopic(t.db, 'konstitutsiya', 1);
    const user = await seedUnlockedStage3User(t.db, topic.id, 'Dilnoza Saidova', now1);
    const cookie = await makeAccessCookie(user.id);

    const { app } = buildTestApp({ db: t.handle, now: () => currentNow });

    const pass1 = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'course_s3', topicId: topic.id })
      ).body,
    );
    await answerAllCorrect(app, cookie, pass1.id, questionsById, 18);

    const [fin1a, fin1b] = await Promise.all([
      request(app).post(`/api/attempts/${pass1.id}/finish`).set('Cookie', cookie),
      request(app).post(`/api/attempts/${pass1.id}/finish`).set('Cookie', cookie),
    ]);
    expect(fin1a.status).toBe(200);
    expect(fin1b.status).toBe(200);

    const parsed1a = attemptViewSchema.parse(fin1a.body);
    const parsed1b = attemptViewSchema.parse(fin1b.body);
    expect(parsed1a.percent).toBe(90);
    expect(parsed1a.certificateCode).toMatch(CERTIFICATE_CODE_RE);
    expect(parsed1b.certificateCode).toBe(parsed1a.certificateCode);

    const patchName = await request(app)
      .patch('/api/me')
      .set('Cookie', cookie)
      .send({ name: 'Dilnoza Updated' });
    expect(patchName.status).toBe(200);

    currentNow = new Date('2026-06-02T10:00:00.000Z');
    const pass2 = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'course_s3', topicId: topic.id })
      ).body,
    );
    await answerAllCorrect(app, cookie, pass2.id, questionsById, 20);
    const fin2 = attemptViewSchema.parse(
      (await request(app).post(`/api/attempts/${pass2.id}/finish`).set('Cookie', cookie)).body,
    );
    expect(fin2.percent).toBe(100);
    expect(fin2.certificateCode).toBe(parsed1a.certificateCode);

    const getAttempt2 = attemptViewSchema.parse(
      (await request(app).get(`/api/attempts/${pass2.id}`).set('Cookie', cookie)).body,
    );
    expect(getAttempt2.certificateCode).toBe(parsed1a.certificateCode);

    const dbCerts = await t.db.select().from(certificates).where(eq(certificates.userId, user.id));
    expect(dbCerts).toHaveLength(1);
    expect(dbCerts[0]).toMatchObject({
      publicCode: parsed1a.certificateCode,
      attemptId: pass1.id,
      holderName: 'Dilnoza Saidova',
      percent: 90,
      issuedAt: now1,
    });

    const [prog] = await t.db
      .select()
      .from(courseProgress)
      .where(eq(courseProgress.userId, user.id));
    expect(prog?.s3Best).toBe(100);
    expect(prog?.s3PassedAt).toEqual(now1);
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, user.id))).toHaveLength(2);
  });

  it('recovers from certificates_public_code_unique collisions via savepoint and rolls back cleanly on exhaustion', async () => {
    const now = new Date('2026-06-01T10:00:00.000Z');
    const { topic, questionsById } = await seedCourseTopic(t.db, 'mehnat', 1);
    const user1 = await seedUnlockedStage3User(t.db, topic.id, 'User One', now);
    const user2 = await seedUnlockedStage3User(t.db, topic.id, 'User Two', now);
    const user3 = await seedUnlockedStage3User(t.db, topic.id, 'User Three', now);

    const cookie1 = await makeAccessCookie(user1.id);
    const cookie2 = await makeAccessCookie(user2.id);
    const cookie3 = await makeAccessCookie(user3.id);

    const sequence = [
      'MHP-AAAA-2222',
      'MHP-AAAA-2222',
      'MHP-AAAA-2222',
      'MHP-BBBB-3333',
      ...Array.from({ length: 6 }, () => 'MHP-AAAA-2222'),
    ];
    let idx = 0;

    const { app } = buildTestApp({
      db: t.handle,
      now: () => now,
      extraAttemptPolicies: [createCourseS3Policy({ generateCode: () => sequence[idx++]! })],
    });

    const a1 = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie1)
          .send({ kind: 'course_s3', topicId: topic.id })
      ).body,
    );
    await answerAllCorrect(app, cookie1, a1.id, questionsById, 18);
    const fin1 = attemptViewSchema.parse(
      (await request(app).post(`/api/attempts/${a1.id}/finish`).set('Cookie', cookie1)).body,
    );
    expect(fin1.certificateCode).toBe('MHP-AAAA-2222');

    const a2 = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie2)
          .send({ kind: 'course_s3', topicId: topic.id })
      ).body,
    );
    await answerAllCorrect(app, cookie2, a2.id, questionsById, 18);
    const fin2 = await request(app).post(`/api/attempts/${a2.id}/finish`).set('Cookie', cookie2);
    expect(fin2.status).toBe(200);
    expect(attemptViewSchema.parse(fin2.body).certificateCode).toBe('MHP-BBBB-3333');

    const a3 = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie3)
          .send({ kind: 'course_s3', topicId: topic.id })
      ).body,
    );
    await answerAllCorrect(app, cookie3, a3.id, questionsById, 18);
    const fin3 = await request(app).post(`/api/attempts/${a3.id}/finish`).set('Cookie', cookie3);
    expect(fin3.status).toBe(500);

    const [a3Db] = await t.db.select().from(attempts).where(eq(attempts.id, a3.id));
    expect(a3Db?.status).toBe('active');
    expect(a3Db?.finishedAt).toBeNull();
    const [u3Db] = await t.db.select().from(users).where(eq(users.id, user3.id));
    expect(u3Db).toMatchObject({ coins: 0, xp: 0, attemptsCount: 0 });
    expect(await t.db.select().from(ledger).where(eq(ledger.userId, user3.id))).toHaveLength(0);
    expect(
      await t.db.select().from(certificates).where(eq(certificates.userId, user3.id)),
    ).toHaveLength(0);
  });

  it('verifies public certificates (lowercase normalized, no PII, 404/422/429) and lists /me/certificates newest first', async () => {
    let currentNow = new Date('2026-06-01T10:00:00.000Z');
    const topic1 = await seedCourseTopic(t.db, 'konstitutsiya', 1);
    const topic2 = await seedCourseTopic(t.db, 'mehnat', 2);

    const user = await seedUnlockedStage3User(t.db, topic1.topic.id, 'Sardor Bek', currentNow);
    await t.db.insert(courseProgress).values({
      userId: user.id,
      topicId: topic2.topic.id,
      readAt: currentNow,
      s2Best: 95,
      s2PassedAt: currentNow,
    });
    const otherUser = await seedUnlockedStage3User(
      t.db,
      topic1.topic.id,
      'Other Holder',
      currentNow,
    );

    const cookie = await makeAccessCookie(user.id);
    const otherCookie = await makeAccessCookie(otherUser.id);

    const { app } = buildTestApp({
      db: t.handle,
      now: () => currentNow,
      env: { TRUST_PROXY: 1 },
    });

    const a1 = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'course_s3', topicId: topic1.topic.id })
      ).body,
    );
    await answerAllCorrect(app, cookie, a1.id, topic1.questionsById, 18);
    const cert1Code = attemptViewSchema.parse(
      (await request(app).post(`/api/attempts/${a1.id}/finish`).set('Cookie', cookie)).body,
    ).certificateCode!;

    currentNow = new Date('2026-06-02T10:00:00.000Z');
    const a2 = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', cookie)
          .send({ kind: 'course_s3', topicId: topic2.topic.id })
      ).body,
    );
    await answerAllCorrect(app, cookie, a2.id, topic2.questionsById, 20);
    const cert2Code = attemptViewSchema.parse(
      (await request(app).post(`/api/attempts/${a2.id}/finish`).set('Cookie', cookie)).body,
    ).certificateCode!;

    const aOther = attemptViewSchema.parse(
      (
        await request(app)
          .post('/api/attempts')
          .set('Cookie', otherCookie)
          .send({ kind: 'course_s3', topicId: topic1.topic.id })
      ).body,
    );
    await answerAllCorrect(app, otherCookie, aOther.id, topic1.questionsById, 19);
    await request(app).post(`/api/attempts/${aOther.id}/finish`).set('Cookie', otherCookie);

    const myRes = await request(app).get('/api/me/certificates').set('Cookie', cookie);
    expect(myRes.status).toBe(200);
    const myParsed = myCertificatesResponseSchema.parse(myRes.body);
    expect(myParsed.items.map((item) => item.publicCode)).toEqual([cert2Code, cert1Code]);

    const verifyLower = await request(app)
      .get(`/api/certificates/${cert1Code.toLowerCase()}`)
      .set('X-Forwarded-For', '198.51.100.10');
    expect(verifyLower.status).toBe(200);
    expect(publicCertificateSchema.parse(verifyLower.body)).toEqual({
      publicCode: cert1Code,
      holderName: 'Sardor Bek',
      topicId: 'konstitutsiya',
      topicName: { uz: 'Sertifikat mavzusi konstitutsiya' },
      percent: 90,
      grade: 'A+',
      issuedAt: '2026-06-01T10:00:00.000Z',
    });
    expect(Object.keys(verifyLower.body as Record<string, unknown>).sort()).toEqual([
      'grade',
      'holderName',
      'issuedAt',
      'percent',
      'publicCode',
      'topicId',
      'topicName',
    ]);

    const badVerify = await request(app)
      .get('/api/certificates/invalid-01io')
      .set('X-Forwarded-For', '198.51.100.10');
    expect(badVerify.status).toBe(422);

    for (let i = 2; i < CERTIFICATE_VERIFY_RATE_LIMIT; i += 1) {
      const res = await request(app)
        .get('/api/certificates/MHP-2345-6789')
        .set('X-Forwarded-For', '198.51.100.10');
      expect(res.status).toBe(404);
    }

    const rateLimited = await request(app)
      .get('/api/certificates/MHP-2345-6789')
      .set('X-Forwarded-For', '198.51.100.10');
    expect(rateLimited.status).toBe(429);
    expect(errorBody(rateLimited).error.code).toBe('RATE_LIMITED');
  });
});
