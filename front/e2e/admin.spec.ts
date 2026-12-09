import { expect, test } from '@playwright/test';
import {
  APP_ORIGIN,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  USER_PASSWORD,
  createUser,
  expectClean,
  loginViaUi,
  watchPage,
  type PageWatch,
} from './admin-helpers';

let watch: PageWatch;

test.beforeEach(({ page }) => {
  watch = watchPage(page);
});

test.afterEach(() => {
  expectClean(watch);
});

test('normal user sees the forbidden state on /admin', async ({ page, request }, testInfo) => {
  const user = await createUser(request, 'forbid', testInfo.project.name);
  await loginViaUi(page, user.email, USER_PASSWORD);

  await page.goto('/admin');
  await expect(page.getByText('Ruxsat yoʻq')).toBeVisible();
  await expect(page.getByText('Bu boʻlim faqat administratorlar uchun.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bosh sahifaga' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: /admin/i })).toHaveCount(0);

  const adminApi = await page.request.get('/api/admin/users', {
    headers: { Origin: APP_ORIGIN },
  });
  expect(adminApi.status()).toBe(403);
  watch.failedRequests.length = 0;
});

test('admin sees the users table', async ({ page, request }, testInfo) => {
  const user = await createUser(request, 'listed', testInfo.project.name);
  await loginViaUi(page, OWNER_EMAIL, OWNER_PASSWORD);

  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/users/);
  await expect(page.getByText(OWNER_EMAIL).first()).toBeVisible();

  const search = page.getByRole('searchbox').first();
  if (await search.count()) {
    await search.fill(user.email);
    await expect(page.getByText(user.email)).toBeVisible();
  }
});
