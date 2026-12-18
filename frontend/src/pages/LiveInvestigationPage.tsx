import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Grid2x2,
  Maximize2,
  Radio,
  RefreshCw,
  ScanSearch,
  SlidersHorizontal,
  Video,
  VideoOff,
} from 'lucide-react';
import { resolveMediaUrl, uploadDetection } from '../api/client';
import { SeverityBadge } from '../components/ui/SeverityBadge';
import { useApp } from '../context/AppContext';
import type { DetectionRunResponse } from '../types/api';
import { formatPercent, SEVERITY_META } from '../utils/format';

interface CameraNode {
  id: string;
  name: string;
  corridor: string;
  city: string;
  lat: number;
  lng: number;
  streamType: 'video' | 'webcam' | 'custom';
  defaultSrc?: string;
  statusLabel: string;
}

const CAMERA_NODES: CameraNode[] = [
  {
    id: 'CAM-01',
    name: 'NH-48 Aerial & Gantry Feed',
    corridor: 'NH-48 Delhi–Gurugram Expressway',
    city: 'Gurugram',
    lat: 28.4421,
    lng: 77.0185,
    streamType: 'video',
    defaultSrc: '/videos/intro-highway.mp4',
    statusLabel: 'Live Feed Ready',
  },
  {
    id: 'CAM-02',
    name: 'Patrol Dashcam — NH-48 Sector',
    corridor: 'NH-48 Highway Survey',
    city: 'Gurugram',
    lat: 28.4595,
    lng: 77.0266,
    streamType: 'video',
    defaultSrc: '/media/samples/sample-highway-dashcam.mp4',
    statusLabel: 'Sample Dashcam Stream',
  },
  {
    id: 'CAM-03',
    name: 'Local Device Camera (USB / Webcam)',
    corridor: 'Field Inspection Unit',
    city: 'Local Device',
    lat: 28.6139,
    lng: 77.209,
    streamType: 'webcam',
    statusLabel: 'Browser Camera Hook',
  },
  {
    id: 'CAM-04',
    name: 'External YOLOv8 Stream URL',
    corridor: 'Backend YOLOv8 RTSP / HTTP Relay',
    city: 'Remote Node',
    lat: 19.1363,
    lng: 72.8559,
    streamType: 'custom',
    statusLabel: 'Awaiting YOLOv8 Backend Stream',
  },
];

