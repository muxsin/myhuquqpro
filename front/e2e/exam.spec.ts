import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';
import { isProfileListPath } from './admin-helpers';

const E2E_API_ORIGIN = 'http://127.0.0.1:4000';
const LEGACY_DEMO_CODE_PATTERN = /HUQUQ2026|PRO2026|\bSERTIFIKAT\b/;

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

function getViewportWidth(page: Page): number {
  const size = page.viewportSize();
  if (!size) {
    throw new Error('Viewport size is not set');
  }
  return size.width;
}

async function jumpToQuestion(
  page: Page,
  questionNumber: number,
  expectedState?: 'current' | 'answered' | 'flagged' | 'empty',
): Promise<void> {
  const width = getViewportWidth(page);
  const itemLabel = `${questionNumber}-savol`;

  if (width < 768) {
    await page.getByRole('button', { name: 'Savollar xaritasi', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const button = dialog.getByRole('button', { name: itemLabel, exact: true });
    if (expectedState) {
      await expect(button).toHaveAttribute('data-state', expectedState);
    }
    await button.click();
    await expect(dialog).toBeHidden();
    return;
  }

  const button = page
    .getByRole('navigation', { name: 'Savollar xaritasi' })
    .getByRole('button', { name: itemLabel, exact: true });
  if (expectedState) {
    await expect(button).toHaveAttribute('data-state', expectedState);
  }
  await button.click();
}

test.describe('National exam flow', () => {
  let consoleErrors: string[] = [];
  let pageErrors: string[] = [];
  let failedRequests: string[] = [];

  test.beforeEach(({ page }) => {
    consoleErrors = [];
    pageErrors = [];
    failedRequests = [];

    page.on('console', (message) => {
      if (message.type() === 'error' && !isExpectedGuestSession401(message)) {
        consoleErrors.push(`${message.text()} (${message.location().url})`);
      }
    });

    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    page.on('response', (response) => {
      const status = response.status();
      if (status >= 400 && !(status === 401 && isExpectedGuestAuthPath(response.url()))) {
        failedRequests.push(`${status} ${response.url()}`);
      }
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

  test('non-PRO sees ProLock, PRO takes 45-question exam, reloads mid-exam, finishes, and retries', async ({
    page,
    request,
  }, testInfo) => {
    const suffix = `${testInfo.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const userEmail = `e2e-exam-${suffix}@example.com`;

    await page.goto('/royxatdan-otish');
    await page.getByLabel('Ism').fill('Exam Tester');
    await page.getByLabel('Email').fill(userEmail);
    await page.getByRole('textbox', { name: 'Parol', exact: true }).fill('ExamPassword123!');
    await page.getByRole('button', { name: 'Roʼyxatdan oʻtish' }).click();
    await expect(page).toHaveURL(/\/profil$/);

    await page.goto('/imtihon');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Milliy sertifikat imtihoni' }),
    ).toBeVisible();
    await expect(page.getByText('PRO obuna kerak')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Imtihonni boshlash' })).toHaveCount(0);

    await page.getByRole('button', { name: 'PRO olish' }).click();
    const proDialog = page.getByRole('dialog');
    await expect(proDialog).toBeVisible();
    await expect(proDialog.getByRole('heading', { name: 'PRO obuna' })).toBeVisible();
    expect((await proDialog.textContent()) ?? '').not.toMatch(LEGACY_DEMO_CODE_PATTERN);
    await proDialog.getByRole('button', { name: 'Yopish' }).first().click();
    await expect(proDialog).toBeHidden();
    expect((await page.locator('main').textContent()) ?? '').not.toMatch(LEGACY_DEMO_CODE_PATTERN);

    const grantResponse = await request.post(`${E2E_API_ORIGIN}/__e2e/grant-pro`, {
      data: { email: userEmail, days: 30 },
    });
    expect(grantResponse.status()).toBe(200);

    await page.reload();
    const startButton = page.getByRole('button', { name: 'Imtihonni boshlash' });
    await expect(startButton).toBeVisible();
    await expect(page.getByText('PRO obuna kerak')).toHaveCount(0);

    await startButton.click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);
    const examUrl = page.url();
    const firstAttemptId = examUrl.split('/').pop() ?? '';
    expect(firstAttemptId.length).toBeGreaterThan(0);

    await expect(page.getByText('1 / 45')).toBeVisible();
    await expect(page.getByText('Y-1 · Test')).toBeVisible();
    await expect(page.getByLabel('0 / 45 javob berildi')).toHaveText('0 / 45');
    await expect(page.locator('[aria-label^="Qolgan vaqt:"]')).toHaveAttribute(
      'aria-label',
      /^Qolgan vaqt: (89|90):[0-5]\d$/,
    );

    const answerOptions = page.locator('button[data-state="idle"], button[data-state="selected"]');
    await expect(answerOptions).toHaveCount(4);

    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes(`/api/attempts/${firstAttemptId}/answer`) && res.status() === 200,
      ),
      answerOptions.nth(0).click(),
    ]);
    await expect(answerOptions.nth(0)).toHaveAttribute('data-state', 'selected');
    await expect(answerOptions.nth(0)).toHaveAttribute('aria-pressed', 'true');

    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes(`/api/attempts/${firstAttemptId}/answer`) && res.status() === 200,
      ),
      answerOptions.nth(1).click(),
    ]);
    await expect(answerOptions.nth(1)).toHaveAttribute('data-state', 'selected');
    await expect(answerOptions.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(answerOptions.nth(0)).toHaveAttribute('data-state', 'idle');
    await expect(answerOptions.nth(0)).toHaveAttribute('aria-pressed', 'false');

    await expect(
      page.locator('button[data-state="correct"], button[data-state="wrong"]'),
    ).toHaveCount(0);
    await expect(page.getByText('Izoh', { exact: true })).toHaveCount(0);
    await expect(page.getByText(/^(Toʻgʻri|Notoʻgʻri)$/)).toHaveCount(0);
    await expect(page.getByLabel('1 / 45 javob berildi')).toHaveText('1 / 45');

    await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes(`/api/attempts/${firstAttemptId}/flag`) && res.status() === 200,
      ),
      page.getByRole('button', { name: 'Belgilash', exact: true }).click(),
    ]);
    await expect(page.getByRole('button', { name: 'Belgini olish', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await jumpToQuestion(page, 33);
    await expect(page.getByText('33 / 45')).toBeVisible();
    await expect(page.getByText('Y-2 · Vaziyat')).toBeVisible();
    await expect(page.getByText('Vaziyat', { exact: true })).toBeVisible();

    await jumpToQuestion(page, 36);
    await expect(page.getByText('36 / 45')).toBeVisible();
    await expect(page.getByText('Ochiq savol')).toBeVisible();

    const openAnswerText = 'Konstitutsiya';
    const openInput = page.getByRole('textbox', { name: 'Javobingizni yozing' });
    await openInput.fill(openAnswerText);
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes(`/api/attempts/${firstAttemptId}/answer`) && res.status() === 200,
      ),
      page.getByRole('button', { name: 'Javobni yuborish', exact: true }).click(),
    ]);
    await expect(
      page.getByRole('button', { name: 'Javobni yangilash', exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel('2 / 45 javob berildi')).toHaveText('2 / 45');

    await page.reload();
    await expect(page).toHaveURL(examUrl);
    await expect(page.getByText('36 / 45')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Javobingizni yozing' })).toHaveValue(
      openAnswerText,
    );
    await expect(
      page.getByRole('button', { name: 'Javobni yangilash', exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel('2 / 45 javob berildi')).toHaveText('2 / 45');
    await expect(page.locator('[aria-label^="Qolgan vaqt:"]')).toHaveAttribute(
      'aria-label',
      /^Qolgan vaqt: (88|89|90):[0-5]\d$/,
    );

    await jumpToQuestion(page, 1, 'flagged');
    await expect(page.getByText('1 / 45')).toBeVisible();
    await expect(answerOptions.nth(1)).toHaveAttribute('data-state', 'selected');
    await expect(answerOptions.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Belgini olish', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await page.getByRole('button', { name: 'Testni yakunlash', exact: true }).click();
    const confirmDialog = page.getByRole('alertdialog');
    await expect(confirmDialog).toBeVisible();
    await expect(
      confirmDialog.getByText('43 ta savolga javob berilmadi. Baribir yakunlaysizmi?'),
    ).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Yakunlash' }).click();

    await expect(page).toHaveURL(new RegExp(`/natija/${firstAttemptId}$`));
    await expect(
      page.getByRole('heading', { level: 1, name: 'Imtihon natijasi', exact: true }),
    ).toBeVisible();

    const reviewSection = page.locator('section').filter({ hasText: 'Savollar tahlili' });
    await expect(reviewSection.getByText('Y-1 · Test').first()).toBeVisible();
    await expect(reviewSection.getByText('Y-2 · Vaziyat').first()).toBeVisible();
    await expect(reviewSection.getByText('Ochiq savol').first()).toBeVisible();

    await page.getByRole('button', { name: 'Qayta ishlash' }).click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);
    const retryAttemptId = page.url().split('/').pop() ?? '';
    expect(retryAttemptId).not.toBe(firstAttemptId);
    await expect(page.getByText('1 / 45')).toBeVisible();
    await expect(page.getByLabel('0 / 45 javob berildi')).toHaveText('0 / 45');
    await expect(page.locator('[aria-label^="Qolgan vaqt:"]')).toHaveAttribute(
      'aria-label',
      /^Qolgan vaqt: (89|90):[0-5]\d$/,
    );
  });

  test('guest sees sign-in prompt, active exam can be restarted, and time-up auto-finishes', async ({
    page,
    request,
  }, testInfo) => {
    await page.goto('/imtihon');
    await expect(
      page.getByRole('heading', { name: 'Boshlash uchun tizimga kiring' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Kirish' }).last()).toBeVisible();
    expect((await page.locator('main').textContent()) ?? '').not.toMatch(LEGACY_DEMO_CODE_PATTERN);

    for (const [path, guestHeading] of [
      ['/ru/imtihon', 'Войдите, чтобы начать'],
      ['/en/imtihon', 'Sign in to start'],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: guestHeading })).toBeVisible();
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow).toBe(false);
    }

    const suffix = `extra-${testInfo.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const userEmail = `e2e-exam-${suffix}@example.com`;

    await page.goto('/royxatdan-otish');
    await page.getByLabel('Ism').fill('Exam Extra Tester');
    await page.getByLabel('Email').fill(userEmail);
    await page.getByRole('textbox', { name: 'Parol', exact: true }).fill('ExamPassword123!');
    await page.getByRole('button', { name: 'Roʼyxatdan oʻtish' }).click();
    await expect(page).toHaveURL(/\/profil$/);

    const grantResponse = await request.post(`${E2E_API_ORIGIN}/__e2e/grant-pro`, {
      data: { email: userEmail, days: 30 },
    });
    expect(grantResponse.status()).toBe(200);

    await page.goto('/imtihon');
    await page.getByRole('button', { name: 'Imtihonni boshlash' }).click();
    await expect(page).toHaveURL(/\/test\/[^/]+$/);
    const firstAttemptId = page.url().split('/').pop() ?? '';

    const answerOptions = page.locator('button[data-state="idle"], button[data-state="selected"]');
    await answerOptions.nth(0).click();
    await expect(page.getByLabel('1 / 45 javob berildi')).toHaveText('1 / 45');
    await page.getByRole('button', { name: 'Javobni tozalash', exact: true }).click();
    await expect(page.getByLabel('0 / 45 javob berildi')).toHaveText('0 / 45');

    await page.goto('/imtihon');
    await expect(page.getByRole('heading', { name: 'Faol imtihon mavjud' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Davom ettirish' })).toHaveAttribute(
      'href',
      new RegExp(`/test/${firstAttemptId}$`),
    );

    await page.route('**/api/attempts', async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      const body = (await response.json()) as {
        serverNow?: string;
        deadlineAt?: string | null;
      };
      const serverMs = body.serverNow ? Date.parse(body.serverNow) : Date.now();
      const patched = {
        ...body,
        deadlineAt: new Date(serverMs + 3000).toISOString(),
      };
      await route.fulfill({
        status: response.status(),
        headers: response.headers(),
        contentType: 'application/json',
        body: JSON.stringify(patched),
      });
    });

    await page.getByRole('button', { name: 'Yangi boshlash' }).click();
    const restartDialog = page.getByRole('alertdialog');
    await expect(restartDialog).toBeVisible();
    await restartDialog.getByRole('button', { name: 'Yangi boshlash' }).click();

    await expect(page).toHaveURL(/\/test\/[^/]+$/);
    const secondAttemptId = page.url().split('/').pop() ?? '';
    expect(secondAttemptId).not.toBe(firstAttemptId);

    const timerBadge = page.locator('[aria-label^="Qolgan vaqt:"]');
    await expect(timerBadge).toHaveAttribute('data-state', 'warning');

    await expect(page).toHaveURL(new RegExp(`/natija/${secondAttemptId}$`), { timeout: 10_000 });
    await expect(page.getByText('Imtihon vaqti tugadi')).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Imtihon natijasi', exact: true }),
    ).toBeVisible();
  });
});
