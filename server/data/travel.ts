import { PeshawarZone, TravelLeg } from '../../shared/types.js';

interface BaseEdge {
  durationMins: number;
  distanceKm: number;
  rideHailPkr: number;
  rickshawPkr: number;
}

const ZONES: PeshawarZone[] = [
  'University Town',
  'Hayatabad',
  'Saddar',
  'Qissa Khwani & Old City',
  'Warsak Road',
  'Ring Road & GT Road',
];

const MATRIX: Record<string, BaseEdge> = {
  'University Town|Hayatabad': { durationMins: 16, distanceKm: 6.5, rideHailPkr: 360, rickshawPkr: 240 },
  'University Town|Saddar': { durationMins: 15, distanceKm: 5.8, rideHailPkr: 340, rickshawPkr: 220 },
  'University Town|Qissa Khwani & Old City': { durationMins: 26, distanceKm: 9.2, rideHailPkr: 460, rickshawPkr: 300 },
  'University Town|Warsak Road': { durationMins: 18, distanceKm: 6.8, rideHailPkr: 370, rickshawPkr: 250 },
  'University Town|Ring Road & GT Road': { durationMins: 22, distanceKm: 8.6, rideHailPkr: 430, rickshawPkr: 280 },
  'Hayatabad|Saddar': { durationMins: 24, distanceKm: 10.5, rideHailPkr: 480, rickshawPkr: 320 },
  'Hayatabad|Qissa Khwani & Old City': { durationMins: 34, distanceKm: 14.0, rideHailPkr: 580, rickshawPkr: 390 },
  'Hayatabad|Warsak Road': { durationMins: 26, distanceKm: 11.2, rideHailPkr: 500, rickshawPkr: 340 },
  'Hayatabad|Ring Road & GT Road': { durationMins: 20, distanceKm: 9.8, rideHailPkr: 450, rickshawPkr: 300 },
  'Saddar|Qissa Khwani & Old City': { durationMins: 14, distanceKm: 3.4, rideHailPkr: 280, rickshawPkr: 180 },
  'Saddar|Warsak Road': { durationMins: 19, distanceKm: 6.2, rideHailPkr: 360, rickshawPkr: 240 },
  'Saddar|Ring Road & GT Road': { durationMins: 16, distanceKm: 5.5, rideHailPkr: 330, rickshawPkr: 220 },
  'Qissa Khwani & Old City|Warsak Road': { durationMins: 27, distanceKm: 9.4, rideHailPkr: 470, rickshawPkr: 310 },
  'Qissa Khwani & Old City|Ring Road & GT Road': { durationMins: 15, distanceKm: 4.1, rideHailPkr: 300, rickshawPkr: 200 },
  'Warsak Road|Ring Road & GT Road': { durationMins: 25, distanceKm: 10.2, rideHailPkr: 470, rickshawPkr: 310 },
};

const SAME_ZONE_EDGE: BaseEdge = {
  durationMins: 8,
  distanceKm: 1.8,
  rideHailPkr: 220,
  rickshawPkr: 140,
};

export function getAllZones(): PeshawarZone[] {
  return [...ZONES];
}

export function computeTravelLeg(
  fromZone: PeshawarZone,
  toZone: PeshawarZone,
  options: {
    isRaining: boolean;
    needsCoveredOrAccessible: boolean;
    sameVenue?: boolean;
  }
): TravelLeg {
  if (options.sameVenue) {
    return {
      fromZone,
      toZone,
      mode: 'Walking (<3 min)',
      durationMins: 0,
      distanceKm: 0,
      costPkr: 0,
      rainAdjusted: false,
      accessibilityNote: 'Same location — zero transfer.',
    };
  }

  const base =
    fromZone === toZone
      ? SAME_ZONE_EDGE
      : MATRIX[`${fromZone}|${toZone}`] ?? MATRIX[`${toZone}|${fromZone}`] ?? {
          durationMins: 20,
          distanceKm: 7.5,
          rideHailPkr: 400,
          rickshawPkr: 260,
        };

  const useCoveredCar = options.isRaining || options.needsCoveredOrAccessible;
  const rainFactor = options.isRaining ? 1.35 : 1.0;
  const durationMins = Math.round(base.durationMins * rainFactor);
  const rawCost = useCoveredCar ? base.rideHailPkr : base.rickshawPkr;
  const costPkr = options.isRaining ? Math.round(rawCost * 1.15 / 10) * 10 : rawCost;

  return {
    fromZone,
    toZone,
    mode: useCoveredCar ? 'Covered Ride-Hail (Careem/InDrive)' : 'Family Rickshaw',
    durationMins,
    distanceKm: base.distanceKm,
    costPkr,
    rainAdjusted: options.isRaining,
    accessibilityNote: useCoveredCar
      ? options.isRaining
        ? 'Covered car selected for rain protection and door-to-door drop-off (+35% rain traffic buffer).'
        : 'Door-to-door AC car selected so grandparent avoids walking or steep steps.'
      : 'Open rickshaw suitable in dry weather for short transfers.',
  };
}
