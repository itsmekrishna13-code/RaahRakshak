import React from 'react';
import { AlertCircle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="no-print fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.variant === 'success'
            ? CheckCircle2
            : toast.variant === 'error'
              ? ShieldAlert
              : toast.variant === 'warning'
                ? AlertCircle
                : Info;
        const accent =
          toast.variant === 'success'
            ? '#0E7A4B'
            : toast.variant === 'error'
              ? '#C01F32'
              : toast.variant === 'warning'
                ? '#92580A'
                : '#0D99FF';

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex items-start gap-3 rounded-xl border border-[#E4E4E0] bg-white p-3.5 shadow-lg"
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#111111]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-[#5C5F66]">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-1 text-[#5C5F66] hover:bg-[#F7F7F5] hover:text-[#111111]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
