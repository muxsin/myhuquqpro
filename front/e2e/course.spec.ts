import { readFile } from 'node:fs/promises';
import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';
import { isProfileListPath } from './admin-helpers';

const E2E_API_ORIGIN = 'http://127.0.0.1:4000';
const COURSE_TOPIC_ID = 'konstitutsiya';
const CERT_CODE_PATTERN = /^MHP-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;

type E2eAttemptAnswerItem = {
  position: number;
  type: 'mcq' | 'open';
  correctIndex: number | null;
  acceptedAnswer: string | null;
};

type E2eAttemptAnswersResponse = {
  attemptId: string;
  items: E2eAttemptAnswerItem[];
};

function isExpectedGuestAuthPath(rawUrl: string): boolean {
  try {
    const pathname = new URL(rawUrl).pathname;
    return pathname === '/api/auth/me' || pathname === '/api/auth/refresh';
  } catch {
    return false;
  }
}

function isExpectedGuestSession401(message: ConsoleMessage): boolean {
  return message.text().includes('401') && isExpectedGuestAuthPath(message.location().url);
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);
}

async function answerCurrentItem(
  page: Page,
  attemptId: string,
  item: E2eAttemptAnswerItem,
  answerCorrectly: boolean,
): Promise<void> {
  if (item.type === 'open') {
    const value = answerCorrectly ? (item.acceptedAnswer ?? '') : '__e2e_wrong_answer__';
    const openInput = page.getByRole('textbox', { name: 'Javobingizni yozing' });
    await expect(openInput).toBeVisible();
    await openInput.fill(value);
    await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes(`/api/attempts/${attemptId}/answer`) && res.status() === 200,
      ),
      page.getByRole('button', { name: 'Javobni yuborish', exact: true }).click(),
    ]);
    return;
  }

  const options = page.locator('button[data-state="idle"], button[data-state="selected"]');
  await expect(options).toHaveCount(4);
  const correctIdx = item.correctIndex ?? 0;
  const targetIdx = answerCorrectly ? correctIdx : (correctIdx + 1) % 4;
  await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes(`/api/attempts/${attemptId}/answer`) && res.status() === 200,
    ),
    options.nth(targetIdx).click(),
  ]);
}

