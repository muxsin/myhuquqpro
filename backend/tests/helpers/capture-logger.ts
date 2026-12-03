import { createLogger } from '../../src/core/logger/logger.js';
import type { Logger } from '../../src/core/logger/logger.js';

export type LogLine = Record<string, unknown> & { level: number; msg?: string };

export type CapturedLogger = { logger: Logger; lines: LogLine[]; raw: string[] };

export function captureLogger(level: 'info' | 'debug' | 'warn' = 'info'): CapturedLogger {
  const lines: LogLine[] = [];
  const raw: string[] = [];
  const logger = createLogger(
    { level, pretty: false },
    {
      write: (message: string) => {
        raw.push(message);
        lines.push(JSON.parse(message) as LogLine);
      },
    },
  );
  return { logger, lines, raw };
}

export const LEVEL = { info: 30, warn: 40, error: 50 } as const;
