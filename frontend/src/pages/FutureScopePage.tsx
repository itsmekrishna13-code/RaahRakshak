import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  Box,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  Layers,
  Minus,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  X,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';

type DeckMode = 'authorize' | 'review' | 'executing';
type MapViewMode = '3d' | '2d';

interface DiagnosisNode {
  id: string;
  code: string;
  timeRange: string;
  title: string;
  description: string;
  x: number;
  y: number;
  cardLeft: string;
  cardTop: string;
  minute: number;
  /** Illustrative example telemetry shown when clicked */
  iri: string;
  queueMeters: number;
  fatiguePct: number;
  recommendedWindow: string;
  actionSummary: string;
  estCostInr: string;
}

const DIAGNOSIS_NODES: DiagnosisNode[] = [
  {
    id: 'node-west',
    code: 'N-01',
    timeRange: '08:15–08:30',
    title: 'Corridor Entry Queue',
    description:
      'Vehicles queuing at the entrance of Tech Park caused upstream pavement fatigue and intersection spillover.',
    x: 552,
    y: 232,
    cardLeft: '8%',
    cardTop: '24%',
    minute: 495,
    iri: '4.8 m/km',
    queueMeters: 310,
    fatiguePct: 78,
    recommendedWindow: '01:00–04:30 AM',
    actionSummary: 'Stagger signal entry + micro-surface seal on left deceleration lane.',
    estCostInr: '₹2.4L (Example)',
  },
  {
    id: 'node-north',
    code: 'N-02',
    timeRange: '07:20–07:40',
    title: 'Signal & Surface Bottleneck',
    description:
      'Green Signal Ratio along the main arterial spine was too low, amplifying stop-and-go load over patched lanes.',
    x: 684,
    y: 244,
    cardLeft: '46%',
    cardTop: '23%',
    minute: 445,
    iri: '5.6 m/km',
    queueMeters: 420,
    fatiguePct: 86,
    recommendedWindow: 'Immediate Night Shift',
    actionSummary: 'Adaptive green-wave retiming + polymer-modified asphalt inlay (180 m).',
    estCostInr: '₹4.8L (Example)',
  },
  {
    id: 'node-east',
    code: 'N-03',
    timeRange: '07:00–07:30',
    title: 'Transit Bay Overload',
    description:
      '54 passengers waiting at the feeder bay slowed curb lanes, triggering localized rutting near the ramp merge.',
    x: 998,
    y: 356,
    cardLeft: '70%',
    cardTop: '44%',
    minute: 425,
    iri: '4.1 m/km',
    queueMeters: 215,
    fatiguePct: 69,
    recommendedWindow: 'Weekend Off-Peak',
    actionSummary: 'Expand feeder bay apron by 22 m & reinforce concrete bus stop pad.',
    estCostInr: '₹3.1L (Example)',
  },
  {
    id: 'node-south',
    code: 'N-04',
    timeRange: '07:10–07:30',
    title: 'Exit Ramp Backpressure',
    description:
      'Vehicles queued at the Sector A exit corridor, compounding edge breaks and reducing safe lane-change clearance.',
    x: 882,
    y: 392,
    cardLeft: '35%',
    cardTop: '60%',
    minute: 432,
    iri: '5.2 m/km',
    queueMeters: 275,
    fatiguePct: 81,
    recommendedWindow: '48h Priority Window',
    actionSummary: 'Edge-shoulder stabilization + V2X gantry speed-harmonization cue.',
    estCostInr: '₹3.6L (Example)',
  },
];

interface SuggestionItem {
  id: string;
  num: string;
  title: string;
  impactLabel: string;
  flowGain: string;
  speedGain: string;
  densityDrop: string;
  radarScale: number;
}

const SUGGESTIONS: SuggestionItem[] = [
  {
    id: 'sug-1',
    num: '1',
    title: 'Deploy 4 automated road-scan & rapid-patch units at peak hours to absorb corridor load.',
    impactLabel: '−28% Response Delay',
    flowGain: '↑ 4750 car/h',
    speedGain: '↑ 58 km/h',
    densityDrop: '↓ 118 car/km',
    radarScale: 0.82,
  },
  {
    id: 'sug-2',
    num: '2',
    title: 'Add smart gantry screens with real-time rerouting around detected pothole repair zones.',
    impactLabel: '−34% Queue Spillover',
    flowGain: '↑ 5100 car/h',
    speedGain: '↑ 65 km/h',
    densityDrop: '↓ 102 car/km',
    radarScale: 0.94,
  },
  {
    id: 'sug-3',
    num: '3',
    title: 'Reinforce 3 high-stress junctions with polymer-modified overlay & enlarged turn bays.',
    impactLabel: '−41% Fatigue Rate',
    flowGain: '↑ 5480 car/h',
    speedGain: '↑ 71 km/h',
    densityDrop: '↓ 88 car/km',
    radarScale: 1.0,
  },
];

const KPI_PILLS = [
  { id: 'k1', value: '7', label: 'Critical Points', detail: 'Example clusters concentrated near Tech Park & NH-48 Spine.' },
  { id: 'k2', value: '16', label: 'Min Speed km/h', detail: 'Lowest simulated crawl speed at 07:25 AM peak bottleneck.' },
  { id: 'k3', value: '892', label: 'Peak Flow', detail: 'Illustrative hourly passenger-car-unit peak across 4 lanes.' },
  { id: 'k4', value: '2.3', label: 'Damage Span km', detail: 'Combined simulated lane-km flagged for preventive overlay.' },
];

/** Illustrative futuristic analytics data (clearly labeled Example Forecast) */
const LOAD_STRESS_DATA = [
  { hour: '06:00', flow: 380, stress: 28, speed: 62 },
  { hour: '07:00', flow: 790, stress: 72, speed: 29 },
  { hour: '08:00', flow: 892, stress: 91, speed: 18 },
  { hour: '09:00', flow: 760, stress: 80, speed: 26 },
  { hour: '11:00', flow: 520, stress: 46, speed: 49 },
  { hour: '13:00', flow: 590, stress: 54, speed: 44 },
  { hour: '16:00', flow: 685, stress: 66, speed: 36 },
  { hour: '18:00', flow: 845, stress: 86, speed: 22 },
  { hour: '20:00', flow: 640, stress: 58, speed: 41 },
  { hour: '22:00', flow: 410, stress: 32, speed: 59 },
];

const TRAJECTORY_DATA = [
  { month: 'M1', reactive: 42, aiPlan: 40 },
  { month: 'M2', reactive: 49, aiPlan: 36 },
  { month: 'M3', reactive: 56, aiPlan: 31 },
  { month: 'M4', reactive: 65, aiPlan: 27 },
  { month: 'M5', reactive: 72, aiPlan: 24 },
  { month: 'M6', reactive: 81, aiPlan: 20 },
  { month: 'M8', reactive: 88, aiPlan: 16 },
  { month: 'M10', reactive: 93, aiPlan: 13 },
  { month: 'M12', reactive: 97, aiPlan: 11 },
];

