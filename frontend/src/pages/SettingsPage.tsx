import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Cpu,
  RefreshCw,
  Server,
  Sliders,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDateTime, formatPercent } from '../utils/format';

export const SettingsPage: React.FC = () => {
  const {
    health,
    aiStatus,
    backendOnline,
    latencyMs,
    lastChecked,
    checkingHealth,
    refreshHealth,
    apiBaseUrl,
    updateApiBaseUrl,
    settings,
    updateAppSettings,
    pushToast,
  } = useApp();

  const [urlInput, setUrlInput] = useState(apiBaseUrl);
  const [testingUrl, setTestingUrl] = useState(false);

  const handleTestAndSaveUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestingUrl(true);
    const ok = await updateApiBaseUrl(urlInput);
    setTestingUrl(false);
    pushToast({
      title: ok ? 'Backend connection verified' : 'Unable to reach backend URL',
      description: ok
        ? 'API Base URL saved and health check passed.'
        : 'Check that the backend server is running at that address.',
      variant: ok ? 'success' : 'error',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-[#E4E4E0] pb-5">
        <h1 className="text-3xl font-bold tracking-tight text-[#111111]">Settings</h1>
        <p className="mt-1 text-xs text-[#5C5F66]">
          Configure application behavior, display accessibility, notification thresholds, and
          backend API connectivity.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Application & Display Preferences */}
        <section className="surface-card space-y-4 rounded-xl border border-[#E4E4E0] bg-white p-5">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#0D99FF]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#111111]">
              Application & Display Preferences
            </h2>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="set-conf" className="text-xs font-medium text-[#111111]">
                Default Detection Confidence Threshold
              </label>
              <span className="font-mono text-xs font-semibold text-[#111111]">
                {formatPercent(settings.default_confidence_threshold)}
              </span>
            </div>
            <input
              id="set-conf"
              type="range"
              min={0.15}
              max={0.95}
              step={0.05}
              value={settings.default_confidence_threshold}
              onChange={(e) =>
                void updateAppSettings({
                  default_confidence_threshold: parseFloat(e.target.value),
                })
              }
              className="mt-2 w-full accent-[#111111]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="set-map-layer" className="block text-xs font-medium text-[#111111]">
                Default Map Layer
              </label>
              <select
                id="set-map-layer"
                value={settings.default_map_layer}
                onChange={(e) =>
                  void updateAppSettings({
                    default_map_layer: e.target.value as 'markers' | 'clusters' | 'heatmap',
                  })
                }
                className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 text-xs text-[#111111]"
              >
                <option value="markers">Individual Markers</option>
                <option value="clusters">Clustered Markers</option>
                <option value="heatmap">Density Heatmap</option>
              </select>
            </div>

            <div>
              <label htmlFor="set-density" className="block text-xs font-medium text-[#111111]">
                Table Row Density
              </label>
              <select
                id="set-density"
                value={settings.table_density}
                onChange={(e) =>
                  void updateAppSettings({
                    table_density: e.target.value as 'comfortable' | 'compact',
                  })
                }
                className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 text-xs text-[#111111]"
              >
                <option value="comfortable">Comfortable</option>
                <option value="compact">Compact</option>
              </select>
            </div>
          </div>

          <div className="space-y-3 border-t border-[#E4E4E0] pt-3">
            <label className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-medium text-[#111111]">
                  Auto-save studio detections
                </span>
                <span className="text-[11px] text-[#5C5F66]">
                  Automatically persist completed inference runs into Reports & Map
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.auto_save_inspections}
                onChange={(e) =>
                  void updateAppSettings({ auto_save_inspections: e.target.checked })
                }
                className="h-4 w-4 accent-[#111111]"
              />
            </label>

            <label className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-medium text-[#111111]">
                  High-contrast panel borders
                </span>
                <span className="text-[11px] text-[#5C5F66]">
                  Strengthen surface borders for bright command-center environments
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.theme_high_contrast_grid}
                onChange={(e) =>
                  void updateAppSettings({ theme_high_contrast_grid: e.target.checked })
                }
                className="h-4 w-4 accent-[#111111]"
              />
            </label>

            <label className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-medium text-[#111111]">
                  Reduce UI motion
                </span>
                <span className="text-[11px] text-[#5C5F66]">
                  Disable animated KPI counters, page transitions, and scanning sweeps
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.reduce_motion}
                onChange={(e) => void updateAppSettings({ reduce_motion: e.target.checked })}
                className="h-4 w-4 accent-[#111111]"
              />
            </label>
          </div>
        </section>

        {/* Notification Preferences */}
        <section className="surface-card space-y-4 rounded-xl border border-[#E4E4E0] bg-white p-5">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#92580A]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#111111]">Notification Preferences</h2>
          </div>

          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-medium text-[#111111]">
                  Critical & High severity alerts
                </span>
                <span className="text-[11px] text-[#5C5F66]">
                  Generate Alert Centre entries when severe structural defects are saved
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.notify_critical_alerts}
                onChange={(e) =>
                  void updateAppSettings({ notify_critical_alerts: e.target.checked })
                }
                className="h-4 w-4 accent-[#111111]"
              />
            </label>

            <label className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-medium text-[#111111]">
                  Acoustic alert cue
                </span>
                <span className="text-[11px] text-[#5C5F66]">
                  Enable subtle alert chime for newly flagged critical detections
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.notify_sound_enabled}
                onChange={(e) =>
                  void updateAppSettings({ notify_sound_enabled: e.target.checked })
                }
                className="h-4 w-4 accent-[#111111]"
              />
            </label>

            <div className="pt-2">
              <div className="flex items-center justify-between">
                <label htmlFor="set-alert-cutoff" className="text-xs font-medium text-[#111111]">
                  Alert Confidence Cutoff
                </label>
                <span className="font-mono text-xs font-semibold text-[#0E7A4B]">
                  {formatPercent(settings.confidence_alert_cutoff)}
                </span>
              </div>
              <input
                id="set-alert-cutoff"
                type="range"
                min={0.5}
                max={0.95}
                step={0.05}
                value={settings.confidence_alert_cutoff}
                onChange={(e) =>
                  void updateAppSettings({
                    confidence_alert_cutoff: parseFloat(e.target.value),
                  })
                }
                className="mt-2 w-full accent-[#111111]"
              />
            </div>
          </div>
        </section>

        {/* API Connectivity */}
        <section className="surface-card space-y-4 rounded-xl border border-[#E4E4E0] bg-white p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-[#0E7A4B]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#111111]">API Connectivity</h2>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${
                backendOnline
                  ? 'border-[#A6F4C5] bg-[#ECFDF3] text-[#0E7A4B]'
                  : 'border-[#FECAD0] bg-[#FFF1F3] text-[#C01F32]'
              }`}
            >
              {backendOnline ? (
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {backendOnline ? 'Healthy' : 'Disconnected'}
            </span>
          </div>

          <form onSubmit={handleTestAndSaveUrl} className="space-y-3">
            <div>
              <label htmlFor="api-base-url" className="block text-xs font-medium text-[#111111]">
                API Base URL (leave empty to use same-origin Vite proxy)
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="api-base-url"
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="e.g. http://127.0.0.1:8000"
                  className="h-9 flex-1 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 font-mono text-xs text-[#111111]"
                />
                <button
                  type="submit"
                  disabled={testingUrl}
                  className="rounded-lg bg-[#111111] px-3.5 text-xs font-semibold text-white hover:bg-[#2A2A2A] disabled:opacity-50"
                >
                  {testingUrl ? 'Testing...' : 'Save & Test'}
                </button>
              </div>
            </div>
          </form>

          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
              <dt className="text-[#5C5F66]">Ping Latency</dt>
              <dd className="mt-1 font-mono font-medium text-[#111111]">
                {latencyMs !== null ? `${latencyMs} ms` : '—'}
              </dd>
            </div>
            <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3">
              <dt className="text-[#5C5F66]">Last Health Probe</dt>
              <dd className="mt-1 font-mono font-medium text-[#111111]">
                {lastChecked ? formatDateTime(lastChecked) : '—'}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={() => void refreshHealth()}
            disabled={checkingHealth}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 py-1.5 text-xs font-medium text-[#111111] hover:border-[#111111]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingHealth ? 'animate-spin' : ''}`} aria-hidden="true" />
            Run Health Check
          </button>
        </section>

        {/* Model Information & About */}
        <section className="surface-card space-y-4 rounded-xl border border-[#E4E4E0] bg-white p-5">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#5551FF]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#111111]">
              Model & System Information
            </h2>
          </div>

          {health ? (
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-[#E4E4E0] pb-2">
                <dt className="text-[#5C5F66]">Model Identifier</dt>
                <dd className="font-mono font-medium text-[#111111]">{health.model.name}</dd>
              </div>
              <div className="flex justify-between border-b border-[#E4E4E0] pb-2">
                <dt className="text-[#5C5F66]">Pipeline Architecture</dt>
                <dd className="font-mono font-medium text-[#111111]">{health.model.architecture}</dd>
              </div>
              <div className="flex justify-between border-b border-[#E4E4E0] pb-2">
                <dt className="text-[#5C5F66]">Inference Runtime</dt>
                <dd className="font-mono font-medium text-[#0E7A4B]">
                  {aiStatus?.gpu_name
                    ? `${health.model.inference_device} (${aiStatus.gpu_name})`
                    : health.model.inference_device}
                </dd>
              </div>
              {aiStatus && (
                <>
                  <div className="flex justify-between border-b border-[#E4E4E0] pb-2">
                    <dt className="text-[#5C5F66]">PyTorch / Ultralytics</dt>
                    <dd className="font-mono font-medium text-[#111111]">
                      {aiStatus.torch_version} · YOLO {aiStatus.ultralytics_version}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-[#E4E4E0] pb-2">
                    <dt className="text-[#5C5F66]">Inference Size / Threshold</dt>
                    <dd className="font-mono font-medium text-[#111111]">
                      {aiStatus.inference_imgsz}px · {Math.round(aiStatus.default_confidence_threshold * 100)}%
                    </dd>
                  </div>
                </>
              )}
              <div className="flex justify-between border-b border-[#E4E4E0] pb-2">
                <dt className="text-[#5C5F66]">Stored Inspection Records</dt>
                <dd className="font-mono font-medium text-[#111111]">{health.total_records}</dd>
              </div>
              <div className="pt-1">
                <dt className="mb-1.5 text-[#5C5F66]">Supported Defect Classes</dt>
                <dd className="flex flex-wrap gap-1.5">
                  {health.model.supported_classes.map((cls) => (
                    <span
                      key={cls}
                      className="inline-flex items-center gap-1 rounded border border-[#E4E4E0] bg-[#FAFAF8] px-2 py-0.5 text-[11px] text-[#111111]"
                    >
                      <CheckCircle2 className="h-3 w-3 text-[#0E7A4B]" aria-hidden="true" />
                      {aiStatus?.class_labels?.[cls] ? `${cls} — ${aiStatus.class_labels[cls]}` : cls}
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-xs text-[#5C5F66]">
              Connect to the backend server to inspect active AI model capabilities.
            </p>
          )}

          <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#111111]">
              <img
                src="/logo-raahrakshak.jpeg"
                alt="RAAHRAKSHAK logo"
                className="h-6 w-6 rounded-md border border-[#E4E4E0] bg-white object-cover"
              />
              <span>About RAAHRAKSHAK v{health?.version ?? settings.app_version}</span>
            </div>
            <p className="mt-1 text-[#5C5F66]">
              Intelligent Infrastructure Monitoring platform for automated highway & urban road
              distress detection, geospatial prioritization, and maintenance audit workflows.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
