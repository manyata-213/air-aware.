import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  DustScan,
  EcoActivityType,
  EcoSubmission,
  LeaderboardEntry,
  NeighborhoodSearchResult,
  PollutionReport,
  ReportCategory,
  ReportSeverity,
  SecurityAuditLog,
  Station,
  UserProfile,
  UserRole,
  WatchdogEvent,
} from '../types/airaware.ts';

export type WorkspaceSection =
  | 'overview'
  | 'telemetry'
  | 'trends'
  | 'community'
  | 'science';

export interface LiveTickSample {
  timeLabel: string;
  pm25: number;
  pm10: number;
  no2: number;
  co2: number;
  vocPpb: number;
}

interface AirAwareContextValue {
  activeSection: WorkspaceSection;
  setActiveSection: (s: WorkspaceSection) => void;
  stations: Station[];
  selectedStationId: string;
  setSelectedStationId: (id: string) => void;
  liveHistory: Record<string, LiveTickSample[]>;
  wsConnected: boolean;
  useSimulatedData: boolean;
  searchResult: NeighborhoodSearchResult | null;
  searchNeighborhood: (query: string) => Promise<NeighborhoodSearchResult | null>;
  clearSearch: () => void;
  reports: PollutionReport[];
  submitReport: (input: {
    title: string;
    category: ReportCategory;
    severity: ReportSeverity;
    description: string;
    neighborhood: string;
    latitude: number;
    longitude: number;
    measuredPm25?: number | null;
    imageUrl?: string | null;
    reporterName?: string;
  }) => Promise<{ ok: boolean; error?: string; report?: PollutionReport }>;
  ecoSubmissions: EcoSubmission[];
  leaderboard: LeaderboardEntry[];
  submitEcoActivity: (input: {
    activityType: EcoActivityType;
    title: string;
    notes: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  verifyEcoSubmission: (
    id: string,
    decision: 'approved' | 'rejected'
  ) => Promise<{ ok: boolean; error?: string }>;
  watchdogEvents: WatchdogEvent[];
  restoreWatchdogStation: (stationId: string) => Promise<{ ok: boolean; error?: string }>;
  simulateStaleStation: (stationId: string) => Promise<{ ok: boolean; error?: string }>;
  securityLogs: SecurityAuditLog[];
  runDemoHmacPush: (opts: {
    stationId: string;
    pm25: number;
    tamperPayload?: boolean;
    replayExpired?: boolean;
  }) => Promise<{ ok: boolean; message: string; signaturePreview?: string }>;
  dustScans: DustScan[];
  runDustScan: (input: {
    sampleLabel: string;
    stationId: string;
    imageUrl?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  user: UserProfile | null;
  authToken: string | null;
  adminStatus: { claimed: boolean; envConfigured: boolean };
  loginUser: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerUser: (input: {
    name: string;
    email: string;
    password: string;
    neighborhood: string;
    role: 'citizen' | 'researcher';
  }) => Promise<{ ok: boolean; error?: string }>;
  claimAdmin: (passcode: string) => Promise<{ ok: boolean; error?: string }>;
  loginAdmin: (passcode: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  refreshAllData: () => Promise<void>;
  isLoading: boolean;
}

const AirAwareContext = createContext<AirAwareContextValue | null>(null);

export const AirAwareProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('overview');
  const [stations, setStations] = useState<Station[]>([]);
  const [selectedStationId, setSelectedStationId] = useState<string>('iot-mission-01');
  const [liveHistory, setLiveHistory] = useState<Record<string, LiveTickSample[]>>({});
  const [wsConnected, setWsConnected] = useState(false);
  const [useSimulatedData, setUseSimulatedData] = useState(true);
  const [searchResult, setSearchResult] = useState<NeighborhoodSearchResult | null>(null);
  const [reports, setReports] = useState<PollutionReport[]>([]);
  const [ecoSubmissions, setEcoSubmissions] = useState<EcoSubmission[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [watchdogEvents, setWatchdogEvents] = useState<WatchdogEvent[]>([]);
  const [securityLogs, setSecurityLogs] = useState<SecurityAuditLog[]>([]);
  const [dustScans, setDustScans] = useState<DustScan[]>([]);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<{ claimed: boolean; envConfigured: boolean }>({
    claimed: false,
    envConfigured: false,
  });
  const [isLoading, setIsLoading] = useState(true);

  const appendLiveTicks = useCallback((incomingStations: Station[]) => {
    const label = new Date().toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    setLiveHistory((prev) => {
      const next = { ...prev };
      for (const s of incomingStations) {
        if (s.status !== 'online') continue;
        const arr = next[s.id] ? [...next[s.id]] : [];
        arr.push({
          timeLabel: label,
          pm25: s.pm25,
          pm10: s.pm10,
          no2: s.no2,
          co2: s.co2,
          vocPpb: s.vocPpb,
        });
        if (arr.length > 30) arr.shift();
        next[s.id] = arr;
      }
      return next;
    });
  }, []);

  const mergeStations = useCallback((incoming: Station[]) => {
    setStations((prev) => {
      if (prev.length === 0) return incoming;
      const map = new Map(prev.map((s) => [s.id, s]));
      for (const st of incoming) {
        map.set(st.id, st);
      }
      return Array.from(map.values());
    });
  }, []);

  const refreshAllData = useCallback(async () => {
    try {
      const [stRes, repRes, ecoRes, wdRes, secRes, dustRes, admRes] = await Promise.all([
        fetch('/api/stations'),
        fetch('/api/reports'),
        fetch('/api/eco/leaderboard'),
        fetch('/api/admin/watchdog'),
        fetch('/api/iot/security-logs'),
        fetch('/api/dust-scans'),
        fetch('/api/auth/admin-status'),
      ]);

      if (stRes.ok) {
        const stJson = await stRes.json();
        setStations(stJson.stations ?? []);
        setUseSimulatedData(Boolean(stJson.useSimulatedData));
        appendLiveTicks(stJson.stations ?? []);
      }
      if (repRes.ok) {
        const repJson = await repRes.json();
        setReports(repJson.reports ?? []);
      }
      if (ecoRes.ok) {
        const ecoJson = await ecoRes.json();
        setLeaderboard(ecoJson.leaderboard ?? []);
        setEcoSubmissions(ecoJson.submissions ?? []);
      }
      if (wdRes.ok) {
        const wdJson = await wdRes.json();
        setWatchdogEvents(wdJson.events ?? []);
      }
      if (secRes.ok) {
        const secJson = await secRes.json();
        setSecurityLogs(secJson.logs ?? []);
      }
      if (dustRes.ok) {
        const dustJson = await dustRes.json();
        setDustScans(dustJson.scans ?? []);
      }
      if (admRes.ok) {
        const admJson = await admRes.json();
        setAdminStatus({
          claimed: Boolean(admJson.claimed),
          envConfigured: Boolean(admJson.envConfigured),
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, [appendLiveTicks]);

  useEffect(() => {
    void refreshAllData();
  }, [refreshAllData]);

  // WebSocket Real-Time IoT Stream with auto-reconnect
  const wsRef = useRef<WebSocket | null>(null);
  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            payload: Record<string, unknown>;
          };
          if (msg.type === 'init') {
            const initStations = (msg.payload.stations as Station[]) ?? [];
            if (initStations.length > 0) {
              setStations(initStations);
              appendLiveTicks(initStations);
            }
            if (Array.isArray(msg.payload.watchdogEvents)) {
              setWatchdogEvents(msg.payload.watchdogEvents as WatchdogEvent[]);
            }
          } else if (msg.type === 'sensor:tick') {
            const tickStations = (msg.payload.stations as Station[]) ?? [];
            mergeStations(tickStations);
            appendLiveTicks(tickStations);
          } else if (msg.type === 'sensor:status') {
            if (Array.isArray(msg.payload.stations)) {
              setStations(msg.payload.stations as Station[]);
            } else if (typeof msg.payload.stationId === 'string') {
              setStations((prev) =>
                prev.map((s) =>
                  s.id === msg.payload.stationId
                    ? {
                        ...s,
                        status: msg.payload.status as Station['status'],
                        maintenanceNeeded: Boolean(msg.payload.maintenanceNeeded),
                      }
                    : s
                )
              );
            }
          } else if (msg.type === 'report:created' && msg.payload.report) {
            const incoming = msg.payload.report as PollutionReport;
            setReports((prev) =>
              prev.some((r) => r.id === incoming.id) ? prev : [incoming, ...prev]
            );
          } else if (msg.type === 'eco:submitted' && msg.payload.submission) {
            const sub = msg.payload.submission as EcoSubmission;
            setEcoSubmissions((prev) =>
              prev.some((s) => s.id === sub.id) ? prev : [sub, ...prev]
            );
          } else if (msg.type === 'eco:verified') {
            if (Array.isArray(msg.payload.leaderboard)) {
              setLeaderboard(msg.payload.leaderboard as LeaderboardEntry[]);
            }
            if (Array.isArray(msg.payload.submissions)) {
              setEcoSubmissions(msg.payload.submissions as EcoSubmission[]);
            }
          } else if (msg.type === 'security:audit' && Array.isArray(msg.payload.logs)) {
            setSecurityLogs(msg.payload.logs as SecurityAuditLog[]);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByUnmount) {
          reconnectTimer = setTimeout(connect, 2000);
        }
      };
    };

    connect();
    return () => {
      closedByUnmount = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [appendLiveTicks, mergeStations]);

  const searchNeighborhood = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResult(null);
      return null;
    }
    const res = await fetch(`/api/stations/search?q=${encodeURIComponent(trimmed)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as NeighborhoodSearchResult;
    setSearchResult(data);
    setSelectedStationId(data.station.id);
    return data;
  }, []);

  const clearSearch = useCallback(() => {
    setSearchResult(null);
  }, []);

  const submitReport = useCallback(
    async (input: {
      title: string;
      category: ReportCategory;
      severity: ReportSeverity;
      description: string;
      neighborhood: string;
      latitude: number;
      longitude: number;
      measuredPm25?: number | null;
      imageUrl?: string | null;
      reporterName?: string;
    }) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers,
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error ?? 'Failed to submit report.' };
      if (data.report) {
        setReports((prev) =>
          prev.some((r) => r.id === data.report.id) ? prev : [data.report, ...prev]
        );
      }
      return { ok: true, report: data.report as PollutionReport };
    },
    [authToken]
  );

  const submitEcoActivity = useCallback(
    async (input: { activityType: EcoActivityType; title: string; notes: string }) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/eco/submissions', {
        method: 'POST',
        headers,
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error ?? 'Failed to submit activity.' };
      if (data.submission) {
        setEcoSubmissions((prev) =>
          prev.some((s) => s.id === data.submission.id) ? prev : [data.submission, ...prev]
        );
      }
      return { ok: true };
    },
    [authToken]
  );

  const verifyEcoSubmission = useCallback(
    async (id: string, decision: 'approved' | 'rejected') => {
      if (!authToken) return { ok: false, error: 'Admin sign-in required.' };
      const res = await fetch(`/api/eco/submissions/${id}/verify`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error ?? 'Verification failed.' };
      if (data.leaderboard) setLeaderboard(data.leaderboard);
      if (data.submissions) setEcoSubmissions(data.submissions);
      return { ok: true };
    },
    [authToken]
  );

  const restoreWatchdogStation = useCallback(
    async (stationId: string) => {
      if (!authToken) return { ok: false, error: 'Admin sign-in required.' };
      const res = await fetch(`/api/admin/watchdog/${stationId}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error ?? 'Failed to restore station.' };
      if (data.stations) setStations(data.stations);
      if (data.events) setWatchdogEvents(data.events);
      return { ok: true };
    },
    [authToken]
  );

  const simulateStaleStation = useCallback(
    async (stationId: string) => {
      if (!authToken) return { ok: false, error: 'Admin sign-in required.' };
      const res = await fetch(`/api/admin/watchdog/${stationId}/simulate-stale`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error ?? 'Failed to simulate stale sensor.' };
      if (data.stations) setStations(data.stations);
      if (data.events) setWatchdogEvents(data.events);
      return { ok: true };
    },
    [authToken]
  );

  const runDemoHmacPush = useCallback(
    async (opts: {
      stationId: string;
      pm25: number;
      tamperPayload?: boolean;
      replayExpired?: boolean;
    }) => {
      const res = await fetch('/api/iot/verify-demo-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(opts),
      });
      const data = await res.json();
      const secRes = await fetch('/api/iot/security-logs');
      if (secRes.ok) {
        const secJson = await secRes.json();
        setSecurityLogs(secJson.logs ?? []);
      }
      if (!res.ok) {
        return {
          ok: false,
          message: data.error ?? 'Rejected by HMAC verification.',
          signaturePreview: data.signaturePreview,
        };
      }
      return {
        ok: true,
        message: `Accepted ESP32 frame for ${data.stationId} (AQI ${data.aqi}).`,
        signaturePreview: data.signaturePreview,
      };
    },
    []
  );

  const runDustScan = useCallback(
    async (input: { sampleLabel: string; stationId: string; imageUrl?: string }) => {
      const res = await fetch('/api/dust-scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error ?? 'Scan failed.' };
      if (data.scan) setDustScans((prev) => [data.scan, ...prev]);
      return { ok: true };
    },
    []
  );

  const loginUser = useCallback(async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error ?? 'Login failed.' };
    setAuthToken(data.token);
    setUser(data.user);
    return { ok: true };
  }, []);

  const registerUser = useCallback(
    async (input: {
      name: string;
      email: string;
      password: string;
      neighborhood: string;
      role: 'citizen' | 'researcher';
    }) => {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error ?? 'Registration failed.' };
      setAuthToken(data.token);
      setUser(data.user);
      return { ok: true };
    },
    []
  );

  const claimAdmin = useCallback(async (passcode: string) => {
    const res = await fetch('/api/auth/admin-claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error ?? 'Failed to claim admin access.' };
    setAuthToken(data.token);
    setUser(data.user);
    setAdminStatus({ claimed: true, envConfigured: false });
    return { ok: true };
  }, []);

  const loginAdmin = useCallback(async (passcode: string) => {
    const res = await fetch('/api/auth/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error ?? 'Invalid admin passcode.' };
    setAuthToken(data.token);
    setUser(data.user);
    return { ok: true };
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
  }, []);

  const value = useMemo<AirAwareContextValue>(
    () => ({
      activeSection,
      setActiveSection,
      stations,
      selectedStationId,
      setSelectedStationId,
      liveHistory,
      wsConnected,
      useSimulatedData,
      searchResult,
      searchNeighborhood,
      clearSearch,
      reports,
      submitReport,
      ecoSubmissions,
      leaderboard,
      submitEcoActivity,
      verifyEcoSubmission,
      watchdogEvents,
      restoreWatchdogStation,
      simulateStaleStation,
      securityLogs,
      runDemoHmacPush,
      dustScans,
      runDustScan,
      user,
      authToken,
      adminStatus,
      loginUser,
      registerUser,
      claimAdmin,
      loginAdmin,
      logout,
      refreshAllData,
      isLoading,
    }),
    [
      activeSection,
      stations,
      selectedStationId,
      liveHistory,
      wsConnected,
      useSimulatedData,
      searchResult,
      searchNeighborhood,
      clearSearch,
      reports,
      submitReport,
      ecoSubmissions,
      leaderboard,
      submitEcoActivity,
      verifyEcoSubmission,
      watchdogEvents,
      restoreWatchdogStation,
      simulateStaleStation,
      securityLogs,
      runDemoHmacPush,
      dustScans,
      runDustScan,
      user,
      authToken,
      adminStatus,
      loginUser,
      registerUser,
      claimAdmin,
      loginAdmin,
      logout,
      refreshAllData,
      isLoading,
    ]
  );

  return <AirAwareContext.Provider value={value}>{children}</AirAwareContext.Provider>;
};

export function useAirAware(): AirAwareContextValue {
  const ctx = useContext(AirAwareContext);
  if (!ctx) throw new Error('useAirAware must be used within AirAwareProvider');
  return ctx;
}
