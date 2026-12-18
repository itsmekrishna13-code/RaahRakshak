import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Clock,
  Layers,
  MapPin,
  PlusCircle,
  RefreshCw,
  Route,
  ScanSearch,
  ShieldAlert,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient, resolveMediaUrl } from '../api/client';
import { RoadMap, type MapLayerMode } from '../components/map/RoadMap';
import { KpiCard } from '../components/ui/KpiCard';
import { SeverityBadge } from '../components/ui/SeverityBadge';
import { ApiUnavailableState, EmptyState, LoadingSkeleton } from '../components/ui/StateViews';
import { useApp } from '../context/AppContext';
import type { DashboardResponse, MapMarker } from '../types/api';
import { formatDateTime, formatPercent, formatRelativeTime, SEVERITY_META } from '../utils/format';

export const DashboardPage: React.FC = () => {
  const { backendOnline, refreshHealth, settings, theme } = useApp();
  const isDark = theme === 'dark';
  const chartGrid = isDark ? 'rgba(148,163,184,0.16)' : '#E4E4E0';
  const chartAxisTick = isDark ? '#9BA8BC' : '#5C5F66';
  const chartCategoryTick = isDark ? '#E8F0FA' : '#111111';
  const chartTooltipStyle = {
    backgroundColor: isDark ? '#172235' : '#FFFFFF',
    borderColor: isDark ? 'rgba(148,163,184,0.28)' : '#E4E4E0',
    borderRadius: 8,
    color: isDark ? '#E8F0FA' : '#111111',
    fontSize: 12,
  };
  const navigate = useNavigate();

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [layerMode, setLayerMode] = useState<MapLayerMode>(settings.default_map_layer);
  const [mapPriorityOnly, setMapPriorityOnly] = useState<boolean>(false);
  const [selectedMarker, setSelectedMarker] = useState<MapMarker | null>(null);

  const loadDashboard = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getDashboard(signal);
      setData(res);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Unable to load command dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  const filteredMarkers = useMemo(() => {
    if (!data) return [];
    if (!mapPriorityOnly) return data.map_markers;
    return data.map_markers.filter((m) => m.severity === 'Critical' || m.severity === 'High');
  }, [data, mapPriorityOnly]);

  const totalSeverityCount = useMemo(() => {
    if (!data) return 0;
    return data.severity_distribution.reduce((sum, s) => sum + s.count, 0);
  }, [data]);

  const todayDisplay = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    []
  );

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <LoadingSkeleton className="h-14 w-72" />
          <LoadingSkeleton className="h-10 w-44" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <LoadingSkeleton className="h-32" />
          <LoadingSkeleton className="h-32" />
          <LoadingSkeleton className="h-32" />
          <LoadingSkeleton className="h-32" />
        </div>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <LoadingSkeleton className="h-[440px] xl:col-span-2" />
          <LoadingSkeleton className="h-[440px]" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <ApiUnavailableState
        title="Command Dashboard Feed Unavailable"
        message={error}
        onRetry={() => {
          void refreshHealth();
          void loadDashboard();
        }}
      />
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 border-b border-[#E4E4E0] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-4xl font-bold tracking-tight text-[#111111]">
            Command Dashboard
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-[#5C5F66]">
            <span>{todayDisplay}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-mono">
              <span
                className={`h-2 w-2 rounded-full ${
                  backendOnline ? 'bg-[#0E7A4B]' : 'bg-[#C01F32]'
                }`}
                aria-hidden="true"
              />
              {backendOnline ? 'API Connected' : 'API Disconnected'}
            </span>
            {data.last_sync && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">Synced {formatDateTime(data.last_sync)}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E4E4E0] bg-white px-4 text-sm font-semibold text-[#111111] transition-colors hover:border-[#111111]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Sync Now
          </button>
          <Link
            to="/studio"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#111111] px-4.5 text-sm font-semibold text-white transition-colors hover:bg-[#2A2A2A]"
          >
            <PlusCircle className="h-4.5 w-4.5 text-[#E4FF97]" aria-hidden="true" />
            Start New Inspection
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <section
        aria-label="Key infrastructure metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <KpiCard
          label="Roads Inspected"
          value={data.kpis.roads_inspected}
          subtitle="Active highway & urban segments"
          icon={Route}
          accentColor="#111111"
          onClick={() => navigate('/map')}
        />
        <KpiCard
          label="Damages Detected"
          value={data.kpis.damages_detected}
          subtitle="Verified AI structural detections"
          icon={ScanSearch}
          accentColor="#0D99FF"
          onClick={() => navigate('/analytics')}
        />
        <KpiCard
          label="Critical Issues"
          value={data.kpis.critical_issues}
          subtitle="Immediate repair priority"
          icon={ShieldAlert}
          accentColor="#C01F32"
          onClick={() => navigate('/reports?severity=Critical')}
        />
        <KpiCard
          label="Pending Inspections"
          value={data.kpis.pending_inspections}
          subtitle="Awaiting engineer sign-off"
          icon={Clock}
          accentColor="#92580A"
          onClick={() => navigate('/reports?status=Pending+Review')}
        />
      </section>

      {/* Main Map + Critical Alerts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Map Panel */}
        <section
          aria-label="Corridor Damage Map"
          className="surface-card flex flex-col rounded-xl border border-[#E4E4E0] bg-white p-5 xl:col-span-2"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#111111]">
                Infrastructure Damage Network
              </h2>
              <p className="text-sm text-[#5C5F66]">
                {filteredMarkers.length} geo-tagged inspections across active corridors
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMapPriorityOnly((p) => !p)}
                aria-pressed={mapPriorityOnly}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors ${
                  mapPriorityOnly
                    ? 'border-[#FECAD0] bg-[#FFF1F3] text-[#C01F32]'
                    : 'border-[#E4E4E0] bg-[#F7F7F5] text-[#5C5F66] hover:text-[#111111]'
                }`}
              >
                <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                High/Critical Only
              </button>

              <div
                role="group"
                aria-label="Map display layer"
                className="inline-flex rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] p-0.5"
              >
                {(['markers', 'clusters', 'heatmap'] as MapLayerMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setLayerMode(mode)}
                    aria-pressed={layerMode === mode}
                    className={`rounded-md px-3 py-1.5 text-sm font-semibold capitalize transition-colors ${
                      layerMode === mode
                        ? 'bg-[#111111] text-white'
                        : 'text-[#5C5F66] hover:text-[#111111]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <Link
                to="/map"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E0] bg-white px-3 py-1.5 text-sm font-semibold text-[#111111] hover:border-[#111111]"
              >
                <Layers className="h-4 w-4 text-[#0D99FF]" aria-hidden="true" />
                Full Map
              </Link>
            </div>
          </div>

          <RoadMap
            markers={filteredMarkers}
            selectedMarkerId={selectedMarker?.id}
            onSelectMarker={(m) => setSelectedMarker(m)}
            layerMode={layerMode}
            heightClassName="h-[380px] sm:h-[420px]"
          />

          {selectedMarker && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] px-4 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#111111]">
                    {selectedMarker.id}
                  </span>
                  <span className="truncate text-sm font-medium text-[#111111]">
                    {selectedMarker.location_name}
                  </span>
                  <SeverityBadge severity={selectedMarker.severity} />
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-[#5C5F66]">
                  {selectedMarker.primary_category} · {selectedMarker.total_detections} defects ·{' '}
                  {selectedMarker.latitude.toFixed(4)}, {selectedMarker.longitude.toFixed(4)}
                </p>
              </div>
              <Link
                to={`/reports?highlight=${encodeURIComponent(selectedMarker.id)}`}
                className="rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2A2A2A]"
              >
                Open Report
              </Link>
            </div>
          )}
        </section>

        {/* Critical Alerts Panel */}
        <section
          aria-label="Critical Infrastructure Alerts"
          className="surface-card flex flex-col rounded-xl border border-[#E4E4E0] bg-white p-5"
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-[#111111]">Critical & High Alerts</h2>
              <p className="text-sm text-[#5C5F66]">Priority defects requiring field action</p>
            </div>
            <Link
              to="/reports?severity=Critical"
              className="text-sm font-semibold text-[#0D99FF] hover:underline"
            >
              View All
            </Link>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto">
            {data.critical_alerts.length === 0 ? (
              <EmptyState
                title="No critical alerts"
                description="All monitored road segments are currently within safe thresholds."
              />
            ) : (
              data.critical_alerts.map((alert) => (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => navigate(`/reports?highlight=${encodeURIComponent(alert.id)}`)}
                  className="w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3.5 text-left transition-colors hover:border-[#111111] hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <SeverityBadge severity={alert.severity} />
                    <span className="font-mono text-xs font-medium text-[#5C5F66]">
                      {formatRelativeTime(alert.created_at)}
                    </span>
                  </div>
                  <p className="mt-2 truncate text-[15px] font-bold text-[#111111]">
                    {alert.location_name}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-xs font-medium text-[#5C5F66]">
                    <span>
                      {alert.primary_category} ({alert.total_detections} detections)
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#111111]">
                      {alert.id}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Distributions Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Damage Category Distribution */}
        <section
          aria-label="Damage Category Distribution"
          className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5"
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-[#111111]">
                Damage Category Distribution
              </h2>
              <p className="text-sm text-[#5C5F66]">Sorted by detected defect volume</p>
            </div>
            <Link to="/analytics" className="text-xs font-semibold text-[#0D99FF] hover:underline">
              Analytics
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.category_distribution}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: chartAxisTick, fontSize: 11 }}
                  axisLine={{ stroke: chartGrid }}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={132}
                  tick={{ fill: chartCategoryTick, fontSize: 11 }}
                  axisLine={{ stroke: chartGrid }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(40, 184, 255, 0.08)' }}
                  contentStyle={chartTooltipStyle}
                />
                <Bar
                  dataKey="count"
                  name="Detections"
                  fill={isDark ? '#28B8FF' : '#111111'}
                  radius={[0, 4, 4, 0]}
                  barSize={18}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Severity Distribution */}
        <section
          aria-label="Severity Distribution"
          className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5"
        >
          <div className="mb-4">
            <h2 className="text-xl font-bold text-[#111111]">Severity Distribution</h2>
            <p className="text-sm text-[#5C5F66]">Inspections categorized by highest structural risk</p>
          </div>
          <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.severity_distribution}
                    dataKey="count"
                    nameKey="severity"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                    stroke={isDark ? '#111A29' : '#FFFFFF'}
                    strokeWidth={2}
                  >
                    {data.severity_distribution.map((entry) => (
                      <Cell
                        key={entry.severity}
                        fill={SEVERITY_META[entry.severity]?.chartColor ?? '#0D99FF'}
                      />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={chartTooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Accessible Explicit Percentage Breakdown */}
            <div className="space-y-2.5">
              {data.severity_distribution.map((item) => {
                const pct =
                  totalSeverityCount > 0 ? Math.round((item.count / totalSeverityCount) * 100) : 0;
                return (
                  <div
                    key={item.severity}
                    className="flex items-center justify-between rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 py-2"
                  >
                    <SeverityBadge severity={item.severity} />
                    <div className="font-mono text-xs font-medium text-[#111111] tabular-nums">
                      {item.count} <span className="text-[#5C5F66]">({pct}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Row: Recent AI Detections + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section
          aria-label="Recent AI Detections"
          className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5 xl:col-span-2"
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-[#111111]">Recent AI Detections</h2>
              <p className="text-sm text-[#5C5F66]">Latest processed road surface imagery</p>
            </div>
            <Link to="/studio" className="text-sm font-semibold text-[#0D99FF] hover:underline">
              Open Detection Studio
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.recent_detections.map((det) => (
              <button
                key={det.id}
                type="button"
                onClick={() => navigate(`/reports?highlight=${encodeURIComponent(det.id)}`)}
                className="group overflow-hidden rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] text-left transition-colors hover:border-[#111111] hover:bg-white"
              >
                <div className="relative h-32 w-full overflow-hidden bg-[#141414]">
                  <img
                    src={resolveMediaUrl(det.annotated_url)}
                    alt={`Annotated road inspection ${det.id} at ${det.location_name}`}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute left-2 top-2">
                    <SeverityBadge severity={det.severity} />
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#111111]">
                      {det.id}
                    </span>
                    <span className="rounded bg-[#E4FF97] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#111111]">
                      {formatPercent(det.confidence)} conf
                    </span>
                  </div>
                  <p className="mt-1.5 truncate text-sm font-bold text-[#111111]">
                    {det.location_name}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-xs font-medium text-[#5C5F66]">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {det.primary_category} · {det.total_detections} defects
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section
          aria-label="Recent Inspection Activity"
          className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5"
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-[#111111]">Inspection Activity</h2>
              <p className="text-sm text-[#5C5F66]">Chronological audit log</p>
            </div>
            <Activity className="h-4 w-4 text-[#0D99FF]" aria-hidden="true" />
          </div>
          <ol className="space-y-3">
            {data.recent_activity.map((act) => (
              <li
                key={act.id}
                className="flex items-start justify-between gap-3 border-b border-[#E4E4E0] pb-2.5 last:border-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#111111]">{act.action}</p>
                  <p className="truncate text-xs font-medium text-[#5C5F66]">
                    {act.location_name} · {act.inspector}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <span className="block font-mono text-xs font-semibold text-[#111111]">
                    {act.id}
                  </span>
                  <span className="font-mono text-[11px] font-medium text-[#5C5F66]">
                    {formatRelativeTime(act.timestamp)}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
};
