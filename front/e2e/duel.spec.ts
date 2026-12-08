import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

const E2E_API_ORIGIN = 'http://127.0.0.1:4000';
const BASE_URL = 'http://localhost:3000';
const PASSWORD = 'DuelPassword123!';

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

type DiagnosticsTracker = {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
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

function attachDiagnostics(page: Page, tracker: DiagnosticsTracker): void {
  page.on('console', (message) => {
    if (message.type() === 'error' && !isExpectedGuestSession401(message)) {
      tracker.consoleErrors.push(`${message.text()} (${message.location().url})`);
    }
  });

  page.on('pageerror', (error) => {
    tracker.pageErrors.push(error.message);
  });

  page.on('response', (response) => {
    const status = response.status();
    if (status >= 400 && !(status === 401 && isExpectedGuestAuthPath(response.url()))) {
      tracker.failedRequests.push(`${status} ${response.url()}`);
    }
  });

  page.on('requestfailed', (request) => {
    const errorText = request.failure()?.errorText ?? '';
    if (
      errorText === 'net::ERR_ABORTED' &&
      (request.url().includes('_rsc=') ||
        request.url().includes('/api/attempts/active') ||
        isExpectedGuestAuthPath(request.url()))
    ) {
      return;
    }
    tracker.failedRequests.push(`FAILED ${request.url()} (${errorText})`);
  });
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);
}

async function expectNoIndexMeta(page: Page): Promise<void> {
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    /noindex.*nofollow|nofollow.*noindex/,
  );
}

async function registerViaUi(
  page: Page,
  name: string,
  email: string,
  password: string,
): Promise<void> {
  await page.goto('/royxatdan-otish');
  await page.getByLabel('Ism').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Parol', exact: true }).fill(password);
  await page.getByRole('button', { name: 'Roʼyxatdan oʻtish' }).click();
  await expect(page).toHaveURL(/\/profil$/);
  await expect(page.getByText('Hali duellar yoʻq')).toBeVisible();
  await expect(page.getByText('Hali sertifikatlar yoʻq')).toBeVisible();
}

