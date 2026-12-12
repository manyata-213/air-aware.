import type {
  NeighborhoodSearchResult,
  Station,
  TrendDataPoint,
} from '../types/airaware.ts';

export interface AqiCategoryInfo {
  label: string;
  shortLabel: string;
  glyph: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
  hexColor: string;
  advisory: string;
}

export function calculateAqiFromPm25(pm25: number): number {
  const c = Math.max(0, Math.floor(pm25 * 10) / 10);
  const breakpoints = [
    { cLow: 0.0, cHigh: 12.0, iLow: 0, iHigh: 50 },
    { cLow: 12.1, cHigh: 35.4, iLow: 51, iHigh: 100 },
    { cLow: 35.5, cHigh: 55.4, iLow: 101, iHigh: 150 },
    { cLow: 55.5, cHigh: 150.4, iLow: 151, iHigh: 200 },
    { cLow: 150.5, cHigh: 250.4, iLow: 201, iHigh: 300 },
    { cLow: 250.5, cHigh: 500.4, iLow: 301, iHigh: 500 },
  ];

  for (const bp of breakpoints) {
    if (c <= bp.cHigh) {
      const aqi = ((bp.iHigh - bp.iLow) / (bp.cHigh - bp.cLow)) * (c - bp.cLow) + bp.iLow;
      return Math.round(aqi);
    }
  }
  return 500;
}

