import React, { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface KpiCardProps {
  label: string;
  value: number;
  subtitle: string;
  icon: LucideIcon;
  accentColor: string;
  onClick?: () => void;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  subtitle,
  icon: Icon,
  accentColor,
  onClick,
}) => {
  const { settings, theme } = useApp();
  const resolvedAccent =
    theme === 'dark' && accentColor === '#111111' ? '#38BDF8' : accentColor;
  const [displayValue, setDisplayValue] = useState<number>(value);

  useEffect(() => {
    const prefersReduced =
      settings.reduce_motion ||
      (typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    if (prefersReduced) {
      setDisplayValue(value);
      return;
    }

    let rafId = 0;
    const duration = 420;
    const start = performance.now();
    const initial = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(initial + (value - initial) * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, settings.reduce_motion]);

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`surface-card group flex w-full flex-col justify-between rounded-xl border border-[#E4E4E0] bg-white p-5 text-left transition-colors duration-150 ${
        onClick ? 'hover:border-[#111111] hover:bg-[#FAFAF8]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-base font-bold text-[#111111]">{label}</span>
        <Icon className="h-5 w-5 shrink-0" style={{ color: resolvedAccent }} aria-hidden="true" />
      </div>
      <div className="mt-3">
        <span className="font-mono text-4xl font-bold tracking-tight text-[#111111] tabular-nums">
          {displayValue.toLocaleString()}
        </span>
      </div>
      <p className="mt-2 text-sm font-medium text-[#5C5F66]">{subtitle}</p>
    </Wrapper>
  );
};
