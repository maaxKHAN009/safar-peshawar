import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { PESHAWAR_VENUES } from './data/venues.js';
import { PESHAWAR_OFFERS } from './data/offers.js';
import { getAllZones } from './data/travel.js';
import { toolGetPeshawarWeather } from './agent/tools.js';
import { runPlanAgent, runReplanAgent } from './agent/plannerAgent.js';
import { PlanRequest, ReplanRequest } from '../shared/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

const ZoneEnum = z.enum([
  'University Town',
  'Hayatabad',
  'Saddar',
  'Qissa Khwani & Old City',
  'Warsak Road',
  'Ring Road & GT Road',
]);

const PlanRequestSchema = z.object({
  prompt: z.string().min(3).max(800),
  language: z.enum(['en', 'ur', 'ps']).default('en'),
  budgetPkr: z.number().int().min(1500).max(200000),
  dayOfWeek: z.string().min(3).max(15),
  dateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  startZone: ZoneEnum,
  party: z.object({
    adults: z.number().int().min(1).max(20),
    children: z.number().int().min(0).max(20),
    seniorsWithLimitedWalking: z.number().int().min(0).max(10),
    dietaryPreferences: z.array(z.string()).default([]),
  }),
  preferCoveredTransport: z.boolean().optional(),
  simulateRain: z.boolean().optional(),
});

const ReplanRequestSchema = z.object({
  originalRequest: PlanRequestSchema,
  approvedPlan: z.any(),
  disruption: z.object({
    currentTime: z.string().regex(/^\d{2}:\d{2}$/),
    completedStopCount: z.number().int().min(1).max(10),
    rainStarted: z.boolean(),
    earlyClosureVenueId: z.string().optional(),
    earlyClosureTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    budgetAdjustmentPkr: z.number().int().min(-50000).max(50000).optional(),
    customNote: z.string().max(400).optional(),
  }),
});

app.get('/api/health', (_req, res) => {
  const projectConfigured = Boolean(process.env.GOOGLE_CLOUD_PROJECT?.trim());
  res.json({
    status: 'ok',
    service: 'safar-peshawar',
    category: 'Category 4: AI Agents for Local Experiences',
    aiMode: projectConfigured ? 'vertex-ai' : process.env.ALLOW_LOCAL_FALLBACK === 'true' ? 'local-fallback' : 'unconfigured',
    location: process.env.GOOGLE_CLOUD_LOCATION || 'global',
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    venuesCount: PESHAWAR_VENUES.length,
    offersCount: PESHAWAR_OFFERS.length,
  });
});

app.get('/api/data', (_req, res) => {
  res.json({
    zones: getAllZones(),
    venues: PESHAWAR_VENUES,
    offers: PESHAWAR_OFFERS,
  });
});

app.get('/api/weather', async (req, res) => {
  const simulateRain = req.query.simulateRain === 'true';
  const weather = await toolGetPeshawarWeather({ simulateRain });
  res.json(weather);
});

app.post('/api/plan', async (req, res) => {
  const parsed = PlanRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid plan request parameters.',
      details: parsed.error.flatten(),
    });
    return;
  }

  try {
    const result = await runPlanAgent(parsed.data as PlanRequest);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected agent error.';
    console.error('[api/plan] error:', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/replan', async (req, res) => {
  const parsed = ReplanRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid replan request parameters.',
      details: parsed.error.flatten(),
    });
    return;
  }

  try {
    const result = await runReplanAgent(parsed.data as ReplanRequest);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected replan error.';
    console.error('[api/replan] error:', message);
    res.status(500).json({ error: message });
  }
});

// Serve built Vite SPA in production (Cloud Run single-container deployment)
const clientDistDir = path.resolve(__dirname, '../../dist-client');
const devClientDistDir = path.resolve(__dirname, '../dist-client');
const staticDir = fs.existsSync(clientDistDir) ? clientDistDir : devClientDistDir;

if (fs.existsSync(staticDir)) {
  app.use(express.static(staticDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(staticDir, 'index.html'));
  });
}

const port = Number(process.env.PORT || 8080);
app.listen(port, '0.0.0.0', () => {
  console.log(`Safar Peshawar listening on http://0.0.0.0:${port}`);
});
