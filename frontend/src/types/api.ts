export type SeverityLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export type ReviewStatus =
  | 'Pending Review'
  | 'Verified'
  | 'Dispatched'
  | 'Resolved'
  | 'False Positive';

export type MediaType = 'image' | 'video';

export interface HealthModelInfo {
  name: string;
  architecture: string;
  supported_classes: string[];
  supports_confidence_threshold: boolean;
  supports_video: boolean;
  max_image_mb: number;
  max_video_mb: number;
  inference_device: string;
}

export interface HealthResponse {
  status: 'healthy' | 'degraded';
  service: string;
  version: string;
  uptime_seconds: number;
  last_sync: string | null;
  total_records: number;
  model: HealthModelInfo;
}

export interface AiStatusResponse {
  available: boolean;
  status: 'ready' | 'unavailable';
  model_loaded: boolean;
  model_name: string;
  architecture: string;
  model_version: string;
  checkpoint_present: boolean;
  device: string;
  cuda_available: boolean;
  gpu_name: string | null;
  torch_version: string;
  ultralytics_version: string;
  supported_classes: string[];
  class_labels: Record<string, string>;
  default_confidence_threshold: number;
  inference_imgsz: number;
  max_image_mb: number;
  max_video_mb: number;
  supports_video: boolean;
  supports_confidence_threshold: boolean;
  error: string | null;
}

export interface BoundingBoxNorm {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BoundingBoxPx {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectionItem {
  id: string;
  class_code?: string;
  class_name?: string;
  label: string;
  severity: SeverityLevel;
  confidence: number;
  confidence_percent?: number;
  bbox: BoundingBoxNorm;
  pixel_bbox: BoundingBoxPx;
  bbox_xyxy?: [number, number, number, number];
  area_percentage: number;
  frame_index?: number;
  timestamp_sec?: number;
}

export interface VideoFrameResult {
  frame_index: number;
  timestamp_sec: number;
  timestamp_formatted: string;
  detection_count: number;
  thumbnail_url: string;
  detections: DetectionItem[];
}

export interface DetectionLocation {
  location_name: string;
  corridor: string;
  city: string;
  latitude: number;
  longitude: number;
}

export interface DetectionRunResponse {
  detection_id: string;
  status?: string;
  model_status?: string;
  model_name?: string;
  device?: string;
  media_type: MediaType;
  filename: string;
  width: number;
  height: number;
  duration_sec?: number;
  frames_processed?: number;
  processing_ms: number;
  processing_time_ms?: number;
  confidence_threshold: number;
  original_url: string;
  annotated_url: string;
  annotated_video_url?: string | null;
  total_detections: number;
  highest_severity: SeverityLevel;
  category_breakdown: Record<string, number>;
  severity_breakdown: Record<SeverityLevel, number>;
  detections: DetectionItem[];
  frames?: VideoFrameResult[];
  location: DetectionLocation;
}

export interface InspectionRecord {
  id: string;
  created_at: string;
  location_name: string;
  corridor: string;
  city: string;
  state: string;
  latitude: number;
  longitude: number;
  media_type: MediaType;
  source_filename: string;
  original_url: string;
  annotated_url: string;
  annotated_video_url?: string | null;
  primary_category: string;
  severity: SeverityLevel;
  confidence: number;
  total_detections: number;
  category_breakdown: Record<string, number>;
  severity_breakdown: Record<string, number>;
  detections: DetectionItem[];
  review_status: ReviewStatus;
  notes: string;
  inspector: string;
}

export interface InspectionsListResponse {
  items: InspectionRecord[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface MapMarker {
  id: string;
  location_name: string;
  corridor: string;
  city: string;
  state?: string;
  latitude: number;
  longitude: number;
  severity: SeverityLevel;
  primary_category: string;
  total_detections: number;
  confidence: number;
  review_status: ReviewStatus;
  media_type?: MediaType;
  annotated_url?: string;
  created_at: string;
}

export interface CorridorPreset {
  location_name: string;
  corridor: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  roads_count?: number;
}

export interface DashboardResponse {
  kpis: {
    roads_inspected: number;
    damages_detected: number;
    critical_issues: number;
    pending_inspections: number;
  };
  recent_detections: Array<{
    id: string;
    location_name: string;
    corridor: string;
    primary_category: string;
    severity: SeverityLevel;
    confidence: number;
    total_detections: number;
    media_type: MediaType;
    annotated_url: string;
    created_at: string;
  }>;
  critical_alerts: Array<{
    id: string;
    location_name: string;
    corridor: string;
    severity: SeverityLevel;
    primary_category: string;
    total_detections: number;
    created_at: string;
    review_status: ReviewStatus;
  }>;
  category_distribution: Array<{ category: string; count: number }>;
  severity_distribution: Array<{ severity: SeverityLevel; count: number }>;
  recent_activity: Array<{
    id: string;
    action: string;
    location_name: string;
    inspector: string;
    severity: SeverityLevel;
    timestamp: string;
  }>;
  map_markers: MapMarker[];
  last_sync: string | null;
}

export interface MapMarkersResponse {
  markers: MapMarker[];
  total: number;
  corridors: CorridorPreset[];
}

export interface AnalyticsResponse {
  summary: {
    total_inspections: number;
    total_detections: number;
    critical_count: number;
    avg_confidence: number;
  };
  trends_over_time: Array<{
    date: string;
    detections: number;
    critical: number;
    inspections: number;
  }>;
  category_distribution: Array<{ category: string; count: number }>;
  severity_distribution: Array<{
    severity: SeverityLevel;
    count: number;
    percentage: number;
  }>;
  top_locations: Array<{
    location: string;
    city: string;
    detections: number;
    inspections: number;
    critical: number;
  }>;
  geographic_concentration: Array<{
    city: string;
    state: string;
    detections: number;
    inspections: number;
  }>;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  severity: SeverityLevel;
  created_at: string;
  read: boolean;
  inspection_id?: string;
}

export interface NotificationsResponse {
  items: NotificationItem[];
  unread_count: number;
}

export interface AppSettings {
  default_confidence_threshold: number;
  auto_save_inspections: boolean;
  default_map_layer: 'markers' | 'clusters' | 'heatmap';
  table_density: 'comfortable' | 'compact';
  theme_high_contrast_grid: boolean;
  reduce_motion: boolean;
  notify_critical_alerts: boolean;
  notify_sound_enabled: boolean;
  confidence_alert_cutoff: number;
  app_version: string;
}

export interface SampleMediaItem {
  filename: string;
  title: string;
  media_type: MediaType;
  url: string;
}

export interface SamplesResponse {
  samples: SampleMediaItem[];
  corridors: CorridorPreset[];
}
