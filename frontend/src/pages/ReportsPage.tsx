import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Film,
  Image as ImageIcon,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { apiClient, resolveMediaUrl } from '../api/client';
import { SeverityBadge } from '../components/ui/SeverityBadge';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ApiUnavailableState, EmptyState, LoadingSkeleton } from '../components/ui/StateViews';
import { useApp } from '../context/AppContext';
import type { InspectionRecord, ReviewStatus } from '../types/api';
import { formatDateTime, formatPercent } from '../utils/format';

const SEVERITIES = ['All', 'Critical', 'High', 'Medium', 'Low'];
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
const STATUSES: Array<'All' | ReviewStatus> = [
  'All',
  'Pending Review',
  'Verified',
  'Dispatched',
  'Resolved',
  'False Positive',
];

type SortField = 'created_at' | 'id' | 'location_name' | 'severity' | 'confidence' | 'total_detections';

export const ReportsPage: React.FC = () => {
  const { settings, pushToast, refreshHealth } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [items, setItems] = useState<InspectionRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [severity, setSeverity] = useState(() => searchParams.get('severity') || 'All');
  const [category, setCategory] = useState('All');
  const [status, setStatus] = useState(() => searchParams.get('status') || 'All');
  const [mediaType, setMediaType] = useState('All');

  const [sortBy, setSortBy] = useState<SortField>('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [selectedReport, setSelectedReport] = useState<InspectionRecord | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState<ReviewStatus>('Pending Review');
  const [savingUpdate, setSavingUpdate] = useState(false);

  const fetchReports = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.getInspections(
          {
            search: search.trim() || undefined,
            severity: severity !== 'All' ? severity : undefined,
            category: category !== 'All' ? category : undefined,
            status: status !== 'All' ? status : undefined,
            media_type: mediaType !== 'All' ? mediaType : undefined,
            sort_by: sortBy,
            sort_dir: sortDir,
            page,
            page_size: pageSize,
          },
          signal
        );
        setItems(res.items);
        setTotal(res.total);
        setTotalPages(res.total_pages);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to fetch inspection reports.');
      } finally {
        setLoading(false);
      }
    },
    [search, severity, category, status, mediaType, sortBy, sortDir, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void fetchReports(controller.signal);
    }, 160);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [fetchReports]);

  useEffect(() => {
    const hl = searchParams.get('highlight');
    if (!hl) return;
    const controller = new AbortController();
    apiClient
      .getInspectionById(hl, controller.signal)
      .then((rec) => {
        setSelectedReport(rec);
        setStatusDraft(rec.review_status);
        setNotesDraft(rec.notes || '');
      })
      .catch(() => {
        // ignore missing highlight id
      });
    return () => controller.abort();
  }, [searchParams]);

  const openReportDetail = (rec: InspectionRecord) => {
    setSelectedReport(rec);
    setStatusDraft(rec.review_status);
    setNotesDraft(rec.notes || '');
  };

  const closeReportDetail = () => {
    setSelectedReport(null);
    if (searchParams.has('highlight')) {
      const next = new URLSearchParams(searchParams);
      next.delete('highlight');
      setSearchParams(next, { replace: true });
    }
  };

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
    setPage(1);
  };

  const handleSaveReportChanges = async () => {
    if (!selectedReport || savingUpdate) return;
    setSavingUpdate(true);
    try {
      const updated = await apiClient.updateInspection(selectedReport.id, {
        review_status: statusDraft,
        notes: notesDraft,
      });
      setSelectedReport(updated);
      setItems((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      pushToast({ title: `Updated ${updated.id}`, variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Backend error',
        variant: 'error',
      });
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleDeleteReport = async (id: string) => {
    try {
      await apiClient.deleteInspection(id);
      closeReportDetail();
      pushToast({ title: `Deleted inspection ${id}`, variant: 'info' });
      void fetchReports();
    } catch (err) {
      pushToast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Backend error',
        variant: 'error',
      });
    }
  };

  const handleExportCsv = () => {
    const url = apiClient.getExportCsvUrl({
      search: search.trim() || undefined,
      severity: severity !== 'All' ? severity : undefined,
      category: category !== 'All' ? category : undefined,
      status: status !== 'All' ? status : undefined,
      media_type: mediaType !== 'All' ? mediaType : undefined,
    });
    window.open(url, '_blank', 'noopener');
    pushToast({ title: 'Exporting filtered reports CSV', variant: 'info' });
  };

  const handlePrint = () => {
    window.print();
  };

  const resetAll = () => {
    setSearch('');
    setSeverity('All');
    setCategory('All');
    setStatus('All');
    setMediaType('All');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  if (error && items.length === 0) {
    return (
      <ApiUnavailableState
        title="Reports Repository Unavailable"
        message={error}
        onRetry={() => {
          void refreshHealth();
          void fetchReports();
        }}
      />
    );
  }

  const rowPad = settings.table_density === 'compact' ? 'py-2' : 'py-3';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="no-print flex flex-col gap-3 border-b border-[#E4E4E0] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#111111]">
            Inspection Reports
          </h1>
          <p className="mt-1 text-xs text-[#5C5F66]">
            Auditable road damage records with engineer review workflow, CSV export, and
            print-ready PDF output.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E4E4E0] bg-white px-3.5 text-xs font-medium text-[#111111] hover:border-[#111111]"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#0E7A4B]" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#111111] px-3.5 text-xs font-semibold text-white hover:bg-[#2A2A2A]"
          >
            <Printer className="h-4 w-4 text-[#E4FF97]" aria-hidden="true" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print surface-card flex flex-wrap items-center gap-3 rounded-xl border border-[#E4E4E0] bg-white p-4">
        <div className="relative min-w-[210px] flex-1">
          <label htmlFor="rep-search" className="sr-only">
            Search reports
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#5C5F66]"
            aria-hidden="true"
          />
          <input
            id="rep-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search ID, location, highway, or filename..."
            className="h-9 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] pl-9 pr-3 text-xs text-[#111111] placeholder:text-[#5C5F66]/75 focus:border-[#111111] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by damage category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-2.5 text-xs text-[#111111]"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c === 'All' ? 'All Categories' : c}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by severity"
          value={severity}
          onChange={(e) => {
            setSeverity(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-2.5 text-xs text-[#111111]"
        >
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s === 'All' ? 'All Severities' : s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by review status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-2.5 text-xs text-[#111111]"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s === 'All' ? 'All Statuses' : s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by media type"
          value={mediaType}
          onChange={(e) => {
            setMediaType(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-2.5 text-xs text-[#111111]"
        >
          <option value="All">All Media</option>
          <option value="image">Image</option>
          <option value="video">Video</option>
        </select>

        {(search || severity !== 'All' || category !== 'All' || status !== 'All' || mediaType !== 'All') && (
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#E4E4E0] px-2.5 text-xs text-[#5C5F66] hover:text-[#111111]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        )}
      </div>

      {/* Table */}
      <div className="print-surface surface-card overflow-hidden rounded-xl border border-[#E4E4E0] bg-white">
        {loading && items.length === 0 ? (
          <div className="space-y-3 p-4">
            <LoadingSkeleton className="h-10" />
            <LoadingSkeleton className="h-10" />
            <LoadingSkeleton className="h-10" />
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No inspection reports found"
              description="No backend records match your current search or filter criteria."
              action={
                <button
                  type="button"
                  onClick={resetAll}
                  className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white"
                >
                  Clear Filters
                </button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4E4E0] bg-[#FAFAF8] text-[11px] uppercase tracking-wider text-[#5C5F66]">
                <tr>
                  {(
                    [
                      { key: 'id', label: 'Inspection ID' },
                      { key: 'created_at', label: 'Date' },
                      { key: 'location_name', label: 'Location' },
                    ] as const
                  ).map((col) => (
                    <th
                      key={col.key}
                      className="px-4 py-3"
                      aria-sort={
                        sortBy === col.key
                          ? sortDir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                    >
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1 font-semibold hover:text-[#111111]"
                      >
                        {col.label}
                        <ArrowDownUp className="h-3 w-3 opacity-60" aria-hidden="true" />
                      </button>
                    </th>
                  ))}
                  <th className="px-4 py-3">Media</th>
                  <th className="px-4 py-3">Damage Category</th>
                  <th
                    className="px-4 py-3"
                    aria-sort={
                      sortBy === 'severity'
                        ? sortDir === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                  >
                    <button
                      type="button"
                      onClick={() => handleSort('severity')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-[#111111]"
                    >
                      Severity
                      <ArrowDownUp className="h-3 w-3 opacity-60" aria-hidden="true" />
                    </button>
                  </th>
                  <th
                    className="px-4 py-3"
                    aria-sort={
                      sortBy === 'confidence'
                        ? sortDir === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                  >
                    <button
                      type="button"
                      onClick={() => handleSort('confidence')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-[#111111]"
                    >
                      Confidence
                      <ArrowDownUp className="h-3 w-3 opacity-60" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Review Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E0]">
                {items.map((rec) => (
                  <tr
                    key={rec.id}
                    onClick={() => openReportDetail(rec)}
                    className="cursor-pointer transition-colors hover:bg-[#FAFAF8]"
                  >
                    <td className={`px-4 ${rowPad} font-mono font-semibold text-[#111111]`}>
                      {rec.id}
                    </td>
                    <td className={`px-4 ${rowPad} whitespace-nowrap font-mono text-[#5C5F66]`}>
                      {formatDateTime(rec.created_at)}
                    </td>
                    <td className={`px-4 ${rowPad}`}>
                      <div className="font-medium text-[#111111]">{rec.location_name}</div>
                      <div className="text-[11px] text-[#5C5F66]">{rec.city}</div>
                    </td>
                    <td className={`px-4 ${rowPad}`}>
                      <span className="inline-flex items-center gap-1 rounded border border-[#E4E4E0] bg-[#FAFAF8] px-2 py-0.5 font-mono text-[11px] uppercase text-[#111111]">
                        {rec.media_type === 'video' ? (
                          <Film className="h-3 w-3 text-[#5551FF]" aria-hidden="true" />
                        ) : (
                          <ImageIcon className="h-3 w-3 text-[#0D99FF]" aria-hidden="true" />
                        )}
                        {rec.media_type}
                      </span>
                    </td>
                    <td className={`px-4 ${rowPad} text-[#111111]`}>
                      {rec.primary_category}{' '}
                      <span className="font-mono text-[11px] text-[#5C5F66]">
                        ({rec.total_detections})
                      </span>
                    </td>
                    <td className={`px-4 ${rowPad}`}>
                      <SeverityBadge severity={rec.severity} />
                    </td>
                    <td className={`px-4 ${rowPad} font-mono font-medium text-[#111111]`}>
                      {formatPercent(rec.confidence)}
                    </td>
                    <td className={`px-4 ${rowPad}`}>
                      <StatusBadge status={rec.review_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E0] bg-[#FAFAF8] px-4 py-3 text-xs text-[#5C5F66]">
          <span className="font-mono">
            Showing {items.length} of {total} inspection records · Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111111] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111111] disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Report Detail Drawer / Modal */}
      {selectedReport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-dialog-title"
          className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]"
          onClick={closeReportDetail}
        >
          <div
            className="print-surface flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-[#E4E4E0] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E4E4E0] pb-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-sm font-bold text-[#111111]">
                    {selectedReport.id}
                  </span>
                  <SeverityBadge severity={selectedReport.severity} size="md" />
                </div>
                <h2 id="report-dialog-title" className="mt-1 text-lg font-semibold text-[#111111]">
                  {selectedReport.location_name}
                </h2>
                <p className="text-xs text-[#5C5F66]">
                  {selectedReport.corridor} · {selectedReport.city}, {selectedReport.state}
                </p>
              </div>
              <button
                type="button"
                onClick={closeReportDetail}
                aria-label="Close report details"
                className="no-print rounded-lg border border-[#E4E4E0] p-1.5 text-[#5C5F66] hover:border-[#111111] hover:text-[#111111]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {/* Visual Media Comparison */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <p className="mb-1 font-mono text-[11px] font-semibold text-[#5C5F66]">
                    SOURCE MEDIA
                  </p>
                  <img
                    src={resolveMediaUrl(selectedReport.original_url)}
                    alt={`Original media for ${selectedReport.id}`}
                    className="h-44 w-full rounded-lg border border-[#E4E4E0] bg-[#141414] object-cover"
                  />
                </div>
                <div>
                  <p className="mb-1 font-mono text-[11px] font-semibold text-[#111111]">
                    AI ANNOTATED
                  </p>
                  <img
                    src={resolveMediaUrl(selectedReport.annotated_url)}
                    alt={`Annotated media for ${selectedReport.id}`}
                    className="h-44 w-full rounded-lg border border-[#E4E4E0] bg-[#141414] object-cover"
                  />
                </div>
              </div>

              {/* Metadata Grid */}
              <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
                  <dt className="text-[#5C5F66]">Inspection Date</dt>
                  <dd className="mt-1 font-mono text-[#111111]">
                    {formatDateTime(selectedReport.created_at)}
                  </dd>
                </div>
                <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
                  <dt className="text-[#5C5F66]">Coordinates</dt>
                  <dd className="mt-1 font-mono text-[#111111]">
                    {selectedReport.latitude.toFixed(4)}, {selectedReport.longitude.toFixed(4)}
                  </dd>
                </div>
                <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
                  <dt className="text-[#5C5F66]">Mean Confidence</dt>
                  <dd className="mt-1 font-mono font-semibold text-[#0E7A4B]">
                    {formatPercent(selectedReport.confidence)}
                  </dd>
                </div>
              </dl>

              {/* Category Breakdown */}
              <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5C5F66]">
                  Detected Defects ({selectedReport.total_detections})
                </h3>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {Object.entries(selectedReport.category_breakdown || {}).map(([cat, cnt]) => (
                    <span
                      key={cat}
                      className="rounded-md border border-[#E4E4E0] bg-white px-2.5 py-1 text-xs text-[#111111]"
                    >
                      {cat}: <strong className="font-mono text-[#0D99FF]">{cnt}</strong>
                    </span>
                  ))}
                </div>
              </div>

              {/* Engineer Review Workflow */}
              <div className="no-print space-y-3 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5C5F66]">
                  Engineer Review & Disposition
                </h3>
                <div>
                  <label htmlFor="rep-status-select" className="block text-xs font-medium text-[#111111]">
                    Review Status
                  </label>
                  <select
                    id="rep-status-select"
                    value={statusDraft}
                    onChange={(e) => setStatusDraft(e.target.value as ReviewStatus)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E0] bg-white px-3 text-xs text-[#111111]"
                  >
                    {STATUSES.filter((s) => s !== 'All').map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="rep-notes" className="block text-xs font-medium text-[#111111]">
                    Field Engineer Notes
                  </label>
                  <textarea
                    id="rep-notes"
                    rows={3}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E4E4E0] bg-white p-2.5 text-xs text-[#111111]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleDeleteReport(selectedReport.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECAD0] bg-[#FFF1F3] px-3 py-2 text-xs font-medium text-[#C01F32] hover:bg-[#FFE4E8]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete Record
                  </button>

                  <div className="flex items-center gap-2">
                    <a
                      href={resolveMediaUrl(selectedReport.annotated_url)}
                      download={`${selectedReport.id}_annotated.png`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E0] bg-white px-3 py-2 text-xs font-medium text-[#111111] hover:border-[#111111]"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download Image
                    </a>
                    <button
                      type="button"
                      disabled={savingUpdate}
                      onClick={() => void handleSaveReportChanges()}
                      className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2A2A2A] disabled:opacity-50"
                    >
                      {savingUpdate ? 'Saving...' : 'Save Review'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
