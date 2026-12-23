import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

type LocaleCase = {
  locale: 'uz' | 'ru' | 'en';
  path: string;
  mainNavLabel: string;
  mobileNavLabel: string;
  openMenuLabel: string;
  moreLabel: string;
  primaryItems: readonly string[];
  moreItems: readonly string[];
  tabItems: readonly string[];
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
    moreLabel: 'Koʻproq',
    primaryItems: ['Imtihon', 'Testlar', 'Kurs', 'Maqolalar', 'Doʻkon'],
    moreItems: ['Duel', 'Video', 'Audio', 'Shpargalka', 'Legal English', 'Maslahat'],
    tabItems: ['Bosh sahifa', 'Testlar', 'Maqolalar', 'Doʻkon', 'Profil'],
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
    moreLabel: 'Ещё',
    primaryItems: ['Экзамен', 'Тесты', 'Курс', 'Статьи', 'Магазин'],
    moreItems: ['Дуэль', 'Видео', 'Аудио', 'Шпаргалка', 'Legal English', 'Консультация'],
    tabItems: ['Главная', 'Тесты', 'Статьи', 'Магазин', 'Профиль'],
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
    moreLabel: 'More',
    primaryItems: ['Exam', 'Tests', 'Course', 'Articles', 'Shop'],
    moreItems: ['Duel', 'Video', 'Audio', 'Cheatsheet', 'Legal English', 'Consulting'],
    tabItems: ['Home', 'Tests', 'Articles', 'Shop', 'Profile'],
    selectLanguageLabel: 'Select language',
    subtitle: 'Tests, exam simulator, and lessons on Uzbekistan law',
    startTest: 'Start test',
    signIn: 'Sign in',
    footerSectionsTitle: 'Sections',
  },
];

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

test.describe('Site shell', () => {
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
      failedRequests.push(`FAILED ${request.url()}`);
    });
  });

  test.afterEach(() => {
    expect(consoleErrors, 'Expected zero console errors').toEqual([]);
    expect(pageErrors, 'Expected zero page errors').toEqual([]);
    expect(failedRequests, 'Expected zero failed network requests').toEqual([]);
  });

  for (const item of LOCALE_CASES) {
    test(`renders shell and responsive navigation for ${item.locale}`, async ({ page }) => {
      const width = getViewportWidth(page);

      await page.goto(item.path, { waitUntil: 'networkidle' });

      await expect(page.locator('html')).toHaveAttribute('lang', item.locale);
      await expect(page.getByRole('heading', { level: 1, name: 'MyHuquqPro' })).toBeVisible();
      await expect(page.getByText(item.subtitle)).toBeVisible();
      await expect(page.getByRole('link', { name: item.startTest })).toBeVisible();

      const layoutAudit = await page.evaluate(async () => {
        await document.fonts.ready;
        const bodyStyle = getComputedStyle(document.body);
        const loadedFamilies = [...document.fonts]
          .filter((font) => font.status === 'loaded')
          .map((font) => font.family);

        return {
          bodyBg: bodyStyle.backgroundColor,
          bodyColor: bodyStyle.color,
          bodyFont: bodyStyle.fontFamily,
          hasDarkClass:
            document.documentElement.classList.contains('dark') ||
            document.body.classList.contains('dark'),
          hasGeologica: loadedFamilies.some((family) => family.includes('Geologica')),
          hasOverflow: document.documentElement.scrollWidth > window.innerWidth,
        };
      });

      expect(layoutAudit.hasDarkClass).toBe(false);
      expect(layoutAudit.bodyBg).toBe('rgb(247, 251, 248)');
      expect(layoutAudit.bodyColor).toBe('rgb(16, 32, 63)');
      expect(layoutAudit.hasGeologica).toBe(true);
      expect(layoutAudit.hasOverflow).toBe(false);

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

        await expect(headerNav.getByRole('link')).toHaveText([...item.primaryItems]);

        const moreButton = headerNav.getByRole('button', { name: item.moreLabel });
        await moreButton.click();
        await expect(page.getByRole('menu')).toBeVisible();
        for (const menuItem of item.moreItems) {
          await expect(page.getByRole('menuitem', { name: menuItem })).toBeVisible();
        }
        await page.keyboard.press('Escape');
        await expect(page.getByRole('menu')).toBeHidden();
      } else if (width >= 768) {
        await expect(headerNav).toBeHidden();
        await expect(menuButton).toBeVisible();
        await expect(mobileTabBar).toBeHidden();
        await expect(page.locator('header').getByRole('link', { name: item.signIn })).toBeVisible();

        await menuButton.click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        for (const menuItem of [...item.primaryItems, ...item.moreItems]) {
          await expect(dialog.getByRole('link', { name: menuItem, exact: true })).toBeVisible();
        }
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
      } else {
        await expect(headerNav).toBeHidden();
        await expect(menuButton).toBeVisible();
        await expect(mobileTabBar).toBeVisible();
        await expect(page.locator('header').getByRole('link', { name: item.signIn })).toBeHidden();

        await expect(mobileTabBar.getByRole('link')).toHaveText([...item.tabItems]);

        await menuButton.click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        for (const menuItem of [...item.primaryItems, ...item.moreItems]) {
          await expect(dialog.getByRole('link', { name: menuItem, exact: true })).toBeVisible();
        }
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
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
