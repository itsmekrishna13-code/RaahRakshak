import React from 'react';
import { CheckCheck, Clock, Send, ShieldCheck, XCircle } from 'lucide-react';
import type { ReviewStatus } from '../../types/api';

const STATUS_STYLES: Record<ReviewStatus, { color: string; bg: string; border: string }> = {
  'Pending Review': {
    color: '#92580A',
    bg: '#FEF9EC',
    border: '#FDE09A',
  },
  Verified: {
    color: '#0369A1',
    bg: '#F0F9FF',
    border: '#BAE6FD',
  },
  Dispatched: {
    color: '#B8470B',
    bg: '#FFF4ED',
    border: '#FECBA8',
  },
  Resolved: {
    color: '#0E7A4B',
    bg: '#ECFDF3',
    border: '#A6F4C5',
  },
  'False Positive': {
    color: '#5C5F66',
    bg: '#F4F4F2',
    border: '#E4E4E0',
  },
};

export const StatusBadge: React.FC<{ status: ReviewStatus }> = ({ status }) => {
  const st = STATUS_STYLES[status] || STATUS_STYLES['Pending Review'];
  const Icon =
    status === 'Resolved'
      ? CheckCheck
      : status === 'Verified'
        ? ShieldCheck
        : status === 'Dispatched'
          ? Send
          : status === 'False Positive'
            ? XCircle
            : Clock;

  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium"
      style={{ color: st.color, backgroundColor: st.bg, border: `1px solid ${st.border}` }}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
};
