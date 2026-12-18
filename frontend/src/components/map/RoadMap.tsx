import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { LocateFixed, ZoomIn, ZoomOut } from 'lucide-react';
import type { MapMarker, SeverityLevel } from '../../types/api';
import { SEVERITY_META } from '../../utils/format';

export type MapLayerMode = 'markers' | 'clusters' | 'heatmap';

interface RoadMapProps {
  markers: MapMarker[];
  selectedMarkerId?: string | null;
  onSelectMarker?: (marker: MapMarker) => void;
  layerMode?: MapLayerMode;
  heightClassName?: string;
  showControls?: boolean;
}

const SEVERITY_RANK: Record<SeverityLevel, number> = {
  Low: 1,
  Medium: 2,
  High: 3,
  Critical: 4,
};

function createMarkerIcon(severity: SeverityLevel, isSelected: boolean): L.DivIcon {
  const color = SEVERITY_META[severity]?.chartColor ?? '#0D99FF';
  const size = isSelected ? 22 : severity === 'Critical' ? 18 : 15;
  const ring = isSelected ? `box-shadow: 0 0 0 4px rgba(17,17,17,0.22);` : '';
  return L.divIcon({
    className: 'raah-marker-icon',
    html: `<div style="
      width:${size}px;
      height:${size}px;
      border-radius:9999px;
      background:${color};
      border:2px solid #FFFFFF;
      ${ring}
      display:flex;
      align-items:center;
      justify-content:center;
      box-shadow: 0 2px 6px rgba(17,17,17,0.25);
    "><span style="width:4px;height:4px;border-radius:9999px;background:#FFFFFF;"></span></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function createClusterIcon(count: number, maxSeverity: SeverityLevel): L.DivIcon {
  const color = SEVERITY_META[maxSeverity]?.chartColor ?? '#0D99FF';
  const dim = count >= 10 ? 38 : 32;
  return L.divIcon({
    className: 'raah-cluster-icon',
    html: `<div style="
      width:${dim}px;
      height:${dim}px;
      border-radius:9999px;
      background:#111111;
      border:2.5px solid ${color};
      color:#FFFFFF;
      font-family:'JetBrains Mono',monospace;
      font-size:12px;
      font-weight:700;
      display:flex;
      align-items:center;
      justify-content:center;
      box-shadow:0 4px 12px rgba(17,17,17,0.22);
    ">${count}</div>`,
    iconSize: [dim, dim],
    iconAnchor: [dim / 2, dim / 2],
  });
}

