import {
  expect,
  test,
  type APIRequestContext,
  type ConsoleMessage,
  type Page,
} from '@playwright/test';
import {
  USER_PASSWORD,
  createUser,
  isProfileListPath,
  loginViaUi,
  ownClientIp,
} from './admin-helpers';

const E2E_API_ORIGIN = 'http://127.0.0.1:4000';
const LEGACY_DEMO_CODE_PATTERN = /HUQUQ2026|PRO2026|\bSERTIFIKAT\b/;
const THIN_SPACE = '\u2009';

function isExpectedGuestAuthPath(rawUrl: string): boolean {
  try {
    const pathname = new URL(rawUrl).pathname;
    return pathname === '/api/auth/me' || pathname === '/api/auth/refresh';
  } catch {
    return false;
  }
}

function isRedeemPath(rawUrl: string): boolean {
  try {
    return new URL(rawUrl).pathname === '/api/pro/redeem';
  } catch {
    return false;
  }
}

function isExpectedConsoleError(message: ConsoleMessage, allowRedeem422: boolean): boolean {
  const url = message.location().url;
  const text = message.text();
  if (
    text.includes('401') &&
    (isExpectedGuestAuthPath(url) ||
      text.includes('/api/auth/me') ||
      text.includes('/api/auth/refresh'))
  ) {
    return true;
  }
  if (
    allowRedeem422 &&
    text.includes('422') &&
    (isRedeemPath(url) || text.includes('/api/pro/redeem'))
  ) {
    return true;
  }
  return false;
}

function getViewportWidth(page: Page): number {
  const size = page.viewportSize();
  if (!size) {
    throw new Error('Viewport size is not set');
  }
  return size.width;
}

