export type UserRole = 'citizen' | 'researcher' | 'admin';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  neighborhood: string;
  ecoPoints: number;
}

export type StationType = 'community_iot' | 'official_epa';
export type EnvironmentType = 'outdoor' | 'indoor';
export type StationStatus = 'online' | 'offline' | 'maintenance';

export interface Station {
  id: string;
  name: string;
  neighborhood: string;
  stationType: StationType;
  environment: EnvironmentType;
  latitude: number;
  longitude: number;
  hardwareModel: string;
  status: StationStatus;
  maintenanceNeeded: boolean;
  lastSeenAt: string;
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
  co2: number;
  vocPpb: number;
  temperatureC: number;
  humidityPct: number;
  aqi: number;
}

export interface SensorReadingPoint {
  id?: number;
  stationId: string;
  recordedAt: string;
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
  co2: number;
  vocPpb: number;
  temperatureC: number;
  humidityPct: number;
  aqi: number;
  isSimulated: boolean;
  signatureVerified: boolean;
}

export interface TrendDataPoint {
  timestamp: string;
  label: string;
  pm25: number;
  rollingAvg7d: number;
  aqi: number;
  isAnomaly: boolean;
  zScore: number;
}

export interface TrendAnalysisResponse {
  stationId: string;
  stationName: string;
  neighborhood: string;
  aiInsight: string;
  anomalyCount: number;
  baselinePm25: number;
  peakWindow: string;
  series: TrendDataPoint[];
}

export type ReportCategory =
  | 'vehicle_exhaust'
  | 'construction_dust'
  | 'industrial_plume'
  | 'open_burning'
  | 'chemical_odor';

export type ReportSeverity = 'low' | 'moderate' | 'high' | 'critical';
export type ReportStatus = 'submitted' | 'under_review' | 'dispatched' | 'resolved';

export interface PollutionReport {
  id: string;
  reporterId?: string | null;
  reporterName: string;
  title: string;
  category: ReportCategory;
  severity: ReportSeverity;
  description: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  imageUrl: string | null;
  measuredPm25: number | null;
  status: ReportStatus;
  createdAt: string;
}

export type EcoActivityType =
  | 'bike_commute'
  | 'tree_planting'
  | 'solar_audit'
  | 'filter_maintenance'
  | 'transit_week';

export type EcoSubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface EcoSubmission {
  id: string;
  userId: string;
  userName: string;
  activityType: EcoActivityType;
  title: string;
  notes: string;
  pointsRequested: number;
  status: EcoSubmissionStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  neighborhood: string;
  ecoPoints: number;
  approvedCount: number;
}

export interface WatchdogEvent {
  id: string;
  stationId: string;
  stationName: string;
  eventType: 'offline_detected' | 'maintenance_flagged' | 'restored';
  minutesSinceLastPush: number;
  resolved: boolean;
  createdAt: string;
  resolvedAt: string | null;
}

export interface SecurityAuditLog {
  id: string;
  deviceId: string;
  outcome: 'accepted' | 'rejected_signature' | 'rejected_replay' | 'rejected_schema';
  reason: string;
  sourceIp: string;
  createdAt: string;
}

export interface DustScan {
  id: string;
  stationId: string | null;
  sampleLabel: string;
  particulateDensityPct: number;
  estimatedPm10Ugm3: number;
  dominantClass: string;
  filterHealthStatus: 'clean' | 'moderate_load' | 'replace_soon';
  imageUrl: string | null;
  isSimulated: boolean;
  createdAt: string;
}

export interface NeighborhoodSearchResult {
  query: string;
  matchedLabel: string;
  targetLat: number;
  targetLon: number;
  zoom: number;
  station: Station;
  isFallbackOfficial: boolean;
  distanceKm: number;
  disclaimer: string | null;
}
