import React, { useState } from 'react';
import {
  Activity,
  Database,
  FileWarning,
  LogOut,
  Map as MapIcon,
  TrendingUp,
} from 'lucide-react';
import {
  AirAwareProvider,
  useAirAware,
  type WorkspaceSection,
} from './context/AirAwareContext.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { CommunityActionSection } from './components/CommunityActionSection.tsx';
import { OverviewMapSection } from './components/OverviewMapSection.tsx';
import { ResearchAdminSection } from './components/ResearchAdminSection.tsx';
import { TelemetryWatchdogSection } from './components/TelemetryWatchdogSection.tsx';
import { TrendsInsightsSection } from './components/TrendsInsightsSection.tsx';

const NAV_ITEMS: { id: WorkspaceSection; label: string; shortLabel: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'overview', label: 'Hyperlocal Map', shortLabel: 'Map', icon: MapIcon },
  { id: 'telemetry', label: 'IoT & Indoor', shortLabel: 'Sensors', icon: Activity },
  { id: 'trends', label: 'Trends & Insights', shortLabel: 'Trends', icon: TrendingUp },
  { id: 'community', label: 'Report & Eco', shortLabel: 'Report', icon: FileWarning },
  { id: 'science', label: 'Science & Admin', shortLabel: 'Data', icon: Database },
];

const WorkspaceShell: React.FC = () => {
  const { activeSection, setActiveSection, user, logout, isLoading } = useAirAware();
  const [authModalOpen, setAuthModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar Contract: [Brand title] — [5 concise nav links] — [1 primary action] */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            setActiveSection('overview');
          }}
          className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0"
        >
          AirAware
        </a>

        <nav
          aria-label="Primary Workspace Navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                  active
                    ? 'text-teal-700 border-teal-700'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={logout}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{user.name}</span>
              <LogOut className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-10">
        {isLoading ? (
          <div className="py-20 text-center text-sm text-slate-500">
            Initializing AirAware hyperlocal telemetry...
          </div>
        ) : (
          <>
            {activeSection === 'overview' && <OverviewMapSection />}
            {activeSection === 'telemetry' && <TelemetryWatchdogSection />}
            {activeSection === 'trends' && <TrendsInsightsSection />}
            {activeSection === 'community' && <CommunityActionSection />}
            {activeSection === 'science' && <ResearchAdminSection />}
          </>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="hidden md:block border-t border-slate-200 bg-white py-4 px-6">
        <div className="max-w-[1380px] mx-auto flex items-center justify-between text-xs text-slate-500">
          <span>AirAware Community Environmental Monitoring Network</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveSection('science')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Open Data CSV
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('community')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Submit Field Report
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile-First Thumb Navigation Bar (<= 15% mobile viewport height: 60px / 844px = 7.1%) */}
      <nav
        aria-label="Mobile Thumb Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 h-15 grid grid-cols-5"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
                active ? 'text-teal-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
};

export default function App() {
  return (
    <AirAwareProvider>
      <WorkspaceShell />
    </AirAwareProvider>
  );
}
