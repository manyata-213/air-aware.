import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAqiFromPm25,
  compareIndoorOutdoor,
  compute7DayRollingAndAnomalies,
  haversineDistanceKm,
  searchNeighborhoodOrStation,
} from './environmental';
import type { Station } from '../types/airaware';

const mockStations: Station[] = [
  {
    id: 'iot-mission-01',
    name: 'Mission Valencia Node',
    neighborhood: 'Mission District',
    stationType: 'community_iot',
    environment: 'outdoor',
    latitude: 37.7599,
    longitude: -122.4148,
    hardwareModel: 'ESP32-S3 + PMS5003',
    status: 'online',
    maintenanceNeeded: false,
    lastSeenAt: '2026-12-12T09:00:00.000Z',
    pm25: 14.2,
    pm10: 22.0,
    no2: 18.0,
    o3: 32.0,
    co2: 430,
    vocPpb: 120,
    temperatureC: 18.5,
    humidityPct: 55,
    aqi: 55,
  },
  {
    id: 'epa-ggp-01',
    name: 'Golden Gate Reference Station',
    neighborhood: 'Richmond District',
    stationType: 'official_epa',
    environment: 'outdoor',
    latitude: 37.7694,
    longitude: -122.4862,
    hardwareModel: 'EPA BAM-1020',
    status: 'online',
    maintenanceNeeded: false,
    lastSeenAt: '2026-12-12T09:00:00.000Z',
    pm25: 7.4,
    pm10: 14.0,
    no2: 9.0,
    o3: 29.0,
    co2: 412,
    vocPpb: 80,
    temperatureC: 16.0,
    humidityPct: 68,
    aqi: 31,
  },
];

test('calculateAqiFromPm25 follows EPA breakpoints accurately', () => {
  assert.equal(calculateAqiFromPm25(0), 0);
  assert.equal(calculateAqiFromPm25(12.0), 50);
  assert.equal(calculateAqiFromPm25(35.4), 100);
  assert.equal(calculateAqiFromPm25(55.4), 150);
});

test('searchNeighborhoodOrStation matches local sensor directly and falls back to official station with distance disclaimer', () => {
  const localMatch = searchNeighborhoodOrStation('Mission', mockStations);
  assert.ok(localMatch);
  assert.equal(localMatch.isFallbackOfficial, false);
  assert.equal(localMatch.station.id, 'iot-mission-01');
  assert.equal(localMatch.disclaimer, null);

  const fallbackMatch = searchNeighborhoodOrStation('Sunset District', mockStations);
  assert.ok(fallbackMatch);
  assert.equal(fallbackMatch.isFallbackOfficial, true);
  assert.equal(fallbackMatch.station.id, 'epa-ggp-01');
  assert.ok(fallbackMatch.distanceKm > 1.5);
  assert.ok(fallbackMatch.disclaimer?.includes('Golden Gate Reference Station'));
});

test('haversineDistanceKm computes realistic kilometer distances', () => {
  const dist = haversineDistanceKm(37.7599, -122.4148, 37.7694, -122.4862);
  assert.ok(dist > 6.0 && dist < 7.0);
});

test('compute7DayRollingAndAnomalies detects spike anomalies and generates Tuesday morning AI insight', () => {
  const samples = [];
  const start = new Date('2026-12-06T00:00:00.000Z').getTime(); // Sunday
  for (let h = 0; h < 72; h++) {
    const dt = new Date(start + h * 3600000);
    const isTueMorning = dt.getUTCDay() === 2 && dt.getUTCHours() >= 7 && dt.getUTCHours() <= 10;
    samples.push({
      timestamp: dt.toISOString(),
      pm25: isTueMorning ? 48.0 : 12.0,
    });
  }

  const result = compute7DayRollingAndAnomalies(samples, 'Mission District');
  assert.ok(result.anomalyCount >= 1);
  assert.ok(result.aiInsight.includes('Mission District'));
  assert.ok(result.aiInsight.includes('Tuesday mornings'));
});

test('compareIndoorOutdoor evaluates filtration efficiency and ventilation guidance', () => {
  const res = compareIndoorOutdoor(8.5, 42.0);
  assert.equal(res.shouldVentilate, false);
  assert.ok(res.filtrationEfficiencyPct >= 75);
});