const SECTOR_RISK_DATA = [
  { sector: 'Tech Spine', risk: 93, action: 'Priority polymer overlay + V2X gantry sync' },
  { sector: 'West Loop', risk: 78, action: 'Adaptive signal timing & lane marking' },
  { sector: 'Metro Bay', risk: 71, action: 'Concrete feeder pad reinforcement' },
  { sector: 'Ring Overpass', risk: 64, action: 'Joint seal & drainage sweep' },
  { sector: 'Sec 14 Link', risk: 52, action: 'Micro-surfacing preventive coat' },
  { sector: 'East Bypass', risk: 38, action: 'Routine autonomous drone scan' },
];

/** Dense isometric skyline blocks — extruded tall upward towers in 3D mode, flat CAD footprints in 2D */
const BUILDING_BLOCKS = [
  // Far-left urban cluster
  { x: 96, y: 145, w: 62, d: 34, h: 68, spire: false },
  { x: 175, y: 112, w: 56, d: 30, h: 96, spire: true },
  { x: 256, y: 148, w: 72, d: 38, h: 52, spire: false },
  { x: 130, y: 235, w: 68, d: 34, h: 78, spire: false },
  { x: 222, y: 246, w: 58, d: 32, h: 46, spire: false },
  { x: 54, y: 332, w: 78, d: 44, h: 64, spire: false },
  { x: 162, y: 374, w: 96, d: 48, h: 72, spire: true },
  { x: 292, y: 405, w: 64, d: 34, h: 50, spire: false },
  { x: 86, y: 472, w: 84, d: 42, h: 44, spire: false },
  { x: 206, y: 488, w: 108, d: 44, h: 58, spire: false },
  { x: 356, y: 508, w: 82, d: 40, h: 66, spire: false },
  { x: 148, y: 556, w: 92, d: 42, h: 36, spire: false },
  { x: 285, y: 572, w: 96, d: 44, h: 48, spire: false },
  // Mid-ground skyline towers behind interchange
  { x: 648, y: 108, w: 64, d: 30, h: 88, spire: true },
  { x: 740, y: 118, w: 52, d: 28, h: 58, spire: false },
  { x: 822, y: 102, w: 74, d: 34, h: 112, spire: true },
  { x: 918, y: 125, w: 62, d: 32, h: 68, spire: false },
  { x: 1008, y: 112, w: 68, d: 34, h: 94, spire: true },
  { x: 1106, y: 132, w: 76, d: 36, h: 62, spire: false },
  // Right-side futuristic high-rise district
  { x: 1095, y: 222, w: 74, d: 36, h: 84, spire: false },
  { x: 1192, y: 208, w: 66, d: 32, h: 116, spire: true },
  { x: 1282, y: 234, w: 78, d: 38, h: 70, spire: false },
  { x: 1140, y: 304, w: 68, d: 34, h: 60, spire: false },
  { x: 1238, y: 322, w: 84, d: 40, h: 96, spire: true },
  { x: 1338, y: 308, w: 64, d: 32, h: 56, spire: false },
  { x: 1182, y: 418, w: 92, d: 44, h: 68, spire: false },
  { x: 1296, y: 440, w: 82, d: 38, h: 102, spire: true },
  { x: 1055, y: 498, w: 86, d: 42, h: 54, spire: false },
  { x: 1172, y: 525, w: 98, d: 46, h: 78, spire: false },
  { x: 1296, y: 544, w: 76, d: 38, h: 46, spire: false },
  // Lower central filler blocks
  { x: 542, y: 560, w: 78, d: 36, h: 52, spire: false },
  { x: 646, y: 572, w: 66, d: 32, h: 38, spire: false },
  { x: 965, y: 562, w: 74, d: 36, h: 48, spire: false },
];

const IsoBuilding: React.FC<{
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  spire: boolean;
  is3D: boolean;
}> = ({ x, y, w, d, h, spire, is3D }) => {
  const height = is3D ? h : 0;
  const top = `${x},${y - height} ${x + w},${y - height + d * 0.42} ${x + w * 0.42},${y - height + d * 0.92} ${x - w * 0.58},${y - height + d * 0.5}`;
  const left = `${x - w * 0.58},${y - height + d * 0.5} ${x + w * 0.42},${y - height + d * 0.92} ${x + w * 0.42},${y + d * 0.92} ${x - w * 0.58},${y + d * 0.5}`;
  const right = `${x + w * 0.42},${y - height + d * 0.92} ${x + w},${y - height + d * 0.42} ${x + w},${y + d * 0.42} ${x + w * 0.42},${y + d * 0.92}`;

  const winBands = is3D ? Math.min(4, Math.floor(height / 20)) : 0;
  const cx = x + w * 0.21;
  const cy = y - height + d * 0.46;

  return (
    <g>
      {is3D && (
        <>
          <polygon points={left} fill="url(#bldgLeft)" stroke="#26364D" strokeWidth="0.7" />
          <polygon points={right} fill="url(#bldgRight)" stroke="#1D2B40" strokeWidth="0.7" />
          {/* Subtle futuristic illuminated facade floor bands */}
          {Array.from({ length: winBands }).map((_, idx) => {
            const frac = (idx + 1) / (winBands + 1);
            const yOff = height * frac;
            return (
              <line
                key={idx}
                x1={x - w * 0.52}
                y1={y - height + d * 0.5 + yOff}
                x2={x + w * 0.36}
                y2={y - height + d * 0.9 + yOff}
                stroke={spire ? '#38BDF8' : '#64748B'}
                strokeWidth="0.8"
                opacity={spire ? 0.38 : 0.16}
              />
            );
          })}
        </>
      )}
      <polygon
        points={top}
        fill={is3D ? (spire ? '#324660' : '#283548') : '#182436'}
        stroke={is3D ? (spire ? '#38BDF8' : '#40536D') : '#2B425E'}
        strokeWidth={is3D ? (spire ? 1.1 : 0.8) : 1}
        strokeOpacity={is3D && spire ? 0.65 : 0.85}
      />
      {is3D && spire && (
        <g>
          <line x1={cx} y1={cy} x2={cx} y2={cy - 18} stroke="#38BDF8" strokeWidth="1.2" opacity="0.8" />
          <circle cx={cx} cy={cy - 19} r="2.2" fill="#7DD3FC" filter="url(#cyanGlow)" />
        </g>
      )}
    </g>
  );
};

