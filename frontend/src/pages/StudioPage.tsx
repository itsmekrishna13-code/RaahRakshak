import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  CheckCircle2,
  Columns2,
  Download,
  Eye,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  MapPin,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  ScanSearch,
  SlidersHorizontal,
  SplitSquareHorizontal,
  Trash2,
  UploadCloud,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { apiClient, ApiError, resolveMediaUrl, uploadDetection } from '../api/client';
import { SeverityBadge } from '../components/ui/SeverityBadge';
import { ApiUnavailableState, ErrorBanner } from '../components/ui/StateViews';
import { useApp } from '../context/AppContext';
import type {
  CorridorPreset,
  DetectionRunResponse,
  InspectionRecord,
  SampleMediaItem,
  VideoFrameResult,
} from '../types/api';
import { formatBytes, formatPercent, SEVERITY_META } from '../utils/format';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-msvideo',
  'video/x-matroska',
]);
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.mp4', '.webm', '.mov', '.avi', '.mkv'];

type CompareMode = 'annotated' | 'original' | 'side-by-side' | 'split';

export const StudioPage: React.FC = () => {
  const { backendOnline, health, aiStatus, settings, refreshHealth, refreshNotifications, pushToast } =
    useApp();
  const navigate = useNavigate();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<'image' | 'video' | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [confidenceThreshold, setConfidenceThreshold] = useState<number>(
    settings.default_confidence_threshold
  );
  const [corridors, setCorridors] = useState<CorridorPreset[]>([]);
  const [samples, setSamples] = useState<SampleMediaItem[]>([]);
  const [loadingSample, setLoadingSample] = useState<string | null>(null);

  const [locationName, setLocationName] = useState('NH-48 Hero Honda Chowk Flyover');
  const [corridor, setCorridor] = useState('NH-48 Delhi–Gurugram Expressway');
  const [city, setCity] = useState('Gurugram');
  const [latitude, setLatitude] = useState(28.4421);
  const [longitude, setLongitude] = useState(77.0185);

  const [isDetecting, setIsDetecting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingStage, setProcessingStage] = useState<string>('');
  const [apiError, setApiError] = useState<string | null>(null);
  const [apiDown, setApiDown] = useState(false);

  const [result, setResult] = useState<DetectionRunResponse | null>(null);
  const [savedRecord, setSavedRecord] = useState<InspectionRecord | null>(null);
  const [savingInspection, setSavingInspection] = useState(false);

  const [compareMode, setCompareMode] = useState<CompareMode>('annotated');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [showOverlayBoxes, setShowOverlayBoxes] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1);
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(null);

  const [selectedFrame, setSelectedFrame] = useState<VideoFrameResult | null>(null);
  const [videoCurrentSec, setVideoCurrentSec] = useState<number>(0);
  const [videoPlaybackMode, setVideoPlaybackMode] = useState<'original' | 'annotated'>('annotated');

  useEffect(() => {
    setConfidenceThreshold(settings.default_confidence_threshold);
  }, [settings.default_confidence_threshold]);

  useEffect(() => {
    const controller = new AbortController();
    apiClient
      .getSamples(controller.signal)
      .then((res) => {
        setSamples(res.samples);
        setCorridors(res.corridors);
      })
      .catch(() => {
        // handled via health state
      });
    return () => controller.abort();
  }, [backendOnline]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const maxImageMb = health?.model.max_image_mb ?? 25;
  const maxVideoMb = health?.model.max_video_mb ?? 100;
  const supportsVideo = health?.model.supports_video ?? true;
  const supportsThreshold = health?.model.supports_confidence_threshold ?? true;

  const validateAndSelectFile = useCallback(
    (candidate: File) => {
      setValidationError(null);
      setApiError(null);
      setApiDown(false);

      const lowerName = candidate.name.toLowerCase();
      const extValid = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
      const isImage =
        ALLOWED_IMAGE_TYPES.has(candidate.type) ||
        ['.jpg', '.jpeg', '.png', '.webp'].some((e) => lowerName.endsWith(e));
      const isVideo =
        ALLOWED_VIDEO_TYPES.has(candidate.type) ||
        ['.mp4', '.webm', '.mov', '.avi', '.mkv'].some((e) => lowerName.endsWith(e));

      if (!extValid || (!isImage && !isVideo)) {
        setValidationError(
          `Unsupported file "${candidate.name}". Upload JPG, PNG, WebP images or MP4, WebM, MOV, AVI, MKV videos.`
        );
        return;
      }

      if (isVideo && !supportsVideo) {
        setValidationError('Connected inference backend currently supports image uploads only.');
        return;
      }

      const maxBytes = (isImage ? maxImageMb : maxVideoMb) * 1024 * 1024;
      if (candidate.size > maxBytes) {
        setValidationError(
          `File size (${formatBytes(candidate.size)}) exceeds the ${isImage ? maxImageMb : maxVideoMb} MB limit.`
        );
        return;
      }

      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const nextPreview = URL.createObjectURL(candidate);
      setFile(candidate);
      setPreviewUrl(nextPreview);
      setMediaKind(isImage ? 'image' : 'video');
      setResult(null);
      setSavedRecord(null);
      setSelectedDetectionId(null);
      setSelectedFrame(null);
      setZoom(1);
    },
    [maxImageMb, maxVideoMb, previewUrl, supportsVideo]
  );

  const clearFile = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setMediaKind(null);
    setResult(null);
    setSavedRecord(null);
    setValidationError(null);
    setApiError(null);
    setSelectedDetectionId(null);
    setSelectedFrame(null);
    setZoom(1);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleLoadSample = async (sample: SampleMediaItem) => {
    setLoadingSample(sample.filename);
    setValidationError(null);
    setApiError(null);
    try {
      const resp = await fetch(resolveMediaUrl(sample.url));
      if (!resp.ok) throw new Error(`Unable to fetch sample (${resp.status})`);
      const blob = await resp.blob();
      const mime =
        sample.media_type === 'video'
          ? sample.filename.endsWith('.webm')
            ? 'video/webm'
            : 'video/mp4'
          : sample.filename.endsWith('.jpg') || sample.filename.endsWith('.jpeg')
            ? 'image/jpeg'
            : 'image/png';
      const sampleFile = new File([blob], sample.filename, { type: mime });
      validateAndSelectFile(sampleFile);
      pushToast({ title: `Loaded sample: ${sample.title}`, variant: 'info' });
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to load sample media.');
    } finally {
      setLoadingSample(null);
    }
  };

  const handleCorridorChange = (name: string) => {
    const match = corridors.find((c) => c.location_name === name);
    if (match) {
      setLocationName(match.location_name);
      setCorridor(match.corridor);
      setCity(match.city);
      setLatitude(match.lat);
      setLongitude(match.lng);
    }
  };

  const handleRunDetection = async () => {
    if (!file) return;
    setApiError(null);
    setApiDown(false);
    setIsDetecting(true);
    setUploadProgress(0);
    setProcessingStage('Uploading road survey media...');
    setSavedRecord(null);
    setSelectedDetectionId(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await uploadDetection({
        file,
        confidenceThreshold,
        locationName,
        corridor,
        city,
        latitude,
        longitude,
        signal: controller.signal,
        onUploadProgress: (pct) => {
          setUploadProgress(pct);
          if (pct >= 100) {
            setProcessingStage(
              mediaKind === 'video'
                ? 'Extracting frames & running road-damage inference...'
                : 'Running road-damage object detection...'
            );
          }
        },
      });

      setResult(res);
      if (res.frames && res.frames.length > 0) {
        setSelectedFrame(res.frames[0]);
      }
      if (res.annotated_video_url) {
        setVideoPlaybackMode('annotated');
      } else {
        setVideoPlaybackMode('original');
      }

      pushToast({
        title: `Detection complete: ${res.total_detections} defect${res.total_detections === 1 ? '' : 's'} found`,
        description: `Processed in ${res.processing_ms} ms`,
        variant: res.total_detections > 0 ? 'success' : 'info',
      });

      if (settings.auto_save_inspections) {
        await handleSaveInspection(res);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        pushToast({ title: 'Detection cancelled', variant: 'warning' });
        return;
      }
      if (err instanceof ApiError && err.isNetworkError) {
        setApiDown(true);
      }
      setApiError(err instanceof Error ? err.message : 'Inference failed unexpectedly.');
    } finally {
      setIsDetecting(false);
      abortRef.current = null;
    }
  };

  const handleSaveInspection = async (runData?: DetectionRunResponse): Promise<InspectionRecord | null> => {
    const target = runData ?? result;
    if (!target || savingInspection) return savedRecord;
    setSavingInspection(true);
    try {
      const saved = await apiClient.saveInspection({
        ...target,
        notes: `AI Detection Studio run (${target.filename}) at confidence >= ${formatPercent(
          target.confidence_threshold
        )}.`,
      });
      setSavedRecord(saved);
      await refreshNotifications();
      pushToast({
        title: `Inspection ${saved.id} saved`,
        description: 'Added to Dashboard, Map, Analytics, and Reports.',
        variant: 'success',
      });
      return saved;
    } catch (err) {
      pushToast({
        title: 'Failed to save inspection',
        description: err instanceof Error ? err.message : 'Backend error',
        variant: 'error',
      });
      return null;
    } finally {
      setSavingInspection(false);
    }
  };

  const handleDownloadAnnotated = async () => {
    const mediaTarget = result?.annotated_video_url || result?.annotated_url;
    if (!result || !mediaTarget) return;
    try {
      const url = resolveMediaUrl(mediaTarget);
      const resp = await fetch(url);
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objUrl;
      link.download = result.annotated_video_url
        ? `${result.detection_id}_annotated.mp4`
        : `${result.detection_id}_annotated.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objUrl);
    } catch {
      pushToast({ title: 'Unable to download annotated media', variant: 'error' });
    }
  };

  const handleGenerateReport = async () => {
    const rec = savedRecord ?? (await handleSaveInspection());
    if (rec) {
      navigate(`/reports?highlight=${encodeURIComponent(rec.id)}`);
    }
  };

  const liveFrameDetections = useMemo(() => {
    if (!result || result.media_type !== 'video') return [];
    const windowSec = 0.25;
    const atTime = (result.detections || []).filter(
      (d) =>
        typeof d.timestamp_sec === 'number' &&
        Math.abs(d.timestamp_sec - videoCurrentSec) <= windowSec
    );
    if (atTime.length > 0) return atTime;
    return selectedFrame?.detections ?? [];
  }, [result, selectedFrame, videoCurrentSec]);

  const activeDetections = useMemo(() => {
    if (!result) return [];
    if (result.media_type === 'video') {
      return liveFrameDetections.length > 0 ? liveFrameDetections : result.detections.slice(0, 50);
    }
    return result.detections;
  }, [result, liveFrameDetections]);

  const handleVideoTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid || !result) return;
    const cur = vid.currentTime;
    setVideoCurrentSec(cur);
    if (result.frames && result.frames.length > 0) {
      let nearest = result.frames[0];
      let bestDiff = Math.abs(nearest.timestamp_sec - cur);
      for (const f of result.frames) {
        const diff = Math.abs(f.timestamp_sec - cur);
        if (diff < bestDiff) {
          nearest = f;
          bestDiff = diff;
        }
      }
      if (nearest.frame_index !== selectedFrame?.frame_index) {
        setSelectedFrame(nearest);
      }
    }
  };

  const jumpVideoToFrame = (frame: VideoFrameResult) => {
    setSelectedFrame(frame);
    setVideoCurrentSec(frame.timestamp_sec);
    if (videoRef.current) {
      videoRef.current.currentTime = frame.timestamp_sec;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#E4E4E0] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-bold tracking-tight text-[#111111]">
              AI Detection Studio
            </h1>
            {(aiStatus?.model_name || health?.model.name) && (
              <span className="rounded-md bg-[#E4FF97] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#111111]">
                {aiStatus?.model_name || health?.model.name}
              </span>
            )}
            {aiStatus && (
              <span
                className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  aiStatus.available
                    ? 'border-[#A6F4C5] bg-[#ECFDF3] text-[#0E7A4B]'
                    : 'border-[#FECAD0] bg-[#FFF1F3] text-[#C01F32]'
                }`}
              >
                {aiStatus.available
                  ? `${aiStatus.architecture} · ${aiStatus.device.toUpperCase()}${aiStatus.gpu_name ? ` (${aiStatus.gpu_name})` : ''}`
                  : 'Model Unavailable'}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#5C5F66]">
            Upload road surface images or dashcam video for automated defect localization, severity
            scoring, and annotated inspection reporting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {samples.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[#5C5F66]">Sample media:</span>
              {[
                ...samples.filter((s) => s.media_type === 'image').slice(0, 2),
                ...samples.filter((s) => s.media_type === 'video').slice(0, 1),
              ].map((s, idx) => (
                <button
                  key={s.filename}
                  type="button"
                  disabled={loadingSample === s.filename || isDetecting}
                  onClick={() => void handleLoadSample(s)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E4E4E0] bg-white px-2.5 text-xs font-medium text-[#111111] transition-colors hover:border-[#111111] disabled:opacity-50"
                >
                  {s.media_type === 'video' ? (
                    <Film className="h-3.5 w-3.5 text-[#5551FF]" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="h-3.5 w-3.5 text-[#0D99FF]" aria-hidden="true" />
                  )}
                  <span>
                    {loadingSample === s.filename
                      ? 'Loading...'
                      : s.media_type === 'video'
                        ? 'Dashcam Video'
                        : `Sample Road ${idx + 1}`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Offline Warning / API Unavailable State */}
      {(!backendOnline || apiDown || (aiStatus !== null && !aiStatus.available)) && (
        <ApiUnavailableState
          title="AI Inference Service Unavailable"
          message={
            apiError ||
            aiStatus?.error ||
            'Cannot reach the RAAHRAKSHAK YOLO inference endpoint (/api/detect/image, /api/detect/video). No simulated results will be shown. Start the backend server and retry.'
          }
          onRetry={() => {
            setApiDown(false);
            setApiError(null);
            void refreshHealth();
          }}
        />
      )}

      {apiError && !apiDown && (
        <ErrorBanner message={apiError} onRetry={file ? () => void handleRunDetection() : undefined} />
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT COLUMN: Upload + Parameters */}
        <section
          aria-label="Media Upload and Inference Controls"
          className="space-y-5 xl:col-span-4"
        >
          {/* Dropzone Card */}
          <div className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#111111]">1. Road Survey Media</h2>
              {file && (
                <button
                  type="button"
                  onClick={clearFile}
                  disabled={isDetecting}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#C01F32] hover:underline disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.mov,.avi,.mkv"
              className="sr-only"
              id="studio-file-input"
              onChange={(e) => {
                const chosen = e.target.files?.[0];
                if (chosen) validateAndSelectFile(chosen);
              }}
            />

            {!file ? (
              <div
                role="button"
                tabIndex={0}
                aria-label="Upload road image or video by clicking or dragging a file here"
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) validateAndSelectFile(dropped);
                }}
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-10 text-center transition-colors ${
                  dragActive
                    ? 'border-[#111111] bg-[#E4FF97]/30'
                    : 'border-[#D6D6D0] bg-[#FAFAF8] hover:border-[#111111]'
                }`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#111111] text-[#E4FF97]">
                  <UploadCloud className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-medium text-[#111111]">
                  Drop road photo or dashcam video here
                </p>
                <p className="mt-1 text-xs text-[#5C5F66]">
                  JPG, PNG, WebP (max {maxImageMb} MB) · MP4, WebM, MOV, AVI, MKV (max {maxVideoMb} MB)
                </p>
                <span className="mt-4 rounded-lg border border-[#E4E4E0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111111]">
                  Browse Local Files
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative overflow-hidden rounded-lg border border-[#E4E4E0] bg-[#141414]">
                  {mediaKind === 'image' && previewUrl && (
                    <img
                      src={previewUrl}
                      alt={`Preview of ${file.name}`}
                      className="max-h-56 w-full object-contain"
                    />
                  )}
                  {mediaKind === 'video' && previewUrl && (
                    <video
                      src={previewUrl}
                      controls
                      className="max-h-56 w-full bg-black object-contain"
                    />
                  )}
                  {isDetecting && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-black/35"
                    >
                      <div className="animate-scan-beam absolute left-0 right-0 h-[3px] bg-gradient-to-r from-transparent via-[#E4FF97] to-transparent shadow-[0_0_12px_#E4FF97]" />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-medium text-[#111111]">
                      {file.name}
                    </p>
                    <p className="font-mono text-[11px] text-[#5C5F66]">
                      {mediaKind?.toUpperCase()} · {formatBytes(file.size)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isDetecting}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#E4E4E0] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] hover:border-[#111111] disabled:opacity-40"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Replace
                  </button>
                </div>
              </div>
            )}

            {validationError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-lg border border-[#FECAD0] bg-[#FFF1F3] p-2.5 text-xs text-[#C01F32]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{validationError}</span>
              </div>
            )}
          </div>

          {/* Inference Settings & Geo Metadata */}
          <div className="surface-card space-y-4 rounded-xl border border-[#E4E4E0] bg-white p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#111111]">
              <SlidersHorizontal className="h-4 w-4 text-[#0D99FF]" aria-hidden="true" />
              2. Detection Parameters
            </h2>

            {supportsThreshold && (
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="confidence-slider"
                    className="text-xs font-medium text-[#111111]"
                  >
                    Confidence Threshold
                  </label>
                  <span className="font-mono text-xs font-semibold text-[#111111]">
                    {formatPercent(confidenceThreshold)}
                  </span>
                </div>
                <input
                  id="confidence-slider"
                  type="range"
                  min={0.15}
                  max={0.95}
                  step={0.05}
                  value={confidenceThreshold}
                  onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))}
                  className="mt-2 w-full accent-[#111111]"
                />
                <div className="mt-1 flex justify-between font-mono text-[10px] text-[#5C5F66]">
                  <span>15% (High Recall)</span>
                  <span>95% (Strict)</span>
                </div>
              </div>
            )}

            {corridors.length > 0 && (
              <div>
                <label htmlFor="corridor-preset" className="block text-xs font-medium text-[#111111]">
                  Corridor Preset
                </label>
                <select
                  id="corridor-preset"
                  value={locationName}
                  onChange={(e) => handleCorridorChange(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                >
                  {corridors.map((c) => (
                    <option key={c.location_name} value={c.location_name}>
                      {c.location_name} ({c.city})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="loc-name" className="block text-xs font-medium text-[#5C5F66]">
                  Location / Chainage
                </label>
                <input
                  id="loc-name"
                  type="text"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="loc-lat" className="block text-xs font-medium text-[#5C5F66]">
                  Latitude
                </label>
                <input
                  id="loc-lat"
                  type="number"
                  step="0.0001"
                  value={latitude}
                  onChange={(e) => setLatitude(parseFloat(e.target.value) || 0)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 font-mono text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="loc-lng" className="block text-xs font-medium text-[#5C5F66]">
                  Longitude
                </label>
                <input
                  id="loc-lng"
                  type="number"
                  step="0.0001"
                  value={longitude}
                  onChange={(e) => setLongitude(parseFloat(e.target.value) || 0)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E4E0] bg-[#FAFAF8] px-3 font-mono text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Run / Cancel Buttons */}
            <div className="pt-1">
              {isDetecting ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#111111]">{processingStage}</span>
                    <span className="font-mono font-semibold text-[#111111]">{uploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#ECECE8]">
                    <div
                      className="h-full rounded-full bg-[#111111] transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#FECAD0] bg-[#FFF1F3] py-2.5 text-sm font-semibold text-[#C01F32] hover:bg-[#FFE4E8]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    Cancel Inference
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!file || !backendOnline}
                  onClick={() => void handleRunDetection()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#111111] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2A2A2A] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ScanSearch className="h-4 w-4 text-[#E4FF97]" aria-hidden="true" />
                  Run AI Damage Detection
                </button>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Detection Canvas & Results */}
        <section aria-label="Detection Results Workspace" className="space-y-5 xl:col-span-8">
          {!result ? (
            <div className="surface-card flex min-h-[520px] flex-col items-center justify-center rounded-xl border border-[#E4E4E0] bg-white p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#111111] text-[#E4FF97]">
                <ScanSearch className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-[#111111]">
                Ready for Structural Inspection
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-[#5C5F66]">
                Select a road image or dashcam video on the left (or load one of the sample road
                files above) and click{' '}
                <strong className="text-[#111111]">Run AI Damage Detection</strong> to inspect
                bounding boxes, severity scores, and category breakdown.
              </p>
            </div>
          ) : (
            <>
              {/* Top Result Summary & Actions */}
              <div className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <SeverityBadge severity={result.highest_severity} size="md" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-[#111111]">
                          {result.total_detections} Defect
                          {result.total_detections === 1 ? '' : 's'} Detected
                        </span>
                        <span className="font-mono text-xs text-[#5C5F66]">
                          ({result.processing_ms} ms{result.device ? ` · ${result.device.toUpperCase()}` : ''})
                        </span>
                      </div>
                      <p className="flex items-center gap-1.5 text-xs text-[#5C5F66]">
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        {result.location.location_name} · {result.width}×{result.height}px
                      </p>
                    </div>
                  </div>

                  {/* Primary Result Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(savedRecord) || savingInspection}
                      onClick={() => void handleSaveInspection()}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                        savedRecord
                          ? 'border border-[#A6F4C5] bg-[#ECFDF3] text-[#0E7A4B]'
                          : 'bg-[#E4FF97] text-[#111111] hover:bg-[#D8F97B]'
                      }`}
                    >
                      {savedRecord ? (
                        <>
                          <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                          Saved ({savedRecord.id})
                        </>
                      ) : (
                        <>
                          <Save className="h-4 w-4" aria-hidden="true" />
                          {savingInspection ? 'Saving...' : 'Save Inspection'}
                        </>
                      )}
                    </button>

                    {(result.annotated_video_url || result.annotated_url) && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadAnnotated()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4E0] bg-white px-3 text-xs font-medium text-[#111111] hover:border-[#111111]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        {result.annotated_video_url ? 'Download Video' : 'Download Annotated'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleGenerateReport()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#111111] px-3.5 text-xs font-semibold text-white hover:bg-[#2A2A2A]"
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      Generate Report
                    </button>
                  </div>
                </div>

                {/* Category Breakdown Chips */}
                {Object.keys(result.category_breakdown).length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[#E4E4E0] pt-3">
                    {Object.entries(result.category_breakdown).map(([cat, count]) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-[#FAFAF8] px-2.5 py-1 text-xs text-[#111111]"
                      >
                        <span>{cat}</span>
                        <span className="font-mono font-semibold text-[#0D99FF]">{count}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* IMAGE COMPARISON & ZOOM VIEWER */}
              {result.media_type === 'image' && (
                <div className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
                  {/* Toolbar */}
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div
                      role="group"
                      aria-label="Image comparison mode"
                      className="inline-flex flex-wrap rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] p-0.5"
                    >
                      {(
                        [
                          { id: 'annotated', label: 'Annotated', icon: Eye },
                          { id: 'original', label: 'Original', icon: ImageIcon },
                          { id: 'side-by-side', label: 'Side-by-Side', icon: Columns2 },
                          { id: 'split', label: 'Split Slider', icon: SplitSquareHorizontal },
                        ] as const
                      ).map((mode) => {
                        const MIcon = mode.icon;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => setCompareMode(mode.id)}
                            aria-pressed={compareMode === mode.id}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                              compareMode === mode.id
                                ? 'bg-[#111111] text-white'
                                : 'text-[#5C5F66] hover:text-[#111111]'
                            }`}
                          >
                            <MIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{mode.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {compareMode !== 'original' && (
                        <button
                          type="button"
                          onClick={() => setShowOverlayBoxes((v) => !v)}
                          aria-pressed={showOverlayBoxes}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                            showOverlayBoxes
                              ? 'border-[#111111] bg-[#E4FF97] text-[#111111]'
                              : 'border-[#E4E4E0] bg-white text-[#5C5F66]'
                          }`}
                        >
                          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                          Interactive Boxes
                        </button>
                      )}

                      <div className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] px-1.5 py-0.5">
                        <button
                          type="button"
                          onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                          aria-label="Zoom out image"
                          className="p-1 text-[#5C5F66] hover:text-[#111111]"
                        >
                          <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="min-w-[38px] text-center font-mono text-xs text-[#111111]">
                          {zoom}x
                        </span>
                        <button
                          type="button"
                          onClick={() => setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
                          aria-label="Zoom in image"
                          className="p-1 text-[#5C5F66] hover:text-[#111111]"
                        >
                          <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {zoom > 1 && (
                          <button
                            type="button"
                            onClick={() => setZoom(1)}
                            aria-label="Reset zoom"
                            className="p-1 text-[#0D99FF] hover:text-[#111111]"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Viewport */}
                  {compareMode === 'side-by-side' ? (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div>
                        <div className="mb-1.5 font-mono text-[11px] font-semibold text-[#5C5F66]">
                          ORIGINAL
                        </div>
                        <div className="overflow-auto rounded-lg border border-[#E4E4E0] bg-[#141414]">
                          <img
                            src={resolveMediaUrl(result.original_url)}
                            alt="Original uploaded road surface"
                            style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
                            className="w-full object-contain transition-transform duration-150"
                          />
                        </div>
                      </div>
                      <div>
                        <div className="mb-1.5 font-mono text-[11px] font-semibold text-[#111111]">
                          AI ANNOTATED
                        </div>
                        <div className="relative overflow-auto rounded-lg border border-[#E4E4E0] bg-[#141414]">
                          <div
                            className="relative inline-block w-full"
                            style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
                          >
                            <img
                              src={resolveMediaUrl(result.annotated_url)}
                              alt="AI annotated road surface"
                              className="w-full object-contain"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : compareMode === 'split' ? (
                    <div className="space-y-3">
                      <div className="relative overflow-hidden rounded-lg border border-[#E4E4E0] bg-[#141414]">
                        <img
                          src={resolveMediaUrl(result.annotated_url)}
                          alt="AI annotated view"
                          className="block w-full object-contain"
                        />
                        <div
                          className="absolute inset-y-0 left-0 overflow-hidden border-r-2 border-[#E4FF97]"
                          style={{ width: `${splitPercent}%` }}
                        >
                          <img
                            src={resolveMediaUrl(result.original_url)}
                            alt="Original view"
                            className="block h-full max-w-none object-contain"
                            style={{ width: `${10000 / Math.max(1, splitPercent)}%` }}
                          />
                        </div>
                        <span className="absolute left-3 top-3 rounded bg-white/95 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#111111]">
                          Original
                        </span>
                        <span className="absolute right-3 top-3 rounded bg-[#111111]/90 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#E4FF97]">
                          Annotated
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <label htmlFor="split-range" className="text-xs text-[#5C5F66]">
                          Comparison Divider
                        </label>
                        <input
                          id="split-range"
                          type="range"
                          min={5}
                          max={95}
                          value={splitPercent}
                          onChange={(e) => setSplitPercent(Number(e.target.value))}
                          className="flex-1 accent-[#111111]"
                        />
                        <span className="font-mono text-xs text-[#111111]">{splitPercent}%</span>
                      </div>
                    </div>
                  ) : (
                    <div className="max-h-[460px] overflow-auto rounded-lg border border-[#E4E4E0] bg-[#141414]">
                      <div
                        className="relative mx-auto w-fit transition-transform duration-150"
                        style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
                      >
                        <img
                          src={resolveMediaUrl(
                            compareMode === 'original' ? result.original_url : result.annotated_url
                          )}
                          alt={
                            compareMode === 'original'
                              ? 'Original uploaded road image'
                              : 'AI annotated road detection image'
                          }
                          className="block max-h-[450px] w-auto object-contain"
                        />
                        {compareMode === 'annotated' &&
                          showOverlayBoxes &&
                          result.detections.map((det) => {
                            const isSel = selectedDetectionId === det.id;
                            const color = SEVERITY_META[det.severity]?.chartColor ?? '#0D99FF';
                            return (
                              <button
                                key={det.id}
                                type="button"
                                onClick={() =>
                                  setSelectedDetectionId((cur) => (cur === det.id ? null : det.id))
                                }
                                aria-label={`${det.label}, ${det.severity} severity, ${formatPercent(
                                  det.confidence
                                )} confidence`}
                                style={{
                                  left: `${det.bbox.x * 100}%`,
                                  top: `${det.bbox.y * 100}%`,
                                  width: `${det.bbox.width * 100}%`,
                                  height: `${det.bbox.height * 100}%`,
                                  borderColor: color,
                                  backgroundColor: isSel ? `${color}28` : 'transparent',
                                }}
                                className={`animate-bbox-enter absolute rounded-sm border-2 transition-colors ${
                                  isSel ? 'ring-2 ring-white/90' : 'hover:bg-white/10'
                                }`}
                              />
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* VIDEO WORKFLOW VIEWER */}
              {result.media_type === 'video' && (
                <div className="surface-card space-y-4 rounded-xl border border-[#E4E4E0] bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#111111]">
                        Continuous YOLO11n Annotated Video Playback
                      </h3>
                      <p className="font-mono text-[11px] text-[#5C5F66]">
                        {result.frames_processed ?? 0} frames analyzed · {result.duration_sec ?? 0}s · Smooth H.264 stream
                      </p>
                    </div>
                    <div className="inline-flex rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] p-0.5">
                      {result.annotated_video_url && (
                        <button
                          type="button"
                          onClick={() => setVideoPlaybackMode('annotated')}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                            videoPlaybackMode === 'annotated'
                              ? 'bg-[#111111] text-white'
                              : 'text-[#5C5F66]'
                          }`}
                        >
                          Annotated Video
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setVideoPlaybackMode('original')}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                          videoPlaybackMode === 'original'
                            ? 'bg-[#111111] text-white'
                            : 'text-[#5C5F66]'
                        }`}
                      >
                        Source Video
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="overflow-hidden rounded-lg border border-[#E4E4E0] bg-black lg:col-span-8">
                      <video
                        ref={videoRef}
                        key={`${result.detection_id}-${videoPlaybackMode}`}
                        src={
                          videoPlaybackMode === 'annotated' && result.annotated_video_url
                            ? resolveMediaUrl(result.annotated_video_url)
                            : previewUrl ?? undefined
                        }
                        controls
                        autoPlay
                        loop
                        muted
                        playsInline
                        onTimeUpdate={handleVideoTimeUpdate}
                        className="h-80 w-full object-contain"
                      />
                    </div>

                    <div className="flex flex-col rounded-lg border border-[#E4E4E0] bg-[#141414] p-3 lg:col-span-4">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-mono text-[11px] font-semibold text-[#E4FF97]">
                          LIVE VIDEO ANALYSIS @ {videoCurrentSec.toFixed(2)}s
                        </span>
                        <span className="font-mono text-[11px] text-[#A1A1AA]">
                          {liveFrameDetections.length} active
                        </span>
                      </div>
                      <div className="max-h-64 flex-1 space-y-2 overflow-y-auto pr-1">
                        {liveFrameDetections.length === 0 ? (
                          <div className="flex h-48 items-center justify-center text-center text-xs text-[#A1A1AA]">
                            No road distress boxes at {videoCurrentSec.toFixed(2)}s
                          </div>
                        ) : (
                          liveFrameDetections.map((det) => (
                            <div
                              key={det.id}
                              className="flex items-center justify-between rounded-md border border-white/15 bg-white/5 px-2.5 py-2 text-xs text-white"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold">{det.label}</p>
                                <p className="font-mono text-[10px] text-[#A1A1AA]">
                                  Conf: {formatPercent(det.confidence)} · Area {det.area_percentage}%
                                </p>
                              </div>
                              <SeverityBadge severity={det.severity} />
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {result.frames && result.frames.length > 0 && (
                    <div>
                      <p className="mb-2 text-xs font-medium text-[#5C5F66]">
                        Sampled Frames ({result.frames.length}) — click a timestamp to seek & inspect
                      </p>
                      <div className="flex gap-2.5 overflow-x-auto pb-2">
                        {result.frames.map((frame) => {
                          const active = selectedFrame?.frame_index === frame.frame_index;
                          return (
                            <button
                              key={frame.frame_index}
                              type="button"
                              onClick={() => jumpVideoToFrame(frame)}
                              className={`w-36 shrink-0 overflow-hidden rounded-lg border text-left transition-colors ${
                                active
                                  ? 'border-[#111111] bg-[#E4FF97]/35'
                                  : 'border-[#E4E4E0] bg-[#FAFAF8] hover:border-[#111111]'
                              }`}
                            >
                              <img
                                src={resolveMediaUrl(frame.thumbnail_url)}
                                alt={`Frame ${frame.frame_index}`}
                                className="h-20 w-full object-cover"
                              />
                              <div className="p-2">
                                <div className="flex items-center justify-between font-mono text-[11px]">
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#0D99FF]">
                                    <Play className="h-2.5 w-2.5" aria-hidden="true" />
                                    {frame.timestamp_formatted}
                                  </span>
                                  <span className="text-[#111111]">
                                    {frame.detection_count} det
                                  </span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* DETECTION DETAILS TABLE */}
              <div className="surface-card rounded-xl border border-[#E4E4E0] bg-white p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#111111]">
                    Detection Details ({activeDetections.length})
                  </h3>
                  {savedRecord && (
                    <Link
                      to={`/reports?highlight=${encodeURIComponent(savedRecord.id)}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7A4B] hover:underline"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      View saved report {savedRecord.id}
                    </Link>
                  )}
                </div>

                {activeDetections.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#D6D6D0] bg-[#FAFAF8] py-6 text-center text-xs text-[#5C5F66]">
                    No defects exceeded the {formatPercent(result.confidence_threshold)} confidence
                    threshold in this view. Try lowering the confidence threshold and re-running.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E4E4E0] text-[11px] uppercase tracking-wider text-[#5C5F66]">
                          <th className="py-2 pr-3">ID</th>
                          <th className="py-2 pr-3">Damage Label</th>
                          <th className="py-2 pr-3">Severity</th>
                          <th className="py-2 pr-3">Confidence</th>
                          <th className="py-2 pr-3">Area</th>
                          <th className="py-2">Bounding Box (px)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4E4E0]">
                        {activeDetections.map((det) => {
                          const selected = selectedDetectionId === det.id;
                          return (
                            <tr
                              key={`${det.id}-${det.frame_index ?? 0}`}
                              onClick={() =>
                                setSelectedDetectionId((cur) => (cur === det.id ? null : det.id))
                              }
                              className={`cursor-pointer transition-colors ${
                                selected ? 'bg-[#E4FF97]/40' : 'hover:bg-[#FAFAF8]'
                              }`}
                            >
                              <td className="py-2.5 pr-3 font-mono font-semibold text-[#111111]">
                                {det.id}
                              </td>
                              <td className="py-2.5 pr-3 font-medium text-[#111111]">{det.label}</td>
                              <td className="py-2.5 pr-3">
                                <SeverityBadge severity={det.severity} />
                              </td>
                              <td className="py-2.5 pr-3 font-mono text-[#111111]">
                                {formatPercent(det.confidence)}
                              </td>
                              <td className="py-2.5 pr-3 font-mono text-[#5C5F66]">
                                {det.area_percentage}%
                              </td>
                              <td className="py-2.5 font-mono text-[#5C5F66]">
                                x:{det.pixel_bbox.x}, y:{det.pixel_bbox.y}, {det.pixel_bbox.width}×
                                {det.pixel_bbox.height}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
