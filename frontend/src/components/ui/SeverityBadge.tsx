import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { SeverityLevel } from '../../types/api';
import { SEVERITY_META } from '../../utils/format';

interface SeverityBadgeProps {
  severity: SeverityLevel;
  size?: 'sm' | 'md';
}

export const SeverityBadge: React.FC<SeverityBadgeProps> = ({ severity, size = 'sm' }) => {
  const meta = SEVERITY_META[severity] || SEVERITY_META.Low;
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