const PrismBadge: React.FC<{ active?: boolean }> = ({ active }) => (
  <div
    className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all ${
      active
        ? 'border-[#38BDF8]/80 bg-[#0B2239] shadow-[0_0_16px_rgba(56,189,248,0.55)]'
        : 'border-white/15 bg-[#121C2A]'
    }`}
  >
    <svg viewBox="0 0 36 36" className="h-6 w-6" aria-hidden="true">
      <defs>
        <linearGradient id="fsPrismLeft" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#60D5FF" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id="fsPrismRight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0B3B66" />
        </linearGradient>
      </defs>
      <polygon points="18,4 7,28 18,22" fill="url(#fsPrismLeft)" />
      <polygon points="18,4 29,28 18,22" fill="url(#fsPrismRight)" />
      <polygon points="7,28 18,22 29,28 18,31" fill="#0D4F7C" opacity="0.9" />
      <circle cx="18" cy="18" r="2.2" fill="#E0F7FF" opacity="0.9" />
    </svg>
  </div>
);

export const FutureScopePage: React.FC = () => {
  const { pushToast } = useApp();
  const [mapMode, setMapMode] = useState<MapViewMode>('3d');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('node-north');
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);
  const [activeKpiId, setActiveKpiId] = useState<string | null>(null);
  const [selectedSugId, setSelectedSugId] = useState<string>('sug-2');
  const [selectedSector, setSelectedSector] = useState<string>('Tech Spine');
  const [deckMode, setDeckMode] = useState<DeckMode>('review');
  const [timelineMinute, setTimelineMinute] = useState<number>(422);
  const [playing, setPlaying] = useState<boolean>(false);
  const [authorized, setAuthorized] = useState<boolean>(false);

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; px: number; py: number }>({
    active: false,
    sx: 0,
    sy: 0,
    px: 0,
    py: 0,
  });

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setTimelineMinute((prev) => (prev >= 540 ? 410 : prev + 3));
    }, 180);
    return () => window.clearInterval(id);
  }, [playing]);

  const activeNodeId = useMemo(() => {
    if (!playing) return selectedNodeId;
    let best = DIAGNOSIS_NODES[0];
    let minDiff = Math.abs(timelineMinute - best.minute);
    for (const n of DIAGNOSIS_NODES) {
      const diff = Math.abs(timelineMinute - n.minute);
      if (diff < minDiff) {
        best = n;
        minDiff = diff;
      }
    }
    return best.id;
  }, [playing, selectedNodeId, timelineMinute]);

  const activeNode = useMemo(
    () => DIAGNOSIS_NODES.find((n) => n.id === activeNodeId) || DIAGNOSIS_NODES[0],
    [activeNodeId]
  );

  const activeSuggestion = useMemo(
    () => SUGGESTIONS.find((s) => s.id === selectedSugId) || SUGGESTIONS[1],
    [selectedSugId]
  );

  const activeKpi = useMemo(
    () => KPI_PILLS.find((k) => k.id === activeKpiId) || null,
    [activeKpiId]
  );

  const activeSectorObj = useMemo(
    () => SECTOR_RISK_DATA.find((s) => s.sector === selectedSector) || SECTOR_RISK_DATA[0],
    [selectedSector]
  );

  const formattedClock = useMemo(() => {
    const h = Math.floor(timelineMinute / 60) % 24;
    const m = timelineMinute % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }, [timelineMinute]);

  const scrubberPercent = Math.min(92, Math.max(4, ((timelineMinute - 360) / 1080) * 100));

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    setPan({
      x: Math.max(-220, Math.min(220, dragRef.current.px + (e.clientX - dragRef.current.sx))),
      y: Math.max(-120, Math.min(120, dragRef.current.py + (e.clientY - dragRef.current.sy))),
    });
  };
  const onPointerUp = () => {
    dragRef.current.active = false;
  };

  const handleSelectNode = (node: DiagnosisNode) => {
    setSelectedNodeId(node.id);
    setTimelineMinute(node.minute);
    setPlaying(false);
    setInspectorOpen(true);
  };

  const handleAuthorize = () => {
    const next = !authorized;
    setAuthorized(next);
    setDeckMode(next ? 'executing' : 'review');
    setPlaying(next);
    pushToast({
      title: next ? 'Future Scope AI Simulation Authorized' : 'Simulation Paused',
      description: 'Illustrative example only — no real dispatch or backend command was run.',
      variant: 'info',
    });
  };

  const radarScale = authorized ? 1.0 : activeSuggestion.radarScale;
  const is3D = mapMode === '3d';

  return (
    <div className="-mx-4 -my-5 space-y-5 overflow-hidden bg-[#070B12] px-4 py-4 text-[#E6EEF8] sm:-mx-6 sm:-my-6 sm:px-6 lg:-mx-8 lg:px-7">
      <style>{`
        @keyframes fsFlow {
          from { stroke-dashoffset: 48; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes fsPulse {
          0%, 100% { opacity: 0.9; transform: scale(1); }
          50% { opacity: 0.35; transform: scale(1.28); }
        }
        .fs-flow { animation: fsFlow 1.7s linear infinite; }
        .fs-pulse { transform-box: fill-box; transform-origin: center; animation: fsPulse 2.1s ease-in-out infinite; }
      `}</style>

      {/* ==================== MAIN DIGITAL TWIN COMMAND FRAME ==================== */}
      <div className="overflow-hidden rounded-2xl border border-[#24354C] bg-[#0B111A] shadow-[0_20px_60px_rgba(0,0,0,0.55)]">
        {/* TOP 2D/3D MAP VIEWPORT */}
        <div
          className="relative h-[520px] w-full select-none overflow-hidden bg-[#0D1522] sm:h-[580px] lg:h-[610px]"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
        >
          {/* Interactive Pan / Zoom + 2D/3D Transform Layer */}
          <div
            className="h-full w-full cursor-grab transition-transform duration-500 ease-out active:cursor-grabbing"
            style={{
              transform: `perspective(1400px) rotateX(${is3D ? 11 : 0}deg) translate(${pan.x}px, ${pan.y}px) scale(${is3D ? zoom * 1.03 : zoom})`,
              transformOrigin: '50% 60%',
            }}
          >
            <svg
              viewBox="0 0 1440 680"
              preserveAspectRatio="xMidYMid slice"
              className="h-full w-full"
              role="img"
              aria-label="Illustrative Future Scope 2D/3D digital twin highway corridor map"
            >
              <defs>
                <radialGradient id="cityBg2" cx="52%" cy="46%" r="65%">
                  <stop offset="0%" stopColor="#1D2B40" />
                  <stop offset="56%" stopColor="#101927" />
                  <stop offset="100%" stopColor="#080D16" />
                </radialGradient>
                <linearGradient id="bldgLeft" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#26374E" />
                  <stop offset="100%" stopColor="#141E2C" />
                </linearGradient>
                <linearGradient id="bldgRight" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1A273A" />
                  <stop offset="100%" stopColor="#0E1622" />
                </linearGradient>
                <filter id="coralGlow" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="6" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter id="cyanGlow" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <linearGradient id="stadiumTop2" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#425268" />
                  <stop offset="100%" stopColor="#232E3F" />
                </linearGradient>
                <linearGradient id="waterGrad2" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#0D283D" />
                  <stop offset="100%" stopColor="#0A1A28" />
                </linearGradient>
              </defs>

              <rect width="1440" height="680" fill="url(#cityBg2)" />

              {/* Terrain park & water overlays */}
              <path d="M0,180 Q140,145 270,220 T480,295 L420,410 Q210,360 0,390 Z" fill="#10292B" opacity="0.6" />
              <path d="M0,65 Q160,115 240,180 Q120,205 0,210 Z" fill="#112E2E" opacity="0.55" />
              <path d="M1080,60 Q1240,35 1440,120 L1440,260 Q1230,190 1070,180 Z" fill="#0F242B" opacity="0.55" />
              <path
                d="M-20,620 C220,575 340,650 560,600 C760,555 890,625 1120,590 C1260,570 1370,585 1460,555 L1460,690 L-20,690 Z"
                fill="url(#waterGrad2)"
                opacity="0.72"
              />

              {/* Blueprint Grid Lines (stronger in 2D mode) */}
              <g stroke={is3D ? '#22334A' : '#1E4668'} strokeWidth={is3D ? '0.7' : '0.9'} opacity={is3D ? '0.45' : '0.62'}>
                {Array.from({ length: 22 }).map((_, i) => (
                  <line key={`g1-${i}`} x1={-120 + i * 95} y1={0} x2={-380 + i * 95} y2={680} />
                ))}
                {Array.from({ length: 14 }).map((_, i) => (
                  <line key={`g2-${i}`} x1={0} y1={i * 58} x2={1440} y2={i * 58 + 210} />
                ))}
              </g>

              {/* Minor streets */}
              <g stroke="#29384D" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path d="M0,255 L460,165 L980,265 L1440,195" />
                <path d="M40,420 L480,310 L960,445 L1440,375" />
                <path d="M680,10 L620,250 L740,680" />
                <path d="M980,0 L860,310 L1180,680" />
                <path d="M1240,0 L1120,340 L1320,680" />
              </g>

              {/* Extruded 3D Towers (collapse to 2D CAD footprints cleanly in 2D mode) */}
              {BUILDING_BLOCKS.map((b, i) => (
                <IsoBuilding key={i} {...b} is3D={is3D} />
              ))}

              {/* Centerpiece Circular Civic Hub / Arena */}
              <g transform="translate(500, 392)">
                {is3D && (
                  <>
                    <ellipse cx="0" cy="26" rx="114" ry="62" fill="#0D141F" stroke="#24354B" strokeWidth="1.2" />
                    <ellipse cx="0" cy="8" rx="108" ry="56" fill="#222E40" stroke="#34465F" strokeWidth="1.4" />
                  </>
                )}
                <ellipse
                  cx="0"
                  cy={is3D ? -4 : 8}
                  rx="92"
                  ry="47"
                  fill={is3D ? 'url(#stadiumTop2)' : '#18263A'}
                  stroke={is3D ? '#38BDF8' : '#2C5C84'}
                  strokeWidth="1.3"
                  strokeOpacity={is3D ? 0.45 : 0.9}
                />
                <ellipse cx="0" cy={is3D ? -6 : 8} rx="64" ry="32" fill="#1A2535" stroke="#3B4F6B" strokeWidth="1" />
                <ellipse cx="0" cy={is3D ? -7 : 8} rx="32" ry="15" fill="#29394E" />
              </g>

              {/* Secondary circular plaza */}
              <g transform="translate(335, 342)">
                <ellipse cx="0" cy={is3D ? 8 : 0} rx="38" ry="20" fill="#1A2636" stroke="#324660" strokeWidth="1.2" />
                <ellipse cx="0" cy="0" rx="26" ry="13" fill="#26364A" />
              </g>

              {/* Multi-level Highway Flyover & Interchange */}
              <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                {is3D && (
                  <>
                    <path d="M-20,520 Q290,340 535,195 T1040,355 L1260,695" stroke="#060A10" strokeWidth="54" opacity="0.58" />
                    <path d="M510,-20 Q560,140 600,260 T1150,690" stroke="#060A10" strokeWidth="38" opacity="0.52" />
                  </>
                )}
                <path d="M-20,515 Q290,335 535,190 T1040,350 L1260,695" stroke="#2D3A4D" strokeWidth="42" />
                <path d="M-20,515 Q290,335 535,190 T1040,350 L1260,695" stroke="#3D4E66" strokeWidth="34" />
                <path d="M510,-20 Q560,135 600,255 T1150,690" stroke="#2D3A4D" strokeWidth="30" />
                <path d="M510,-20 Q560,135 600,255 T1150,690" stroke="#3F5069" strokeWidth="24" />
                <path d="M350,245 C460,155 620,145 710,225" stroke="#455872" strokeWidth="18" />
                <path d="M535,180 C660,135 765,175 840,295" stroke="#3B4C64" strokeWidth="15" />
                <path d="M590,265 L1450,82" stroke="#2D3A4D" strokeWidth="24" />
                <path d="M590,265 L1450,82" stroke="#3C4D65" strokeWidth="18" />
                <path d="M-20,515 Q290,335 535,190 T1040,350 L1260,695" stroke="#7084A0" strokeWidth="1.4" strokeDasharray="10 10" opacity="0.5" />
                <path d="M590,265 L1450,82" stroke="#7084A0" strokeWidth="1.2" strokeDasharray="8 9" opacity="0.45" />
              </g>

              {/* Glowing Coral-Orange Analysis Corridors */}
              <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#coralGlow)">
                <path
                  d="M552,232 C618,225 650,235 684,244 C760,266 815,332 882,392 L1065,575"
                  stroke="#FF6B4A"
                  strokeWidth="8"
                  opacity="0.38"
                />
                <path
                  d="M552,232 C618,225 650,235 684,244 C760,266 815,332 882,392 L1065,575"
                  stroke="#FF7852"
                  strokeWidth="3.2"
                />
                <path
                  d="M552,232 C618,225 650,235 684,244 C760,266 815,332 882,392 L1065,575"
                  stroke="#FFD1C2"
                  strokeWidth="2.2"
                  strokeDasharray="10 14"
                  className="fs-flow"
                />
                <path
                  d="M684,244 C820,230 925,275 998,356 C960,378 922,386 882,392"
                  stroke="#FF6B4A"
                  strokeWidth="4.5"
                  opacity="0.42"
                />
                <path
                  d="M684,244 C820,230 925,275 998,356 C960,378 922,386 882,392"
                  stroke="#FF8562"
                  strokeWidth="2.4"
                  strokeDasharray="8 12"
                  className="fs-flow"
                />
              </g>

              {/* Road labels */}
              <g fill="#7A90AD" fontFamily="JetBrains Mono, monospace" fontSize="11" letterSpacing="0.06em" opacity="0.85">
                <text x="196" y="340" transform="rotate(-16 196 340)">SECTOR 14 LINK</text>
                <text x="742" y="176" transform="rotate(-13 742 176)">RING OVERPASS</text>
                <text x="935" y="458" transform="rotate(34 935 458)">NH-48 TECH SPINE</text>
                <text x="1158" y="340" transform="rotate(-10 1158 340)">METRO BAY RD</text>
                <text x="415" y="218" transform="rotate(-24 415 218)">INTERCHANGE WEST</text>
              </g>

              {/* Clickable glowing diagnosis nodes */}
              {DIAGNOSIS_NODES.map((n) => {
                const active = activeNodeId === n.id;
                return (
                  <g key={n.id} style={{ cursor: 'pointer' }} onClick={() => handleSelectNode(n)}>
                    <circle cx={n.x} cy={n.y} r={active ? 22 : 14} fill="#FF6B4A" opacity={active ? 0.3 : 0.16} className="fs-pulse" />
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={active ? 9 : 6.5}
                      fill="#121B28"
                      stroke={active ? '#7DD3FC' : '#FF6B4A'}
                      strokeWidth="2.6"
                      filter={active ? 'url(#cyanGlow)' : 'url(#coralGlow)'}
                    />
                    <circle cx={n.x} cy={n.y} r={active ? 3.4 : 2.4} fill={active ? '#E0F7FF' : '#FFD5C7'} />
                  </g>
                );
              })}
            </svg>

            {/* Floating dark-glass diagnosis callouts */}
            {DIAGNOSIS_NODES.map((n) => {
              const active = activeNodeId === n.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleSelectNode(n)}
                  style={{ left: n.cardLeft, top: n.cardTop }}
                  className={`absolute hidden max-w-[260px] rounded-lg border px-3.5 py-2.5 text-left backdrop-blur-md transition-all duration-200 md:flex md:items-start md:gap-2.5 ${
                    active
                      ? 'z-20 border-[#38BDF8]/80 bg-[#0B1522]/94 shadow-[0_12px_32px_rgba(0,0,0,0.6),0_0_22px_rgba(56,189,248,0.28)]'
                      : 'z-10 border-white/10 bg-[#0F1724]/82 opacity-90 hover:border-[#38BDF8]/45 hover:opacity-100'
                  }`}
                >
                  <PrismBadge active={active} />
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-xs font-bold text-[#F3F8FF]">{n.timeRange}</p>
                      <span className="font-mono text-[9px] font-bold text-[#7DD3FC]">{n.code}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#A8B8CD]">{n.description}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Vignette for razor-crisp HUD legibility */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#070D16]/92 via-[#070D16]/45 to-transparent" />

          {/* TOP HUD OVERLAY */}
          <div className="absolute inset-x-0 top-0 z-30 flex flex-wrap items-start justify-between gap-3 px-4 pt-3.5 sm:px-5">
            {/* Left status pills */}
            <div className="space-y-2">
              <div className="flex items-center overflow-hidden rounded-md border border-white/10 bg-[#1B2534]/90 backdrop-blur-md">
                <span className="px-3 py-1.5 text-xs font-semibold text-[#E8F1FC]">
                  Corridor Road Diagnosis
                </span>
                <span className="bg-[#FF6448] px-3 py-1.5 text-xs font-bold text-white">
                  Severe Congestion
                </span>
              </div>
              <div className="hidden items-center gap-2 font-mono text-[11px] text-[#C8D5E6] sm:flex">
                <span className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0E1622]/85 px-2 py-0.5">
                  <Sparkles className="h-3 w-3 text-[#38BDF8]" aria-hidden="true" />
                  Sector A Hub
                </span>
                <span className="h-px w-8 bg-white/30" />
                <span className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0E1622]/85 px-2 py-0.5">
                  <Cpu className="h-3 w-3 text-[#FF7852]" aria-hidden="true" />
                  Tech Park
                </span>
              </div>
            </div>

            {/* Center Title + Interactive Clickable KPI Strip */}
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-2 rounded-b-xl border border-t-0 border-white/15 bg-[#334054]/85 px-6 py-1.5 backdrop-blur-md">
                <span className="text-sm font-bold tracking-wide text-white sm:text-base">
                  Future Scope · Digital Twin
                </span>
                <span className="rounded bg-[#38BDF8]/20 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#7DD3FC]">
                  Example Only
                </span>
              </div>

              <div className="hidden flex-wrap items-center gap-2 rounded-full border border-white/10 bg-[#0D1623]/88 px-3 py-1 backdrop-blur-md lg:flex">
                {KPI_PILLS.map((k) => {
                  const selected = activeKpiId === k.id;
                  return (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => setActiveKpiId(selected ? null : k.id)}
                      className={`rounded-full px-3 py-1 text-center transition-all ${
                        selected ? 'bg-[#38BDF8]/20 ring-1 ring-[#38BDF8]/70' : 'hover:bg-white/5'
                      }`}
                    >
                      <p className="font-mono text-sm font-bold text-white">{k.value}</p>
                      <p className="text-[9.5px] text-[#90A2B9]">{k.label}</p>
                    </button>
                  );
                })}
                <div className="flex items-center gap-1.5 rounded-full bg-[#FF6448] px-3 py-1 text-white">
                  <span className="text-[10px] font-semibold">AM</span>
                  <span className="font-mono text-sm font-bold">93</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-full bg-[#2CA8FF] px-3 py-1 text-white">
                  <span className="text-[10px] font-semibold">PM</span>
                  <span className="font-mono text-sm font-bold">89</span>
                </div>
              </div>

              {activeKpi && (
                <div className="hidden items-center gap-2 rounded-lg border border-[#38BDF8]/50 bg-[#091827]/95 px-3 py-1.5 font-mono text-[10.5px] text-[#BFE9FF] backdrop-blur-md lg:flex">
                  <span>{activeKpi.label}:</span>
                  <span className="text-white">{activeKpi.detail}</span>
                  <button type="button" onClick={() => setActiveKpiId(null)} className="text-[#7DD3FC] hover:text-white">
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Right clock & 2D/3D quick indicator */}
            <div className="text-right">
              <p className="font-mono text-xs font-bold text-[#DCE6F5]">CONCEPT · {mapMode.toUpperCase()} TWIN</p>
              <p className="font-mono text-sm font-bold text-[#38BDF8]">AM {formattedClock}</p>
              <p className="mt-0.5 font-mono text-[10px] text-[#7D90A8]">Click nodes to inspect</p>
            </div>
          </div>

          {/* Clickable Node Telemetry Drawer */}
          {inspectorOpen && (
            <div className="absolute bottom-14 left-4 z-30 w-[300px] max-w-[calc(100%-2rem)] rounded-xl border border-[#38BDF8]/55 bg-[#0A1320]/94 p-3.5 shadow-[0_14px_40px_rgba(0,0,0,0.65)] backdrop-blur-md">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                    {activeNode.code} · {activeNode.timeRange} · Example
                  </span>
                  <h3 className="mt-0.5 text-sm font-bold text-white">{activeNode.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectorOpen(false)}
                  aria-label="Close node inspector"
                  className="rounded p-1 text-[#8FA2BA] hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-2 font-mono text-[10px]">
                <div className="rounded-lg border border-white/10 bg-white/5 p-2">
                  <p className="text-[#8FA2BA]">Roughness</p>
                  <p className="mt-0.5 font-bold text-white">{activeNode.iri}</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-2">
                  <p className="text-[#8FA2BA]">Queue</p>
                  <p className="mt-0.5 font-bold text-[#FF9A7A]">{activeNode.queueMeters} m</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-2">
                  <p className="text-[#8FA2BA]">Fatigue</p>
                  <p className="mt-0.5 font-bold text-[#38BDF8]">{activeNode.fatiguePct}%</p>
                </div>
              </div>
              <p className="mt-2.5 text-[11px] leading-relaxed text-[#C2D1E4]">
                <span className="font-semibold text-[#7DD3FC]">AI Plan:</span> {activeNode.actionSummary}
              </p>
              <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 font-mono text-[10px] text-[#9BB0C9]">
                <span>Window: {activeNode.recommendedWindow}</span>
                <span className="font-bold text-[#35E0C1]">{activeNode.estCostInr}</span>
              </div>
            </div>
          )}

          {/* Map Bottom-Right Controls: 2D / 3D Switch + Zoom/Pan Reset */}
          <div className="absolute bottom-4 right-4 z-30 flex items-center gap-2">
            <div
              role="group"
              aria-label="Map projection mode"
              className="inline-flex overflow-hidden rounded-lg border border-white/15 bg-[#0C1522]/90 p-0.5 backdrop-blur-md"
            >
              <button
                type="button"
                onClick={() => setMapMode('2d')}
                aria-pressed={mapMode === '2d'}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-[11px] font-bold transition-all ${
                  mapMode === '2d'
                    ? 'bg-[#38BDF8] text-[#06131F] shadow-[0_0_12px_rgba(56,189,248,0.45)]'
                    : 'text-[#B5C6DC] hover:text-white'
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                2D
              </button>
              <button
                type="button"
                onClick={() => setMapMode('3d')}
                aria-pressed={mapMode === '3d'}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-[11px] font-bold transition-all ${
                  mapMode === '3d'
                    ? 'bg-[#38BDF8] text-[#06131F] shadow-[0_0_12px_rgba(56,189,248,0.45)]'
                    : 'text-[#B5C6DC] hover:text-white'
                }`}
              >
                <Box className="h-3.5 w-3.5" aria-hidden="true" />
                3D
              </button>
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-[#0C1522]/90 p-1 backdrop-blur-md">
              <button type="button" title="Zoom in" onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.15).toFixed(2)))} className="rounded p-1.5 text-[#C8D6E8] hover:bg-white/10 hover:text-white">
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button type="button" title="Zoom out" onClick={() => setZoom((z) => Math.max(0.85, +(z - 0.15).toFixed(2)))} className="rounded p-1.5 text-[#C8D6E8] hover:bg-white/10 hover:text-white">
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button type="button" title="Reset view" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} className="rounded p-1.5 text-[#C8D6E8] hover:bg-white/10 hover:text-white">
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="absolute bottom-4 left-4 z-20 rounded-md border border-white/10 bg-[#0B121D]/85 px-2.5 py-1 font-mono text-[10px] text-[#8FA2BA] backdrop-blur-md">
            Illustrative mockup — Future Scope concept (not live sensor data)
          </div>
        </div>

        {/* TIMELINE SCRUBBER */}
        <div className="relative border-y border-white/10 bg-[#080C12] px-4 py-2.5 sm:px-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause timeline simulation' : 'Play timeline simulation'}
              className="inline-flex h-7 w-10 shrink-0 items-center justify-center rounded bg-[#FF6448] text-white transition-colors hover:bg-[#FF7A61]"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-white" />}
            </button>

            <div
              className="relative flex-1 cursor-pointer pb-1 pt-2"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                setTimelineMinute(Math.round(360 + ratio * 1080));
              }}
            >
              <div className="h-1.5 w-full rounded-full bg-[#1E2736]" />
              <div className="absolute left-[13%] top-2 h-1.5 w-[10%] rounded-full bg-[#FF6448]" />
              <div className="absolute left-[34%] top-2 h-1.5 w-[8%] rounded-full bg-[#FF6448]/70" />
              <div className="absolute left-[61%] top-2 h-1.5 w-[9%] rounded-full bg-[#2CA8FF]" />
              <div className="absolute left-[84%] top-2 h-1.5 w-[7%] rounded-full bg-[#2CA8FF]/70" />
              <div
                className="absolute -top-3.5 -translate-x-1/2 rounded border border-[#FF6448]/70 bg-[#182231] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FFD5C7]"
                style={{ left: `${scrubberPercent}%` }}
              >
                {formattedClock}
              </div>
              <div className="absolute top-1 h-3.5 w-0.5 -translate-x-1/2 bg-[#FF9A7A]" style={{ left: `${scrubberPercent}%` }} />
              <div className="mt-2 flex justify-between font-mono text-[10px] text-[#6D7E96]">
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span className="font-bold text-[#D7E3F3]">Day 02</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM SUGGESTIONS & EFFECT ESTIMATION DECK */}
        <div className="grid grid-cols-1 divide-y divide-white/10 bg-[#0D131D] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          <div className="flex flex-col lg:col-span-2">
            <div className="border-b border-white/10 px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#C7D6EA]">Suggestions</p>
            </div>
            <div className="flex flex-row lg:flex-col">
              {[
                { id: 'authorize' as DeckMode, label: 'Authorize', icon: ShieldCheck },
                { id: 'review' as DeckMode, label: 'Review', icon: ClipboardCheck },
                { id: 'executing' as DeckMode, label: 'Auto Executing', icon: Zap },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = deckMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDeckMode(tab.id)}
                    className={`flex flex-1 items-center gap-2.5 px-4 py-3.5 text-left text-xs font-semibold transition-colors lg:flex-none ${
                      active ? 'bg-[#2C3748] text-white' : 'text-[#8FA2BA] hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full ${active ? 'bg-[#38BDF8] text-[#08121E]' : 'bg-white/10 text-[#CBD5E1]'}`}>
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span>{tab.label}</span>
                    {tab.id === 'executing' && (
                      <span className="ml-auto rounded-full bg-[#FF6448] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                        {authorized ? 'ON' : '6'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 md:grid-cols-3 lg:col-span-8">
            {SUGGESTIONS.map((sug, idx) => {
              const selected = selectedSugId === sug.id;
              return (
                <button
                  key={sug.id}
                  type="button"
                  onClick={() => {
                    setSelectedSugId(sug.id);
                    pushToast({
                      title: `Previewing Strategy #${sug.num}`,
                      description: `${sug.impactLabel} (Illustrative simulation)`,
                      variant: 'info',
                    });
                  }}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                    selected
                      ? 'border-[#38BDF8]/80 bg-[#132234] shadow-[0_0_20px_rgba(56,189,248,0.16)]'
                      : 'border-white/10 bg-[#121A26]/70 hover:border-white/25'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs leading-relaxed text-[#CBD7E8]">
                        <span className="mr-1.5 font-mono font-bold text-[#38BDF8]">{sug.num}</span>
                        {sug.title}
                      </p>
                    </div>
                    <span className="mt-2 inline-block rounded bg-[#38BDF8]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#7DD3FC]">
                      {sug.impactLabel}
                    </span>
                  </div>

                  {idx === 0 && (
                    <div className="mt-4">
                      <div className="mb-2 flex items-baseline justify-between gap-2 whitespace-nowrap font-mono text-[10px]">
                        <span className="text-[#8FA2BA]">Capacity</span>
                        <span className="font-bold text-[#38BDF8]">630 People</span>
                        <span className="font-bold text-[#7DD3FC]">21% Units</span>
                      </div>
                      <svg viewBox="0 0 240 42" className="h-10 w-full" aria-hidden="true">
                        <line x1="6" y1="36" x2="234" y2="36" stroke="#334155" strokeWidth="2" />
                        {[18, 46, 74, 102, 130, 158, 186, 214].map((bx, i) => (
                          <g key={bx} opacity={i < 4 ? 1 : 0.32}>
                            <rect x={bx - 10} y="16" width="20" height="13" rx="3" fill={i < 4 ? '#E2E8F0' : '#475569'} />
                            <rect x={bx - 7} y="19" width="14" height="5" rx="1" fill="#0F172A" />
                            <circle cx={bx - 6} cy="31" r="2.2" fill="#38BDF8" />
                            <circle cx={bx + 6} cy="31" r="2.2" fill="#38BDF8" />
                          </g>
                        ))}
                      </svg>
                    </div>
                  )}

                  {idx === 1 && (
                    <svg viewBox="0 0 240 90" className="mt-3 h-22 w-full" aria-hidden="true">
                      <g stroke="#334155" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" fill="none">
                        <path d="M20,76 L88,46 L220,46" />
                        <path d="M40,18 L88,46" />
                        <path d="M188,14 L188,80" />
                      </g>
                      <g stroke="#38BDF8" strokeWidth="2.4" strokeLinecap="round" fill="none" filter="url(#cyanGlow)">
                        <path d="M26,72 L72,54" />
                        <path d="M106,46 L142,46" />
                        <path d="M166,46 L188,28" />
                        <path d="M188,72 L188,50" />
                      </g>
                      {[{ cx: 88, cy: 46 }, { cx: 148, cy: 46 }, { cx: 188, cy: 46 }].map((pt, i) => (
                        <g key={i}>
                          <circle cx={pt.cx} cy={pt.cy} r="9" fill="#FF6448" opacity="0.28" />
                          <circle cx={pt.cx} cy={pt.cy} r="4.5" fill="#FF6448" stroke="#FFD5C7" strokeWidth="1.2" />
                        </g>
                      ))}
                    </svg>
                  )}

                  {idx === 2 && (
                    <svg viewBox="0 0 240 90" className="mt-3 h-22 w-full" aria-hidden="true">
                      <g stroke="#334155" strokeWidth="9" strokeLinecap="round">
                        <line x1="20" y1="48" x2="220" y2="48" />
                        <line x1="68" y1="20" x2="68" y2="76" />
                        <line x1="126" y1="20" x2="126" y2="76" />
                        <line x1="184" y1="20" x2="184" y2="76" />
                      </g>
                      <line x1="48" y1="48" x2="205" y2="48" stroke="#FF6B4A" strokeWidth="4" filter="url(#coralGlow)" />
                      {[68, 126, 184].map((cx) => (
                        <circle key={cx} cx={cx} cy="48" r="5" fill="#FF6B4A" stroke="#FFD5C7" strokeWidth="1.2" />
                      ))}
                      <g fill="#CBD5E1" fontFamily="JetBrains Mono, monospace" fontSize="9.5">
                        <text x="48" y="16">Upward St</text>
                        <text x="98" y="70">NH-48 Spine</text>
                        <text x="172" y="16">8th Link</text>
                      </g>
                    </svg>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center justify-between p-4 sm:p-5 lg:col-span-2">
            <div className="w-full">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#DCE7F6]">Effect Est.</span>
                <span className="font-mono text-[10px] text-[#38BDF8]">Risk 0 km ↓</span>
              </div>
              <svg viewBox="0 0 180 128" className="mx-auto mt-2 h-28 w-full max-w-[180px]" aria-hidden="true">
                <polygon points="90,18 28,104 152,104" fill="none" stroke="#2C3C52" strokeWidth="1.2" strokeDasharray="3 3" />
                <polygon
                  points={`90,${104 - 84 * radarScale} ${90 - 58 * radarScale},${104 - 4 * (1 - radarScale)} ${90 + 58 * radarScale},${104 - 4 * (1 - radarScale)}`}
                  fill="rgba(44,168,255,0.3)"
                  stroke="#38BDF8"
                  strokeWidth="2"
                  filter="url(#cyanGlow)"
                  className="transition-all duration-500"
                />
                <line x1="90" y1="68" x2="90" y2="18" stroke="#38BDF8" strokeWidth="1" opacity="0.6" />
                <line x1="90" y1="68" x2="28" y2="104" stroke="#38BDF8" strokeWidth="1" opacity="0.6" />
                <line x1="90" y1="68" x2="152" y2="104" stroke="#38BDF8" strokeWidth="1" opacity="0.6" />
                <g fill="#E2EEFA" fontFamily="JetBrains Mono, monospace" fontSize="8.5" textAnchor="middle">
                  <text x="90" y="11" fill="#7DD3FC">{activeSuggestion.flowGain}</text>
                  <text x="28" y="120">{activeSuggestion.speedGain}</text>
                  <text x="150" y="120">{activeSuggestion.densityDrop}</text>
                </g>
              </svg>
            </div>

            <button
              type="button"
              onClick={handleAuthorize}
              className={`mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold transition-all ${
                authorized
                  ? 'border-[#35E0C1] bg-[#35E0C1]/20 text-[#86F7E2]'
                  : 'border-[#38BDF8] bg-[#0D253A]/70 text-[#7DD3FC] shadow-[0_0_16px_rgba(56,189,248,0.25)] hover:bg-[#38BDF8] hover:text-[#07131E]'
              }`}
            >
              {authorized ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  AI Authorized
                </>
              ) : (
                <>
                  <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  Authorize AI
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ==================== HIGH-TECH TELEMETRY & PREDICTIVE ANALYSIS SECTION ==================== */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'IoT Sensor Uptime', value: '99.4%', sub: 'Example SLA target', icon: Radio, accent: '#35E0C1' },
          { label: 'Drone Sweep Coverage', value: '84%', sub: 'Automated corridor mesh', icon: Activity, accent: '#38BDF8' },
          { label: 'V2X Connected Fleet', value: '1,240', sub: 'Simulated telemetry nodes', icon: Cpu, accent: '#FF914D' },
          { label: 'Predictive Lead Time', value: '+14 Days', sub: 'Before pothole escalation', icon: TrendingDown, accent: '#38BDF8' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="rounded-xl border border-[#223247] bg-[#0C131E] p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8FA2BA]">
                  {item.label}
                </span>
                <Icon className="h-4 w-4" style={{ color: item.accent }} aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-white">{item.value}</p>
              <p className="mt-0.5 text-[11px] text-[#7D90A8]">{item.sub}</p>
            </div>
          );
        })}
      </div>

      {/* 3 Futuristic Recharts Analytics Panels */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Graph 1: 24-Hour Corridor Load & Pavement Stress */}
        <section className="rounded-2xl border border-[#223247] bg-[#0C131E] p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">24h Corridor Load vs Surface Stress</h2>
              <p className="font-mono text-[10px] text-[#7D90A8]">Simulated hourly telemetry forecast</p>
            </div>
            <span className="rounded bg-[#38BDF8]/15 px-2 py-0.5 font-mono text-[9px] font-bold text-[#7DD3FC]">
              EXAMPLE
            </span>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={LOAD_STRESS_DATA} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="fsFlowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="fsStressGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF6448" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#FF6448" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#1D2B3F" strokeDasharray="3 3" />
                <XAxis dataKey="hour" tick={{ fill: '#8FA2BA', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#8FA2BA', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0A111C', borderColor: '#2E4360', borderRadius: 8, fontSize: 11, color: '#E6EEF8' }} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Area isAnimationActive={false} type="monotone" dataKey="flow" name="Traffic Flow" stroke="#38BDF8" strokeWidth={2} fill="url(#fsFlowGrad)" />
                <Area isAnimationActive={false} type="monotone" dataKey="stress" name="Stress Index" stroke="#FF6448" strokeWidth={2} fill="url(#fsStressGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Graph 2: 12-Month Defect Trajectory (Reactive vs AI Plan) */}
        <section className="rounded-2xl border border-[#223247] bg-[#0C131E] p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">12-Month Degradation Forecast</h2>
              <p className="font-mono text-[10px] text-[#7D90A8]">Reactive repair vs AI preventive plan</p>
            </div>
            <span className="rounded bg-[#35E0C1]/15 px-2 py-0.5 font-mono text-[9px] font-bold text-[#6DF2DA]">
              −89% RISK
            </span>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={TRAJECTORY_DATA} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#1D2B3F" strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={{ fill: '#8FA2BA', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#8FA2BA', fontSize: 10 }} axisLine={false} tickLine={false} domain={[0, 100]} />
                <Tooltip contentStyle={{ backgroundColor: '#0A111C', borderColor: '#2E4360', borderRadius: 8, fontSize: 11, color: '#E6EEF8' }} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Line isAnimationActive={false} type="monotone" dataKey="reactive" name="Reactive Repair" stroke="#FF6448" strokeWidth={2.5} strokeDasharray="5 4" dot={{ r: 3 }} />
                <Line isAnimationActive={false} type="monotone" dataKey="aiPlan" name="AI Preventive Plan" stroke="#35E0C1" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Graph 3: Clickable Sector Risk Index Bar Chart */}
        <section className="rounded-2xl border border-[#223247] bg-[#0C131E] p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">Sector Risk &amp; Intervention Priority</h2>
              <p className="font-mono text-[10px] text-[#7D90A8]">Click any bar to preview AI action</p>
            </div>
            <span className="rounded bg-[#FF6448]/15 px-2 py-0.5 font-mono text-[9px] font-bold text-[#FF9B85]">
              EXAMPLE
            </span>
          </div>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={SECTOR_RISK_DATA} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#1D2B3F" strokeDasharray="3 3" />
                <XAxis dataKey="sector" tick={{ fill: '#8FA2BA', fontSize: 9.5 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#8FA2BA', fontSize: 10 }} axisLine={false} tickLine={false} domain={[0, 100]} />
                <Tooltip contentStyle={{ backgroundColor: '#0A111C', borderColor: '#2E4360', borderRadius: 8, fontSize: 11, color: '#E6EEF8' }} />
                <Bar
                  isAnimationActive={false}
                  dataKey="risk"
                  name="Risk Score"
                  radius={[5, 5, 0, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    if (entry && entry.sector) setSelectedSector(String(entry.sector));
                  }}
                >
                  {SECTOR_RISK_DATA.map((entry) => {
                    const isActive = entry.sector === selectedSector;
                    const color =
                      entry.risk >= 80 ? '#FF6448' : entry.risk >= 65 ? '#F59E0B' : '#38BDF8';
                    return (
                      <Cell
                        key={entry.sector}
                        fill={color}
                        fillOpacity={isActive ? 1 : 0.62}
                        stroke={isActive ? '#FFFFFF' : 'none'}
                        strokeWidth={isActive ? 1.5 : 0}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 font-mono text-[10.5px]">
            <span className="font-bold text-[#7DD3FC]">{activeSectorObj.sector}</span>
            <span className="mx-1.5 text-[#5D718C]">·</span>
            <span className="text-[#CBD7E8]">{activeSectorObj.action}</span>
          </div>
        </section>
      </div>
    </div>
  );
};
