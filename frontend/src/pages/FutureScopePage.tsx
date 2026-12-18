import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

type DeckMode = 'authorize' | 'review' | 'executing';

interface DiagnosisNode {
  id: string;
  timeRange: string;
  title: string;
  description: string;
  /** SVG anchor coordinates inside the 1440x680 isometric canvas */
  x: number;
  y: number;
  /** Callout card anchor position (percent of canvas) */
  cardLeft: string;
  cardTop: string;
  /** Minute offset on timeline [0..1440] for active highlight */
  minute: number;
}

const DIAGNOSIS_NODES: DiagnosisNode[] = [
  {
    id: 'node-west',
    timeRange: '08:15–08:30',
    title: 'Corridor Entry Queue',
    description:
      'Vehicles queuing at the entrance of Tech Park caused upstream pavement fatigue and intersection spillover.',
    x: 552,
    y: 232,
    cardLeft: '10%',
    cardTop: '25%',
    minute: 495,
  },
  {
    id: 'node-north',
    timeRange: '07:20–07:40',
    title: 'Signal & Surface Bottleneck',
    description:
      'Green Signal Ratio along the main arterial spine was too low, amplifying stop-and-go load over patched lanes.',
    x: 684,
    y: 244,
    cardLeft: '47%',
    cardTop: '24%',
    minute: 445,
  },
  {
    id: 'node-east',
    timeRange: '07:00–07:30',
    title: 'Transit Bay Overload',
    description:
      '54 passengers waiting at the feeder bay slowed curb lanes, triggering localized rutting near the ramp merge.',
    x: 998,
    y: 356,
    cardLeft: '71%',
    cardTop: '43%',
    minute: 425,
  },
  {
    id: 'node-south',
    timeRange: '07:10–07:30',
    title: 'Exit Ramp Backpressure',
    description:
      'Vehicles queued at the Sector A exit corridor, compounding edge breaks and reducing safe lane-change clearance.',
    x: 882,
    y: 392,
    cardLeft: '36%',
    cardTop: '60%',
    minute: 432,
  },
];

/** Glowing blue 3D prism AI emblem matching the futuristic callout cards */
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
        <linearGradient id="prismLeft" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#60D5FF" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id="prismRight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0B3B66" />
        </linearGradient>
      </defs>
      <polygon points="18,4 7,28 18,22" fill="url(#prismLeft)" />
      <polygon points="18,4 29,28 18,22" fill="url(#prismRight)" />
      <polygon points="7,28 18,22 29,28 18,31" fill="#0D4F7C" opacity="0.9" />
      <circle cx="18" cy="18" r="2.2" fill="#E0F7FF" opacity="0.9" />
    </svg>
  </div>
);

/** Deterministic isometric city blocks so the 3D skyline looks dense, crisp & balanced */
const BUILDING_BLOCKS = [
  // Far-left urban cluster
  { x: 110, y: 120, w: 62, d: 34, h: 36 },
  { x: 185, y: 95, w: 54, d: 30, h: 48 },
  { x: 252, y: 142, w: 72, d: 38, h: 28 },
  { x: 140, y: 215, w: 68, d: 34, h: 42 },
  { x: 225, y: 230, w: 58, d: 32, h: 22 },
  { x: 58, y: 310, w: 78, d: 44, h: 32 },
  { x: 165, y: 355, w: 96, d: 48, h: 34 },
  { x: 292, y: 392, w: 64, d: 34, h: 26 },
  { x: 90, y: 455, w: 84, d: 42, h: 24 },
  { x: 210, y: 472, w: 108, d: 44, h: 28 },
  { x: 356, y: 492, w: 82, d: 40, h: 34 },
  { x: 150, y: 540, w: 92, d: 42, h: 18 },
  { x: 285, y: 558, w: 96, d: 44, h: 26 },
  // Mid-ground behind interchange
  { x: 650, y: 92, w: 64, d: 30, h: 42 },
  { x: 740, y: 105, w: 52, d: 28, h: 30 },
  { x: 820, y: 88, w: 74, d: 34, h: 52 },
  { x: 915, y: 112, w: 62, d: 32, h: 34 },
  { x: 1005, y: 96, w: 68, d: 34, h: 46 },
  { x: 1102, y: 118, w: 76, d: 36, h: 30 },
  // Right-side dense district
  { x: 1095, y: 210, w: 74, d: 36, h: 38 },
  { x: 1192, y: 195, w: 66, d: 32, h: 54 },
  { x: 1280, y: 222, w: 78, d: 38, h: 32 },
  { x: 1140, y: 292, w: 68, d: 34, h: 28 },
  { x: 1235, y: 310, w: 84, d: 40, h: 44 },
  { x: 1335, y: 295, w: 64, d: 32, h: 26 },
  { x: 1180, y: 405, w: 92, d: 44, h: 32 },
  { x: 1295, y: 428, w: 82, d: 38, h: 48 },
  { x: 1055, y: 485, w: 86, d: 42, h: 28 },
  { x: 1170, y: 512, w: 98, d: 46, h: 38 },
  { x: 1295, y: 532, w: 76, d: 38, h: 22 },
  // Lower central filler blocks
  { x: 540, y: 548, w: 78, d: 36, h: 26 },
  { x: 645, y: 562, w: 66, d: 32, h: 20 },
  { x: 965, y: 548, w: 74, d: 36, h: 24 },
];

