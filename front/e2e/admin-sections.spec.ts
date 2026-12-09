import { expect, test } from '@playwright/test';
import {
  OWNER_EMAIL,
  OWNER_PASSWORD,
  expectClean,
  loginViaUi,
  watchPage,
  type PageWatch,
} from './admin-helpers';

const SECTIONS = [
  'users',
  'pro-codes',
  'questions',
  'topics',
  'lectures',
  'articles',
  'videos',
  'cheatsheet',
  'laws',
  'legal-english',
  'consulting',
  'landing-pages',
  'shop',
  'ticker',
  'audit-log',
] as const;

const LOCALE_PREFIXES = ['', '/ru', '/en'] as const;
const SCREENSHOT_DIR = process.env['ADMIN_SHOTS_DIR'];

let watch: PageWatch;

test.beforeEach(({ page }) => {
  watch = watchPage(page);
});

test.afterEach(() => {
  expectClean(watch);
});

for (const prefix of LOCALE_PREFIXES) {
  test(`admin sections render without overflow in ${prefix || '/uz'}`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    await loginViaUi(page, OWNER_EMAIL, OWNER_PASSWORD);
    const problems: string[] = [];

    for (const section of SECTIONS) {
      await page.goto(`${prefix}/admin/${section}`);
      await expect(page.getByRole('main').first()).toBeVisible();
      await page.waitForLoadState('networkidle');

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      if (overflow > 0) {
        problems.push(`${prefix || '/uz'}/admin/${section}: horizontal overflow ${overflow}px`);
      }
      if (SCREENSHOT_DIR) {
        const name = `${testInfo.project.name}-${prefix.slice(1) || 'uz'}-${section.replace('/', '_')}`;
        await page.screenshot({ path: `${SCREENSHOT_DIR}/${name}.png`, fullPage: true });
      }
    }
    expect(problems).toEqual([]);
  });
}

test('article editor page renders', async ({ page }) => {
  await loginViaUi(page, OWNER_EMAIL, OWNER_PASSWORD);
  await page.goto('/admin/articles/new');
  await expect(page.getByRole('main').first()).toBeVisible();
  await expect(page.getByRole('textbox').first()).toBeVisible();
});
