import {
  CheckCircle2,
  CloudRain,
  Footprints,
  Home,
  Tag,
  AlertTriangle,
  Car,
  Clock,
} from 'lucide-react';
import { ItineraryPlan, SupportedLanguage } from '@shared/types';

interface PlanBoardProps {
  plan: ItineraryPlan;
  budgetPkr: number;
  language: SupportedLanguage;
}

export function PlanBoard({ plan, budgetPkr, language }: PlanBoardProps) {
  const spentPct = Math.min(100, Math.round((plan.totalNetCostPkr / Math.max(1, budgetPkr)) * 100));

  return (
    <div>
      <div className="kpi-strip">
        <div className="kpi-cell">
          <span className="kpi-label">Total Net Cost</span>
          <span className="kpi-figure num">Rs {plan.totalNetCostPkr.toLocaleString()}</span>
          <span className="sub-note">{spentPct}% of Rs {budgetPkr.toLocaleString()} budget</span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Verified Offer Savings</span>
          <span className="kpi-figure num">Rs {plan.totalOfferSavingsPkr.toLocaleString()}</span>
          <span className="sub-note">
            {plan.stops.filter((s) => s.offerApplied).length} local deals applied
          </span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Transport & Travel</span>
          <span className="kpi-figure num">{plan.totalTravelMins} min</span>
          <span className="sub-note">Rs {plan.totalTransportPkr.toLocaleString()} covered rides</span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Budget Buffer Left</span>
          <span className="kpi-figure num">Rs {plan.budgetRemainingPkr.toLocaleString()}</span>
          <span className="sub-note">
            {plan.allStopsRainSafe ? 'All stops indoor / rain-safe' : 'Contains dry-weather outdoor stop'}
          </span>
        </div>
      </div>

      {!plan.validationPassed && plan.validationIssues.length > 0 && (
        <div className="error-banner" role="alert">
          <strong>Validation alerts:</strong> {plan.validationIssues.join(' | ')}
        </div>
      )}

      <div className="board-wrap">
        <table className="board-table">
          <thead>
            <tr>
              <th>Stop</th>
              <th>Time</th>
              <th>Venue & Local Reasoning</th>
              <th>Access & Hours</th>
              <th>Travel Leg</th>
              <th>Offers Checked</th>
              <th>Net Cost</th>
            </tr>
          </thead>
          <tbody>
            {plan.stops.map((stop) => {
              const plateMod =
                stop.status === 'completed'
                  ? ' stop-num-plate--completed'
                  : stop.status === 'replaced'
                    ? ' stop-num-plate--replaced'
                    : '';

              return (
                <tr key={`${stop.stopNumber}-${stop.venueId}`}>
                  <td>
                    <span className={`stop-num-plate${plateMod}`}>{stop.stopNumber}</span>
                    {stop.status !== 'planned' && (
                      <div className="sub-note">
                        <span
                          className={`status-tag ${
                            stop.status === 'completed'
                              ? 'status-tag--green'
                              : stop.status === 'replaced'
                                ? 'status-tag--amber'
                                : 'status-tag--cobalt'
                          }`}
                        >
                          {stop.status}
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="time-cell">
                    <div className="time-figure num">
                      {stop.arrivalTime}–{stop.departureTime}
                    </div>
                    <div className="sub-note">{stop.zone}</div>
                  </td>
                  <td>
                    <div>
                      <strong>{stop.venueName}</strong>
                      {language !== 'en' && stop.venueNameLocal && (
                        <div className="sub-note">{stop.venueNameLocal}</div>
                      )}
                    </div>
                    <div className="sub-note">{stop.whyChosen}</div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <Clock size={14} aria-hidden="true" />
                        <span className="num">
                          {stop.openingHour}–{stop.closingHour}
                        </span>
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        {stop.indoor ? (
                          <Home size={14} aria-hidden="true" />
                        ) : (
                          <CloudRain size={14} aria-hidden="true" />
                        )}
                        {stop.indoor ? 'Indoor (rain-safe)' : 'Outdoor'}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <Footprints size={14} aria-hidden="true" />
                        Walk: {stop.walkingDemand}
                      </span>
                    </div>
                  </td>
                  <td>
                    {stop.travelFromPrevious ? (
                      <div>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <Car size={14} aria-hidden="true" />
                          <span className="num">{stop.travelFromPrevious.durationMins} min</span>
                        </div>
                        <div className="sub-note num">
                          Rs {stop.travelFromPrevious.costPkr} ({stop.travelFromPrevious.distanceKm} km)
                        </div>
                        <div className="sub-note">{stop.travelFromPrevious.mode}</div>
                      </div>
                    ) : (
                      <span className="sub-note">Start</span>
                    )}
                  </td>
                  <td>
                    {stop.offerApplied ? (
                      <div>
                        <span className="status-tag status-tag--amber">
                          <Tag size={12} aria-hidden="true" />
                          -Rs {stop.offerApplied.savingsPkr}
                        </span>
                        <div className="sub-note">{stop.offerApplied.title}</div>
                      </div>
                    ) : (
                      <span className="sub-note">No eligible offer</span>
                    )}
                    {stop.rejectedOffers.length > 0 && (
                      <div className="sub-note" style={{ marginTop: '6px' }}>
                        <AlertTriangle
                          size={12}
                          style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: '4px' }}
                          aria-hidden="true"
                        />
                        Rejected: {stop.rejectedOffers[0].title} ({stop.rejectedOffers[0].reason})
                      </div>
                    )}
                  </td>
                  <td className="num">
                    <div className="time-figure">Rs {stop.netCostPkr.toLocaleString()}</div>
                    <div className="sub-note">Gross Rs {stop.grossCostPkr.toLocaleString()}</div>
                    <div className="sub-note" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <CheckCircle2 size={12} aria-hidden="true" />
                      Verified
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
