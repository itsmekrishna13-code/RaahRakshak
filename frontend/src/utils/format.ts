import type { SeverityLevel } from '../types/api';

export const SEVERITY_META: Record<
  SeverityLevel,
  { color: string; chartColor: string; bg: string; border: string; rank: number }
> = {
  Low: {
    color: '#0E7A4B',
    chartColor: '#16A34A',
    bg: '#ECFDF3',
    border: '#A6F4C5',
    rank: 1,
  },
  Medium: {
    color: '#92580A',
    chartColor: '#D97706',
    bg: '#FEF9EC',
    border: '#FDE09A',
    rank: 2,
  },
  High: {
    color: '#B8470B',
    chartColor: '#EA580C',
    bg: '#FFF4ED',
    border: '#FECBA8',
    rank: 3,
  },
  Critical: {
    color: '#C01F32',
    chartColor: '#DC2626',
    bg: '#FFF1F3',
    border: '#FECAD0',
    rank: 4,
  },
};

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  const diffSec = Math.round((Date.now() - d.getTime()) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatPercent(val: number): string {
  return `${Math.round(val * 100)}%`;
}
