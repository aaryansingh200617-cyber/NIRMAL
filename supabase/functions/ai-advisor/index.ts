// BreatheWise AI Edge Function: the only place the Gemini API key is used.
import {
  ADVISOR_SCHEMA, CHAT_SCHEMA, advisorPrompt, chatPrompt, guardAdvisorOutput, guardChatReply,
  parseAdvisorOutput, parseChatOutput, validateAdvisorInput, validateChatRequest,
} from '../_shared/ai.ts';
import { corsHeaders, json, originAllowed, rateLimited } from '../_shared/http.ts';

const KEY = Deno.env.get('GEMINI_API_KEY');
const MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite';

class UpstreamError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function gemini(system: string, contents: unknown[], schema: unknown): Promise<unknown> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY! },
      signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema, maxOutputTokens: 8192 },
      }),
    });
    if (res.ok) {
      const body = await res.json();
      const text = (body?.candidates?.[0]?.content?.parts ?? [])
        .filter((p: { thought?: boolean }) => !p.thought)
        .map((p: { text?: string }) => p.text ?? '')
        .join('');
      if (!text) throw new UpstreamError('The model returned no content.', 502);
      return JSON.parse(text);
    }
    if (res.status === 503 && attempt === 0) {
      await new Promise((r) => setTimeout(r, 1200));
      continue;
    }
    console.error('Gemini error', res.status, (await res.text()).slice(0, 500));
    throw new UpstreamError(
      res.status === 429 ? 'The free AI quota is exhausted for now.' : 'The AI service is unavailable.',
      res.status === 429 ? 429 : 502,
    );
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, { error: 'Use POST.' }, 405);
  if (!originAllowed(req)) return json(req, { error: 'Origin not allowed.' }, 403);
  if (rateLimited(req, 12)) return json(req, { error: 'Too many requests. Wait a minute.' }, 429);
  if (!KEY) return json(req, { error: 'GEMINI_API_KEY is not set on the server.' }, 503);

  try {
    const raw = await req.text();
    if (raw.length > 40_000) return json(req, { error: 'Request too large.' }, 413);
    const body = JSON.parse(raw);

    if (body?.type === 'advice') {
      const input = validateAdvisorInput(body.input);
      if (!input) return json(req, { error: 'Invalid advisor input.' }, 400);
      const p = advisorPrompt(input);
      const parsed = parseAdvisorOutput(await gemini(p.system, [{ role: 'user', parts: [{ text: p.user }] }], ADVISOR_SCHEMA));
      if (!parsed) return json(req, { error: 'The AI response did not match the expected format.' }, 502);
      return json(req, { ...guardAdvisorOutput(parsed, input), model: MODEL });
    }

    if (body?.type === 'chat') {
      const chat = validateChatRequest(body.input);
      if (!chat) return json(req, { error: 'Invalid chat input.' }, 400);
      const p = chatPrompt(chat);
      const parsed = parseChatOutput(await gemini(p.system, p.contents, CHAT_SCHEMA));
      if (!parsed) return json(req, { error: 'The AI response did not match the expected format.' }, 502);
      const guarded = guardChatReply(parsed.reply, chat.context, chat.reference_categories);
      const followUps = parsed.follow_ups.filter((f) => guardChatReply(f, chat.context, chat.reference_categories).removed === 0);
      return json(req, { reply: guarded.reply, follow_ups: followUps, removed: guarded.removed, model: MODEL });
    }

    return json(req, { error: 'Unknown request type.' }, 400);
  } catch (e) {
    if (e instanceof UpstreamError) return json(req, { error: e.message }, e.status);
    console.error(e);
    return json(req, { error: 'Could not complete the AI request.' }, 500);
  }
});
