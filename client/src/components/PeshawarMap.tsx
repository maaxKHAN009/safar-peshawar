import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { PlannedStop, Venue } from '@shared/types';

interface PeshawarMapProps {
  stops: PlannedStop[];
  allVenues: Venue[];
  planTitle: string;
  isRaining: boolean;
  darkMode: boolean;
  focusedStopNumber: number | null;
  onSelectStop?: (stopNumber: number) => void;
}

const PESHAWAR_CENTER: [number, number] = [34.001, 71.52];
const LIGHT_TILES = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
const DARK_TILES = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';

export function PeshawarMap({
  stops,
  allVenues,
  planTitle,
  isRaining,
  darkMode,
  focusedStopNumber,
  onSelectStop,
}: PeshawarMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersByStopRef = useRef<Map<number, L.Marker>>(new Map());

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: PESHAWAR_CENTER,
      zoom: 12,
      scrollWheelZoom: false,
    });

    tileLayerRef.current = L.tileLayer(darkMode ? DARK_TILES : LIGHT_TILES, {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 18,
    }).addTo(map);

    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Switch map tiles automatically when Light / Dark mode toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    tileLayerRef.current = L.tileLayer(darkMode ? DARK_TILES : LIGHT_TILES, {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 18,
    }).addTo(map);
  }, [darkMode]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    markersByStopRef.current.clear();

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
        const focusMod = focusedStopNumber === stop.stopNumber ? ' safar-pin--focused' : '';

        const icon = L.divIcon({
          className: '',
          html: `<div class="safar-pin${pinMod}${focusMod}">${stop.stopNumber}</div>`,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });

        const offerLine = stop.offerApplied
          ? `<br/>Saved Rs ${stop.offerApplied.savingsPkr}`
          : '';

        const marker = L.marker(coords, { icon })
          .bindPopup(
            `<strong>${stop.stopNumber}. ${stop.venueName}</strong><br/>` +
              `${stop.arrivalTime} – ${stop.departureTime} (${stop.zone})<br/>` +
              `Rs ${stop.netCostPkr.toLocaleString()}${offerLine}`
          )
          .on('click', () => onSelectStop?.(stop.stopNumber))
          .addTo(group);

        markersByStopRef.current.set(stop.stopNumber, marker);
      });

      if (latLngs.length >= 2) {
        L.polyline(latLngs, {
          color: darkMode ? '#52c4a8' : '#1b7a68',
          weight: 3,
          dashArray: isRaining ? '6 6' : undefined,
        }).addTo(group);
      }

      if (focusedStopNumber === null) {
        map.fitBounds(L.latLngBounds(latLngs), { padding: [36, 36], maxZoom: 14 });
      }
    } else if (allVenues.length > 0) {
      const sample = allVenues.slice(0, 12);
      const latLngs: [number, number][] = [];
      sample.forEach((v) => {
        const coords: [number, number] = [v.lat, v.lng];
        latLngs.push(coords);
        L.circleMarker(coords, {
          radius: 6,
          color: darkMode ? '#1e2433' : '#ffffff',
          weight: 2,
          fillColor: darkMode ? '#52c4a8' : '#1b7a68',
          fillOpacity: 0.9,
        })
          .bindPopup(`<strong>${v.name}</strong><br/>${v.zone}`)
          .addTo(group);
      });
      map.fitBounds(L.latLngBounds(latLngs), { padding: [28, 28], maxZoom: 13 });
    }
  }, [stops, allVenues, isRaining, darkMode, focusedStopNumber, onSelectStop]);

  // Smooth fly-to when user clicks a stop card
  useEffect(() => {
    const map = mapRef.current;
    if (!map || focusedStopNumber === null) return;
    const stop = stops.find((s) => s.stopNumber === focusedStopNumber);
    const marker = markersByStopRef.current.get(focusedStopNumber);
    if (stop) {
      map.flyTo([stop.lat, stop.lng], 14, { duration: 0.55 });
      if (marker) marker.openPopup();
    }
  }, [focusedStopNumber, stops]);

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
