import {
  ItineraryPlan,
  LocalOffer,
  OfferEvaluation,
  PartyProfile,
  PeshawarZone,
  PlannedStop,
  Venue,
  VenueCategory,
  WalkingDemand,
  WeatherSnapshot,
} from '../../shared/types.js';
import { PESHAWAR_VENUES } from '../data/venues.js';
import { PESHAWAR_OFFERS } from '../data/offers.js';
import { computeTravelLeg } from '../data/travel.js';

export function parseTimeToMins(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function formatMinsToTime(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function walkingRank(level: WalkingDemand): number {
  if (level === 'low') return 1;
  if (level === 'moderate') return 2;
  return 3;
}

function wmoCodeToCondition(code: number): { label: string; isRaining: boolean } {
  if (code === 0) return { label: 'Clear sky', isRaining: false };
  if (code <= 3) return { label: 'Partly cloudy', isRaining: false };
  if (code <= 48) return { label: 'Hazy / Foggy', isRaining: false };
  if (code <= 67) return { label: 'Rain showers', isRaining: true };
  if (code <= 77) return { label: 'Winter sleet / snow', isRaining: true };
  if (code <= 82) return { label: 'Heavy rain showers', isRaining: true };
  return { label: 'Thunderstorm & rain', isRaining: true };
}

/**
 * Tool 1: Live Peshawar Weather via Open-Meteo (free, zero API key)
 * Supports explicit midday rain disruption simulation for Category 4 Test Scenario.
 */
export async function toolGetPeshawarWeather(options?: {
  simulateRain?: boolean;
}): Promise<WeatherSnapshot> {
  const nowIso = new Date().toISOString();

  if (options?.simulateRain) {
    return {
      source: 'simulated-disruption',
      location: 'Peshawar, KP (34.0151°N, 71.5249°E)',
      temperatureC: 15,
      condition: 'Heavy rain (Simulated)',
      isRaining: true,
      precipitationMm: 9.4,
      rainProbabilityPct: 92,
      windKmh: 24,
      advisory:
        'Outdoor parks and open courtyards are unsafe/slippery. Switch all remaining stops to indoor rain-safe venues and covered car transport (+35% rain traffic time).',
      fetchedAt: nowIso,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url =
      'https://api.open-meteo.com/v1/forecast?latitude=34.0151&longitude=71.5249&current=temperature_2m,precipitation,weather_code,wind_speed_10m&hourly=precipitation_probability&forecast_days=1&timezone=Asia%2FKarachi';
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const data = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      hourly?: { precipitation_probability?: number[] };
    };

    const current = data.current ?? {};
    const code = Number(current.weather_code ?? 1);
    const parsed = wmoCodeToCondition(code);
    const precip = Number(current.precipitation ?? 0);
    const probs = data.hourly?.precipitation_probability ?? [];
    const maxProb = probs.length > 0 ? Math.max(...probs.slice(0, 12)) : 10;
    const isRaining = parsed.isRaining || precip >= 0.5;

    return {
      source: 'open-meteo-live',
      location: 'Peshawar, KP (34.0151°N, 71.5249°E)',
      temperatureC: Math.round(Number(current.temperature_2m ?? 19)),
      condition: parsed.label,
      isRaining,
      precipitationMm: precip,
      rainProbabilityPct: maxProb,
      windKmh: Math.round(Number(current.wind_speed_10m ?? 9)),
      advisory: isRaining
        ? 'Active rain in Peshawar: prioritize indoor rain-safe venues and covered ride-hailing.'
        : maxProb >= 50
          ? 'Rain possible later today: keep indoor backup venues in Saddar/Hayatabad.'
          : 'Dry conditions in Peshawar: both indoor venues and accessible parks are viable.',
      fetchedAt: nowIso,
    };
  } catch {
    return {
      source: 'fallback-baseline',
      location: 'Peshawar, KP (34.0151°N, 71.5249°E)',
      temperatureC: 18,
      condition: 'Clear winter day (Offline baseline)',
      isRaining: false,
      precipitationMm: 0,
      rainProbabilityPct: 15,
      windKmh: 8,
      advisory: 'Clear baseline conditions assumed; live Open-Meteo endpoint unreachable.',
      fetchedAt: nowIso,
    };
  }
}

export interface SearchVenuesInput {
  zones?: PeshawarZone[];
  categories?: VenueCategory[];
  dayOfWeek?: string;
  openAtTime?: string; // HH:MM
  rainSafeOnly?: boolean;
  maxWalkingDemand?: WalkingDemand;
  kidFriendlyOnly?: boolean;
  wheelchairRequired?: boolean;
  excludeVenueIds?: string[];
  earlyClosures?: Record<string, string>; // venueId -> earlyClosingHHMM
}

/**
 * Tool 2: Query local Peshawar venues with real constraints (hours, mobility, kids, rain).
 */
export function toolSearchLocalVenues(input: SearchVenuesInput): {
  matchedCount: number;
  rejectedCount: number;
  venues: Venue[];
  rejectedSamples: { venueId: string; name: string; reason: string }[];
} {
  const excluded = new Set(input.excludeVenueIds ?? []);
  const maxRank = input.maxWalkingDemand ? walkingRank(input.maxWalkingDemand) : 3;
  const checkMins = input.openAtTime ? parseTimeToMins(input.openAtTime) : null;

  const matched: Venue[] = [];
  const rejectedSamples: { venueId: string; name: string; reason: string }[] = [];

  for (const v of PESHAWAR_VENUES) {
    if (excluded.has(v.id)) {
      rejectedSamples.push({ venueId: v.id, name: v.name, reason: 'Excluded (already visited or unavailable).' });
      continue;
    }
    if (input.zones && input.zones.length > 0 && !input.zones.includes(v.zone)) {
      continue;
    }
    if (input.categories && input.categories.length > 0 && !input.categories.includes(v.category)) {
      continue;
    }
    if (input.dayOfWeek && v.closedDays.includes(input.dayOfWeek)) {
      rejectedSamples.push({ venueId: v.id, name: v.name, reason: `Closed on ${input.dayOfWeek}.` });
      continue;
    }
    if (input.rainSafeOnly && !v.rainSafe) {
      rejectedSamples.push({ venueId: v.id, name: v.name, reason: 'Outdoor venue — not safe during rain.' });
      continue;
    }
    if (walkingRank(v.walkingDemand) > maxRank) {
      rejectedSamples.push({
        venueId: v.id,
        name: v.name,
        reason: `Walking demand "${v.walkingDemand}" exceeds mobility limit "${input.maxWalkingDemand}".`,
      });
      continue;
    }
    if (input.kidFriendlyOnly && !v.kidFriendly) {
      rejectedSamples.push({ venueId: v.id, name: v.name, reason: 'Not suitable for young children.' });
      continue;
    }
    if (input.wheelchairRequired && !v.wheelchairAccessible) {
      rejectedSamples.push({ venueId: v.id, name: v.name, reason: 'Not wheelchair/elder-ramp accessible.' });
      continue;
    }

    const effectiveClose = input.earlyClosures?.[v.id] ?? v.closingHour;
    if (checkMins !== null) {
      const openMins = parseTimeToMins(v.openingHour);
      const closeMins = parseTimeToMins(effectiveClose);
      if (checkMins < openMins || checkMins + 45 > closeMins) {
        rejectedSamples.push({
          venueId: v.id,
          name: v.name,
          reason: `Closed or closing too soon at ${input.openAtTime} (hours ${v.openingHour}–${effectiveClose}).`,
        });
        continue;
      }
    }

    matched.push({
      ...v,
      closingHour: effectiveClose,
    });
  }

  return {
    matchedCount: matched.length,
    rejectedCount: rejectedSamples.length,
    venues: matched,
    rejectedSamples: rejectedSamples.slice(0, 8),
  };
}

export function estimateVenueGrossCost(venue: Venue, party: PartyProfile): number {
  const adultCount = Math.max(1, party.adults + party.seniorsWithLimitedWalking);
  const childCount = Math.max(0, party.children);
  return adultCount * venue.avgCostPerAdultPkr + childCount * venue.avgCostPerChildPkr;
}

export function evaluateSingleOffer(
  offer: LocalOffer,
  params: {
    dayOfWeek: string;
    dateIso: string;
    arrivalTime: string;
    grossSpendPkr: number;
  }
): OfferEvaluation {
  if (params.dateIso > offer.expiresOn) {
    return {
      offerId: offer.id,
      venueId: offer.venueId,
      title: offer.title,
      eligible: false,
      savingsPkr: 0,
      reason: `Expired on ${offer.expiresOn} (planned date is ${params.dateIso}).`,
    };
  }
  if (!offer.validDays.includes(params.dayOfWeek)) {
    return {
      offerId: offer.id,
      venueId: offer.venueId,
      title: offer.title,
      eligible: false,
      savingsPkr: 0,
      reason: `Only valid on ${offer.validDays.join(', ')} (not ${params.dayOfWeek}).`,
    };
  }
  if (offer.validTimeWindow) {
    const arr = parseTimeToMins(params.arrivalTime);
    const start = parseTimeToMins(offer.validTimeWindow.start);
    const end = parseTimeToMins(offer.validTimeWindow.end);
    if (arr < start || arr > end) {
      return {
        offerId: offer.id,
        venueId: offer.venueId,
        title: offer.title,
        eligible: false,
        savingsPkr: 0,
        reason: `Arrival ${params.arrivalTime} is outside offer window ${offer.validTimeWindow.start}–${offer.validTimeWindow.end}.`,
      };
    }
  }
  if (params.grossSpendPkr < offer.minSpendPkr) {
    return {
      offerId: offer.id,
      venueId: offer.venueId,
      title: offer.title,
      eligible: false,
      savingsPkr: 0,
      reason: `Estimated spend Rs ${params.grossSpendPkr} is below minimum Rs ${offer.minSpendPkr}.`,
    };
  }

  let rawSavings = 0;
  if (offer.type === 'percent_off' && offer.discountPercent) {
    rawSavings = Math.round((params.grossSpendPkr * offer.discountPercent) / 100);
  } else if (offer.type === 'flat_off' && offer.flatDiscountPkr) {
    rawSavings = offer.flatDiscountPkr;
  } else if (offer.type === 'bogo_main' && offer.bogoValuePkr) {
    rawSavings = offer.bogoValuePkr;
  }

  const capped = Math.min(rawSavings, offer.maxDiscountPkr, params.grossSpendPkr);
  return {
    offerId: offer.id,
    venueId: offer.venueId,
    title: offer.title,
    eligible: capped > 0,
    savingsPkr: capped,
    reason: `Valid on ${params.dayOfWeek} (expires ${offer.expiresOn}). Saves Rs ${capped}. ${offer.exclusions[0] ?? ''}`.trim(),
  };
}

/**
 * Tool 3: Check Bogo Liv-style local offers for one or more venues and return
 * exact eligible savings AND rejected offers with reasons.
 */
export function toolCheckLocalOffers(input: {
  venueIds: string[];
  dayOfWeek: string;
  dateIso: string;
  arrivalTime?: string;
  party: PartyProfile;
}): {
  evaluations: OfferEvaluation[];
  eligibleCount: number;
  rejectedCount: number;
} {
  const venueMap = new Map(PESHAWAR_VENUES.map((v) => [v.id, v]));
  const evaluations: OfferEvaluation[] = [];

  for (const vid of input.venueIds) {
    const venue = venueMap.get(vid);
    if (!venue) continue;
    const gross = estimateVenueGrossCost(venue, input.party);
    const offers = PESHAWAR_OFFERS.filter((o) => o.venueId === vid);
    for (const offer of offers) {
      evaluations.push(
        evaluateSingleOffer(offer, {
          dayOfWeek: input.dayOfWeek,
          dateIso: input.dateIso,
          arrivalTime: input.arrivalTime ?? '12:00',
          grossSpendPkr: gross,
        })
      );
    }
  }

  return {
    evaluations,
    eligibleCount: evaluations.filter((e) => e.eligible).length,
    rejectedCount: evaluations.filter((e) => !e.eligible).length,
  };
}

/**
 * Tool 4: Calculate travel legs across Peshawar zones with rain & mobility adjustments.
 */
export function toolCalculateRouteTravel(input: {
  startZone: PeshawarZone;
  stopVenueIds: string[];
  isRaining: boolean;
  hasElderOrNeedsCovered: boolean;
}) {
  const venueMap = new Map(PESHAWAR_VENUES.map((v) => [v.id, v]));
  let currentZone = input.startZone;
  const legs = [];
  let totalTravelMins = 0;
  let totalTransportPkr = 0;

  for (const vid of input.stopVenueIds) {
    const venue = venueMap.get(vid);
    if (!venue) continue;
    const leg = computeTravelLeg(currentZone, venue.zone, {
      isRaining: input.isRaining,
      needsCoveredOrAccessible: input.hasElderOrNeedsCovered,
    });
    legs.push({ toVenueId: vid, toVenueName: venue.name, leg });
    totalTravelMins += leg.durationMins;
    totalTransportPkr += leg.costPkr;
    currentZone = venue.zone;
  }

  return {
    legs,
    totalTravelMins,
    totalTransportPkr,
  };
}

export interface CandidateStopSpec {
  venueId: string;
  arrivalTime?: string; // optional; auto-scheduled sequentially if omitted
  durationMins?: number;
  whyChosen: string;
  status?: PlannedStop['status'];
  lockedStop?: PlannedStop; // preserves already-completed stop verbatim during replanning
}

/**
 * Tool 5: Deterministic Itinerary Builder & Strict Validator.
 * Builds exact arrival/departure times, verifies opening hours, early closures,
 * travel buffers, Bogo offer eligibility, mobility limits, rain safety, and total PKR budget.
 */
export function toolBuildAndValidateItinerary(input: {
  planId: 'planA' | 'planB' | 'replanned';
  label: string;
  theme: string;
  summary: string;
  startZone: PeshawarZone;
  startTime: string;
  endTime: string;
  dayOfWeek: string;
  dateIso: string;
  budgetPkr: number;
  party: PartyProfile;
  isRaining: boolean;
  preferCoveredTransport?: boolean;
  earlyClosures?: Record<string, string>;
  stops: CandidateStopSpec[];
}): ItineraryPlan {
  const venueMap = new Map(PESHAWAR_VENUES.map((v) => [v.id, v]));
  const issues: string[] = [];

  if (input.stops.length < 4) {
    issues.push(`Plan has only ${input.stops.length} stops; Category 4 requires at least 4 timed stops.`);
  }

  const seenVenues = new Set<string>();
  const builtStops: PlannedStop[] = [];
  let currentZone = input.startZone;
  let cursorMins = parseTimeToMins(input.startTime);
  const dayEndMins = parseTimeToMins(input.endTime);

  let totalGrossPkr = 0;
  let totalOfferSavingsPkr = 0;
  let totalTransportPkr = 0;
  let totalTravelMins = 0;
  let maxWalking: WalkingDemand = 'low';
  let allStopsRainSafe = true;

  const hasMobilityLimit = input.party.seniorsWithLimitedWalking > 0;
  const needsCovered = hasMobilityLimit || Boolean(input.preferCoveredTransport) || input.isRaining;

  for (let i = 0; i < input.stops.length; i++) {
    const spec = input.stops[i];

    // If this stop was already completed prior to midday disruption, keep it locked!
    if (spec.lockedStop) {
      const locked = { ...spec.lockedStop, stopNumber: i + 1, status: 'completed' as const };
      builtStops.push(locked);
      seenVenues.add(locked.venueId);
      currentZone = locked.zone;
      cursorMins = parseTimeToMins(locked.departureTime);
      totalGrossPkr += locked.grossCostPkr;
      totalOfferSavingsPkr += locked.offerApplied?.savingsPkr ?? 0;
      totalTransportPkr += locked.travelFromPrevious?.costPkr ?? 0;
      totalTravelMins += locked.travelFromPrevious?.durationMins ?? 0;
      if (walkingRank(locked.walkingDemand) > walkingRank(maxWalking)) {
        maxWalking = locked.walkingDemand;
      }
      continue;
    }

    const venue = venueMap.get(spec.venueId);
    if (!venue) {
      issues.push(`Unknown venueId "${spec.venueId}" at stop ${i + 1}.`);
      continue;
    }
    if (seenVenues.has(venue.id)) {
      issues.push(`Duplicate venue "${venue.name}" appears more than once.`);
    }
    seenVenues.add(venue.id);

    const leg = computeTravelLeg(currentZone, venue.zone, {
      isRaining: input.isRaining,
      needsCoveredOrAccessible: needsCovered,
    });

    const earliestArrival = cursorMins + leg.durationMins;
    const requestedArrival = spec.arrivalTime ? parseTimeToMins(spec.arrivalTime) : earliestArrival;
    const openMins = parseTimeToMins(venue.openingHour);
    const effectiveClosing = input.earlyClosures?.[venue.id] ?? venue.closingHour;
    const closeMins = parseTimeToMins(effectiveClosing);

    const arrivalMins = Math.max(earliestArrival, requestedArrival, openMins);
    const stayMins = Math.max(40, spec.durationMins ?? venue.recommendedDurationMins);
    const departureMins = arrivalMins + stayMins;

    if (venue.closedDays.includes(input.dayOfWeek)) {
      issues.push(`Stop ${i + 1} (${venue.name}) is closed on ${input.dayOfWeek}.`);
    }
    if (departureMins > closeMins) {
      issues.push(
        `Stop ${i + 1} (${venue.name}) departs at ${formatMinsToTime(departureMins)} after closing time ${effectiveClosing}.`
      );
    }
    if (departureMins > dayEndMins + 30) {
      issues.push(
        `Stop ${i + 1} (${venue.name}) finishes at ${formatMinsToTime(departureMins)}, past requested end time ${input.endTime}.`
      );
    }
    if (input.isRaining && !venue.rainSafe) {
      allStopsRainSafe = false;
      issues.push(`Stop ${i + 1} (${venue.name}) is outdoor and unsafe in rain.`);
    }
    if (hasMobilityLimit && venue.walkingDemand === 'high') {
      issues.push(`Stop ${i + 1} (${venue.name}) requires high walking — unsuitable for elder with limited walking.`);
    }
    if (input.party.children > 0 && !venue.kidFriendly) {
      issues.push(`Stop ${i + 1} (${venue.name}) is not child-friendly.`);
    }

    const grossCostPkr = estimateVenueGrossCost(venue, input.party);
    const venueOffers = PESHAWAR_OFFERS.filter((o) => o.venueId === venue.id);
    const evaluated = venueOffers.map((o) =>
      evaluateSingleOffer(o, {
        dayOfWeek: input.dayOfWeek,
        dateIso: input.dateIso,
        arrivalTime: formatMinsToTime(arrivalMins),
        grossSpendPkr: grossCostPkr,
      })
    );
    const eligibleOffers = evaluated.filter((e) => e.eligible).sort((a, b) => b.savingsPkr - a.savingsPkr);
    const offerApplied = eligibleOffers[0] ?? null;
    const rejectedOffers = evaluated.filter((e) => !e.eligible);
    const netCostPkr = Math.max(0, grossCostPkr - (offerApplied?.savingsPkr ?? 0));

    builtStops.push({
      stopNumber: i + 1,
      venueId: venue.id,
      venueName: venue.name,
      venueNameLocal: venue.nameUr,
      zone: venue.zone,
      lat: venue.lat,
      lng: venue.lng,
      category: venue.category,
      indoor: venue.indoor,
      rainSafe: venue.rainSafe,
      walkingDemand: venue.walkingDemand,
      arrivalTime: formatMinsToTime(arrivalMins),
      departureTime: formatMinsToTime(departureMins),
      openingHour: venue.openingHour,
      closingHour: effectiveClosing,
      grossCostPkr,
      offerApplied,
      rejectedOffers,
      netCostPkr,
      travelFromPrevious: leg,
      whyChosen: spec.whyChosen,
      status: spec.status ?? 'planned',
    });

    totalGrossPkr += grossCostPkr;
    totalOfferSavingsPkr += offerApplied?.savingsPkr ?? 0;
    totalTransportPkr += leg.costPkr;
    totalTravelMins += leg.durationMins;
    if (walkingRank(venue.walkingDemand) > walkingRank(maxWalking)) {
      maxWalking = venue.walkingDemand;
    }
    if (!venue.rainSafe) {
      allStopsRainSafe = false;
    }

    currentZone = venue.zone;
    cursorMins = departureMins;
  }

  const totalNetCostPkr = totalGrossPkr - totalOfferSavingsPkr + totalTransportPkr;
  const budgetRemainingPkr = input.budgetPkr - totalNetCostPkr;
  const withinBudget = totalNetCostPkr <= input.budgetPkr;
  if (!withinBudget) {
    issues.push(`Total cost Rs ${totalNetCostPkr} exceeds budget Rs ${input.budgetPkr} by Rs ${Math.abs(budgetRemainingPkr)}.`);
  }

  return {
    id: input.planId,
    label: input.label,
    theme: input.theme,
    summary: input.summary,
    stops: builtStops,
    totalGrossPkr,
    totalOfferSavingsPkr,
    totalTransportPkr,
    totalNetCostPkr,
    budgetRemainingPkr,
    withinBudget,
    totalTravelMins,
    maxWalkingDemand: maxWalking,
    allStopsRainSafe,
    validationIssues: issues,
    validationPassed: issues.length === 0,
  };
}
