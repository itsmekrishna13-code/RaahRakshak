import React from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Columns2,
  Compass,
  Cpu,
  HardHat,
  Layers,
  MapPin,
  ScanSearch,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';

const CAPABILITIES = [
  {
    title: 'Automated AI Detection',
    description:
      'High-precision computer vision models identify and classify road defects—including potholes, alligator cracking, edge breaks, and surface ravelling—from standard photos and dashcam videos.',
    icon: ScanSearch,
    accent: '#0D99FF',
  },
  {
    title: 'Precision Visual Verification',
    description:
      'Built-in inspection tools (Side-by-Side, Split Slider, and 4× zoom) empower engineers to audit AI detections before dispatching field crews.',
    icon: Columns2,
    accent: '#111111',
  },
  {
    title: 'Geospatial Corridor Mapping',
    description:
      'Every verified defect is pinned to exact corridor coordinates, giving teams a live map of network health and regional hotspots.',
    icon: MapPin,
    accent: '#C01F32',
  },
  {
    title: 'Actionable Analytics & Reporting',
    description:
      'Centralized command KPIs, severity trends, and one-click CSV exports turn inspection data into budget-ready maintenance reports.',
    icon: BarChart3,
    accent: '#0E7A4B',
  },
];

const AUDIENCES = [
  {
    role: 'Highway O&M Contractors & Toll Operators (NHAI / Expressways)',
    description:
      'Rapidly triage structural fatigue and prioritize high-risk corridors with standardized severity grading.',
    icon: HardHat,
  },
  {
    role: 'Third-Party Road Auditors & Civil Consultants (PWD / PMGSY)',
    description:
      'Optimize maintenance budgets, reduce response times, and maintain audit-ready inspection records.',
    icon: Building2,
  },
  {
    role: 'Large Private Townships / MIDC Parks',
    description:
      'Track long-term pavement degradation trends across regions to plan preventive resurfacing.',
    icon: Compass,
  },
];

const RELIABILITY_STANDARDS = [
  {
    title: 'Real-Time Computer Vision Pipeline',
    description:
      'Built for fast, reliable inference across both static imagery (JPG/PNG/WebP) and video (MP4/WebM/MOV).',
    icon: Cpu,
  },
  {
    title: 'Human-in-the-Loop Verification',
    description:
      'Combines AI speed with engineer review status and field notes for 100% operational accountability.',
    icon: ShieldCheck,
  },
  {
    title: 'End-to-End Integration',
    description:
      'Seamlessly connects detection, mapping, analytics, and reporting in a single unified workspace.',
    icon: Layers,
  },
];

