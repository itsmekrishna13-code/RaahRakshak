import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Filter,
  Layers,
  MapPin,
  RotateCcw,
  Search,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiClient, resolveMediaUrl } from '../api/client';
import { RoadMap, type MapLayerMode } from '../components/map/RoadMap';
import { SeverityBadge } from '../components/ui/SeverityBadge';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ApiUnavailableState, EmptyState, LoadingSkeleton } from '../components/ui/StateViews';
import { useApp } from '../context/AppContext';
import type { MapMarker, ReviewStatus, SeverityLevel } from '../types/api';
import { formatDateTime, formatPercent } from '../utils/format';

const SEVERITIES: Array<'All' | SeverityLevel> = ['All', 'Critical', 'High', 'Medium', 'Low'];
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

export const MapPage: React.FC = () => {
  const { settings, pushToast, refreshHealth } = useApp();

  const [markers, setMarkers] = useState<MapMarker[]>([]);
  const [selected, setSelected] = useState<MapMarker | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState<'All' | SeverityLevel>('All');
  const [category, setCategory] = useState('All');
  const [layerMode, setLayerMode] = useState<MapLayerMode>(
    settings.default_map_layer === 'heatmap' ? 'heatmap' : 'clusters'
  );
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const fetchMarkers = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.getMapMarkers(
          {
            search: search.trim() || undefined,
            severity: severity !== 'All' ? severity : undefined,
            category: category !== 'All' ? category : undefined,
          },
          signal
        );
        setMarkers(res.markers);
        setSelected((prev) => {
          if (prev) {
            const match = res.markers.find((m) => m.id === prev.id);
            if (match) return match;
          }
          return res.markers[0] ?? null;
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to fetch infrastructure map markers.');
      } finally {
        setLoading(false);
      }
    },
    [search, severity, category]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void fetchMarkers(controller.signal);
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [fetchMarkers]);

  const handleQuickStatusUpdate = async (nextStatus: ReviewStatus) => {
    if (!selected || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      const updated = await apiClient.updateInspection(selected.id, { review_status: nextStatus });
      setMarkers((prev) =>
        prev.map((m) => (m.id === selected.id ? { ...m, review_status: updated.review_status } : m))
      );
      setSelected((prev) => (prev ? { ...prev, review_status: updated.review_status } : null));
      pushToast({ title: `${selected.id} marked ${nextStatus}`, variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Backend error',
        variant: 'error',
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  if (error && markers.length === 0) {
    return (
      <ApiUnavailableState
        title="Infrastructure Map Data Unavailable"
        message={error}
        onRetry={() => {
          void refreshHealth();
          void fetchMarkers();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#E4E4E0] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#111111]">
            Infrastructure Map
          </h1>
          <p className="mt-1 text-xs text-[#5C5F66]">
            Geo-verified road distress locations with spatial clustering, density heatmap, and
            corridor inspection drilldown.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#5C5F66]" aria-hidden="true" />
          <div
            role="group"
            aria-label="Map visualization layer"
            className="inline-flex rounded-lg border border-[#E4E4E0] bg-white p-0.5"
          >
            {(['clusters', 'markers', 'heatmap'] as MapLayerMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setLayerMode(mode)}
                aria-pressed={layerMode === mode}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  layerMode === mode
                    ? 'bg-[#111111] text-white'
                    : 'text-[#5C5F66] hover:text-[#111111]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="surface-card flex flex-wrap items-center gap-3 rounded-xl border border-[#E4E4E0] bg-white p-4">
        <div className="relative min-w-[220px] flex-1">
          <label htmlFor="map-search" className="sr-only">
            Search location, corridor, or city
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#5C5F66]"
            aria-hidden="true"
          />
          <input
            id="map-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by highway, city, or ID..."
            className="h-9 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] pl-9 pr-3 text-xs text-[#111111] placeholder:text-[#5C5F66]/75 focus:border-[#111111] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-3.5 w-3.5 text-[#5C5F66]" aria-hidden="true" />
          <label htmlFor="map-category" className="sr-only">
            Damage Category
          </label>
          <select
            id="map-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-9 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Categories' : c}
              </option>
            ))}
          </select>
        </div>

        <div role="group" aria-label="Severity filter" className="flex flex-wrap gap-1.5">
          {SEVERITIES.map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverity(sev)}
              aria-pressed={severity === sev}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                severity === sev
                  ? 'border-[#111111] bg-[#E4FF97] text-[#111111]'
                  : 'border-[#E4E4E0] bg-[#FAFAF8] text-[#5C5F66] hover:text-[#111111]'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>

        {(search || severity !== 'All' || category !== 'All') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSeverity('All');
              setCategory('All');
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E0] px-2.5 py-1.5 text-xs text-[#5C5F66] hover:text-[#111111]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        )}

        <span className="ml-auto font-mono text-xs text-[#5C5F66]">
          {loading ? 'Updating...' : `${markers.length} locations`}
        </span>
      </div>

      {/* Map + Selected Detail Panel */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          {loading && markers.length === 0 ? (
            <LoadingSkeleton className="h-[560px]" />
          ) : (
            <RoadMap
              markers={markers}
              selectedMarkerId={selected?.id}
              onSelectMarker={(m) => setSelected(m)}
              layerMode={layerMode}
              heightClassName="h-[520px] xl:h-[600px]"
            />
          )}
        </div>

        <aside
          aria-label="Selected Damage Location Details"
          className="surface-card flex flex-col rounded-xl border border-[#E4E4E0] bg-white p-5 xl:col-span-4"
        >
          {!selected ? (
            <EmptyState
              title="No matching locations"
              description="Adjust your severity, category, or search filters to inspect road markers."
            />
          ) : (
            <div className="flex h-full flex-col justify-between gap-4">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-[#0D99FF]">
                      {selected.id}
                    </span>
                    <h2 className="mt-0.5 text-base font-semibold text-[#111111]">
                      {selected.location_name}
                    </h2>
                    <p className="text-xs text-[#5C5F66]">
                      {selected.corridor} · {selected.city}
                    </p>
                  </div>
                  <SeverityBadge severity={selected.severity} size="md" />
                </div>

                {selected.annotated_url && (
                  <div className="overflow-hidden rounded-lg border border-[#E4E4E0] bg-[#141414]">
                    <img
                      src={resolveMediaUrl(selected.annotated_url)}
                      alt={`Annotated survey media for ${selected.location_name}`}
                      className="h-44 w-full object-cover"
                    />
                  </div>
                )}

                <dl className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-2.5">
                    <dt className="text-[11px] text-[#5C5F66]">Primary Damage</dt>
                    <dd className="mt-0.5 font-medium text-[#111111]">
                      {selected.primary_category}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-2.5">
                    <dt className="text-[11px] text-[#5C5F66]">Detections / Conf</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-[#111111]">
                      {selected.total_detections} · {formatPercent(selected.confidence)}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-2.5">
                    <dt className="text-[11px] text-[#5C5F66]">Coordinates</dt>
                    <dd className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-[#111111]">
                      <MapPin className="h-3 w-3 text-[#0D99FF]" aria-hidden="true" />
                      {selected.latitude.toFixed(4)}, {selected.longitude.toFixed(4)}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-2.5">
                    <dt className="text-[11px] text-[#5C5F66]">Review Status</dt>
                    <dd className="mt-1">
                      <StatusBadge status={selected.review_status} />
                    </dd>
                  </div>
                </dl>

                <p className="font-mono text-[11px] text-[#5C5F66]">
                  Inspected: {formatDateTime(selected.created_at)}
                </p>
              </div>

              <div className="space-y-2 border-t border-[#E4E4E0] pt-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={updatingStatus || selected.review_status === 'Verified'}
                    onClick={() => void handleQuickStatusUpdate('Verified')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] py-2 text-xs font-semibold text-[#0369A1] hover:bg-[#E0F2FE] disabled:opacity-45"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Verify
                  </button>
                  <button
                    type="button"
                    disabled={updatingStatus || selected.review_status === 'Resolved'}
                    onClick={() => void handleQuickStatusUpdate('Resolved')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#A6F4C5] bg-[#ECFDF3] py-2 text-xs font-semibold text-[#0E7A4B] hover:bg-[#DCFCE7] disabled:opacity-45"
                  >
                    Mark Resolved
                  </button>
                </div>

                <Link
                  to={`/reports?highlight=${encodeURIComponent(selected.id)}`}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#111111] py-2 text-xs font-semibold text-white hover:bg-[#2A2A2A]"
                >
                  <span>View Full Report</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
