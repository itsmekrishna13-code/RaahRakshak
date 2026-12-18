import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BrainCircuit,
  CheckCircle2,
  Clock,
  IndianRupee,
  Send,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient } from '../api/client';
import { SeverityBadge } from '../components/ui/SeverityBadge';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ApiUnavailableState, EmptyState, LoadingSkeleton } from '../components/ui/StateViews';
import { useApp } from '../context/AppContext';
import type { InspectionRecord, SeverityLevel } from '../types/api';
import { SEVERITY_META } from '../utils/format';

interface RepairDecision {
  record: InspectionRecord;
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  decisionTitle: string;
  slaWindow: string;
  materialSpec: string;
  crewSpec: string;
  rationale: string;
  materialCostInr: number;
  laborEquipmentInr: number;
  trafficSafetyInr: number;
  totalCostInr: number;
  mobilizationHours: number;
  executionHours: number;
  curingHours: number;
  totalRepairHours: number;
  estimatedDaysLabel: string;
}

const CATEGORY_UNIT_COST_INR: Record<string, number> = {
  Pothole: 18500,
  'Alligator Crack': 34000,
  'Edge Break': 26000,
  'Manhole Subsidence': 29500,
  'Surface Ravelling': 21000,
  'Transverse Crack': 13500,
  'Longitudinal Crack': 12000,
};

const SEVERITY_COST_MULTIPLIER: Record<SeverityLevel, number> = {
  Low: 1.0,
  Medium: 1.35,
  High: 1.75,
  Critical: 2.25,
};

