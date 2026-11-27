/** fetch with timeout, retry with backoff, and an in-memory TTL cache. */
export class HttpError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'HttpError';
  }
}

interface Options {
  timeoutMs?: number;
  retries?: number;
  ttlMs?: number;
  force?: boolean;
  init?: RequestInit;
}

const cache = new Map<string, { at: number; value: Promise<unknown> }>();
export const clearHttpCache = () => cache.clear();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function attempt<T>(url: string, o: Required<Pick<Options, 'timeoutMs' | 'retries'>> & Options): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { ...o.init, signal: AbortSignal.timeout(o.timeoutMs) });
      if (!res.ok) throw new HttpError(`The data service returned ${res.status}.`, res.status);
      return (await res.json()) as T;
    } catch (e) {
      const status = e instanceof HttpError ? e.status : undefined;
      // Client errors (including 429) will not improve by retrying immediately.
      const retriable = status === undefined || status >= 500;
      if (!retriable || i >= o.retries) {
        if (e instanceof HttpError) throw e;
        throw new HttpError('Could not reach the data service. Check your connection.');
      }
      await sleep(500 * 2 ** i);
    }
  }
}

export function fetchJson<T>(url: string, options: Options = {}): Promise<T> {
  const o = { timeoutMs: 10_000, retries: 2, ttlMs: 10 * 60_000, ...options };
  const hit = cache.get(url);
  if (!o.force && hit && Date.now() - hit.at < o.ttlMs) return hit.value as Promise<T>;
  const value = attempt<T>(url, o);
  cache.set(url, { at: Date.now(), value });
  value.catch(() => cache.delete(url));
  return value;
}
