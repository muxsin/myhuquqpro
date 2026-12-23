import {
  expect,
  request as playwrightRequest,
  type APIRequestContext,
  type ConsoleMessage,
  type Page,
} from '@playwright/test';

export const APP_ORIGIN = 'http://localhost:3000';
const E2E_API_ORIGIN = 'http://127.0.0.1:4000';
export const OWNER_EMAIL = process.env['OWNER_EMAIL'] ?? 'e2e-owner@example.com';
export const OWNER_PASSWORD = process.env['OWNER_PASSWORD'] ?? 'E2eOwnerPass123!';
export const USER_PASSWORD = 'AdminSpecUser123!';
export const REVALIDATE_WAIT_MS = 15_000;

export function uniqueSuffix(projectName: string): string {
  return `${projectName}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function isExpectedGuestAuth(text: string, url: string): boolean {
  return (
    text.includes('401') &&
    (url.includes('/api/auth/me') ||
      url.includes('/api/auth/refresh') ||
      text.includes('/api/auth/me') ||
      text.includes('/api/auth/refresh'))
  );
}

function isExpectedConsoleError(message: ConsoleMessage): boolean {
  return isExpectedGuestAuth(message.text(), message.location().url);
}

export function isProfileListPath(rawUrl: string): boolean {
  const { pathname } = new URL(rawUrl);
  return pathname === '/api/me/duels' || pathname === '/api/me/certificates';
}

export function ownClientIp(): Record<string, string> {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return { 'x-e2e-client-ip': `10.${octet()}.${octet()}.${octet()}` };
}

export async function newApiContext(
  headers: Record<string, string> = {},
): Promise<APIRequestContext> {
  return playwrightRequest.newContext({
    baseURL: APP_ORIGIN,
    extraHTTPHeaders: { Origin: APP_ORIGIN, ...headers },
  });
}

export async function apiLogin(
  email: string,
  password: string,
  headers?: Record<string, string>,
): Promise<APIRequestContext> {
  const ctx = await newApiContext(headers);
  const res = await ctx.post('/api/auth/login', { data: { email, password } });
  expect(res.status()).toBe(200);
  return ctx;
}

export async function createUser(
  request: APIRequestContext,
  prefix: string,
  projectName: string,
  role: 'user' | 'admin' = 'user',
): Promise<{ id: string; email: string }> {
  const email = `e2e-${prefix}-${uniqueSuffix(projectName)}@example.com`;
  const res = await request.post(`${E2E_API_ORIGIN}/__e2e/create-user`, {
    data: { email, password: USER_PASSWORD, name: 'Admin Spec User', role },
  });
  expect(res.status()).toBe(201);
  const body = (await res.json()) as { id: string; email: string };
  return { id: body.id, email: body.email };
}

export async function loginViaUi(page: Page, email: string, password: string) {
  await page.goto('/kirish');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('textbox', { name: 'Parol', exact: true }).fill(password);
  await page.getByRole('button', { name: 'Kirish', exact: true }).last().click();
  await expect(page).not.toHaveURL(/\/kirish/);
}

export type PageWatch = { consoleErrors: string[]; failedRequests: string[] };

export function watchPage(page: Page): PageWatch {
  const watch: PageWatch = { consoleErrors: [], failedRequests: [] };
  page.on('console', (message) => {
    if (message.type() === 'error' && !isExpectedConsoleError(message)) {
      watch.consoleErrors.push(`${message.text()} (${message.location().url})`);
    }
  });
  page.on('pageerror', (error) => {
    watch.consoleErrors.push(error.message);
  });
  page.on('response', (response) => {
    const status = response.status();
    if (status < 400) return;
    const url = response.url();
    if (status === 401 && (url.includes('/api/auth/me') || url.includes('/api/auth/refresh'))) {
      return;
    }
    watch.failedRequests.push(`${status} ${url}`);
  });
  return watch;
}

export function expectClean(watch: PageWatch) {
  expect(watch.consoleErrors, 'Expected zero unexpected console errors').toEqual([]);
  expect(watch.failedRequests, 'Expected zero failed requests').toEqual([]);
}
