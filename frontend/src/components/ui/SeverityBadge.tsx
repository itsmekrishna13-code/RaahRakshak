import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { SeverityLevel } from '../../types/api';
import { SEVERITY_META } from '../../utils/format';

interface SeverityBadgeProps {
  severity: SeverityLevel;
  size?: 'sm' | 'md';
}

const DARK_SEVERITY: Record<SeverityLevel, { color: string; bg: string; border: string }> = {
  Low: { color: '#35C98A', bg: 'rgba(53,201,138,0.14)', border: 'rgba(53,201,138,0.34)' },
  Medium: { color: '#F2C45B', bg: 'rgba(242,196,91,0.14)', border: 'rgba(242,196,91,0.34)' },
  High: { color: '#FF914D', bg: 'rgba(255,145,77,0.15)', border: 'rgba(255,145,77,0.36)' },
  Critical: { color: '#FF5263', bg: 'rgba(255,82,99,0.16)', border: 'rgba(255,82,99,0.4)' },
};

export const SeverityBadge: React.FC<SeverityBadgeProps> = ({ severity, size = 'sm' }) => {
  const { theme } = useApp();
  const meta =
    theme === 'dark'
      ? DARK_SEVERITY[severity] || DARK_SEVERITY.Low
      : SEVERITY_META[severity] || SEVERITY_META.Low;
  const Icon =
    severity === 'Critical'
      ? ShieldAlert
      : severity === 'High'
        ? AlertTriangle
        : severity === 'Medium'
          ? AlertCircle
          : CheckCircle2;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md font-medium tracking-wide ${
        size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]'
      }`}
      style={{
        color: meta.color,
        backgroundColor: meta.bg,
        border: `1px solid ${meta.border}`,
      }}
    >
      <Icon className={size === 'md' ? 'h-3.5 w-3.5 shrink-0' : 'h-3 w-3 shrink-0'} aria-hidden="true" />
      <span>{severity}</span>
    </span>
  );
};