async function expectHeaderProBadge(page: Page, expected: 'PRO' | 'Bepul') {
  const width = getViewportWidth(page);
  if (width >= 640) {
    const badgeLink = page.locator('header').locator('a[href="/pro"]').first();
    await expect(badgeLink).toBeVisible();
    await expect(badgeLink).toHaveText(expected);
    return;
  }

  await page.getByRole('button', { name: 'Menyuni ochish' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  const badgeLink = sheet.locator('a[href="/pro"]').first();
  await expect(badgeLink).toBeVisible();
  await expect(badgeLink).toHaveText(expected);
  await sheet.getByRole('button', { name: 'Yopish' }).click();
  await expect(sheet).toBeHidden();
}

async function signInFreshUser(
  page: Page,
  request: APIRequestContext,
  prefix: string,
  projectName: string,
) {
  const { email } = await createUser(request, prefix, projectName);
  await loginViaUi(page, email, USER_PASSWORD);
  await expect(page).toHaveURL(/\/profil$/);

  return { email };
}

test.describe('PRO subscription flows', () => {
  let consoleErrors: string[] = [];
  let pageErrors: string[] = [];
  let failedRequests: string[] = [];
  let allowRedeem422 = false;

  test.beforeEach(({ page }) => {
    consoleErrors = [];
    pageErrors = [];
    failedRequests = [];
    allowRedeem422 = false;

    page.on('console', (message) => {
      if (message.type() === 'error' && !isExpectedConsoleError(message, allowRedeem422)) {
        consoleErrors.push(`${message.text()} (${message.location().url})`);
      }
    });

    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    page.on('response', (response) => {
      const status = response.status();
      if (status < 400) {
        return;
      }
      if (status === 401 && isExpectedGuestAuthPath(response.url())) {
        return;
      }
      if (allowRedeem422 && status === 422 && isRedeemPath(response.url())) {
        return;
      }
      failedRequests.push(`${status} ${response.url()}`);
    });

    page.on('requestfailed', (request) => {
      const errorText = request.failure()?.errorText ?? '';
      if (
        errorText === 'net::ERR_ABORTED' &&
        (request.url().includes('_rsc=') ||
          request.url().includes('/api/attempts/active') ||
          isProfileListPath(request.url()))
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

  test('rejects legacy HUQUQ2026 with 422 and unlocks PRO via 30-day code from ProLock dialog', async ({
    page,
    request,
  }, testInfo) => {
    // /api/pro/redeem is IP rate-limited to 5 tries / 15 min, so run redeem requests on desktop only.
    test.skip(testInfo.project.name !== 'desktop', 'Redeem IP rate-limit guard: run on desktop');

    const clientIp = ownClientIp();
    await page.route('**/api/pro/redeem', (route) =>
      route.continue({ headers: { ...route.request().headers(), ...clientIp } }),
    );
    await signInFreshUser(page, request, 'pro-redeem', testInfo.project.name);

    await expectHeaderProBadge(page, 'Bepul');
    const subscriptionTile = page.locator('main a[href="/pro"]');
    await expect(subscriptionTile).toBeVisible();
    await expect(subscriptionTile).toContainText('Obuna');
    await expect(subscriptionTile).toContainText('Bepul');

    await page.goto('/imtihon');
    await expect(page.getByText('PRO obuna kerak')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Imtihonni boshlash' })).toHaveCount(0);

    await page.getByRole('button', { name: 'PRO olish' }).click();
    const proDialog = page.getByRole('dialog');
    await expect(proDialog).toBeVisible();
    await expect(proDialog.getByRole('heading', { name: 'PRO obuna' })).toBeVisible();
    expect((await proDialog.textContent()) ?? '').not.toMatch(LEGACY_DEMO_CODE_PATTERN);

    await proDialog.getByRole('button', { name: 'Faollashtirish' }).click();
    await expect(proDialog.getByText('PRO kodini kiriting.')).toBeVisible();

    allowRedeem422 = true;
    await proDialog.getByLabel('PRO kodi').fill('HUQUQ2026');
    const [legacyRes] = await Promise.all([
      page.waitForResponse((res) => isRedeemPath(res.url()) && res.request().method() === 'POST'),
      proDialog.getByRole('button', { name: 'Faollashtirish' }).click(),
    ]);
    expect(legacyRes.status()).toBe(422);
    await expect(
      proDialog.getByText('Kod notoʻgʻri yoki muddati tugagan. Qayta tekshiring.'),
    ).toBeVisible();
    allowRedeem422 = false;

    const codeResponse = await request.post(`${E2E_API_ORIGIN}/__e2e/create-pro-code`, {
      data: { durationDays: 30, maxUses: 1, note: 'e2e 30-day code' },
    });
    expect(codeResponse.status()).toBe(200);
    const { code } = (await codeResponse.json()) as { code: string };
    expect(code).toBeTruthy();

    await proDialog.getByLabel('PRO kodi').fill(code);
    const [redeemRes] = await Promise.all([
      page.waitForResponse((res) => isRedeemPath(res.url()) && res.request().method() === 'POST'),
      proDialog.getByRole('button', { name: 'Faollashtirish' }).click(),
    ]);
    expect(redeemRes.status()).toBe(200);

    await expect(proDialog).toBeHidden();
    await expect(page.getByText('PRO 30 kunga faollashtirildi.')).toBeVisible();
    await expectHeaderProBadge(page, 'PRO');
    await expect(page.getByRole('button', { name: 'Imtihonni boshlash' })).toBeVisible();
    await expect(page.getByText('PRO obuna kerak')).toHaveCount(0);
    expect((await page.locator('main').textContent()) ?? '').not.toMatch(LEGACY_DEMO_CODE_PATTERN);

    await page.goto('/profil');
    await expect(page.locator('main a[href="/pro"]')).toContainText(
      /PRO faol · \d{2}\.\d{2}\.\d{4} gacha/,
    );
    await expect(page.getByRole('button', { name: /pro.*off|pro.*chiq/i })).toHaveCount(0);
    expect((await page.locator('main').textContent()) ?? '').not.toMatch(LEGACY_DEMO_CODE_PATTERN);

    await page.goto('/pro');
    await expect(page.getByText(/PRO faol · \d{2}\.\d{2}\.\d{4} gacha/)).toBeVisible();
    await expect(page.getByRole('button', { name: /chiqish|off/i })).toHaveCount(0);
    expect((await page.locator('main').textContent()) ?? '').not.toMatch(LEGACY_DEMO_CODE_PATTERN);
  });

  test('disables coin purchase below 5 000 coins and unlocks PRO when 5 000 coins are spent', async ({
    page,
    request,
  }, testInfo) => {
    const { email } = await signInFreshUser(page, request, 'pro-coins', testInfo.project.name);

    await expectHeaderProBadge(page, 'Bepul');
    await expect(page.locator('main a[href="/pro"]')).toContainText('Bepul');

    await page.goto('/imtihon');
    await expect(page.getByText('PRO obuna kerak')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Imtihonni boshlash' })).toHaveCount(0);

    await page.goto('/pro');
    await expect(page.getByRole('heading', { level: 1, name: 'PRO obuna' })).toBeVisible();
    await expect(page.locator('main').getByText('Bepul', { exact: true }).first()).toBeVisible();

    const buyButtonName = `5${THIN_SPACE}000 coin evaziga ochish`;
    const disabledBuyButton = page.getByRole('button', { name: buyButtonName });
    await expect(disabledBuyButton).toBeDisabled();
    await expect(page.getByText(`Kamida 5${THIN_SPACE}000 coin kerak. Hozir: 0.`)).toBeVisible();

    const grantCoinsRes = await request.post(`${E2E_API_ORIGIN}/__e2e/grant-coins`, {
      data: { email, coins: 5000 },
    });
    expect(grantCoinsRes.status()).toBe(200);

    await page.reload();
    await expect(page.getByLabel(`Joriy balans: 5${THIN_SPACE}000 coin`)).toBeVisible();

    const enabledBuyButton = page.getByRole('button', { name: buyButtonName });
    await expect(enabledBuyButton).toBeEnabled();
    await enabledBuyButton.click();

    const confirmDialog = page.getByRole('alertdialog');
    await expect(confirmDialog).toBeVisible();
    await expect(
      confirmDialog.getByRole('heading', { name: `5${THIN_SPACE}000 coin evaziga 30 kun PRO` }),
    ).toBeVisible();

    const [buyRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes('/api/pro/buy-with-coins') && res.request().method() === 'POST',
      ),
      confirmDialog.getByRole('button', { name: 'Tasdiqlash' }).click(),
    ]);
    expect(buyRes.status()).toBe(200);

    await expect(confirmDialog).toBeHidden();
    await expect(page.getByText('PRO 30 kunga uzaytirildi.')).toBeVisible();
    await expect(page.getByLabel('Joriy balans: 0 coin')).toBeVisible();
    await expect(page.getByText(/PRO faol · \d{2}\.\d{2}\.\d{4} gacha/)).toBeVisible();
    await expect(page.getByRole('button', { name: buyButtonName })).toBeDisabled();
    await expect(page.getByRole('button', { name: /chiqish|off/i })).toHaveCount(0);

    await expectHeaderProBadge(page, 'PRO');

    await page.goto('/imtihon');
    await expect(page.getByRole('button', { name: 'Imtihonni boshlash' })).toBeVisible();
    await expect(page.getByText('PRO obuna kerak')).toHaveCount(0);
  });

  for (const localeCase of [
    {
      locale: 'uz',
      path: '/pro',
      title: 'PRO obuna',
      guestTitle: 'Faollashtirish uchun tizimga kiring',
    },
    {
      locale: 'ru',
      path: '/ru/pro',
      title: 'Подписка PRO',
      guestTitle: 'Войдите для активации',
    },
    {
      locale: 'en',
      path: '/en/pro',
      title: 'PRO plan',
      guestTitle: 'Sign in to activate',
    },
  ] as const) {
    test(`renders signed-out ${localeCase.path} with zero overflow and no legacy codes`, async ({
      page,
    }) => {
      await page.goto(localeCase.path, { waitUntil: 'networkidle' });
      await expect(page.locator('html')).toHaveAttribute('lang', localeCase.locale);
      await expect(page.getByRole('heading', { level: 1, name: localeCase.title })).toBeVisible();
      await expect(page.getByText(localeCase.guestTitle)).toBeVisible();

      const audit = await page.evaluate(() => ({
        hasDarkClass:
          document.documentElement.classList.contains('dark') ||
          document.body.classList.contains('dark'),
        hasOverflow: document.documentElement.scrollWidth > window.innerWidth,
        bodyText: document.body.innerText,
      }));

      expect(audit.hasDarkClass).toBe(false);
      expect(audit.hasOverflow).toBe(false);
      expect(audit.bodyText).not.toMatch(LEGACY_DEMO_CODE_PATTERN);
    });
  }
});
