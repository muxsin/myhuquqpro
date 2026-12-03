import type { Logger } from '../logger/logger.js';

const GRACEFUL_SIGNALS: ReadonlySet<string> = new Set(['SIGTERM', 'SIGINT']);

export type Closer = { name: string; close: () => Promise<void> };

export type ClosableServer = { close: (callback: (error?: Error) => void) => unknown };

export type ShutdownOptions = {
  server: ClosableServer;
  closers: readonly Closer[];
  logger: Logger;
  timeoutMs: number;
  exit: (code: number) => void;
};

function closeServer(server: ClosableServer): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

export function createShutdown(options: ShutdownOptions): (signal: string) => Promise<void> {
  const { server, closers, logger, timeoutMs, exit } = options;
  let started = false;

  return async (signal) => {
    if (started) return;
    started = true;
    logger.info({ signal }, 'shutting down');

    const timer = setTimeout(() => {
      logger.error({ timeoutMs }, 'shutdown timed out');
      exit(1);
    }, timeoutMs);
    timer.unref();

    let failed = false;
    const steps: Closer[] = [{ name: 'http', close: () => closeServer(server) }, ...closers];
    for (const step of steps) {
      try {
        await step.close();
      } catch (error) {
        failed = true;
        logger.error({ err: error, step: step.name }, 'shutdown step failed');
      }
    }

    clearTimeout(timer);
    logger.info('shutdown complete');
    exit(failed || !GRACEFUL_SIGNALS.has(signal) ? 1 : 0);
  };
}
