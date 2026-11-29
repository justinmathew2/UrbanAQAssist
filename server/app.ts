import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { DEFAULT_HOUSEHOLD_PROFILE, generateAssistantPlan } from '../shared/engine.js';
import {
  PRESET_LOCATIONS,
  getAirQualitySnapshot,
  searchLocations,
} from './airQualityService.js';
import { SERVER_CONFIG } from './config.js';
import { generateCopilotResponse } from './genaiService.js';
import {
  assistantRequestSchema,
  createRateLimiter,
  geocodeQuerySchema,
  planRequestSchema,
  securityHeadersMiddleware,
} from './security.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: SERVER_CONFIG.maxJsonBodyBytes }));

  const apiRouter = express.Router();
  apiRouter.use(createRateLimiter());

  apiRouter.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'UrbanAQAssist',
      genaiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      timestamp: new Date().toISOString(),
    });
  });

  apiRouter.get('/presets', (_req: Request, res: Response) => {
    res.json({
      presets: PRESET_LOCATIONS,
      defaultProfile: DEFAULT_HOUSEHOLD_PROFILE,
    });
  });

  apiRouter.get('/locations', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = geocodeQuerySchema.safeParse({ q: req.query.q });
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid search query. Provide 2–80 alphanumeric characters.',
        });
        return;
      }
      const results = await searchLocations(parsed.data.q);
      res.json({ results });
    } catch (err) {
      next(err);
    }
  });

  apiRouter.post('/plan', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = planRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid plan request payload.',
          details: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        });
        return;
      }

      const { location, profile, communityFamilies, simulateSevereSmog } = parsed.data;
      const snapshot = await getAirQualitySnapshot(location, Boolean(simulateSevereSmog));
      const plan = generateAssistantPlan(snapshot, profile, communityFamilies ?? 250);
      res.json(plan);
    } catch (err) {
      next(err);
    }
  });

  apiRouter.post('/assistant', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = assistantRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid assistant request payload.',
          details: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        });
        return;
      }

      const { location, profile, question, history, simulateSevereSmog } = parsed.data;
      const snapshot = await getAirQualitySnapshot(location, Boolean(simulateSevereSmog));
      const plan = generateAssistantPlan(snapshot, profile);

      const headerKey = req.header('x-gemini-api-key');
      const optionalKey =
        typeof headerKey === 'string' && headerKey.length > 10 && headerKey.length < 200
          ? headerKey
          : undefined;

      const reply = await generateCopilotResponse(
        question,
        plan,
        profile,
        history ?? [],
        optionalKey,
      );
      res.json(reply);
    } catch (err) {
      next(err);
    }
  });

  app.use('/api', apiRouter);

  // Serve built Vite SPA when dist/ is present
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Centralized error handler that never leaks stack traces to clients
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return app;
}

