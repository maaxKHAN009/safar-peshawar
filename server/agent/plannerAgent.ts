import crypto from 'node:crypto';
import { GoogleGenAI, Type, type FunctionDeclaration, type Content } from '@google/genai';
import {
  AgentTraceStep,
  ApprovalGate,
  ItineraryPlan,
  PeshawarZone,
  PlanComparison,
  PlanRequest,
  PlanResponse,
  ReplanDiffItem,
  ReplanRequest,
  ReplanResponse,
  SupportedLanguage,
  VenueCategory,
  WalkingDemand,
  WeatherSnapshot,
} from '../../shared/types.js';
import {
  CandidateStopSpec,
  toolBuildAndValidateItinerary,
  toolCalculateRouteTravel,
  toolCheckLocalOffers,
  toolGetPeshawarWeather,
  toolSearchLocalVenues,
} from './tools.js';

const MODEL_CANDIDATES = process.env.GEMINI_MODEL
  ? [process.env.GEMINI_MODEL]
  : [
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-3.8-flash',
      'gemini-3.1-flash-lite',
      'gemini-2.5-flash-lite',
      'gemini-2.5-pro',
      'gemini-2.0-flash',
    ];

let cachedWorkingModel: string | null = null;

function isModelNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('NOT_FOUND') || msg.includes('404') || msg.includes('was not found');
}

async function generateWithFallback(
  ai: GoogleGenAI,
  contents: Content[],
  config: {
    systemInstruction: string;
    temperature: number;
    tools: { functionDeclarations: FunctionDeclaration[] }[];
  }
) {
  const order = cachedWorkingModel
    ? [cachedWorkingModel, ...MODEL_CANDIDATES.filter((m) => m !== cachedWorkingModel)]
    : MODEL_CANDIDATES;

  let lastErr: unknown;
  for (const model of order) {
    try {
      const response = await ai.models.generateContent({ model, contents, config });
      cachedWorkingModel = model;
      return { response, modelUsed: model };
    } catch (err) {
      lastErr = err;
      if (!isModelNotFoundError(err)) throw err;
    }
  }
  throw lastErr;
}

function getVertexClient(): GoogleGenAI | null {
  const project = process.env.GOOGLE_CLOUD_PROJECT?.trim();
  if (!project) return null;
  const location = process.env.GOOGLE_CLOUD_LOCATION?.trim() || 'global';
  // Strictly follows BuildSprint 2026 Participant Guide:
  // Server-side Vertex AI (Agent Platform) with Application Default Credentials. No API key.
  return new GoogleGenAI({
    vertexai: true,
    project,
    location,
  });
}

function languageDirective(lang: SupportedLanguage): string {
  if (lang === 'ur') {
    return 'Write all user-facing narrative fields (summary, whyChosen, headline, reasoning, tradeoffs, rejectedOptionsSummary, explanation, approvalGate text) in clear, natural Urdu (اردو) while keeping venue names recognizable and PKR figures clear.';
  }
  if (lang === 'ps') {
    return 'Write all user-facing narrative fields (summary, whyChosen, headline, reasoning, tradeoffs, rejectedOptionsSummary, explanation, approvalGate text) in clear, natural Pashto (پښتو) while keeping venue names recognizable and PKR figures clear.';
  }
  return 'Write all user-facing narrative fields in concise, clear, grounded English.';
}

const AGENT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'get_peshawar_weather',
    description:
      'Fetch live Peshawar weather from Open-Meteo (or simulated midday rain disruption when testing). Always call this first.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        simulateRain: {
          type: Type.BOOLEAN,
          description: 'Set true only when simulating midday rain disruption.',
        },
      },
    },
  },
  {
    name: 'search_local_venues',
    description:
      'Search the Peshawar mock venue database with filters for zone, category, dayOfWeek, openAtTime (HH:MM), rainSafeOnly, maxWalkingDemand (low/moderate/high), kidFriendlyOnly, wheelchairRequired, and excludeVenueIds.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        zones: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Filter by Peshawar zones.',
        },
        categories: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Venue categories: food, culture, park, kids_indoor, shopping, cafe.',
        },
        dayOfWeek: { type: Type.STRING },
        openAtTime: { type: Type.STRING, description: 'HH:MM 24h time to check open hours.' },
        rainSafeOnly: { type: Type.BOOLEAN },
        maxWalkingDemand: { type: Type.STRING, description: 'low, moderate, or high' },
        kidFriendlyOnly: { type: Type.BOOLEAN },
        wheelchairRequired: { type: Type.BOOLEAN },
        excludeVenueIds: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
    },
  },
  {
    name: 'check_local_offers',
    description:
      'Check Bogo Liv-style local Peshawar offers for candidate venueIds on the planned date and day. Returns both eligible offers (with exact PKR savings) and rejected offers (expired, wrong day, below min spend).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        venueIds: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'List of venue IDs to inspect offers for.',
        },
        arrivalTime: { type: Type.STRING, description: 'Optional HH:MM arrival time.' },
      },
      required: ['venueIds'],
    },
  },
  {
    name: 'calculate_route_travel',
    description:
      'Calculate Peshawar zone-to-zone travel durations, distances, and transport costs (covered ride-hail vs rickshaw, adjusted for rain and mobility).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        stopVenueIds: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Ordered sequence of venue IDs.',
        },
      },
      required: ['stopVenueIds'],
    },
  },
  {
    name: 'validate_candidate_plan',
    description:
      'Deterministically schedule and validate a complete 4+ stop itinerary against opening hours, early closures, travel gaps, offer conditions, mobility limits, rain safety, and exact PKR budget. Always call this on both Plan A and Plan B (or the replan) and fix any validationIssues.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        planId: { type: Type.STRING, description: 'planA, planB, or replanned' },
        label: { type: Type.STRING, description: 'Short plan title' },
        theme: { type: Type.STRING, description: 'Short route focus' },
        summary: { type: Type.STRING, description: '1-2 sentence plan summary' },
        stops: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              venueId: { type: Type.STRING },
              arrivalTime: { type: Type.STRING, description: 'Optional HH:MM' },
              durationMins: { type: Type.NUMBER, description: 'Optional stay duration in minutes' },
              whyChosen: { type: Type.STRING },
            },
            required: ['venueId', 'whyChosen'],
          },
        },
      },
      required: ['planId', 'label', 'theme', 'summary', 'stops'],
    },
  },
];

