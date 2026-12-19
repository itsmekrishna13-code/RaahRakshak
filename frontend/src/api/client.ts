import type {
  AiStatusResponse,
  AnalyticsResponse,
  AppSettings,
  DashboardResponse,
  DetectionRunResponse,
  HealthResponse,
  InspectionRecord,
  InspectionsListResponse,
  MapMarkersResponse,
  NotificationsResponse,
  ReviewStatus,
  SamplesResponse,
} from '../types/api';

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const obj = payload as {
    error?: string | { code?: string; message?: string };
    detail?: string | { message?: string };
  };
  if (typeof obj.error === 'string' && obj.error) return obj.error;
  if (obj.error && typeof obj.error === 'object' && typeof obj.error.message === 'string') {
    return obj.error.message;
  }
  if (typeof obj.detail === 'string' && obj.detail) return obj.detail;
  if (obj.detail && typeof obj.detail === 'object' && typeof obj.detail.message === 'string') {
    return obj.detail.message;
  }
  return fallback;
}

const API_BASE_STORAGE_KEY = 'raahrakshak_api_base_url';

export class ApiError extends Error {
  status: number;
  isNetworkError: boolean;

  constructor(message: string, status = 0, isNetworkError = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.isNetworkError = isNetworkError;
  }
}

export function getStoredApiBaseUrl(): string {
  const envBase = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/+$/, '');
  const isRemoteHost =
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1';
  try {
    const saved = localStorage.getItem(API_BASE_STORAGE_KEY);
    if (saved !== null) {
      const cleaned = saved.trim().replace(/\/+$/, '');
      const isStaleLocal =
        isRemoteHost &&
        (!cleaned || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleaned));
      if (!isStaleLocal) return cleaned;
    }
  } catch {
    // ignore storage errors
  }
  return envBase;
}

