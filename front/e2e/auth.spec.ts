import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

const E2E_API_ORIGIN = 'http://127.0.0.1:4000';
const XSS_NAME = 'Ali <img onerror=alert(1)>';
const UPDATED_NAME = 'Vali Karimov';
const INITIAL_PASSWORD = 'InitialPassword123!';
const RESET_PASSWORD = 'UpdatedPassword456!';

function isExpectedAuthNegativeConsole(message: ConsoleMessage, allowNegative: boolean): boolean {
  const url = message.location().url;
  const text = message.text();
  if (text.includes('401') && (url.endsWith('/api/auth/me') || url.endsWith('/api/auth/refresh'))) {
    return true;
  }
  if (!allowNegative) {
    return false;
  }
  return (
    (text.includes('401') && url.endsWith('/api/auth/login')) ||
    (text.includes('422') && url.endsWith('/api/auth/password/reset'))
  );
}

function getViewportWidth(page: Page): number {
  const size = page.viewportSize();
  if (!size) {
    throw new Error('Viewport size is not set');
  }
  return size.width;
}

async function openHeaderUserMenu(page: Page, firstName: string, openMenuLabel: string) {
  const width = getViewportWidth(page);
  if (width >= 640) {
    await page.locator('header').getByRole('button', { name: firstName }).click();
    return {
      mode: 'dropdown' as const,
      container: page.getByRole('menu'),
    };
  }

  await page.getByRole('button', { name: openMenuLabel }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return {
    mode: 'sheet' as const,
    container: dialog,
  };
}

test.describe.serial('Auth and profile flows', () => {
  let consoleErrors: string[] = [];
  let pageErrors: string[] = [];
  let dialogs: string[] = [];
  let allowNegativeAuthConsole = false;
  let userEmail = '';

  test.beforeAll(({}, testInfo) => {
    const suffix = `${testInfo.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    userEmail = `e2e-${suffix}@example.com`;
  });

  test.beforeEach(({ page }) => {
    consoleErrors = [];
    pageErrors = [];
    dialogs = [];
    allowNegativeAuthConsole = false;

    page.on('console', (message) => {
      if (
        message.type() === 'error' &&
        !isExpectedAuthNegativeConsole(message, allowNegativeAuthConsole)
      ) {
        consoleErrors.push(`${message.text()} (${message.location().url})`);
      }
    });

    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    page.on('dialog', async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.dismiss();
    });
  });

  test.afterEach(() => {
    expect(dialogs, 'Expected zero alert/confirm dialogs (no XSS)').toEqual([]);
    expect(consoleErrors, 'Expected zero unexpected console errors').toEqual([]);
    expect(pageErrors, 'Expected zero page errors').toEqual([]);
  });

  test('registers with XSS-safe name, displays header user menu, signs out, and blocks guest /profil', async ({
    page,
  }) => {
    const width = getViewportWidth(page);

    await page.goto('/royxatdan-otish');
    await expect(page.getByRole('heading', { level: 1, name: 'Roʼyxatdan oʻtish' })).toBeVisible();

    await page.getByLabel('Ism').fill(XSS_NAME);
    await page.getByLabel('Email').fill(userEmail);
    await page.getByRole('textbox', { name: 'Parol', exact: true }).fill(INITIAL_PASSWORD);
    await page.getByRole('button', { name: 'Roʼyxatdan oʻtish' }).click();

    await expect(page).toHaveURL(/\/profil$/);
    const profileHeading = page.getByRole('heading', { level: 1 });
    await expect(profileHeading).toHaveText(XSS_NAME);
    await expect(profileHeading.locator('img')).toHaveCount(0);
    await expect(page.getByText(userEmail)).toBeVisible();

    const menu = await openHeaderUserMenu(page, 'Ali', 'Menyuni ochish');
    await expect(menu.container.getByText(XSS_NAME)).toBeVisible();
    await expect(menu.container.locator('img')).toHaveCount(0);

    if (menu.mode === 'dropdown') {
      await menu.container.getByRole('menuitem', { name: 'Chiqish' }).click();
    } else {
      await menu.container.getByRole('button', { name: 'Chiqish' }).click();
    }

    await expect(page).toHaveURL(/\/$/);

    if (width >= 640) {
      await expect(page.locator('header').getByRole('link', { name: 'Kirish' })).toBeVisible();
    } else {
      await page.getByRole('button', { name: 'Menyuni ochish' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('link', { name: 'Kirish' })).toBeVisible();
      await dialog.getByRole('button', { name: 'Yopish' }).click();
    }

    await page.goto('/profil');
    await expect(page).toHaveURL(/\/kirish$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Kirish' })).toBeVisible();
  });

  test('signs in, shows first name in header, and updates profile name and locale', async ({
    page,
  }) => {
    const width = getViewportWidth(page);

    await page.goto('/kirish');
    allowNegativeAuthConsole = true;
    await page.getByLabel('Email').fill(userEmail);
    await page.getByRole('textbox', { name: 'Parol', exact: true }).fill('WrongPassword999!');
    await page.getByRole('button', { name: 'Kirish' }).click();
    await expect(page.getByText('Email yoki parol notoʻgʻri. Qayta tekshiring.')).toBeVisible();
    allowNegativeAuthConsole = false;

    await page.getByRole('textbox', { name: 'Parol', exact: true }).fill(INITIAL_PASSWORD);
    await page.getByRole('button', { name: 'Kirish' }).click();

    await expect(page).toHaveURL(/\/profil$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(XSS_NAME);
    await expect(page.getByText('Urinishlar')).toBeVisible();
    await expect(page.getByText('Tangalar')).toBeVisible();
    await expect(page.getByText('0 XP', { exact: true })).toBeVisible();

    if (width >= 640) {
      await expect(page.locator('header').getByRole('button', { name: 'Ali' })).toBeVisible();
    } else {
      const sheet = await openHeaderUserMenu(page, 'Ali', 'Menyuni ochish');
      await expect(sheet.container.getByText(XSS_NAME)).toBeVisible();
      await sheet.container.getByRole('button', { name: 'Yopish' }).click();
    }

    await page.getByLabel('Ism').fill(UPDATED_NAME);
    await page.getByRole('combobox', { name: 'Til' }).click();
    await page.getByRole('option', { name: 'Русский' }).click();
    await page.getByRole('button', { name: 'Saqlash' }).click();

    await expect(page).toHaveURL(/\/ru\/profil$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(UPDATED_NAME);

    if (width >= 640) {
      await expect(page.locator('header').getByRole('button', { name: 'Vali' })).toBeVisible();
    }

    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(UPDATED_NAME);
    await expect(page.getByLabel('Имя')).toHaveValue(UPDATED_NAME);

    await page.goto('/ru/kirish');
    await expect(page).toHaveURL(/\/ru\/profil$/);
  });

  test('requests password reset, reads token from e2e mailbox, resets password, and signs in', async ({
    page,
    request,
  }) => {
    await page.goto('/parol-tiklash');
    await expect(page.getByRole('heading', { level: 1, name: 'Parolni tiklash' })).toBeVisible();

    await page.getByLabel('Email').fill(userEmail);
    await page.getByRole('button', { name: 'Havola yuborish' }).click();

    await expect(
      page.getByText('Agar bu email roʼyxatdan oʻtgan boʻlsa, parolni tiklash havolasi yuborildi.'),
    ).toBeVisible();

    const mailResponse = await request.get(
      `${E2E_API_ORIGIN}/__e2e/last-mail?email=${encodeURIComponent(userEmail)}`,
    );
    expect(mailResponse.status()).toBe(200);
    const mailBody = (await mailResponse.json()) as {
      to: string;
      resetToken: string | null;
    };
    expect(mailBody.to.toLowerCase()).toBe(userEmail.toLowerCase());
    expect(mailBody.resetToken).toBeTruthy();

    await page.goto(`/parol-tiklash?token=${encodeURIComponent(mailBody.resetToken ?? '')}`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Yangi parol oʻrnatish' }),
    ).toBeVisible();

    await page.getByRole('textbox', { name: 'Yangi parol', exact: true }).fill(RESET_PASSWORD);
    await page.getByRole('button', { name: 'Parolni yangilash' }).click();

    await expect(page).toHaveURL(/\/kirish$/);

    allowNegativeAuthConsole = true;
    await page.goto(`/parol-tiklash?token=${encodeURIComponent(mailBody.resetToken ?? '')}`);
    await page.getByRole('textbox', { name: 'Yangi parol', exact: true }).fill('AnotherPass789!');
    await page.getByRole('button', { name: 'Parolni yangilash' }).click();
    await expect(
      page.getByText('Havola eskirgan yoki notoʻgʻri. Yangi havola soʻrang.'),
    ).toBeVisible();
    allowNegativeAuthConsole = false;

    await page.goto('/kirish');
    await page.getByLabel('Email').fill(userEmail);
    await page.getByRole('textbox', { name: 'Parol', exact: true }).fill(RESET_PASSWORD);
    await page.getByRole('button', { name: 'Kirish' }).click();

    await expect(page).toHaveURL(/\/profil$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(UPDATED_NAME);
  });
});
