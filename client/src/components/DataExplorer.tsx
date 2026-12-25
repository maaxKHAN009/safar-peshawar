import { useState } from 'react';
import { LocalOffer, Venue } from '@shared/types';

interface DataExplorerProps {
  venues: Venue[];
  offers: LocalOffer[];
}

export function DataExplorer({ venues, offers }: DataExplorerProps) {
  const [query, setQuery] = useState('');
  const [rainOnly, setRainOnly] = useState(false);

  const q = query.trim().toLowerCase();
  const filteredVenues = venues.filter((v) => {
    if (rainOnly && !v.rainSafe) return false;
    if (!q) return true;
    return (
      v.name.toLowerCase().includes(q) ||
      v.zone.toLowerCase().includes(q) ||
      v.category.toLowerCase().includes(q)
    );
  });

  const venueNameById = new Map(venues.map((v) => [v.id, v.name]));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '12px',
          }}
        >
          <div>
            <h3>Mock Peshawar Venues ({filteredVenues.length} / {venues.length})</h3>
            <p className="sub-note--paper">
              Original mock local data created for BuildSprint 2026 — verifiable hours, accessibility, indoor status, and PKR pricing.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="field" style={{ minWidth: '220px' }}>
              <label htmlFor="venue-search">Filter by venue or Peshawar zone</label>
              <input
                id="venue-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Saddar, Hayatabad, Museum..."
              />
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginTop: '18px' }}>
              <input
                type="checkbox"
                checked={rainOnly}
                onChange={(e) => setRainOnly(e.target.checked)}
              />
              Rain-safe indoor only
            </label>
          </div>
        </div>

        <div className="diff-table-wrap">
          <table className="diff-table">
            <thead>
              <tr>
                <th>Venue</th>
                <th>Zone</th>
                <th>Hours</th>
                <th>Indoor</th>
                <th>Walking</th>
                <th>Adult / Child (PKR)</th>
              </tr>
            </thead>
            <tbody>
              {filteredVenues.map((v) => (
                <tr key={v.id}>
                  <td>
                    <strong>{v.name}</strong>
                    <div className="sub-note--paper">{v.description}</div>
                  </td>
                  <td>{v.zone}</td>
                  <td className="num">
                    {v.openingHour}–{v.closingHour}
                    {v.closedDays.length > 0 && (
                      <div className="sub-note--paper">Closed: {v.closedDays.join(', ')}</div>
                    )}
                  </td>
                  <td>
                    <span className={`status-tag ${v.rainSafe ? 'status-tag--green' : 'status-tag--amber'}`}>
                      {v.rainSafe ? 'Indoor' : 'Outdoor'}
                    </span>
                  </td>
                  <td>{v.walkingDemand}</td>
                  <td className="num">
                    Rs {v.avgCostPerAdultPkr} / Rs {v.avgCostPerChildPkr}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h3>Mock Local Bogo Liv-Style Offers ({offers.length})</h3>
        <p className="sub-note--paper" style={{ marginBottom: '12px' }}>
          Includes intentional expired and weekday-only offers so judges can see the agent verify and reject invalid deals.
        </p>
        <div className="diff-table-wrap">
          <table className="diff-table">
            <thead>
              <tr>
                <th>Offer</th>
                <th>Venue</th>
                <th>Valid Days</th>
                <th>Min Spend</th>
                <th>Expires</th>
              </tr>
            </thead>
            <tbody>
              {offers.map((o) => {
                const isExpired = o.expiresOn < '2026-12-26';
                return (
                  <tr key={o.id}>
                    <td>
                      <strong>{o.title}</strong>
                      <div className="sub-note--paper">{o.terms}</div>
                    </td>
                    <td>{venueNameById.get(o.venueId) ?? o.venueId}</td>
                    <td>{o.validDays.join(', ')}</td>
                    <td className="num">Rs {o.minSpendPkr.toLocaleString()}</td>
                    <td className="num">
                      <span className={`status-tag ${isExpired ? 'status-tag--error' : 'status-tag--green'}`}>
                        {o.expiresOn}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
