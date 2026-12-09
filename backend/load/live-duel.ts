import { performance } from 'node:perf_hooks';
import { io as createClient } from 'socket.io-client';
import type { Socket as ClientSocket } from 'socket.io-client';

const BASE_URL = (process.env['BASE_URL'] ?? 'http://127.0.0.1:4000').replace(/\/+$/, '');
const ORIGIN = (process.env['ORIGIN'] ?? process.env['APP_URL'] ?? 'http://localhost:3000').replace(
  /\/+$/,
  '',
);
const DUEL_PAIRS = Number.parseInt(process.env['DUEL_PAIRS'] ?? '50', 10);
const DEFAULT_PASSWORD = process.env['LOAD_USER_PASSWORD'] ?? 'LoadTestPass123!';
const AUTO_REGISTER = (process.env['AUTO_REGISTER'] ?? 'true') !== 'false';
const SOCKET_IO_PATH = '/socket.io';
const PAIR_TIMEOUT_MS = 180_000;

type SocketAck =
  | { ok: true }
  | {
      ok: false;
      error: { code: string; message: string };
    };

type DuelQuestionPayload = {
  slug: string;
  index: number;
  total: number;
};

type DuelFinishedPayload = {
  slug: string;
  status: 'finished' | 'abandoned';
  reason: 'completed' | 'forfeit' | 'abandoned';
};

function extractCookies(res: Response): string {
  const getSetCookie = res.headers.getSetCookie;
  const rawList = typeof getSetCookie === 'function' ? getSetCookie.call(res.headers) : [];
  if (rawList.length === 0) {
    const single = res.headers.get('set-cookie');
    if (single) rawList.push(single);
  }
  const pairs: string[] = [];
  for (const header of rawList) {
    const firstPart = header.split(';')[0]?.trim();
    if (firstPart) pairs.push(firstPart);
  }
  return pairs.join('; ');
}

function percentile(sortedValues: readonly number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  const idx = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedValues.length) - 1),
  );
  return sortedValues[idx] ?? 0;
}

