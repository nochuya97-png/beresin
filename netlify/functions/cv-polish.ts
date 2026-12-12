import { mapPolishErrorToHttp, polishCvWithGemini } from '../../lib/polishCvCore.ts';

export default async function handler(req: globalThis.Request): Promise<globalThis.Response> {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await req.json();
    const result = await polishCvWithGemini(body, process.env.GEMINI_API_KEY);
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const mapped = mapPolishErrorToHttp(err);
    return new Response(JSON.stringify({ error: mapped.error }), {
      status: mapped.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