async function finishAttemptViaDialog(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Testni yakunlash', exact: true }).click();
  const confirmDialog = page.getByRole('alertdialog');
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole('button', { name: 'Yakunlash' }).click();
  await expect(page).toHaveURL(/\/natija\/[^/]+$/);
  const match = /\/natija\/([^/?#]+)$/.exec(page.url());
  if (!match?.[1]) {
    throw new Error(`Expected result URL with attempt id, got ${page.url()}`);
  }
  return match[1];
}

function readPngDimensions(buffer: Buffer): { width: number; height: number } {
  const pngSignature = '89504e470d0a1a0a';
  if (buffer.subarray(0, 8).toString('hex') !== pngSignature) {
    throw new Error('Downloaded file is not a valid PNG');
  }
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

test.describe('Staged course and certificates', () => {
  let consoleErrors: string[] = [];
  let pageErrors: string[] = [];
  let failedRequests: string[] = [];
  let allowedErrorCheck: ((url: string, status?: number) => boolean) | null = null;

  test.beforeEach(({ page }) => {
    consoleErrors = [];
    pageErrors = [];
    failedRequests = [];
    allowedErrorCheck = null;

    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      if (isExpectedGuestSession401(message)) return;
      const locUrl = message.location().url;
      if (allowedErrorCheck?.(locUrl)) return;
      consoleErrors.push(`${message.text()} (${locUrl})`);
    });

    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    page.on('response', (response) => {
      const status = response.status();
      if (status < 400) return;
      if (status === 401 && isExpectedGuestAuthPath(response.url())) return;
      if (allowedErrorCheck?.(response.url(), status)) return;
      failedRequests.push(`${status} ${response.url()}`);
    });

    page.on('requestfailed', (request) => {
      const errorText = request.failure()?.errorText ?? '';
      if (
        errorText === 'net::ERR_ABORTED' &&
        (request.url().includes('_rsc=') ||
          request.url().includes('/api/attempts/active') ||
          isProfileListPath(request.url()) ||
          isExpectedGuestAuthPath(request.url()))
      ) {
        return;
      }
      failedRequests.push(`FAILED ${request.url()} (${errorText})`);
    });
  });

  test.afterEach(() => {
    expect(consoleErrors, 'Expected zero unexpected console errors').toEqual([]);
    expect(pageErrors, 'Expected zero page errors').toEqual([]);
    expect(failedRequests, 'Expected zero unexpected failed network requests').toEqual([]);
  });

  test('guest sees 12 topics, lecture paragraphs, locked stages across locales, and error states', async ({
    page,
  }) => {
    for (const [path, headingText] of [
      ['/kurs', 'Oʻquv kursi'],
      ['/ru/kurs', 'Учебный курс'],
      ['/en/kurs', 'Study course'],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: headingText })).toBeVisible();
      const topicCards = page.locator(
        `main a[href$="/kurs/${COURSE_TOPIC_ID}"], main a[href*="/kurs/"]`,
      );
      await expect(topicCards).toHaveCount(12);
      await expectNoHorizontalOverflow(page);
    }

    await page.goto(`/kurs/${COURSE_TOPIC_ID}`);
    const lectureSections = page.locator('article section');
    await expect(lectureSections).toHaveCount(6);
    await expect(lectureSections.first().locator('h2')).not.toBeEmpty();
    await expect(lectureSections.first().locator('p').first()).not.toBeEmpty();

    await expect(page.getByText('Davom etish uchun tizimga kiring.')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Oʻqib chiqdim' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Oraliq testni boshlash' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Yakuniy testni boshlash' })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    for (const [path, lockText] of [
      [`/ru/kurs/${COURSE_TOPIC_ID}`, 'Войдите в аккаунт, чтобы продолжить.'],
      [`/en/kurs/${COURSE_TOPIC_ID}`, 'Sign in to continue.'],
    ] as const) {
      await page.goto(path);
      await expect(page.getByText(lockText)).toHaveCount(2);
      await expectNoHorizontalOverflow(page);
    }

    allowedErrorCheck = (url, status) =>
      url.includes('/kurs/unknown-topic-e2e') && (status === undefined || status === 404);
    await page.goto('/kurs/unknown-topic-e2e');
    await expect(page.getByRole('heading', { name: 'Sahifa topilmadi' })).toBeVisible();
    allowedErrorCheck = null;
  });

  test('student reads lecture, passes Stage 2 & 3, checks empty name block, downloads PNG/PDF, verifies code & profile', async ({
    page,
    request,
  }, testInfo) => {
    const suffix = `${testInfo.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const userEmail = `e2e-course-${suffix}@example.com`;
    const holderName = 'Course Holder';

    await page.goto('/royxatdan-otish');
    await page.getByLabel('Ism').fill(holderName);
    await page.getByLabel('Email').fill(userEmail);
    await page.getByRole('textbox', { name: 'Parol', exact: true }).fill('CoursePass123!');
    await page.getByRole('button', { name: 'Roʼyxatdan oʻtish' }).click();
    await expect(page).toHaveURL(/\/profil$/);

    await expect(page.getByText('Hali sertifikatlar yoʻq')).toBeVisible();
    await page.getByRole('link', { name: 'Kursga oʻtish' }).click();
    await expect(page).toHaveURL(/\/kurs$/);

    await page.locator(`main a[href="/kurs/${COURSE_TOPIC_ID}"]`).click();
    await expect(page).toHaveURL(new RegExp(`/kurs/${COURSE_TOPIC_ID}$`));

    const stage2Button = page.getByRole('button', { name: 'Oraliq testni boshlash' });
    const stage3Button = page.getByRole('button', { name: 'Yakuniy testni boshlash' });
    await expect(stage2Button).toBeDisabled();
    await expect(stage3Button).toBeDisabled();
    await expect(page.getByText('Avval 1-bosqichdagi maʼruzani oʻqib chiqing.')).toBeVisible();

    let readRequests = 0;
    await page.route(`**/api/course/${COURSE_TOPIC_ID}/read`, async (route) => {
      readRequests += 1;
      await new Promise((resolve) => setTimeout(resolve, 200));
      await route.continue();
    });

    const markReadButton = page.getByRole('button', { name: 'Oʻqib chiqdim' });
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().endsWith(`/api/course/${COURSE_TOPIC_ID}`) &&
          res.request().method() === 'GET' &&
          res.status() === 200,
      ),
      markReadButton.dblclick(),
    ]);
    await expect(page.getByText('Maʼruza oʻqildi. 2-bosqich ochildi.')).toBeVisible();
    expect(readRequests).toBe(1);
    await page.unroute(`**/api/course/${COURSE_TOPIC_ID}/read`);

    await expect(page.getByRole('button', { name: 'Oʻqilgan' })).toBeDisabled();
    await expect(stage2Button).toBeEnabled();
    await expect(stage3Button).toBeDisabled();

    await page.reload();
    await expect(page.getByRole('button', { name: 'Oʻqilgan' })).toBeDisabled();
    await expect(stage2Button).toBeEnabled();

    await stage2Button.click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);
    const s2AttemptId = page.url().split('/').pop() ?? '';
    expect(s2AttemptId.length).toBeGreaterThan(0);

    await expect(page.getByText('1 / 15')).toBeVisible();
    await expect(page.getByLabel('0 / 15 javob berildi')).toHaveText('0 / 15');
    await expect(page.locator('[aria-label^="Qolgan vaqt:"]')).toHaveCount(0);

    const s2AnswersRes = await request.get(
      `${E2E_API_ORIGIN}/__e2e/attempt-answers/${s2AttemptId}`,
    );
    expect(s2AnswersRes.status()).toBe(200);
    const s2Answers = (await s2AnswersRes.json()) as E2eAttemptAnswersResponse;
    expect(s2Answers.items).toHaveLength(15);

    for (let idx = 0; idx < s2Answers.items.length; idx += 1) {
      const item = s2Answers.items[idx]!;
      const shouldBeCorrect = idx < 13;
      await answerCurrentItem(page, s2AttemptId, item, shouldBeCorrect);

      const expectedBadge = shouldBeCorrect ? 'Toʻgʻri' : 'Notoʻgʻri';
      await expect(page.getByText(expectedBadge, { exact: true })).toBeVisible();

      if (idx < s2Answers.items.length - 1) {
        await page
          .getByRole('button', { name: /^(Keyingi|Keyingi savol)$/ })
          .first()
          .click();
      }
    }

    await expect(page.getByLabel('15 / 15 javob berildi')).toHaveText('15 / 15');
    const finishedS2Id = await finishAttemptViaDialog(page);
    expect(finishedS2Id).toBe(s2AttemptId);

    await expect(page.getByText('2-bosqichdan oʻtdingiz. Yakuniy test ochildi.')).toBeVisible();
    await expect(page.getByText('87%', { exact: true })).toBeVisible();
    await expect(page.getByText('13 / 15', { exact: true })).toBeVisible();
    await expect(page.getByText('Sertifikat berildi')).toHaveCount(0);

    await page.getByRole('link', { name: 'Kursga qaytish' }).click();
    await expect(page).toHaveURL(new RegExp(`/kurs/${COURSE_TOPIC_ID}$`));
    await expect(page.getByText('Eng yaxshi natija: 87%')).toBeVisible();
    await expect(stage3Button).toBeEnabled();

    const clearNameRes = await request.post(`${E2E_API_ORIGIN}/__e2e/set-name`, {
      data: { email: userEmail, name: '' },
    });
    expect(clearNameRes.status()).toBe(200);

    await page.reload();
    const nameAlert = page.locator('main').getByRole('alert');
    await expect(nameAlert).toBeVisible();
    await expect(nameAlert).toContainText('Sertifikat uchun profilingizda ismingizni kiriting.');
    await expect(stage3Button).toBeDisabled();

    await nameAlert.getByRole('link', { name: 'Profilga oʻtish' }).click();
    await expect(page).toHaveURL(/\/profil$/);
    await page.getByLabel('Ism').fill(holderName);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/me') && res.status() === 200),
      page.getByRole('button', { name: 'Saqlash' }).click(),
    ]);
    await expect(page.getByRole('heading', { level: 1, name: holderName })).toBeVisible();

    await page.goto(`/kurs/${COURSE_TOPIC_ID}`);
    await expect(stage3Button).toBeEnabled();

    await stage3Button.click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);
    const s3AttemptId = page.url().split('/').pop() ?? '';
    expect(s3AttemptId.length).toBeGreaterThan(0);

    await expect(page.getByText('1 / 20')).toBeVisible();
    await expect(page.getByLabel('0 / 20 javob berildi')).toHaveText('0 / 20');
    await expect(page.locator('[aria-label^="Qolgan vaqt:"]')).toHaveAttribute(
      'aria-label',
      /^Qolgan vaqt: (11|12):[0-5]\d$/,
    );

    const s3AnswersRes = await request.get(
      `${E2E_API_ORIGIN}/__e2e/attempt-answers/${s3AttemptId}`,
    );
    expect(s3AnswersRes.status()).toBe(200);
    const s3Answers = (await s3AnswersRes.json()) as E2eAttemptAnswersResponse;
    expect(s3Answers.items).toHaveLength(20);

    await answerCurrentItem(page, s3AttemptId, s3Answers.items[0]!, true);
    await expect(page.getByText(/^(Toʻgʻri|Notoʻgʻri)$/)).toHaveCount(0);
    await expect(page.getByLabel('1 / 20 javob berildi')).toHaveText('1 / 20');

    await page.reload();
    await expect(page.getByText('1 / 20').nth(1)).toBeVisible();
    await expect(page.getByLabel('1 / 20 javob berildi')).toHaveText('1 / 20');

    for (let idx = 1; idx < s3Answers.items.length; idx += 1) {
      await page
        .getByRole('button', { name: /^(Keyingi|Keyingi savol)$/ })
        .first()
        .click();
      await answerCurrentItem(page, s3AttemptId, s3Answers.items[idx]!, true);
    }

    await expect(page.getByLabel('20 / 20 javob berildi')).toHaveText('20 / 20');
    const finishedS3Id = await finishAttemptViaDialog(page);
    expect(finishedS3Id).toBe(s3AttemptId);

    await expect(page.getByText('Yakuniy testdan oʻtdingiz. Sertifikat berildi.')).toBeVisible();
    await expect(page.getByText('100%', { exact: true })).toBeVisible();
    await expect(page.getByText('20 / 20', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sertifikat berildi' })).toBeVisible();

    const codeText =
      (await page.locator('main').getByText(CERT_CODE_PATTERN).first().textContent())?.trim() ?? '';
    expect(codeText).toMatch(CERT_CODE_PATTERN);

    const pngButton = page.getByRole('button', { name: 'PNG' });
    const pdfButton = page.getByRole('button', { name: 'PDF' });
    await expect(pngButton).toBeVisible();
    await expect(pdfButton).toBeVisible();

    const [pngDownload] = await Promise.all([page.waitForEvent('download'), pngButton.click()]);
    expect(pngDownload.suggestedFilename()).toBe(`MyHuquqPro-${codeText}.png`);
    const pngPath = await pngDownload.path();
    expect(pngPath).toBeTruthy();
    const pngDimensions = readPngDimensions(await readFile(pngPath!));
    expect(pngDimensions).toEqual({ width: 2400, height: 1700 });

    const [pdfDownload] = await Promise.all([page.waitForEvent('download'), pdfButton.click()]);
    expect(pdfDownload.suggestedFilename()).toBe(`MyHuquqPro-${codeText}.pdf`);
    const pdfPath = await pdfDownload.path();
    expect(pdfPath).toBeTruthy();
    const pdfBytes = await readFile(pdfPath!);
    expect(pdfBytes.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(pdfBytes.length).toBeGreaterThan(1000);

    await page.getByRole('button', { name: 'Qayta ishlash' }).click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);
    const retryAttemptId = page.url().split('/').pop() ?? '';
    expect(retryAttemptId).not.toBe(s3AttemptId);
    await expect(page.getByText('1 / 20')).toBeVisible();
    await expect(page.locator('[aria-label^="Qolgan vaqt:"]')).toHaveAttribute(
      'aria-label',
      /^Qolgan vaqt: (11|12):[0-5]\d$/,
    );

    const finishedRetryId = await finishAttemptViaDialog(page);
    expect(finishedRetryId).toBe(retryAttemptId);
    await expect(page.getByText('0%', { exact: true })).toBeVisible();
    await expect(page.locator('main').getByText('Sertifikat berildi')).toHaveCount(0);

    await page.goto(`/kurs/${COURSE_TOPIC_ID}`);
    await expect(page.getByText('Eng yaxshi natija: 100%')).toBeVisible();
    await expect(page.getByText('Sertifikat olingan')).toBeVisible();
    await expect(page.getByRole('link', { name: `Sertifikat (${codeText})` })).toBeVisible();

    await page.goto('/kurs');
    await expect(page.locator(`main a[href="/kurs/${COURSE_TOPIC_ID}"]`)).toContainText(
      'Sertifikat olingan',
    );

    await page.goto(`/sertifikat/${codeText}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      /noindex.*nofollow|nofollow.*noindex/,
    );
    await expect(page.getByText('Haqiqiy sertifikat')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Sertifikat' })).toBeVisible();
    await expect(page.getByText(holderName)).toBeVisible();
    await expect(page.getByText('100% · A+')).toBeVisible();
    await expect(page.getByText(`myhuquqpro.uz/sertifikat/${codeText}`)).toBeVisible();
    await expectNoHorizontalOverflow(page);

    for (const [verifyPath, badgeText] of [
      [`/ru/sertifikat/${codeText}`, 'Сертификат подтверждён'],
      [`/en/sertifikat/${codeText}`, 'Verified certificate'],
    ] as const) {
      await page.goto(verifyPath);
      await expect(page.getByText(badgeText)).toBeVisible();
      await expect(page.getByText(holderName)).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }

    await page.goto('/sertifikat/MHP-2345-6789');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sertifikat topilmadi' }),
    ).toBeVisible();

    await page.goto('/sertifikat/invalid-code');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sertifikat kodi notoʻgʻri' }),
    ).toBeVisible();

    await page.goto('/profil');
    await expect(page.getByText('Sertifikatlar')).toBeVisible();
    await expect(page.getByText(codeText)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Tekshirish' })).toHaveAttribute(
      'href',
      `/sertifikat/${codeText}`,
    );
    const [profilePngDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'PNG' }).click(),
    ]);
    expect(profilePngDownload.suggestedFilename()).toBe(`MyHuquqPro-${codeText}.png`);
    const [profilePdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'PDF' }).click(),
    ]);
    expect(profilePdfDownload.suggestedFilename()).toBe(`MyHuquqPro-${codeText}.pdf`);
    await expectNoHorizontalOverflow(page);
  });
});
