import { useState } from 'react';
import { Car, ChevronDown, ChevronUp, Tag } from 'lucide-react';
import { ItineraryPlan, SupportedLanguage } from '@shared/types';

interface PlanBoardProps {
  plan: ItineraryPlan;
  budgetPkr: number;
  language: SupportedLanguage;
}

export function PlanBoard({ plan, budgetPkr, language }: PlanBoardProps) {
  const [openStops, setOpenStops] = useState<Record<number, boolean>>({});

  function toggleStop(num: number) {
    setOpenStops((prev) => ({ ...prev, [num]: !prev[num] }));
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="stats-row">
        <div className="stat-tile">
          <span className="stat-label">Total cost</span>
          <span className="stat-value num">Rs {plan.totalNetCostPkr.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Left under Rs {budgetPkr.toLocaleString()}</span>
          <span className="stat-value stat-value--accent num">
            Rs {plan.budgetRemainingPkr.toLocaleString()}
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Offers saved</span>
          <span className="stat-value num">Rs {plan.totalOfferSavingsPkr.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">Total travel</span>
          <span className="stat-value num">{plan.totalTravelMins} min</span>
        </div>
      </div>

      {!plan.validationPassed && plan.validationIssues.length > 0 && (
        <div className="error-alert" role="alert">
          {plan.validationIssues.join(' ')}
        </div>
      )}

      <div className="timeline">
        {plan.stops.map((stop, idx) => {
          const isOpen = Boolean(openStops[stop.stopNumber]);
          const badgeClass =
            stop.status === 'completed'
              ? 'stop-badge stop-badge--done'
              : stop.status === 'replaced'
                ? 'stop-badge stop-badge--updated'
                : 'stop-badge';

          const cardClass =
            stop.status === 'completed'
              ? 'stop-card stop-card--completed'
              : stop.status === 'replaced'
                ? 'stop-card stop-card--replaced'
                : 'stop-card';

          const walkText =
            stop.walkingDemand === 'low'
              ? 'Easy walk'
              : stop.walkingDemand === 'moderate'
                ? 'Light walk'
                : 'Long walk';

          return (
            <div key={`${stop.stopNumber}-${stop.venueId}`}>
              {stop.travelFromPrevious && idx > 0 && (
                <div className="travel-connector">
                  <span className="travel-line" aria-hidden="true" />
                  <Car size={15} aria-hidden="true" />
                  <span className="num">
                    {stop.travelFromPrevious.durationMins} min drive, Rs {stop.travelFromPrevious.costPkr}
                  </span>
                </div>
              )}

              <article className={cardClass}>
                <div className={badgeClass}>{stop.stopNumber}</div>

                <div className="stop-body">
                  <div className="stop-header">
                    <span className="stop-time num">
                      {stop.arrivalTime} – {stop.departureTime}
                    </span>
                    <span className="stop-name">{stop.venueName}</span>
                    {language !== 'en' && stop.venueNameLocal && (
                      <span className="quiet-meta">{stop.venueNameLocal}</span>
                    )}
                  </div>

                  <div className="stop-tags">
                    <span className="tag">{stop.zone}</span>
                    <span className={`tag ${stop.indoor ? 'tag--accent' : 'tag--warn'}`}>
                      {stop.indoor ? 'Indoor' : 'Outdoor'}
                    </span>
                    <span className="tag">{walkText}</span>
                    {stop.offerApplied && (
                      <span className="tag tag--green">
                        <Tag size={12} aria-hidden="true" />
                        Saved Rs {stop.offerApplied.savingsPkr}
                      </span>
                    )}
                    {stop.status === 'completed' && <span className="tag tag--green">Done</span>}
                    {stop.status === 'replaced' && <span className="tag tag--accent">Updated</span>}
                  </div>

                  {isOpen && (
                    <div className="stop-extra">
                      <span>{stop.whyChosen}</span>
                      <span className="num">
                        Open {stop.openingHour} – {stop.closingHour}
                        {stop.offerApplied ? ` | Offer: ${stop.offerApplied.title}` : ''}
                      </span>
                      {stop.rejectedOffers.length > 0 && (
                        <span>
                          Skipped offer: {stop.rejectedOffers[0].title} ({stop.rejectedOffers[0].reason})
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="stop-cost">
                  <span className="stop-price num">Rs {stop.netCostPkr.toLocaleString()}</span>
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => toggleStop(stop.stopNumber)}
                  >
                    {isOpen ? 'Less' : 'Details'}
                    {isOpen ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                  </button>
                </div>
              </article>
            </div>
          );
        })}
      </div>
    </div>
  );
}
