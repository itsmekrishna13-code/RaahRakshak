import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BrainCircuit,
  Building2,
  CalendarClock,
  Clock,
  DollarSign,
  Download,
  FileBadge2,
  FileText,
  IndianRupee,
  Mail,
  MapPin,
  Phone,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { resolveMediaUrl } from '../../api/client';
import { useApp } from '../../context/AppContext';
import type { InspectionRecord } from '../../types/api';
import { formatDateTime, formatPercent } from '../../utils/format';
import {
  buildDetailedRepairEstimate,
  COMPANY_CONTRACT_INFO,
  type ExpenseLineItem,
  formatInr,
  formatUsd,
  inrToUsd,
} from '../../utils/repairEstimator';
import { SeverityBadge } from '../ui/SeverityBadge';
import { StatusBadge } from '../ui/StatusBadge';

interface DetailedReportModalProps {
  record: InspectionRecord;
  onClose: () => void;
}

type SectionTab = 'all' | 'overview' | 'charts' | 'ledger';
type ExpenseGroupFilter = 'All' | ExpenseLineItem['group'];
type CurrencyView = 'both' | 'inr' | 'usd';

const GROUP_STYLES: Record<
  ExpenseLineItem['group'],
  { bg: string; text: string; border: string; hex: string }
> = {
  Materials: { bg: '#E0F2FE', text: '#0369A1', border: '#7DD3FC', hex: '#0284C7' },
  Wages: { bg: '#EEF2FF', text: '#4338CA', border: '#A5B4FC', hex: '#6366F1' },
  'Vehicle Rent': { bg: '#FFEDD5', text: '#C2410C', border: '#FDBA74', hex: '#F97316' },
  'Safety & QA': { bg: '#D1FAE5', text: '#047857', border: '#6EE7B7', hex: '#10B981' },
};

const DEFECT_COLORS = ['#EF4444', '#F97316', '#EAB308', '#0EA5E9', '#6366F1', '#10B981'];

