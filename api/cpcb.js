const CPCB_URL = 'https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69';

export default async function handler(req, res) {
  try {
    const qs = new URLSearchParams(req.query);
    if (!qs.get('api-key') && process.env.VITE_DATA_GOV_IN_API_KEY) {
      qs.set('api-key', process.env.VITE_DATA_GOV_IN_API_KEY);
    }
    const upstream = await fetch(`${CPCB_URL}?${qs}`, { signal: AbortSignal.timeout(15_000) });
    const text = await upstream.text();
    res.status(upstream.status).setHeader('Content-Type', 'application/json').send(text);
  } catch (e) {
    res.status(502).json({ error: e instanceof Error ? e.message : 'CPCB proxy failed' });
  }
}
