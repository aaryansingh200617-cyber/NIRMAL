/** Client side of the AI pipeline. The browser never sees the Gemini key. */
import {
  guardAdvisorOutput, guardChatReply, parseAdvisorOutput, parseChatOutput,
  type AdvisorInput, type AdvisorOutput, type ChatRequest,
} from '../../supabase/functions/_shared/ai.ts';
import { invokeFunction, supabase } from './supabase';

export const aiConfigured = supabase !== null;
const cache = new Map<string, Promise<{ output: AdvisorOutput; removed: number }>>();

export function getAiAdvice(input: AdvisorInput, force = false) {
  const key = JSON.stringify(input);
  const hit = cache.get(key);
  if (hit && !force) return hit;
  const request = invokeFunction<{ output?: unknown; removed?: number }>('ai-advisor', { type: 'advice', input }, 35_000).then((r) => {
    // Validate and guard again in the browser before rendering.
    const parsed = parseAdvisorOutput(r.output);
    if (!parsed) throw new Error('The AI response did not match the expected format.');
    const g = guardAdvisorOutput(parsed, input);
    return { output: g.output, removed: g.removed + (r.removed ?? 0) };
  });
  cache.set(key, request);
  request.catch(() => cache.delete(key));
  return request;
}

export async function askAi(request: ChatRequest) {
  const r = await invokeFunction<{ reply?: unknown; follow_ups?: unknown }>('ai-advisor', { type: 'chat', input: request }, 35_000);
  const parsed = parseChatOutput({ reply: r.reply, follow_ups: r.follow_ups ?? [] });
  if (!parsed) throw new Error('The AI response did not match the expected format.');
  return { reply: guardChatReply(parsed.reply, request.context, request.reference_categories).reply, followUps: parsed.follow_ups };
}
