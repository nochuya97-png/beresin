import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { mapPolishErrorToHttp, polishCvWithGemini } from './lib/polishCvCore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '14mb' }));

  app.post('/api/cv/polish', async (req: Request, res: Response) => {
    try {
      const result = await polishCvWithGemini(req.body || {}, process.env.GEMINI_API_KEY);
      return res.json(result);
    } catch (err: unknown) {
      const mapped = mapPolishErrorToHttp(err);
      console.error('Error polishing CV:', mapped.status, err);
      return res.status(mapped.status).json({ error: mapped.error });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Beresin server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