const SEVERITY_BASE_HOURS: Record<SeverityLevel, { mob: number; perDet: number; cure: number }> = {
  Low: { mob: 1.5, perDet: 1.0, cure: 1.0 },
  Medium: { mob: 2.0, perDet: 1.8, cure: 2.5 },
  High: { mob: 2.5, perDet: 2.8, cure: 4.0 },
  Critical: { mob: 1.5, perDet: 4.2, cure: 6.0 },
};

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatInrCompact(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)} L`;
  return formatInr(amount);
}

function computeRepairDecision(rec: InspectionRecord): RepairDecision {
  const detCount = Math.max(1, rec.total_detections || 1);
  const baseUnit = CATEGORY_UNIT_COST_INR[rec.primary_category] ?? 18000;
  const mult = SEVERITY_COST_MULTIPLIER[rec.severity] ?? 1.25;

  const materialCostInr = Math.round((baseUnit * detCount * mult * 0.56) / 100) * 100;
  const laborEquipmentInr = Math.round((baseUnit * detCount * mult * 0.31) / 100) * 100;
  const trafficSafetyInr =
    rec.severity === 'Critical'
      ? 18000
      : rec.severity === 'High'
        ? 12000
        : rec.severity === 'Medium'
          ? 7000
          : 3500;
  const totalCostInr = materialCostInr + laborEquipmentInr + trafficSafetyInr;

  const hrsCfg = SEVERITY_BASE_HOURS[rec.severity];
  const mobilizationHours = hrsCfg.mob;
  const executionHours = Number((detCount * hrsCfg.perDet).toFixed(1));
  const curingHours = hrsCfg.cure;
  const totalRepairHours = Number((mobilizationHours + executionHours + curingHours).toFixed(1));

  const days = Math.max(1, Math.ceil(totalRepairHours / 8));
  const estimatedDaysLabel =
    totalRepairHours <= 8 ? `${totalRepairHours} hrs (Same Day)` : `${totalRepairHours} hrs (~${days} days)`;

  if (rec.severity === 'Critical') {
    return {
      record: rec,
      priority: 'P1',
      decisionTitle: 'Immediate Lane Closure & Full-Depth Reconstruction',
      slaWindow: 'Dispatch within 6 hours',
      materialSpec: 'Polymer-Modified Bituminous Concrete + Rapid-Set Tack Coat',
      crewSpec: '8-Person Emergency Milling & Paving Unit + Traffic Marshals',
      rationale: `${detCount} high-risk ${rec.primary_category.toLowerCase()} defects detected at ${Math.round(
        rec.confidence * 100
      )}% confidence pose active axle-impact and hydroplaning hazards. Excavate compromised sub-base and compact full-depth patch immediately.`,
      materialCostInr,
      laborEquipmentInr,
      trafficSafetyInr,
      totalCostInr,
      mobilizationHours,
      executionHours,
      curingHours,
      totalRepairHours,
      estimatedDaysLabel,
    };
  }

  if (rec.severity === 'High') {
    return {
      record: rec,
      priority: 'P2',
      decisionTitle: 'Priority Cold Milling & Hot-Mix Asphalt Overlay',
      slaWindow: 'Dispatch within 48 hours',
      materialSpec: 'Dense Bituminous Macadam (DBM) + Hot-Mix Overlay',
      crewSpec: '6-Person Paving Crew + Mini-Milling Machine + Roller',
      rationale: `Advanced ${rec.primary_category.toLowerCase()} distress across ${detCount} zones indicates load-induced pavement fatigue. Mill upper wearing course 50mm and apply hot-mix asphalt overlay before monsoon water ingress.`,
      materialCostInr,
      laborEquipmentInr,
      trafficSafetyInr,
      totalCostInr,
      mobilizationHours,
      executionHours,
      curingHours,
      totalRepairHours,
      estimatedDaysLabel,
    };
  }

  if (rec.severity === 'Medium') {
    return {
      record: rec,
      priority: 'P3',
      decisionTitle: 'Scheduled Crack Sealing & Preventive Resurfacing',
      slaWindow: 'Schedule within 7–14 days',
      materialSpec: 'Rubberized Bitumen Emulsion Crack Sealant + Fine Aggregate',
      crewSpec: '4-Person Preventive Maintenance Crew + Hot-Air Lance',
      rationale: `Moderate ${rec.primary_category.toLowerCase()} progression (${detCount} detections) remains structurally contained. Clean fissures, seal against moisture infiltration, and schedule surface dressing.`,
      materialCostInr,
      laborEquipmentInr,
      trafficSafetyInr,
      totalCostInr,
      mobilizationHours,
      executionHours,
      curingHours,
      totalRepairHours,
      estimatedDaysLabel,
    };
  }

  return {
    record: rec,
    priority: 'P4',
    decisionTitle: 'Routine Micro-Surfacing & Monitoring Watchlist',
    slaWindow: 'Next quarterly maintenance cycle',
    materialSpec: 'Slurry Seal / Micro-Surfacing Emulsion Coat',
    crewSpec: '3-Person Corridor Inspection & Spot-Seal Unit',
    rationale: `Minor surface distress (${detCount} low-severity points) poses minimal structural risk. Add segment to automated quarterly patrol queue and apply preventive micro-seal.`,
    materialCostInr,
    laborEquipmentInr,
    trafficSafetyInr,
    totalCostInr,
    mobilizationHours,
    executionHours,
    curingHours,
    totalRepairHours,
    estimatedDaysLabel,
  };
}

export const DecisionMakingPage: React.FC = () => {
  const { theme, refreshHealth, pushToast } = useApp();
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

  const [records, setRecords] = useState<InspectionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<'All' | SeverityLevel>('All');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dispatching, setDispatching] = useState(false);

  const loadInspections = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getInspections({ page_size: 100, sort_by: 'severity', sort_dir: 'desc' }, signal);
      setRecords(res.items);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Unable to load inspection records for AI decisions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadInspections(controller.signal);
    return () => controller.abort();
  }, [loadInspections]);

  const decisions = useMemo(() => {
    const filtered =
      severityFilter === 'All'
        ? records
        : records.filter((r) => r.severity === severityFilter);
    return filtered.map(computeRepairDecision);
  }, [records, severityFilter]);

  const activeDecision = useMemo(() => {
    if (decisions.length === 0) return null;
    return decisions.find((d) => d.record.id === selectedId) ?? decisions[0];
  }, [decisions, selectedId]);

  const summary = useMemo(() => {
    const totalCostInr = decisions.reduce((sum, d) => sum + d.totalCostInr, 0);
    const totalHours = decisions.reduce((sum, d) => sum + d.totalRepairHours, 0);
    const p1Count = decisions.filter((d) => d.priority === 'P1').length;
    return {
      totalCorridors: decisions.length,
      p1Count,
      totalCostInr,
      totalHours: Number(totalHours.toFixed(1)),
    };
  }, [decisions]);

  // Graph 1: Predicted Cost (INR) per top 10 road inspections
  const corridorCostSeries = useMemo(() => {
    return decisions.slice(0, 10).map((d) => ({
      id: d.record.id,
      location:
        d.record.location_name.length > 20
          ? `${d.record.location_name.slice(0, 19)}…`
          : d.record.location_name,
      costInr: d.totalCostInr,
      hours: d.totalRepairHours,
      severity: d.record.severity,
    }));
  }, [decisions]);

  // Graph 2: Cost (INR) vs Repair Time (Hours) by Severity Tier
  const severityAnalysisSeries = useMemo(() => {
    const order: SeverityLevel[] = ['Critical', 'High', 'Medium', 'Low'];
    return order.map((sev) => {
      const group = decisions.filter((d) => d.record.severity === sev);
      const costInr = group.reduce((s, d) => s + d.totalCostInr, 0);
      const avgHours =
        group.length > 0
          ? Number((group.reduce((s, d) => s + d.totalRepairHours, 0) / group.length).toFixed(1))
          : 0;
      return {
        severity: sev,
        count: group.length,
        costInr,
        avgHours,
      };
    });
  }, [decisions]);

  // Graph 3: Predicted Budget by Damage Category
  const categoryBudgetSeries = useMemo(() => {
    const map = new Map<string, { category: string; costInr: number; hours: number }>();
    decisions.forEach((d) => {
      const cat = d.record.primary_category;
      const cur = map.get(cat) || { category: cat, costInr: 0, hours: 0 };
      cur.costInr += d.totalCostInr;
      cur.hours = Number((cur.hours + d.totalRepairHours).toFixed(1));
      map.set(cat, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.costInr - a.costInr);
  }, [decisions]);

  const handleDispatchCrew = async () => {
    if (!activeDecision || dispatching) return;
    setDispatching(true);
    try {
      const updated = await apiClient.updateInspection(activeDecision.record.id, {
        review_status: 'Dispatched',
        notes: `${activeDecision.decisionTitle} | Est: ${formatInr(
          activeDecision.totalCostInr
        )} | Duration: ${activeDecision.estimatedDaysLabel}`,
      });
      setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      pushToast({
        title: `Crew dispatched for ${updated.id}`,
        description: `${activeDecision.slaWindow} · Est. ${formatInr(activeDecision.totalCostInr)}`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Dispatch failed',
        description: err instanceof Error ? err.message : 'Backend unavailable',
        variant: 'error',
      });
    } finally {
      setDispatching(false);
    }
  };

  if (loading && records.length === 0) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton className="h-20 w-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <LoadingSkeleton className="h-28" />
          <LoadingSkeleton className="h-28" />
          <LoadingSkeleton className="h-28" />
          <LoadingSkeleton className="h-28" />
        </div>
        <LoadingSkeleton className="h-80" />
      </div>
    );
  }

  if (error && records.length === 0) {
    return (
      <ApiUnavailableState
        title="AI Decision Engine Unavailable"
        message={error}
        onRetry={() => {
          void refreshHealth();
          void loadInspections();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E4E4E0] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-4xl font-bold tracking-tight text-[#111111]">
              AI Decision Making
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#E4FF97] px-2.5 py-1 font-mono text-xs font-semibold text-[#111111]">
              <BrainCircuit className="h-3.5 w-3.5" aria-hidden="true" />
              Cost &amp; Time Predictor
            </span>
          </div>
          <p className="mt-1.5 text-sm font-medium text-[#5C5F66]">
            Automated road-repair decisions by structural severity, predicted budget in Indian
            Rupees (₹), and estimated crew repair duration.
          </p>
        </div>

        <div role="group" aria-label="Filter decisions by severity" className="flex flex-wrap gap-1.5">
          {(['All', 'Critical', 'High', 'Medium', 'Low'] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverityFilter(sev)}
              aria-pressed={severityFilter === sev}
              className={`rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors ${
                severityFilter === sev
                  ? 'border-[#111111] bg-[#E4FF97] text-[#111111]'
                  : 'border-[#E4E4E0] bg-white text-[#5C5F66] hover:text-[#111111]'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      {decisions.length === 0 ? (
        <EmptyState
          title="No inspection records for selected severity"
          description="Select All severities or run a new road inspection in AI Detection Studio."
        />
      ) : (
        <>
          {/* Summary KPI Strip */}
          <section
            aria-label="Predicted Repair Budget and Time Summary"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <div className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#111111]">Corridors Assessed</span>
                <Wrench className="h-5 w-5 text-[#0D99FF]" aria-hidden="true" />
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-[#111111]">
                {summary.totalCorridors}
              </p>
              <p className="mt-1 text-xs font-medium text-[#5C5F66]">
                Active AI repair recommendations
              </p>
            </div>

            <div className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#111111]">Immediate P1 Repairs</span>
                <ShieldAlert className="h-5 w-5 text-[#C01F32]" aria-hidden="true" />
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-[#C01F32]">
                {summary.p1Count}
              </p>
              <p className="mt-1 text-xs font-medium text-[#5C5F66]">
                Critical segments (&le; 6h SLA)
              </p>
            </div>

            <div className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#111111]">Predicted Repair Cost</span>
                <IndianRupee className="h-5 w-5 text-[#0E7A4B]" aria-hidden="true" />
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-[#0E7A4B]">
                {formatInrCompact(summary.totalCostInr)}
              </p>
              <p className="mt-1 font-mono text-xs font-medium text-[#5C5F66]">
                Exact: {formatInr(summary.totalCostInr)}
              </p>
            </div>

            <div className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#111111]">Predicted Repair Time</span>
                <Clock className="h-5 w-5 text-[#92580A]" aria-hidden="true" />
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-[#111111]">
                {summary.totalHours} hrs
              </p>
              <p className="mt-1 text-xs font-medium text-[#5C5F66]">
                ~{Math.ceil(summary.totalHours / 8)} crew-days total workload
              </p>
            </div>
          </section>

          {/* Analysis Graphs Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Graph 1: Predicted Cost (INR) & Time by Severity */}
            <section
              aria-label="Predicted Cost and Repair Time by Severity"
              className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5"
            >
              <div className="mb-4">
                <h2 className="text-xl font-bold text-[#111111]">
                  Cost (₹) vs. Repair Duration by Severity
                </h2>
                <p className="text-xs text-[#5C5F66]">
                  Total predicted expenditure (INR) and average repair hours across risk tiers
                </p>
              </div>
              <div className="h-68 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={severityAnalysisSeries}
                    margin={{ top: 8, right: 16, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                    <XAxis dataKey="severity" tick={{ fill: chartCategoryTick, fontSize: 12 }} />
                    <YAxis
                      yAxisId="cost"
                      tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`}
                      tick={{ fill: chartAxisTick, fontSize: 11 }}
                    />
                    <YAxis
                      yAxisId="hrs"
                      orientation="right"
                      tickFormatter={(v: number) => `${v}h`}
                      tick={{ fill: chartAxisTick, fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      formatter={(val: number, name: string) =>
                        name.includes('Cost') ? [formatInr(val), name] : [`${val} hrs`, name]
                      }
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar yAxisId="cost" dataKey="costInr" name="Predicted Cost (₹)" radius={[4, 4, 0, 0]} barSize={32}>
                      {severityAnalysisSeries.map((entry) => (
                        <Cell
                          key={entry.severity}
                          fill={SEVERITY_META[entry.severity]?.chartColor ?? '#0D99FF'}
                        />
                      ))}
                    </Bar>
                    <Line
                      yAxisId="hrs"
                      type="monotone"
                      dataKey="avgHours"
                      name="Avg Repair Time (hrs)"
                      stroke={isDark ? '#E4FF97' : '#111111'}
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Graph 2: Predicted Cost (INR) by Road Segment */}
            <section
              aria-label="Predicted Cost by Corridor Segment"
              className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5"
            >
              <div className="mb-4">
                <h2 className="text-xl font-bold text-[#111111]">
                  Predicted Repair Cost (₹) by Road Corridor
                </h2>
                <p className="text-xs text-[#5C5F66]">
                  Top inspected segments prioritized by estimated INR repair outlay
                </p>
              </div>
              <div className="h-68 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={corridorCostSeries}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} horizontal={false} />
                    <XAxis
                      type="number"
                      tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`}
                      tick={{ fill: chartAxisTick, fontSize: 11 }}
                    />
                    <YAxis
                      type="category"
                      dataKey="location"
                      width={145}
                      tick={{ fill: chartCategoryTick, fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      formatter={(val: number) => [formatInr(val), 'Predicted Cost']}
                    />
                    <Bar dataKey="costInr" name="Predicted Cost (₹)" radius={[0, 4, 4, 0]} barSize={16}>
                      {corridorCostSeries.map((entry) => (
                        <Cell
                          key={entry.id}
                          fill={SEVERITY_META[entry.severity]?.chartColor ?? '#0D99FF'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Graph 3: Budget Allocation by Damage Category */}
          <section
            aria-label="Predicted Budget Allocation by Damage Type"
            className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5"
          >
            <div className="mb-3">
              <h2 className="text-xl font-bold text-[#111111]">
                Budget Allocation by Damage Category (₹)
              </h2>
              <p className="text-xs text-[#5C5F66]">
                Total predicted Rupees required per structural road defect class
              </p>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryBudgetSeries}
                  margin={{ top: 8, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} vertical={false} />
                  <XAxis dataKey="category" tick={{ fill: chartCategoryTick, fontSize: 11 }} />
                  <YAxis
                    tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`}
                    tick={{ fill: chartAxisTick, fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={chartTooltipStyle}
                    formatter={(val: number) => [formatInr(val), 'Estimated Cost']}
                  />
                  <Bar
                    dataKey="costInr"
                    name="Estimated Cost (₹)"
                    fill={isDark ? '#28B8FF' : '#111111'}
                    radius={[4, 4, 0, 0]}
                    barSize={32}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Bottom Split: AI Decision Queue Table + Active Decision Brief */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Table */}
            <section
              aria-label="AI Road Repair Decision Matrix"
              className="surface-card overflow-hidden rounded-xl border border-[#E4E4E0] bg-white xl:col-span-7"
            >
              <div className="border-b border-[#E4E4E0] px-5 py-4">
                <h2 className="text-xl font-bold text-[#111111]">AI Repair Decision Queue</h2>
                <p className="text-xs text-[#5C5F66]">
                  Click any road inspection row to inspect full cost &amp; time breakdown
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E4E4E0] bg-[#FAFAF8] text-[11px] uppercase tracking-wider text-[#5C5F66]">
                    <tr>
                      <th className="px-4 py-3">Priority / ID</th>
                      <th className="px-4 py-3">Road Segment</th>
                      <th className="px-4 py-3">Severity</th>
                      <th className="px-4 py-3">Predicted Cost</th>
                      <th className="px-4 py-3">Repair Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E0]">
                    {decisions.map((d) => {
                      const active = activeDecision?.record.id === d.record.id;
                      return (
                        <tr
                          key={d.record.id}
                          onClick={() => setSelectedId(d.record.id)}
                          className={`cursor-pointer transition-colors ${
                            active ? 'bg-[#E4FF97]/40' : 'hover:bg-[#FAFAF8]'
                          }`}
                        >
                          <td className="px-4 py-3 font-mono font-bold text-[#111111]">
                            <span className="mr-1.5 rounded bg-[#111111] px-1.5 py-0.5 text-[10px] text-[#E4FF97]">
                              {d.priority}
                            </span>
                            {d.record.id}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#111111]">{d.record.location_name}</p>
                            <p className="text-[11px] text-[#5C5F66]">{d.decisionTitle}</p>
                          </td>
                          <td className="px-4 py-3">
                            <SeverityBadge severity={d.record.severity} />
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-[#0E7A4B]">
                            {formatInr(d.totalCostInr)}
                          </td>
                          <td className="px-4 py-3 font-mono text-[#111111]">
                            {d.totalRepairHours} hrs
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Selected AI Decision Brief */}
            <aside
              aria-label="Selected AI Decision Brief"
              className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5 xl:col-span-5"
            >
              {activeDecision && (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2 border-b border-[#E4E4E0] pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#E4FF97] px-2 py-0.5 font-mono text-xs font-bold text-[#111111]">
                          {activeDecision.priority} · {activeDecision.record.id}
                        </span>
                        <SeverityBadge severity={activeDecision.record.severity} />
                      </div>
                      <h2 className="mt-2 text-xl font-bold text-[#111111]">
                        {activeDecision.decisionTitle}
                      </h2>
                      <p className="text-xs text-[#5C5F66]">
                        {activeDecision.record.location_name} · {activeDecision.slaWindow}
                      </p>
                    </div>
                    <StatusBadge status={activeDecision.record.review_status} />
                  </div>

                  <p className="text-sm leading-relaxed text-[#5C5F66]">
                    {activeDecision.rationale}
                  </p>

                  {/* Cost Breakdown (INR) */}
                  <div className="rounded-xl border border-[#E4E4E0] bg-[#FAFAF8] p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between font-bold text-[#111111]">
                      <span>Predicted Cost Breakdown (INR)</span>
                      <span className="font-mono text-base text-[#0E7A4B]">
                        {formatInr(activeDecision.totalCostInr)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#5C5F66]">
                      <span>Materials ({activeDecision.materialSpec.split('+')[0].trim()})</span>
                      <span className="font-mono text-[#111111]">
                        {formatInr(activeDecision.materialCostInr)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#5C5F66]">
                      <span>Crew &amp; Machinery</span>
                      <span className="font-mono text-[#111111]">
                        {formatInr(activeDecision.laborEquipmentInr)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#5C5F66]">
                      <span>Traffic Barricading &amp; Safety</span>
                      <span className="font-mono text-[#111111]">
                        {formatInr(activeDecision.trafficSafetyInr)}
                      </span>
                    </div>
                  </div>

                  {/* Time Breakdown */}
                  <div className="rounded-xl border border-[#E4E4E0] bg-[#FAFAF8] p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between font-bold text-[#111111]">
                      <span>Predicted Repair Timeline</span>
                      <span className="font-mono text-sm text-[#0D99FF]">
                        {activeDecision.estimatedDaysLabel}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono">
                      <div className="rounded-lg border border-[#E4E4E0] bg-white p-2">
                        <span className="block text-[10px] text-[#5C5F66]">Mobilize</span>
                        <strong className="text-[#111111]">
                          {activeDecision.mobilizationHours}h
                        </strong>
                      </div>
                      <div className="rounded-lg border border-[#E4E4E0] bg-white p-2">
                        <span className="block text-[10px] text-[#5C5F66]">Repair</span>
                        <strong className="text-[#111111]">{activeDecision.executionHours}h</strong>
                      </div>
                      <div className="rounded-lg border border-[#E4E4E0] bg-white p-2">
                        <span className="block text-[10px] text-[#5C5F66]">Curing</span>
                        <strong className="text-[#111111]">{activeDecision.curingHours}h</strong>
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-[#5C5F66]">
                    <strong className="text-[#111111]">Recommended Crew:</strong>{' '}
                    {activeDecision.crewSpec}
                  </div>

                  <button
                    type="button"
                    disabled={
                      dispatching ||
                      activeDecision.record.review_status === 'Dispatched' ||
                      activeDecision.record.review_status === 'Resolved'
                    }
                    onClick={() => void handleDispatchCrew()}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#111111] text-sm font-semibold text-white transition-colors hover:bg-[#2A2A2A] disabled:opacity-45"
                  >
                    {activeDecision.record.review_status === 'Dispatched' ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-[#E4FF97]" aria-hidden="true" />
                        Crew Already Dispatched
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4 text-[#E4FF97]" aria-hidden="true" />
                        {dispatching ? 'Dispatching...' : 'Approve AI Decision & Dispatch Crew'}
                      </>
                    )}
                  </button>
                </div>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
};
