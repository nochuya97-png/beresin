import { mapPolishErrorToHttp, polishCvWithGemini } from './lib/polishCvCore.ts';

interface WorkerEnv {
  GEMINI_API_KEY?: string;
  ASSETS: {
    fetch: (request: globalThis.Request) => Promise<globalThis.Response>;
  };
}

export default {
  async fetch(request: globalThis.Request, env: WorkerEnv): Promise<globalThis.Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/cv/polish') {
      if (request.method !== 'POST') {
        return new Response(JSON.stringify({ error: 'Method not allowed' }), {
          status: 405,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      try {
        const body = await request.json();
        const result = await polishCvWithGemini(body, env.GEMINI_API_KEY);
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

    return env.ASSETS.fetch(request);
  },
};
