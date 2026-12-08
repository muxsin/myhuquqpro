import { expect, test, type ConsoleMessage } from '@playwright/test';

const E2E_API_ORIGIN = 'http://127.0.0.1:4000';
const THIN_SPACE = '\u2009';

type ApiShopItem = {
  id: string;
  category: 'Test bazasi' | 'Kitob' | 'Hujjat' | 'Xizmat' | 'Audio';
  title: { uz: string; ru?: string; en?: string };
  description: { uz: string; ru?: string; en?: string };
  priceUzs: number;
  position: number;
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

test.describe('Shop catalog and order flow', () => {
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
      if (errorText === 'net::ERR_ABORTED' && request.url().includes('_rsc=')) {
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

  test('renders 15 items sp1-sp15, filters with 4 chips via ?category=, and isolates Xizmat & Audio to Barchasi', async ({
    page,
    request,
  }) => {
    const apiRes = await request.get(`${E2E_API_ORIGIN}/api/shop`);
    expect(apiRes.status()).toBe(200);
    const { items } = (await apiRes.json()) as { items: ApiShopItem[] };

    expect(items.map((item) => item.id)).toEqual(
      Array.from({ length: 15 }, (_, index) => `sp${index + 1}`),
    );
    expect(items.find((item) => item.id === 'sp1')?.priceUzs).toBe(49_000);
    expect(items.find((item) => item.id === 'sp9')?.priceUzs).toBe(19_000);
    expect(items.find((item) => item.id === 'sp14')?.priceUzs).toBe(149_000);
    expect(items.find((item) => item.id === 'sp15')?.priceUzs).toBe(89_000);

    const sp1Title = items.find((item) => item.id === 'sp1')!.title.uz;
    const sp9Title = items.find((item) => item.id === 'sp9')!.title.uz;
    const sp14Title = items.find((item) => item.id === 'sp14')!.title.uz;
    const sp15Title = items.find((item) => item.id === 'sp15')!.title.uz;

    await page.goto('/dokon', { waitUntil: 'networkidle' });
    await expect(
      page.getByRole('heading', { level: 1, name: 'Huquqiy materiallar doʻkoni' }),
    ).toBeVisible();

    const filterGroup = page.getByRole('group', { name: 'Kategoriya boʻyicha saralash' });
    const allChip = filterGroup.getByRole('button', { name: 'Barchasi' });
    const testChip = filterGroup.getByRole('button', { name: 'Test bazasi' });
    const bookChip = filterGroup.getByRole('button', { name: 'Kitoblar' });
    const docChip = filterGroup.getByRole('button', { name: 'Hujjat namunalari' });

    await expect(filterGroup.getByRole('button')).toHaveCount(4);
    await expect(allChip).toHaveAttribute('aria-pressed', 'true');

    const orderButtons = page.locator('main').getByRole('button', { name: 'Buyurtma berish' });
    await expect(orderButtons).toHaveCount(15);
    await expect(page.getByText(sp1Title, { exact: true })).toBeVisible();
    await expect(page.getByText(`49${THIN_SPACE}000 soʻm`, { exact: true })).toBeVisible();
    await expect(page.getByText(sp9Title, { exact: true })).toBeVisible();
    await expect(page.getByText(`19${THIN_SPACE}000 soʻm`, { exact: true })).toBeVisible();
    await expect(page.getByText(sp14Title, { exact: true })).toBeVisible();
    await expect(page.getByText(`149${THIN_SPACE}000 soʻm`, { exact: true })).toBeVisible();
    await expect(page.getByText(sp15Title, { exact: true })).toBeVisible();
    await expect(page.getByText(`89${THIN_SPACE}000 soʻm`, { exact: true })).toBeVisible();

    await testChip.click();
    await expect(page).toHaveURL(/\/dokon\?category=test-bazasi$/);
    await expect(testChip).toHaveAttribute('aria-pressed', 'true');
    await expect(orderButtons).toHaveCount(3);
    await expect(page.getByText(sp14Title)).toHaveCount(0);
    await expect(page.getByText(sp15Title)).toHaveCount(0);

    await bookChip.click();
    await expect(page).toHaveURL(/\/dokon\?category=kitob$/);
    await expect(bookChip).toHaveAttribute('aria-pressed', 'true');
    await expect(orderButtons).toHaveCount(6);
    await expect(page.getByText(sp14Title)).toHaveCount(0);
    await expect(page.getByText(sp15Title)).toHaveCount(0);

    await page.reload();
    await expect(bookChip).toHaveAttribute('aria-pressed', 'true');
    await expect(orderButtons).toHaveCount(6);

    await docChip.click();
    await expect(page).toHaveURL(/\/dokon\?category=hujjat$/);
    await expect(docChip).toHaveAttribute('aria-pressed', 'true');
    await expect(orderButtons).toHaveCount(4);
    await expect(page.getByText(sp14Title)).toHaveCount(0);
    await expect(page.getByText(sp15Title)).toHaveCount(0);

    await allChip.click();
    await expect(page).toHaveURL(/\/dokon$/);
    await expect(allChip).toHaveAttribute('aria-pressed', 'true');
    await expect(orderButtons).toHaveCount(15);
    await expect(page.getByText(sp14Title)).toBeVisible();
    await expect(page.getByText(sp15Title)).toBeVisible();
  });

  test('opens sp1 order dialog with contacts/card and confirms via Telegram link + clipboard copy', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const capture = {
        openedUrls: [] as string[],
        copiedTexts: [] as string[],
      };
      (window as unknown as { __e2eOrderCapture: typeof capture }).__e2eOrderCapture = capture;

      window.open = ((url?: string | URL) => {
        capture.openedUrls.push(String(url ?? ''));
        return null;
      }) as typeof window.open;

      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            capture.copiedTexts.push(text);
          },
        },
      });
    });

    await page.goto('/dokon', { waitUntil: 'networkidle' });
    await page.locator('main').getByRole('button', { name: 'Buyurtma berish' }).first().click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Buyurtma berish' })).toBeVisible();
    await expect(dialog).toContainText('+998 99 514 71 48');
    await expect(dialog).toContainText('@Nodirbek_Jalilov');
    await expect(dialog).toContainText('jnbek93@gmail.com');
    await expect(dialog).toContainText('8600 3329 8588 3945');
    await expect(dialog).toContainText('Jalilov N.');
    await expect(dialog).toContainText(`49${THIN_SPACE}000 soʻm`);

    await dialog.getByRole('button', { name: 'Telegramda buyurtma berish' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/Buyurtma maʼlumoti nusxalandi:/)).toBeVisible();

    const capture = await page.evaluate(
      () =>
        (
          window as unknown as {
            __e2eOrderCapture: { openedUrls: string[]; copiedTexts: string[] };
          }
        ).__e2eOrderCapture,
    );

    expect(capture.openedUrls).toHaveLength(1);
    const opened = new URL(capture.openedUrls[0]!);
    expect(opened.origin + opened.pathname).toBe('https://t.me/Nodirbek_Jalilov');
    expect(opened.searchParams.get('text')).toMatch(/Milliy Sertifikat 800\+ Savollar Bazasi/i);
    expect(capture.copiedTexts).toHaveLength(1);
    expect(capture.copiedTexts[0]).toBe(opened.searchParams.get('text'));
  });

  for (const localeCase of [
    {
      locale: 'uz',
      path: '/dokon',
      title: 'Huquqiy materiallar doʻkoni',
      orderLabel: 'Buyurtma berish',
    },
    {
      locale: 'ru',
      path: '/ru/dokon',
      title: 'Магазин правовых материалов',
      orderLabel: 'Заказать',
    },
    {
      locale: 'en',
      path: '/en/dokon',
      title: 'Legal materials shop',
      orderLabel: 'Order',
    },
  ] as const) {
    test(`renders ${localeCase.path} with 15 items, light theme, and zero horizontal overflow`, async ({
      page,
    }) => {
      await page.goto(localeCase.path, { waitUntil: 'networkidle' });
      await expect(page.locator('html')).toHaveAttribute('lang', localeCase.locale);
      await expect(page.getByRole('heading', { level: 1, name: localeCase.title })).toBeVisible();
      await expect(
        page.locator('main').getByRole('button', { name: localeCase.orderLabel }),
      ).toHaveCount(15);

      const audit = await page.evaluate(() => ({
        hasDarkClass:
          document.documentElement.classList.contains('dark') ||
          document.body.classList.contains('dark'),
        hasOverflow: document.documentElement.scrollWidth > window.innerWidth,
      }));

      expect(audit.hasDarkClass).toBe(false);
      expect(audit.hasOverflow).toBe(false);
    });
  }
});
