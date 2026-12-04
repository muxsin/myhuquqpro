import { expect, test, type Page } from '@playwright/test';

type LocaleCase = {
  locale: 'uz' | 'ru' | 'en';
  path: string;
  mainNavLabel: string;
  mobileNavLabel: string;
  openMenuLabel: string;
  selectLanguageLabel: string;
  subtitle: string;
  startTest: string;
  signIn: string;
  footerSectionsTitle: string;
};

const LOCALE_CASES: readonly LocaleCase[] = [
  {
    locale: 'uz',
    path: '/',
    mainNavLabel: 'Asosiy navigatsiya',
    mobileNavLabel: 'Mobil navigatsiya',
    openMenuLabel: 'Menyuni ochish',
    selectLanguageLabel: 'Tilni tanlash',
    subtitle: 'Oʻzbekiston huquqi boʻyicha testlar, imtihon va darslar',
    startTest: 'Testni boshlash',
    signIn: 'Kirish',
    footerSectionsTitle: 'Boʻlimlar',
  },
  {
    locale: 'ru',
    path: '/ru',
    mainNavLabel: 'Основная навигация',
    mobileNavLabel: 'Мобильная навигация',
    openMenuLabel: 'Открыть меню',
    selectLanguageLabel: 'Выбор языка',
    subtitle: 'Тесты, экзамен и уроки по праву Узбекистана',
    startTest: 'Начать тест',
    signIn: 'Войти',
    footerSectionsTitle: 'Разделы',
  },
  {
    locale: 'en',
    path: '/en',
    mainNavLabel: 'Main navigation',
    mobileNavLabel: 'Mobile navigation',
    openMenuLabel: 'Open menu',
    selectLanguageLabel: 'Select language',
    subtitle: 'Tests, exam simulator, and lessons on Uzbekistan law',
    startTest: 'Start test',
    signIn: 'Sign in',
    footerSectionsTitle: 'Sections',
  },
];

function getViewportWidth(page: Page): number {
  const size = page.viewportSize();
  if (!size) {
    throw new Error('Viewport size is not set');
  }
  return size.width;
}

test.describe('Site shell', () => {
  let consoleErrors: string[] = [];
  let pageErrors: string[] = [];

  test.beforeEach(({ page }) => {
    consoleErrors = [];
    pageErrors = [];

    page.on('console', (message) => {
      if (message.type() === 'error') {
        consoleErrors.push(message.text());
      }
    });

    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });
  });

  test.afterEach(() => {
    expect(consoleErrors, 'Expected zero console errors').toEqual([]);
    expect(pageErrors, 'Expected zero page errors').toEqual([]);
  });

  for (const item of LOCALE_CASES) {
    test(`renders shell and responsive navigation for ${item.locale}`, async ({ page }) => {
      const width = getViewportWidth(page);

      await page.goto(item.path);

      await expect(page.locator('html')).toHaveAttribute('lang', item.locale);
      await expect(page.getByRole('heading', { level: 1, name: 'MyHuquqPro' })).toBeVisible();
      await expect(page.getByText(item.subtitle)).toBeVisible();
      await expect(page.getByRole('link', { name: item.startTest })).toBeVisible();

      const footer = page.getByRole('contentinfo');
      await expect(footer).toBeVisible();
      await expect(footer.getByRole('heading', { name: item.footerSectionsTitle })).toBeVisible();

      const headerNav = page.getByRole('navigation', { name: item.mainNavLabel });
      const mobileTabBar = page.getByRole('navigation', { name: item.mobileNavLabel });
      const menuButton = page.getByRole('button', { name: item.openMenuLabel });

      if (width >= 1024) {
        await expect(headerNav).toBeVisible();
        await expect(menuButton).toBeHidden();
        await expect(mobileTabBar).toBeHidden();
        await expect(page.locator('header').getByRole('link', { name: item.signIn })).toBeVisible();
      } else if (width >= 768) {
        await expect(headerNav).toBeHidden();
        await expect(menuButton).toBeVisible();
        await expect(mobileTabBar).toBeHidden();
        await expect(page.locator('header').getByRole('link', { name: item.signIn })).toBeVisible();
      } else {
        await expect(headerNav).toBeHidden();
        await expect(menuButton).toBeVisible();
        await expect(mobileTabBar).toBeVisible();
        await expect(page.locator('header').getByRole('link', { name: item.signIn })).toBeHidden();
      }
    });
  }

  test('switches languages while preserving path and query parameters', async ({ page }) => {
    const width = getViewportWidth(page);

    await page.goto('/?topic=constitutions&page=2', { waitUntil: 'networkidle' });
    await expect(page.locator('html')).toHaveAttribute('lang', 'uz');

    const openMobileMenuIfNeeded = async (openMenuLabel: string) => {
      if (width < 640) {
        await page.getByRole('button', { name: openMenuLabel }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
      }
    };

    const getActiveSwitcher = (label: string) =>
      width < 640
        ? page.getByRole('dialog').getByRole('radiogroup', { name: label })
        : page.locator('header').getByRole('radiogroup', { name: label });

    await openMobileMenuIfNeeded('Menyuni ochish');

    const uzSwitcher = getActiveSwitcher('Tilni tanlash');
    await expect(uzSwitcher.getByRole('radio', { name: 'UZ' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await uzSwitcher.getByRole('radio', { name: 'RU' }).click();

    await expect(page).toHaveURL(/\/ru\?topic=constitutions&page=2$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await expect(page.getByText('Тесты, экзамен и уроки по праву Узбекистана')).toBeVisible();

    await openMobileMenuIfNeeded('Открыть меню');

    const ruSwitcher = getActiveSwitcher('Выбор языка');
    await expect(ruSwitcher.getByRole('radio', { name: 'RU' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await ruSwitcher.getByRole('radio', { name: 'EN' }).click();

    await expect(page).toHaveURL(/\/en\?topic=constitutions&page=2$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(
      page.getByText('Tests, exam simulator, and lessons on Uzbekistan law'),
    ).toBeVisible();

    await openMobileMenuIfNeeded('Open menu');

    const enSwitcher = getActiveSwitcher('Select language');
    await expect(enSwitcher.getByRole('radio', { name: 'EN' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await enSwitcher.getByRole('radio', { name: 'UZ' }).click();

    await expect(page).toHaveURL(/\/\?topic=constitutions&page=2$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'uz');
    await expect(
      page.getByText('Oʻzbekiston huquqi boʻyicha testlar, imtihon va darslar'),
    ).toBeVisible();
  });
});
