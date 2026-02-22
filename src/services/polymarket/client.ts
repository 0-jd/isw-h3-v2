import { performance } from 'node:perf_hooks';
import { getLogger } from '../../logger';
import { normalizeEvent, normalizeMarketList, type NormalizedEvent, type NormalizedMarket } from './schemas';

export interface PolymarketClient {
  getEventBySlug(slug: string): Promise<NormalizedEvent>;
  getMarketBySlug(slug: string): Promise<NormalizedMarket[]>;
}

interface ClientDeps {
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  maxAttempts?: number;
  backoffMs?: number;
}

const DEFAULT_BASE_URL = 'https://gamma-api.polymarket.com';

async function withRetry<T>(task: () => Promise<T>, attempts: number, backoffMs: number): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await task();
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, backoffMs * (i + 1)));
      }
    }
  }
  throw lastErr;
}

export function createPolymarketClient(options?: ClientDeps): PolymarketClient {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const baseUrl = options?.baseUrl ?? DEFAULT_BASE_URL;
  const maxAttempts = options?.maxAttempts ?? 3;
  const backoffMs = options?.backoffMs ?? 250;
  const log = getLogger('polymarket-client');

  async function fetchJson(pathname: string): Promise<unknown> {
    const url = `${baseUrl}${pathname}`;
    const started = performance.now();

    const res = await fetchImpl(url);
    const durationMs = Math.round(performance.now() - started);

    if (!res.ok) {
      log.error('Polymarket request failed', 'poly-http-error', { url, status: res.status, durationMs } as any);
      throw new Error(`Polymarket request failed (${res.status})`);
    }

    try {
      const json = await res.json();
      log.info('Polymarket request succeeded', 'poly-http-success', { url, durationMs } as any);
      return json;
    } catch (err) {
      log.error('Failed to parse Polymarket response', 'poly-parse-error', { url, durationMs, error: err } as any);
      throw err;
    }
  }

  return {
    async getEventBySlug(slug: string): Promise<NormalizedEvent> {
      const payload = await withRetry(() => fetchJson(`/events/slug/${slug}`), maxAttempts, backoffMs);
      return normalizeEvent(payload);
    },
    async getMarketBySlug(slug: string): Promise<NormalizedMarket[]> {
      const payload = await withRetry(() => fetchJson(`/markets?slug=${slug}`), maxAttempts, backoffMs);
      return normalizeMarketList(payload);
    },
  };
}

export const polymarketClient: PolymarketClient = createPolymarketClient();
