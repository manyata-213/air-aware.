import React, { useState } from 'react';
import {
  Award,
  Camera,
  CheckCircle2,
  Clock,
  FileDown,
  LocateFixed,
  MapPin,
  Send,
  Trophy,
} from 'lucide-react';
import { useAirAware } from '../context/AirAwareContext.tsx';
import type {
  EcoActivityType,
  PollutionReport,
  ReportCategory,
  ReportSeverity,
} from '../types/airaware.ts';
import { NEIGHBORHOOD_DIRECTORY } from '../utils/environmental.ts';
import { generateAuthorityPdf } from '../utils/pdfReport.ts';

const CATEGORIES: { value: ReportCategory; label: string }[] = [
  { value: 'vehicle_exhaust', label: 'Vehicle Exhaust' },
  { value: 'construction_dust', label: 'Construction Dust' },
  { value: 'industrial_plume', label: 'Industrial Plume' },
  { value: 'open_burning', label: 'Open Burning' },
  { value: 'chemical_odor', label: 'Chemical Odor' },
];

const SEVERITIES: { value: ReportSeverity; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

const ECO_ACTIVITIES: { value: EcoActivityType; label: string; pts: number }[] = [
  { value: 'bike_commute', label: '5-Day Bike Commute', pts: 75 },
  { value: 'transit_week', label: 'Public Transit Week', pts: 90 },
  { value: 'solar_audit', label: 'Home Electrification Audit', pts: 110 },
  { value: 'filter_maintenance', label: 'Community HEPA Box Build', pts: 120 },
  { value: 'tree_planting', label: 'Urban Canopy Planting', pts: 150 },
];

export const CommunityActionSection: React.FC = () => {
  const {
    reports,
    submitReport,
    leaderboard,
    ecoSubmissions,
    submitEcoActivity,
    stations,
    user,
  } = useAirAware();

  const [activeTab, setActiveTab] = useState<'report' | 'eco'>('report');

  // Mobile-First One-Handed Pollution Report Form State
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ReportCategory>('vehicle_exhaust');
  const [severity, setSeverity] = useState<ReportSeverity>('high');
  const [neighborhood, setNeighborhood] = useState('Mission District');
  const [latitude, setLatitude] = useState('37.759900');
  const [longitude, setLongitude] = useState('-122.414800');
  const [description, setDescription] = useState('');
  const [measuredPm25, setMeasuredPm25] = useState('');
  const [imageUrl, setImageUrl] = useState<string>(
    '/src/assets/images/evidence_traffic_smog_1797067810406.jpg'
  );
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);

  // Eco Submission State
  const [ecoType, setEcoType] = useState<EcoActivityType>('bike_commute');
  const [ecoTitle, setEcoTitle] = useState('');
  const [ecoNotes, setEcoNotes] = useState('');
  const [ecoSubmitting, setEcoSubmitting] = useState(false);
  const [ecoFeedback, setEcoFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleUseGps = () => {
    const matchingStation = stations.find((s) => s.neighborhood === neighborhood);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLatitude(pos.coords.latitude.toFixed(6));
          setLongitude(pos.coords.longitude.toFixed(6));
        },
        () => {
          if (matchingStation) {
            setLatitude(matchingStation.latitude.toFixed(6));
            setLongitude(matchingStation.longitude.toFixed(6));
          }
        },
        { timeout: 4000 }
      );
    } else if (matchingStation) {
      setLatitude(matchingStation.latitude.toFixed(6));
      setLongitude(matchingStation.longitude.toFixed(6));
    }
  };

  const handleNeighborhoodChange = (val: string) => {
    setNeighborhood(val);
    const dir = NEIGHBORHOOD_DIRECTORY.find((n) => n.name === val);
    if (dir) {
      setLatitude(dir.latitude.toFixed(6));
      setLongitude(dir.longitude.toFixed(6));
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImageUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportFeedback(null);
    setReportSubmitting(true);
    const res = await submitReport({
      title,
      category,
      severity,
      description,
      neighborhood,
      latitude: Number(latitude),
      longitude: Number(longitude),
      measuredPm25: measuredPm25.trim() ? Number(measuredPm25) : null,
      imageUrl,
      reporterName: user?.name,
    });
    setReportSubmitting(false);

    if (res.ok) {
      setTitle('');
      setDescription('');
      setMeasuredPm25('');
      setReportFeedback({
        ok: true,
        text: 'Incident logged with GPS coordinates and timestamp. Ready for PDF authority export.',
      });
    } else {
      setReportFeedback({ ok: false, text: res.error ?? 'Unable to submit report.' });
    }
  };

  const handleDownloadPdf = async (report: PollutionReport) => {
    setPdfBusyId(report.id);
    try {
      await generateAuthorityPdf(report);
    } finally {
      setPdfBusyId(null);
    }
  };

  const handleEcoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEcoFeedback(null);
    setEcoSubmitting(true);
    const res = await submitEcoActivity({
      activityType: ecoType,
      title: ecoTitle,
      notes: ecoNotes,
    });
    setEcoSubmitting(false);

    if (res.ok) {
      setEcoTitle('');
      setEcoNotes('');
      setEcoFeedback({
        ok: true,
        text: 'Submitted to Admin Verification Queue. Points will be credited once approved by an administrator.',
      });
    } else {
      setEcoFeedback({ ok: false, text: res.error ?? 'Failed to submit Green Activity.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('report')}
          className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'report'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Report to Authorities & PDF
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('eco')}
          className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'eco'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Eco-Leaderboard & Green Actions
        </button>
      </div>

      {activeTab === 'report' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Mobile-First One-Handed Pollution Report Form */}
          <section
            data-testid="mobile-report-form"
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-5"
          >
            <h2 className="text-lg font-semibold text-slate-900">
              Report Pollution Incident
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Optimized for one-handed mobile field capture with GPS tagging and PDF evidence export.
            </p>

            <form onSubmit={handleReportSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="report-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Incident Headline
                </label>
                <input
                  id="report-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Idling diesel truck fleet outside school"
                  className="w-full h-12 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              {/* One-tap thumb-sized Category buttons */}
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Emission Category
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setCategory(c.value)}
                      className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-medium border text-left transition-colors cursor-pointer ${
                        category === c.value
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* One-tap Severity buttons */}
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Severity Level
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {SEVERITIES.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => setSeverity(s.value)}
                      className={`min-h-[44px] px-2 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        severity === s.value
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Location & One-tap GPS */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="report-neighborhood" className="text-xs font-medium text-slate-700">
                    Neighborhood & GPS Coordinates
                  </label>
                  <button
                    type="button"
                    onClick={handleUseGps}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 py-1.5 px-2 rounded cursor-pointer"
                  >
                    <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                    Capture GPS
                  </button>
                </div>
                <select
                  id="report-neighborhood"
                  value={neighborhood}
                  onChange={(e) => handleNeighborhoodChange(e.target.value)}
                  className="w-full h-12 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {NEIGHBORHOOD_DIRECTORY.map((n) => (
                    <option key={n.name} value={n.name}>
                      {n.name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="report-lat" className="sr-only">
                      Latitude
                    </label>
                    <input
                      id="report-lat"
                      type="number"
                      step="0.000001"
                      required
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value)}
                      className="w-full h-11 px-3 rounded-lg border border-slate-300 text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="report-lon" className="sr-only">
                      Longitude
                    </label>
                    <input
                      id="report-lon"
                      type="number"
                      step="0.000001"
                      required
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                      className="w-full h-11 px-3 rounded-lg border border-slate-300 text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="report-pm25" className="block text-xs font-medium text-slate-700 mb-1">
                  Optional Handheld PM2.5 (µg/m³)
                </label>
                <input
                  id="report-pm25"
                  type="number"
                  step="0.1"
                  value={measuredPm25}
                  onChange={(e) => setMeasuredPm25(e.target.value)}
                  placeholder="e.g. 42.5"
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="report-desc" className="block text-xs font-medium text-slate-700 mb-1">
                  Field Observation Notes
                </label>
                <textarea
                  id="report-desc"
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe source, wind direction, duration, and visible plume..."
                  className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label
                  htmlFor="report-photo-upload"
                  className="flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-teal-700" aria-hidden="true" />
                  Attach Photo Evidence
                </label>
                <input
                  id="report-photo-upload"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
                {imageUrl && (
                  <img
                    src={imageUrl}
                    alt="Attached pollution report evidence preview"
                    referrerPolicy="no-referrer"
                    className="mt-2 w-full h-32 object-cover rounded-lg border border-slate-200"
                  />
                )}
              </div>

              {reportFeedback && (
                <div
                  role="status"
                  className={`p-3 rounded-lg text-sm border ${
                    reportFeedback.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {reportFeedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={reportSubmitting}
                className="w-full min-h-[48px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                {reportSubmitting ? 'Filing Report...' : 'Submit Environmental Report'}
              </button>
            </form>
          </section>

          {/* Community Pollution Feed & Formal PDF Export */}
          <section className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Filed Authority Dossiers ({reports.length})
              </h3>
              <span className="text-xs text-slate-500">
                Each PDF includes Timestamp, GPS Coordinates & Image Evidence
              </span>
            </div>

            {reports.map((rep) => (
              <article
                key={rep.id}
                className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row gap-4"
              >
                {rep.imageUrl && (
                  <img
                    src={rep.imageUrl}
                    alt={`Evidence for ${rep.title}`}
                    referrerPolicy="no-referrer"
                    className="w-full sm:w-40 h-32 object-cover rounded-lg border border-slate-200 shrink-0 bg-slate-100"
                  />
                )}
                <div className="flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-800 uppercase">
                        {rep.severity}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{rep.category.replace(/_/g, ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{rep.neighborhood}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {new Date(rep.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <h4 className="text-base font-semibold text-slate-900 mt-1">{rep.title}</h4>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">{rep.description}</p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs font-mono tabular-nums text-slate-500 flex items-center gap-3">
                      <span>
                        <MapPin className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                        {rep.latitude.toFixed(5)}, {rep.longitude.toFixed(5)}
                      </span>
                      {rep.measuredPm25 !== null && (
                        <span>PM2.5 {rep.measuredPm25.toFixed(1)} µg/m³</span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={pdfBusyId === rep.id}
                      onClick={() => void handleDownloadPdf(rep)}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                    >
                      <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                      {pdfBusyId === rep.id ? 'Generating PDF...' : 'Download Report'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Submit Green Activity (Queued for Admin Verification) */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
            <h2 className="text-lg font-semibold text-slate-900 inline-flex items-center gap-2">
              <Award className="w-5 h-5 text-teal-700" aria-hidden="true" />
              Log Green Activity
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Submissions enter the Admin Verification Queue. Eco-points are awarded only after an administrator verifies your proof.
            </p>

            <form onSubmit={handleEcoSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="eco-activity-type" className="block text-xs font-medium text-slate-700 mb-1">
                  Activity Type
                </label>
                <select
                  id="eco-activity-type"
                  value={ecoType}
                  onChange={(e) => setEcoType(e.target.value as EcoActivityType)}
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {ECO_ACTIVITIES.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label} (+{a.pts} pts upon approval)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="eco-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Activity Summary
                </label>
                <input
                  id="eco-title"
                  type="text"
                  required
                  value={ecoTitle}
                  onChange={(e) => setEcoTitle(e.target.value)}
                  placeholder="e.g. Commuted by e-bike across 4 workdays"
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label htmlFor="eco-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Verification Evidence / Permit Reference
                </label>
                <textarea
                  id="eco-notes"
                  rows={3}
                  required
                  value={ecoNotes}
                  onChange={(e) => setEcoNotes(e.target.value)}
                  placeholder="Provide trip distance, community event ID, or receipt reference..."
                  className="w-full p-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              {ecoFeedback && (
                <div
                  role="status"
                  className={`p-3 rounded-lg text-sm border ${
                    ecoFeedback.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {ecoFeedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={ecoSubmitting}
                className="w-full min-h-[44px] px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium cursor-pointer disabled:opacity-60"
              >
                {ecoSubmitting ? 'Submitting...' : 'Submit for Admin Verification'}
              </button>
            </form>

            {/* Recent Submission Queue Status */}
            <div className="mt-6 pt-4 border-t border-slate-200 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-700">
                Recent Verification Queue Activity
              </h3>
              {ecoSubmissions.slice(0, 5).map((sub) => (
                <div
                  key={sub.id}
                  className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{sub.title}</div>
                    <div className="text-slate-500 mt-0.5">
                      {sub.userName} · +{sub.pointsRequested} pts
                    </div>
                  </div>
                  <span
                    className={`font-medium shrink-0 inline-flex items-center gap-1 ${
                      sub.status === 'approved'
                        ? 'text-emerald-700'
                        : sub.status === 'rejected'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {sub.status === 'approved' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Approved
                      </>
                    ) : sub.status === 'rejected' ? (
                      '✖ Rejected'
                    ) : (
                      <>
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" /> Pending
                      </>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Eco-Leaderboard */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-600" aria-hidden="true" />
                Verified Community Eco-Leaderboard
              </h3>
              <span className="text-xs text-slate-500">Admin-verified points only</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Rank</th>
                    <th className="py-2.5 px-4 font-medium">Contributor</th>
                    <th className="py-2.5 px-4 font-medium">Neighborhood</th>
                    <th className="py-2.5 px-4 font-medium text-right">Verified Actions</th>
                    <th className="py-2.5 px-4 font-medium text-right">Eco Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaderboard.map((entry, idx) => (
                    <tr key={entry.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-500">
                        #{idx + 1}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">{entry.name}</td>
                      <td className="py-3 px-4 text-slate-600">{entry.neighborhood}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {entry.approvedCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-teal-700">
                        {entry.ecoPoints}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