async function loginOrRegister(
  email: string,
  name: string,
  forwardedIp: string,
  latencies: number[],
): Promise<string> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-forwarded-for': forwardedIp,
  };

  const t0 = performance.now();
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ email, password: DEFAULT_PASSWORD }),
  });
  latencies.push(performance.now() - t0);

  if (loginRes.status === 200) {
    const cookie = extractCookies(loginRes);
    if (!cookie) throw new Error(`Missing auth cookie on login for ${email}`);
    return cookie;
  }

  if (!AUTO_REGISTER || loginRes.status !== 401) {
    throw new Error(`Login failed for ${email}: HTTP ${loginRes.status}`);
  }

  const t1 = performance.now();
  const regRes = await fetch(`${BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ name, email, password: DEFAULT_PASSWORD, locale: 'uz' }),
  });
  latencies.push(performance.now() - t1);

  if (regRes.status !== 201 && regRes.status !== 200) {
    throw new Error(`Register failed for ${email}: HTTP ${regRes.status}`);
  }

  const cookie = extractCookies(regRes);
  if (!cookie) throw new Error(`Missing auth cookie on register for ${email}`);
  return cookie;
}

async function connectSocket(cookie: string, forwardedIp: string): Promise<ClientSocket> {
  const socket = createClient(BASE_URL, {
    path: SOCKET_IO_PATH,
    transports: ['websocket'],
    reconnection: false,
    extraHeaders: {
      origin: ORIGIN,
      cookie,
      'x-forwarded-for': forwardedIp,
    },
  });

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error('Socket connect timeout'));
    }, 15_000);

    socket.once('connect', () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  return socket;
}

async function emitWithMeasuredAck(
  socket: ClientSocket,
  event: string,
  payload: unknown,
  latencies: number[],
): Promise<void> {
  const started = performance.now();
  const ack = (await socket.emitWithAck(event, payload)) as SocketAck;
  latencies.push(performance.now() - started);
  if (!ack.ok) {
    throw new Error(`${event} ack failed: ${ack.error.code} (${ack.error.message})`);
  }
}

async function runSinglePair(pairIndex: number, latencies: number[]): Promise<void> {
  const creatorIp = `10.1.${Math.floor(pairIndex / 250)}.${(pairIndex % 250) + 1}`;
  const opponentIp = `10.2.${Math.floor(pairIndex / 250)}.${(pairIndex % 250) + 1}`;
  const runSuffix = `${Date.now()}-${pairIndex}`;
  const creatorEmail = `load-live-p1-${runSuffix}@example.uz`;
  const opponentEmail = `load-live-p2-${runSuffix}@example.uz`;

  const [creatorCookie, opponentCookie] = await Promise.all([
    loginOrRegister(creatorEmail, `Load P1 ${pairIndex}`, creatorIp, latencies),
    loginOrRegister(opponentEmail, `Load P2 ${pairIndex}`, opponentIp, latencies),
  ]);

  const tCreate = performance.now();
  const createRes = await fetch(`${BASE_URL}/api/duels`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: creatorCookie,
      'x-forwarded-for': creatorIp,
    },
    body: JSON.stringify({ mode: 'live' }),
  });
  latencies.push(performance.now() - tCreate);
  if (createRes.status !== 201) {
    throw new Error(`Pair ${pairIndex} create failed: HTTP ${createRes.status}`);
  }
  const created = (await createRes.json()) as { slug: string };

  const tJoin = performance.now();
  const joinRes = await fetch(`${BASE_URL}/api/duels/${created.slug}/join`, {
    method: 'POST',
    headers: {
      cookie: opponentCookie,
      'x-forwarded-for': opponentIp,
    },
  });
  latencies.push(performance.now() - tJoin);
  if (joinRes.status !== 200) {
    throw new Error(`Pair ${pairIndex} join failed: HTTP ${joinRes.status}`);
  }

  const [s1, s2] = await Promise.all([
    connectSocket(creatorCookie, creatorIp),
    connectSocket(opponentCookie, opponentIp),
  ]);

  try {
    const finishPromise = new Promise<void>((resolve, reject) => {
      let s1Finished = false;
      let s2Finished = false;
      const answeredRounds = new Set<number>();

      const timeout = setTimeout(() => {
        reject(new Error(`Pair ${pairIndex} duel ${created.slug} timed out`));
      }, PAIR_TIMEOUT_MS);

      const handleError = (who: string, err: unknown): void => {
        clearTimeout(timeout);
        reject(new Error(`Pair ${pairIndex} ${who} error: ${JSON.stringify(err)}`));
      };

      s1.on('duel:error', (err) => {
        handleError('s1', err);
      });
      s2.on('duel:error', (err) => {
        handleError('s2', err);
      });

      const handleQuestion = (payload: DuelQuestionPayload): void => {
        if (answeredRounds.has(payload.index)) return;
        answeredRounds.add(payload.index);
        void Promise.all([
          emitWithMeasuredAck(
            s1,
            'duel:answer',
            { questionIndex: payload.index, choice: 0 },
            latencies,
          ),
          emitWithMeasuredAck(
            s2,
            'duel:answer',
            { questionIndex: payload.index, choice: 1 },
            latencies,
          ),
        ]).catch((err: unknown) => {
          clearTimeout(timeout);
          reject(err instanceof Error ? err : new Error(String(err)));
        });
      };

      s1.on('duel:question', handleQuestion);

      const onFinished = (seat: 1 | 2, payload: DuelFinishedPayload): void => {
        if (payload.status !== 'finished' || payload.reason !== 'completed') {
          clearTimeout(timeout);
          reject(
            new Error(
              `Pair ${pairIndex} seat ${seat} unexpected finish: ${payload.status}/${payload.reason}`,
            ),
          );
          return;
        }
        if (seat === 1) s1Finished = true;
        if (seat === 2) s2Finished = true;
        if (s1Finished && s2Finished) {
          clearTimeout(timeout);
          resolve();
        }
      };

      s1.on('duel:finished', (p: DuelFinishedPayload) => {
        onFinished(1, p);
      });
      s2.on('duel:finished', (p: DuelFinishedPayload) => {
        onFinished(2, p);
      });
    });

    await Promise.all([
      emitWithMeasuredAck(s1, 'duel:join', { slug: created.slug }, latencies),
      emitWithMeasuredAck(s2, 'duel:join', { slug: created.slug }, latencies),
    ]);
    await Promise.all([
      emitWithMeasuredAck(s1, 'duel:ready', {}, latencies),
      emitWithMeasuredAck(s2, 'duel:ready', {}, latencies),
    ]);

    await finishPromise;
  } finally {
    s1.disconnect();
    s2.disconnect();
  }
}

async function main(): Promise<void> {
  const latencies: number[] = [];
  const startedAt = performance.now();

  const tasks = Array.from({ length: DUEL_PAIRS }, (_, idx) => runSinglePair(idx + 1, latencies));
  const results = await Promise.allSettled(tasks);

  const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
  const sorted = [...latencies].sort((a, b) => a - b);
  const p50 = percentile(sorted, 50);
  const p95 = percentile(sorted, 95);
  const max = sorted.at(-1) ?? 0;
  const elapsedMs = performance.now() - startedAt;

  process.stdout.write(
    `live-duel load: pairs=${DUEL_PAIRS} sockets=${DUEL_PAIRS * 2} failures=${failures.length} samples=${sorted.length} p50=${p50.toFixed(1)}ms p95=${p95.toFixed(1)}ms max=${max.toFixed(1)}ms total=${(elapsedMs / 1000).toFixed(1)}s\n`,
  );

  if (failures.length > 0) {
    for (const failure of failures.slice(0, 10)) {
      const msg = failure.reason instanceof Error ? failure.reason.message : String(failure.reason);
      process.stderr.write(`load failure: ${msg}\n`);
    }
    throw new Error(`Live duel load test failed with ${failures.length} pair failures`);
  }
}

main().catch((error: unknown) => {
  const msg = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${msg}\n`);
  process.exit(1);
});
