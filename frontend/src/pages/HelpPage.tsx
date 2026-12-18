import React from 'react';
import { BookOpen, Code2, Keyboard, Layers, ScanSearch, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SeverityBadge } from '../components/ui/SeverityBadge';

const ENDPOINTS = [
  { method: 'GET', path: '/api/health', desc: 'Backend service health, model metadata & upload limits' },
  { method: 'GET', path: '/api/dashboard', desc: 'Command KPIs, map markers, critical alerts & distributions' },
  { method: 'POST', path: '/api/detect', desc: 'Multipart image/video upload for road-damage inference' },
  { method: 'GET', path: '/api/inspections', desc: 'Searchable, filterable, sortable & paginated inspection records' },
  { method: 'POST', path: '/api/inspections', desc: 'Persist detection run into inspection repository' },
  { method: 'PATCH', path: '/api/inspections/:id', desc: 'Update engineer review status or field notes' },
  { method: 'GET', path: '/api/map/markers', desc: 'Geo-verified markers & corridor presets for map view' },
  { method: 'GET', path: '/api/analytics', desc: 'Filtered time-series trends & regional hotspot aggregation' },
  { method: 'GET', path: '/api/reports/export', desc: 'Streaming CSV export of filtered inspection reports' },
  { method: 'GET', path: '/api/notifications', desc: 'Alert Centre feed & unread counter' },
  { method: 'GET / PATCH', path: '/api/settings', desc: 'Read and persist operator preferences' },
];

export const HelpPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[#E4E4E0] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#111111]">
            Help & Documentation
          </h1>
          <p className="mt-1 text-xs text-[#5C5F66]">
            Operational guide, severity classification rubric, keyboard shortcuts, and backend API
            contracts.
          </p>
        </div>

        <Link
          to="/studio"
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#111111] px-4 text-xs font-semibold text-white hover:bg-[#2A2A2A]"
        >
          <ScanSearch className="h-4 w-4 text-[#E4FF97]" aria-hidden="true" />
          Launch AI Detection Studio
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Quick Workflow */}
        <section className="surface-card space-y-3 rounded-xl border border-[#E4E4E0] bg-white p-5">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#0D99FF]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#111111]">
              Inspection Workflow Guide
            </h2>
          </div>
          <ol className="space-y-2.5 text-xs text-[#5C5F66]">
            <li className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
              <strong className="text-[#111111]">1. Upload Road Media:</strong> Open AI Detection
              Studio and drop a JPG/PNG/WebP photo or MP4/WebM/MOV dashcam video, or load a
              built-in highway sample.
            </li>
            <li className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
              <strong className="text-[#111111]">2. Run Inference:</strong> Adjust confidence
              threshold and corridor coordinates, then run AI detection to generate bounding boxes,
              labels, and annotated media.
            </li>
            <li className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
              <strong className="text-[#111111]">3. Inspect & Compare:</strong> Switch between
              Annotated, Original, Side-by-Side, and Split Slider views with up to 4× zoom.
            </li>
            <li className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
              <strong className="text-[#111111]">4. Persist & Dispatch:</strong> Save the
              inspection to automatically update Command Dashboard KPIs, Infrastructure Map markers,
              Analytics trends, and Reports.
            </li>
          </ol>
        </section>

        {/* Severity Rubric */}
        <section className="surface-card space-y-3 rounded-xl border border-[#E4E4E0] bg-white p-5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#B8470B]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#111111]">
              Severity Classification Rubric
            </h2>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-start justify-between gap-3 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
              <SeverityBadge severity="Critical" />
              <p className="flex-1 text-[#5C5F66]">
                Deep wheel-path potholes or dense structural fatigue requiring immediate repair crew
                dispatch within 24 hours.
              </p>
            </div>
            <div className="flex items-start justify-between gap-3 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
              <SeverityBadge severity="High" />
              <p className="flex-1 text-[#5C5F66]">
                Alligator cracking, severe edge breaks, or manhole subsidence posing safety risks at
                highway speeds.
              </p>
            </div>
            <div className="flex items-start justify-between gap-3 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
              <SeverityBadge severity="Medium" />
              <p className="flex-1 text-[#5C5F66]">
                Moderate longitudinal/transverse cracking scheduled for preventive sealing.
              </p>
            </div>
            <div className="flex items-start justify-between gap-3 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
              <SeverityBadge severity="Low" />
              <p className="flex-1 text-[#5C5F66]">
                Minor surface ravelling or early hairline wear tracked during routine cycles.
              </p>
            </div>
          </div>
        </section>

        {/* Backend API Contract */}
        <section className="surface-card space-y-3 rounded-xl border border-[#E4E4E0] bg-white p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-[#0E7A4B]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#111111]">
                Integrated Backend API Contracts
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#5C5F66]">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              REST JSON + Multipart
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E4E0] text-[11px] uppercase tracking-wider text-[#5C5F66]">
                  <th className="py-2 pr-4">Method</th>
                  <th className="py-2 pr-4">Endpoint</th>
                  <th className="py-2">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E0]">
                {ENDPOINTS.map((ep) => (
                  <tr key={`${ep.method}-${ep.path}`}>
                    <td className="py-2 pr-4 font-mono font-semibold text-[#0E7A4B]">
                      {ep.method}
                    </td>
                    <td className="py-2 pr-4 font-mono font-medium text-[#0D99FF]">{ep.path}</td>
                    <td className="py-2 text-[#5C5F66]">{ep.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Keyboard & Accessibility */}
        <section className="surface-card space-y-3 rounded-xl border border-[#E4E4E0] bg-white p-5 lg:col-span-2">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#0D99FF]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#111111]">
              Keyboard Navigation & Accessibility
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-3 text-xs text-[#5C5F66] sm:grid-cols-3">
            <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
              <span className="font-mono font-semibold text-[#111111]">Tab / Shift+Tab</span>
              <p className="mt-1">Navigate sidebar, filters, map controls, and bounding boxes.</p>
            </div>
            <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
              <span className="font-mono font-semibold text-[#111111]">Escape</span>
              <p className="mt-1">Close open notification popovers, drawers, and mobile menus.</p>
            </div>
            <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
              <span className="font-mono font-semibold text-[#111111]">Enter / Space</span>
              <p className="mt-1">Trigger dropzone upload, sort table columns, or select defects.</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
