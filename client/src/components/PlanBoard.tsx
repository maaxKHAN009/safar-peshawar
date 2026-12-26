import { useState } from 'react';
import {
  Car,
  ChevronDown,
  ChevronUp,
  Coffee,
  Landmark,
  ShoppingBag,
  Tag,
  Ticket,
  Trees,
  Utensils,
} from 'lucide-react';
import { ItineraryPlan, SupportedLanguage, VenueCategory } from '@shared/types';

interface PlanBoardProps {
  plan: ItineraryPlan;
  budgetPkr: number;
  language: SupportedLanguage;
  focusedStopNumber: number | null;
  onFocusStop: (stopNumber: number) => void;
}

function CategoryIcon({ category }: { category: VenueCategory }) {
  const props = { size: 16, className: 'stop-cat-icon', 'aria-hidden': true as const };
  switch (category) {
    case 'food':
      return <Utensils {...props} />;
    case 'cafe':
      return <Coffee {...props} />;
    case 'culture':
      return <Landmark {...props} />;
    case 'park':
      return <Trees {...props} />;
    case 'kids_indoor':
      return <Ticket {...props} />;
    case 'shopping':
      return <ShoppingBag {...props} />;
  }
}

export function PlanBoard({
  plan,
  budgetPkr,
  language,
  focusedStopNumber,
  onFocusStop,
}: PlanBoardProps) {
  const [openStops, setOpenStops] = useState<Record<number, boolean>>({});

  function toggleStop(num: number) {
    setOpenStops((prev) => ({ ...prev, [num]: !prev[num] }));
  }

  const placesNetPkr = Math.max(0, plan.totalNetCostPkr - plan.totalTransportPkr);
  const safeBudget = Math.max(1, budgetPkr);
  const placesPct = Math.min(100, Math.round((placesNetPkr / safeBudget) * 100));
  const ridesPct = Math.min(100 - placesPct, Math.round((plan.totalTransportPkr / safeBudget) * 100));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Visual Budget Meter Bar */}
      <div className="budget-meter-card">
        <div className="budget-meter-top">
          <div>
            <span className="budget-total num">Rs {plan.totalNetCostPkr.toLocaleString()}</span>
            <span className="quiet-meta num" style={{ marginInlineStart: '8px' }}>
              of Rs {budgetPkr.toLocaleString()} budget ({plan.totalTravelMins} min drive)
            </span>
          </div>
          {plan.totalOfferSavingsPkr > 0 && (
            <span className="tag tag--warn num">
              <Tag size={12} aria-hidden="true" />
              Saved Rs {plan.totalOfferSavingsPkr.toLocaleString()} with offers
            </span>
          )}
        </div>

        <div className="budget-bar" role="img" aria-label={`Budget used: Rs ${plan.totalNetCostPkr} of Rs ${budgetPkr}`}>
          <div className="budget-seg-places" style={{ width: `${placesPct}%` }} />
          <div className="budget-seg-rides" style={{ width: `${ridesPct}%` }} />
        </div>

        <div className="budget-legend">
          <span className="legend-swatch">
            <span className="swatch-box swatch-box--places" />
            <span className="num">Food & places: Rs {placesNetPkr.toLocaleString()}</span>
          </span>
          <span className="legend-swatch">
            <span className="swatch-box swatch-box--rides" />
            <span className="num">Car rides: Rs {plan.totalTransportPkr.toLocaleString()}</span>
          </span>
          <span className="legend-swatch">
            <span className="swatch-box swatch-box--left" />
            <span className="num">Left over: Rs {plan.budgetRemainingPkr.toLocaleString()}</span>
          </span>
        </div>
      </div>

      {!plan.validationPassed && plan.validationIssues.length > 0 && (
        <div className="error-alert" role="alert">
          {plan.validationIssues.join(' ')}
        </div>
      )}

      {/* Vertical Stop Timeline */}
      <div className="timeline">
        {plan.stops.map((stop, idx) => {
          const isOpen = Boolean(openStops[stop.stopNumber]);
          const isFocused = focusedStopNumber === stop.stopNumber;

          const badgeClass =
            stop.status === 'completed'
              ? 'stop-badge stop-badge--done'
              : stop.status === 'replaced'
                ? 'stop-badge stop-badge--updated'
                : 'stop-badge';

          const cardClass = [
            'stop-card',
            stop.status === 'completed' ? 'stop-card--completed' : '',
            stop.status === 'replaced' ? 'stop-card--replaced' : '',
            isFocused ? 'stop-card--focused' : '',
          ]
            .filter(Boolean)
            .join(' ');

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

              <article
                className={cardClass}
                onClick={() => onFocusStop(stop.stopNumber)}
              >
                <div className={badgeClass}>{stop.stopNumber}</div>

                <div className="stop-body">
                  <div className="stop-header">
                    <span className="stop-time num">
                      {stop.arrivalTime} – {stop.departureTime}
                    </span>
                    <span className="stop-name">
                      <CategoryIcon category={stop.category} />
                      <span>{stop.venueName}</span>
                    </span>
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
                    {stop.status === 'replaced' && <span className="tag tag--warn">Swapped</span>}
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
                          Skipped invalid offer: {stop.rejectedOffers[0].title} ({stop.rejectedOffers[0].reason})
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
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleStop(stop.stopNumber);
                    }}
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