export const DetailedReportModal: React.FC<DetailedReportModalProps> = ({ record, onClose }) => {
  const { theme } = useApp();
  const isDark = theme === 'dark';

  const [activeTab, setActiveTab] = useState<SectionTab>('all');
  const [groupFilter, setGroupFilter] = useState<ExpenseGroupFilter>('All');
  const [currencyView, setCurrencyView] = useState<CurrencyView>('both');
  const [contingencyPct, setContingencyPct] = useState<number>(0);
  const [shiftHoursPerDay, setShiftHoursPerDay] = useState<8 | 16>(8);

  // Mark body while modal is open so @media print hides the underlying #root table completely.
  useEffect(() => {
    document.body.classList.add('printing-detail-report');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('printing-detail-report');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const baseEstimate = useMemo(() => buildDetailedRepairEstimate(record), [record]);

  // Apply interactive contingency % & shift speed cleanly across totals, ledger, and charts.
  const estimate = useMemo(() => {
    const mult = 1 + contingencyPct / 100;
    const scale = (n: number) => Math.round((n * mult) / 100) * 100;

    const lineItems = baseEstimate.lineItems.map((li) => {
      const costInr = contingencyPct === 0 ? li.costInr : scale(li.costInr);
      return {
        ...li,
        costInr,
        costUsd: inrToUsd(costInr),
      };
    });

    const materialsInr = lineItems
      .filter((i) => i.group === 'Materials')
      .reduce((s, i) => s + i.costInr, 0);
    const wagesInr = lineItems
      .filter((i) => i.group === 'Wages')
      .reduce((s, i) => s + i.costInr, 0);
    const vehicleRentInr = lineItems
      .filter((i) => i.group === 'Vehicle Rent')
      .reduce((s, i) => s + i.costInr, 0);
    const safetyQaInr = lineItems
      .filter((i) => i.group === 'Safety & QA')
      .reduce((s, i) => s + i.costInr, 0);
    const totalCostInr = materialsInr + wagesInr + vehicleRentInr + safetyQaInr;
    const totalCostUsd = inrToUsd(totalCostInr);

    const normalizedItems = lineItems.map((li) => ({
      ...li,
      sharePercent: Number(((li.costInr / Math.max(1, totalCostInr)) * 100).toFixed(1)),
    }));

    const shiftDays = Math.max(1, Math.ceil(baseEstimate.totalRepairHours / shiftHoursPerDay));
    const estimatedDaysLabel =
      baseEstimate.totalRepairHours <= shiftHoursPerDay
        ? `${baseEstimate.totalRepairHours} hrs (1 Shift)`
        : `${baseEstimate.totalRepairHours} hrs (~${shiftDays} Days @ ${shiftHoursPerDay} hr/day)`;

    const costChartData = [
      { category: 'Materials', inr: materialsInr, usd: inrToUsd(materialsInr), color: '#0284C7' },
      { category: 'Crew Wages', inr: wagesInr, usd: inrToUsd(wagesInr), color: '#6366F1' },
      { category: 'Vehicle Rent', inr: vehicleRentInr, usd: inrToUsd(vehicleRentInr), color: '#F97316' },
      { category: 'Safety & QA', inr: safetyQaInr, usd: inrToUsd(safetyQaInr), color: '#10B981' },
    ];

    let cumulative = 0;
    const phaseTimelineData = baseEstimate.phaseSchedule.map((p, idx) => {
      cumulative = Number((cumulative + p.hours).toFixed(1));
      const shortLabels = ['Mobilize', 'Excavate/Patch', 'Compact/Cure', 'QA & Open'];
      return {
        ...p,
        shortPhase: shortLabels[idx] || p.phase,
        cumulative,
        color: ['#0284C7', '#6366F1', '#F97316', '#10B981'][idx % 4],
      };
    });

    return {
      ...baseEstimate,
      materialsInr,
      wagesInr,
      vehicleRentInr,
      safetyQaInr,
      totalCostInr,
      totalCostUsd,
      lineItems: normalizedItems,
      estimatedDaysLabel,
      shiftDays,
      costChartData,
      phaseTimelineData,
    };
  }, [baseEstimate, contingencyPct, shiftHoursPerDay]);

  const filteredLineItems = useMemo(() => {
    if (groupFilter === 'All') return estimate.lineItems;
    return estimate.lineItems.filter((li) => li.group === groupFilter);
  }, [estimate.lineItems, groupFilter]);

  const filteredSubtotalInr = useMemo(
    () => filteredLineItems.reduce((sum, li) => sum + li.costInr, 0),
    [filteredLineItems]
  );

  const categoryChartData = useMemo(() => {
    const entries = Object.entries(record.category_breakdown || {});
    if (entries.length === 0) {
      return [
        {
          name: record.primary_category || 'Observed Surface',
          count: Math.max(1, record.total_detections),
        },
      ];
    }
    return entries.map(([name, count]) => ({ name, count }));
  }, [record]);

  const chartGrid = isDark ? 'rgba(148,163,184,0.16)' : '#E2E8F0';
  const chartTick = isDark ? '#9BA8BC' : '#475569';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? 'rgba(56,189,248,0.4)' : '#CBD5E1',
    borderRadius: 10,
    color: isDark ? '#F1F5F9' : '#0F172A',
    fontSize: 12,
    boxShadow: '0 8px 24px rgba(15,23,42,0.15)',
  };

  const handlePrintPdf = () => {
    const prevTab = activeTab;
    const prevGroup = groupFilter;
    // Always print the complete report with all sections & rows visible.
    setActiveTab('all');
    setGroupFilter('All');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        setActiveTab(prevTab);
        setGroupFilter(prevGroup);
      }, 250);
    }, 120);
  };

  const handleDownloadHtmlReport = () => {
    const barBlocks = estimate.costChartData
      .map((c) => {
        const pct = Math.max(4, Math.round((c.inr / Math.max(1, estimate.totalCostInr)) * 100));
        return `<div style="margin-bottom:8px">
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px">
            <strong>${c.category}</strong>
            <span>${formatInr(c.inr)} / ${formatUsd(c.usd)} (${pct}%)</span>
          </div>
          <div style="height:10px;border-radius:6px;background:#e2e8f0;overflow:hidden">
            <div style="height:100%;width:${pct}%;background:${c.color}"></div>
          </div>
        </div>`;
      })
      .join('');

    const expenseRows = estimate.lineItems
      .map((li) => {
        const gs = GROUP_STYLES[li.group];
        return `<tr>
          <td style="font-family:monospace;font-weight:700">${li.id}</td>
          <td><span style="display:inline-block;padding:2px 8px;border-radius:12px;font-size:11px;font-weight:700;background:${gs.bg};color:${gs.text};border:1px solid ${gs.border}">${li.group}</span></td>
          <td><strong>${li.item}</strong><br/><small style="color:#475569">${li.basis}</small></td>
          <td style="text-align:right;font-family:monospace">${li.sharePercent}%</td>
          <td style="text-align:right;font-family:monospace;font-weight:700">${formatInr(li.costInr)}</td>
          <td style="text-align:right;font-family:monospace;font-weight:700;color:#0284C7">${formatUsd(li.costUsd)}</td>
        </tr>`;
      })
      .join('');

    const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>${COMPANY_CONTRACT_INFO.projectName} Report - ${record.id}</title>
<style>
  @page{size:A4 portrait;margin:10mm}
  *{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;box-sizing:border-box}
  body{font-family:Inter,Segoe UI,Arial,sans-serif;margin:0;color:#0f172a;background:#f8fafc;line-height:1.45}
  .frame{width:100%;border-collapse:collapse}
  .frame>thead{display:table-header-group}
  .frame>tfoot{display:table-footer-group}
  .banner{background:linear-gradient(100deg,#0b1b3b 0%,#1d4ed8 48%,#0284c7 78%,#0d9488 100%);color:#fff;padding:16px 22px;border-radius:10px 10px 0 0}
  .accent{height:5px;background:linear-gradient(90deg,#e4ff97 0%,#28b8ff 45%,#35e0c1 75%,#f59e0b 100%);border-radius:0 0 8px 8px;margin-bottom:14px}
  .top-row{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
  .brand h1{margin:0;font-size:20px;letter-spacing:.5px;color:#fff}
  .brand p{margin:2px 0 0;font-size:11px;color:#dbeafe}
  .contract{text-align:right;font-size:11px;color:#e0f2fe}
  .content{padding:8px 14px 20px}
  .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:14px 0}
  .kpi{border-radius:10px;padding:12px;border:1px solid #cbd5e1;break-inside:avoid}
  .kpi small{font-size:11px;color:#475569;font-weight:600}
  .kpi strong{display:block;font-size:18px;margin-top:4px;font-family:monospace}
  .box{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:14px;margin-bottom:14px;break-inside:avoid}
  table.ledger{width:100%;border-collapse:collapse;font-size:12px;background:#fff}
  table.ledger th{background:linear-gradient(90deg,#0f172a,#1e3a8a);color:#fff;padding:8px 10px;text-align:left;font-size:11px;text-transform:uppercase}
  table.ledger td{border-bottom:1px solid #e2e8f0;padding:8px 10px;vertical-align:top}
  table.ledger tr.total td{background:#dcfce7;border-top:2px solid #10b981;font-weight:800;font-size:13px}
  table.ledger tfoot{display:table-row-group}
  .foot{background:#0f172a;color:#cbd5e1;font-size:10px;padding:6px 14px;border-radius:6px;display:flex;justify-content:space-between;margin-top:12px}
</style></head><body>
<table class="frame">
  <thead><tr><td>
    <div class="banner">
      <div class="top-row">
        <div class="brand">
          <h1>${COMPANY_CONTRACT_INFO.projectName} — AI Road Damage Report</h1>
          <p>${COMPANY_CONTRACT_INFO.projectTagline}</p>
        </div>
        <div class="contract">
          <strong>${COMPANY_CONTRACT_INFO.companyName}</strong><br/>
          Contract: <strong>${COMPANY_CONTRACT_INFO.contractNo}</strong><br/>
          ${COMPANY_CONTRACT_INFO.email} · ${COMPANY_CONTRACT_INFO.phone} · Ref: ${record.id}
        </div>
      </div>
    </div>
    <div class="accent"></div>
  </td></tr></thead>
  <tfoot><tr><td>
    <div class="foot">
      <span>${COMPANY_CONTRACT_INFO.companyName} · ${COMPANY_CONTRACT_INFO.division}</span>
      <span>Contract: ${COMPANY_CONTRACT_INFO.contractNo} · Report ${record.id}</span>
    </div>
  </td></tr></tfoot>
  <tbody><tr><td class="content">
    <div class="box">
      <strong>${record.location_name}</strong> · ${record.corridor} (${record.city}, ${record.state})<br/>
      <small>Coordinates: ${record.latitude.toFixed(4)}, ${record.longitude.toFixed(4)} · Date: ${formatDateTime(record.created_at)} · Severity: ${record.severity} · Priority: ${estimate.priority}</small>
    </div>
    <div class="grid">
      <div class="kpi" style="background:#ecfdf5;border-color:#6ee7b7"><small>Total Estimate (INR)</small><strong style="color:#047857">${formatInr(estimate.totalCostInr)}</strong></div>
      <div class="kpi" style="background:#f0f9ff;border-color:#7dd3fc"><small>Total Estimate (USD)</small><strong style="color:#0369a1">${formatUsd(estimate.totalCostUsd)}</strong></div>
      <div class="kpi" style="background:#fffbeb;border-color:#fcd34d"><small>Duration Required</small><strong style="color:#b45309;font-size:15px">${estimate.estimatedDaysLabel}</strong></div>
      <div class="kpi" style="background:#eef2ff;border-color:#a5b4fc"><small>AI Observations</small><strong style="color:#4338ca;font-size:15px">${record.total_detections} (${formatPercent(record.confidence)})</strong></div>
    </div>
    <div class="box">
      <h3 style="margin:0 0 6px;color:#1e3a8a">AI Engineering Decision (${estimate.priority})</h3>
      <p style="margin:0 0 6px"><strong>${estimate.decisionTitle}</strong> — ${estimate.rationale}</p>
      <p style="margin:0;font-size:12px;color:#334155"><strong>Materials:</strong> ${estimate.materialSpec} | <strong>Crew:</strong> ${estimate.crewSpec}</p>
    </div>
    <div class="box">
      <h3 style="margin:0 0 10px;color:#0f172a">Graphical Cost Distribution</h3>
      ${barBlocks}
    </div>
    <table class="ledger">
      <thead><tr><th>Code</th><th>Group</th><th>Line Item &amp; Basis</th><th style="text-align:right">Share</th><th style="text-align:right">INR (₹)</th><th style="text-align:right">USD ($)</th></tr></thead>
      <tbody>${expenseRows}</tbody>
      <tfoot><tr class="total"><td colspan="3">Grand Total Budget (+${contingencyPct}% Contingency) · ${estimate.estimatedDaysLabel}</td><td style="text-align:right">100%</td><td style="text-align:right">${formatInr(estimate.totalCostInr)}</td><td style="text-align:right">${formatUsd(estimate.totalCostUsd)}</td></tr></tfoot>
    </table>
    <div class="box" style="margin-top:14px">
      <strong>Field Engineer Notes (${record.review_status}):</strong> ${record.notes || '—'}
    </div>
  </td></tr></tbody>
</table>
</body></html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const objUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objUrl;
    link.download = `${record.id}_detailed_report.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objUrl);
  };

  const showOverview = activeTab === 'all' || activeTab === 'overview';
  const showCharts = activeTab === 'all' || activeTab === 'charts';
  const showLedger = activeTab === 'all' || activeTab === 'ledger';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="full-report-title"
      className="app-theme-shell print-drawer-backdrop fixed inset-0 z-[140] overflow-y-auto bg-slate-950/70 p-2 backdrop-blur-xs sm:p-5"
      onClick={onClose}
    >
      <div
        className="print-surface mx-auto max-w-6xl overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Outer print table repeats the colorful upper taskbar on EVERY printed PDF page */}
        <table className="print-page-frame w-full border-collapse">
          <thead>
            <tr>
              <td className="p-0">
                {/* COLORFUL UPPER TASKBAR WITH PROJECT NAME, COMPANY & CONTRACT DETAILS */}
                <div
                  style={{
                    background:
                      'linear-gradient(105deg, #0B1B3B 0%, #1D4ED8 42%, #0284C7 74%, #0D9488 100%)',
                  }}
                  className="px-5 py-4 text-white print:px-4 print:py-2.5 sm:px-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 print:flex-nowrap print:gap-2">
                    {/* Left: Logo + Colorful Project Name + Tagline */}
                    <div className="flex items-center gap-3.5 print:gap-2.5">
                      <img
                        src="/logo-raahrakshak.jpeg"
                        alt="RAAHRAKSHAK logo"
                        className="h-12 w-12 shrink-0 rounded-xl border-2 border-[#E4FF97]/80 bg-white object-cover shadow-md print:h-9 print:w-9"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2 print:gap-1.5">
                          <span className="font-heading text-2xl font-bold tracking-wide text-white drop-shadow-sm print:text-lg">
                            {COMPANY_CONTRACT_INFO.projectName}
                          </span>
                          <span className="rounded-full bg-[#E4FF97] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0B1B3B]">
                            {record.id}
                          </span>
                          <span className="rounded-full bg-white/20 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white backdrop-blur-xs">
                            {estimate.priority} Priority
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] font-medium text-sky-100 print:text-[9.5px]">
                          {COMPANY_CONTRACT_INFO.projectTagline}
                        </p>
                      </div>
                    </div>

                    {/* Right: Company & Contract Details + Actions */}
                    <div className="flex flex-wrap items-center gap-4 print:shrink-0">
                      <div className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-right text-[11px] leading-snug text-white backdrop-blur-xs print:px-2.5 print:py-1 print:text-[9px]">
                        <div className="flex items-center justify-end gap-1.5 font-bold text-[#E4FF97]">
                          <Building2 className="h-3.5 w-3.5 print:h-3 print:w-3" aria-hidden="true" />
                          <span>{COMPANY_CONTRACT_INFO.companyName}</span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-end gap-1.5 text-sky-100">
                          <FileBadge2 className="h-3 w-3 text-[#35E0C1]" aria-hidden="true" />
                          <span className="font-mono font-semibold">
                            Contract: {COMPANY_CONTRACT_INFO.contractNo}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center justify-end gap-2.5 text-[10px] text-sky-100/95 print:gap-1.5 print:text-[8.5px]">
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-2.5 w-2.5" aria-hidden="true" />
                            {COMPANY_CONTRACT_INFO.email}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Phone className="h-2.5 w-2.5" aria-hidden="true" />
                            {COMPANY_CONTRACT_INFO.phone}
                          </span>
                        </div>
                      </div>

                      <div className="no-print flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handlePrintPdf}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E4FF97] px-3.5 text-xs font-bold text-[#0B1B3B] shadow-sm transition-colors hover:bg-[#D8F97B]"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          Print / Save PDF
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadHtmlReport}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/30 bg-white/15 px-3 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/25"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Export HTML
                        </button>
                        <button
                          type="button"
                          onClick={onClose}
                          aria-label="Close detailed report"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/30 bg-white/15 text-white transition-colors hover:bg-rose-500/80"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bright Colorful Accent Ribbon under taskbar */}
                <div
                  style={{
                    background:
                      'linear-gradient(90deg, #E4FF97 0%, #28B8FF 38%, #6366F1 68%, #F97316 100%)',
                  }}
                  className="h-1.5 w-full"
                />
              </td>
            </tr>
          </thead>

          <tfoot>
            <tr>
              <td className="p-0">
                <div
                  style={{
                    background: 'linear-gradient(90deg, #0B1B3B 0%, #1E3A8A 60%, #0D9488 100%)',
                  }}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-2 text-[10px] font-medium text-sky-100"
                >
                  <span>
                    {COMPANY_CONTRACT_INFO.companyName} · {COMPANY_CONTRACT_INFO.division}
                  </span>
                  <span className="font-mono">
                    Contract: {COMPANY_CONTRACT_INFO.contractNo} · Ref: {record.id} ·{' '}
                    {formatDateTime(record.created_at)}
                  </span>
                </div>
              </td>
            </tr>
          </tfoot>

          <tbody>
            <tr>
              <td className="p-0">
                {/* Report Title & Interactive Controls Ribbon */}
                <div className="space-y-4 border-b border-[#E4E4E0] bg-[#F8FAFC] px-5 py-4 sm:px-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2
                          id="full-report-title"
                          className="text-2xl font-bold tracking-tight text-[#111111]"
                        >
                          AI Road Damage &amp; Repair Cost Estimation Report
                        </h2>
                        <SeverityBadge severity={record.severity} size="md" />
                        <StatusBadge status={record.review_status} />
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#5C5F66]">
                        <span className="inline-flex items-center gap-1 font-medium text-[#111111]">
                          <MapPin className="h-3.5 w-3.5 text-[#0284C7]" aria-hidden="true" />
                          {record.location_name} · {record.corridor} ({record.city}, {record.state})
                        </span>
                        <span className="font-mono">
                          {record.latitude.toFixed(4)}, {record.longitude.toFixed(4)}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono">
                          <CalendarClock className="h-3.5 w-3.5 text-[#6366F1]" aria-hidden="true" />
                          {formatDateTime(record.created_at)}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Interactive Controls Bar (hidden in PDF) */}
                  <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CBD5E1] bg-white p-3">
                    {/* Section Tabs */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'All Sections' },
                          { id: 'overview', label: 'Overview & Video' },
                          { id: 'charts', label: 'Colorful Graphs' },
                          { id: 'ledger', label: 'Cost Ledger' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                            activeTab === tab.id
                              ? 'bg-gradient-to-r from-[#1D4ED8] to-[#0284C7] text-white shadow-xs'
                              : 'bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      {/* Currency Focus */}
                      <div className="inline-flex items-center rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-0.5">
                        {(
                          [
                            { id: 'both', label: '₹ + $' },
                            { id: 'inr', label: 'INR ₹' },
                            { id: 'usd', label: 'USD $' },
                          ] as const
                        ).map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setCurrencyView(c.id)}
                            className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                              currencyView === c.id
                                ? 'bg-[#0D9488] text-white'
                                : 'text-[#475569] hover:text-[#0F172A]'
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>

                      {/* Work Shift Mode */}
                      <button
                        type="button"
                        onClick={() => setShiftHoursPerDay((h) => (h === 8 ? 16 : 8))}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                          shiftHoursPerDay === 16
                            ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]'
                            : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#334155] hover:border-[#0284C7]'
                        }`}
                      >
                        <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                        {shiftHoursPerDay === 16 ? 'Fast-Track (16 hr/day)' : 'Standard (8 hr/day)'}
                      </button>

                      {/* Contingency Buffer Slider */}
                      <div className="flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1">
                        <SlidersHorizontal className="h-3.5 w-3.5 text-[#6366F1]" aria-hidden="true" />
                        <label htmlFor="contingency-range" className="text-[11px] font-medium text-[#475569]">
                          Contingency:
                        </label>
                        <input
                          id="contingency-range"
                          type="range"
                          min={0}
                          max={20}
                          step={5}
                          value={contingencyPct}
                          onChange={(e) => setContingencyPct(Number(e.target.value))}
                          className="w-16 accent-[#6366F1]"
                        />
                        <span className="font-mono text-[11px] font-bold text-[#4338CA]">
                          +{contingencyPct}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Main Printable Body */}
                <div className="space-y-6 p-5 print:space-y-3 print:p-3 sm:p-6">
                  {/* COLORFUL KPI CARDS */}
                  <div className="print-avoid-break grid grid-cols-1 gap-3.5 print:grid-cols-4 print:gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <div
                      style={{
                        background: 'linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)',
                        borderColor: '#6EE7B7',
                      }}
                      className="rounded-xl border p-4 shadow-xs"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-[#065F46]">
                        <span>Estimated Total (INR)</span>
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#059669] text-white">
                          <IndianRupee className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </div>
                      <p className="mt-2 font-mono text-2xl font-extrabold text-[#064E3B]">
                        {formatInr(estimate.totalCostInr)}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-[#047857]">
                        Includes +{contingencyPct}% buffer · Materials, Wages &amp; Rent
                      </p>
                    </div>

                    <div
                      style={{
                        background: 'linear-gradient(135deg, #F0F9FF 0%, #BAE6FD 100%)',
                        borderColor: '#38BDF8',
                      }}
                      className="rounded-xl border p-4 shadow-xs"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-[#075985]">
                        <span>Estimated Total (USD)</span>
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0284C7] text-white">
                          <DollarSign className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </div>
                      <p className="mt-2 font-mono text-2xl font-extrabold text-[#0C4A6E]">
                        {formatUsd(estimate.totalCostUsd)}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] font-medium text-[#0369A1]">
                        @ 1 USD = ₹{estimate.exchangeRateInr}
                      </p>
                    </div>

                    <div
                      style={{
                        background: 'linear-gradient(135deg, #FFFBEB 0%, #FDE68A 100%)',
                        borderColor: '#F59E0B',
                      }}
                      className="rounded-xl border p-4 shadow-xs"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-[#92400E]">
                        <span>Duration Required</span>
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#D97706] text-white">
                          <Clock className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </div>
                      <p className="mt-2 font-mono text-lg font-extrabold text-[#78350F]">
                        {estimate.estimatedDaysLabel}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-[#B45309]">
                        {estimate.slaWindow}
                      </p>
                    </div>

                    <div
                      style={{
                        background: 'linear-gradient(135deg, #EEF2FF 0%, #C7D2FE 100%)',
                        borderColor: '#818CF8',
                      }}
                      className="rounded-xl border p-4 shadow-xs"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-[#3730A3]">
                        <span>AI Observations</span>
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#4F46E5] text-white">
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </div>
                      <p className="mt-2 font-mono text-xl font-extrabold text-[#312E81]">
                        {record.total_detections} Detections
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-[#4338CA]">
                        {estimate.effectiveDefectUnits} repair zone(s) ·{' '}
                        {formatPercent(record.confidence)} confidence
                      </p>
                    </div>
                  </div>

                  {/* SECTION 1: AI Decision Brief & Visual Evidence */}
                  {showOverview && (
                    <div className="print-avoid-break grid grid-cols-1 gap-5 print:grid-cols-12 print:gap-3 lg:grid-cols-12">
                      <div className="space-y-3 rounded-xl border border-[#C7D2FE] bg-gradient-to-br from-[#F8FAFC] to-[#EEF2FF] p-5 print:col-span-5 print:p-3.5 lg:col-span-5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#0284C7] text-white">
                            <BrainCircuit className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <h3 className="text-base font-bold text-[#111111]">
                            AI Engineering Decision Brief
                          </h3>
                        </div>
                        <div className="inline-flex rounded-full bg-[#1E3A8A] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#E4FF97]">
                          {estimate.priority} ACTION · {estimate.slaWindow}
                        </div>
                        <p className="text-sm font-bold text-[#0F172A]">{estimate.decisionTitle}</p>
                        <p className="text-xs leading-relaxed text-[#334155]">{estimate.rationale}</p>

                        <dl className="space-y-2 border-t border-[#CBD5E1] pt-3 text-xs">
                          <div>
                            <dt className="font-semibold text-[#0F172A]">Material Specification</dt>
                            <dd className="text-[#475569]">{estimate.materialSpec}</dd>
                          </div>
                          <div>
                            <dt className="font-semibold text-[#0F172A]">Recommended Crew &amp; Fleet</dt>
                            <dd className="text-[#475569]">{estimate.crewSpec}</dd>
                          </div>
                          <div>
                            <dt className="font-semibold text-[#0F172A]">Inspector / Survey Source</dt>
                            <dd className="font-mono text-[#475569]">
                              {record.inspector} · {record.source_filename}
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <div className="space-y-3 rounded-xl border border-[#BAE6FD] bg-gradient-to-br from-[#F8FAFC] to-[#F0F9FF] p-5 print:col-span-7 print:p-3.5 lg:col-span-7">
                        <h3 className="text-base font-bold text-[#111111]">
                          Visual Survey Evidence ({record.media_type.toUpperCase()})
                        </h3>
                        {record.media_type === 'video' && record.annotated_video_url ? (
                          <div className="space-y-3">
                            <div className="overflow-hidden rounded-lg border-2 border-[#0284C7]/40 bg-black">
                              <video
                                key={record.annotated_video_url}
                                src={resolveMediaUrl(record.annotated_video_url)}
                                controls
                                autoPlay
                                loop
                                muted
                                playsInline
                                className="h-56 w-full object-contain"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <img
                                src={resolveMediaUrl(record.original_url)}
                                alt="Original source keyframe"
                                className="h-24 w-full rounded-lg border border-[#CBD5E1] bg-[#141414] object-cover"
                              />
                              <img
                                src={resolveMediaUrl(record.annotated_url)}
                                alt="YOLO annotated keyframe"
                                className="h-24 w-full rounded-lg border-2 border-[#EF4444]/50 bg-[#141414] object-cover"
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <p className="mb-1 font-mono text-[10px] font-bold text-[#475569]">
                                SOURCE MEDIA
                              </p>
                              <img
                                src={resolveMediaUrl(record.original_url)}
                                alt="Original road media"
                                className="h-52 w-full rounded-lg border border-[#CBD5E1] bg-[#141414] object-cover"
                              />
                            </div>
                            <div>
                              <p className="mb-1 font-mono text-[10px] font-bold text-[#0284C7]">
                                AI ANNOTATED OUTPUT
                              </p>
                              <img
                                src={resolveMediaUrl(record.annotated_url)}
                                alt="Annotated road media"
                                className="h-52 w-full rounded-lg border-2 border-[#0284C7]/60 bg-[#141414] object-cover"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* SECTION 2: COLORFUL INTERACTIVE GRAPHICAL ANALYSIS (4 CHARTS) */}
                  {showCharts && (
                    <div
                      style={{ breakBefore: 'page', pageBreakBefore: 'always' }}
                      className="space-y-4 print:pt-2"
                    >
                      <div className="flex items-center justify-between border-l-4 border-[#0284C7] pl-3">
                        <h3 className="text-lg font-bold text-[#111111]">
                          Colorful Graphical Analysis &amp; Forecasts
                        </h3>
                        <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#0369A1]">
                          Interactive Charts · Live Totals
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-4 print:grid-cols-2 print:gap-2.5 lg:grid-cols-2">
                        {/* Chart 1: Expense Distribution Donut */}
                        <div className="print-avoid-break rounded-xl border border-[#CBD5E1] bg-white p-4 shadow-xs">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-bold text-[#0F172A]">
                              Expense Share Breakdown
                            </p>
                            <span className="rounded bg-[#ECFDF5] px-2 py-0.5 font-mono text-[10px] font-bold text-[#047857]">
                              {formatInr(estimate.totalCostInr)}
                            </span>
                          </div>
                          <div className="mt-2 h-56 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  data={estimate.costChartData}
                                  dataKey="inr"
                                  nameKey="category"
                                  cx="50%"
                                  cy="50%"
                                  innerRadius={48}
                                  outerRadius={82}
                                  paddingAngle={4}
                                  isAnimationActive={false}
                                >
                                  {estimate.costChartData.map((entry) => (
                                    <Cell key={entry.category} fill={entry.color} />
                                  ))}
                                </Pie>
                                <Tooltip
                                  contentStyle={tooltipStyle}
                                  formatter={(val: number) => [
                                    `${formatInr(val)} (${formatUsd(inrToUsd(val))})`,
                                    'Allocation',
                                  ]}
                                />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            {estimate.costChartData.map((c) => {
                              const pct = Math.round(
                                (c.inr / Math.max(1, estimate.totalCostInr)) * 100
                              );
                              return (
                                <div
                                  key={c.category}
                                  className="flex items-center justify-between rounded-md bg-[#F8FAFC] px-2 py-1"
                                >
                                  <span className="inline-flex items-center gap-1.5 font-medium text-[#334155]">
                                    <span
                                      className="h-2.5 w-2.5 rounded-full"
                                      style={{ backgroundColor: c.color }}
                                    />
                                    {c.category}
                                  </span>
                                  <span className="font-mono font-bold text-[#0F172A]">{pct}%</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Chart 2: Category Budget Comparison Bar Chart */}
                        <div className="print-avoid-break rounded-xl border border-[#CBD5E1] bg-white p-4 shadow-xs">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-bold text-[#0F172A]">
                              Budget by Expense Group ({currencyView === 'usd' ? 'USD $' : 'INR ₹'})
                            </p>
                            <span className="rounded bg-[#F0F9FF] px-2 py-0.5 font-mono text-[10px] font-bold text-[#0369A1]">
                              {formatUsd(estimate.totalCostUsd)} USD
                            </span>
                          </div>
                          <div className="mt-2 h-64 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart
                                data={estimate.costChartData}
                                margin={{ top: 12, right: 14, left: 4, bottom: 8 }}
                              >
                                <CartesianGrid stroke={chartGrid} strokeDasharray="3 3" />
                                <XAxis
                                  dataKey="category"
                                  tick={{ fill: chartTick, fontSize: 11 }}
                                />
                                <YAxis
                                  tick={{ fill: chartTick, fontSize: 10 }}
                                  tickFormatter={(v: number) =>
                                    currencyView === 'usd'
                                      ? `$${Math.round(v / 100) / 10}k`
                                      : `₹${Math.round(v / 1000)}k`
                                  }
                                />
                                <Tooltip
                                  contentStyle={tooltipStyle}
                                  formatter={(val: number) =>
                                    currencyView === 'usd'
                                      ? [formatUsd(val), 'Cost (USD)']
                                      : [`${formatInr(val)} (${formatUsd(inrToUsd(val))})`, 'Cost']
                                  }
                                />
                                <Bar
                                  dataKey={currencyView === 'usd' ? 'usd' : 'inr'}
                                  radius={[8, 8, 0, 0]}
                                  isAnimationActive={false}
                                >
                                  {estimate.costChartData.map((c) => (
                                    <Cell key={c.category} fill={c.color} />
                                  ))}
                                </Bar>
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </div>

                        {/* Chart 3: Detected Defect Classes */}
                        <div className="print-avoid-break rounded-xl border border-[#CBD5E1] bg-white p-4 shadow-xs">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-bold text-[#0F172A]">
                              Detected Defect Classes (YOLO11n)
                            </p>
                            <span className="rounded bg-[#FEE2E2] px-2 py-0.5 font-mono text-[10px] font-bold text-[#B91C1C]">
                              {record.total_detections} Total
                            </span>
                          </div>
                          <div className="mt-2 h-56 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart
                                data={categoryChartData}
                                margin={{ top: 10, right: 14, left: -12, bottom: 10 }}
                              >
                                <CartesianGrid stroke={chartGrid} strokeDasharray="3 3" />
                                <XAxis dataKey="name" tick={{ fill: chartTick, fontSize: 10 }} />
                                <YAxis tick={{ fill: chartTick, fontSize: 10 }} allowDecimals={false} />
                                <Tooltip contentStyle={tooltipStyle} />
                                <Bar dataKey="count" radius={[8, 8, 0, 0]} isAnimationActive={false}>
                                  {categoryChartData.map((entry, idx) => (
                                    <Cell
                                      key={entry.name}
                                      fill={DEFECT_COLORS[idx % DEFECT_COLORS.length]}
                                    />
                                  ))}
                                </Bar>
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </div>

                        {/* Chart 4: Repair Duration + Cumulative Hours */}
                        <div className="print-avoid-break rounded-xl border border-[#CBD5E1] bg-white p-4 shadow-xs">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-bold text-[#0F172A]">
                              Work Phase Duration &amp; Cumulative Schedule (hrs)
                            </p>
                            <span className="rounded bg-[#FEF3C7] px-2 py-0.5 font-mono text-[10px] font-bold text-[#B45309]">
                              {estimate.totalRepairHours} hrs total
                            </span>
                          </div>
                          <div className="mt-2 h-56 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <ComposedChart
                                data={estimate.phaseTimelineData}
                                margin={{ top: 10, right: 16, left: -10, bottom: 8 }}
                              >
                                <CartesianGrid stroke={chartGrid} strokeDasharray="3 3" />
                                <XAxis
                                  dataKey="shortPhase"
                                  tick={{ fill: chartTick, fontSize: 10 }}
                                />
                                <YAxis tick={{ fill: chartTick, fontSize: 10 }} />
                                <Tooltip
                                  contentStyle={tooltipStyle}
                                  formatter={(val: number, name: string) => [
                                    `${val} hrs`,
                                    name === 'cumulative' ? 'Cumulative Time' : 'Phase Hours',
                                  ]}
                                />
                                <Bar dataKey="hours" radius={[8, 8, 0, 0]} isAnimationActive={false}>
                                  {estimate.phaseTimelineData.map((p) => (
                                    <Cell key={p.phase} fill={p.color} />
                                  ))}
                                </Bar>
                                <Line
                                  type="monotone"
                                  dataKey="cumulative"
                                  stroke="#0F172A"
                                  strokeWidth={2.5}
                                  isAnimationActive={false}
                                  dot={{ r: 4, fill: '#E4FF97', stroke: '#0F172A', strokeWidth: 2 }}
                                />
                              </ComposedChart>
                            </ResponsiveContainer>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SECTION 3: COLORFUL ITEMIZED EXPENSE LEDGER (INR + USD) */}
                  {showLedger && (
                    <div
                      style={{ breakBefore: 'page', pageBreakBefore: 'always' }}
                      className="space-y-4 print:space-y-2.5 print:pt-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-l-4 border-[#10B981] pl-3">
                        <h3 className="text-lg font-bold text-[#111111]">
                          Itemized Cost Estimation Ledger (INR ₹ &amp; USD $)
                        </h3>
                        <span className="font-mono text-[11px] font-semibold text-[#475569]">
                          1 USD = ₹{estimate.exchangeRateInr} · Contingency +{contingencyPct}%
                        </span>
                      </div>

                      {/* Colorful Subtotal Cards + Interactive Filter Pills */}
                      <div className="print-avoid-break grid grid-cols-2 gap-3 print:grid-cols-4 print:gap-2 lg:grid-cols-4">
                        {(
                          [
                            {
                              group: 'Materials',
                              icon: Wrench,
                              inr: estimate.materialsInr,
                              bg: 'from-[#E0F2FE] to-[#BAE6FD]',
                              border: '#7DD3FC',
                              color: '#0369A1',
                            },
                            {
                              group: 'Wages',
                              icon: Users,
                              inr: estimate.wagesInr,
                              bg: 'from-[#EEF2FF] to-[#E0E7FF]',
                              border: '#A5B4FC',
                              color: '#4338CA',
                            },
                            {
                              group: 'Vehicle Rent',
                              icon: Truck,
                              inr: estimate.vehicleRentInr,
                              bg: 'from-[#FFEDD5] to-[#FED7AA]',
                              border: '#FDBA74',
                              color: '#C2410C',
                            },
                            {
                              group: 'Safety & QA',
                              icon: ShieldCheck,
                              inr: estimate.safetyQaInr,
                              bg: 'from-[#D1FAE5] to-[#A7F3D0]',
                              border: '#6EE7B7',
                              color: '#047857',
                            },
                          ] as const
                        ).map((card) => {
                          const Icon = card.icon;
                          const isSelected = groupFilter === card.group;
                          return (
                            <button
                              key={card.group}
                              type="button"
                              onClick={() =>
                                setGroupFilter((cur) => (cur === card.group ? 'All' : card.group))
                              }
                              style={{ borderColor: isSelected ? '#0F172A' : card.border }}
                              className={`rounded-xl border bg-gradient-to-br ${card.bg} p-3 text-left text-xs transition-all hover:shadow-sm ${
                                isSelected ? 'ring-2 ring-[#0F172A]/25' : ''
                              }`}
                            >
                              <div
                                className="flex items-center gap-1.5 font-bold"
                                style={{ color: card.color }}
                              >
                                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                                {card.group}
                              </div>
                              <p className="mt-1 font-mono text-sm font-extrabold text-[#0F172A]">
                                {currencyView !== 'usd' && formatInr(card.inr)}{' '}
                                {currencyView === 'both' && (
                                  <span className="text-[11px] font-semibold text-[#334155]">
                                    ({formatUsd(inrToUsd(card.inr))})
                                  </span>
                                )}
                                {currencyView === 'usd' && formatUsd(inrToUsd(card.inr))}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      {groupFilter !== 'All' && (
                        <div className="no-print flex items-center justify-between rounded-lg bg-[#F0F9FF] px-3 py-2 text-xs text-[#0369A1]">
                          <span>
                            Showing <strong>{groupFilter}</strong> expenses only (Subtotal:{' '}
                            <strong className="font-mono">
                              {formatInr(filteredSubtotalInr)} /{' '}
                              {formatUsd(inrToUsd(filteredSubtotalInr))}
                            </strong>
                            )
                          </span>
                          <button
                            type="button"
                            onClick={() => setGroupFilter('All')}
                            className="font-bold underline"
                          >
                            Show All Categories
                          </button>
                        </div>
                      )}

                      <div className="overflow-x-auto rounded-xl border border-[#CBD5E1]">
                        <table className="ledger-table w-full border-collapse text-left text-xs">
                          <thead
                            style={{
                              background:
                                'linear-gradient(90deg, #0B1B3B 0%, #1E3A8A 65%, #0D9488 100%)',
                            }}
                            className="text-[11px] uppercase tracking-wider text-white"
                          >
                            <tr>
                              <th className="px-4 py-3">Code</th>
                              <th className="px-4 py-3">Expense Group</th>
                              <th className="px-4 py-3">Line Item &amp; Basis</th>
                              <th className="px-4 py-3 text-right">Share</th>
                              {currencyView !== 'usd' && (
                                <th className="px-4 py-3 text-right">Cost (INR ₹)</th>
                              )}
                              {currencyView !== 'inr' && (
                                <th className="px-4 py-3 text-right">Cost (USD $)</th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0]">
                            {filteredLineItems.map((row, idx) => {
                              const gs = GROUP_STYLES[row.group];
                              return (
                                <tr
                                  key={row.id}
                                  className={`print-avoid-break ${
                                    idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'
                                  } hover:bg-[#EFF6FF]`}
                                >
                                  <td className="px-4 py-2.5 print:px-2.5 print:py-1.5 font-mono font-bold text-[#0F172A]">
                                    {row.id}
                                  </td>
                                  <td className="px-4 py-2.5 print:px-2.5 print:py-1.5">
                                    <span
                                      style={{
                                        backgroundColor: gs.bg,
                                        color: gs.text,
                                        borderColor: gs.border,
                                      }}
                                      className="inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                                    >
                                      {row.group}
                                    </span>
                                  </td>
                                  <td className="px-4 py-2.5 print:px-2.5 print:py-1.5">
                                    <div className="font-semibold text-[#0F172A]">{row.item}</div>
                                    <div className="text-[11px] text-[#475569]">{row.basis}</div>
                                  </td>
                                  <td className="px-4 py-2.5 print:px-2.5 print:py-1.5 text-right font-mono font-semibold text-[#475569]">
                                    {row.sharePercent}%
                                  </td>
                                  {currencyView !== 'usd' && (
                                    <td className="px-4 py-2.5 print:px-2.5 print:py-1.5 text-right font-mono font-bold text-[#065F46]">
                                      {formatInr(row.costInr)}
                                    </td>
                                  )}
                                  {currencyView !== 'inr' && (
                                    <td className="px-4 py-2.5 print:px-2.5 print:py-1.5 text-right font-mono font-bold text-[#0284C7]">
                                      {formatUsd(row.costUsd)}
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr
                              style={{
                                background: 'linear-gradient(90deg, #DCFCE7 0%, #E4FF97 100%)',
                              }}
                              className="print-avoid-break border-t-2 border-[#10B981] font-extrabold text-[#0B1B3B]"
                            >
                              <td colSpan={3} className="px-4 py-3 text-xs uppercase tracking-wide">
                                {groupFilter === 'All'
                                  ? `Grand Total Budget & Duration (${estimate.estimatedDaysLabel})`
                                  : `${groupFilter} Subtotal`}
                              </td>
                              <td className="px-4 py-3 text-right font-mono">
                                {groupFilter === 'All'
                                  ? '100%'
                                  : `${Math.round((filteredSubtotalInr / Math.max(1, estimate.totalCostInr)) * 100)}%`}
                              </td>
                              {currencyView !== 'usd' && (
                                <td className="px-4 py-3 text-right font-mono text-sm text-[#064E3B]">
                                  {formatInr(filteredSubtotalInr)}
                                </td>
                              )}
                              {currencyView !== 'inr' && (
                                <td className="px-4 py-3 text-right font-mono text-sm text-[#0C4A6E]">
                                  {formatUsd(inrToUsd(filteredSubtotalInr))}
                                </td>
                              )}
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Field Engineer Notes */}
                  <div className="print-avoid-break rounded-xl border border-[#CBD5E1] bg-gradient-to-r from-[#F8FAFC] to-[#F0FDFA] p-4 text-xs">
                    <p className="font-bold uppercase tracking-wider text-[#0F766E]">
                      Field Engineer Notes &amp; Disposition ({record.review_status})
                    </p>
                    <p className="mt-1.5 text-[#1E293B]">
                      {record.notes || 'No custom engineer notes entered for this inspection.'}
                    </p>
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>,
    document.body
  );
};