async function answerCurrentMcq(
  page: Page,
  attemptId: string,
  item: E2eAttemptAnswerItem,
  answerCorrectly: boolean,
): Promise<void> {
  expect(item.type).toBe('mcq');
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
  await page.getByRole('button', { name: 'Testni yakunlash' }).click();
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

test.describe('Link duels (Plan 013)', () => {
  let tracker: DiagnosticsTracker = {
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
  };

  test.beforeEach(({ page }) => {
    tracker = {
      consoleErrors: [],
      pageErrors: [],
      failedRequests: [],
    };
    attachDiagnostics(page, tracker);
  });

  test.afterEach(() => {
    expect(tracker.consoleErrors, 'Expected zero unexpected console errors').toEqual([]);
    expect(tracker.pageErrors, 'Expected zero page errors').toEqual([]);
    expect(tracker.failedRequests, 'Expected zero unexpected failed network requests').toEqual([]);
  });

  test('robots.txt disallows /duel/, legacy banner and signed-out room render across uz/ru/en', async ({
    page,
    request,
  }) => {
    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsBody = await robotsRes.text();
    expect(robotsBody).toContain('Disallow: /duel/');
    expect(robotsBody).toContain('Disallow: /ru/duel/');
    expect(robotsBody).toContain('Disallow: /en/duel/');

    for (const [path, title, legacyHeading] of [
      ['/duel?legacy=1', '1v1 Duel', 'Eski havolalar muddati tugagan'],
      ['/ru/duel?legacy=1', 'Дуэль 1v1', 'Срок старых ссылок истёк'],
      ['/en/duel?legacy=1', '1v1 Duel', 'Legacy links have expired'],
    ] as const) {
      await page.goto(path);
      await expectNoIndexMeta(page);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expect(page.getByText(legacyHeading)).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }

    const fakeSlug = 'Abc1234567';
    for (const [path, promptTitle, signInLabel] of [
      [`/duel/${fakeSlug}`, 'Duelga kirish uchun tizimga kiring', 'Kirish'],
      [`/ru/duel/${fakeSlug}`, 'Войдите, чтобы участвовать в дуэли', 'Войти'],
      [`/en/duel/${fakeSlug}`, 'Sign in to join the duel', 'Sign in'],
    ] as const) {
      await page.goto(path);
      await expectNoIndexMeta(page);
      await expect(page.getByText(promptTitle)).toBeVisible();
      const loginLink = page.locator('main').getByRole('link', { name: signInLabel });
      await expect(loginLink).toBeVisible();
      await expect(loginLink).toHaveAttribute('href', new RegExp(`next=.*${fakeSlug}`));
      await expectNoHorizontalOverflow(page);
    }
  });

  test('two contexts: creator & opponent play link duel, third user sees seat-taken, both see settled result on room and profile', async ({
    page,
    browser,
    request,
  }, testInfo) => {
    const suffix = `${testInfo.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const p1Name = 'Ali Creator';
    const p2Name = 'Vali Opponent';
    const p3Name = 'Sardor Third';
    const creatorEmail = `e2e-duel-p1-${suffix}@example.com`;
    const opponentEmail = `e2e-duel-p2-${suffix}@example.com`;
    const thirdEmail = `e2e-duel-p3-${suffix}@example.com`;

    for (const [name, email] of [
      [p2Name, opponentEmail],
      [p3Name, thirdEmail],
    ] as const) {
      const regRes = await request.post(`${E2E_API_ORIGIN}/api/auth/register`, {
        data: { name, email, password: PASSWORD, locale: 'uz' },
      });
      expect([200, 201]).toContain(regRes.status());
    }

    await page
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write'])
      .catch(() => {});
    await registerViaUi(page, p1Name, creatorEmail, PASSWORD);

    await page.goto('/duel');
    await expect(page.getByRole('heading', { level: 1, name: '1v1 Duel' })).toBeVisible();
    await expect(page.getByText('Hali duellar yoʻq')).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().endsWith('/api/duels') && res.request().method() === 'POST',
      ),
      page.getByRole('button', { name: 'Duel yaratish' }).click(),
    ]);
    expect(createRes.status()).toBe(201);
    const created = (await createRes.json()) as { slug: string; attemptId: string };
    const slug = created.slug;
    const p1AttemptId = created.attemptId;

    await expect(page).toHaveURL(new RegExp(`/test/${p1AttemptId}$`));
    await expect(page.getByRole('heading', { level: 1 })).toContainText(`1v1: ${p1Name}`);
    await expect(page.getByText('1 / 25')).toBeVisible();
    await expect(page.getByLabel('0 / 25 javob berildi')).toHaveText('0 / 25');
    await expect(page.locator('[aria-label^="Qolgan vaqt:"]')).toHaveCount(0);

    const p1AnswersRes = await request.get(
      `${E2E_API_ORIGIN}/__e2e/attempt-answers/${p1AttemptId}`,
    );
    expect(p1AnswersRes.status()).toBe(200);
    const p1Answers = (await p1AnswersRes.json()) as E2eAttemptAnswersResponse;
    expect(p1Answers.items).toHaveLength(25);

    await answerCurrentMcq(page, p1AttemptId, p1Answers.items[0]!, true);
    await expect(page.getByLabel('1 / 25 javob berildi')).toHaveText('1 / 25');

    await page.reload();
    await expect(page).toHaveURL(new RegExp(`/test/${p1AttemptId}$`));
    await expect(page.getByRole('heading', { level: 1 })).toContainText(`1v1: ${p1Name}`);
    await expect(page.getByLabel('1 / 25 javob berildi')).toHaveText('1 / 25');

    for (let idx = 1; idx < p1Answers.items.length; idx += 1) {
      await page
        .getByRole('button', { name: /^(Keyingi|Keyingi savol)$/ })
        .first()
        .click();
      await answerCurrentMcq(page, p1AttemptId, p1Answers.items[idx]!, idx < 20);
    }

    await expect(page.getByLabel('25 / 25 javob berildi')).toHaveText('25 / 25');
    const finishedP1Id = await finishAttemptViaDialog(page);
    expect(finishedP1Id).toBe(p1AttemptId);

    await expect(page.getByLabel('Duel havolasi')).toHaveValue(new RegExp(`/duel/${slug}$`));
    await expect(page.getByRole('button', { name: 'Havolani nusxalash' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Telegramda ulashish' })).toHaveAttribute(
      'href',
      /^https:\/\/t\.me\/share\/url\?/,
    );
    await expect(page.getByText('20 / 25', { exact: true })).toBeVisible();

    await page.goto(`/duel/${slug}`);
    await expectNoIndexMeta(page);
    await expect(page.getByText(/Natija:\s*20\s*\/\s*25/)).toBeVisible();
    await expect(page.getByText(/Vaqt:\s*\d{2}:\d{2}/)).toBeVisible();
    const copyButton = page.getByRole('button', { name: 'Havolani nusxalash' });
    await expect(copyButton).toBeVisible();
    await copyButton.click();
    await expect(page.getByText('Havola nusxalandi').first()).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const viewport = page.viewportSize() ?? undefined;
    const opponentContext = await browser.newContext({
      baseURL: BASE_URL,
      ...(viewport ? { viewport } : {}),
    });
    const opponentPage = await opponentContext.newPage();
    attachDiagnostics(opponentPage, tracker);

    try {
      await opponentPage.goto(`/duel/${slug}`);
      await expectNoIndexMeta(opponentPage);
      await expect(opponentPage.getByText('Duelga kirish uchun tizimga kiring')).toBeVisible();

      await opponentPage.locator('main').getByRole('link', { name: 'Kirish' }).click();
      await expect(opponentPage).toHaveURL(new RegExp(`/kirish\\?next=.*${slug}`));

      await opponentPage.getByLabel('Email').fill(opponentEmail);
      await opponentPage.getByRole('textbox', { name: 'Parol', exact: true }).fill(PASSWORD);
      await opponentPage.getByRole('button', { name: 'Kirish' }).click();

      await expect(opponentPage).toHaveURL(new RegExp(`/duel/${slug}$`));
      await expect(opponentPage.getByText(`${p1Name} sizni duelga chorladi`)).toBeVisible();
      await expect(opponentPage.getByText('20 / 25', { exact: true })).toBeVisible();
      await expect(opponentPage.locator('main').getByText(/^\d{2}:\d{2}$/)).toBeVisible();
      await expectNoHorizontalOverflow(opponentPage);

      const [joinRes] = await Promise.all([
        opponentPage.waitForResponse(
          (res) => res.url().includes(`/api/duels/${slug}/join`) && res.status() === 200,
        ),
        opponentPage.getByRole('button', { name: 'Qabul qilish' }).click(),
      ]);
      const joined = (await joinRes.json()) as { slug: string; attemptId: string };
      const p2AttemptId = joined.attemptId;

      await expect(opponentPage).toHaveURL(new RegExp(`/test/${p2AttemptId}$`));
      await expect(opponentPage.getByRole('heading', { level: 1 })).toHaveText(
        `1v1: ${p1Name} vs ${p2Name}`,
      );

      const thirdContext = await browser.newContext({
        baseURL: BASE_URL,
        ...(viewport ? { viewport } : {}),
      });
      const thirdPage = await thirdContext.newPage();
      attachDiagnostics(thirdPage, tracker);
      try {
        await thirdPage.goto(`/kirish?next=${encodeURIComponent(`/duel/${slug}`)}`);
        await thirdPage.getByLabel('Email').fill(thirdEmail);
        await thirdPage.getByRole('textbox', { name: 'Parol', exact: true }).fill(PASSWORD);
        await thirdPage.getByRole('button', { name: 'Kirish' }).click();
        await expect(thirdPage).toHaveURL(new RegExp(`/duel/${slug}$`));

        await expect(thirdPage.getByText('Duel band qilingan')).toBeVisible();
        await expect(thirdPage.getByRole('button', { name: 'Qabul qilish' })).toHaveCount(0);
        await expectNoHorizontalOverflow(thirdPage);
      } finally {
        await thirdContext.close();
      }

      const p2AnswersRes = await request.get(
        `${E2E_API_ORIGIN}/__e2e/attempt-answers/${p2AttemptId}`,
      );
      expect(p2AnswersRes.status()).toBe(200);
      const p2Answers = (await p2AnswersRes.json()) as E2eAttemptAnswersResponse;
      expect(p2Answers.items).toHaveLength(25);

      for (let idx = 0; idx < p2Answers.items.length; idx += 1) {
        if (idx > 0) {
          await opponentPage
            .getByRole('button', { name: /^(Keyingi|Keyingi savol)$/ })
            .first()
            .click();
        }
        await answerCurrentMcq(opponentPage, p2AttemptId, p2Answers.items[idx]!, idx < 15);
      }

      const finishedP2Id = await finishAttemptViaDialog(opponentPage);
      expect(finishedP2Id).toBe(p2AttemptId);

      await expect(opponentPage.getByText('Raqib gʻalaba qozondi')).toBeVisible();
      await expect(opponentPage.getByText(`${p2Name} (Siz)`)).toBeVisible();
      await expect(opponentPage.getByText('20 / 25', { exact: true })).toBeVisible();
      await expect(opponentPage.getByText('15 / 25', { exact: true }).first()).toBeVisible();

      await opponentPage.goto(`/duel/${slug}`);
      await expect(opponentPage.getByText('Raqib gʻalaba qozondi')).toBeVisible();
      await expect(opponentPage.getByText(`${p2Name} (Siz)`)).toBeVisible();
      await expect(opponentPage.getByText('Gʻalaba', { exact: true })).toBeVisible();
      await expect(opponentPage.getByText('Magʻlubiyat', { exact: true }).first()).toBeVisible();
      await expectNoHorizontalOverflow(opponentPage);

      for (const [localePath, drawOrLossHeading] of [
        [`/ru/duel/${slug}`, 'Победил соперник'],
        [`/en/duel/${slug}`, 'Opponent won'],
      ] as const) {
        await opponentPage.goto(localePath);
        await expect(opponentPage.getByText(drawOrLossHeading)).toBeVisible();
        await expectNoHorizontalOverflow(opponentPage);
      }

      await opponentPage.goto('/profil');
      await expect(opponentPage.getByText('Mening duellarim')).toBeVisible();
      await expect(opponentPage.getByText(p1Name)).toBeVisible();
      await expect(opponentPage.getByText('Yakunlangan')).toBeVisible();
      await expect(opponentPage.getByText('Magʻlubiyat', { exact: true })).toBeVisible();
      await expect(opponentPage.getByText(/\(Siz\)\s*15\s*\/\s*25/)).toBeVisible();
      await expectNoHorizontalOverflow(opponentPage);
    } finally {
      await opponentContext.close();
    }

    await page.reload();
    await expect(page.getByText('Siz gʻalaba qozondingiz')).toBeVisible();
    await expect(page.getByText(`${p1Name} (Siz)`)).toBeVisible();
    await expect(page.getByText('20 / 25', { exact: true })).toBeVisible();
    await expect(page.getByText('15 / 25', { exact: true })).toBeVisible();

    await page.goto('/profil');
    await expect(page.getByText('Mening duellarim')).toBeVisible();
    await expect(page.getByText(p2Name)).toBeVisible();
    await expect(page.getByText('Gʻalaba', { exact: true })).toBeVisible();
    await expect(page.getByText(/\(Siz\)\s*20\s*\/\s*25/)).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('expired duel shows expired state on /duel/[slug]', async ({ page, request }, testInfo) => {
    const suffix = `${testInfo.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const email = `e2e-duel-exp-${suffix}@example.com`;

    await registerViaUi(page, 'Expire Tester', email, PASSWORD);
    await page.goto('/duel');
    await expect(page.getByText('Hali duellar yoʻq')).toBeVisible();

    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().endsWith('/api/duels') && res.request().method() === 'POST',
      ),
      page.getByRole('button', { name: 'Duel yaratish' }).click(),
    ]);
    expect(createRes.status()).toBe(201);
    const created = (await createRes.json()) as { slug: string; attemptId: string };

    await expect(page).toHaveURL(new RegExp(`/test/${created.attemptId}$`));
    await expect(page.getByText('1 / 25')).toBeVisible();

    const expireRes = await request.post(`${E2E_API_ORIGIN}/__e2e/expire-duel/${created.slug}`);
    expect(expireRes.status()).toBe(200);

    await page.goto(`/duel/${created.slug}`);
    await expectNoIndexMeta(page);
    await expect(page.getByText('Duel muddati tugagan')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Yangi duel yaratish' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
