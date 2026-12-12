import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Flame, MapPin, Navigation, Search, ShieldAlert, X } from 'lucide-react';
import { useAirAware } from '../context/AirAwareContext.tsx';
import type { Station } from '../types/airaware.ts';
import { getAqiCategory, NEIGHBORHOOD_DIRECTORY } from '../utils/environmental.ts';

const QUICK_NEIGHBORHOODS = [
  'Mission District',
  'Sunset District',
  'SoMa Industrial',
  'Bayview Corridor',
  'Noe Valley',
];

export const OverviewMapSection: React.FC = () => {
  const {
    stations,
    selectedStationId,
    setSelectedStationId,
    searchResult,
    searchNeighborhood,
    clearSearch,
    wsConnected,
  } = useAirAware();

  const [queryInput, setQueryInput] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [searching, setSearching] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const heatmapLayerRef = useRef<L.LayerGroup | null>(null);

  const outdoorStations = stations.filter((s) => s.environment === 'outdoor');
  const activeStation =
    stations.find((s) => s.id === selectedStationId) ?? outdoorStations[0] ?? stations[0];

  // Initialize Leaflet map once with resilient Grid/Tile fallback + Heatmap layer
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [37.764, -122.43],
      zoom: 12,
      zoomControl: true,
      attributionControl: false,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    });

    // Crisp self-contained cartographic canvas base layer (zero external tile dependencies)
    const CartoGridLayer = L.GridLayer.extend({
      createTile: function (coords: L.Coords) {
        const tile = document.createElement('canvas');
        const size = this.getTileSize();
        tile.width = size.x;
        tile.height = size.y;
        const ctx = tile.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(0, 0, size.x, size.y);

          // Fine block grid
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1;
          for (let i = 0; i <= size.x; i += 32) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, size.y);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(size.x, i);
            ctx.stroke();
          }

          // Major arterial grid lines
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.25;
          for (let i = 0; i <= size.x; i += 128) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, size.y);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(size.x, i);
            ctx.stroke();
          }

          ctx.fillStyle = '#94a3b8';
          ctx.font = '10px "JetBrains Mono", monospace';
          ctx.fillText(`${coords.z}/${coords.x}/${coords.y}`, 8, 16);
        }
        return tile;
      },
    });
    new (CartoGridLayer as unknown as { new (): L.GridLayer })().addTo(map);

    // Local SF Peninsula geographic context layer (bay water tint, Golden Gate Park, arterial corridors)
    const geoContext = L.layerGroup().addTo(map);
    L.polygon(
      [
        [37.82, -122.39],
        [37.82, -122.32],
        [37.71, -122.32],
        [37.71, -122.382],
        [37.745, -122.382],
        [37.78, -122.388],
        [37.808, -122.405],
      ],
      { color: 'transparent', fillColor: '#bae6fd', fillOpacity: 0.45, interactive: false }
    ).addTo(geoContext);
    L.polygon(
      [
        [37.82, -122.55],
        [37.82, -122.512],
        [37.71, -122.508],
        [37.71, -122.55],
      ],
      { color: 'transparent', fillColor: '#bae6fd', fillOpacity: 0.45, interactive: false }
    ).addTo(geoContext);
    // Golden Gate Park & Presidio greenbelts
    L.polygon(
      [
        [37.772, -122.51],
        [37.774, -122.454],
        [37.765, -122.454],
        [37.764, -122.51],
      ],
      { color: '#bbf7d0', weight: 1, fillColor: '#dcfce7', fillOpacity: 0.7, interactive: false }
    ).addTo(geoContext);
    // Primary transit corridors (Market St, Van Ness, US-101, 19th Ave)
    L.polyline(
      [
        [37.795, -122.394],
        [37.768, -122.429],
        [37.752, -122.448],
      ],
      { color: '#94a3b8', weight: 2, opacity: 0.65, interactive: false }
    ).addTo(geoContext);
    L.polyline(
      [
        [37.804, -122.424],
        [37.773, -122.419],
        [37.724, -122.398],
      ],
      { color: '#94a3b8', weight: 2, opacity: 0.65, interactive: false }
    ).addTo(geoContext);
    L.polyline(
      [
        [37.78, -122.476],
        [37.73, -122.475],
      ],
      { color: '#94a3b8', weight: 1.8, opacity: 0.6, interactive: false }
    ).addTo(geoContext);

    const heatmapGroup = L.layerGroup().addTo(map);
    const markersGroup = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    heatmapLayerRef.current = heatmapGroup;
    markersLayerRef.current = markersGroup;

    return () => {
      map.stop();
      map.remove();
      mapInstanceRef.current = null;
      heatmapLayerRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Update Heatmap & Station Markers whenever stations, selectedStationId, or showHeatmap change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const heatmapGroup = heatmapLayerRef.current;
    const markersGroup = markersLayerRef.current;
    if (!map || !heatmapGroup || !markersGroup) return;

    heatmapGroup.clearLayers();
    markersGroup.clearLayers();

    if (showHeatmap) {
      for (const st of outdoorStations) {
        const cat = getAqiCategory(st.aqi);
        const baseRadius = st.status === 'offline' ? 700 : 1450;
        // Concentric translucent heatmap rings
        L.circle([st.latitude, st.longitude], {
          radius: baseRadius * 1.45,
          color: 'transparent',
          fillColor: cat.hexColor,
          fillOpacity: st.status === 'offline' ? 0.08 : 0.14,
          interactive: false,
        }).addTo(heatmapGroup);

        L.circle([st.latitude, st.longitude], {
          radius: baseRadius * 0.85,
          color: 'transparent',
          fillColor: cat.hexColor,
          fillOpacity: st.status === 'offline' ? 0.12 : 0.28,
          interactive: false,
        }).addTo(heatmapGroup);
      }
    }

    for (const st of outdoorStations) {
      const cat = getAqiCategory(st.aqi);
      const isSelected = st.id === activeStation?.id;
      const isOffline = st.status === 'offline';

      const marker = L.circleMarker([st.latitude, st.longitude], {
        radius: isSelected ? 12 : 9,
        color: isSelected ? '#0f172a' : '#ffffff',
        weight: isSelected ? 3 : 2,
        fillColor: isOffline ? '#64748b' : cat.hexColor,
        fillOpacity: 0.95,
      });

      marker.bindTooltip(
        `<div style="font-family:Public Sans,sans-serif;font-size:12px;line-height:1.4">
          <strong>${st.name}</strong><br/>
          <span>AQI ${st.aqi} (${cat.shortLabel}) · PM2.5 ${st.pm25.toFixed(1)} µg/m³</span><br/>
          <span style="color:#64748b">${st.stationType === 'official_epa' ? 'Official EPA Station' : 'Community ESP32 Node'} · ${st.status.toUpperCase()}</span>
        </div>`,
        { direction: 'top', offset: [0, -8] }
      );

      marker.on('click', () => {
        setSelectedStationId(st.id);
      });
      marker.addTo(markersGroup);
    }

    // Highlight searched target neighborhood pin & dashed fallback line if active
    if (searchResult) {
      const pinMarker = L.circleMarker([searchResult.targetLat, searchResult.targetLon], {
        radius: 7,
        color: '#0284c7',
        weight: 2.5,
        fillColor: '#ffffff',
        fillOpacity: 1,
      }).bindTooltip(`Searched: ${searchResult.matchedLabel}`);
      pinMarker.addTo(markersGroup);

      if (searchResult.isFallbackOfficial) {
        L.polyline(
          [
            [searchResult.targetLat, searchResult.targetLon],
            [searchResult.station.latitude, searchResult.station.longitude],
          ],
          {
            color: '#d97706',
            weight: 2,
            dashArray: '6 6',
          }
        ).addTo(markersGroup);
      }
    }
  }, [outdoorStations, activeStation?.id, showHeatmap, searchResult, setSelectedStationId]);

  // Smooth fly/pan when Search-to-Zoom completes or station changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (searchResult) {
      map.setView([searchResult.targetLat, searchResult.targetLon], searchResult.zoom, {
        animate: false,
      });
    } else if (activeStation) {
      map.panTo([activeStation.latitude, activeStation.longitude], { animate: false });
    }
  }, [searchResult, activeStation?.id]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    if (!queryInput.trim()) {
      clearSearch();
      return;
    }
    setSearching(true);
    const res = await searchNeighborhood(queryInput);
    setSearching(false);
    if (!res) {
      setSearchError('No matching neighborhood or monitoring station found.');
    }
  };

  const handleQuickSearch = async (name: string) => {
    setQueryInput(name);
    setSearchError(null);
    setSearching(true);
    await searchNeighborhood(name);
    setSearching(false);
  };

  const activeCategory = activeStation ? getAqiCategory(activeStation.aqi) : getAqiCategory(40);
  const cityAvgPm25 =
    outdoorStations.length > 0
      ? outdoorStations.reduce((acc, s) => acc + s.pm25, 0) / outdoorStations.length
      : 0;
  const onlineCount = stations.filter((s) => s.status === 'online').length;
  const maintenanceCount = stations.filter((s) => s.maintenanceNeeded).length;

  return (
    <div className="space-y-6">
      {/* Search-to-Zoom Bar & Official Fallback Disclaimer */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900">
              Hyperlocal Air Quality Map & Search-to-Zoom
            </h2>
            <p className="text-sm text-slate-600">
              Search any neighborhood to inspect live ESP32 telemetry or nearest official EPA reference coverage.
            </p>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto"
          >
            <div className="relative flex-1 sm:w-80">
              <label htmlFor="neighborhood-search" className="sr-only">
                Search neighborhood or station
              </label>
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="neighborhood-search"
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Search neighborhood or node..."
                list="neighborhood-options"
                className="w-full h-11 pl-9 pr-9 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <datalist id="neighborhood-options">
                {NEIGHBORHOOD_DIRECTORY.map((n) => (
                  <option key={n.name} value={n.name} />
                ))}
              </datalist>
              {queryInput && (
                <button
                  type="button"
                  aria-label="Clear neighborhood search"
                  onClick={() => {
                    setQueryInput('');
                    clearSearch();
                    setSearchError(null);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={searching}
              className="h-11 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {searching ? 'Locating...' : 'Search to Zoom'}
            </button>
          </form>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 mr-1">Quick locations:</span>
          {QUICK_NEIGHBORHOODS.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => void handleQuickSearch(name)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                searchResult?.matchedLabel === name
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {name}
            </button>
          ))}
        </div>

        {searchError && (
          <p className="mt-3 text-sm text-rose-700" role="alert">
            {searchError}
          </p>
        )}

        {searchResult?.isFallbackOfficial && searchResult.disclaimer && (
          <div
            role="status"
            data-testid="station-fallback-disclaimer"
            className="mt-4 flex items-start gap-3 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950"
          >
            <Navigation className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm leading-snug">
              <p className="font-semibold">
                Distance to Station Disclaimer · {searchResult.distanceKm.toFixed(1)} km away
              </p>
              <p className="text-amber-900 mt-0.5">{searchResult.disclaimer}</p>
            </div>
          </div>
        )}
      </section>

      {/* Main Split: Leaflet Hyperlocal Heatmap + Active Station Advisory Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <span className="font-medium text-slate-900">Spatial AQI Heatmap Layer</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{outdoorStations.length} outdoor stations</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowHeatmap((v) => !v)}
                aria-pressed={showHeatmap}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  showHeatmap
                    ? 'bg-teal-50 text-teal-800 border-teal-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                {showHeatmap ? 'Heatmap On' : 'Heatmap Off'}
              </button>
              <button
                type="button"
                onClick={() => {
                  clearSearch();
                  setQueryInput('');
                  if (mapInstanceRef.current) {
                    mapInstanceRef.current.setView([37.764, -122.43], 12, { animate: false });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                Reset View
              </button>
            </div>
          </div>

          <div
            ref={mapContainerRef}
            data-testid="hyperlocal-leaflet-map"
            className="w-full h-[380px] lg:h-[440px] bg-slate-100"
          />

          <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" /> Good (0–50)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-600 inline-block" /> Moderate (51–100)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-orange-600 inline-block" /> Sensitive (101–150)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-600 inline-block" /> Unhealthy (151+)
              </span>
            </div>
            <span className="font-mono tabular-nums text-slate-500">
              {wsConnected ? '● Live WebSocket Stream' : '○ Reconnecting Stream'}
            </span>
          </div>
        </div>

        {/* Selected Station & Health Advisory Panel */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-5">
          {activeStation ? (
            <>
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>
                        {activeStation.stationType === 'official_epa'
                          ? 'Official EPA Station'
                          : 'Community ESP32 Node'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeStation.neighborhood}</span>
                    </div>
                    <h3 className="text-lg font-semibold text-slate-900 mt-1">
                      {activeStation.name}
                    </h3>
                  </div>
                  <span
                    className={`text-xs font-medium px-2 py-1 rounded border ${
                      activeStation.status === 'online'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    {activeStation.status === 'online' ? '● Online' : '✖ Offline'}
                  </span>
                </div>

                {/* Primary AQI Metric */}
                <div
                  className={`p-4 rounded-xl border ${activeCategory.bgClass} ${activeCategory.borderClass}`}
                >
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-medium text-slate-600">US EPA AQI</span>
                    <span className={`text-xs font-semibold ${activeCategory.textClass}`}>
                      {activeCategory.glyph} {activeCategory.label}
                    </span>
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span
                      data-testid="active-station-aqi"
                      className="text-4xl font-bold font-mono tabular-nums text-slate-900"
                    >
                      {activeStation.aqi}
                    </span>
                    <span className="text-xs font-mono text-slate-600">
                      PM2.5 {activeStation.pm25.toFixed(1)} µg/m³
                    </span>
                  </div>
                </div>

                {/* Pollutant Micro-Grid */}
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-xs text-slate-500">PM10 Coarse</div>
                    <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {activeStation.pm10.toFixed(1)} <span className="text-xs font-normal text-slate-500">µg/m³</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-xs text-slate-500">NO2 Nitrogen</div>
                    <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {activeStation.no2.toFixed(1)} <span className="text-xs font-normal text-slate-500">ppb</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-xs text-slate-500">Ozone (O3)</div>
                    <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {activeStation.o3.toFixed(1)} <span className="text-xs font-normal text-slate-500">ppb</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-xs text-slate-500">Temp / RH</div>
                    <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {activeStation.temperatureC.toFixed(1)}°C · {Math.round(activeStation.humidityPct)}%
                    </div>
                  </div>
                </div>

                {/* Health Advisory */}
                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <ShieldAlert className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                    Health & Ventilation Guidance
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">{activeCategory.advisory}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                <span>
                  <MapPin className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                  {activeStation.latitude.toFixed(4)}, {activeStation.longitude.toFixed(4)}
                </span>
                <span>{activeStation.hardwareModel}</span>
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-500 py-10 text-center">
              Loading hyperlocal stations...
            </div>
          )}
        </div>
      </div>

      {/* Full-Width 4-Column City Telemetry Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Regional Mean PM2.5</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {cityAvgPm25.toFixed(1)} <span className="text-xs font-normal text-slate-500">µg/m³</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">Across {outdoorStations.length} outdoor sites</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active Sensor Nodes</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {onlineCount} / {stations.length}
          </div>
          <div className="text-xs text-emerald-700 mt-1">● Sub-second WebSocket sync</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Watchdog Flags</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {maintenanceCount}
          </div>
          <div className={`text-xs mt-1 ${maintenanceCount > 0 ? 'text-amber-700' : 'text-slate-500'}`}>
            {maintenanceCount > 0 ? '▲ Maintenance Needed (15m+ silent)' : '● All heartbeats nominal'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active Focus Station</div>
          <div className="text-base font-semibold text-slate-900 mt-1 truncate">
            {activeStation?.neighborhood ?? 'Mission District'}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            Last seen {activeStation ? new Date(activeStation.lastSeenAt).toLocaleTimeString() : '—'}
          </div>
        </div>
      </section>

      {/* Station Selector List */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">All Monitored Nodes</h3>
          <span className="text-xs text-slate-500">Click any station row to inspect on map</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="py-2.5 px-4 font-medium">Station</th>
                <th className="py-2.5 px-4 font-medium">Neighborhood</th>
                <th className="py-2.5 px-4 font-medium">Type</th>
                <th className="py-2.5 px-4 font-medium text-right">PM2.5</th>
                <th className="py-2.5 px-4 font-medium text-right">AQI</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stations.map((st: Station) => {
                const cat = getAqiCategory(st.aqi);
                const selected = st.id === activeStation?.id;
                return (
                  <tr
                    key={st.id}
                    className={`transition-colors ${
                      selected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      <button
                        type="button"
                        onClick={() => {
                          clearSearch();
                          setSelectedStationId(st.id);
                        }}
                        className="text-left hover:underline cursor-pointer"
                      >
                        {st.name}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{st.neighborhood}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-500">
                      {st.stationType === 'official_epa' ? 'Official EPA' : `IoT (${st.environment})`}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {st.pm25.toFixed(1)}
                    </td>
                    <td className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${cat.textClass}`}>
                      {st.aqi}
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      {st.status === 'online' ? (
                        <span className="text-emerald-700 font-medium">● Online</span>
                      ) : (
                        <span className="text-rose-700 font-medium">✖ Offline · Maintenance</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
