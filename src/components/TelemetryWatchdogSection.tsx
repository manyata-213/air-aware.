import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, AlertTriangle, Home, Microscope, ShieldCheck, Trees } from 'lucide-react';
import { useAirAware } from '../context/AirAwareContext.tsx';
import { compareIndoorOutdoor } from '../utils/environmental.ts';

export const TelemetryWatchdogSection: React.FC = () => {
  const {
    stations,
    selectedStationId,
    setSelectedStationId,
    liveHistory,
    wsConnected,
    useSimulatedData,
    securityLogs,
    runDemoHmacPush,
    dustScans,
    runDustScan,
  } = useAirAware();

  const [hmacPm25, setHmacPm25] = useState('21.5');
  const [hmacResult, setHmacResult] = useState<{
    ok: boolean;
    message: string;
    signaturePreview?: string;
  } | null>(null);
  const [hmacBusy, setHmacBusy] = useState(false);

  const [dustLabel, setDustLabel] = useState('Mission Lab Intake Filter #05');
  const [dustImagePreview, setDustImagePreview] = useState(
    '/src/assets/images/dust_filter_membrane_1797067809574.jpg'
  );
  const [dustBusy, setDustBusy] = useState(false);

  const activeStation =
    stations.find((s) => s.id === selectedStationId) ??
    stations.find((s) => s.status === 'online') ??
    stations[0];

  const streamData = activeStation ? liveHistory[activeStation.id] ?? [] : [];

  // Paired Indoor vs Outdoor Stations (Mobile-First One-Handed Comparison)
  const indoorStation =
    stations.find((s) => s.environment === 'indoor') ?? stations[0];
  const outdoorStation =
    stations.find(
      (s) =>
        s.environment === 'outdoor' &&
        s.neighborhood === (indoorStation?.neighborhood ?? 'Mission District')
    ) ??
    stations.find((s) => s.environment === 'outdoor') ??
    stations[0];

  const ioComparison =
    indoorStation && outdoorStation
      ? compareIndoorOutdoor(indoorStation.pm25, outdoorStation.pm25)
      : null;

  const ioChartData =
    indoorStation && outdoorStation
      ? [
          { metric: 'PM2.5 (µg/m³)', Indoor: indoorStation.pm25, Outdoor: outdoorStation.pm25 },
          { metric: 'PM10 (µg/m³)', Indoor: indoorStation.pm10, Outdoor: outdoorStation.pm10 },
          { metric: 'NO2 (ppb)', Indoor: indoorStation.no2, Outdoor: outdoorStation.no2 },
        ]
      : [];

  const handleHmacTest = async (mode: 'valid' | 'tamper' | 'replay') => {
    setHmacBusy(true);
    const val = Number(hmacPm25) || 21.5;
    const res = await runDemoHmacPush({
      stationId: activeStation?.id || 'iot-mission-01',
      pm25: val,
      tamperPayload: mode === 'tamper',
      replayExpired: mode === 'replay',
    });
    setHmacResult(res);
    setHmacBusy(false);
  };

  const handleDustUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDustImagePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunDustAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    setDustBusy(true);
    await runDustScan({
      sampleLabel: dustLabel,
      stationId: indoorStation?.id ?? 'iot-mission-indoor-01',
      imageUrl: dustImagePreview,
    });
    setDustBusy(false);
  };

  return (
    <div className="space-y-6">
      {/* 1. Real-Time WebSocket IoT Telemetry Stream */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <span>WebSocket Telemetry</span>
              <span aria-hidden="true">·</span>
              <span
                className={`whitespace-nowrap ${
                  wsConnected ? 'text-emerald-700 font-medium' : 'text-amber-700'
                }`}
              >
                {wsConnected ? '● Connected' : '○ Reconnecting'}
              </span>
              {useSimulatedData && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap">Random-Walk Sim</span>
                </>
              )}
            </div>
            <h2 className="text-lg font-semibold text-slate-900 mt-1">
              Live IoT Sensor Stream
            </h2>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto min-w-0">
            <label htmlFor="telemetry-station-select" className="text-xs font-medium text-slate-600 shrink-0">
              Node:
            </label>
            <select
              id="telemetry-station-select"
              value={activeStation?.id ?? ''}
              onChange={(e) => setSelectedStationId(e.target.value)}
              className="flex-1 md:flex-initial min-w-0 w-full md:w-72 h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 truncate focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.status})
                </option>
              ))}
            </select>
          </div>
        </div>

        {activeStation && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 my-4">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">PM2.5</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {activeStation.pm25.toFixed(1)} <span className="text-xs font-normal text-slate-500">µg/m³</span>
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">PM10</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {activeStation.pm10.toFixed(1)} <span className="text-xs font-normal text-slate-500">µg/m³</span>
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">NO2</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {activeStation.no2.toFixed(1)} <span className="text-xs font-normal text-slate-500">ppb</span>
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">CO2</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {Math.round(activeStation.co2)} <span className="text-xs font-normal text-slate-500">ppm</span>
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 col-span-2 sm:col-span-1">
              <div className="text-xs text-slate-500">VOC</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {Math.round(activeStation.vocPpb)} <span className="text-xs font-normal text-slate-500">ppb</span>
              </div>
            </div>
          </div>
        )}

        <div className="h-64 w-full">
          {streamData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={streamData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="timeLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="pm25"
                  name="PM2.5 (µg/m³)"
                  stroke="#0f766e"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="pm10"
                  name="PM10 (µg/m³)"
                  stroke="#0284c7"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="no2"
                  name="NO2 (ppb)"
                  stroke="#d97706"
                  strokeWidth={1.8}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
              {activeStation?.status === 'offline'
                ? 'Selected node is currently offline (Watchdog maintenance required).'
                : 'Awaiting incoming WebSocket telemetry frames...'}
            </div>
          )}
        </div>
      </section>

      {/* 2. Mobile-First One-Handed Indoor vs. Outdoor Comparison */}
      {indoorStation && outdoorStation && ioComparison && (
        <section
          data-testid="indoor-outdoor-comparison"
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Indoor vs. Outdoor Air Quality Comparison
              </h3>
              <p className="text-sm text-slate-600">
                {indoorStation.name} compared against {outdoorStation.name}
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-600">
              I/O Ratio: <strong className="text-slate-900">{ioComparison.ioRatio.toFixed(2)}</strong> · Filtration:{' '}
              <strong className="text-teal-700">{ioComparison.filtrationEfficiencyPct}%</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-4">
            {/* Thumb-friendly stacked cards on mobile */}
            <div className="lg:col-span-5 grid grid-cols-2 lg:grid-cols-1 gap-3">
              <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200">
                <div className="flex items-center justify-between text-xs text-teal-900 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Home className="w-4 h-4" aria-hidden="true" />
                    Indoor Node
                  </span>
                  <span className="font-mono tabular-nums">CO2 {Math.round(indoorStation.co2)} ppm</span>
                </div>
                <div className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-2">
                  {indoorStation.pm25.toFixed(1)}{' '}
                  <span className="text-xs font-normal text-slate-600">µg/m³</span>
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  AQI {indoorStation.aqi} · VOC {Math.round(indoorStation.vocPpb)} ppb
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between text-xs text-slate-700 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Trees className="w-4 h-4" aria-hidden="true" />
                    Outdoor Node
                  </span>
                  <span className="font-mono tabular-nums">NO2 {outdoorStation.no2.toFixed(0)} ppb</span>
                </div>
                <div className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-2">
                  {outdoorStation.pm25.toFixed(1)}{' '}
                  <span className="text-xs font-normal text-slate-600">µg/m³</span>
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  AQI {outdoorStation.aqi} · RH {Math.round(outdoorStation.humidityPct)}%
                </div>
              </div>

              <div className="col-span-2 lg:col-span-1 p-3.5 rounded-lg bg-slate-900 text-white text-sm leading-snug">
                <div className="text-xs font-semibold text-teal-300 mb-1">
                  {ioComparison.shouldVentilate
                    ? '● Recommended: Open Windows'
                    : '◆ Recommended: Keep Sealed & Filter'}
                </div>
                {ioComparison.recommendation}
              </div>
            </div>

            <div className="lg:col-span-7 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ioChartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="metric" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Indoor" fill="#0f766e" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="Outdoor" fill="#64748b" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}

      {/* 3. Two-Column Bottom Row: HMAC-SHA256 Anti-Injection Verifier & Optical Dust Detection Lab */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* HMAC-SHA256 Security Verification Tester */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-700" aria-hidden="true" />
                HMAC-SHA256 IoT Payload Verification
              </h3>
              <span className="text-xs font-mono text-slate-500">POST /api/iot/ingest</span>
            </div>
            <p className="text-sm text-slate-600">
              Test how the ingestion pipeline validates ESP32 cryptographic signatures and blocks spoofed telemetry or replay attacks.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
              <div className="flex-1">
                <label htmlFor="hmac-pm25-input" className="block text-xs font-medium text-slate-700 mb-1">
                  Test PM2.5 Payload (µg/m³)
                </label>
                <input
                  id="hmac-pm25-input"
                  type="number"
                  step="0.1"
                  min="0"
                  max="500"
                  value={hmacPm25}
                  onChange={(e) => setHmacPm25(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
                />
              </div>
              <button
                type="button"
                disabled={hmacBusy}
                onClick={() => void handleHmacTest('valid')}
                className="h-11 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                Send Signed Push
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={hmacBusy}
                onClick={() => void handleHmacTest('tamper')}
                className="h-10 px-3 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-medium cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                Simulate Tampered Body Attack
              </button>
              <button
                type="button"
                disabled={hmacBusy}
                onClick={() => void handleHmacTest('replay')}
                className="h-10 px-3 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-medium cursor-pointer"
              >
                Simulate Expired Replay Attack
              </button>
            </div>

            {hmacResult && (
              <div
                role="status"
                data-testid="hmac-test-result"
                className={`p-3 rounded-lg border text-sm ${
                  hmacResult.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="font-semibold">
                  {hmacResult.ok ? '● 202 Accepted' : '✖ 401 Rejected (Data Injection Blocked)'}
                </div>
                <div className="text-xs mt-1">{hmacResult.message}</div>
                {hmacResult.signaturePreview && (
                  <div className="text-xs font-mono mt-1 opacity-80">
                    X-AirAware-Signature: {hmacResult.signaturePreview}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 pt-3">
            <div className="text-xs font-semibold text-slate-700 mb-2">
              Recent Ingestion Security Audit
            </div>
            <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 text-xs">
              {securityLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="py-2 flex items-start justify-between gap-2">
                  <div>
                    <span
                      className={`font-semibold ${
                        log.outcome === 'accepted' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {log.outcome === 'accepted' ? '● ACCEPTED' : '✖ BLOCKED'}
                    </span>{' '}
                    <span className="font-mono text-slate-700">{log.deviceId}</span>
                    <div className="text-slate-500 mt-0.5">{log.reason}</div>
                  </div>
                  <span className="font-mono tabular-nums text-slate-400 shrink-0">
                    {new Date(log.createdAt).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Dust & Filter Optical Detection Lab */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                <Microscope className="w-4 h-4 text-teal-700" aria-hidden="true" />
                Optical Dust & HEPA Filter Analyzer
              </h3>
              <span className="text-xs text-slate-500">
                {useSimulatedData ? 'Optical Sim Active' : 'Hardware CV'}
              </span>
            </div>

            <form onSubmit={handleRunDustAnalysis} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dust-sample-label" className="block text-xs font-medium text-slate-700 mb-1">
                    Filter Sample ID
                  </label>
                  <input
                    id="dust-sample-label"
                    type="text"
                    value={dustLabel}
                    onChange={(e) => setDustLabel(e.target.value)}
                    required
                    className="w-full h-11 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="dust-file-input" className="block text-xs font-medium text-slate-700 mb-1">
                    Upload Membrane Photo (Optional)
                  </label>
                  <input
                    id="dust-file-input"
                    type="file"
                    accept="image/*"
                    onChange={handleDustUpload}
                    className="w-full h-11 text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-slate-300 file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
                  />
                </div>
              </div>

              <div className="flex items-center gap-4">
                <img
                  src={dustImagePreview}
                  alt="HEPA filter membrane sample for optical dust density detection"
                  referrerPolicy="no-referrer"
                  className="w-24 h-20 object-cover rounded-lg border border-slate-200 shrink-0 bg-slate-100"
                />
                <div className="flex-1">
                  <button
                    type="submit"
                    disabled={dustBusy}
                    className="h-11 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium cursor-pointer disabled:opacity-60"
                  >
                    <Activity className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
                    {dustBusy ? 'Analyzing...' : 'Run Optical Dust Scan'}
                  </button>
                  <p className="text-xs text-slate-500 mt-1.5">
                    Quantifies surface occlusion percentage and estimates coarse PM10 loading.
                  </p>
                </div>
              </div>
            </form>
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-2">
            <div className="text-xs font-semibold text-slate-700">Latest Membrane Scans</div>
            {dustScans.slice(0, 2).map((scan) => (
              <div
                key={scan.id}
                className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-slate-900">{scan.sampleLabel}</div>
                  <div className="text-slate-600 mt-0.5">{scan.dominantClass}</div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="font-bold text-slate-900">{scan.particulateDensityPct.toFixed(1)}% load</div>
                  <div className="text-slate-500">~{scan.estimatedPm10Ugm3.toFixed(1)} µg/m³</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
