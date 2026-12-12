import React, { useEffect, useState } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Sparkles, TrendingUp } from 'lucide-react';
import { useAirAware } from '../context/AirAwareContext.tsx';
import type { TrendAnalysisResponse } from '../types/airaware.ts';

export const TrendsInsightsSection: React.FC = () => {
  const { stations, selectedStationId, setSelectedStationId } = useAirAware();
  const [trendData, setTrendData] = useState<TrendAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeId = selectedStationId || stations[0]?.id || 'iot-mission-01';

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/trends?stationId=${encodeURIComponent(activeId)}`);
        if (!res.ok) throw new Error('Unable to load 7-day trend dataset.');
        const data = (await res.json()) as TrendAnalysisResponse;
        if (!cancelled) setTrendData(data);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load trends.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  const chartSeries =
    trendData?.series.map((pt) => ({
      ...pt,
      anomalyPm25: pt.isAnomaly ? pt.pm25 : null,
    })) ?? [];

  const anomaliesOnly = trendData?.series.filter((p) => p.isAnomaly) ?? [];

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 inline-flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-teal-700" aria-hidden="true" />
              7-Day Rolling Average & Anomaly Detection
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Compares hourly PM2.5 readings against a 7-day rolling baseline to surface statistically significant pollution spikes.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="trends-station-select" className="text-xs font-medium text-slate-600">
              Station:
            </label>
            <select
              id="trends-station-select"
              value={activeId}
              onChange={(e) => setSelectedStationId(e.target.value)}
              className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.neighborhood})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* AI Insight Callout */}
        {trendData && (
          <div
            data-testid="ai-insight-banner"
            className="mt-4 p-4 rounded-xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                AI Pattern Insight · {trendData.neighborhood}
              </div>
              <p className="text-sm sm:text-base font-medium leading-snug">
                {trendData.aiInsight}
              </p>
            </div>
            <div className="flex items-center gap-5 shrink-0 font-mono tabular-nums text-xs border-t sm:border-t-0 sm:border-l border-slate-700 pt-3 sm:pt-0 sm:pl-5">
              <div>
                <div className="text-slate-400">7D Baseline</div>
                <div className="text-base font-bold text-white">{trendData.baselinePm25.toFixed(1)} µg/m³</div>
              </div>
              <div>
                <div className="text-slate-400">Anomalies</div>
                <div className="text-base font-bold text-amber-300">{trendData.anomalyCount} spikes</div>
              </div>
            </div>
          </div>
        )}

        {/* Dual-Series Chart */}
        <div className="mt-5 h-80 w-full">
          {loading ? (
            <div className="h-full flex items-center justify-center bg-slate-50 rounded-lg border border-slate-200 text-sm text-slate-500">
              Computing 7-day rolling baseline and z-score anomalies...
            </div>
          ) : error ? (
            <div className="h-full flex items-center justify-center bg-rose-50 rounded-lg border border-rose-200 text-sm text-rose-700">
              {error}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartSeries} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  minTickGap={28}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                />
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
                  name="Hourly PM2.5 (µg/m³)"
                  stroke="#0284c7"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="rollingAvg7d"
                  name="7-Day Rolling Average"
                  stroke="#0f172a"
                  strokeDasharray="5 4"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Scatter
                  dataKey="anomalyPm25"
                  name="Flagged Anomaly (z ≥ 1.65)"
                  fill="#dc2626"
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Flagged Anomaly Log Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Detected Anomaly Windows (Z-Score ≥ 1.65)
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Peak Window: {trendData?.peakWindow ?? '—'}
          </span>
        </div>
        {anomaliesOnly.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 text-center">
            No abnormal particulate spikes exceeded the 7-day rolling threshold for this station.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Window (UTC)</th>
                  <th className="py-2.5 px-4 font-medium text-right">Measured PM2.5</th>
                  <th className="py-2.5 px-4 font-medium text-right">7D Rolling Avg</th>
                  <th className="py-2.5 px-4 font-medium text-right">Z-Score</th>
                  <th className="py-2.5 px-4 font-medium text-right">AQI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {anomaliesOnly.slice(0, 12).map((pt) => (
                  <tr key={pt.timestamp} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800">{pt.label}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-rose-700">
                      {pt.pm25.toFixed(1)} µg/m³
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {pt.rollingAvg7d.toFixed(1)} µg/m³
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      +{pt.zScore.toFixed(2)}σ
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {pt.aqi}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
