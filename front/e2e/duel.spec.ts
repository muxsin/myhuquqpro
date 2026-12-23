import {
  expect,
  test,
  type APIRequestContext,
  type ConsoleMessage,
  type Page,
} from '@playwright/test';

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
  cancellableGetPath?: string | undefined;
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
        isExpectedGuestAuthPath(request.url()) ||
        (request.method() === 'GET' &&
          new URL(request.url()).pathname === tracker.cancellableGetPath))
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
  await expect(page.locator('meta[name="robots"]').last()).toHaveAttribute(
    'content',
    /noindex.*nofollow|nofollow.*noindex/,
  );
}

async function seedUser(
  request: APIRequestContext,
  name: string,
  email: string,
  password: string,
): Promise<void> {
  const res = await request.post(`${E2E_API_ORIGIN}/__e2e/create-user`, {
    data: { name, email, password },
  });
  expect(res.status()).toBe(201);
}

async function seedAndLoginViaUi(
  page: Page,
  request: APIRequestContext,
  name: string,
  email: string,
  password: string,
): Promise<void> {
  await seedUser(request, name, email, password);
  await page.goto('/kirish');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Parol', exact: true }).fill(password);
  await page.getByRole('button', { name: 'Kirish' }).click();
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
      await expect(page.getByRole('heading', { level: 1, name: promptTitle })).toBeVisible();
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
      await seedUser(request, name, email, PASSWORD);
    }

    await page
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write'])
      .catch(() => {});
    await seedAndLoginViaUi(page, request, p1Name, creatorEmail, PASSWORD);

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
      await expect(
        opponentPage.getByRole('heading', { level: 1, name: 'Duelga kirish uchun tizimga kiring' }),
      ).toBeVisible();

      await opponentPage.locator('main').getByRole('link', { name: 'Kirish' }).click();
      await expect(opponentPage).toHaveURL(new RegExp(`/kirish\\?next=.*${slug}`));

      await opponentPage.getByLabel('Email').fill(opponentEmail);
      await opponentPage.getByRole('textbox', { name: 'Parol', exact: true }).fill(PASSWORD);
      await opponentPage.getByRole('button', { name: 'Kirish' }).click();

      await expect(opponentPage).toHaveURL(new RegExp(`/duel/${slug}$`));
      await expect(
        opponentPage.getByRole('heading', { level: 1, name: `${p1Name} sizni duelga chorladi` }),
      ).toBeVisible();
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

        await expect(
          thirdPage.getByRole('heading', { level: 1, name: 'Duel band qilingan' }),
        ).toBeVisible();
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
      await expect(
        opponentPage.getByRole('heading', { level: 1, name: 'Raqib gʻalaba qozondi' }),
      ).toBeVisible();
      await expect(opponentPage.getByText(`${p2Name} (Siz)`)).toBeVisible();
      await expect(opponentPage.getByText('Gʻalaba', { exact: true })).toBeVisible();
      await expect(opponentPage.getByText('Magʻlubiyat', { exact: true }).first()).toBeVisible();
      await expectNoHorizontalOverflow(opponentPage);

      for (const [localePath, drawOrLossHeading] of [
        [`/ru/duel/${slug}`, 'Победил соперник'],
        [`/en/duel/${slug}`, 'Opponent won'],
      ] as const) {
        await opponentPage.goto(localePath);
        await expect(
          opponentPage.getByRole('heading', { level: 1, name: drawOrLossHeading }),
        ).toBeVisible();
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
    await expect(
      page.getByRole('heading', { level: 1, name: 'Siz gʻalaba qozondingiz' }),
    ).toBeVisible();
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

    await seedAndLoginViaUi(page, request, 'Expire Tester', email, PASSWORD);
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
    await expect(
      page.getByRole('heading', { level: 1, name: 'Duel muddati tugagan' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Yangi duel yaratish' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});

test.describe('Live duels (Plan 014)', () => {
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

  test('two contexts: live duel lobby, both ready, countdown, rounds, forfeit result, and /natija/[attemptId]', async ({
    page,
    browser,
    request,
  }, testInfo) => {
    const suffix = `${testInfo.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const p1Name = 'Live Creator';
    const p2Name = 'Live Opponent';
    const creatorEmail = `e2e-live-p1-${suffix}@example.com`;
    const opponentEmail = `e2e-live-p2-${suffix}@example.com`;

    await seedUser(request, p2Name, opponentEmail, PASSWORD);

    await seedAndLoginViaUi(page, request, p1Name, creatorEmail, PASSWORD);
    await page.goto('/duel');
    await expect(page.getByRole('heading', { level: 1, name: '1v1 Duel' })).toBeVisible();

    await page.getByRole('radio', { name: 'Jonli duel' }).click();
    await expect(page.getByText(/25 ta savol, har biri 30 soniya/).first()).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().endsWith('/api/duels') && res.request().method() === 'POST',
      ),
      page.getByRole('button', { name: 'Duel yaratish' }).click(),
    ]);
    expect(createRes.status()).toBe(201);
    const created = (await createRes.json()) as { slug: string; attemptId: string | null };
    expect(created.attemptId).toBeNull();
    const slug = created.slug;

    await expect(page).toHaveURL(new RegExp(`/duel/${slug}$`));
    await expectNoIndexMeta(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Jonli duel xonasi' })).toBeVisible();
    await expect(page.getByText(`${p1Name} (Siz)`)).toBeVisible();
    await expect(page.getByText('Kutilmoqda').first()).toBeVisible();
    await expect(page.getByLabel('Duel havolasi')).toHaveValue(new RegExp(`/duel/${slug}$`));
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
      await expect(
        opponentPage.getByRole('heading', { level: 1, name: 'Duelga kirish uchun tizimga kiring' }),
      ).toBeVisible();

      await opponentPage.locator('main').getByRole('link', { name: 'Kirish' }).click();
      await expect(opponentPage).toHaveURL(new RegExp(`/kirish\\?next=.*${slug}`));
      await opponentPage.getByLabel('Email').fill(opponentEmail);
      await opponentPage.getByRole('textbox', { name: 'Parol', exact: true }).fill(PASSWORD);
      await opponentPage.getByRole('button', { name: 'Kirish' }).click();

      await expect(opponentPage).toHaveURL(new RegExp(`/duel/${slug}$`));
      await expect(
        opponentPage.getByRole('heading', { level: 1, name: `${p1Name} sizni duelga chorladi` }),
      ).toBeVisible();
      await expectNoHorizontalOverflow(opponentPage);

      const [joinRes] = await Promise.all([
        opponentPage.waitForResponse(
          (res) => res.url().includes(`/api/duels/${slug}/join`) && res.status() === 200,
        ),
        opponentPage.getByRole('button', { name: 'Qabul qilish' }).click(),
      ]);
      const joined = (await joinRes.json()) as { slug: string; attemptId: string | null };
      expect(joined.attemptId).toBeNull();

      await expect(
        opponentPage.getByRole('heading', { level: 1, name: 'Jonli duel xonasi' }),
      ).toBeVisible();
      await expect(opponentPage.getByText(`${p2Name} (Siz)`)).toBeVisible();
      await expect(page.getByText(p2Name)).toBeVisible();
      await expect(opponentPage.getByText(p1Name)).toBeVisible();
      await expectNoHorizontalOverflow(opponentPage);

      await page.getByRole('button', { name: 'Tayyorman' }).click();
      await expect(page.getByText('Tayyor', { exact: true })).toBeVisible();
      await expect(opponentPage.getByText('Tayyor', { exact: true })).toBeVisible();

      await opponentPage.getByRole('button', { name: 'Tayyorman' }).click();

      await expect(
        page.getByRole('heading', { level: 1, name: 'Duel boshlanmoqda' }),
      ).toBeVisible();
      await expect(
        opponentPage.getByRole('heading', { level: 1, name: 'Duel boshlanmoqda' }),
      ).toBeVisible();

      // Countdown (3 s) transitions automatically to round 1/25
      await expect(page.getByText('1 / 25')).toBeVisible({ timeout: 10_000 });
      await expect(opponentPage.getByText('1 / 25')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByRole('timer')).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await expectNoHorizontalOverflow(opponentPage);

      // Round 1: both answer via click
      const p1Options = page.locator('button[data-state="idle"]');
      const p2Options = opponentPage.locator('button[data-state="idle"]');
      await expect(p1Options).toHaveCount(4);
      await expect(p2Options).toHaveCount(4);
      await p1Options.first().click();
      await expect(page.getByText('Javob qabul qilindi. Raqib kutilmoqda.')).toBeVisible();
      await p2Options.nth(1).click();

      // Next round (2/25) opens ~1 s after both answer
      await expect(page.getByText('2 / 25')).toBeVisible({ timeout: 6_000 });
      await expect(opponentPage.getByText('2 / 25')).toBeVisible({ timeout: 6_000 });

      // Round 2: answer via keyboard 1 and click
      await page.keyboard.press('1');
      await expect(page.getByText('Javob qabul qilindi. Raqib kutilmoqda.')).toBeVisible();
      await opponentPage.locator('button[data-state="idle"]').first().click();

      await expect(page.getByText('3 / 25')).toBeVisible({ timeout: 6_000 });
      await expect(opponentPage.getByText('3 / 25')).toBeVisible({ timeout: 6_000 });

      // Opponent leaves (forfeit) -> both settle and see result + /natija/[attemptId] link
      await opponentPage.getByRole('button', { name: 'Chiqish', exact: true }).click();
      const leaveDialog = opponentPage.getByRole('alertdialog');
      await expect(leaveDialog).toBeVisible();
      await leaveDialog.getByRole('button', { name: 'Chiqish' }).click();

      await expect(
        opponentPage.getByRole('heading', { level: 1, name: 'Raqib gʻalaba qozondi' }),
      ).toBeVisible({ timeout: 10_000 });
      await expect(opponentPage.getByText('Magʻlubiyat', { exact: true }).first()).toBeVisible();
      await expect(
        page.getByRole('heading', { level: 1, name: 'Siz gʻalaba qozondingiz' }),
      ).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText('Gʻalaba', { exact: true }).first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expect(
        page.getByText('Raqib duelni tark etgani uchun siz gʻolib boʻldingiz.'),
      ).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await expectNoHorizontalOverflow(opponentPage);

      const viewResultLink = page.getByRole('link', { name: 'Natijani koʻrish' });
      await expect(viewResultLink).toHaveAttribute('href', /\/natija\/[^/]+$/);
      tracker.cancellableGetPath = `/api/duels/${slug}`;
      await viewResultLink.click();
      await expect(page).toHaveURL(/\/natija\/[^/]+$/);
      await expect(page.getByText('Siz gʻalaba qozondingiz')).toBeVisible();
      tracker.cancellableGetPath = undefined;
      await expectNoHorizontalOverflow(page);

      for (const [localePath, winHeading] of [
        [`/ru/duel/${slug}`, 'Вы победили'],
        [`/en/duel/${slug}`, 'You won'],
      ] as const) {
        await page.goto(localePath);
        await expect(page.getByRole('heading', { level: 1, name: winHeading })).toBeVisible();
        await expectNoHorizontalOverflow(page);
      }
    } finally {
      await opponentContext.close();
    }
  });

  test('expired live duel shows expired state and public pages exclude socket.io-client from JS chunks', async ({
    page,
    request,
  }, testInfo) => {
    const publicJsBodies: { url: string; body: string }[] = [];
    page.on('response', async (response) => {
      const url = response.url();
      const contentType = response.headers()['content-type'] ?? '';
      if (url.endsWith('.js') || contentType.includes('javascript')) {
        try {
          const body = await response.text();
          publicJsBodies.push({ url, body });
        } catch {
          // Ignore aborted prefetch chunks
        }
      }
    });

    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.goto('/testlar');
    await page.waitForLoadState('networkidle');

    expect(publicJsBodies.length).toBeGreaterThan(0);
    for (const chunk of publicJsBodies) {
      expect(chunk.url).not.toContain('socket.io');
      expect(chunk.body).not.toContain('socket.io-client');
      expect(chunk.body).not.toContain('engine.io-client');
      expect(chunk.body).not.toContain('socket.io-parser');
    }

    const suffix = `${testInfo.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const email = `e2e-live-exp-${suffix}@example.com`;
    await seedAndLoginViaUi(page, request, 'Live Expire', email, PASSWORD);

    await page.goto('/duel');
    await page.getByRole('radio', { name: 'Jonli duel' }).click();
    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().endsWith('/api/duels') && res.request().method() === 'POST',
      ),
      page.getByRole('button', { name: 'Duel yaratish' }).click(),
    ]);
    expect(createRes.status()).toBe(201);
    const created = (await createRes.json()) as { slug: string };

    await expect(page).toHaveURL(new RegExp(`/duel/${created.slug}$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Jonli duel xonasi' })).toBeVisible();

    const expireRes = await request.post(`${E2E_API_ORIGIN}/__e2e/expire-duel/${created.slug}`);
    expect(expireRes.status()).toBe(200);

    await page.goto(`/duel/${created.slug}`);
    await expectNoIndexMeta(page);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Duel muddati tugagan' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Yangi duel yaratish' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
