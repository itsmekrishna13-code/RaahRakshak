import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  MapPin,
  MoveHorizontal,
  Pause,
  Play,
  RotateCcw,
  UploadCloud,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SeverityBadge } from '../components/ui/SeverityBadge';
import type { SeverityLevel } from '../types/api';

interface PanoramaHotspot {
  id: string;
  yawDeg: number; // 0..360
  pitchDeg: number; // -25..25
  title: string;
  category: string;
  severity: SeverityLevel;
  distanceM: number;
  notes: string;
}

interface PanoramaScene {
  id: string;
  name: string;
  corridor: string;
  city: string;
  lat: number;
  lng: number;
  areaCoverage: string;
  hotspots: PanoramaHotspot[];
}

const PANORAMA_SCENES: PanoramaScene[] = [
  {
    id: 'PANO-NH48',
    name: 'NH-48 Hero Honda Chowk Interchange (360°)',
    corridor: 'NH-48 Delhi–Gurugram Expressway',
    city: 'Gurugram',
    lat: 28.4421,
    lng: 77.0185,
    areaCoverage: '1.8 km² Interchange Radius',
    hotspots: [
      {
        id: 'HS-01',
        yawDeg: 38,
        pitchDeg: -10,
        title: 'Northbound Outer Lane Pothole Cluster',
        category: 'Pothole',
        severity: 'Critical',
        distanceM: 42,
        notes: 'Deep asphalt cavity near merge lane requiring rapid cold-mix patch.',
      },
      {
        id: 'HS-02',
        yawDeg: 124,
        pitchDeg: -8,
        title: 'East Ramp Alligator Fatigue Zone',
        category: 'Alligator Crack',
        severity: 'High',
        distanceM: 68,
        notes: 'Interconnected load-bearing cracking on heavy-truck exit ramp.',
      },
      {
        id: 'HS-03',
        yawDeg: 215,
        pitchDeg: -12,
        title: 'Southbound Shoulder Edge Break',
        category: 'Edge Break',
        severity: 'Medium',
        distanceM: 54,
        notes: 'Granular shoulder erosion along concrete drainage curb.',
      },
      {
        id: 'HS-04',
        yawDeg: 308,
        pitchDeg: -7,
        title: 'West Service Road Surface Ravelling',
        category: 'Surface Ravelling',
        severity: 'Low',
        distanceM: 85,
        notes: 'Early aggregate loss observed across 18m stretch.',
      },
    ],
  },
  {
    id: 'PANO-ORR',
    name: 'Bengaluru Outer Ring Road Junction (360°)',
    corridor: 'Bengaluru Outer Ring Road',
    city: 'Bengaluru',
    lat: 12.9569,
    lng: 77.7011,
    areaCoverage: '1.4 km² Junction Radius',
    hotspots: [
      {
        id: 'HS-05',
        yawDeg: 62,
        pitchDeg: -9,
        title: 'Bus Bay Pavement Subsidence',
        category: 'Manhole Subsidence',
        severity: 'High',
        distanceM: 36,
        notes: 'Utility chamber ring depressed ~45mm below wearing course.',
      },
      {
        id: 'HS-06',
        yawDeg: 175,
        pitchDeg: -11,
        title: 'Flyover Approach Transverse Joint Crack',
        category: 'Transverse Crack',
        severity: 'Medium',
        distanceM: 61,
        notes: 'Thermal expansion joint seal deterioration.',
      },
      {
        id: 'HS-07',
        yawDeg: 282,
        pitchDeg: -10,
        title: 'Westbound Lane Pothole & Water Pooling',
        category: 'Pothole',
        severity: 'Critical',
        distanceM: 48,
        notes: 'Standing moisture accelerating sub-base stripping.',
      },
    ],
  },
];

