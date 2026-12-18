import React, { useMemo, useState } from 'react';
import {
  Compass,
  ExternalLink,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { SeverityBadge } from '../components/ui/SeverityBadge';
import { useApp } from '../context/AppContext';
import type { SeverityLevel } from '../types/api';

interface StreetViewCorridor {
  id: string;
  name: string;
  corridor: string;
  city: string;
  lat: number;
  lng: number;
  defaultHeading: number;
  defaultPitch: number;
}

interface StreetObservation {
  id: string;
  location: string;
  lat: number;
  lng: number;
  heading: number;
  category: string;
  severity: SeverityLevel;
  notes: string;
  createdAt: string;
}

const CORRIDOR_PRESETS: StreetViewCorridor[] = [
  {
    id: 'SV-NH48',
    name: 'NH-48 Hero Honda Chowk',
    corridor: 'NH-48 Delhi–Gurugram Expressway',
    city: 'Gurugram',
    lat: 28.4421,
    lng: 77.0185,
    defaultHeading: 35,
    defaultPitch: -8,
  },
  {
    id: 'SV-WEH',
    name: 'Western Express Hwy Jogeshwari',
    corridor: 'Western Express Highway (WEH)',
    city: 'Mumbai',
    lat: 19.1363,
    lng: 72.8559,
    defaultHeading: 175,
    defaultPitch: -10,
  },
  {
    id: 'SV-ORR',
    name: 'Outer Ring Road Marathahalli',
    corridor: 'Bengaluru Outer Ring Road',
    city: 'Bengaluru',
    lat: 12.9569,
    lng: 77.7011,
    defaultHeading: 90,
    defaultPitch: -9,
  },
  {
    id: 'SV-DEL',
    name: 'Delhi Ring Road Ashram',
    corridor: 'Mahatma Gandhi Marg (Ring Road)',
    city: 'New Delhi',
    lat: 28.5714,
    lng: 77.2591,
    defaultHeading: 260,
    defaultPitch: -8,
  },
  {
    id: 'SV-HYD',
    name: 'Hyderabad ORR Gachibowli',
    corridor: 'Nehru Outer Ring Road',
    city: 'Hyderabad',
    lat: 17.4401,
    lng: 78.3489,
    defaultHeading: 15,
    defaultPitch: -10,
  },
  {
    id: 'SV-OMR',
    name: 'OMR Sholinganallur IT Corridor',
    corridor: 'Old Mahabalipuram Road (SH-49A)',
    city: 'Chennai',
    lat: 12.901,
    lng: 80.2279,
    defaultHeading: 185,
    defaultPitch: -8,
  },
];

const DEFECT_TYPES = [
  'Pothole',
  'Alligator Crack',
  'Longitudinal Fracture',
  'Transverse Crack',
  'Edge Break',
  'Surface Ravelling',
  'Manhole Subsidence',
];

export const Panorama360Page: React.FC = () => {
  const { pushToast } = useApp();

  const [selectedCorridor, setSelectedCorridor] = useState<StreetViewCorridor>(CORRIDOR_PRESETS[0]);
  const [lat, setLat] = useState<number>(CORRIDOR_PRESETS[0].lat);
  const [lng, setLng] = useState<number>(CORRIDOR_PRESETS[0].lng);
  const [heading, setHeading] = useState<number>(CORRIDOR_PRESETS[0].defaultHeading);
  const [pitch, setPitch] = useState<number>(CORRIDOR_PRESETS[0].defaultPitch);

  const [latInput, setLatInput] = useState<string>(String(CORRIDOR_PRESETS[0].lat));
  const [lngInput, setLngInput] = useState<string>(String(CORRIDOR_PRESETS[0].lng));

  // Road condition observation log for notes while panning Google Street View
  const [obsCategory, setObsCategory] = useState<string>('Pothole');
  const [obsSeverity, setObsSeverity] = useState<SeverityLevel>('High');
  const [obsNotes, setObsNotes] = useState<string>('');
  const [observations, setObservations] = useState<StreetObservation[]>([
    {
      id: 'OBS-01',
      location: 'NH-48 Hero Honda Chowk',
      lat: 28.4421,
      lng: 77.0185,
      heading: 35,
      category: 'Longitudinal Fracture',
      severity: 'Medium',
      notes: 'Visible longitudinal seam fracture along slow lane shoulder.',
      createdAt: 'Initial Baseline',
    },
  ]);

  const streetViewEmbedUrl = useMemo(() => {
    // cbp=11,<heading>,<tilt>,<zoom>,<pitch> — Google Street View interactive 360 embed
    return `https://maps.google.com/maps?q=&layer=c&cbll=${lat},${lng}&cbp=11,${heading},0,0,${pitch}&output=svembed`;
  }, [lat, lng, heading, pitch]);

  const externalStreetViewUrl = useMemo(() => {
    return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}&heading=${heading}&pitch=${pitch}`;
  }, [lat, lng, heading, pitch]);

  const handleSelectCorridor = (corridor: StreetViewCorridor) => {
    setSelectedCorridor(corridor);
    setLat(corridor.lat);
    setLng(corridor.lng);
    setLatInput(String(corridor.lat));
    setLngInput(String(corridor.lng));
    setHeading(corridor.defaultHeading);
    setPitch(corridor.defaultPitch);
  };

  const handleApplyCoords = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedLat = parseFloat(latInput);
    const parsedLng = parseFloat(lngInput);
    if (
      Number.isNaN(parsedLat) ||
      Number.isNaN(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      pushToast({
        title: 'Invalid coordinates',
        description: 'Enter valid latitude (-90..90) and longitude (-180..180).',
        variant: 'error',
      });
      return;
    }
    setLat(Number(parsedLat.toFixed(5)));
    setLng(Number(parsedLng.toFixed(5)));
    pushToast({
      title: 'Street View relocated',
      description: `Centered 360° camera at ${parsedLat.toFixed(4)}, ${parsedLng.toFixed(4)}`,
      variant: 'info',
    });
  };

  const handleLogObservation = (e: React.FormEvent) => {
    e.preventDefault();
    const next: StreetObservation = {
      id: `OBS-${String(observations.length + 1).padStart(2, '0')}`,
      location: selectedCorridor.name,
      lat,
      lng,
      heading,
      category: obsCategory,
      severity: obsSeverity,
      notes:
        obsNotes.trim() ||
        `${obsCategory} observed at ${heading}° camera heading (${lat.toFixed(4)}, ${lng.toFixed(
          4
        )}).`,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setObservations((prev) => [next, ...prev]);
    setObsNotes('');
    pushToast({ title: `Logged ${next.id} (${obsCategory})`, variant: 'success' });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E4E4E0] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-4xl font-bold tracking-tight text-[#111111]">360° Road View</h1>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#E4FF97] px-2.5 py-1 font-mono text-xs font-semibold text-[#111111]">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Google Maps Street View · {heading}° Heading
            </span>
          </div>
          <p className="mt-1.5 text-sm font-medium text-[#5C5F66]">
            Interactive 360° Google Maps Street View camera to inspect real-world road conditions,
            potholes, and pavement fractures across highway corridors.
          </p>
        </div>

        <a
          href={externalStreetViewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-[#111111] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2A2A2A]"
        >
          <span>Open Full Google Street View</span>
          <ExternalLink className="h-4 w-4 text-[#E4FF97]" aria-hidden="true" />
        </a>
      </div>

      {/* Corridor Preset Strip */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E4E4E0] bg-white p-4">
        <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-[#5C5F66]">
          Corridors:
        </span>
        {CORRIDOR_PRESETS.map((c) => {
          const active = selectedCorridor.id === c.id && lat === c.lat && lng === c.lng;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => handleSelectCorridor(c)}
              className={`rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors ${
                active
                  ? 'border-[#111111] bg-[#E4FF97] text-[#111111]'
                  : 'border-[#E4E4E0] bg-[#FAFAF8] text-[#5C5F66] hover:text-[#111111]'
              }`}
            >
              {c.name}
            </button>
          );
        })}
      </div>

      {/* Main Street View Viewport + Observation Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Google Maps 360° Street View Iframe */}
        <section aria-label="Google Maps 360 Street View Camera" className="space-y-4 xl:col-span-8">
          <div className="overflow-hidden rounded-xl border border-[#E4E4E0] bg-white">
            {/* Camera Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E0] px-4 py-3">
              <form onSubmit={handleApplyCoords} className="flex flex-wrap items-center gap-2">
                <label htmlFor="sv-lat" className="sr-only">
                  Latitude
                </label>
                <input
                  id="sv-lat"
                  type="text"
                  value={latInput}
                  onChange={(e) => setLatInput(e.target.value)}
                  placeholder="Latitude"
                  className="h-8 w-28 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-2.5 font-mono text-xs text-[#111111]"
                />
                <label htmlFor="sv-lng" className="sr-only">
                  Longitude
                </label>
                <input
                  id="sv-lng"
                  type="text"
                  value={lngInput}
                  onChange={(e) => setLngInput(e.target.value)}
                  placeholder="Longitude"
                  className="h-8 w-28 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-2.5 font-mono text-xs text-[#111111]"
                />
                <button
                  type="submit"
                  className="h-8 rounded-lg bg-[#111111] px-3 text-xs font-semibold text-white hover:bg-[#2A2A2A]"
                >
                  Jump to Coords
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2">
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
                      onClick={() => setHeading(dir.deg)}
                      className={`rounded-md px-2.5 py-1 font-mono text-xs font-bold transition-colors ${
                        heading === dir.deg
                          ? 'bg-[#111111] text-white'
                          : 'text-[#111111] hover:bg-[#E4FF97]'
                      }`}
                    >
                      {dir.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setPitch((p) => (p === -15 ? -5 : -15))}
                  title="Tilt camera down toward road pavement"
                  className="rounded-lg border border-[#E4E4E0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111111] hover:border-[#111111]"
                >
                  {pitch <= -12 ? 'Pavement Tilt (-15°)' : 'Horizon View (-5°)'}
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectCorridor(selectedCorridor)}
                  aria-label="Reset camera view"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E0] bg-white text-[#0D99FF] hover:border-[#111111]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Interactive Google Street View 360° Frame */}
            <div className="relative h-[500px] w-full bg-[#EFEFEC]">
              <iframe
                key={streetViewEmbedUrl}
                title={`Google Maps 360 Street View at ${selectedCorridor.name}`}
                src={streetViewEmbedUrl}
                className="h-full w-full border-0"
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>

            {/* Footer Info Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E0] bg-[#FAFAF8] px-4 py-2.5 font-mono text-xs text-[#5C5F66]">
              <span className="flex items-center gap-1.5 text-[#111111]">
                <MapPin className="h-3.5 w-3.5 text-[#0D99FF]" aria-hidden="true" />
                {selectedCorridor.corridor} · {lat.toFixed(4)}, {lng.toFixed(4)}
              </span>
              <span>Drag inside the view to rotate 360° or click road arrows to move along corridor</span>
            </div>
          </div>
        </section>

        {/* Right: Road Pothole & Fracture Observation Logger */}
        <aside className="space-y-5 xl:col-span-4">
          <form
            onSubmit={handleLogObservation}
            className="space-y-3.5 rounded-xl border border-[#E4E4E0] bg-white p-5"
          >
            <h2 className="text-xl font-bold text-[#111111]">Log Road Condition Defect</h2>
            <p className="text-xs text-[#5C5F66]">
              Spot a pothole, fracture, or shoulder failure in the 360° Street View camera and
              record it with the current camera heading.
            </p>

            <div>
              <label htmlFor="obs-cat" className="block text-xs font-semibold text-[#111111]">
                Defect Category
              </label>
              <select
                id="obs-cat"
                value={obsCategory}
                onChange={(e) => setObsCategory(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 text-xs text-[#111111]"
              >
                {DEFECT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="obs-sev" className="block text-xs font-semibold text-[#111111]">
                Severity Assessment
              </label>
              <select
                id="obs-sev"
                value={obsSeverity}
                onChange={(e) => setObsSeverity(e.target.value as SeverityLevel)}
                className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 text-xs text-[#111111]"
              >
                {(['Low', 'Medium', 'High', 'Critical'] as SeverityLevel[]).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="obs-notes" className="block text-xs font-semibold text-[#111111]">
                Observation Notes
              </label>
              <textarea
                id="obs-notes"
                rows={2}
                value={obsNotes}
                onChange={(e) => setObsNotes(e.target.value)}
                placeholder="Describe lane position, fracture length, or water pooling..."
                className="mt-1 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-2.5 text-xs text-[#111111]"
              />
            </div>

            <button
              type="submit"
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#111111] text-sm font-semibold text-white hover:bg-[#2A2A2A]"
            >
              <Plus className="h-4 w-4 text-[#E4FF97]" aria-hidden="true" />
              Record Defect @ {heading}°
            </button>
          </form>

          {/* Logged Observations List */}
          <div className="rounded-xl border border-[#E4E4E0] bg-white p-5">
            <h2 className="text-xl font-bold text-[#111111]">
              360° Observations ({observations.length})
            </h2>
            <div className="mt-3 max-h-64 space-y-2.5 overflow-y-auto">
              {observations.map((obs) => (
                <div
                  key={obs.id}
                  className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#111111]">
                      {obs.id} · {obs.category}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <SeverityBadge severity={obs.severity} />
                      <button
                        type="button"
                        aria-label={`Remove observation ${obs.id}`}
                        onClick={() =>
                          setObservations((prev) => prev.filter((x) => x.id !== obs.id))
                        }
                        className="rounded p-0.5 text-[#5C5F66] hover:text-[#C01F32]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[#5C5F66]">{obs.notes}</p>
                  <p className="mt-1 font-mono text-[10px] text-[#5C5F66]">
                    {obs.location} · {obs.heading}° · {obs.createdAt}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
