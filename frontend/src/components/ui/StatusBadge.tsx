import React from 'react';
import { CheckCheck, Clock, Send, ShieldCheck, XCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ReviewStatus } from '../../types/api';

const LIGHT_STATUS_STYLES: Record<ReviewStatus, { color: string; bg: string; border: string }> = {
  'Pending Review': { color: '#92580A', bg: '#FEF9EC', border: '#FDE09A' },
  Verified: { color: '#0369A1', bg: '#F0F9FF', border: '#BAE6FD' },
  Dispatched: { color: '#B8470B', bg: '#FFF4ED', border: '#FECBA8' },
  Resolved: { color: '#0E7A4B', bg: '#ECFDF3', border: '#A6F4C5' },
  'False Positive': { color: '#5C5F66', bg: '#F4F4F2', border: '#E4E4E0' },
};

const DARK_STATUS_STYLES: Record<ReviewStatus, { color: string; bg: string; border: string }> = {
  'Pending Review': { color: '#F2C45B', bg: 'rgba(242,196,91,0.14)', border: 'rgba(242,196,91,0.34)' },
  Verified: { color: '#38BDF8', bg: 'rgba(56,189,248,0.14)', border: 'rgba(56,189,248,0.34)' },
  Dispatched: { color: '#FF914D', bg: 'rgba(255,145,77,0.14)', border: 'rgba(255,145,77,0.34)' },
  Resolved: { color: '#35C98A', bg: 'rgba(53,201,138,0.14)', border: 'rgba(53,201,138,0.34)' },
  'False Positive': { color: '#9BA8BC', bg: 'rgba(155,168,188,0.14)', border: 'rgba(155,168,188,0.3)' },
};

export const StatusBadge: React.FC<{ status: ReviewStatus }> = ({ status }) => {
  const { theme } = useApp();
  const map = theme === 'dark' ? DARK_STATUS_STYLES : LIGHT_STATUS_STYLES;
  const st = map[status] || map['Pending Review'];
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
