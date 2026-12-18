import React from 'react';
import { AlertTriangle, Inbox, RefreshCw, ServerOff, Settings } from 'lucide-react';
import { Link } from 'react-router-dom';

export const LoadingSkeleton: React.FC<{ className?: string }> = ({ className = 'h-32 w-full' }) => (
  <div
    className={`animate-pulse rounded-xl border border-[#E4E4E0] bg-[#ECECE8] ${className}`}
    aria-hidden="true"
  />
);

export const ApiUnavailableState: React.FC<{
  title?: string;
  message?: string;
  onRetry?: () => void;
}> = ({
  title = 'Backend API Unavailable',
  message = 'Unable to connect to the RAAHRAKSHAK backend service. Verify the server is running and check your API Base URL.',
  onRetry,
}) => (
  <div
    role="alert"
    className="flex flex-col items-center justify-center rounded-xl border border-[#FECAD0] bg-white px-6 py-12 text-center"
  >
    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#FECAD0] bg-[#FFF1F3] text-[#C01F32]">
      <ServerOff className="h-6 w-6" aria-hidden="true" />
    </div>
    <h2 className="mt-4 text-base font-semibold text-[#111111]">{title}</h2>
    <p className="mt-1.5 max-w-md text-sm text-[#5C5F66]">{message}</p>
    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded-lg bg-[#111111] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#2A2A2A]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry Connection
        </button>
      )}
      <Link
        to="/settings"
        className="inline-flex items-center gap-2 rounded-lg border border-[#E4E4E0] bg-[#F7F7F5] px-4 py-2 text-sm font-medium text-[#111111] transition-colors hover:border-[#111111]"
      >
        <Settings className="h-4 w-4" aria-hidden="true" />
        API Settings
      </Link>
    </div>
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D6D6D0] bg-[#FAFAF8] px-6 py-12 text-center">
    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E4E4E0] bg-white text-[#5C5F66]">
      <Inbox className="h-5 w-5" aria-hidden="true" />
    </div>
    <h3 className="mt-3 text-sm font-semibold text-[#111111]">{title}</h3>
    <p className="mt-1 max-w-sm text-xs text-[#5C5F66]">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorBanner: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FECAD0] bg-[#FFF1F3] px-4 py-3 text-sm text-[#111111]"
  >
    <div className="flex items-center gap-2.5">
      <AlertTriangle className="h-4 w-4 shrink-0 text-[#C01F32]" aria-hidden="true" />
      <span>{message}</span>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md border border-[#FECAD0] bg-white px-3 py-1 text-xs font-medium text-[#111111] hover:bg-[#FAFAF8]"
      >
        Retry
      </button>
    )}
  </div>
);
