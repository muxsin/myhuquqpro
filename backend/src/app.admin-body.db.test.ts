import { once } from 'node:events';
import { createServer, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildAdminRig, ORIGIN } from '../tests/helpers/admin-content-rig.js';
import { errorBody } from '../tests/helpers/http.js';
import { useTestDb } from '../tests/setup/db.js';
import { hasRouteParsedBody } from './app.admin-domains.js';

const t = useTestDb();

const ARTICLE_ID = '01950000-0000-7000-8000-000000000010';
const MALFORMED = '{"items": [';
const OVERSIZED_LENGTH = 6 * 1024 * 1024;

const LARGE_BODY_ROUTES = [
  ['post', '/api/admin/questions/import'],
  ['post', '/api/admin/questions/import?dryRun=true'],
  ['post', '/api/admin/questions/import/'],
  ['post', '/API/Admin/Questions/Import'],
  ['post', '/api/admin/articles'],
  ['post', '/api/admin/articles/preview'],
  ['patch', `/api/admin/articles/${ARTICLE_ID}`],
] as const;

type Method = (typeof LARGE_BODY_ROUTES)[number][0];

function sendMalformed(
  app: Express,
  method: Method,
  path: string,
  headers: Record<string, string>,
) {
  const req = request(app)[method](path).set('Content-Type', 'application/json');
  for (const [name, value] of Object.entries(headers)) req.set(name, value);
  return req.send(MALFORMED);
}

async function sendDeclaredOversize(
  app: Express,
  method: Method,
  path: string,
  headers: Record<string, string>,
): Promise<number> {
  const server = createServer(app).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  try {
    return await new Promise<number>((resolve, reject) => {
      const req = httpRequest(
        {
          host: '127.0.0.1',
          port,
          method: method.toUpperCase(),
          path,
          headers: {
            ...headers,
            'Content-Type': 'application/json',
            'Content-Length': String(OVERSIZED_LENGTH),
          },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
          req.destroy();
        },
      );
      req.on('error', reject);
      req.write('{"items": [');
    });
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

describe('hasRouteParsedBody', () => {
  it('matches only the large-body admin prefixes, in any case', () => {
    for (const path of [
      '/api/admin/articles',
      '/api/admin/articles/preview',
      '/API/ADMIN/QUESTIONS/IMPORT',
      '/api/admin/questions/import/',
    ]) {
      expect(hasRouteParsedBody(path), path).toBe(true);
    }
    for (const path of [
      '/api/admin/articlesx',
      '/api/admin/questions',
      '/api/admin/questions/importer',
      '/api/articles',
      '/api/admin/users',
    ]) {
      expect(hasRouteParsedBody(path), path).toBe(false);
    }
  });
});

describe('admin large-body routes parse only after the guards (postgres)', () => {
  it('answers 401 to guests without parsing malformed or oversized bodies', async () => {
    const rig = await buildAdminRig(t.db, t.handle);
    const headers = { Origin: ORIGIN };
    for (const [method, path] of LARGE_BODY_ROUTES) {
      const malformed = await sendMalformed(rig.app, method, path, headers);
      expect(malformed.status, `${method} ${path}`).toBe(401);
      expect(errorBody(malformed).error.code).toBe('UNAUTHORIZED');
      expect(await sendDeclaredOversize(rig.app, method, path, headers), path).toBe(401);
    }
  });

  it('answers 403 to non-admins and to admins from another origin before parsing', async () => {
    const rig = await buildAdminRig(t.db, t.handle);
    const asUser = { Origin: ORIGIN, Cookie: rig.userCookie };
    const crossOrigin = { Origin: 'https://evil.example', Cookie: rig.adminCookie };
    for (const [method, path] of LARGE_BODY_ROUTES) {
      for (const headers of [asUser, crossOrigin]) {
        const malformed = await sendMalformed(rig.app, method, path, headers);
        expect(malformed.status, `${method} ${path}`).toBe(403);
        expect(await sendDeclaredOversize(rig.app, method, path, headers), path).toBe(403);
      }
    }
  });

  it('still parses the body for admins after the guards', async () => {
    const rig = await buildAdminRig(t.db, t.handle);
    const headers = { Origin: ORIGIN, Cookie: rig.adminCookie };
    for (const [method, path] of LARGE_BODY_ROUTES) {
      const malformed = await sendMalformed(rig.app, method, path, headers);
      expect(malformed.status, `${method} ${path}`).toBe(400);
      expect(errorBody(malformed).error.code).toBe('BAD_REQUEST');
    }
    const tooLarge = await request(rig.app)
      .post('/api/admin/articles/preview')
      .set(headers)
      .send({ markdown: 'a'.repeat(300 * 1024) });
    expect(tooLarge.status).toBe(413);
    expect(errorBody(tooLarge).error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