export const HelpPage: React.FC = () => {
  return (
    <div className="space-y-8">
      {/* 1. Hero / Page Header */}
      <div className="flex flex-col gap-4 border-b border-[#E4E4E0] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-3xl">
          <div className="flex items-center gap-3">
            <img
              src="/logo-raahrakshak.jpeg"
              alt="RAAHRAKSHAK logo"
              className="h-11 w-11 shrink-0 rounded-xl border border-[#E4E4E0] bg-white object-cover"
            />
            <h1 className="text-4xl font-bold tracking-tight text-[#111111]">
              About RAAHRAKSHAK
            </h1>
          </div>
          <p className="mt-3 text-base leading-relaxed text-[#5C5F66]">
            Transforming raw road imagery and dashcam footage into geo-verified, actionable
            infrastructure intelligence.
          </p>
        </div>

        <Link
          to="/studio"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-[#111111] px-4.5 text-sm font-semibold text-white transition-colors hover:bg-[#2A2A2A]"
        >
          <ScanSearch className="h-4 w-4 text-[#E4FF97]" aria-hidden="true" />
          <span>Launch AI Detection Studio</span>
        </Link>
      </div>

      {/* 2. Mission & The Problem We Solve (2-Column Editorial Card) */}
      <section
        aria-label="Mission and Problem Statement"
        className="surface-card rounded-2xl border border-[#E4E4E0] bg-white p-6 sm:p-8"
      >
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-10">
          <div className="space-y-3">
            <span className="inline-block rounded-md border border-[#FECAD0] bg-[#FFF1F3] px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C01F32]">
              The Challenge
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-[#111111]">
              Why traditional road inspection falls short
            </h2>
            <p className="text-sm leading-relaxed text-[#5C5F66]">
              Manual highway and municipal road surveys are slow, costly, subjective, and
              inherently reactive. By the time field teams compile visual logs across sprawling
              corridors, early surface hairline cracks and edge wear have already escalated into
              hazardous potholes, structural fatigue, and expensive emergency repairs.
            </p>
          </div>

          <div className="space-y-3 border-t border-[#E4E4E0] pt-6 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
            <span className="inline-block rounded-md bg-[#E4FF97] px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#111111]">
              Our Mission
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-[#111111]">
              Proactive, data-driven infrastructure intelligence
            </h2>
            <p className="text-sm leading-relaxed text-[#5C5F66]">
              RAAHRAKSHAK shifts road maintenance from reactive patching to continuous,
              evidence-backed asset stewardship. Using automated computer vision and real-time
              geospatial tracking, we equip engineering teams to spot deterioration early, verify
              severity objectively, and protect commuters across every corridor.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Core Platform Capabilities (4-Card Grid) */}
      <section aria-label="Core Platform Capabilities" className="space-y-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#111111]">
            Core Platform Capabilities
          </h2>
          <p className="mt-1 text-sm text-[#5C5F66]">
            Four integrated pillars engineered for rapid inspection, verification, and corridor
            prioritization.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.title}
                className="surface-card flex flex-col justify-between rounded-2xl border border-[#E4E4E0] bg-white p-5 transition-colors hover:border-[#111111]"
              >
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4E4E0] bg-[#FAFAF8]">
                    <Icon className="h-5 w-5" style={{ color: cap.accent }} aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-[#111111]">{cap.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5C5F66]">{cap.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Who It's Built For (3-Column Audience Strip) */}
      <section aria-label="Target Stakeholders" className="space-y-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#111111]">Who It&apos;s Built For</h2>
          <p className="mt-1 text-sm text-[#5C5F66]">
            Designed around the workflows of public infrastructure teams and transportation
            authorities.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {AUDIENCES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.role}
                className="surface-card rounded-2xl border border-[#E4E4E0] bg-white p-6"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#111111] text-[#E4FF97]">
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg font-bold text-[#111111]">{item.role}</h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#5C5F66]">{item.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Technology & Reliability Standards (Compact Highlight Band) */}
      <section
        aria-label="Technology and Reliability Standards"
        className="surface-card rounded-2xl border border-[#E4E4E0] bg-white p-6 sm:p-8"
      >
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E0] pb-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#111111]">
              Technology &amp; Reliability Standards
            </h2>
            <p className="mt-1 text-sm text-[#5C5F66]">
              Operational rigor built for high-volume road networks and accountable engineering
              sign-off.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#A6F4C5] bg-[#ECFDF3] px-2.5 py-1 font-mono text-xs font-semibold text-[#0E7A4B]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Audit-Ready Architecture
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {RELIABILITY_STANDARDS.map((std) => {
            const Icon = std.icon;
            return (
              <div key={std.title} className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#111111]">
                  <Icon className="h-4 w-4 text-[#0D99FF]" aria-hidden="true" />
                  <h3 className="text-base font-bold text-[#111111]">{std.title}</h3>
                </div>
                <p className="text-sm leading-relaxed text-[#5C5F66]">{std.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Closing CTA Card */}
      <section
        aria-label="Get Started Call to Action"
        className="surface-card flex flex-col items-start justify-between gap-6 rounded-2xl border border-[#E4E4E0] bg-white p-6 sm:flex-row sm:items-center sm:p-8"
      >
        <div className="space-y-1.5">
          <h2 className="text-2xl font-bold tracking-tight text-[#111111]">
            Ready to inspect your road network?
          </h2>
          <p className="text-sm text-[#5C5F66]">
            Upload road media or test our built-in highway sample in seconds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/studio"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#111111] px-4.5 text-sm font-semibold text-white transition-colors hover:bg-[#2A2A2A]"
          >
            <span>Launch AI Detection Studio</span>
            <ArrowRight className="h-4 w-4 text-[#E4FF97]" aria-hidden="true" />
          </Link>
          <Link
            to="/"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-4 text-sm font-semibold text-[#111111] transition-colors hover:border-[#111111]"
          >
            View Command Dashboard
          </Link>
        </div>
      </section>
    </div>
  );
};