const IsoBuilding: React.FC<{ x: number; y: number; w: number; d: number; h: number }> = ({
  x,
  y,
  w,
  d,
  h,
}) => {
  const top = `${x},${y - h} ${x + w},${y - h + d * 0.42} ${x + w * 0.42},${y - h + d * 0.92} ${x - w * 0.58},${y - h + d * 0.5}`;
  const left = `${x - w * 0.58},${y - h + d * 0.5} ${x + w * 0.42},${y - h + d * 0.92} ${x + w * 0.42},${y + d * 0.92} ${x - w * 0.58},${y + d * 0.5}`;
  const right = `${x + w * 0.42},${y - h + d * 0.92} ${x + w},${y - h + d * 0.42} ${x + w},${y + d * 0.42} ${x + w * 0.42},${y + d * 0.92}`;
  return (
    <g>
      <polygon points={left} fill="#1A222E" stroke="#243041" strokeWidth="0.7" />
      <polygon points={right} fill="#131A24" stroke="#1E2837" strokeWidth="0.7" />
      <polygon points={top} fill="#2A3444" stroke="#39475B" strokeWidth="0.8" />
    </g>
  );
};

export const FutureScopePage: React.FC = () => {
  const { pushToast } = useApp();
  const [selectedNodeId, setSelectedNodeId] = useState<string>('node-north');
  const [deckMode, setDeckMode] = useState<DeckMode>('review');
  const [timelineMinute, setTimelineMinute] = useState<number>(422); // 07:02 AM
  const [playing, setPlaying] = useState<boolean>(false);
  const [authorized, setAuthorized] = useState<boolean>(false);

  // Interactive pan / zoom state for the 3D digital twin viewport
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
      setTimelineMinute((prev) => {
        const next = prev >= 540 ? 410 : prev + 3;
        return next;
      });
    }, 180);
    return () => window.clearInterval(id);
  }, [playing]);

  // Auto-highlight nearest diagnosis node while scrubbing timeline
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

  const formattedClock = useMemo(() => {
    const h = Math.floor(timelineMinute / 60) % 24;
    const m = timelineMinute % 60;
    const hh = String(h).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    return `${hh}:${mm}`;
  }, [timelineMinute]);

  const scrubberPercent = Math.min(92, Math.max(4, ((timelineMinute - 360) / 1080) * 100));

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      active: true,
      sx: e.clientX,
      sy: e.clientY,
      px: pan.x,
      py: pan.y,
    };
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

  const handleAuthorize = () => {
    setAuthorized(true);
    setDeckMode('executing');
    pushToast({
      title: 'Future Scope AI Simulation Authorized',
      description: 'Illustrative preview only — no live dispatch or backend action was executed.',
      variant: 'info',
    });
  };

  const radarMultiplier = deckMode === 'executing' || authorized ? 1 : deckMode === 'review' ? 0.88 : 0.72;

  return (
    <div className="-mx-4 -my-5 overflow-hidden rounded-2xl border border-[#243247] bg-[#0B111A] text-[#E6EEF8] shadow-2xl sm:-mx-6 sm:-my-6 lg:-mx-8">
      {/* Inline animation styles scoped to Future Scope */}
      <style>{`
        @keyframes fsFlow {
          from { stroke-dashoffset: 48; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes fsPulse {
          0%, 100% { opacity: 0.9; transform: scale(1); }
          50% { opacity: 0.45; transform: scale(1.22); }
        }
        .fs-flow { animation: fsFlow 1.8s linear infinite; }
        .fs-pulse { transform-box: fill-box; transform-origin: center; animation: fsPulse 2.2s ease-in-out infinite; }
      `}</style>

      {/* ==================== TOP 3D DIGITAL TWIN MAP VIEWPORT ==================== */}
      <div
        className="relative h-[500px] w-full select-none overflow-hidden bg-[#0E1622] sm:h-[560px] lg:h-[600px]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        {/* Interactive pan/zoom container */}
        <div
          className="h-full w-full cursor-grab transition-transform duration-150 ease-out active:cursor-grabbing"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '50% 50%',
          }}
        >
          {/* High-tech Isometric 3D City & Highway Interchange SVG */}
          <svg
            viewBox="0 0 1440 680"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full"
            role="img"
            aria-label="Illustrative Future Scope 3D digital twin highway corridor diagnosis map"
          >
            <defs>
              <radialGradient id="cityBg" cx="52%" cy="46%" r="65%">
                <stop offset="0%" stopColor="#1C2738" />
                <stop offset="58%" stopColor="#111926" />
                <stop offset="100%" stopColor="#090E17" />
              </radialGradient>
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
              <linearGradient id="stadiumTop" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#3B4759" />
                <stop offset="100%" stopColor="#232D3B" />
              </linearGradient>
              <linearGradient id="waterGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#0F2638" />
                <stop offset="100%" stopColor="#0C1C29" />
              </linearGradient>
            </defs>

            {/* Base dark terrain */}
            <rect width="1440" height="680" fill="url(#cityBg)" />

            {/* Subtle park & terrain zones */}
            <path d="M0,180 Q140,145 270,220 T480,295 L420,410 Q210,360 0,390 Z" fill="#102527" opacity="0.65" />
            <path d="M0,65 Q160,115 240,180 Q120,205 0,210 Z" fill="#122B2B" opacity="0.55" />
            <path d="M1080,60 Q1240,35 1440,120 L1440,260 Q1230,190 1070,180 Z" fill="#102227" opacity="0.55" />

            {/* Subtle water/drainage canal */}
            <path
              d="M-20,620 C220,575 340,650 560,600 C760,555 890,625 1120,590 C1260,570 1370,585 1460,555 L1460,690 L-20,690 Z"
              fill="url(#waterGrad)"
              opacity="0.7"
            />

            {/* Isometric city grid lines */}
            <g stroke="#223044" strokeWidth="0.7" opacity="0.45">
              {Array.from({ length: 22 }).map((_, i) => (
                <line key={`g1-${i}`} x1={-120 + i * 95} y1={0} x2={-380 + i * 95} y2={680} />
              ))}
              {Array.from({ length: 14 }).map((_, i) => (
                <line key={`g2-${i}`} x1={0} y1={i * 58} x2={1440} y2={i * 58 + 210} />
              ))}
            </g>

            {/* Minor arterial streets */}
            <g stroke="#283446" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d="M0,255 L460,165 L980,265 L1440,195" />
              <path d="M40,420 L480,310 L960,445 L1440,375" />
              <path d="M680,10 L620,250 L740,680" />
              <path d="M980,0 L860,310 L1180,680" />
              <path d="M1240,0 L1120,340 L1320,680" />
            </g>

            {/* 3D Extruded City Blocks */}
            {BUILDING_BLOCKS.map((b, i) => (
              <IsoBuilding key={i} {...b} />
            ))}

            {/* Centerpiece Circular Civic Arena / Tech Hub Landmark (matching reference) */}
            <g transform="translate(500, 392)">
              <ellipse cx="0" cy="24" rx="112" ry="60" fill="#131A24" stroke="#222D3D" strokeWidth="1.2" />
              <ellipse cx="0" cy="8" rx="108" ry="56" fill="#202937" stroke="#2F3C4E" strokeWidth="1.4" />
              <ellipse cx="0" cy="-2" rx="92" ry="47" fill="url(#stadiumTop)" stroke="#48576D" strokeWidth="1.2" />
              <ellipse cx="0" cy="-4" rx="64" ry="32" fill="#1E2836" stroke="#39485C" strokeWidth="1" />
              <ellipse cx="0" cy="-5" rx="34" ry="16" fill="#2A3546" />
            </g>

            {/* Secondary circular plaza */}
            <g transform="translate(335, 342)">
              <ellipse cx="0" cy="8" rx="38" ry="20" fill="#1B2533" stroke="#2F3D50" strokeWidth="1.2" />
              <ellipse cx="0" cy="0" rx="28" ry="14" fill="#293545" />
            </g>

            {/* Multi-level Highway Flyover & Interchange Spine */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              {/* Ground shadows */}
              <path d="M-20,520 Q290,340 535,195 T1040,355 L1260,695" stroke="#060A10" strokeWidth="52" opacity="0.55" />
              <path d="M510,-20 Q560,140 600,260 T1150,690" stroke="#060A10" strokeWidth="38" opacity="0.5" />

              {/* Main highway decks */}
              <path d="M-20,515 Q290,335 535,190 T1040,350 L1260,695" stroke="#2F3A4A" strokeWidth="42" />
              <path d="M-20,515 Q290,335 535,190 T1040,350 L1260,695" stroke="#3D4B5F" strokeWidth="34" />
              <path d="M510,-20 Q560,135 600,255 T1150,690" stroke="#2F3A4A" strokeWidth="30" />
              <path d="M510,-20 Q560,135 600,255 T1150,690" stroke="#3E4C61" strokeWidth="24" />
              {/* Elevated ramp loop */}
              <path d="M350,245 C460,155 620,145 710,225" stroke="#445368" strokeWidth="18" />
              <path d="M535,180 C660,135 765,175 840,295" stroke="#3B495D" strokeWidth="15" />
              {/* Right cross-corridor */}
              <path d="M590,265 L1450,82" stroke="#2E3949" strokeWidth="24" />
              <path d="M590,265 L1450,82" stroke="#3C495D" strokeWidth="18" />

              {/* Dashed highway lane dividers */}
              <path
                d="M-20,515 Q290,335 535,190 T1040,350 L1260,695"
                stroke="#64748B"
                strokeWidth="1.4"
                strokeDasharray="10 10"
                opacity="0.5"
              />
              <path
                d="M590,265 L1450,82"
                stroke="#64748B"
                strokeWidth="1.2"
                strokeDasharray="8 9"
                opacity="0.45"
              />
            </g>

            {/* ==================== GLOWING CORAL-ORANGE ANALYSIS CORRIDORS ==================== */}
            <g fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#coralGlow)">
              {/* Main highlighted spine */}
              <path
                d="M552,232 C618,225 650,235 684,244 C760,266 815,332 882,392 L1065,575"
                stroke="#FF6B4A"
                strokeWidth="7"
                opacity="0.38"
              />
              <path
                d="M552,232 C618,225 650,235 684,244 C760,266 815,332 882,392 L1065,575"
                stroke="#FF7852"
                strokeWidth="3.2"
              />
              {/* Animated directional traffic flow */}
              <path
                d="M552,232 C618,225 650,235 684,244 C760,266 815,332 882,392 L1065,575"
                stroke="#FFD1C2"
                strokeWidth="2.2"
                strokeDasharray="10 14"
                className="fs-flow"
              />

              {/* Secondary east loop branch */}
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

            {/* Subtle road names */}
            <g fill="#6E8099" fontFamily="JetBrains Mono, monospace" fontSize="11" letterSpacing="0.06em" opacity="0.8">
              <text x="196" y="340" transform="rotate(-16 196 340)">SECTOR 14 LINK</text>
              <text x="742" y="176" transform="rotate(-13 742 176)">RING OVERPASS</text>
              <text x="935" y="458" transform="rotate(34 935 458)">NH-48 TECH SPINE</text>
              <text x="1158" y="340" transform="rotate(-10 1158 340)">METRO BAY RD</text>
              <text x="415" y="218" transform="rotate(-24 415 218)">INTERCHANGE WEST</text>
            </g>

            {/* Glowing connector lines from map nodes */}
            {DIAGNOSIS_NODES.map((n) => {
              const active = activeNodeId === n.id;
              return (
                <g key={n.id} style={{ cursor: 'pointer' }} onClick={() => { setSelectedNodeId(n.id); setPlaying(false); }}>
                  <circle
                    cx={n.x}
                    cy={n.y}
                    r={active ? 19 : 13}
                    fill="#FF6B4A"
                    opacity={active ? 0.28 : 0.16}
                    className="fs-pulse"
                  />
                  <circle
                    cx={n.x}
                    cy={n.y}
                    r={active ? 8 : 6}
                    fill="#141C28"
                    stroke={active ? '#FF9A7A' : '#FF6B4A'}
                    strokeWidth="2.5"
                    filter="url(#coralGlow)"
                  />
                  <circle cx={n.x} cy={n.y} r={active ? 3.2 : 2.3} fill="#FFD5C7" />
                </g>
              );
            })}
          </svg>

          {/* Floating Dark Glass Diagnosis Callout Cards */}
          {DIAGNOSIS_NODES.map((n) => {
            const active = activeNodeId === n.id;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  setSelectedNodeId(n.id);
                  setTimelineMinute(n.minute);
                  setPlaying(false);
                }}
                style={{ left: n.cardLeft, top: n.cardTop }}
                className={`absolute hidden max-w-[265px] rounded-lg border px-3.5 py-2.5 text-left backdrop-blur-md transition-all duration-200 md:flex md:items-start md:gap-2.5 ${
                  active
                    ? 'z-20 border-[#38BDF8]/70 bg-[#0D1521]/92 shadow-[0_12px_32px_rgba(0,0,0,0.55),0_0_20px_rgba(56,189,248,0.2)]'
                    : 'z-10 border-white/10 bg-[#0F1622]/82 opacity-90 hover:border-white/30 hover:opacity-100'
                }`}
              >
                <PrismBadge active={active} />
                <div className="min-w-0">
                  <p className="font-mono text-xs font-bold tracking-wide text-[#F3F8FF]">
                    {n.timeRange}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#A8B8CD]">
                    {n.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Top-to-bottom subtle dark vignette so HUD stays razor legible */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#090F18]/90 via-[#090F18]/45 to-transparent" />

        {/* ==================== TOP HUD OVERLAY ==================== */}
        <div className="absolute inset-x-0 top-0 z-30 flex flex-wrap items-start justify-between gap-3 px-4 pt-3.5 sm:px-5">
          {/* Left status pills + corridor */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-0 overflow-hidden rounded-md border border-white/10 bg-[#1B2432]/90 backdrop-blur-md">
              <span className="px-3 py-1.5 text-xs font-semibold text-[#E8F1FC]">
                Corridor Road Diagnosis
              </span>
              <span className="bg-[#FF6448] px-3 py-1.5 text-xs font-bold text-white">
                Severe Congestion
              </span>
            </div>
            <div className="hidden items-center gap-2 font-mono text-[11px] text-[#C8D5E6] sm:flex">
              <span className="inline-flex items-center gap-1 rounded bg-[#0E1622]/80 px-2 py-0.5 border border-white/10">
                <Sparkles className="h-3 w-3 text-[#38BDF8]" aria-hidden="true" />
                Sector A Hub
              </span>
              <span className="h-px w-8 bg-white/30" />
              <span className="inline-flex items-center gap-1 rounded bg-[#0E1622]/80 px-2 py-0.5 border border-white/10">
                <Cpu className="h-3 w-3 text-[#FF7852]" aria-hidden="true" />
                Tech Park
              </span>
            </div>
          </div>

          {/* Center Title Tab + KPI Pill Bar */}
          <div className="flex flex-col items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-b-xl border border-t-0 border-white/15 bg-[#364152]/85 px-6 py-1.5 backdrop-blur-md">
              <span className="text-sm font-bold tracking-wide text-white sm:text-base">
                Future Scope · Digital Twin
              </span>
              <span className="rounded bg-[#38BDF8]/20 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#7DD3FC]">
                Example Only
              </span>
            </div>

            <div className="hidden flex-wrap items-center gap-3 rounded-full border border-white/10 bg-[#0F1724]/82 px-5 py-1.5 backdrop-blur-md lg:flex">
              <div className="text-center">
                <p className="font-mono text-sm font-bold text-white">7</p>
                <p className="text-[10px] text-[#90A2B9]">Critical Points</p>
              </div>
              <div className="h-6 w-px bg-white/10" />
              <div className="text-center">
                <p className="font-mono text-sm font-bold text-white">16</p>
                <p className="text-[10px] text-[#90A2B9]">Min Speed km/h</p>
              </div>
              <div className="h-6 w-px bg-white/10" />
              <div className="text-center">
                <p className="font-mono text-sm font-bold text-white">892</p>
                <p className="text-[10px] text-[#90A2B9]">Peak Flow</p>
              </div>
              <div className="h-6 w-px bg-white/10" />
              <div className="text-center">
                <p className="font-mono text-sm font-bold text-white">2.3</p>
                <p className="text-[10px] text-[#90A2B9]">Damage Span km</p>
              </div>
              <div className="flex items-center gap-2 rounded-full bg-[#FF6448] px-3 py-1 text-white">
                <span className="text-[10px] font-semibold">AM</span>
                <span className="font-mono text-sm font-bold">93</span>
              </div>
              <div className="flex items-center gap-2 rounded-full bg-[#2CA8FF] px-3 py-1 text-white">
                <span className="text-[10px] font-semibold">PM</span>
                <span className="font-mono text-sm font-bold">89</span>
              </div>
            </div>
          </div>

          {/* Right clock & illustrative badge */}
          <div className="text-right">
            <p className="font-mono text-xs font-bold text-[#DCE6F5]">CONCEPT · DAY 01</p>
            <p className="font-mono text-sm font-bold text-[#38BDF8]">AM {formattedClock}</p>
            <p className="mt-0.5 font-mono text-[10px] text-[#7D90A8]">Simulated Preview</p>
          </div>
        </div>

        {/* Map Pan / Zoom Controls */}
        <div className="absolute bottom-4 right-4 z-30 flex items-center gap-1 rounded-lg border border-white/10 bg-[#0F1724]/85 p-1 backdrop-blur-md">
          <button
            type="button"
            title="Zoom in"
            onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.15).toFixed(2)))}
            className="rounded p-1.5 text-[#C8D6E8] hover:bg-white/10 hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.85, +(z - 0.15).toFixed(2)))}
            className="rounded p-1.5 text-[#C8D6E8] hover:bg-white/10 hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="Reset view"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="rounded p-1.5 text-[#C8D6E8] hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Subtle bottom-left example disclaimer */}
        <div className="absolute bottom-4 left-4 z-30 rounded-md border border-white/10 bg-[#0B121D]/85 px-2.5 py-1 font-mono text-[10px] text-[#8FA2BA] backdrop-blur-md">
          Illustrative road analysis mockup — Future Scope concept (not live sensor data)
        </div>
      </div>

      {/* ==================== INTERACTIVE TIMELINE SCRUBBER ==================== */}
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
            className="relative flex-1 cursor-pointer pt-2 pb-1"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
              setTimelineMinute(Math.round(360 + ratio * 1080));
            }}
          >
            {/* Base rail */}
            <div className="h-1.5 w-full rounded-full bg-[#1E2736]" />
            {/* Risk segments */}
            <div className="absolute left-[13%] top-2 h-1.5 w-[10%] rounded-full bg-[#FF6448]" />
            <div className="absolute left-[34%] top-2 h-1.5 w-[8%] rounded-full bg-[#FF6448]/70" />
            <div className="absolute left-[61%] top-2 h-1.5 w-[9%] rounded-full bg-[#2CA8FF]" />
            <div className="absolute left-[84%] top-2 h-1.5 w-[7%] rounded-full bg-[#2CA8FF]/70" />

            {/* Active playhead cursor */}
            <div
              className="absolute -top-3.5 -translate-x-1/2 rounded bg-[#182231] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FFD5C7] border border-[#FF6448]/70"
              style={{ left: `${scrubberPercent}%` }}
            >
              {formattedClock}
            </div>
            <div
              className="absolute top-1 h-3.5 w-0.5 -translate-x-1/2 bg-[#FF9A7A]"
              style={{ left: `${scrubberPercent}%` }}
            />

            {/* Time ticks */}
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

      {/* ==================== BOTTOM AI SUGGESTIONS & EFFECT ESTIMATION DECK ==================== */}
      <div className="grid grid-cols-1 divide-y divide-white/10 bg-[#0D131D] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Left Mode Rail */}
        <div className="flex flex-col lg:col-span-2">
          <div className="border-b border-white/10 px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#C7D6EA]">
              Suggestions
            </p>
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
                    active
                      ? 'bg-[#2C3748] text-white'
                      : 'text-[#8FA2BA] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full ${
                      active ? 'bg-[#38BDF8] text-[#08121E]' : 'bg-white/10 text-[#CBD5E1]'
                    }`}
                  >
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

        {/* Center 3 Illustrative Roadmap Cards */}
        <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 md:grid-cols-3 lg:col-span-8">
          {/* Card 1: Fleet / Repair Unit Allocation */}
          <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#121A26]/70 p-4">
            <p className="text-xs leading-relaxed text-[#CBD7E8]">
              <span className="mr-1.5 font-mono font-bold text-[#38BDF8]">1</span>
              Deploy 4 automated road-scan &amp; rapid-patch units at peak hours to absorb corridor load.
            </p>
            <div className="mt-5">
              <div className="mb-2 flex items-baseline justify-between gap-2 whitespace-nowrap font-mono text-[10px]">
                <span className="text-[#8FA2BA]">Capacity</span>
                <span className="font-bold text-[#38BDF8]">630 People</span>
                <span className="font-bold text-[#7DD3FC]">21% Units</span>
              </div>
              <svg viewBox="0 0 240 42" className="h-10 w-full" aria-hidden="true">
                <line x1="6" y1="36" x2="234" y2="36" stroke="#334155" strokeWidth="2" />
                {[18, 46, 74, 102, 130, 158, 186, 214].map((bx, i) => (
                  <g key={bx} opacity={i < 3 ? 1 : 0.35}>
                    <rect
                      x={bx - 10}
                      y="16"
                      width="20"
                      height="13"
                      rx="3"
                      fill={i < 3 ? '#E2E8F0' : '#475569'}
                    />
                    <rect x={bx - 7} y="19" width="14" height="5" rx="1" fill="#0F172A" />
                    <circle cx={bx - 6} cy="31" r="2.2" fill="#38BDF8" />
                    <circle cx={bx + 6} cy="31" r="2.2" fill="#38BDF8" />
                  </g>
                ))}
              </svg>
            </div>
          </div>

          {/* Card 2: Smart Guidance Arrows Diagram */}
          <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#121A26]/70 p-4">
            <p className="text-xs leading-relaxed text-[#CBD7E8]">
              <span className="mr-1.5 font-mono font-bold text-[#38BDF8]">2</span>
              Add smart gantry screens with real-time rerouting around detected pothole repair zones.
            </p>
            <svg viewBox="0 0 240 96" className="mt-3 h-24 w-full" aria-hidden="true">
              <g stroke="#334155" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" fill="none">
                <path d="M20,80 L88,48 L220,48" />
                <path d="M40,22 L88,48" />
                <path d="M188,16 L188,82" />
              </g>
              <g stroke="#38BDF8" strokeWidth="2.4" strokeLinecap="round" fill="none" filter="url(#cyanGlow)">
                <path d="M26,76 L72,56" />
                <path d="M106,48 L142,48" />
                <path d="M166,48 L188,30" />
                <path d="M188,74 L188,52" />
              </g>
              {[
                { cx: 88, cy: 48 },
                { cx: 148, cy: 48 },
                { cx: 188, cy: 48 },
              ].map((pt, i) => (
                <g key={i}>
                  <circle cx={pt.cx} cy={pt.cy} r="9" fill="#FF6448" opacity="0.28" />
                  <circle cx={pt.cx} cy={pt.cy} r="4.5" fill="#FF6448" stroke="#FFD5C7" strokeWidth="1.2" />
                </g>
              ))}
            </svg>
          </div>

          {/* Card 3: Intersection & Surface Reinforcement Diagram */}
          <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#121A26]/70 p-4">
            <p className="text-xs leading-relaxed text-[#CBD7E8]">
              <span className="mr-1.5 font-mono font-bold text-[#38BDF8]">3</span>
              Reinforce 3 high-stress junctions with polymer-modified overlay &amp; enlarged turn bays.
            </p>
            <svg viewBox="0 0 240 96" className="mt-3 h-24 w-full" aria-hidden="true">
              <g stroke="#334155" strokeWidth="9" strokeLinecap="round">
                <line x1="20" y1="50" x2="220" y2="50" />
                <line x1="68" y1="22" x2="68" y2="78" />
                <line x1="126" y1="22" x2="126" y2="78" />
                <line x1="184" y1="22" x2="184" y2="78" />
              </g>
              <line x1="48" y1="50" x2="205" y2="50" stroke="#FF6B4A" strokeWidth="4" filter="url(#coralGlow)" />
              {[68, 126, 184].map((cx) => (
                <circle key={cx} cx={cx} cy="50" r="5" fill="#FF6B4A" stroke="#FFD5C7" strokeWidth="1.2" />
              ))}
              <g fill="#CBD5E1" fontFamily="JetBrains Mono, monospace" fontSize="9.5">
                <text x="48" y="18">Upward St</text>
                <text x="98" y="72">NH-48 Spine</text>
                <text x="172" y="18">8th Link</text>
              </g>
            </svg>
          </div>
        </div>

        {/* Right Effect Estimation Triangle Radar */}
        <div className="flex flex-col items-center justify-between p-4 sm:p-5 lg:col-span-2">
          <div className="w-full">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#DCE7F6]">Effect Est.</span>
              <span className="font-mono text-[10px] text-[#38BDF8]">Risk 0 km ↓</span>
            </div>

            <svg viewBox="0 0 180 128" className="mx-auto mt-2 h-28 w-full max-w-[180px]" aria-hidden="true">
              {/* Outer guide triangle */}
              <polygon
                points="90,18 28,104 152,104"
                fill="none"
                stroke="#2C3C52"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              {/* Animated inner effect triangle */}
              <polygon
                points={`90,${104 - 84 * radarMultiplier} ${90 - 58 * radarMultiplier},${104 - 4 * (1 - radarMultiplier)} ${90 + 58 * radarMultiplier},${104 - 4 * (1 - radarMultiplier)}`}
                fill="rgba(44,168,255,0.28)"
                stroke="#38BDF8"
                strokeWidth="2"
                filter="url(#cyanGlow)"
                className="transition-all duration-500"
              />
              <line x1="90" y1="68" x2="90" y2="18" stroke="#38BDF8" strokeWidth="1" opacity="0.6" />
              <line x1="90" y1="68" x2="28" y2="104" stroke="#38BDF8" strokeWidth="1" opacity="0.6" />
              <line x1="90" y1="68" x2="152" y2="104" stroke="#38BDF8" strokeWidth="1" opacity="0.6" />
              <g fill="#E2EEFA" fontFamily="JetBrains Mono, monospace" fontSize="8.5" textAnchor="middle">
                <text x="90" y="11" fill="#7DD3FC">↑ 5100 car/h</text>
                <text x="28" y="120">↑ 65 km/h</text>
                <text x="150" y="120">↓ 102 car/km</text>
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
  );
};
