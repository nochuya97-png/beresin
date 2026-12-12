import { mapPolishErrorToHttp, polishCvWithGemini } from '../../../lib/polishCvCore.ts';

interface CloudflarePagesContext {
  request: globalThis.Request;
  env: {
    GEMINI_API_KEY?: string;
  };
}

export async function onRequestPost(context: CloudflarePagesContext): Promise<globalThis.Response> {
  try {
    const body = await context.request.json();
    const result = await polishCvWithGemini(body, context.env?.GEMINI_API_KEY);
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
