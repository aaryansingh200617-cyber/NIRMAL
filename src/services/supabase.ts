import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

/** null when no backend is configured: the app then runs in guest mode. */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

export async function invokeFunction<T>(name: string, body: unknown, timeoutMs = 20_000): Promise<T> {
  if (!supabase) throw new Error('The backend is not configured.');
  const { data, error } = await supabase.functions.invoke(name, {
    body: body as Record<string, unknown>,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (error) {
    let message = 'The server request failed.';
    const ctx = (error as { context?: unknown }).context;
    if (ctx instanceof Response) {
      const payload = await ctx.json().catch(() => null);
      if (payload?.error) message = payload.error;
    }
    throw new Error(message);
  }
  return data as T;
}
