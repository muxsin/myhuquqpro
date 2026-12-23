import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  OWNER_EMAIL,
  OWNER_PASSWORD,
  REVALIDATE_WAIT_MS,
  USER_PASSWORD,
  apiLogin,
  createUser,
  expectClean,
  newApiContext,
  ownClientIp,
  uniqueSuffix,
  watchPage,
  type PageWatch,
} from './admin-helpers';

test.describe('admin writes', () => {
  let admin: APIRequestContext;
  let watch: PageWatch;

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'shared server state');
    watch = watchPage(page);
    admin = await apiLogin(OWNER_EMAIL, OWNER_PASSWORD);
  });

  test.afterEach(async () => {
    if (!admin) return;
    await admin.dispose();
    expectClean(watch);
  });

  test('block user makes their refresh fail', async ({ request }, testInfo) => {
    const user = await createUser(request, 'block', testInfo.project.name);
    const userCtx = await apiLogin(user.email, USER_PASSWORD);

    const before = await userCtx.post('/api/auth/refresh');
    expect(before.status()).toBe(200);

    const blocked = await admin.post(`/api/admin/users/${user.id}/block`);
    expect(blocked.status()).toBe(200);

    const after = await userCtx.post('/api/auth/refresh');
    expect([401, 403]).toContain(after.status());
    const me = await userCtx.get('/api/auth/me');
    expect([401, 403]).toContain(me.status());

    const login = await (
      await newApiContext()
    ).post('/api/auth/login', {
      data: { email: user.email, password: USER_PASSWORD },
    });
    expect([401, 403]).toContain(login.status());

    const unblock = await admin.post(`/api/admin/users/${user.id}/unblock`);
    expect(unblock.status()).toBe(200);
    await userCtx.dispose();
  });

  test('created PRO code redeems for a user once', async ({ request }, testInfo) => {
    const created = await admin.post('/api/admin/pro-codes', {
      data: { durationDays: 30, maxUses: 1, note: 'admin e2e' },
    });
    expect(created.status()).toBe(201);
    const createdBody = (await created.json()) as { code: string; id: string };
    expect(createdBody.code).toBeTruthy();

    const list = await admin.get('/api/admin/pro-codes');
    expect(list.status()).toBe(200);
    expect(await list.text()).not.toContain(createdBody.code);

    const user = await createUser(request, 'redeem', testInfo.project.name);
    const userCtx = await apiLogin(user.email, USER_PASSWORD, ownClientIp());
    const redeem = await userCtx.post('/api/pro/redeem', { data: { code: createdBody.code } });
    expect(redeem.status()).toBe(200);

    const second = await createUser(request, 'redeem2', testInfo.project.name);
    const secondCtx = await apiLogin(second.email, USER_PASSWORD, ownClientIp());
    const again = await secondCtx.post('/api/pro/redeem', { data: { code: createdBody.code } });
    expect(again.status()).toBe(422);

    await userCtx.dispose();
    await secondCtx.dispose();
  });

  test('import 3 questions: dry run then confirm', async ({ request }, testInfo) => {
    const importer = await createUser(request, 'importer', testInfo.project.name, 'admin');
    await admin.dispose();
    admin = await apiLogin(importer.email, USER_PASSWORD);

    const topicsRes = await admin.get('/api/topics');
    expect(topicsRes.status()).toBe(200);
    const { topics } = (await topicsRes.json()) as { topics: { id: string }[] };
    const topicId = topics[0]?.id;
    expect(topicId).toBeTruthy();

    const stamp = Date.now();
    const items = [1, 2, 3].map((n) => ({
      id: `e2e_imp_${stamp}_${n}`,
      topicId,
      bank: 'practice',
      type: 'mcq',
      text: { uz: `Import savoli ${n}` },
      options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
      correctIndex: n - 1,
    }));

    const dry = await admin.post('/api/admin/questions/import?dryRun=true', { data: { items } });
    expect(dry.status()).toBe(200);
    expect(await dry.json()).toMatchObject({ create: 3, update: 0, errors: [], applied: false });
    const absent = await admin.get(`/api/admin/questions/${items[0]?.id}`);
    expect(absent.status()).toBe(404);

    const bad = await admin.post('/api/admin/questions/import?dryRun=false', {
      data: { items: [...items, { ...items[0], id: items[0]?.id, correctIndex: 9 }] },
    });
    expect([200, 422]).toContain(bad.status());
    expect((await admin.get(`/api/admin/questions/${items[0]?.id}`)).status()).toBe(404);

    const confirm = await admin.post('/api/admin/questions/import?dryRun=false', {
      data: { items },
    });
    expect(confirm.status()).toBe(200);
    expect(await confirm.json()).toMatchObject({ create: 3, errors: [], applied: true });
    for (const item of items) {
      expect((await admin.get(`/api/admin/questions/${item.id}`)).status()).toBe(200);
    }

    const again = await admin.post('/api/admin/questions/import?dryRun=true', {
      data: { items },
    });
    expect(await again.json()).toMatchObject({ create: 0, update: 0, unchanged: 3 });

    for (const item of items) {
      await admin.delete(`/api/admin/questions/${item.id}`);
    }
  });

  test('edited ticker is returned by the admin API and reset restores defaults', async () => {
    const text = `E2E ticker ${Date.now()}`;
    const put = await admin.put('/api/admin/ticker', {
      data: { lines: [{ text: { uz: text }, url: 'https://example.com/e2e' }] },
    });
    expect(put.status()).toBe(200);

    const get = await admin.get('/api/admin/ticker');
    expect(get.status()).toBe(200);
    const body = (await get.json()) as { lines: { text: { uz: string }; url: string | null }[] };
    expect(body.lines).toHaveLength(1);
    expect(body.lines[0]?.text.uz).toBe(text);
    expect(body.lines[0]?.url).toBe('https://example.com/e2e');

    const bad = await admin.put('/api/admin/ticker', {
      data: { lines: [{ text: { uz: 'x' }, url: 'http://insecure.example.com' }] },
    });
    expect(bad.status()).toBe(422);

    const reset = await admin.post('/api/admin/ticker/reset');
    expect(reset.status()).toBe(200);
    const after = (await (await admin.get('/api/admin/ticker')).json()) as {
      lines: unknown[];
    };
    expect(after.lines).toHaveLength(4);
  });

  test('published article appears on its public page', async ({ page }, testInfo) => {
    const slug = `e2e-admin-${uniqueSuffix(testInfo.project.name).toLowerCase()}`;
    const title = `Admin E2E maqola ${Date.now()}`;
    const created = await admin.post('/api/admin/articles', {
      data: {
        slug,
        category: 'konstitutsiya',
        title: { uz: title },
        summary: { uz: 'Admin e2e maqolasining qisqa mazmuni.' },
        body: { uz: '## Boʻlim\n\nAdmin e2e maqolasining matni.' },
      },
    });
    if (created.status() !== 201) {
      throw new Error(`create article ${created.status()} ${await created.text()}`);
    }
    const {
      article: { id },
    } = (await created.json()) as { article: { id: string } };

    const draftPage = await page.request.get(`/api/articles/${slug}`);
    expect(draftPage.status()).toBe(404);
    watch.failedRequests.length = 0;

    const publish = await admin.post(`/api/admin/articles/${id}/publish`);
    expect(publish.status(), await publish.text()).toBe(200);

    await expect
      .poll(
        async () => {
          await page.goto(`/maqolalar/${slug}`);
          return page.getByRole('heading', { name: title }).count();
        },
        { timeout: REVALIDATE_WAIT_MS, intervals: [500, 1000, 2000] },
      )
      .toBeGreaterThan(0);

    const unpublish = await admin.post(`/api/admin/articles/${id}/unpublish`);
    expect(unpublish.status()).toBe(200);
    const remove = await admin.delete(`/api/admin/articles/${id}`);
    expect([200, 204]).toContain(remove.status());
  });
});