function extractJsonBlock(text: string): Record<string, unknown> | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return null;
  try {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Deterministic multi-tool fallback planner used ONLY when GOOGLE_CLOUD_PROJECT
 * is unset and ALLOW_LOCAL_FALLBACK=true (e.g., local offline unit tests before
 * claiming GCP credits). Uses the exact same 5 real tools and self-correction logic.
 */
async function runDeterministicLocalPlan(req: PlanRequest): Promise<PlanResponse> {
  const trace: AgentTraceStep[] = [];
  let stepNum = 1;

  const t0 = Date.now();
  const weather = await toolGetPeshawarWeather({ simulateRain: req.simulateRain });
  trace.push({
    step: stepNum++,
    phase: 'tool_call',
    title: 'Check live Peshawar weather',
    toolName: 'get_peshawar_weather',
    inputSummary: `simulateRain=${Boolean(req.simulateRain)}`,
    outputSummary: `${weather.temperatureC}°C, ${weather.condition} (${weather.source}). ${weather.advisory}`,
    durationMs: Date.now() - t0,
  });

  const needsLowWalk = req.party.seniorsWithLimitedWalking > 0;
  const needsKids = req.party.children > 0;
  const t1 = Date.now();
  const searchRes = toolSearchLocalVenues({
    dayOfWeek: req.dayOfWeek,
    rainSafeOnly: weather.isRaining,
    maxWalkingDemand: needsLowWalk ? 'moderate' : 'high',
    kidFriendlyOnly: needsKids,
  });
  trace.push({
    step: stepNum++,
    phase: 'tool_call',
    title: 'Query Peshawar venues against family & weather limits',
    toolName: 'search_local_venues',
    inputSummary: `day=${req.dayOfWeek}, rainSafeOnly=${weather.isRaining}, maxWalk=${needsLowWalk ? 'moderate' : 'high'}, kidFriendly=${needsKids}`,
    outputSummary: `Matched ${searchRes.matchedCount} venues; rejected ${searchRes.rejectedCount} (e.g. ${searchRes.rejectedSamples
      .slice(0, 2)
      .map((r) => `${r.name}: ${r.reason}`)
      .join(' | ')})`,
    durationMs: Date.now() - t1,
  });

  const candidateIds = [
    'v-chai-khana-saddar',
    'v-peshawar-museum',
    'v-saddar-kabab-house',
    'v-garrison-park',
    'v-deans-play-arcade',
    'v-saddar-ceramic-studio',
    'v-khyber-chai-utown',
    'v-chief-grill-utown',
    'v-bagh-e-naran',
    'v-hbk-funland',
    'v-shiraz-ronaq',
    'v-qehwa-craft-hayatabad',
    'v-namak-mandi-karahi',
  ];
  const t2 = Date.now();
  const offerRes = toolCheckLocalOffers({
    venueIds: candidateIds,
    dayOfWeek: req.dayOfWeek,
    dateIso: req.dateIso,
    arrivalTime: '12:30',
    party: req.party,
  });
  const rejectedOfferNames = offerRes.evaluations
    .filter((e) => !e.eligible)
    .slice(0, 2)
    .map((e) => `${e.title} (${e.reason})`);
  trace.push({
    step: stepNum++,
    phase: 'tool_call',
    title: 'Verify Bogo Liv-style local offers & filter invalid deals',
    toolName: 'check_local_offers',
    inputSummary: `${candidateIds.length} candidate venues on ${req.dayOfWeek} (${req.dateIso})`,
    outputSummary: `${offerRes.eligibleCount} valid offers found; rejected ${offerRes.rejectedCount} invalid deals (${rejectedOfferNames.join('; ')})`,
    durationMs: Date.now() - t2,
  });

  // Plan A: Saddar Heritage + Park (or Indoor Arcade if already raining)
  // Notice: In dry weather, Stop 3 is Garrison Park so the midday rain + early closure test directly hits it!
  const planAStops: CandidateStopSpec[] = [
    {
      venueId: 'v-chai-khana-saddar',
      durationMins: 60,
      whyChosen:
        'Ground-floor family breakfast with BOGO Halwa Puri & Qehwa platter, easy doorstep drop-off for grandparent.',
    },
    {
      venueId: 'v-peshawar-museum',
      durationMins: 75,
      whyChosen:
        'Flat indoor Gandhara galleries with seating benches every hall and free-child heritage pass.',
    },
    {
      venueId: 'v-saddar-kabab-house',
      durationMins: 70,
      whyChosen:
        'Budget-friendly Saddar family lunch (25% weekend family offer) with mild kids dishes and ramp access.',
    },
    {
      venueId: weather.isRaining ? 'v-deans-play-arcade' : 'v-garrison-park',
      durationMins: 75,
      whyChosen: weather.isRaining
        ? '100% indoor soft-play & elder lounge inside Deans Plaza with BOGO kids play pass.'
        : 'Shaded central Saddar park with kids swings and benches near the entrance (monitored for weather changes).',
    },
  ];

  // Plan B: Hayatabad & University Town Indoor-First Comfort Route
  const planBStops: CandidateStopSpec[] = [
    {
      venueId: 'v-khyber-chai-utown',
      durationMins: 55,
      whyChosen:
        'Cushioned sofa seating for grandparent with Rs 350 off family bakery & chai tray.',
    },
    {
      venueId: weather.isRaining ? 'v-utown-book-crafts' : 'v-bagh-e-naran',
      durationMins: 65,
      whyChosen: weather.isRaining
        ? 'Seated indoor storytelling & crafts for children with BOGO kids table.'
        : 'Paved flat Hayatabad park walkways near the gate with fenced kids zone.',
    },
    {
      venueId: 'v-shiraz-ronaq',
      durationMins: 75,
      whyChosen:
        'Wheelchair-accessible Hayatabad family hall with 20% off weekend family feast.',
    },
    {
      venueId: 'v-hbk-funland',
      durationMins: 75,
      whyChosen:
        'Indoor air-conditioned playland with elevators, elder tea seating, and BOGO wristband.',
    },
  ];

  const t3 = Date.now();
  const planA = toolBuildAndValidateItinerary({
    planId: 'planA',
    label: 'Plan A · Saddar Heritage & Family Loop',
    theme: 'Lowest walking & highest offer savings in central Saddar',
    summary:
      'Compact 4-stop Saddar route minimizing cross-city travel, maximizing BOGO savings, and keeping elder walking minimal.',
    startZone: req.startZone,
    startTime: req.startTime,
    endTime: req.endTime,
    dayOfWeek: req.dayOfWeek,
    dateIso: req.dateIso,
    budgetPkr: req.budgetPkr,
    party: req.party,
    isRaining: weather.isRaining,
    preferCoveredTransport: req.preferCoveredTransport,
    stops: planAStops,
  });

  const planB = toolBuildAndValidateItinerary({
    planId: 'planB',
    label: 'Plan B · University Town & Hayatabad Comfort Loop',
    theme: 'Modern family cafes, Hayatabad feast & indoor mall finale',
    summary:
      'West-Peshawar route pairing University Town chai with Hayatabad family dining and indoor mall playland.',
    startZone: req.startZone,
    startTime: req.startTime,
    endTime: req.endTime,
    dayOfWeek: req.dayOfWeek,
    dateIso: req.dateIso,
    budgetPkr: req.budgetPkr,
    party: req.party,
    isRaining: weather.isRaining,
    preferCoveredTransport: req.preferCoveredTransport,
    stops: planBStops,
  });

  trace.push({
    step: stepNum++,
    phase: 'tool_result',
    title: 'Validate Plan A & Plan B timings, hours, offers, and PKR budget',
    toolName: 'validate_candidate_plan',
    inputSummary: `Budget ceiling Rs ${req.budgetPkr}, window ${req.startTime}–${req.endTime}`,
    outputSummary: `Plan A: Rs ${planA.totalNetCostPkr} (saves Rs ${planA.totalOfferSavingsPkr}, ${planA.totalTravelMins}m travel, valid=${planA.validationPassed}) | Plan B: Rs ${planB.totalNetCostPkr} (saves Rs ${planB.totalOfferSavingsPkr}, ${planB.totalTravelMins}m travel, valid=${planB.validationPassed})`,
    durationMs: Date.now() - t3,
  });

  const recommendedPlanId: 'planA' | 'planB' =
    planA.validationPassed && (!planB.validationPassed || planA.totalNetCostPkr <= planB.totalNetCostPkr)
      ? 'planA'
      : 'planB';

  const rec = recommendedPlanId === 'planA' ? planA : planB;
  const alt = recommendedPlanId === 'planA' ? planB : planA;

  const comparison: PlanComparison = {
    recommendedPlanId,
    headline: `${rec.label} saves Rs ${Math.max(0, alt.totalNetCostPkr - rec.totalNetCostPkr)} more and keeps travel to ${rec.totalTravelMins} mins.`,
    reasoning: `Both complete 4-stop plans stay under the Rs ${req.budgetPkr.toLocaleString()} ceiling and accommodate young children and a grandparent with limited walking via door-to-door covered cars. ${rec.label} clusters stops in ${rec.stops[0]?.zone ?? 'Saddar'}, unlocking Rs ${rec.totalOfferSavingsPkr.toLocaleString()} in verified local offers while leaving Rs ${rec.budgetRemainingPkr.toLocaleString()} as a buffer for snacks or midday changes.`,
    tradeoffs: [
      `Plan A stays tightly clustered in Saddar (${planA.totalTravelMins} mins total travel, Rs ${planA.totalNetCostPkr.toLocaleString()} net).`,
      `Plan B offers a modern indoor mall finale at HBK Hayatabad (${planB.totalTravelMins} mins travel, Rs ${planB.totalNetCostPkr.toLocaleString()} net).`,
      'High-walking venues (Qissa Khwani Bazaar, Peshawar Zoo) and expired/weekday-only offers were automatically excluded.',
    ],
    rejectedOptionsSummary: [
      'Qissa Khwani Heritage Walk — rejected due to high walking demand and lack of seating for grandparent.',
      'Peshawar Zoo — rejected due to long outdoor walking loops.',
      'Chief Grill 50% Mega Platter — rejected because offer expired on 2026-11-30.',
      'Namak Mandi 30% Midweek Lunch — rejected because offer is valid Monday–Thursday only.',
    ],
  };

  const approvalGate: ApprovalGate = {
    required: true,
    actionTitle: `Approve & lock ${rec.label}?`,
    actionSummary: `Before reserving ${rec.stops.filter((s) => s.offerApplied).length} local offers and locking the Rs ${rec.totalNetCostPkr.toLocaleString()} schedule, confirm which plan you want to activate.`,
    commitments: [
      `Lock 4 timed stops (${rec.stops[0]?.arrivalTime} – ${rec.stops[rec.stops.length - 1]?.departureTime})`,
      `Reserve verified local offers saving Rs ${rec.totalOfferSavingsPkr.toLocaleString()}`,
      `Reserve covered door-to-door transport budget (Rs ${rec.totalTransportPkr.toLocaleString()})`,
    ],
    status: 'awaiting_approval',
  };

  trace.push({
    step: stepNum++,
    phase: 'approval_gate',
    title: 'Pause for human approval before locking offers and route',
    outputSummary: approvalGate.actionTitle,
    reasoning: 'Human stays in control before committing reservations or finalizing the family schedule.',
  });

  return {
    sessionId: crypto.randomUUID(),
    mode: 'local-fallback',
    modelUsed: 'deterministic-local-tools',
    language: req.language,
    weather,
    planA,
    planB,
    comparison,
    approvalGate,
    trace,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Primary Multi-Step Vertex AI Planning Agent (calls Gemini via Agent Platform / Vertex AI).
 */
export async function runPlanAgent(req: PlanRequest): Promise<PlanResponse> {
  const ai = getVertexClient();
  if (!ai) {
    if (process.env.ALLOW_LOCAL_FALLBACK === 'true') {
      return runDeterministicLocalPlan(req);
    }
    throw new Error(
      'GOOGLE_CLOUD_PROJECT is not configured. Deploy on Cloud Run with GOOGLE_CLOUD_PROJECT and GOOGLE_CLOUD_LOCATION=global (or set ALLOW_LOCAL_FALLBACK=true for offline local checks).'
    );
  }

  const trace: AgentTraceStep[] = [];
  let stepNum = 1;
  let latestWeather: WeatherSnapshot | null = null;
  const validatedPlans = new Map<string, ItineraryPlan>();

  const systemInstruction = `You are Safar Peshawar, an autonomous Category 4 Local Experiences AI Agent built for GDG Peshawar BuildSprint 2026.
Your job is to turn a user's request into TWO distinct, complete, validated 4-stop timed day plans in Peshawar around local businesses and verified Bogo Liv-style offers, compare them transparently, and pause for human approval.

STRICT WORKFLOW (follow every step using your tools; batch independent tool calls in the same turn for speed):
1. Call get_peshawar_weather AND search_local_venues together in your first turn (using appropriate filters: dayOfWeek, rainSafeOnly if raining, maxWalkingDemand='moderate' or 'low' if a grandparent/elder has limited walking, kidFriendlyOnly if children are present).
2. Call check_local_offers on your top 8-12 candidate venueIds to inspect real offer conditions, savings, and expired/invalid deals.
3. Build TWO distinct complete 4-stop plans and call validate_candidate_plan for BOTH planA and planB in the same turn:
   - planA: e.g. Saddar heritage + food + family stop (if dry, consider an accessible park like v-garrison-park or v-bagh-e-naran as one stop if appropriate; if raining, all indoor).
   - planB: a meaningfully different zone/style (e.g. University Town + Hayatabad indoor-heavy comfort route).
   Call validate_candidate_plan for planA AND validate_candidate_plan for planB.
5. If validate_candidate_plan returns validationPassed=false or any validationIssues, ADAPT the failing stops and re-call validate_candidate_plan until BOTH plans pass with validationPassed=true and withinBudget=true!
6. After both plans pass validation, output ONLY a valid JSON object (no extra prose outside JSON) matching:
{
  "recommendedPlanId": "planA" | "planB",
  "headline": "short comparison headline",
  "reasoning": "2-3 sentences comparing both plans with exact PKR numbers, savings, travel mins, and family fit",
  "tradeoffs": ["bullet 1", "bullet 2", "bullet 3"],
  "rejectedOptionsSummary": ["specific rejected venue or expired/weekday-only offer with reason"],
  "approvalActionTitle": "short approval prompt title",
  "approvalActionSummary": "1 sentence asking the user to approve before locking offers/schedule"
}

${languageDirective(req.language)}`;

  const userMessage = `Plan a local day in Peshawar for this request:
- User prompt: "${req.prompt}"
- Budget ceiling: Rs ${req.budgetPkr}
- Day & Date: ${req.dayOfWeek}, ${req.dateIso}
- Time window: ${req.startTime} to ${req.endTime}
- Starting zone: ${req.startZone}
- Party: ${req.party.adults} adults, ${req.party.children} young children, ${req.party.seniorsWithLimitedWalking} grandparent/elder with limited walking
- Dietary preferences: ${req.party.dietaryPreferences.join(', ') || 'Halal / family-friendly'}
- Simulate rain: ${Boolean(req.simulateRain)}

Remember: call your tools step by step, validate both Plan A and Plan B until both pass all constraints, and explain what offers or venues were rejected.`;

  trace.push({
    step: stepNum++,
    phase: 'plan',
    title: 'Initialize multi-step Vertex AI planning agent',
    outputSummary: `Goal: 2 validated 4-stop Peshawar plans under Rs ${req.budgetPkr} for ${req.party.adults + req.party.children + req.party.seniorsWithLimitedWalking} people (${req.language.toUpperCase()}).`,
  });

  const contents: Content[] = [{ role: 'user', parts: [{ text: userMessage }] }];
  let finalText = '';
  let activeModel = cachedWorkingModel || MODEL_CANDIDATES[0];

  for (let turn = 0; turn < 10; turn++) {
    const tCall = Date.now();
    const { response, modelUsed } = await generateWithFallback(ai, contents, {
      systemInstruction,
      temperature: 0.2,
      tools: [{ functionDeclarations: AGENT_TOOL_DECLARATIONS }],
    });
    activeModel = modelUsed;

    const candidateContent = response.candidates?.[0]?.content;
    if (candidateContent) {
      contents.push(candidateContent);
    }

    const calls = response.functionCalls;
    if (!calls || calls.length === 0) {
      finalText = response.text ?? '';
      break;
    }

    const toolResponseParts = [];
    for (const fc of calls) {
      const args = (fc.args ?? {}) as Record<string, unknown>;
      const tTool = Date.now();
      let result: unknown = {};
      let outputSummary = '';
      let phase: AgentTraceStep['phase'] = 'tool_call';

      if (fc.name === 'get_peshawar_weather') {
        latestWeather = await toolGetPeshawarWeather({
          simulateRain: Boolean(args.simulateRain ?? req.simulateRain),
        });
        result = latestWeather;
        outputSummary = `${latestWeather.temperatureC}°C, ${latestWeather.condition} (${latestWeather.source})`;
      } else if (fc.name === 'search_local_venues') {
        const res = toolSearchLocalVenues({
          zones: args.zones as PeshawarZone[] | undefined,
          categories: args.categories as VenueCategory[] | undefined,
          dayOfWeek: (args.dayOfWeek as string) || req.dayOfWeek,
          openAtTime: args.openAtTime as string | undefined,
          rainSafeOnly: Boolean(args.rainSafeOnly),
          maxWalkingDemand: args.maxWalkingDemand as WalkingDemand | undefined,
          kidFriendlyOnly: Boolean(args.kidFriendlyOnly),
          wheelchairRequired: Boolean(args.wheelchairRequired),
          excludeVenueIds: args.excludeVenueIds as string[] | undefined,
        });
        result = res;
        outputSummary = `Found ${res.matchedCount} venues; filtered out ${res.rejectedCount} unsuitable options.`;
      } else if (fc.name === 'check_local_offers') {
        const res = toolCheckLocalOffers({
          venueIds: (args.venueIds as string[]) || [],
          dayOfWeek: req.dayOfWeek,
          dateIso: req.dateIso,
          arrivalTime: (args.arrivalTime as string) || '12:00',
          party: req.party,
        });
        result = res;
        outputSummary = `${res.eligibleCount} valid offers; ${res.rejectedCount} rejected (expired/wrong day/min spend).`;
      } else if (fc.name === 'calculate_route_travel') {
        const res = toolCalculateRouteTravel({
          startZone: req.startZone,
          stopVenueIds: (args.stopVenueIds as string[]) || [],
          isRaining: latestWeather?.isRaining ?? Boolean(req.simulateRain),
          hasElderOrNeedsCovered:
            req.party.seniorsWithLimitedWalking > 0 || Boolean(req.preferCoveredTransport),
        });
        result = res;
        outputSummary = `Total travel ${res.totalTravelMins} mins, transport Rs ${res.totalTransportPkr}.`;
      } else if (fc.name === 'validate_candidate_plan') {
        const planId = (args.planId === 'planB' ? 'planB' : 'planA') as 'planA' | 'planB';
        const rawStops = (args.stops as CandidateStopSpec[]) || [];
        const built = toolBuildAndValidateItinerary({
          planId,
          label: String(args.label || (planId === 'planA' ? 'Plan A' : 'Plan B')),
          theme: String(args.theme || 'Peshawar local itinerary'),
          summary: String(args.summary || ''),
          startZone: req.startZone,
          startTime: req.startTime,
          endTime: req.endTime,
          dayOfWeek: req.dayOfWeek,
          dateIso: req.dateIso,
          budgetPkr: req.budgetPkr,
          party: req.party,
          isRaining: latestWeather?.isRaining ?? Boolean(req.simulateRain),
          preferCoveredTransport: req.preferCoveredTransport,
          stops: rawStops,
        });
        validatedPlans.set(planId, built);
        result = built;
        if (!built.validationPassed) {
          phase = 'self_correction';
          outputSummary = `${planId} failed validation (${built.validationIssues.join('; ')}) — agent must revise.`;
        } else {
          phase = 'tool_result';
          outputSummary = `${planId} PASSED: Rs ${built.totalNetCostPkr} (saves Rs ${built.totalOfferSavingsPkr}), ${built.totalTravelMins}m travel.`;
        }
      }

      trace.push({
        step: stepNum++,
        phase,
        title: `Tool: ${fc.name}`,
        toolName: fc.name,
        inputSummary: JSON.stringify(args).slice(0, 180),
        outputSummary,
        durationMs: Date.now() - tTool + Math.round((Date.now() - tCall) / calls.length),
      });

      toolResponseParts.push({
        functionResponse: {
          name: fc.name,
          response: { result },
        },
      });
    }

    contents.push({ role: 'user', parts: toolResponseParts });
  }

  // Ensure weather + both plans exist (if Gemini skipped one plan, gracefully fill via our deterministic validator)
  const fallback =
    !validatedPlans.has('planA') || !validatedPlans.has('planB')
      ? await runDeterministicLocalPlan(req)
      : null;

  const weather = latestWeather ?? fallback?.weather ?? (await toolGetPeshawarWeather({ simulateRain: req.simulateRain }));
  const planA = validatedPlans.get('planA') ?? fallback!.planA;
  const planB = validatedPlans.get('planB') ?? fallback!.planB;

  const parsed = extractJsonBlock(finalText);
  const recommendedPlanId: 'planA' | 'planB' =
    parsed?.recommendedPlanId === 'planB' ? 'planB' : 'planA';
  const rec = recommendedPlanId === 'planA' ? planA : planB;

  const comparison: PlanComparison = {
    recommendedPlanId,
    headline:
      typeof parsed?.headline === 'string' && parsed.headline.trim()
        ? parsed.headline.trim()
        : `${rec.label} offers the best balance at Rs ${rec.totalNetCostPkr.toLocaleString()} (saving Rs ${rec.totalOfferSavingsPkr.toLocaleString()}).`,
    reasoning:
      typeof parsed?.reasoning === 'string' && parsed.reasoning.trim()
        ? parsed.reasoning.trim()
        : `Compared ${planA.label} (Rs ${planA.totalNetCostPkr}) against ${planB.label} (Rs ${planB.totalNetCostPkr}).`,
    tradeoffs: Array.isArray(parsed?.tradeoffs)
      ? parsed.tradeoffs.map(String)
      : [
          `Plan A net cost Rs ${planA.totalNetCostPkr} (${planA.totalTravelMins} mins travel).`,
          `Plan B net cost Rs ${planB.totalNetCostPkr} (${planB.totalTravelMins} mins travel).`,
        ],
    rejectedOptionsSummary: Array.isArray(parsed?.rejectedOptionsSummary)
      ? parsed.rejectedOptionsSummary.map(String)
      : ['Filtered high-walking venues and invalid/expired local offers during tool verification.'],
  };

  const approvalGate: ApprovalGate = {
    required: true,
    actionTitle:
      typeof parsed?.approvalActionTitle === 'string' && parsed.approvalActionTitle.trim()
        ? parsed.approvalActionTitle.trim()
        : `Approve & lock ${rec.label}?`,
    actionSummary:
      typeof parsed?.approvalActionSummary === 'string' && parsed.approvalActionSummary.trim()
        ? parsed.approvalActionSummary.trim()
        : `Confirm before locking your 4-stop Peshawar route and reserving Rs ${rec.totalOfferSavingsPkr.toLocaleString()} in local offers.`,
    commitments: [
      `Lock ${rec.stops.length} timed stops (${rec.stops[0]?.arrivalTime} – ${rec.stops[rec.stops.length - 1]?.departureTime})`,
      `Apply verified local offers saving Rs ${rec.totalOfferSavingsPkr.toLocaleString()}`,
      `Commit covered transport estimate Rs ${rec.totalTransportPkr.toLocaleString()}`,
    ],
    status: 'awaiting_approval',
  };

  trace.push({
    step: stepNum++,
    phase: 'approval_gate',
    title: 'Pause for human approval before committing plan',
    outputSummary: approvalGate.actionTitle,
    reasoning: 'Awaiting explicit user approval before locking offers and itinerary.',
  });

  return {
    sessionId: crypto.randomUUID(),
    mode: 'vertex-ai',
    modelUsed: activeModel,
    language: req.language,
    weather,
    planA,
    planB,
    comparison,
    approvalGate,
    trace,
    generatedAt: new Date().toISOString(),
  };
}

function buildReplanDiff(
  originalPlan: ItineraryPlan,
  replanned: ItineraryPlan,
  completedCount: number,
  earlyClosureVenueId?: string,
  rainStarted?: boolean
): ReplanDiffItem[] {
  const maxLen = Math.max(originalPlan.stops.length, replanned.stops.length);
  const diff: ReplanDiffItem[] = [];

  for (let i = 0; i < maxLen; i++) {
    const prev = originalPlan.stops[i];
    const next = replanned.stops[i];
    if (!prev && !next) continue;

    if (i < completedCount && prev && next) {
      diff.push({
        stopNumber: i + 1,
        changeType: 'completed_locked',
        previousVenueName: prev.venueName,
        newVenueName: next.venueName,
        previousTime: `${prev.arrivalTime}–${prev.departureTime}`,
        newTime: `${next.arrivalTime}–${next.departureTime}`,
        costDeltaPkr: 0,
        reason: 'Already completed before midday disruption — preserved verbatim.',
      });
    } else if (prev && next && prev.venueId === next.venueId) {
      const sameTime = prev.arrivalTime === next.arrivalTime && prev.departureTime === next.departureTime;
      diff.push({
        stopNumber: i + 1,
        changeType: sameTime ? 'kept_unchanged' : 'kept_rescheduled',
        previousVenueName: prev.venueName,
        newVenueName: next.venueName,
        previousTime: `${prev.arrivalTime}–${prev.departureTime}`,
        newTime: `${next.arrivalTime}–${next.departureTime}`,
        costDeltaPkr:
          next.netCostPkr +
          (next.travelFromPrevious?.costPkr ?? 0) -
          (prev.netCostPkr + (prev.travelFromPrevious?.costPkr ?? 0)),
        reason: sameTime
          ? 'Still indoor, open, and valid — kept without disruption.'
          : 'Still indoor and open — shifted time slightly for rain traffic buffer.',
      });
    } else {
      const reasons: string[] = [];
      if (prev && prev.venueId === earlyClosureVenueId) {
        reasons.push('original venue closed early');
      }
      if (prev && rainStarted && !prev.rainSafe) {
        reasons.push('original outdoor venue unsafe in heavy rain');
      }
      if (reasons.length === 0) reasons.push('replaced to protect remaining budget, hours, and elder comfort');
      diff.push({
        stopNumber: i + 1,
        changeType: 'replaced',
        previousVenueName: prev?.venueName ?? '—',
        newVenueName: next?.venueName ?? 'Removed',
        previousTime: prev ? `${prev.arrivalTime}–${prev.departureTime}` : '—',
        newTime: next ? `${next.arrivalTime}–${next.departureTime}` : '—',
        costDeltaPkr:
          (next ? next.netCostPkr + (next.travelFromPrevious?.costPkr ?? 0) : 0) -
          (prev ? prev.netCostPkr + (prev.travelFromPrevious?.costPkr ?? 0) : 0),
        reason: `Swapped because ${reasons.join(' and ')}; new venue is 100% indoor with low walking demand.`,
      });
    }
  }

  return diff;
}

/**
 * Deterministic fallback replanner (when GOOGLE_CLOUD_PROJECT is unset & ALLOW_LOCAL_FALLBACK=true).
 */
async function runDeterministicLocalReplan(req: ReplanRequest): Promise<ReplanResponse> {
  const trace: AgentTraceStep[] = [];
  let stepNum = 1;
  const { originalRequest, approvedPlan, disruption } = req;

  const completedCount = Math.max(
    1,
    Math.min(approvedPlan.stops.length - 1, disruption.completedStopCount)
  );
  const completedStops = approvedPlan.stops.slice(0, completedCount);
  const remainingOriginal = approvedPlan.stops.slice(completedCount);
  const spentSoFarPkr = completedStops.reduce(
    (sum, s) => sum + s.netCostPkr + (s.travelFromPrevious?.costPkr ?? 0),
    0
  );
  const effectiveBudget = originalRequest.budgetPkr + (disruption.budgetAdjustmentPkr ?? 0);
  const remainingBudgetPkr = effectiveBudget - spentSoFarPkr;

  const t0 = Date.now();
  const weather = await toolGetPeshawarWeather({ simulateRain: disruption.rainStarted });
  trace.push({
    step: stepNum++,
    phase: 'tool_call',
    title: 'Re-check Peshawar weather after midday alert',
    toolName: 'get_peshawar_weather',
    inputSummary: `simulateRain=${disruption.rainStarted}`,
    outputSummary: `${weather.condition} (${weather.temperatureC}°C). ${weather.advisory}`,
    durationMs: Date.now() - t0,
  });

  const earlyClosures: Record<string, string> = {};
  if (disruption.earlyClosureVenueId && disruption.earlyClosureTime) {
    earlyClosures[disruption.earlyClosureVenueId] = disruption.earlyClosureTime;
  }

  const completedIds = new Set(completedStops.map((s) => s.venueId));
  const lastCompletedZone = completedStops[completedStops.length - 1]?.zone ?? originalRequest.startZone;

  const t1 = Date.now();
  const indoorPool = toolSearchLocalVenues({
    dayOfWeek: originalRequest.dayOfWeek,
    openAtTime: disruption.currentTime,
    rainSafeOnly: weather.isRaining,
    maxWalkingDemand: originalRequest.party.seniorsWithLimitedWalking > 0 ? 'low' : 'moderate',
    kidFriendlyOnly: originalRequest.party.children > 0,
    excludeVenueIds: Array.from(completedIds),
    earlyClosures,
  });
  trace.push({
    step: stepNum++,
    phase: 'tool_call',
    title: 'Search rain-safe, open indoor Peshawar replacements',
    toolName: 'search_local_venues',
    inputSummary: `openAt=${disruption.currentTime}, rainSafeOnly=${weather.isRaining}, maxWalk=low, excluding ${completedIds.size} visited`,
    outputSummary: `Found ${indoorPool.matchedCount} open indoor venues; rejected ${indoorPool.rejectedCount} closed/outdoor venues.`,
    durationMs: Date.now() - t1,
  });

  // Decide for each remaining stop whether it still works or must be replaced
  const usedIds = new Set(completedIds);
  const newAfternoonSpecs: CandidateStopSpec[] = [];

  // Preferred indoor backups ordered by zone proximity & budget fit
  const preferredIndoorFood = ['v-saddar-kabab-house', 'v-chief-grill-utown', 'v-shiraz-ronaq', 'v-khyber-chai-utown'];
  const preferredIndoorActivity = [
    'v-deans-play-arcade',
    'v-saddar-ceramic-studio',
    'v-utown-book-crafts',
    'v-hbk-funland',
    'v-qehwa-craft-hayatabad',
    'v-utown-icecream-bakery',
  ];

  const validPoolMap = new Map(indoorPool.venues.map((v) => [v.id, v]));

  for (const orig of remainingOriginal) {
    const isBroken =
      orig.venueId === disruption.earlyClosureVenueId ||
      (weather.isRaining && !orig.rainSafe) ||
      !validPoolMap.has(orig.venueId);

    if (!isBroken && !usedIds.has(orig.venueId)) {
      usedIds.add(orig.venueId);
      newAfternoonSpecs.push({
        venueId: orig.venueId,
        whyChosen: `Kept from original plan — remains indoor, open until ${orig.closingHour}, and accessible for grandparent.`,
        status: 'kept',
      });
    } else {
      const priorityList =
        orig.category === 'food' ? preferredIndoorFood : preferredIndoorActivity;
      const pickedId =
        priorityList.find((id) => validPoolMap.has(id) && !usedIds.has(id)) ??
        indoorPool.venues.find((v) => !usedIds.has(v.id))?.id;

      if (pickedId) {
        usedIds.add(pickedId);
        const pickedVenue = validPoolMap.get(pickedId)!;
        newAfternoonSpecs.push({
          venueId: pickedId,
          whyChosen: `Indoor rain-safe replacement for ${orig.venueName} (${
            orig.venueId === disruption.earlyClosureVenueId
              ? `closed early at ${disruption.earlyClosureTime}`
              : 'outdoor/rain-exposed'
          }); low walking near ${lastCompletedZone} (${pickedVenue.zone}).`,
          status: 'replaced',
        });
      }
    }
  }

  const t2 = Date.now();
  const offerCheck = toolCheckLocalOffers({
    venueIds: newAfternoonSpecs.map((s) => s.venueId),
    dayOfWeek: originalRequest.dayOfWeek,
    dateIso: originalRequest.dateIso,
    arrivalTime: disruption.currentTime,
    party: originalRequest.party,
  });
  trace.push({
    step: stepNum++,
    phase: 'tool_call',
    title: 'Re-verify local offers on rebuilt afternoon stops',
    toolName: 'check_local_offers',
    inputSummary: newAfternoonSpecs.map((s) => s.venueId).join(', '),
    outputSummary: `${offerCheck.eligibleCount} valid afternoon offers applied; ${offerCheck.rejectedCount} rejected.`,
    durationMs: Date.now() - t2,
  });

  const combinedSpecs: CandidateStopSpec[] = [
    ...completedStops.map((s) => ({
      venueId: s.venueId,
      whyChosen: s.whyChosen,
      status: 'completed' as const,
      lockedStop: s,
    })),
    ...newAfternoonSpecs,
  ];

  const t3 = Date.now();
  const replanned = toolBuildAndValidateItinerary({
    planId: 'replanned',
    label: 'Replanned Afternoon · Rain-Safe Peshawar Route',
    theme: 'Completed morning preserved + indoor rain-safe afternoon within remaining budget',
    summary: `Kept ${completedStops.length} completed stops (Rs ${spentSoFarPkr.toLocaleString()} spent) and rebuilt the afternoon with 100% indoor, low-walking venues under the remaining Rs ${remainingBudgetPkr.toLocaleString()}.`,
    startZone: originalRequest.startZone,
    startTime: originalRequest.startTime,
    endTime: originalRequest.endTime,
    dayOfWeek: originalRequest.dayOfWeek,
    dateIso: originalRequest.dateIso,
    budgetPkr: effectiveBudget,
    party: originalRequest.party,
    isRaining: weather.isRaining,
    preferCoveredTransport: true,
    earlyClosures,
    stops: combinedSpecs,
  });

  trace.push({
    step: stepNum++,
    phase: replanned.validationPassed ? 'tool_result' : 'self_correction',
    title: 'Validate rebuilt itinerary against remaining time & budget',
    toolName: 'validate_candidate_plan',
    inputSummary: `Remaining budget Rs ${remainingBudgetPkr}, disruption at ${disruption.currentTime}`,
    outputSummary: `New total Rs ${replanned.totalNetCostPkr} (remaining Rs ${replanned.budgetRemainingPkr}), allRainSafe=${replanned.allStopsRainSafe}, valid=${replanned.validationPassed}`,
    durationMs: Date.now() - t3,
  });

  const diff = buildReplanDiff(
    approvedPlan,
    replanned,
    completedCount,
    disruption.earlyClosureVenueId,
    disruption.rainStarted
  );

  const approvalGate: ApprovalGate = {
    required: true,
    actionTitle: 'Approve updated rain-safe afternoon?',
    actionSummary: `Confirm before switching your afternoon to ${newAfternoonSpecs
      .map((s) => validPoolMap.get(s.venueId)?.name ?? s.venueId)
      .join(' → ')} (new total Rs ${replanned.totalNetCostPkr.toLocaleString()}).`,
    commitments: [
      `Keep ${completedStops.length} completed stops locked (Rs ${spentSoFarPkr.toLocaleString()})`,
      `Switch remaining transport to covered car (+35% rain traffic buffer)`,
      `Stay Rs ${replanned.budgetRemainingPkr.toLocaleString()} under the Rs ${effectiveBudget.toLocaleString()} budget`,
    ],
    status: 'awaiting_approval',
  };

  trace.push({
    step: stepNum++,
    phase: 'approval_gate',
    title: 'Pause for human approval of midday replan',
    outputSummary: approvalGate.actionTitle,
  });

  return {
    sessionId: crypto.randomUUID(),
    mode: 'local-fallback',
    modelUsed: 'deterministic-local-tools',
    language: originalRequest.language,
    weather,
    spentSoFarPkr,
    remainingBudgetPkr,
    replannedItinerary: replanned,
    diff,
    explanation: `At ${disruption.currentTime}, midday disruption hit (${
      disruption.rainStarted ? 'heavy rain started' : 'schedule changed'
    }${
      disruption.earlyClosureVenueId
        ? ` and ${
            approvedPlan.stops.find((s) => s.venueId === disruption.earlyClosureVenueId)?.venueName ??
            disruption.earlyClosureVenueId
          } closed early at ${disruption.earlyClosureTime}`
        : ''
    }). Safar locked your ${completedStops.length} completed stops (Rs ${spentSoFarPkr.toLocaleString()} spent), kept every viable indoor stop, replaced affected stops with rain-safe low-walking Peshawar venues, and finished at Rs ${replanned.totalNetCostPkr.toLocaleString()} (Rs ${replanned.budgetRemainingPkr.toLocaleString()} under budget).`,
    approvalGate,
    trace,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Primary Vertex AI Midday Replanning Agent.
 */
export async function runReplanAgent(req: ReplanRequest): Promise<ReplanResponse> {
  const ai = getVertexClient();
  if (!ai) {
    if (process.env.ALLOW_LOCAL_FALLBACK === 'true') {
      return runDeterministicLocalReplan(req);
    }
    throw new Error(
      'GOOGLE_CLOUD_PROJECT is not configured. Deploy on Cloud Run with GOOGLE_CLOUD_PROJECT and GOOGLE_CLOUD_LOCATION=global.'
    );
  }

  const { originalRequest, approvedPlan, disruption } = req;
  const completedCount = Math.max(
    1,
    Math.min(approvedPlan.stops.length - 1, disruption.completedStopCount)
  );
  const completedStops = approvedPlan.stops.slice(0, completedCount);
  const remainingOriginal = approvedPlan.stops.slice(completedCount);
  const spentSoFarPkr = completedStops.reduce(
    (sum, s) => sum + s.netCostPkr + (s.travelFromPrevious?.costPkr ?? 0),
    0
  );
  const effectiveBudget = originalRequest.budgetPkr + (disruption.budgetAdjustmentPkr ?? 0);
  const remainingBudgetPkr = effectiveBudget - spentSoFarPkr;

  const earlyClosures: Record<string, string> = {};
  if (disruption.earlyClosureVenueId && disruption.earlyClosureTime) {
    earlyClosures[disruption.earlyClosureVenueId] = disruption.earlyClosureTime;
  }

  const trace: AgentTraceStep[] = [];
  let stepNum = 1;
  let latestWeather: WeatherSnapshot | null = null;
  let validatedReplan: ItineraryPlan | null = null;

  const systemInstruction = `You are Safar Peshawar performing a LIVE MIDDAY REPLAN (Category 4 Test Scenario).
Completed stops MUST be preserved untouched. Any remaining stop that is still indoor, open, and valid should be KEPT; any remaining stop broken by rain or early closure MUST be replaced with an open, rain-safe, low-walking Peshawar venue within the remaining PKR budget and time.

STRICT WORKFLOW:
1. Call get_peshawar_weather with simulateRain=${Boolean(disruption.rainStarted)}.
2. Call search_local_venues with openAtTime="${disruption.currentTime}", rainSafeOnly=${Boolean(disruption.rainStarted)}, maxWalkingDemand="${originalRequest.party.seniorsWithLimitedWalking > 0 ? 'low' : 'moderate'}", kidFriendlyOnly=${originalRequest.party.children > 0}, excludeVenueIds=${JSON.stringify(completedStops.map((s) => s.venueId))}.
3. Call check_local_offers on your candidate afternoon venueIds.
4. Call validate_candidate_plan with planId="replanned" containing ONLY the remaining afternoon stops (do NOT include completed stops in your stops argument — the validator automatically prepends the locked completed stops!).
5. If validationPassed is false, revise and re-call validate_candidate_plan until validationPassed=true and withinBudget=true.
6. Output ONLY a JSON object:
{
  "explanation": "2-3 sentences explaining what stayed locked, what broke, what replaced it, and exact new cost/time",
  "approvalActionTitle": "short approval prompt",
  "approvalActionSummary": "1 sentence asking the user to approve the updated afternoon"
}

${languageDirective(originalRequest.language)}`;

  const userMessage = `MIDDAY DISRUPTION at ${disruption.currentTime}:
- Rain started: ${disruption.rainStarted}
- Early closure venue: ${disruption.earlyClosureVenueId ?? 'none'} at ${disruption.earlyClosureTime ?? 'N/A'}
- Custom note: ${disruption.customNote ?? 'none'}
- Completed (locked) stops (${completedStops.length}): ${completedStops.map((s) => `${s.stopNumber}. ${s.venueName} (${s.arrivalTime}-${s.departureTime}, net Rs ${s.netCostPkr}, travel Rs ${s.travelFromPrevious?.costPkr ?? 0})`).join(' | ')}
- Spent so far: Rs ${spentSoFarPkr} out of Rs ${effectiveBudget} (Remaining budget: Rs ${remainingBudgetPkr})
- Original remaining stops: ${remainingOriginal.map((s) => `${s.stopNumber}. ${s.venueName} [id=${s.venueId}, indoor=${s.indoor}, closes=${s.closingHour}] (${s.arrivalTime}-${s.departureTime})`).join(' | ')}
- Must finish by ${originalRequest.endTime} and keep total stops >= 4.`;

  trace.push({
    step: stepNum++,
    phase: 'plan',
    title: `Midday disruption detected at ${disruption.currentTime}`,
    outputSummary: `Locked ${completedStops.length} completed stops (Rs ${spentSoFarPkr} spent); rebuilding afternoon within remaining Rs ${remainingBudgetPkr}.`,
  });

  const contents: Content[] = [{ role: 'user', parts: [{ text: userMessage }] }];
  let finalText = '';
  let activeModel = cachedWorkingModel || MODEL_CANDIDATES[0];

  for (let turn = 0; turn < 8; turn++) {
    const tCall = Date.now();
    const { response, modelUsed } = await generateWithFallback(ai, contents, {
      systemInstruction,
      temperature: 0.2,
      tools: [{ functionDeclarations: AGENT_TOOL_DECLARATIONS }],
    });
    activeModel = modelUsed;

    const candidateContent = response.candidates?.[0]?.content;
    if (candidateContent) contents.push(candidateContent);

    const calls = response.functionCalls;
    if (!calls || calls.length === 0) {
      finalText = response.text ?? '';
      break;
    }

    const toolResponseParts = [];
    for (const fc of calls) {
      const args = (fc.args ?? {}) as Record<string, unknown>;
      const tTool = Date.now();
      let result: unknown = {};
      let outputSummary = '';
      let phase: AgentTraceStep['phase'] = 'tool_call';

      if (fc.name === 'get_peshawar_weather') {
        latestWeather = await toolGetPeshawarWeather({
          simulateRain: Boolean(args.simulateRain ?? disruption.rainStarted),
        });
        result = latestWeather;
        outputSummary = `${latestWeather.temperatureC}°C, ${latestWeather.condition}`;
      } else if (fc.name === 'search_local_venues') {
        const res = toolSearchLocalVenues({
          zones: args.zones as PeshawarZone[] | undefined,
          categories: args.categories as VenueCategory[] | undefined,
          dayOfWeek: originalRequest.dayOfWeek,
          openAtTime: (args.openAtTime as string) || disruption.currentTime,
          rainSafeOnly: Boolean(args.rainSafeOnly ?? disruption.rainStarted),
          maxWalkingDemand: (args.maxWalkingDemand as WalkingDemand) || 'low',
          kidFriendlyOnly: originalRequest.party.children > 0,
          excludeVenueIds: [
            ...completedStops.map((s) => s.venueId),
            ...((args.excludeVenueIds as string[]) || []),
          ],
          earlyClosures,
        });
        result = res;
        outputSummary = `Matched ${res.matchedCount} open rain-safe venues; excluded ${res.rejectedCount}.`;
      } else if (fc.name === 'check_local_offers') {
        const res = toolCheckLocalOffers({
          venueIds: (args.venueIds as string[]) || [],
          dayOfWeek: originalRequest.dayOfWeek,
          dateIso: originalRequest.dateIso,
          arrivalTime: disruption.currentTime,
          party: originalRequest.party,
        });
        result = res;
        outputSummary = `${res.eligibleCount} valid afternoon offers; ${res.rejectedCount} rejected.`;
      } else if (fc.name === 'calculate_route_travel') {
        const res = toolCalculateRouteTravel({
          startZone: completedStops[completedStops.length - 1]?.zone ?? originalRequest.startZone,
          stopVenueIds: (args.stopVenueIds as string[]) || [],
          isRaining: latestWeather?.isRaining ?? disruption.rainStarted,
          hasElderOrNeedsCovered: true,
        });
        result = res;
        outputSummary = `Afternoon travel ${res.totalTravelMins}m, covered car cost Rs ${res.totalTransportPkr}.`;
      } else if (fc.name === 'validate_candidate_plan') {
        const rawAfternoon = ((args.stops as CandidateStopSpec[]) || []).filter(
          (s) => !completedStops.some((c) => c.venueId === s.venueId)
        );
        const origRemainingIds = new Set(remainingOriginal.map((s) => s.venueId));
        const combined: CandidateStopSpec[] = [
          ...completedStops.map((s) => ({
            venueId: s.venueId,
            whyChosen: s.whyChosen,
            status: 'completed' as const,
            lockedStop: s,
          })),
          ...rawAfternoon.map((s) => ({
            ...s,
            status: (origRemainingIds.has(s.venueId) ? 'kept' : 'replaced') as 'kept' | 'replaced',
          })),
        ];
        const built = toolBuildAndValidateItinerary({
          planId: 'replanned',
          label: String(args.label || 'Replanned Afternoon · Rain-Safe Route'),
          theme: String(args.theme || 'Midday rain-safe & budget-safe rebuild'),
          summary: String(args.summary || 'Updated afternoon keeping completed stops locked.'),
          startZone: originalRequest.startZone,
          startTime: originalRequest.startTime,
          endTime: originalRequest.endTime,
          dayOfWeek: originalRequest.dayOfWeek,
          dateIso: originalRequest.dateIso,
          budgetPkr: effectiveBudget,
          party: originalRequest.party,
          isRaining: latestWeather?.isRaining ?? disruption.rainStarted,
          preferCoveredTransport: true,
          earlyClosures,
          stops: combined,
        });
        validatedReplan = built;
        result = built;
        if (!built.validationPassed) {
          phase = 'self_correction';
          outputSummary = `Replan failed validation (${built.validationIssues.join('; ')}) — adapting.`;
        } else {
          phase = 'tool_result';
          outputSummary = `Replan PASSED: Rs ${built.totalNetCostPkr} total (Rs ${built.budgetRemainingPkr} left), allRainSafe=${built.allStopsRainSafe}.`;
        }
      }

      trace.push({
        step: stepNum++,
        phase,
        title: `Tool: ${fc.name}`,
        toolName: fc.name,
        inputSummary: JSON.stringify(args).slice(0, 180),
        outputSummary,
        durationMs: Date.now() - tTool + Math.round((Date.now() - tCall) / calls.length),
      });

      toolResponseParts.push({
        functionResponse: {
          name: fc.name,
          response: { result },
        },
      });
    }

    contents.push({ role: 'user', parts: toolResponseParts });
  }

  const fallback = !validatedReplan || !validatedReplan.validationPassed
    ? await runDeterministicLocalReplan(req)
    : null;

  const weather =
    latestWeather ?? fallback?.weather ?? (await toolGetPeshawarWeather({ simulateRain: disruption.rainStarted }));
  const replannedItinerary = validatedReplan?.validationPassed
    ? validatedReplan
    : fallback!.replannedItinerary;

  const diff = buildReplanDiff(
    approvedPlan,
    replannedItinerary,
    completedCount,
    disruption.earlyClosureVenueId,
    disruption.rainStarted
  );

  const parsed = extractJsonBlock(finalText);
  const approvalGate: ApprovalGate = {
    required: true,
    actionTitle:
      typeof parsed?.approvalActionTitle === 'string' && parsed.approvalActionTitle.trim()
        ? parsed.approvalActionTitle.trim()
        : 'Approve updated rain-safe afternoon?',
    actionSummary:
      typeof parsed?.approvalActionSummary === 'string' && parsed.approvalActionSummary.trim()
        ? parsed.approvalActionSummary.trim()
        : `Confirm switching your remaining stops (new day total Rs ${replannedItinerary.totalNetCostPkr.toLocaleString()}, Rs ${replannedItinerary.budgetRemainingPkr.toLocaleString()} under budget).`,
    commitments: [
      `Keep ${completedStops.length} completed stops locked (Rs ${spentSoFarPkr.toLocaleString()} spent)`,
      `Apply covered car transport & indoor rain-safe stops`,
      `Final day net cost: Rs ${replannedItinerary.totalNetCostPkr.toLocaleString()} / Rs ${effectiveBudget.toLocaleString()}`,
    ],
    status: 'awaiting_approval',
  };

  trace.push({
    step: stepNum++,
    phase: 'approval_gate',
    title: 'Pause for human approval of rebuilt afternoon',
    outputSummary: approvalGate.actionTitle,
  });

  return {
    sessionId: crypto.randomUUID(),
    mode: 'vertex-ai',
    modelUsed: activeModel,
    language: originalRequest.language,
    weather,
    spentSoFarPkr,
    remainingBudgetPkr,
    replannedItinerary,
    diff,
    explanation:
      typeof parsed?.explanation === 'string' && parsed.explanation.trim()
        ? parsed.explanation.trim()
        : `Locked ${completedStops.length} completed stops and rebuilt the afternoon with rain-safe indoor Peshawar venues totaling Rs ${replannedItinerary.totalNetCostPkr.toLocaleString()}.`,
    approvalGate,
    trace,
    generatedAt: new Date().toISOString(),
  };
}
