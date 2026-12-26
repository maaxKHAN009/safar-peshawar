import { useState } from 'react';
import { LocalOffer, Venue } from '@shared/types';

interface DataExplorerProps {
  venues: Venue[];
  offers: LocalOffer[];
}

export function DataExplorer({ venues, offers }: DataExplorerProps) {
  const [query, setQuery] = useState('');
  const [rainOnly, setRainOnly] = useState(false);
  const [showExpired, setShowExpired] = useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);
  const q = query.trim().toLowerCase();

  const filteredVenues = venues.filter((v) => {
    if (rainOnly && !v.rainSafe) return false;
    if (!q) return true;
    return v.name.toLowerCase().includes(q) || v.zone.toLowerCase().includes(q);
  });

  const visibleOffers = offers.filter((o) => showExpired || o.expiresOn >= todayIso);
  const hiddenExpiredCount = offers.length - offers.filter((o) => o.expiresOn >= todayIso).length;
  const venueNameById = new Map(venues.map((v) => [v.id, v.name]));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
          <h3>Peshawar places ({filteredVenues.length})</h3>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="field" style={{ minWidth: '200px' }}>
              <label htmlFor="venue-search">Search</label>
              <input
                id="venue-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Saddar, Hayatabad..."
              />
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginTop: '20px', fontSize: 'var(--text-sm)' }}>
              <input
                type="checkbox"
                checked={rainOnly}
                onChange={(e) => setRainOnly(e.target.checked)}
              />
              Indoor only
            </label>
          </div>
        </div>

        <div className="simple-table-wrap">
          <table className="simple-table">
            <thead>
              <tr>
                <th>Place</th>
                <th>Area</th>
                <th>Hours</th>
                <th>Type</th>
                <th>Adult / Child</th>
              </tr>
            </thead>
            <tbody>
              {filteredVenues.map((v) => (
                <tr key={v.id}>
                  <td><strong>{v.name}</strong></td>
                  <td>{v.zone}</td>
                  <td className="num">{v.openingHour} – {v.closingHour}</td>
                  <td>
                    <span className={`tag ${v.rainSafe ? 'tag--accent' : 'tag--warn'}`}>
                      {v.rainSafe ? 'Indoor' : 'Outdoor'}
                    </span>
                  </td>
                  <td className="num">Rs {v.avgCostPerAdultPkr} / Rs {v.avgCostPerChildPkr}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <h3>Active local offers ({visibleOffers.length})</h3>
          {hiddenExpiredCount > 0 && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>
              <input
                type="checkbox"
                checked={showExpired}
                onChange={(e) => setShowExpired(e.target.checked)}
              />
              Show expired test offer ({hiddenExpiredCount})
            </label>
          )}
        </div>

        <div className="simple-table-wrap">
          <table className="simple-table">
            <thead>
              <tr>
                <th>Offer</th>
                <th>Place</th>
                <th>Valid days</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {visibleOffers.map((o) => {
                const isExpired = o.expiresOn < todayIso;
                return (
                  <tr key={o.id}>
                    <td><strong>{o.title}</strong></td>
                    <td>{venueNameById.get(o.venueId) ?? o.venueId}</td>
                    <td>{o.validDays.length === 7 ? 'Every day' : o.validDays.join(', ')}</td>
                    <td>
                      <span className={`tag ${isExpired ? 'tag--error' : 'tag--green'}`}>
                        {isExpired ? `Expired ${o.expiresOn}` : `Valid until ${o.expiresOn}`}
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