function createEquirectangularRoadCanvas(scene: PanoramaScene): HTMLCanvasElement {
  const w = 2400;
  const h = 800;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const horizon = Math.round(h * 0.44);

  // Sky gradient across full 360 degrees
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizon);
  skyGrad.addColorStop(0, '#1D4ED8');
  skyGrad.addColorStop(0.6, '#60A5FA');
  skyGrad.addColorStop(1, '#DBEAFE');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, horizon);

  // Distant mountain / urban skyline silhouette
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let x = 0; x <= w; x += 60) {
    const ridge = Math.sin(x * 0.008) * 18 + Math.cos(x * 0.019) * 10 + 24;
    ctx.lineTo(x, horizon - ridge);
  }
  ctx.lineTo(w, horizon);
  ctx.closePath();
  ctx.fill();

  // Tree belt along corridor perimeter
  ctx.fillStyle = '#1E4620';
  for (let x = 0; x < w; x += 28) {
    const r = 14 + ((x * 17) % 16);
    ctx.beginPath();
    ctx.arc(x, horizon - 4, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ground / surrounding terrain
  const groundGrad = ctx.createLinearGradient(0, horizon, 0, h);
  groundGrad.addColorStop(0, '#4B5563');
  groundGrad.addColorStop(0.35, '#374151');
  groundGrad.addColorStop(1, '#1F2937');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, horizon, w, h - horizon);

  // 4 radiating road arms at 0/360, 90, 180, 270 degrees to represent a 360-degree highway junction
  const roadAngles = [38, 124, 215, 308];
  roadAngles.forEach((deg) => {
    const cx = (deg / 360) * w;
    ctx.fillStyle = '#27292E';
    ctx.beginPath();
    ctx.moveTo(cx - 28, horizon);
    ctx.lineTo(cx + 28, horizon);
    ctx.lineTo(cx + 185, h);
    ctx.lineTo(cx - 185, h);
    ctx.closePath();
    ctx.fill();

    // Shoulder white lines
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 24, horizon + 4);
    ctx.lineTo(cx - 165, h);
    ctx.moveTo(cx + 24, horizon + 4);
    ctx.lineTo(cx + 165, h);
    ctx.stroke();

    // Dashed yellow center divider
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 16]);
    ctx.beginPath();
    ctx.moveTo(cx, horizon + 10);
    ctx.lineTo(cx, h);
    ctx.stroke();
    ctx.setLineDash([]);
  });

  // Draw subtle road distress markings at hotspot coordinates
  scene.hotspots.forEach((hs) => {
    const hx = (hs.yawDeg / 360) * w;
    const hy = horizon + ((15 - hs.pitchDeg) / 40) * (h - horizon) * 0.65;
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(hx, hy, 28, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9CA3AF';
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // Subtle compass degree tick overlay along horizon
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  for (let deg = 0; deg < 360; deg += 45) {
    const x = (deg / 360) * w;
    const label =
      deg === 0
        ? 'N 0°'
        : deg === 90
          ? 'E 90°'
          : deg === 180
            ? 'S 180°'
            : deg === 270
              ? 'W 270°'
              : `${deg}°`;
    ctx.fillText(label, x + 6, horizon - 10);
  }

  return canvas;
}

export const Panorama360Page: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panoSourceRef = useRef<HTMLCanvasElement | HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedScene, setSelectedScene] = useState<PanoramaScene>(PANORAMA_SCENES[0]);
  const [customImageName, setCustomImageName] = useState<string | null>(null);
  const [yawDeg, setYawDeg] = useState<number>(38);
  const [pitchDeg, setPitchDeg] = useState<number>(0);
  const [fovDeg, setFovDeg] = useState<number>(80);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [selectedHotspot, setSelectedHotspot] = useState<PanoramaHotspot | null>(
    PANORAMA_SCENES[0].hotspots[0]
  );

  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  // Build synthetic 360° road canvas when scene changes (unless custom panorama uploaded)
  useEffect(() => {
    if (customImageName) return;
    panoSourceRef.current = createEquirectangularRoadCanvas(selectedScene);
    setSelectedHotspot(selectedScene.hotspots[0] ?? null);
    setYawDeg(selectedScene.hotspots[0]?.yawDeg ?? 0);
  }, [selectedScene, customImageName]);

  // Auto-rotate loop
  useEffect(() => {
    if (!autoRotate) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      setYawDeg((prev) => (prev + dt * 14) % 360);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [autoRotate]);

  // Render 360° cylindrical viewport slice onto display canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const src = panoSourceRef.current;
    if (!canvas || !src) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const srcW = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
    const srcH = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
    if (!srcW || !srcH) return;

    const viewW = canvas.width;
    const viewH = canvas.height;

    const sliceW = (fovDeg / 360) * srcW;
    const centerSrcX = (((yawDeg % 360) + 360) % 360 / 360) * srcW;
    let startX = centerSrcX - sliceW / 2;

    const sliceH = Math.min(srcH, (fovDeg / 105) * srcH);
    const maxOffsetY = Math.max(0, srcH - sliceH);
    const pitchNorm = (25 - pitchDeg) / 50; // 0 (up) .. 1 (down)
    const srcY = Math.max(0, Math.min(maxOffsetY, pitchNorm * maxOffsetY));

    ctx.clearRect(0, 0, viewW, viewH);

    // Handle seamless 360° wrap-around across 0°/360° seam
    if (startX < 0) {
      const wrapW = -startX;
      const firstDestW = (wrapW / sliceW) * viewW;
      ctx.drawImage(src, srcW - wrapW, srcY, wrapW, sliceH, 0, 0, firstDestW, viewH);
      ctx.drawImage(
        src,
        0,
        srcY,
        sliceW - wrapW,
        sliceH,
        firstDestW,
        0,
        viewW - firstDestW,
        viewH
      );
    } else if (startX + sliceW > srcW) {
      const firstW = srcW - startX;
      const firstDestW = (firstW / sliceW) * viewW;
      ctx.drawImage(src, startX, srcY, firstW, sliceH, 0, 0, firstDestW, viewH);
      ctx.drawImage(
        src,
        0,
        srcY,
        sliceW - firstW,
        sliceH,
        firstDestW,
        0,
        viewW - firstDestW,
        viewH
      );
    } else {
      ctx.drawImage(src, startX, srcY, sliceW, sliceH, 0, 0, viewW, viewH);
    }
  }, [yawDeg, pitchDeg, fovDeg, selectedScene, customImageName]);

  const handleUpload360 = (file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      panoSourceRef.current = img;
      setCustomImageName(file.name);
      setYawDeg(0);
      setPitchDeg(0);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  // Compute screen positions of visible hotspots within current FOV
  const visibleHotspots = useMemo(() => {
    if (customImageName) return [];
    return selectedScene.hotspots
      .map((hs) => {
        let deltaYaw = hs.yawDeg - yawDeg;
        while (deltaYaw > 180) deltaYaw -= 360;
        while (deltaYaw < -180) deltaYaw += 360;
        const halfFov = fovDeg / 2;
        if (Math.abs(deltaYaw) > halfFov + 5) return null;
        const xPct = 50 + (deltaYaw / fovDeg) * 100;
        const yPct = 56 + ((pitchDeg - hs.pitchDeg) / 45) * 35;
        return { hs, xPct, yPct };
      })
      .filter((x): x is { hs: PanoramaHotspot; xPct: number; yPct: number } => x !== null);
  }, [selectedScene, yawDeg, pitchDeg, fovDeg, customImageName]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E4E4E0] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-4xl font-bold tracking-tight text-[#111111]">360° Road View</h1>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#E4FF97] px-2.5 py-1 font-mono text-xs font-semibold text-[#111111]">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              {Math.round(yawDeg)}° Heading
            </span>
          </div>
          <p className="mt-1.5 text-sm font-medium text-[#5C5F66]">
            Interactive 360-degree panoramic view for large-area road condition, junction, and
            shoulder inspection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleUpload360(f);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E4E4E0] bg-white px-3.5 text-sm font-semibold text-[#111111] hover:border-[#111111]"
          >
            <UploadCloud className="h-4 w-4 text-[#0D99FF]" aria-hidden="true" />
            Upload 360° Photo
          </button>

          {customImageName && (
            <button
              type="button"
              onClick={() => setCustomImageName(null)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 text-sm font-medium text-[#111111]"
            >
              Restore Corridor 360°
            </button>
          )}
        </div>
      </div>

      {/* Scene Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E4E0] bg-white p-4">
        <div className="flex flex-wrap gap-2">
          {PANORAMA_SCENES.map((scene) => (
            <button
              key={scene.id}
              type="button"
              onClick={() => {
                setCustomImageName(null);
                setSelectedScene(scene);
              }}
              className={`rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors ${
                !customImageName && selectedScene.id === scene.id
                  ? 'border-[#111111] bg-[#E4FF97] text-[#111111]'
                  : 'border-[#E4E4E0] bg-[#FAFAF8] text-[#5C5F66] hover:text-[#111111]'
              }`}
            >
              {scene.name}
            </button>
          ))}
        </div>

        <span className="font-mono text-xs font-medium text-[#5C5F66]">
          {customImageName ? `Custom 360°: ${customImageName}` : selectedScene.areaCoverage}
        </span>
      </div>

      {/* Main 360° Viewport + Sector Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section aria-label="360 Degree Panorama Viewer" className="xl:col-span-8">
          <div className="overflow-hidden rounded-xl border border-[#E4E4E0] bg-white">
            {/* Viewer Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E0] px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-medium text-[#5C5F66]">
                <MoveHorizontal className="h-4 w-4 text-[#0D99FF]" aria-hidden="true" />
                <span>Drag horizontally or use arrow keys to pan 360°</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Cardinal Direction Quick Jump */}
                <div className="inline-flex rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-0.5">
                  {[
                    { label: 'N', deg: 0 },
                    { label: 'E', deg: 90 },
                    { label: 'S', deg: 180 },
                    { label: 'W', deg: 270 },
                  ].map((dir) => (
                    <button
                      key={dir.label}
                      type="button"
                      onClick={() => setYawDeg(dir.deg)}
                      className="rounded-md px-2.5 py-1 font-mono text-xs font-bold text-[#111111] hover:bg-[#E4FF97]"
                    >
                      {dir.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setAutoRotate((r) => !r)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                    autoRotate
                      ? 'border-[#111111] bg-[#111111] text-white'
                      : 'border-[#E4E4E0] bg-white text-[#111111]'
                  }`}
                >
                  {autoRotate ? (
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Auto-Pan
                </button>

                <div className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-1.5 py-1">
                  <button
                    type="button"
                    onClick={() => setFovDeg((f) => Math.min(110, f + 10))}
                    aria-label="Zoom out 360 view"
                    className="p-0.5 text-[#5C5F66] hover:text-[#111111]"
                  >
                    <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="min-w-[42px] text-center font-mono text-xs text-[#111111]">
                    {fovDeg}°
                  </span>
                  <button
                    type="button"
                    onClick={() => setFovDeg((f) => Math.max(40, f - 10))}
                    aria-label="Zoom in 360 view"
                    className="p-0.5 text-[#5C5F66] hover:text-[#111111]"
                  >
                    <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setYawDeg(0);
                      setPitchDeg(0);
                      setFovDeg(80);
                    }}
                    aria-label="Reset 360 view"
                    className="p-0.5 text-[#0D99FF] hover:text-[#111111]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Interactive Canvas Viewport */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Interactive 360 degree road panorama canvas"
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') setYawDeg((y) => (y - 10 + 360) % 360);
                if (e.key === 'ArrowRight') setYawDeg((y) => (y + 10) % 360);
                if (e.key === 'ArrowUp') setPitchDeg((p) => Math.min(25, p + 4));
                if (e.key === 'ArrowDown') setPitchDeg((p) => Math.max(-25, p - 4));
              }}
              onPointerDown={(e) => {
                setAutoRotate(false);
                dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                const dx = e.clientX - dragRef.current.lastX;
                const dy = e.clientY - dragRef.current.lastY;
                dragRef.current.lastX = e.clientX;
                dragRef.current.lastY = e.clientY;
                setYawDeg((y) => (((y - dx * 0.25) % 360) + 360) % 360);
                setPitchDeg((p) => Math.max(-25, Math.min(25, p + dy * 0.14)));
              }}
              onPointerUp={(e) => {
                dragRef.current.active = false;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              }}
              onWheel={(e) => {
                e.preventDefault();
                setFovDeg((f) => Math.max(40, Math.min(110, f + (e.deltaY > 0 ? 5 : -5))));
              }}
              className="relative h-[440px] w-full cursor-grab select-none overflow-hidden bg-[#111111] active:cursor-grabbing"
            >
              <canvas
                ref={canvasRef}
                width={1200}
                height={520}
                className="h-full w-full object-cover"
              />

              {/* Interactive Spherical Defect Hotspots */}
              {visibleHotspots.map(({ hs, xPct, yPct }) => {
                const active = selectedHotspot?.id === hs.id;
                return (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedHotspot(hs);
                      setYawDeg(hs.yawDeg);
                    }}
                    style={{ left: `${xPct}%`, top: `${yPct}%` }}
                    className={`-translate-x-1/2 -translate-y-1/2 absolute inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold shadow-lg transition-transform ${
                      active
                        ? 'scale-110 border-[#111111] bg-[#E4FF97] text-[#111111]'
                        : 'border-white/50 bg-[#111111]/85 text-white hover:scale-105'
                    }`}
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{hs.id}</span>
                  </button>
                );
              })}

              {/* Bottom Compass Scrubber */}
              <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between rounded-lg border border-white/15 bg-black/60 px-3.5 py-2 text-xs text-white backdrop-blur-md">
                <span className="font-mono">
                  YAW: {Math.round(yawDeg)}° · PITCH: {Math.round(pitchDeg)}° · FOV: {fovDeg}°
                </span>
                <span className="font-mono text-[#E4FF97]">
                  {selectedScene.lat.toFixed(4)}, {selectedScene.lng.toFixed(4)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Large-Area Road Condition Hotspots */}
        <aside className="space-y-4 xl:col-span-4">
          <div className="rounded-xl border border-[#E4E4E0] bg-white p-5">
            <h2 className="text-xl font-bold text-[#111111]">360° Condition Sectors</h2>
            <p className="mt-0.5 text-sm text-[#5C5F66]">
              Click any sector marker to rotate the 360° panorama directly onto that road defect.
            </p>

            <div className="mt-4 space-y-2.5">
              {selectedScene.hotspots.map((hs) => {
                const active = selectedHotspot?.id === hs.id;
                return (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={() => {
                      setSelectedHotspot(hs);
                      setYawDeg(hs.yawDeg);
                      setPitchDeg(hs.pitchDeg);
                    }}
                    className={`w-full rounded-lg border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-[#111111] bg-[#E4FF97]/40'
                        : 'border-[#E4E4E0] bg-[#FAFAF8] hover:border-[#111111]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#111111]">
                        {hs.id} · {hs.yawDeg}° ({hs.distanceM}m)
                      </span>
                      <SeverityBadge severity={hs.severity} />
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-[#111111]">{hs.title}</p>
                    <p className="mt-0.5 text-xs text-[#5C5F66]">{hs.notes}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
