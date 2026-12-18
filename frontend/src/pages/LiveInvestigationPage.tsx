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
import { apiClient, getStoredApiBaseUrl, resolveMediaUrl, uploadDetection } from '../api/client';
import { SeverityBadge } from '../components/ui/SeverityBadge';
import { useApp } from '../context/AppContext';
import type { DetectionRunResponse, InspectionRecord } from '../types/api';
import { formatPercent, SEVERITY_META } from '../utils/format';

interface CameraNode {
  id: string;
  name: string;
  corridor: string;
  city: string;
  lat: number;
  lng: number;
  streamType: 'sample' | 'webcam' | 'custom';
  sampleUrl?: string;
  statusLabel: string;
}

const CAMERA_NODES: CameraNode[] = [
  {
    id: 'CAM-01',
    name: 'Mumbai Highway Traffic (Live Loop)',
    corridor: 'Mumbai Eastern / Western Highway Corridor',
    city: 'Mumbai',
    lat: 19.076,
    lng: 72.8777,
    streamType: 'sample',
    sampleUrl: '/videos/cam-03-mumbai-aerial.mp4',
    statusLabel: 'Pexels Live Loop · YOLO11n Ready',
  },
  {
    id: 'CAM-02',
    name: 'Pothole Patrol — Live YOLO Feed',
    corridor: 'NH-48 Rural / Arterial Stretch',
    city: 'Live AI Feed',
    lat: 28.4595,
    lng: 77.0266,
    streamType: 'sample',
    sampleUrl: '/videos/cam-02-pothole-yolo.mp4',
    statusLabel: 'YOLO11n Pothole Loop · Live Feed',
  },
  {
    id: 'CAM-03',
    name: 'Patrol Feed — Western Express Hwy',
    corridor: 'Western Express Highway (WEH)',
    city: 'Mumbai',
    lat: 19.1363,
    lng: 72.8559,
    streamType: 'sample',
    sampleUrl: '/videos/cam-mumbai-street-16x9.mp4',
    statusLabel: 'Traffic Flow Loop · YOLO11n Ready',
  },
  {
    id: 'CAM-04',
    name: 'Flyover Underpass — Vijay Nagar Corridor',
    corridor: 'Indian Urban Flyover & Underpass',
    city: 'India · Flyover',
    lat: 22.7533,
    lng: 75.8937,
    streamType: 'sample',
    sampleUrl: '/videos/cam-05-india-drone.mp4',
    statusLabel: 'Underpass Edge Feed · YOLO11n Ready',
  },
  {
    id: 'CAM-05',
    name: 'Highway Traffic 4K Drone Overview',
    corridor: 'Multi-Lane Divided Highway Corridor',
    city: 'Aerial · 16:9',
    lat: 28.4421,
    lng: 77.0185,
    streamType: 'sample',
    sampleUrl: '/videos/cam-aerial-highway-4k.mp4',
    statusLabel: '16:9 Aerial Overview · YOLO11n Ready',
  },
];

