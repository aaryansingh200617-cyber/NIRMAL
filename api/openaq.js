export default async function handler(req, res) {
  try {
    const path = req.url.replace(/^\/api\/openaq/, '');
    const key = req.headers['x-api-key'] || process.env.VITE_OPENAQ_API_KEY || '';
    const upstream = await fetch(`https://api.openaq.org/v3${path}`, {
      headers: key ? { 'X-API-Key': String(key) } : {},
      signal: AbortSignal.timeout(15_000),
    });
    const text = await upstream.text();
    res.status(upstream.status).setHeader('Content-Type', 'application/json').send(text);
  } catch (e) {
    res.status(502).json({ error: e instanceof Error ? e.message : 'OpenAQ proxy failed' });
  }
}
