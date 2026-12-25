import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { PlannedStop, Venue } from '@shared/types';

interface PeshawarMapProps {
  stops: PlannedStop[];
  allVenues: Venue[];
  planTitle: string;
  isRaining: boolean;
}

const PESHAWAR_CENTER: [number, number] = [34.001, 71.52];

export function PeshawarMap({ stops, allVenues, planTitle, isRaining }: PeshawarMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: PESHAWAR_CENTER,
      zoom: 12,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
    }).addTo(map);

    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (stops.length > 0) {
      const latLngs: [number, number][] = [];

      stops.forEach((stop) => {
        const coords: [number, number] = [stop.lat, stop.lng];
        latLngs.push(coords);

        const pinMod =
          stop.status === 'completed'
            ? ' safar-pin--done'
            : stop.status === 'replaced'
              ? ' safar-pin--updated'
              : '';

        const icon = L.divIcon({
          className: '',
          html: `<div class="safar-pin${pinMod}">${stop.stopNumber}</div>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        });

        const offerLine = stop.offerApplied
          ? `<br/>Saved Rs ${stop.offerApplied.savingsPkr}`
          : '';

        L.marker(coords, { icon })
          .bindPopup(
            `<strong>${stop.stopNumber}. ${stop.venueName}</strong><br/>` +
              `${stop.arrivalTime} – ${stop.departureTime} (${stop.zone})<br/>` +
              `Rs ${stop.netCostPkr.toLocaleString()}${offerLine}`
          )
          .addTo(group);
      });

      if (latLngs.length >= 2) {
        L.polyline(latLngs, {
          color: '#1c7c6c',
          weight: 3,
          dashArray: isRaining ? '6 6' : undefined,
        }).addTo(group);
      }

      map.fitBounds(L.latLngBounds(latLngs), { padding: [36, 36], maxZoom: 14 });
    } else if (allVenues.length > 0) {
      const sample = allVenues.slice(0, 12);
      const latLngs: [number, number][] = [];
      sample.forEach((v) => {
        const coords: [number, number] = [v.lat, v.lng];
        latLngs.push(coords);
        L.circleMarker(coords, {
          radius: 6,
          color: '#ffffff',
          weight: 2,
          fillColor: '#1c7c6c',
          fillOpacity: 0.9,
        })
          .bindPopup(`<strong>${v.name}</strong><br/>${v.zone}`)
          .addTo(group);
      });
      map.fitBounds(L.latLngBounds(latLngs), { padding: [28, 28], maxZoom: 13 });
    }
  }, [stops, allVenues, isRaining]);

  return (
    <div className="map-card">
      <div className="map-top">
        <span>{planTitle}</span>
        <span style={{ whiteSpace: 'nowrap' }}>
          {stops.length > 0 ? `${stops.length} stops` : 'Peshawar'}
        </span>
      </div>
      <div ref={containerRef} className="map-canvas" aria-label="Peshawar route map" />
    </div>
  );
}
