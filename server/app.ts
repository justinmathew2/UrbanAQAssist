import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type NextFunction, type Request, type Response, type Router } from 'express';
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
  parseOptionalApiKeyHeader,
  planRequestSchema,
  securityHeadersMiddleware,
} from './security.js';

async function handleLocationsRoute(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = geocodeQuerySchema.safeParse({ q: req.query.q });
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid search query. Provide 2–80 alphanumeric characters.',
      });
      return;
    }
    res.json({ results: await searchLocations(parsed.data.q) });
  } catch (err) {
    next(err);
  }
}

async function handlePlanRoute(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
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
    res.json(generateAssistantPlan(snapshot, profile, communityFamilies ?? 250));
  } catch (err) {
    next(err);
  }
}

async function handleAssistantRoute(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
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
    const optionalKey = parseOptionalApiKeyHeader(req.header('x-gemini-api-key'));
    res.json(
      await generateCopilotResponse(question, plan, profile, history ?? [], optionalKey),
    );
  } catch (err) {
    next(err);
  }
}

function registerApiRoutes(apiRouter: Router): void {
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

  apiRouter.get('/locations', handleLocationsRoute);
  apiRouter.post('/plan', handlePlanRoute);
  apiRouter.post('/assistant', handleAssistantRoute);
}

function registerStaticAndErrorHandlers(app: Express): void {
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });
}

/** Constructs the hardened Express application instance. */
export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: SERVER_CONFIG.maxJsonBodyBytes }));

  const apiRouter = express.Router();
  apiRouter.use(createRateLimiter());
  registerApiRoutes(apiRouter);
  app.use('/api', apiRouter);

  registerStaticAndErrorHandlers(app);
  return app;
}
