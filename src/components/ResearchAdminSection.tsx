import React, { useEffect, useState } from 'react';
import {
  Check,
  Database,
  Download,
  FileCode2,
  Lock,
  RefreshCw,
  Shield,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAirAware } from '../context/AirAwareContext.tsx';
import type { UserRole } from '../types/airaware.ts';

interface DatasetRow {
  id: number;
  stationId: string;
  stationName: string;
  neighborhood: string;
  recordedAt: string;
  pm25: number;
  pm10: number;
  no2: number;
  co2: number;
  aqi: number;
  signatureVerified: boolean;
}

interface ManagedUserRow {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  neighborhood: string;
  ecoPoints: number;
}

export const ResearchAdminSection: React.FC = () => {
  const {
    stations,
    watchdogEvents,
    ecoSubmissions,
    verifyEcoSubmission,
    restoreWatchdogStation,
    simulateStaleStation,
    user,
    authToken,
    adminStatus,
    claimAdmin,
    loginAdmin,
  } = useAirAware();

  const [subTab, setSubTab] = useState<'citizen-science' | 'iot-docs' | 'admin'>('citizen-science');

  // Citizen Science State
  const [stationFilter, setStationFilter] = useState<string>('all');
  const [datasetRows, setDatasetRows] = useState<DatasetRow[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [datasetLoading, setDatasetLoading] = useState(false);

  // ESP32 Docs State
  const [iotDocsMarkdown, setIotDocsMarkdown] = useState('');

  // Admin Console Auth & Users State
  const [adminPassInput, setAdminPassInput] = useState('');
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);
  const [adminAuthBusy, setAdminAuthBusy] = useState(false);
  const [managedUsers, setManagedUsers] = useState<ManagedUserRow[]>([]);
  const [adminActionMsg, setAdminActionMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadDatasets = async () => {
      setDatasetLoading(true);
      const res = await fetch(
        `/api/citizen-science/datasets?stationId=${encodeURIComponent(stationFilter)}&limit=40`
      );
      if (res.ok && !cancelled) {
        const json = await res.json();
        setDatasetRows(json.rows ?? []);
        setTotalCount(Number(json.totalCount ?? 0));
      }
      if (!cancelled) setDatasetLoading(false);
    };
    void loadDatasets();
    return () => {
      cancelled = true;
    };
  }, [stationFilter]);

  useEffect(() => {
    if (subTab !== 'iot-docs' || iotDocsMarkdown) return;
    fetch('/api/docs/iot')
      .then((r) => r.json())
      .then((d) => setIotDocsMarkdown(d.markdown ?? ''))
      .catch(() => {});
  }, [subTab, iotDocsMarkdown]);

  useEffect(() => {
    if (user?.role !== 'admin' || !authToken) return;
    fetch('/api/admin/users', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((r) => (r.ok ? r.json() : { users: [] }))
      .then((d) => setManagedUsers(d.users ?? []))
      .catch(() => {});
  }, [user?.role, authToken]);

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminAuthError(null);
    setAdminAuthBusy(true);
    const res = adminStatus.claimed
      ? await loginAdmin(adminPassInput)
      : await claimAdmin(adminPassInput);
    setAdminAuthBusy(false);
    if (!res.ok) {
      setAdminAuthError(res.error ?? 'Authentication failed.');
    } else {
      setAdminPassInput('');
    }
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    if (!authToken) return;
    const res = await fetch(`/api/admin/users/${userId}/role`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      setManagedUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
      setAdminActionMsg('Updated user role permissions.');
    }
  };

  const pendingEco = ecoSubmissions.filter((s) => s.status === 'pending');
  const flaggedStations = stations.filter((s) => s.maintenanceNeeded || s.status === 'offline');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setSubTab('citizen-science')}
          className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'citizen-science'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Citizen Science Portal & CSV
        </button>
        <button
          type="button"
          onClick={() => setSubTab('iot-docs')}
          className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'iot-docs'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          ESP32 IoT Payload Docs
        </button>
        <button
          type="button"
          onClick={() => setSubTab('admin')}
          className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'admin'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Admin Console ({flaggedStations.length + pendingEco.length} active)
        </button>
      </div>

      {subTab === 'citizen-science' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 inline-flex items-center gap-2">
                <Database className="w-5 h-5 text-teal-700" aria-hidden="true" />
                Citizen Science Open Telemetry Portal
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Inspect calibrated community & EPA station archives ({totalCount.toLocaleString()} total rows) and export RFC-4180 CSV datasets for research.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="csv-station-filter" className="sr-only">
                Filter station dataset
              </label>
              <select
                id="csv-station-filter"
                value={stationFilter}
                onChange={(e) => setStationFilter(e.target.value)}
                className="h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="all">All Monitoring Stations</option>
                {stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <a
                href={`/api/citizen-science/export.csv?stationId=${encodeURIComponent(stationFilter)}`}
                download
                className="h-11 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Download CSV
              </a>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Timestamp (UTC)</th>
                  <th className="py-2.5 px-4 font-medium">Station</th>
                  <th className="py-2.5 px-4 font-medium">Neighborhood</th>
                  <th className="py-2.5 px-4 font-medium text-right">PM2.5</th>
                  <th className="py-2.5 px-4 font-medium text-right">PM10</th>
                  <th className="py-2.5 px-4 font-medium text-right">NO2</th>
                  <th className="py-2.5 px-4 font-medium text-right">CO2</th>
                  <th className="py-2.5 px-4 font-medium text-right">AQI</th>
                  <th className="py-2.5 px-4 font-medium">HMAC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {datasetLoading ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-500">
                      Loading scientific archive...
                    </td>
                  </tr>
                ) : (
                  datasetRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                        {row.recordedAt.replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{row.stationName}</td>
                      <td className="py-2.5 px-4 text-slate-600">{row.neighborhood}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.pm25.toFixed(1)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.pm10.toFixed(1)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.no2.toFixed(1)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{Math.round(row.co2)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{row.aqi}</td>
                      <td className="py-2.5 px-4 text-emerald-700 font-mono">
                        {row.signatureVerified ? 'VERIFIED' : 'UNVERIFIED'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subTab === 'iot-docs' && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-lg font-semibold text-slate-900 inline-flex items-center gap-2">
              <FileCode2 className="w-5 h-5 text-teal-700" aria-hidden="true" />
              /docs/api-iot.md — ESP32 Ingestion Specification
            </h2>
            <span className="text-xs font-mono text-slate-500">HMAC-SHA256 · WebSockets</span>
          </div>
          <pre className="p-4 rounded-xl bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed whitespace-pre-wrap">
            {iotDocsMarkdown || 'Loading /docs/api-iot.md...'}
          </pre>
        </section>
      )}

      {subTab === 'admin' && (
        <div className="space-y-6">
          {user?.role !== 'admin' ? (
            <section className="max-w-lg bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-base">
                <Lock className="w-5 h-5 text-teal-700" aria-hidden="true" />
                {adminStatus.claimed
                  ? 'Administrator Sign In'
                  : 'Initial Administrator Setup'}
              </div>
              <p className="text-sm text-slate-600">
                {adminStatus.claimed
                  ? 'Enter your administrator passcode to unlock the Watchdog Maintenance Console, Eco Verification Queue, and User Role Controls.'
                  : 'Set an administrator passcode (6+ characters) to claim ownership of the Watchdog Maintenance Console and Eco Verification Queue.'}
              </p>

              <form onSubmit={handleAdminAuth} className="space-y-3">
                <div>
                  <label htmlFor="admin-passcode-input" className="block text-xs font-medium text-slate-700 mb-1">
                    {adminStatus.claimed ? 'Administrator Passcode' : 'Choose Administrator Passcode'}
                  </label>
                  <input
                    id="admin-passcode-input"
                    type="password"
                    required
                    minLength={6}
                    value={adminPassInput}
                    onChange={(e) => setAdminPassInput(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full h-11 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                {adminAuthError && (
                  <p className="text-sm text-rose-700" role="alert">
                    {adminAuthError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={adminAuthBusy}
                  className="h-11 px-5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium cursor-pointer disabled:opacity-60"
                >
                  {adminAuthBusy
                    ? 'Verifying...'
                    : adminStatus.claimed
                      ? 'Unlock Admin Console'
                      : 'Claim Admin Access'}
                </button>
              </form>
            </section>
          ) : (
            <>
              {adminActionMsg && (
                <div role="status" className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
                  {adminActionMsg}
                </div>
              )}

              {/* 1. IoT Watchdog Maintenance Monitor */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                      <Wrench className="w-4 h-4 text-amber-600" aria-hidden="true" />
                      IoT Watchdog & 15-Minute Maintenance Monitor
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Sensors silent for ≥ 15 minutes automatically switch to Offline and raise a Maintenance Needed flag.
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-600">
                    {flaggedStations.length} flagged
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                      <tr>
                        <th className="py-2.5 px-4 font-medium">Sensor Node</th>
                        <th className="py-2.5 px-4 font-medium">Status</th>
                        <th className="py-2.5 px-4 font-medium">Watchdog Flag</th>
                        <th className="py-2.5 px-4 font-medium">Last Heartbeat</th>
                        <th className="py-2.5 px-4 font-medium text-right">Admin Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stations
                        .filter((s) => s.stationType === 'community_iot')
                        .map((s) => (
                          <tr key={s.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-medium text-slate-900">
                              {s.name}
                              <div className="text-xs text-slate-500 font-normal">{s.hardwareModel}</div>
                            </td>
                            <td className="py-2.5 px-4 text-xs">
                              {s.status === 'online' ? (
                                <span className="text-emerald-700 font-semibold">● Online</span>
                              ) : (
                                <span className="text-rose-700 font-semibold">✖ Offline</span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-xs">
                              {s.maintenanceNeeded ? (
                                <span className="text-amber-800 font-semibold">
                                  ▲ Maintenance Needed
                                </span>
                              ) : (
                                <span className="text-slate-500">Nominal</span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-600">
                              {new Date(s.lastSeenAt).toLocaleTimeString()}
                            </td>
                            <td className="py-2.5 px-4 text-right space-x-2">
                              {s.status === 'offline' || s.maintenanceNeeded ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const r = await restoreWatchdogStation(s.id);
                                    if (r.ok) setAdminActionMsg(`Restored ${s.name} to Online.`);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                                  Mark Serviced
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const r = await simulateStaleStation(s.id);
                                    if (r.ok) {
                                      setAdminActionMsg(
                                        `Simulated 20-min heartbeat timeout on ${s.name}; Watchdog flagged Offline.`
                                      );
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                                >
                                  Test 15m Timeout
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>

                {watchdogEvents.length > 0 && (
                  <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 space-y-1">
                    <div className="font-semibold text-slate-700">Recent Watchdog Log</div>
                    {watchdogEvents.slice(0, 3).map((ev) => (
                      <div key={ev.id} className="flex justify-between font-mono tabular-nums">
                        <span>
                          {ev.stationName} · {ev.eventType} ({ev.minutesSinceLastPush}m silent)
                        </span>
                        <span>{new Date(ev.createdAt).toLocaleTimeString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 2. Eco-Leaderboard Verification Queue */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                      <Shield className="w-4 h-4 text-teal-700" aria-hidden="true" />
                      Eco-Leaderboard Verification Queue
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Green Activity points remain uncredited until explicitly approved here.
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-600">
                    {pendingEco.length} pending
                  </span>
                </div>

                {pendingEco.length === 0 ? (
                  <div className="p-6 text-sm text-slate-500 text-center">
                    All community Green Activity submissions have been reviewed.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {pendingEco.map((sub) => (
                      <div
                        key={sub.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div>
                          <div className="text-xs text-slate-500">
                            {sub.userName} · {sub.activityType.replace(/_/g, ' ')} ·{' '}
                            <span className="font-mono tabular-nums font-semibold text-teal-700">
                              +{sub.pointsRequested} pts
                            </span>
                          </div>
                          <div className="font-semibold text-slate-900 text-sm mt-0.5">
                            {sub.title}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">{sub.notes}</div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await verifyEcoSubmission(sub.id, 'approved');
                              if (r.ok) {
                                setAdminActionMsg(
                                  `Approved "${sub.title}" (+${sub.pointsRequested} pts awarded to ${sub.userName}).`
                                );
                              }
                            }}
                            className="h-10 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            Approve & Award
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await verifyEcoSubmission(sub.id, 'rejected');
                              if (r.ok) setAdminActionMsg(`Rejected "${sub.title}".`);
                            }}
                            className="h-10 px-3.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 3. User Management */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-200">
                  <h3 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                    <Users className="w-4 h-4 text-slate-700" aria-hidden="true" />
                    Registered Community & Researcher Directory
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                      <tr>
                        <th className="py-2.5 px-4 font-medium">Name</th>
                        <th className="py-2.5 px-4 font-medium">Email</th>
                        <th className="py-2.5 px-4 font-medium">Neighborhood</th>
                        <th className="py-2.5 px-4 font-medium text-right">Eco Points</th>
                        <th className="py-2.5 px-4 font-medium">Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {managedUsers.map((u) => (
                        <tr key={u.id}>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{u.name}</td>
                          <td className="py-2.5 px-4 font-mono text-xs text-slate-600">{u.email}</td>
                          <td className="py-2.5 px-4 text-slate-600">{u.neighborhood}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">{u.ecoPoints}</td>
                          <td className="py-2.5 px-4">
                            <label htmlFor={`role-${u.id}`} className="sr-only">
                              Role for {u.name}
                            </label>
                            <select
                              id={`role-${u.id}`}
                              value={u.role}
                              onChange={(e) => void handleRoleChange(u.id, e.target.value as UserRole)}
                              className="h-9 px-2 rounded border border-slate-300 bg-white text-xs"
                            >
                              <option value="citizen">citizen</option>
                              <option value="researcher">researcher</option>
                              <option value="admin">admin</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
};