export function setStoredApiBaseUrl(url: string): string {
  const cleaned = url.trim().replace(/\/+$/, '');
  try {
    if (cleaned) {
      localStorage.setItem(API_BASE_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(API_BASE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return cleaned;
}

export function resolveApiUrl(path: string, baseOverride?: string): string {
  const base = baseOverride !== undefined ? baseOverride.replace(/\/+$/, '') : getStoredApiBaseUrl();
  if (!path.startsWith('/')) return `${base}/${path}`;
  return `${base}${path}`;
}

export function resolveMediaUrl(path?: string | null): string {
  if (!path) return '';
  if (
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('blob:') ||
    path.startsWith('/videos/') ||
    path.startsWith('/logo')
  ) {
    return path;
  }
  return resolveApiUrl(path);
}

interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  retries?: number;
  baseOverride?: string;
}

async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { timeoutMs = 12000, retries = 1, baseOverride, signal: externalSignal, ...fetchInit } = options;
  const method = (fetchInit.method || 'GET').toUpperCase();
  const maxAttempts = method === 'GET' ? retries + 1 : 1;
  const url = resolveApiUrl(path, baseOverride);

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(new DOMException('Request timeout', 'TimeoutError')), timeoutMs);

    const onExternalAbort = () => controller.abort(externalSignal?.reason);
    if (externalSignal) {
      if (externalSignal.aborted) {
        window.clearTimeout(timer);
        throw new DOMException('Aborted', 'AbortError');
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const response = await fetch(url, {
        ...fetchInit,
        signal: controller.signal,
        headers: {
          ...(fetchInit.body && !(fetchInit.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
          ...fetchInit.headers,
        },
      });

      window.clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);

      if (!response.ok) {
        let errorMessage = `Request failed (${response.status})`;
        try {
          const payload = await response.json();
          errorMessage = extractErrorMessage(payload, errorMessage);
        } catch {
          // non-json error response
        }
        throw new ApiError(errorMessage, response.status, false);
      }

      return (await response.json()) as T;
    } catch (err) {
      window.clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
      lastError = err;

      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        throw err;
      }
      if (attempt < maxAttempts) {
        await new Promise((res) => window.setTimeout(res, 350 * attempt));
        continue;
      }
    }
  }

  if (lastError instanceof ApiError) throw lastError;
  if (lastError instanceof DOMException && lastError.name === 'TimeoutError') {
    throw new ApiError('Backend request timed out. Verify the API server is responsive.', 408, true);
  }
  const msg = lastError instanceof Error ? lastError.message : 'Unable to reach backend API.';
  throw new ApiError(msg, 0, true);
}

export interface DetectUploadParams {
  file: File;
  confidenceThreshold: number;
  locationName: string;
  corridor: string;
  city: string;
  latitude: number;
  longitude: number;
  onUploadProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export function uploadDetection(params: DetectUploadParams): Promise<DetectionRunResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const lowerName = params.file.name.toLowerCase();
    const isVideo =
      params.file.type.startsWith('video/') ||
      ['.mp4', '.avi', '.mov', '.mkv', '.webm'].some((ext) => lowerName.endsWith(ext));
    const endpoint = isVideo ? '/api/detect/video' : '/api/detect/image';
    const url = resolveApiUrl(endpoint);
    xhr.open('POST', url, true);
    xhr.timeout = 180000;

    const formData = new FormData();
    formData.append('file', params.file);
    formData.append('confidence_threshold', String(params.confidenceThreshold));
    formData.append('location_name', params.locationName);
    formData.append('corridor', params.corridor);
    formData.append('city', params.city);
    formData.append('latitude', String(params.latitude));
    formData.append('longitude', String(params.longitude));

    const abortHandler = () => {
      xhr.abort();
      reject(new DOMException('Detection cancelled by user', 'AbortError'));
    };

    if (params.signal) {
      if (params.signal.aborted) {
        reject(new DOMException('Detection cancelled by user', 'AbortError'));
        return;
      }
      params.signal.addEventListener('abort', abortHandler, { once: true });
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && params.onUploadProgress) {
        const pct = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
        params.onUploadProgress(pct);
      }
    };

    xhr.onload = () => {
      if (params.signal) params.signal.removeEventListener('abort', abortHandler);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as DetectionRunResponse);
        } catch {
          reject(new ApiError('Invalid JSON response received from inference endpoint.', xhr.status));
        }
      } else {
        let message = `Detection request failed (${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          message = extractErrorMessage(parsed, message);
        } catch {
          // ignore
        }
        reject(new ApiError(message, xhr.status));
      }
    };

    xhr.onerror = () => {
      if (params.signal) params.signal.removeEventListener('abort', abortHandler);
      reject(new ApiError('Inference backend unreachable. Start the backend server and retry.', 0, true));
    };

    xhr.ontimeout = () => {
      if (params.signal) params.signal.removeEventListener('abort', abortHandler);
      reject(new ApiError('AI inference request timed out while processing media.', 408, true));
    };

    xhr.send(formData);
  });
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const apiClient = {
  getHealth: (baseOverride?: string, signal?: AbortSignal) =>
    apiRequest<HealthResponse>('/api/health', { timeoutMs: 10000, retries: 1, baseOverride, signal }),

  getAiStatus: (baseOverride?: string, signal?: AbortSignal) =>
    apiRequest<AiStatusResponse>('/api/ai/status', { timeoutMs: 10000, retries: 1, baseOverride, signal }),

  getDashboard: (signal?: AbortSignal) => apiRequest<DashboardResponse>('/api/dashboard', { signal }),

  saveInspection: (payload: DetectionRunResponse & { notes?: string; inspector?: string }) =>
    apiRequest<InspectionRecord>('/api/inspections', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getInspections: (
    params: {
      search?: string;
      severity?: string;
      category?: string;
      status?: string;
      media_type?: string;
      sort_by?: string;
      sort_dir?: 'asc' | 'desc';
      page?: number;
      page_size?: number;
    } = {},
    signal?: AbortSignal
  ) => apiRequest<InspectionsListResponse>(`/api/inspections${buildQuery(params)}`, { signal }),

  getInspectionById: (id: string, signal?: AbortSignal) =>
    apiRequest<InspectionRecord>(`/api/inspections/${encodeURIComponent(id)}`, { signal }),

  updateInspection: (id: string, body: { review_status?: ReviewStatus; notes?: string }) =>
    apiRequest<InspectionRecord>(`/api/inspections/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  deleteInspection: (id: string) =>
    apiRequest<{ deleted: string }>(`/api/inspections/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getMapMarkers: (
    params: { search?: string; severity?: string; category?: string; status?: string } = {},
    signal?: AbortSignal
  ) => apiRequest<MapMarkersResponse>(`/api/map/markers${buildQuery(params)}`, { signal }),

  getAnalytics: (
    params: {
      date_range?: string;
      start_date?: string;
      end_date?: string;
      category?: string;
      severity?: string;
      location?: string;
      status?: string;
    } = {},
    signal?: AbortSignal
  ) => apiRequest<AnalyticsResponse>(`/api/analytics${buildQuery(params)}`, { signal }),

  getExportCsvUrl: (params: Record<string, string | undefined> = {}) =>
    resolveApiUrl(`/api/reports/export${buildQuery(params)}`),

  getNotifications: (signal?: AbortSignal) =>
    apiRequest<NotificationsResponse>('/api/notifications', { signal }),

  markNotificationRead: (id: string) =>
    apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }),

  markAllNotificationsRead: () =>
    apiRequest('/api/notifications/read-all', { method: 'POST' }),

  getSettings: (signal?: AbortSignal) => apiRequest<AppSettings>('/api/settings', { signal }),

  updateSettings: (patch: Partial<AppSettings>) =>
    apiRequest<AppSettings>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  getSamples: (signal?: AbortSignal) => apiRequest<SamplesResponse>('/api/samples', { signal }),
};
