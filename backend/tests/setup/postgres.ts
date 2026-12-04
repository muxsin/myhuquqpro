import { execSync } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

export const PG_IMAGE = 'postgres:18-alpine';

export const ADMIN_DB = 'postgres';

export const TEMPLATE_DB = 'mhp_template';

export const WORKER_DB_PREFIX = 'mhp_test_w';

export const LOCAL_PG_HOST = '127.0.0.1';

export const LOCAL_PG_PORT = 5432;

export const LOCAL_PG_URL = `postgres://mhp@${LOCAL_PG_HOST}:${LOCAL_PG_PORT}/${ADMIN_DB}`;

const LOCAL_PG_PROBE_TIMEOUT_MS = 400;
const DOCKER_INFO_TIMEOUT_MS = 15_000;

export const MIGRATIONS_DIR = fileURLToPath(
  new URL('../../src/core/db/migrations', import.meta.url),
);

export type PgTarget =
  { readonly kind: 'url'; readonly url: string } | { readonly kind: 'testcontainers' };

export function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

export function hasContainerRuntime(): boolean {
  try {
    execSync('docker info', { stdio: 'ignore', timeout: DOCKER_INFO_TIMEOUT_MS });
    return true;
  } catch {
    return false;
  }
}

export function isTcpReachable(
  host: string,
  port: number,
  timeoutMs = LOCAL_PG_PROBE_TIMEOUT_MS,
): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    const finish = (reachable: boolean): void => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(reachable);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => {
      finish(true);
    });
    socket.once('timeout', () => {
      finish(false);
    });
    socket.once('error', () => {
      finish(false);
    });
  });
}

export async function resolvePgTarget(): Promise<PgTarget | undefined> {
  const envUrl = process.env['TEST_DATABASE_URL']?.trim();
  if (envUrl) return { kind: 'url', url: envUrl };
  if (hasContainerRuntime()) return { kind: 'testcontainers' };
  if (await isTcpReachable(LOCAL_PG_HOST, LOCAL_PG_PORT)) {
    return { kind: 'url', url: LOCAL_PG_URL };
  }
  return undefined;
}

declare module 'vitest' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- declaration merging needs an interface
  export interface ProvidedContext {
    pgTemplateUrl: string;
  }
}
