import type { IncomingMessage } from 'node:http';

const SSR_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD']);
const LOOPBACK_ADDRESSES: ReadonlySet<string> = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export type SsrRequestSource = Pick<IncomingMessage, 'method' | 'headers'> & {
  socket: Pick<IncomingMessage['socket'], 'remoteAddress'>;
};

export function isSsrRequest(req: SsrRequestSource, trustProxy: number): boolean {
  return (
    trustProxy > 0 &&
    SSR_METHODS.has(req.method ?? '') &&
    LOOPBACK_ADDRESSES.has(req.socket.remoteAddress ?? '') &&
    req.headers['x-forwarded-for'] === undefined
  );
}
