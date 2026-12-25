export type SupportedLanguage = 'en' | 'ur' | 'ps';

export type PeshawarZone =
  | 'University Town'
  | 'Hayatabad'
  | 'Saddar'
  | 'Qissa Khwani & Old City'
  | 'Warsak Road'
  | 'Ring Road & GT Road';

export type VenueCategory =
  | 'food'
  | 'culture'
  | 'park'
  | 'kids_indoor'
  | 'shopping'
  | 'cafe';

export type WalkingDemand = 'low' | 'moderate' | 'high';

export interface Venue {
  id: string;
  name: string;
  nameUr: string;
  namePs: string;
  zone: PeshawarZone;
  lat: number;
  lng: number;
  category: VenueCategory;
  indoor: boolean;
  rainSafe: boolean;
  openingHour: string; // HH:MM 24h
  closingHour: string; // HH:MM 24h
  closedDays: string[];
  avgCostPerAdultPkr: number;
  avgCostPerChildPkr: number;
  recommendedDurationMins: number;
  walkingDemand: WalkingDemand;
  wheelchairAccessible: boolean;
  seatingAvailable: boolean;
  kidFriendly: boolean;
  dietaryTags: string[];
  description: string;
  highlights: string[];
}

export type OfferType = 'bogo_main' | 'percent_off' | 'flat_off' | 'family_bundle';

export interface LocalOffer {
  id: string;
  venueId: string;
  title: string;
  type: OfferType;
  discountPercent?: number;
  flatDiscountPkr?: number;
  bogoValuePkr?: number;
  minSpendPkr: number;
  maxDiscountPkr: number;
  validDays: string[];
  validTimeWindow?: { start: string; end: string };
  expiresOn: string; // YYYY-MM-DD
  exclusions: string[];
  terms: string;
}

export interface WeatherSnapshot {
  source: 'open-meteo-live' | 'simulated-disruption' | 'fallback-baseline';
  location: string;
  temperatureC: number;
  condition: string;
  isRaining: boolean;
  precipitationMm: number;
  rainProbabilityPct: number;
  windKmh: number;
  advisory: string;
  fetchedAt: string;
}

export interface PartyProfile {
  adults: number;
  children: number;
  seniorsWithLimitedWalking: number;
  dietaryPreferences: string[];
}

export interface PlanRequest {
  prompt: string;
  language: SupportedLanguage;
  budgetPkr: number;
  dayOfWeek: string;
  dateIso: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  startZone: PeshawarZone;
  party: PartyProfile;
  preferCoveredTransport?: boolean;
  simulateRain?: boolean;
}

export interface OfferEvaluation {
  offerId: string;
  venueId: string;
  title: string;
  eligible: boolean;
  savingsPkr: number;
  reason: string;
}

export interface TravelLeg {
  fromZone: PeshawarZone;
  toZone: PeshawarZone;
  mode: 'Covered Ride-Hail (Careem/InDrive)' | 'Family Rickshaw' | 'Walking (<3 min)';
  durationMins: number;
  distanceKm: number;
  costPkr: number;
  rainAdjusted: boolean;
  accessibilityNote: string;
}

export interface PlannedStop {
  stopNumber: number;
  venueId: string;
  venueName: string;
  venueNameLocal?: string;
  zone: PeshawarZone;
  lat: number;
  lng: number;
  category: VenueCategory;
  indoor: boolean;
  rainSafe: boolean;
  walkingDemand: WalkingDemand;
  arrivalTime: string; // HH:MM
  departureTime: string; // HH:MM
  openingHour: string;
  closingHour: string;
  grossCostPkr: number;
  offerApplied: OfferEvaluation | null;
  rejectedOffers: OfferEvaluation[];
  netCostPkr: number;
  travelFromPrevious: TravelLeg | null;
  whyChosen: string;
  status: 'planned' | 'completed' | 'kept' | 'replaced' | 'added';
}

export interface ItineraryPlan {
  id: 'planA' | 'planB' | 'replanned';
  label: string;
  theme: string;
  summary: string;
  stops: PlannedStop[];
  totalGrossPkr: number;
  totalOfferSavingsPkr: number;
  totalTransportPkr: number;
  totalNetCostPkr: number;
  budgetRemainingPkr: number;
  withinBudget: boolean;
  totalTravelMins: number;
  maxWalkingDemand: WalkingDemand;
  allStopsRainSafe: boolean;
  validationIssues: string[];
  validationPassed: boolean;
}

export interface PlanComparison {
  recommendedPlanId: 'planA' | 'planB';
  headline: string;
  reasoning: string;
  tradeoffs: string[];
  rejectedOptionsSummary: string[];
}

export interface AgentTraceStep {
  step: number;
  phase:
    | 'plan'
    | 'tool_call'
    | 'tool_result'
    | 'self_correction'
    | 'comparison'
    | 'approval_gate';
  title: string;
  toolName?: string;
  inputSummary?: string;
  outputSummary: string;
  reasoning?: string;
  durationMs?: number;
}

export interface ApprovalGate {
  required: boolean;
  actionTitle: string;
  actionSummary: string;
  commitments: string[];
  status: 'awaiting_approval' | 'approved' | 'rejected';
}

export interface PlanResponse {
  sessionId: string;
  mode: 'vertex-ai' | 'local-fallback';
  modelUsed: string;
  language: SupportedLanguage;
  weather: WeatherSnapshot;
  planA: ItineraryPlan;
  planB: ItineraryPlan;
  comparison: PlanComparison;
  approvalGate: ApprovalGate;
  trace: AgentTraceStep[];
  generatedAt: string;
}

export interface DisruptionEvent {
  currentTime: string; // HH:MM
  completedStopCount: number;
  rainStarted: boolean;
  earlyClosureVenueId?: string;
  earlyClosureTime?: string; // HH:MM
  budgetAdjustmentPkr?: number; // e.g., 0 or -500
  customNote?: string;
}

export interface ReplanRequest {
  originalRequest: PlanRequest;
  approvedPlan: ItineraryPlan;
  disruption: DisruptionEvent;
}

export interface ReplanDiffItem {
  stopNumber: number;
  changeType: 'completed_locked' | 'kept_unchanged' | 'kept_rescheduled' | 'replaced';
  previousVenueName: string;
  newVenueName: string;
  previousTime: string;
  newTime: string;
  costDeltaPkr: number;
  reason: string;
}

export interface ReplanResponse {
  sessionId: string;
  mode: 'vertex-ai' | 'local-fallback';
  modelUsed: string;
  language: SupportedLanguage;
  weather: WeatherSnapshot;
  spentSoFarPkr: number;
  remainingBudgetPkr: number;
  replannedItinerary: ItineraryPlan;
  diff: ReplanDiffItem[];
  explanation: string;
  approvalGate: ApprovalGate;
  trace: AgentTraceStep[];
  generatedAt: string;
}