export function getAqiCategory(aqi: number): AqiCategoryInfo {
  if (aqi <= 50) {
    return {
      label: 'Good',
      shortLabel: 'Good',
      glyph: '●',
      textClass: 'text-emerald-700',
      bgClass: 'bg-emerald-50',
      borderClass: 'border-emerald-200',
      hexColor: '#16A34A',
      advisory: 'Air quality is satisfactory. Ideal for outdoor exercise and natural window ventilation.',
    };
  }
  if (aqi <= 100) {
    return {
      label: 'Moderate',
      shortLabel: 'Moderate',
      glyph: '◆',
      textClass: 'text-amber-700',
      bgClass: 'bg-amber-50',
      borderClass: 'border-amber-200',
      hexColor: '#CA8A04',
      advisory: 'Acceptable air quality. Unusually sensitive groups should limit prolonged heavy outdoor exertion.',
    };
  }
  if (aqi <= 150) {
    return {
      label: 'Unhealthy for Sensitive Groups',
      shortLabel: 'Sensitive',
      glyph: '▲',
      textClass: 'text-orange-700',
      bgClass: 'bg-orange-50',
      borderClass: 'border-orange-200',
      hexColor: '#EA580C',
      advisory: 'Children, older adults, and people with asthma should reduce prolonged outdoor activity and run HEPA filtration.',
    };
  }
  if (aqi <= 200) {
    return {
      label: 'Unhealthy',
      shortLabel: 'Unhealthy',
      glyph: '✖',
      textClass: 'text-rose-700',
      bgClass: 'bg-rose-50',
      borderClass: 'border-rose-200',
      hexColor: '#DC2626',
      advisory: 'Everyone may experience respiratory effects. Close exterior windows and keep indoor air recirculation on.',
    };
  }
  return {
    label: 'Very Unhealthy',
    shortLabel: 'Hazardous',
    glyph: '✖',
    textClass: 'text-purple-800',
    bgClass: 'bg-purple-50',
    borderClass: 'border-purple-200',
    hexColor: '#7E22CE',
    advisory: 'Health alert: avoid outdoor physical exertion and wear an N95/FFP2 respirator if travel is unavoidable.',
  };
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export interface NeighborhoodDirectoryEntry {
  name: string;
  aliases: string[];
  latitude: number;
  longitude: number;
}

export const NEIGHBORHOOD_DIRECTORY: NeighborhoodDirectoryEntry[] = [
  { name: 'Mission District', aliases: ['mission', 'valencia', '24th st'], latitude: 37.7599, longitude: -122.4148 },
  { name: 'SoMa Industrial', aliases: ['soma', 'south of market', 'folsom'], latitude: 37.7785, longitude: -122.4056 },
  { name: 'Bayview Corridor', aliases: ['bayview', 'hunters point', 'third st'], latitude: 37.7305, longitude: -122.3886 },
  { name: 'Sunset District', aliases: ['sunset', 'outer sunset', 'judah', 'ocean beach'], latitude: 37.7534, longitude: -122.4944 },
  { name: 'Richmond District', aliases: ['richmond', 'clement', 'geary'], latitude: 37.7798, longitude: -122.4789 },
  { name: 'Financial District', aliases: ['fidi', 'downtown', 'embarcadero', 'market'], latitude: 37.7946, longitude: -122.3999 },
  { name: 'Noe Valley', aliases: ['noe', '24th street'], latitude: 37.7502, longitude: -122.4337 },
  { name: 'Presidio Heights', aliases: ['presidio', 'pacific heights', 'marina'], latitude: 37.7886, longitude: -122.4552 },
  { name: 'Dogpatch Waterfront', aliases: ['dogpatch', 'potrero', 'pier 70'], latitude: 37.7576, longitude: -122.3881 },
];

export function searchNeighborhoodOrStation(
  rawQuery: string,
  stations: Station[],
  localRadiusKm = 2.5
): NeighborhoodSearchResult | null {
  if (stations.length === 0) return null;
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;

  // 1. Direct station name or neighborhood match with an active station
  const directStation = stations.find(
    (s) =>
      s.environment === 'outdoor' &&
      (s.name.toLowerCase().includes(q) ||
        s.neighborhood.toLowerCase().includes(q) ||
        s.id.toLowerCase() === q)
  );

  // Check if query matches a known neighborhood directory entry first
  const dirMatch = NEIGHBORHOOD_DIRECTORY.find(
    (entry) =>
      entry.name.toLowerCase().includes(q) ||
      entry.aliases.some((alias) => alias.includes(q) || q.includes(alias))
  );

  const targetLat = dirMatch ? dirMatch.latitude : directStation?.latitude ?? stations[0].latitude;
  const targetLon = dirMatch ? dirMatch.longitude : directStation?.longitude ?? stations[0].longitude;
  const matchedLabel = dirMatch ? dirMatch.name : directStation?.neighborhood ?? rawQuery.trim();

  const outdoorStations = stations.filter((s) => s.environment === 'outdoor');
  const pool = outdoorStations.length > 0 ? outdoorStations : stations;

  // Find closest local sensor within localRadiusKm
  let nearestAny = pool[0];
  let nearestAnyDist = haversineDistanceKm(targetLat, targetLon, nearestAny.latitude, nearestAny.longitude);

  for (const st of pool) {
    const dist = haversineDistanceKm(targetLat, targetLon, st.latitude, st.longitude);
    if (dist < nearestAnyDist) {
      nearestAny = st;
      nearestAnyDist = dist;
    }
  }

  if (
    nearestAnyDist <= localRadiusKm &&
    nearestAny.status === 'online' &&
    nearestAny.stationType === 'community_iot'
  ) {
    return {
      query: rawQuery.trim(),
      matchedLabel,
      targetLat,
      targetLon,
      zoom: 14,
      station: nearestAny,
      isFallbackOfficial: false,
      distanceKm: nearestAnyDist,
      disclaimer: null,
    };
  }

  // Fallback to nearest official station
  const officialPool = pool.filter((s) => s.stationType === 'official_epa');
  const fallbackPool = officialPool.length > 0 ? officialPool : pool;

  let nearestOfficial = fallbackPool[0];
  let nearestOfficialDist = haversineDistanceKm(
    targetLat,
    targetLon,
    nearestOfficial.latitude,
    nearestOfficial.longitude
  );

  for (const st of fallbackPool) {
    const dist = haversineDistanceKm(targetLat, targetLon, st.latitude, st.longitude);
    if (dist < nearestOfficialDist) {
      nearestOfficial = st;
      nearestOfficialDist = dist;
    }
  }

  return {
    query: rawQuery.trim(),
    matchedLabel,
    targetLat,
    targetLon,
    zoom: 13,
    station: nearestOfficial,
    isFallbackOfficial: true,
    distanceKm: nearestOfficialDist,
    disclaimer: `Neighborhood sensor data unavailable for ${matchedLabel} — falling back to nearest official station (${nearestOfficial.name}, ${nearestOfficialDist.toFixed(1)} km away).`,
  };
}

export interface HourlySample {
  timestamp: string;
  pm25: number;
}

export function compute7DayRollingAndAnomalies(
  samples: HourlySample[],
  neighborhoodName: string
): {
  series: TrendDataPoint[];
  aiInsight: string;
  anomalyCount: number;
  baselinePm25: number;
  peakWindow: string;
} {
  if (samples.length === 0) {
    return {
      series: [],
      aiInsight: `Insufficient telemetry history for ${neighborhoodName} to compute a 7-day rolling baseline.`,
      anomalyCount: 0,
      baselinePm25: 0,
      peakWindow: 'N/A',
    };
  }

  const sorted = [...samples].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  // Window size: up to 168 hourly points (7 days) or available rolling window
  const windowSize = Math.min(168, Math.max(6, Math.floor(sorted.length / 2)));

  const series: TrendDataPoint[] = sorted.map((point, idx) => {
    const startIdx = Math.max(0, idx - windowSize + 1);
    const slice = sorted.slice(startIdx, idx + 1);
    const mean = slice.reduce((acc, s) => acc + s.pm25, 0) / slice.length;
    const variance =
      slice.reduce((acc, s) => acc + (s.pm25 - mean) * (s.pm25 - mean), 0) /
      Math.max(1, slice.length);
    const stdDev = Math.sqrt(variance);
    const zScore = stdDev > 0.5 ? (point.pm25 - mean) / stdDev : 0;
    const isAnomaly = idx >= 4 && zScore >= 1.65 && point.pm25 > mean * 1.25;

    const d = new Date(point.timestamp);
    const dayStr = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
    const hourStr = d.getUTCHours().toString().padStart(2, '0');

    return {
      timestamp: point.timestamp,
      label: `${dayStr} ${hourStr}:00`,
      pm25: Math.round(point.pm25 * 10) / 10,
      rollingAvg7d: Math.round(mean * 10) / 10,
      aqi: calculateAqiFromPm25(point.pm25),
      isAnomaly,
      zScore: Math.round(zScore * 100) / 100,
    };
  });

  const baselinePm25 =
    Math.round((series.reduce((acc, p) => acc + p.pm25, 0) / series.length) * 10) / 10;

  // Group by weekday + time-of-day bucket to synthesize concrete AI Insight
  const buckets = new Map<string, { sum: number; count: number }>();
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  for (const pt of series) {
    const dt = new Date(pt.timestamp);
    const day = dayNames[dt.getUTCDay()];
    const hr = dt.getUTCHours();
    const partOfDay =
      hr >= 5 && hr < 12
        ? 'mornings'
        : hr >= 12 && hr < 17
          ? 'afternoons'
          : hr >= 17 && hr < 22
            ? 'evenings'
            : 'nights';
    const key = `${day} ${partOfDay}`;
    const prev = buckets.get(key) ?? { sum: 0, count: 0 };
    buckets.set(key, { sum: prev.sum + pt.pm25, count: prev.count + 1 });
  }

  let peakWindow = 'Tuesday mornings';
  let peakAvg = baselinePm25;
  for (const [windowName, stats] of buckets.entries()) {
    const avg = stats.sum / stats.count;
    if (avg > peakAvg) {
      peakAvg = avg;
      peakWindow = windowName;
    }
  }

  const pctHigher =
    baselinePm25 > 0 ? Math.max(5, Math.round(((peakAvg - baselinePm25) / baselinePm25) * 100)) : 0;

  const anomalyCount = series.filter((p) => p.isAnomaly).length;
  const aiInsight =
    pctHigher >= 10
      ? `${neighborhoodName} experiences ${pctHigher}% higher PM2.5 on ${peakWindow} (${peakAvg.toFixed(1)} µg/m³ vs ${baselinePm25.toFixed(1)} µg/m³ 7-day rolling baseline), with ${anomalyCount} spike ${anomalyCount === 1 ? 'anomaly' : 'anomalies'} flagged.`
      : `${neighborhoodName} particulate levels remain steady within ±${pctHigher}% of the 7-day rolling average (${baselinePm25.toFixed(1)} µg/m³).`;

  return {
    series,
    aiInsight,
    anomalyCount,
    baselinePm25,
    peakWindow,
  };
}

export interface IndoorOutdoorComparison {
  indoorPm25: number;
  outdoorPm25: number;
  ioRatio: number;
  filtrationEfficiencyPct: number;
  recommendation: string;
  shouldVentilate: boolean;
}

export function compareIndoorOutdoor(
  indoorPm25: number,
  outdoorPm25: number
): IndoorOutdoorComparison {
  const safeOutdoor = Math.max(0.1, outdoorPm25);
  const ioRatio = Math.round((indoorPm25 / safeOutdoor) * 100) / 100;
  const filtrationEfficiencyPct =
    indoorPm25 < safeOutdoor
      ? Math.round(((safeOutdoor - indoorPm25) / safeOutdoor) * 100)
      : 0;

  if (outdoorPm25 <= 12 && indoorPm25 > outdoorPm25 * 1.15) {
    return {
      indoorPm25,
      outdoorPm25,
      ioRatio,
      filtrationEfficiencyPct,
      shouldVentilate: true,
      recommendation:
        'Outdoor air is cleaner than indoors. Open cross-ventilation windows for 15–20 minutes to flush indoor CO2 and particulates.',
    };
  }
  if (outdoorPm25 > 35) {
    return {
      indoorPm25,
      outdoorPm25,
      ioRatio,
      filtrationEfficiencyPct,
      shouldVentilate: false,
      recommendation:
        'Elevated outdoor PM2.5 detected. Keep exterior windows sealed and switch HVAC/HEPA purifier to medium recirculation.',
    };
  }
  return {
    indoorPm25,
    outdoorPm25,
    ioRatio,
    filtrationEfficiencyPct,
    shouldVentilate: outdoorPm25 < indoorPm25,
    recommendation:
      indoorPm25 <= 12
        ? 'Indoor air filtration is performing within optimal WHO guidelines. Maintain current ventilation schedule.'
        : 'Moderate indoor particulates detected. Check kitchen exhaust or HEPA pre-filter saturation.',
  };
}
