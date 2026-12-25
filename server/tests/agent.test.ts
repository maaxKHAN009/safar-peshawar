import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toolCheckLocalOffers,
  toolSearchLocalVenues,
  toolBuildAndValidateItinerary,
} from '../agent/tools.js';
import { runPlanAgent, runReplanAgent } from '../agent/plannerAgent.js';
import { PlanRequest } from '../../shared/types.js';

const OFFICIAL_FAMILY_REQUEST: PlanRequest = {
  prompt:
    'Family of five with Rs 8,000 for a Saturday in Peshawar. Two young children and a grandparent who cannot walk far.',
  language: 'en',
  budgetPkr: 8000,
  dayOfWeek: 'Saturday',
  dateIso: '2026-12-26',
  startTime: '09:30',
  endTime: '18:30',
  startZone: 'University Town',
  party: {
    adults: 2,
    children: 2,
    seniorsWithLimitedWalking: 1,
    dietaryPreferences: ['halal', 'mild_for_kids'],
  },
  preferCoveredTransport: true,
  simulateRain: false,
};

test('Tool: rejects expired and weekday-only offers accurately', () => {
  const res = toolCheckLocalOffers({
    venueIds: ['v-chief-grill-utown', 'v-namak-mandi-karahi', 'v-saddar-kabab-house'],
    dayOfWeek: 'Saturday',
    dateIso: '2026-12-26',
    arrivalTime: '13:00',
    party: OFFICIAL_FAMILY_REQUEST.party,
  });

  const expired = res.evaluations.find((e) => e.offerId === 'off-chief-grill-expired');
  assert.ok(expired, 'Expired Chief Grill offer should be evaluated');
  assert.equal(expired.eligible, false);
  assert.match(expired.reason, /Expired/);

  const weekdayOnly = res.evaluations.find((e) => e.offerId === 'off-namak-mandi-weekday-only');
  assert.ok(weekdayOnly, 'Weekday-only Namak Mandi offer should be evaluated');
  assert.equal(weekdayOnly.eligible, false);
  assert.match(weekdayOnly.reason, /Only valid on/);

  const validSaddar = res.evaluations.find((e) => e.offerId === 'off-saddar-kabab-family');
  assert.ok(validSaddar, 'Valid Saddar Kabab offer should be evaluated');
  assert.equal(validSaddar.eligible, true);
  assert.ok(validSaddar.savingsPkr > 0);
});

test('Tool: filters out high-walking and outdoor venues when rain & elder limits apply', () => {
  const res = toolSearchLocalVenues({
    dayOfWeek: 'Saturday',
    openAtTime: '13:00',
    rainSafeOnly: true,
    maxWalkingDemand: 'low',
    kidFriendlyOnly: true,
  });

  assert.ok(res.matchedCount >= 8, 'Should find at least 8 indoor low-walking venues');
  for (const v of res.venues) {
    assert.equal(v.rainSafe, true);
    assert.equal(v.walkingDemand, 'low');
    assert.equal(v.kidFriendly, true);
  }
  assert.equal(
    res.venues.some((v) => v.id === 'v-qissa-khwani-bazaar' || v.id === 'v-garrison-park'),
    false,
    'High-walking and outdoor venues must be excluded'
  );
});

test('Validator: flags budget overrun and early venue closure violations', () => {
  const invalid = toolBuildAndValidateItinerary({
    planId: 'planA',
    label: 'Broken Test',
    theme: 'Test',
    summary: 'Test',
    startZone: 'University Town',
    startTime: '12:00',
    endTime: '18:00',
    dayOfWeek: 'Saturday',
    dateIso: '2026-12-26',
    budgetPkr: 2000, // intentionally too low
    party: OFFICIAL_FAMILY_REQUEST.party,
    isRaining: true,
    earlyClosures: { 'v-peshawar-museum': '12:30' },
    stops: [
      { venueId: 'v-peshawar-museum', whyChosen: 'test' },
      { venueId: 'v-garrison-park', whyChosen: 'test' }, // outdoor in rain!
      { venueId: 'v-habibi-ring-road', whyChosen: 'test' },
    ], // only 3 stops!
  });

  assert.equal(invalid.validationPassed, false);
  assert.equal(invalid.withinBudget, false);
  assert.ok(invalid.validationIssues.some((i) => i.includes('at least 4 timed stops')));
  assert.ok(invalid.validationIssues.some((i) => i.includes('unsafe in rain')));
  assert.ok(invalid.validationIssues.some((i) => i.includes('after closing time 12:30')));
});

test('End-to-End Category 4 Official Scenario: Family of 5 (Rs 8,000) + Midday Rain & Early Closure Replan', async () => {
  process.env.ALLOW_LOCAL_FALLBACK = 'true';
  delete process.env.GOOGLE_CLOUD_PROJECT;

  const initial = await runPlanAgent(OFFICIAL_FAMILY_REQUEST);
  assert.equal(initial.planA.validationPassed, true, `Plan A issues: ${initial.planA.validationIssues.join('; ')}`);
  assert.equal(initial.planB.validationPassed, true, `Plan B issues: ${initial.planB.validationIssues.join('; ')}`);
  assert.ok(initial.planA.stops.length >= 4);
  assert.ok(initial.planB.stops.length >= 4);
  assert.ok(initial.planA.totalNetCostPkr <= 8000);
  assert.ok(initial.planB.totalNetCostPkr <= 8000);
  assert.ok(initial.planA.totalOfferSavingsPkr > 0);
  assert.equal(initial.approvalGate.status, 'awaiting_approval');
  assert.ok(initial.trace.length >= 4);

  // Midday disruption: rain starts at 12:45 AND Stop 3 closes early at 13:00
  const approvedPlan = initial.planA;
  const stop3 = approvedPlan.stops[2];
  const replanned = await runReplanAgent({
    originalRequest: OFFICIAL_FAMILY_REQUEST,
    approvedPlan,
    disruption: {
      currentTime: '12:45',
      completedStopCount: 2,
      rainStarted: true,
      earlyClosureVenueId: stop3.venueId,
      earlyClosureTime: '13:00',
    },
  });

  assert.equal(
    replanned.replannedItinerary.validationPassed,
    true,
    `Replan issues: ${replanned.replannedItinerary.validationIssues.join('; ')}`
  );
  assert.ok(replanned.replannedItinerary.totalNetCostPkr <= 8000);
  assert.equal(replanned.replannedItinerary.stops[0].status, 'completed');
  assert.equal(replanned.replannedItinerary.stops[1].status, 'completed');
  assert.equal(replanned.replannedItinerary.stops[0].venueId, approvedPlan.stops[0].venueId);
  assert.equal(replanned.replannedItinerary.stops[1].venueId, approvedPlan.stops[1].venueId);
  assert.notEqual(
    replanned.replannedItinerary.stops[2].venueId,
    stop3.venueId,
    'Early-closing stop 3 must be replaced'
  );
  assert.equal(
    replanned.replannedItinerary.stops.slice(2).every((s) => s.rainSafe),
    true,
    'All rebuilt afternoon stops must be rain-safe'
  );
  assert.ok(replanned.diff.some((d) => d.changeType === 'completed_locked'));
  assert.ok(replanned.diff.some((d) => d.changeType === 'replaced'));
});