export const RoadMap: React.FC<RoadMapProps> = ({
  markers,
  selectedMarkerId,
  onSelectMarker,
  layerMode = 'markers',
  heightClassName = 'h-[420px]',
  showControls = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(5);

  const boundsLatLng = useMemo(() => {
    if (markers.length === 0) return null;
    return L.latLngBounds(markers.map((m) => [m.latitude, m.longitude] as [number, number]));
  }, [markers]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [21.1458, 79.0882],
      zoom: 5,
      minZoom: 3,
      maxZoom: 18,
      zoomControl: false,
      attributionControl: true,
    });

    // Standard OpenStreetMap tiles (no API key watermark)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    map.on('zoomend', () => {
      setZoomLevel(map.getZoom());
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  const hasFittedRef = useRef(false);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !boundsLatLng || hasFittedRef.current) return;
    hasFittedRef.current = true;
    map.fitBounds(boundsLatLng.pad(0.15), { maxZoom: 12 });
  }, [boundsLatLng]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (layerMode === 'heatmap') {
      markers.forEach((m) => {
        const color = SEVERITY_META[m.severity]?.chartColor ?? '#0D99FF';
        const weightFactor = SEVERITY_RANK[m.severity] || 1;
        L.circle([m.latitude, m.longitude], {
          radius: 18000 * weightFactor,
          color,
          weight: 1,
          opacity: 0.45,
          fillColor: color,
          fillOpacity: 0.2,
        })
          .on('click', () => onSelectMarker?.(m))
          .addTo(group);

        L.circleMarker([m.latitude, m.longitude], {
          radius: 5,
          color: '#FFFFFF',
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.95,
        })
          .bindTooltip(`${m.location_name} (${m.severity})`, { direction: 'top' })
          .on('click', () => onSelectMarker?.(m))
          .addTo(group);
      });
      return;
    }

    if (layerMode === 'clusters' && zoomLevel < 10) {
      const cellDeg = Math.max(0.12, 4.5 / Math.pow(2, zoomLevel - 4));
      const buckets = new Map<string, MapMarker[]>();
      markers.forEach((m) => {
        const gx = Math.floor(m.latitude / cellDeg);
        const gy = Math.floor(m.longitude / cellDeg);
        const key = `${gx}:${gy}`;
        const arr = buckets.get(key) || [];
        arr.push(m);
        buckets.set(key, arr);
      });

      buckets.forEach((items) => {
        if (items.length === 1) {
          const m = items[0];
          const mk = L.marker([m.latitude, m.longitude], {
            icon: createMarkerIcon(m.severity, m.id === selectedMarkerId),
          });
          mk.bindTooltip(
            `<div style="font-size:12px"><strong>${m.location_name}</strong><br/>${m.primary_category} · ${m.severity}</div>`,
            { direction: 'top' }
          );
          mk.on('click', () => onSelectMarker?.(m));
          mk.addTo(group);
        } else {
          const avgLat = items.reduce((s, x) => s + x.latitude, 0) / items.length;
          const avgLng = items.reduce((s, x) => s + x.longitude, 0) / items.length;
          let maxSev: SeverityLevel = 'Low';
          items.forEach((x) => {
            if (SEVERITY_RANK[x.severity] > SEVERITY_RANK[maxSev]) maxSev = x.severity;
          });
          const clusterMarker = L.marker([avgLat, avgLng], {
            icon: createClusterIcon(items.length, maxSev),
          });
          clusterMarker.bindTooltip(
            `${items.length} road inspections (Highest: ${maxSev}). Click to zoom in.`,
            { direction: 'top' }
          );
          clusterMarker.on('click', () => {
            const b = L.latLngBounds(items.map((i) => [i.latitude, i.longitude] as [number, number]));
            map.fitBounds(b.pad(0.35), { maxZoom: 13 });
          });
          clusterMarker.addTo(group);
        }
      });
      return;
    }

    markers.forEach((m) => {
      const mk = L.marker([m.latitude, m.longitude], {
        icon: createMarkerIcon(m.severity, m.id === selectedMarkerId),
      });
      mk.bindTooltip(
        `<div style="font-size:12px"><strong>${m.location_name}</strong><br/>${m.primary_category} · ${m.severity} (${m.total_detections} defects)</div>`,
        { direction: 'top' }
      );
      mk.on('click', () => onSelectMarker?.(m));
      mk.addTo(group);
    });
  }, [markers, selectedMarkerId, layerMode, zoomLevel, onSelectMarker]);

  useEffect(() => {
    if (!selectedMarkerId || !mapRef.current) return;
    const target = markers.find((m) => m.id === selectedMarkerId);
    if (target) {
      mapRef.current.panTo([target.latitude, target.longitude], { animate: true });
    }
  }, [selectedMarkerId, markers]);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-[#E4E4E0] bg-[#EFEFEC] ${heightClassName}`}
    >
      <div
        ref={containerRef}
        className="h-full w-full"
        role="application"
        aria-label="Interactive road infrastructure damage map"
      />

      {showControls && (
        <div className="absolute right-3 top-3 z-[400] flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Zoom in map"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E0] bg-white text-[#111111] shadow-sm hover:border-[#111111]"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Zoom out map"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E0] bg-white text-[#111111] shadow-sm hover:border-[#111111]"
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (boundsLatLng && mapRef.current) {
                mapRef.current.fitBounds(boundsLatLng.pad(0.15), { maxZoom: 12 });
              }
            }}
            aria-label="Fit all markers"
            title="Fit all markers"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E0] bg-white text-[#111111] shadow-sm hover:border-[#111111]"
          >
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Compact Legend */}
      <div className="pointer-events-none absolute bottom-7 left-3 z-[400] flex flex-wrap items-center gap-2.5 rounded-lg border border-[#E4E4E0] bg-white/95 px-3 py-1.5 text-[11px] font-medium text-[#111111] shadow-sm">
        {(['Critical', 'High', 'Medium', 'Low'] as SeverityLevel[]).map((sev) => (
          <span key={sev} className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: SEVERITY_META[sev].chartColor }}
              aria-hidden="true"
            />
            <span>{sev}</span>
          </span>
        ))}
      </div>
    </div>
  );
};