export const LiveInvestigationPage: React.FC = () => {
  const { settings, backendOnline, aiStatus, refreshNotifications, pushToast } = useApp();

  const videoRef = useRef<HTMLVideoElement>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);

  const [selectedCam, setSelectedCam] = useState<CameraNode>(CAMERA_NODES[0]);
  const [viewLayout, setViewLayout] = useState<'single' | 'grid'>('single');
  const [customStreamUrl, setCustomStreamUrl] = useState(
    `${getStoredApiBaseUrl() || 'http://127.0.0.1:8000'}/api/detect/image`
  );
  const [yoloEndpoint, setYoloEndpoint] = useState(
    `${getStoredApiBaseUrl() || 'http://127.0.0.1:8000'}/api/ai/status`
  );
  const [confidenceThreshold, setConfidenceThreshold] = useState<number>(
    settings.default_confidence_threshold
  );

  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [webcamActive, setWebcamActive] = useState(false);
  const [webcamRetry, setWebcamRetry] = useState(0);

  const [capturing, setCapturing] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);
  const [savedRecord, setSavedRecord] = useState<InspectionRecord | null>(null);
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
    if (selectedCam.streamType === 'sample') {
      stopWebcam();
      setWebcamActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      return;
    }
    if (selectedCam.streamType !== 'webcam') {
      stopWebcam();
      return;
    }
    // Always reset before starting webcam so stale `true` from sample feeds never shows a black box
    stopWebcam();
    if (viewLayout === 'grid') {
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setWebcamError('Browser camera access is not available in this context (requires localhost or HTTPS).');
      return;
    }
    let cancelled = false;
    const startStream = async () => {
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' },
            audio: false,
          });
        } catch {
          // Fallback for Windows laptops / USB webcams that reject facingMode constraints
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        webcamStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setWebcamActive(true);
      } catch (err) {
        if (cancelled) return;
        setWebcamActive(false);
        setWebcamError(
          err instanceof Error
            ? err.message
            : 'Camera permission denied or no USB / webcam device detected.'
        );
      }
    };
    void startStream();

    return () => {
      cancelled = true;
    };
  }, [selectedCam, viewLayout, webcamRetry]);

  const handleCaptureAndInspect = async () => {
    const vid = videoRef.current;
    if (!vid || !webcamActive || vid.readyState < 2) {
      pushToast({
        title: 'No active camera stream',
        description: 'Connect a live camera or YOLOv8 stream before capturing a frame.',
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
      setSavedRecord(null);
      setCaptureHistory((prev) => [res, ...prev].slice(0, 6));
      pushToast({
        title: `Live frame inspected: ${res.total_detections} defects`,
        description: `Processed in ${res.processing_ms} ms (${res.device?.toUpperCase() || 'YOLO11n'})`,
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

  const handleSaveCapturedFrame = async () => {
    if (!lastInspection || savingRecord) return;
    setSavingRecord(true);
    try {
      const saved = await apiClient.saveInspection({
        ...lastInspection,
        notes: `Live Investigation capture (${lastInspection.filename}) via ${aiStatus?.model_name || 'YOLO11n'}.`,
      });
      setSavedRecord(saved);
      await refreshNotifications();
      pushToast({
        title: `Saved live inspection ${saved.id}`,
        description: 'Added to Dashboard, Map, and Reports.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Failed to save capture',
        description: err instanceof Error ? err.message : 'Backend error',
        variant: 'error',
      });
    } finally {
      setSavingRecord(false);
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
              {aiStatus?.available
                ? `${aiStatus.architecture} (${aiStatus.device.toUpperCase()}) Ready`
                : 'YOLO11n Frame Inspector'}
            </span>
          </div>
          <p className="mt-1.5 text-sm font-medium text-[#5C5F66]">
            Live road camera monitoring and frame capture powered by pre-trained{' '}
            {aiStatus?.model_name || 'Solenvo/yolo11n-rdd2022'} for pothole &amp; crack inspection.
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
            disabled={capturing || !webcamActive}
            onClick={() => void handleCaptureAndInspect()}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#111111] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2A2A2A] disabled:opacity-45"
          >
            <ScanSearch className="h-4 w-4 text-[#E4FF97]" aria-hidden="true" />
            {capturing ? 'Inspecting Frame...' : 'Capture & Inspect Frame'}
          </button>
        </div>
      </div>

      {/* Camera Node Tabs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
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
                      {cam.streamType === 'sample'
                        ? 'LIVE FEED'
                        : cam.streamType === 'webcam'
                          ? 'LOCAL CAM'
                          : 'REMOTE STREAM'}
                    </span>
                  </div>
                  <div className="relative aspect-video overflow-hidden bg-[#111111]">
                    {cam.streamType === 'sample' && cam.sampleUrl ? (
                      <video
                        src={resolveMediaUrl(cam.sampleUrl)}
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
                          Click to focus &amp; connect live feed
                        </p>
                      </div>
                    )}
                    <span className="absolute bottom-2 left-2 rounded bg-black/65 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#E4FF97]">
                      {cam.streamType === 'sample' ? 'LIVE LOOP' : 'CLICK TO ENABLE'}
                    </span>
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
                      webcamActive ? 'bg-[#0E7A4B]' : 'bg-[#92580A]'
                    }`}
                    aria-hidden="true"
                  />
                  {selectedCam.streamType === 'sample'
                    ? 'Dashcam Feed Active'
                    : selectedCam.streamType === 'webcam'
                      ? webcamActive
                        ? 'Camera Active'
                        : 'Waiting Camera'
                      : selectedCam.statusLabel}
                </span>
              </div>

              <div className="relative aspect-video w-full bg-[#111111]">
                {selectedCam.streamType === 'sample' && selectedCam.sampleUrl && (
                  <video
                    key={selectedCam.sampleUrl}
                    ref={videoRef}
                    src={resolveMediaUrl(selectedCam.sampleUrl)}
                    crossOrigin="anonymous"
                    autoPlay
                    loop
                    muted
                    playsInline
                    controls
                    onCanPlay={() => setWebcamActive(true)}
                    className="h-full w-full object-cover"
                  />
                )}

                {selectedCam.streamType === 'webcam' && (
                  <>
                    <video
                      key="local-webcam-video"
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
                          Allow camera access in Chrome for live local pothole frame capture, or
                          connect a USB webcam and click Retry.
                        </p>
                        <button
                          type="button"
                          onClick={() => setWebcamRetry((n) => n + 1)}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#E4FF97] px-3.5 py-2 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#D8F97B]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Retry Camera
                        </button>
                      </div>
                    )}
                  </>
                )}

                {selectedCam.streamType === 'custom' && (
                  <div className="flex h-full flex-col items-center justify-center p-6 text-center text-white">
                    <Radio className="h-9 w-9 text-[#E4FF97]" aria-hidden="true" />
                    <h3 className="mt-3 text-xl font-bold text-white">
                      Awaiting Remote Road Camera Stream
                    </h3>
                    <p className="mt-1.5 max-w-md text-xs text-white/75">
                      Select CAM-01 (NH-48 Highway Dashcam Feed) or CAM-02 (Webcam) to inspect live
                      frames directly with YOLO11n ({aiStatus?.device.toUpperCase() || 'GPU'}), or
                      attach a remote camera URL.
                    </p>
                    <p className="mt-3 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 font-mono text-xs text-[#E4FF97]">
                      Detection API: {customStreamUrl}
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
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-[#5C5F66]">
                    {lastInspection.detection_id} · {lastInspection.processing_ms} ms
                  </span>
                  <button
                    type="button"
                    disabled={Boolean(savedRecord) || savingRecord}
                    onClick={() => void handleSaveCapturedFrame()}
                    className="rounded-lg bg-[#E4FF97] px-2.5 py-1 text-xs font-semibold text-[#111111] hover:bg-[#D8F97B] disabled:opacity-55"
                  >
                    {savedRecord ? `Saved (${savedRecord.id})` : savingRecord ? 'Saving...' : 'Save Inspection'}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <img
                  src={resolveMediaUrl(lastInspection.annotated_url)}
                  alt="Annotated captured live road frame"
                  className="h-48 w-full rounded-lg border border-[#E4E4E0] bg-[#141414] object-cover"
                />
                <div className="max-h-48 space-y-2 overflow-y-auto">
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
          <div className="space-y-4 rounded-xl border border-[#E4E4E0] bg-white p-5">
            <h2 className="flex items-center gap-2 text-xl font-bold text-[#111111]">
              <SlidersHorizontal className="h-4.5 w-4.5 text-[#0D99FF]" aria-hidden="true" />
              YOLO11n Inference Config
            </h2>

            <div>
              <label htmlFor="yolo-ws-url" className="block text-xs font-semibold text-[#111111]">
                AI Status Endpoint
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
                Live Frame Detection Endpoint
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
                {aiStatus?.available ? (
                  <>
                    Connected to <code className="font-mono">{aiStatus.model_name}</code> on{' '}
                    <span className="font-semibold text-[#0E7A4B]">
                      {aiStatus.gpu_name || aiStatus.device.toUpperCase()}
                    </span>
                    . Click <span className="font-semibold text-[#111111]">Capture &amp; Inspect Frame</span>{' '}
                    to run real YOLO11n inference via <code className="font-mono">/api/detect/image</code>.
                  </>
                ) : (
                  'Backend AI model unavailable. Verify FastAPI and model weights before capturing frames.'
                )}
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