export const LiveInvestigationPage: React.FC = () => {
  const { settings, backendOnline, pushToast } = useApp();

  const videoRef = useRef<HTMLVideoElement>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);

  const [selectedCam, setSelectedCam] = useState<CameraNode>(CAMERA_NODES[0]);
  const [viewLayout, setViewLayout] = useState<'single' | 'grid'>('single');
  const [customStreamUrl, setCustomStreamUrl] = useState('http://127.0.0.1:8000/api/live/stream');
  const [yoloEndpoint, setYoloEndpoint] = useState('ws://127.0.0.1:8000/ws/yolov8-live');
  const [confidenceThreshold, setConfidenceThreshold] = useState<number>(
    settings.default_confidence_threshold
  );

  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [webcamActive, setWebcamActive] = useState(false);

  const [capturing, setCapturing] = useState(false);
  const [lastInspection, setLastInspection] = useState<DetectionRunResponse | null>(null);
  const [captureHistory, setCaptureHistory] = useState<DetectionRunResponse[]>([]);

  const stopWebcam = () => {
    if (webcamStreamRef.current) {
      webcamStreamRef.current.getTracks().forEach((t) => t.stop());
      webcamStreamRef.current = null;
    }
    setWebcamActive(false);
  };

  useEffect(() => {
    return () => stopWebcam();
  }, []);

  useEffect(() => {
    setWebcamError(null);
    if (selectedCam.streamType !== 'webcam') {
      stopWebcam();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setWebcamError('Browser camera access is not available in this context.');
      return;
    }
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        webcamStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setWebcamActive(true);
      })
      .catch((err) => {
        setWebcamError(
          err instanceof Error ? err.message : 'Camera permission denied or no camera detected.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCam]);

  const handleCaptureAndInspect = async () => {
    const vid = videoRef.current;
    if (!vid || vid.readyState < 2) {
      pushToast({
        title: 'No active video frame ready',
        description: 'Select an active camera stream before capturing a frame.',
        variant: 'warning',
      });
      return;
    }
    if (!backendOnline) {
      pushToast({
        title: 'Backend unavailable',
        description: 'Start the backend server to inspect captured frames.',
        variant: 'error',
      });
      return;
    }

    setCapturing(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = vid.videoWidth || 960;
      canvas.height = vid.videoHeight || 540;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable');
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Failed to encode live camera frame.');

      const frameFile = new File([blob], `${selectedCam.id.toLowerCase()}_live_frame.png`, {
        type: 'image/png',
      });

      const res = await uploadDetection({
        file: frameFile,
        confidenceThreshold,
        locationName: selectedCam.name,
        corridor: selectedCam.corridor,
        city: selectedCam.city,
        latitude: selectedCam.lat,
        longitude: selectedCam.lng,
      });

      setLastInspection(res);
      setCaptureHistory((prev) => [res, ...prev].slice(0, 6));
      pushToast({
        title: `Live frame inspected: ${res.total_detections} defects`,
        description: `Processed in ${res.processing_ms} ms`,
        variant: res.total_detections > 0 ? 'success' : 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Frame inspection failed',
        description: err instanceof Error ? err.message : 'Unable to analyze live frame',
        variant: 'error',
      });
    } finally {
      setCapturing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E4E4E0] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-4xl font-bold tracking-tight text-[#111111]">
              Live Investigation
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#E4FF97] px-2.5 py-1 font-mono text-xs font-semibold text-[#111111]">
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              YOLOv8 Stream Ready
            </span>
          </div>
          <p className="mt-1.5 text-sm font-medium text-[#5C5F66]">
            Live road camera monitoring and frame capture for backend YOLOv8 pothole &amp; pavement
            distress investigation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Camera layout mode"
            className="inline-flex rounded-lg border border-[#E4E4E0] bg-white p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewLayout('single')}
              aria-pressed={viewLayout === 'single'}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
                viewLayout === 'single'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#5C5F66] hover:text-[#111111]'
              }`}
            >
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
              Focus View
            </button>
            <button
              type="button"
              onClick={() => setViewLayout('grid')}
              aria-pressed={viewLayout === 'grid'}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
                viewLayout === 'grid'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#5C5F66] hover:text-[#111111]'
              }`}
            >
              <Grid2x2 className="h-4 w-4" aria-hidden="true" />
              Camera Grid
            </button>
          </div>

          <button
            type="button"
            disabled={capturing || selectedCam.streamType === 'custom'}
            onClick={() => void handleCaptureAndInspect()}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#111111] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2A2A2A] disabled:opacity-45"
          >
            <ScanSearch className="h-4 w-4 text-[#E4FF97]" aria-hidden="true" />
            {capturing ? 'Inspecting Frame...' : 'Capture & Inspect Frame'}
          </button>
        </div>
      </div>

      {/* Camera Node Tabs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {CAMERA_NODES.map((cam) => {
          const active = selectedCam.id === cam.id;
          return (
            <button
              key={cam.id}
              type="button"
              onClick={() => {
                setSelectedCam(cam);
                setViewLayout('single');
              }}
              className={`rounded-xl border p-4 text-left transition-colors ${
                active
                  ? 'border-[#111111] bg-[#E4FF97]/45'
                  : 'border-[#E4E4E0] bg-white hover:border-[#111111]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#111111]">{cam.id}</span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#5C5F66]">
                  <Camera className="h-3.5 w-3.5 text-[#0D99FF]" aria-hidden="true" />
                  {cam.city}
                </span>
              </div>
              <p className="mt-1.5 truncate text-sm font-bold text-[#111111]">{cam.name}</p>
              <p className="mt-0.5 truncate text-xs text-[#5C5F66]">{cam.statusLabel}</p>
            </button>
          );
        })}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Live Camera Feed(s) */}
        <section aria-label="Live Road Camera Stream" className="space-y-4 xl:col-span-8">
          {viewLayout === 'grid' ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {CAMERA_NODES.map((cam) => (
                <div
                  key={cam.id}
                  onClick={() => {
                    setSelectedCam(cam);
                    setViewLayout('single');
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedCam(cam);
                      setViewLayout('single');
                    }
                  }}
                  className="overflow-hidden rounded-xl border border-[#E4E4E0] bg-white transition-colors hover:border-[#111111]"
                >
                  <div className="flex items-center justify-between border-b border-[#E4E4E0] px-3.5 py-2.5">
                    <span className="font-mono text-xs font-bold text-[#111111]">
                      {cam.id} · {cam.name}
                    </span>
                    <span className="rounded bg-[#FAFAF8] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#5C5F66]">
                      {cam.streamType.toUpperCase()}
                    </span>
                  </div>
                  <div className="relative aspect-video bg-[#111111]">
                    {cam.streamType === 'video' && cam.defaultSrc ? (
                      <video
                        src={
                          cam.defaultSrc.startsWith('/media/')
                            ? resolveMediaUrl(cam.defaultSrc)
                            : cam.defaultSrc
                        }
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center p-4 text-center text-white/75">
                        <Video className="h-7 w-7 text-[#E4FF97]" aria-hidden="true" />
                        <p className="mt-2 text-xs font-semibold text-white">{cam.statusLabel}</p>
                        <p className="mt-1 text-[11px] text-white/60">
                          Click to focus &amp; configure stream
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[#E4E4E0] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E0] px-5 py-3.5">
                <div>
                  <h2 className="text-xl font-bold text-[#111111]">{selectedCam.name}</h2>
                  <p className="font-mono text-xs text-[#5C5F66]">
                    {selectedCam.id} · {selectedCam.corridor} · {selectedCam.lat.toFixed(4)},{' '}
                    {selectedCam.lng.toFixed(4)}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-[#FAFAF8] px-2.5 py-1 font-mono text-xs font-semibold text-[#111111]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      selectedCam.streamType === 'video' || webcamActive
                        ? 'bg-[#0E7A4B]'
                        : 'bg-[#92580A]'
                    }`}
                    aria-hidden="true"
                  />
                  {selectedCam.streamType === 'webcam'
                    ? webcamActive
                      ? 'Camera Active'
                      : 'Waiting Camera'
                    : selectedCam.statusLabel}
                </span>
              </div>

              <div className="relative aspect-video w-full bg-[#111111]">
                {selectedCam.streamType === 'video' && selectedCam.defaultSrc && (
                  <video
                    ref={videoRef}
                    key={selectedCam.id}
                    src={
                      selectedCam.defaultSrc.startsWith('/media/')
                        ? resolveMediaUrl(selectedCam.defaultSrc)
                        : selectedCam.defaultSrc
                    }
                    autoPlay
                    loop
                    muted
                    controls
                    playsInline
                    className="h-full w-full object-cover"
                  />
                )}

                {selectedCam.streamType === 'webcam' && (
                  <>
                    <video
                      ref={videoRef}
                      autoPlay
                      muted
                      playsInline
                      className={`h-full w-full object-cover ${webcamActive ? 'block' : 'hidden'}`}
                    />
                    {!webcamActive && (
                      <div className="flex h-full flex-col items-center justify-center p-6 text-center text-white">
                        <VideoOff className="h-9 w-9 text-[#E4FF97]" aria-hidden="true" />
                        <p className="mt-3 text-sm font-semibold">
                          {webcamError || 'Waiting for browser camera permission...'}
                        </p>
                        <p className="mt-1 max-w-md text-xs text-white/70">
                          Allow camera access in Chrome or switch to CAM-01 / CAM-02 to inspect
                          highway road feeds.
                        </p>
                      </div>
                    )}
                  </>
                )}

                {selectedCam.streamType === 'custom' && (
                  <div className="flex h-full flex-col items-center justify-center p-6 text-center text-white">
                    <Radio className="h-9 w-9 text-[#E4FF97]" aria-hidden="true" />
                    <h3 className="mt-3 text-xl font-bold text-white">
                      Awaiting YOLOv8 Live Backend Stream
                    </h3>
                    <p className="mt-1.5 max-w-md text-xs text-white/75">
                      Connect your backend YOLOv8 RTSP/WebSocket stream endpoint below to render
                      continuous real-time pothole bounding boxes over live road CCTV feeds.
                    </p>
                    <p className="mt-3 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 font-mono text-xs text-[#E4FF97]">
                      Endpoint: {yoloEndpoint}
                    </p>
                  </div>
                )}

                {/* Overlay captured detections when inspected on current camera */}
                {lastInspection &&
                  lastInspection.location.location_name === selectedCam.name &&
                  lastInspection.detections.map((det) => {
                    const color = SEVERITY_META[det.severity]?.chartColor ?? '#0D99FF';
                    return (
                      <div
                        key={det.id}
                        style={{
                          left: `${det.bbox.x * 100}%`,
                          top: `${det.bbox.y * 100}%`,
                          width: `${det.bbox.width * 100}%`,
                          height: `${det.bbox.height * 100}%`,
                          borderColor: color,
                        }}
                        className="pointer-events-none absolute rounded-sm border-2"
                      >
                        <span
                          style={{ backgroundColor: color }}
                          className="absolute -top-5 left-0 whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                        >
                          {det.label} {formatPercent(det.confidence)}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Last Captured Frame Inspection Preview */}
          {lastInspection && (
            <div className="rounded-xl border border-[#E4E4E0] bg-white p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4.5 w-4.5 text-[#0E7A4B]" aria-hidden="true" />
                  <h3 className="text-lg font-bold text-[#111111]">
                    Captured Frame Analysis ({lastInspection.total_detections} defects)
                  </h3>
                  <SeverityBadge severity={lastInspection.highest_severity} />
                </div>
                <span className="font-mono text-xs text-[#5C5F66]">
                  {lastInspection.detection_id} · {lastInspection.processing_ms} ms
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <img
                  src={resolveMediaUrl(lastInspection.annotated_url)}
                  alt="Annotated captured live road frame"
                  className="h-48 w-full rounded-lg border border-[#E4E4E0] bg-[#141414] object-cover"
                />
                <div className="space-y-2 overflow-y-auto max-h-48">
                  {lastInspection.detections.length === 0 ? (
                    <p className="text-xs text-[#5C5F66]">
                      No road potholes or cracks exceeded the confidence threshold on this frame.
                    </p>
                  ) : (
                    lastInspection.detections.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[#111111]">{d.label}</span>
                          <span className="ml-2 font-mono text-[#5C5F66]">
                            {formatPercent(d.confidence)}
                          </span>
                        </div>
                        <SeverityBadge severity={d.severity} />
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right: YOLOv8 Hook Config & Capture Log */}
        <aside className="space-y-5 xl:col-span-4">
          <div className="rounded-xl border border-[#E4E4E0] bg-white p-5 space-y-4">
            <h2 className="flex items-center gap-2 text-xl font-bold text-[#111111]">
              <SlidersHorizontal className="h-4.5 w-4.5 text-[#0D99FF]" aria-hidden="true" />
              YOLOv8 Live Stream Config
            </h2>

            <div>
              <label htmlFor="yolo-ws-url" className="block text-xs font-semibold text-[#111111]">
                Backend YOLOv8 Stream Endpoint
              </label>
              <input
                id="yolo-ws-url"
                type="text"
                value={yoloEndpoint}
                onChange={(e) => setYoloEndpoint(e.target.value)}
                className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 font-mono text-xs text-[#111111]"
              />
            </div>

            <div>
              <label htmlFor="custom-cam-url" className="block text-xs font-semibold text-[#111111]">
                Camera RTSP / HTTP Relay URL
              </label>
              <input
                id="custom-cam-url"
                type="text"
                value={customStreamUrl}
                onChange={(e) => setCustomStreamUrl(e.target.value)}
                className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 font-mono text-xs text-[#111111]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="live-conf" className="text-xs font-semibold text-[#111111]">
                  Pothole Confidence Threshold
                </label>
                <span className="font-mono text-xs font-bold text-[#111111]">
                  {formatPercent(confidenceThreshold)}
                </span>
              </div>
              <input
                id="live-conf"
                type="range"
                min={0.15}
                max={0.95}
                step={0.05}
                value={confidenceThreshold}
                onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))}
                className="mt-2 w-full accent-[#111111]"
              />
            </div>

            <div className="rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-3 text-xs text-[#5C5F66]">
              <p className="font-semibold text-[#111111]">Backend Integration Status</p>
              <p className="mt-1">
                Ready for backend YOLOv8 live stream hook. Use{' '}
                <strong className="text-[#111111]">Capture &amp; Inspect Frame</strong> anytime to
                evaluate the current video frame via <code className="font-mono">/api/detect</code>.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#E4E4E0] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#111111]">Captured Frame Log</h2>
              <RefreshCw className="h-4 w-4 text-[#5C5F66]" aria-hidden="true" />
            </div>
            {captureHistory.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#D6D6D0] bg-[#FAFAF8] py-6 text-center text-xs text-[#5C5F66]">
                No frames captured yet in this session.
              </p>
            ) : (
              <div className="space-y-2.5">
                {captureHistory.map((item) => (
                  <button
                    key={item.detection_id}
                    type="button"
                    onClick={() => setLastInspection(item)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] p-2.5 text-left hover:border-[#111111]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-bold text-[#111111]">
                        {item.detection_id}
                      </p>
                      <p className="truncate text-xs text-[#5C5F66]">
                        {item.location.location_name} · {item.total_detections} defects
                      </p>
                    </div>
                    <SeverityBadge severity={item.highest_severity} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
