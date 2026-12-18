import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Filter, RotateCcw, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient } from '../api/client';
import { SeverityBadge } from '../components/ui/SeverityBadge';
import { ApiUnavailableState, EmptyState, LoadingSkeleton } from '../components/ui/StateViews';
import { useApp } from '../context/AppContext';
import type { AnalyticsResponse } from '../types/api';
import { formatPercent, formatShortDate, SEVERITY_META } from '../utils/format';

const CATEGORIES = [
  'All',
  'Pothole',
  'Alligator Crack',
  'Longitudinal Crack',
  'Transverse Crack',
  'Edge Break',
  'Surface Ravelling',
  'Manhole Subsidence',
];
const SEVERITIES = ['All', 'Critical', 'High', 'Medium', 'Low'];
const STATUSES = ['All', 'Pending Review', 'Verified', 'Dispatched', 'Resolved', 'False Positive'];

export const AnalyticsPage: React.FC = () => {
  const { refreshHealth } = useApp();

  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d' | 'all' | 'custom'>('30d');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [category, setCategory] = useState('All');
  const [severity, setSeverity] = useState('All');
  const [status, setStatus] = useState('All');
  const [locationFilter, setLocationFilter] = useState('');

  const loadAnalytics = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.getAnalytics(
          {
            date_range: dateRange !== 'all' && dateRange !== 'custom' ? dateRange : undefined,
            start_date: dateRange === 'custom' && startDate ? startDate : undefined,
            end_date: dateRange === 'custom' && endDate ? endDate : undefined,
            category: category !== 'All' ? category : undefined,
            severity: severity !== 'All' ? severity : undefined,
            status: status !== 'All' ? status : undefined,
            location: locationFilter.trim() || undefined,
          },
          signal
        );
        setData(res);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load analytics data.');
      } finally {
        setLoading(false);
      }
    },
    [dateRange, startDate, endDate, category, severity, status, locationFilter]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadAnalytics(controller.signal);
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadAnalytics]);

  const resetFilters = () => {
    setDateRange('30d');
    setStartDate('');
    setEndDate('');
    setCategory('All');
    setSeverity('All');
    setStatus('All');
    setLocationFilter('');
  };

  if (error && !data) {
    return (
      <ApiUnavailableState
        title="Analytics Engine Unavailable"
        message={error}
        onRetry={() => {
          void refreshHealth();
          void loadAnalytics();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#E4E4E0] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#111111]">
            Analytics & Insights
          </h1>
          <p className="mt-1 text-xs text-[#5C5F66]">
            Real-time structural deterioration trends, severity breakdown, and geographic hotspot
            concentration.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[#5C5F66]" aria-hidden="true" />
          <div
            role="group"
            aria-label="Date range preset"
            className="inline-flex rounded-lg border border-[#E4E4E0] bg-white p-0.5"
          >
            {(['7d', '30d', '90d', 'all', 'custom'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setDateRange(r)}
                aria-pressed={dateRange === r}
                className={`rounded-md px-2.5 py-1 text-xs font-medium uppercase transition-colors ${
                  dateRange === r
                    ? 'bg-[#111111] text-white'
                    : 'text-[#5C5F66] hover:text-[#111111]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="surface-card flex flex-wrap items-end gap-3 rounded-xl border border-[#E4E4E0] bg-white p-4">
        {dateRange === 'custom' && (
          <>
            <div>
              <label htmlFor="an-start" className="block text-[11px] font-medium text-[#5C5F66]">
                From
              </label>
              <input
                id="an-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 h-9 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-2.5 font-mono text-xs text-[#111111]"
              />
            </div>
            <div>
              <label htmlFor="an-end" className="block text-[11px] font-medium text-[#5C5F66]">
                To
              </label>
              <input
                id="an-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 h-9 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-2.5 font-mono text-xs text-[#111111]"
              />
            </div>
          </>
        )}

        <div>
          <label htmlFor="an-cat" className="block text-[11px] font-medium text-[#5C5F66]">
            Damage Type
          </label>
          <select
            id="an-cat"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="mt-1 h-9 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 text-xs text-[#111111]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Damage Types' : c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="an-sev" className="block text-[11px] font-medium text-[#5C5F66]">
            Severity
          </label>
          <select
            id="an-sev"
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="mt-1 h-9 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 text-xs text-[#111111]"
          >
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All Severities' : s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="an-status" className="block text-[11px] font-medium text-[#5C5F66]">
            Inspection Status
          </label>
          <select
            id="an-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-1 h-9 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 text-xs text-[#111111]"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All Statuses' : s}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-[190px] flex-1">
          <label htmlFor="an-loc" className="block text-[11px] font-medium text-[#5C5F66]">
            Location / City
          </label>
          <div className="relative mt-1">
            <Filter
              className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#5C5F66]"
              aria-hidden="true"
            />
            <input
              id="an-loc"
              type="text"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              placeholder="e.g. Gurugram, NH-48..."
              className="h-9 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] pl-8 pr-3 text-xs text-[#111111] placeholder:text-[#5C5F66]/75 focus:border-[#111111] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={resetFilters}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 text-xs font-medium text-[#5C5F66] hover:border-[#111111] hover:text-[#111111]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <LoadingSkeleton className="h-72" />
          <LoadingSkeleton className="h-72" />
          <LoadingSkeleton className="h-72" />
          <LoadingSkeleton className="h-72" />
        </div>
      ) : !data || data.summary.total_inspections === 0 ? (
        <EmptyState
          title="No inspection data matches these filters"
          description="Try widening the date range or resetting category and severity filters."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white"
            >
              Reset Analytics Filters
            </button>
          }
        />
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
              <p className="text-xs font-medium text-[#5C5F66]">Filtered Inspections</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#111111]">
                {data.summary.total_inspections}
              </p>
            </div>
            <div className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
              <p className="text-xs font-medium text-[#5C5F66]">Total Defects Found</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#0D99FF]">
                {data.summary.total_detections}
              </p>
            </div>
            <div className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
              <p className="text-xs font-medium text-[#5C5F66]">Critical Cases</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#C01F32]">
                {data.summary.critical_count}
              </p>
            </div>
            <div className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
              <p className="text-xs font-medium text-[#5C5F66]">Mean Model Confidence</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#0E7A4B]">
                {formatPercent(data.summary.avg_confidence)}
              </p>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Detection Trends Over Time */}
            <section className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[#111111]">
                    Detection Trends Over Time
                  </h2>
                  <p className="text-xs text-[#5C5F66]">
                    Total defects (solid) vs. critical incidents (dashed)
                  </p>
                </div>
                <TrendingUp className="h-4 w-4 text-[#0D99FF]" aria-hidden="true" />
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.trends_over_time} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E0" />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(v: string) => formatShortDate(v)}
                      tick={{ fill: '#5C5F66', fontSize: 11 }}
                    />
                    <YAxis tick={{ fill: '#5C5F66', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E4E4E0',
                        borderRadius: 8,
                        color: '#111111',
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line
                      type="monotone"
                      dataKey="detections"
                      name="Total Detections"
                      stroke="#111111"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="critical"
                      name="Critical Inspections"
                      stroke="#DC2626"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Damage Category Distribution */}
            <section className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
              <div className="mb-3">
                <h2 className="text-base font-semibold text-[#111111]">
                  Damage Category Distribution
                </h2>
                <p className="text-xs text-[#5C5F66]">Breakdown across structural defect classes</p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.category_distribution}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E0" horizontal={false} />
                    <XAxis type="number" tick={{ fill: '#5C5F66', fontSize: 11 }} />
                    <YAxis
                      type="category"
                      dataKey="category"
                      width={130}
                      tick={{ fill: '#111111', fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E4E4E0',
                        borderRadius: 8,
                        color: '#111111',
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="count" name="Defects" fill="#0D99FF" radius={[0, 4, 4, 0]} barSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Severity Distribution */}
            <section className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
              <div className="mb-3">
                <h2 className="text-base font-semibold text-[#111111]">Severity Distribution</h2>
                <p className="text-xs text-[#5C5F66]">Share of inspections by risk tier</p>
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
                        innerRadius={48}
                        outerRadius={78}
                        paddingAngle={2}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      >
                        {data.severity_distribution.map((entry) => (
                          <Cell
                            key={entry.severity}
                            fill={SEVERITY_META[entry.severity]?.chartColor ?? '#0D99FF'}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#E4E4E0',
                          borderRadius: 8,
                          color: '#111111',
                          fontSize: 12,
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2">
                  {data.severity_distribution.map((row) => (
                    <div
                      key={row.severity}
                      className="flex items-center justify-between rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 py-2"
                    >
                      <SeverityBadge severity={row.severity} />
                      <span className="font-mono text-xs font-medium text-[#111111]">
                        {row.count} <span className="text-[#5C5F66]">({row.percentage}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Most Affected Locations */}
            <section className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
              <div className="mb-3">
                <h2 className="text-base font-semibold text-[#111111]">
                  Most Affected Road Locations
                </h2>
                <p className="text-xs text-[#5C5F66]">Top stretches ranked by total defects</p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.top_locations}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E0" horizontal={false} />
                    <XAxis type="number" tick={{ fill: '#5C5F66', fontSize: 11 }} />
                    <YAxis
                      type="category"
                      dataKey="location"
                      width={150}
                      tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)}
                      tick={{ fill: '#111111', fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E4E4E0',
                        borderRadius: 8,
                        color: '#111111',
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="detections" name="Detections" fill="#5551FF" radius={[0, 4, 4, 0]} barSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Geographic Damage Concentration */}
          <section className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
            <div className="mb-3">
              <h2 className="text-base font-semibold text-[#111111]">
                Geographic Damage Concentration
              </h2>
              <p className="text-xs text-[#5C5F66]">
                Regional breakdown of inspected corridors and structural defect density
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E4E4E0] text-[11px] uppercase tracking-wider text-[#5C5F66]">
                    <th className="py-2 pr-4">City / Region</th>
                    <th className="py-2 pr-4">State</th>
                    <th className="py-2 pr-4">Inspections</th>
                    <th className="py-2 pr-4">Detections</th>
                    <th className="py-2">Relative Concentration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E0]">
                  {data.geographic_concentration.map((cityRow) => {
                    const maxDet = Math.max(
                      1,
                      ...data.geographic_concentration.map((c) => c.detections)
                    );
                    const pct = Math.round((cityRow.detections / maxDet) * 100);
                    return (
                      <tr key={cityRow.city}>
                        <td className="py-2.5 pr-4 font-medium text-[#111111]">{cityRow.city}</td>
                        <td className="py-2.5 pr-4 text-[#5C5F66]">{cityRow.state || '—'}</td>
                        <td className="py-2.5 pr-4 font-mono text-[#111111]">
                          {cityRow.inspections}
                        </td>
                        <td className="py-2.5 pr-4 font-mono font-semibold text-[#0D99FF]">
                          {cityRow.detections}
                        </td>
                        <td className="py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-40 overflow-hidden rounded-full bg-[#ECECE8]">
                              <div
                                className="h-full rounded-full bg-[#111111]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono text-[11px] text-[#5C5F66]">{pct}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
