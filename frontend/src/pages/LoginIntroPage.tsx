import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const LoginIntroPage: React.FC = () => {
  const { loginOperator, pushToast } = useApp();

  const [email, setEmail] = useState('operator@raahrakshak.gov.in');
  const [password, setPassword] = useState('raahrakshak2026');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setFormError('Enter a valid operator email address.');
      return;
    }
    if (password.trim().length < 4) {
      setFormError('Password must be at least 4 characters.');
      return;
    }
    loginOperator(trimmedEmail);
    pushToast({
      title: 'Welcome to RAAHRAKSHAK',
      description: 'Command Dashboard & AI Detection Studio ready.',
      variant: 'success',
    });
  };

  const handleDemoAccess = () => {
    setFormError(null);
    loginOperator('demo.inspector@raahrakshak.gov.in', 'Demo Inspector');
    pushToast({
      title: 'Signed in with Demo Access',
      description: 'Exploring RAAHRAKSHAK Infrastructure Command.',
      variant: 'info',
    });
  };

  return (
    <div className="relative flex min-h-screen w-full items-center overflow-hidden bg-[#0D1117] text-white">
      {/* Full-Screen Background Aerial Video */}
      <video
        src="/videos/intro-highway.mp4"
        autoPlay
        loop
        muted
        playsInline
        aria-label="Aerial drone footage of multi-lane divided highway corridor"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover"
      />

      {/* Balanced Scrim Overlay for High Readability */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-br from-black/60 via-black/40 to-black/70"
      />

      {/* Upper Layer: Brand + Hero Copy + Frosted Glass Login Box */}
      <main className="relative z-10 mx-auto w-full max-w-[1440px] px-5 py-10 sm:px-8 lg:py-12">
        <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left Editorial Brand & Headline over Aerial Video */}
          <section aria-label="Platform Overview" className="space-y-5 lg:col-span-7">
            <div className="flex items-center gap-3.5">
              <img
                src="/logo-raahrakshak.jpeg"
                alt="RAAHRAKSHAK logo"
                className="h-12 w-12 shrink-0 rounded-xl border border-white/30 bg-white object-cover shadow-md"
              />
              <div>
                <span className="block text-lg font-bold tracking-tight text-white">
                  RAAHRAKSHAK
                </span>
                <span className="block font-mono text-[10px] tracking-wider text-white/80">
                  DETECT · ANALYSE · MONITOR · PROTECT
                </span>
              </div>
            </div>

            <h1 className="max-w-2xl text-4xl font-bold leading-[1.08] tracking-tight text-white drop-shadow-md sm:text-5xl">
              Automated Road &amp; Highway Intelligence
            </h1>

            <p className="font-heading max-w-2xl text-xl font-semibold italic leading-relaxed tracking-wide text-[#E4FF97] drop-shadow sm:text-2xl">
              Har raah ho safe, har safar ho aasan — Raah Rakshak hai smart safety ki nayi pehchan
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1 font-mono text-xs text-white/85">
              <span className="rounded-lg border border-white/20 bg-black/30 px-3 py-1.5 backdrop-blur-md">
                AI Defect Vision
              </span>
              <span className="rounded-lg border border-white/20 bg-black/30 px-3 py-1.5 backdrop-blur-md">
                Corridor Geo-Mapping
              </span>
              <span className="rounded-lg border border-white/20 bg-black/30 px-3 py-1.5 backdrop-blur-md">
                Audit-Ready Reports
              </span>
            </div>
          </section>

          {/* Right: Frosted Glass Login Box */}
          <section aria-label="Operator Sign In" className="lg:col-span-5">
            <div
              data-testid="glass-login-card"
              className="rounded-2xl border border-white/25 bg-[#0C121C]/55 p-6 shadow-[0_24px_64px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:p-8"
            >
              <div className="border-b border-white/15 pb-5">
                <div className="mb-3 flex items-center gap-2.5">
                  <img
                    src="/logo-raahrakshak.jpeg"
                    alt="RAAHRAKSHAK emblem"
                    className="h-7 w-7 rounded-md border border-white/25 bg-white object-cover"
                  />
                  <span className="font-mono text-xs font-semibold tracking-wider text-[#E4FF97]">
                    RAAHRAKSHAK
                  </span>
                </div>
                <h2 className="text-xl font-semibold tracking-tight text-white">
                  Sign in to get started
                </h2>
                <p className="mt-1 text-xs text-white/75">
                  Enter your operator credentials or use Demo Access to launch the dashboard.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-xs font-medium text-white/90">
                    Operator Email
                  </label>
                  <div className="relative mt-1.5">
                    <Mail
                      className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-white/60"
                      aria-hidden="true"
                    />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="operator@raahrakshak.gov.in"
                      className="h-10 w-full rounded-lg border border-white/20 bg-white/10 pl-9 pr-3 text-sm text-white placeholder:text-white/50 focus:border-[#E4FF97] focus:bg-white/15 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-white/90"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock
                      className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-white/60"
                      aria-hidden="true"
                    />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="h-10 w-full rounded-lg border border-white/20 bg-white/10 pl-9 pr-10 text-sm text-white placeholder:text-white/50 focus:border-[#E4FF97] focus:bg-white/15 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2.5 rounded p-1 text-white/70 hover:text-white"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {formError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-[#FECAD0]/45 bg-[#C01F32]/50 px-3 py-2 text-xs font-medium text-white"
                  >
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#E4FF97] px-4 text-sm font-semibold text-[#111111] shadow-sm transition-colors hover:bg-white"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-white/15" />
                <span className="font-mono text-[11px] uppercase text-white/60">or</span>
                <div className="h-px flex-1 bg-white/15" />
              </div>

              <button
                type="button"
                onClick={handleDemoAccess}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:border-white/50 hover:bg-white/20"
              >
                Continue with Instant Demo Access
              </button>

              <p className="mt-5 text-center font-mono text-[11px] text-white/65">
                Authorized Highway Patrol &amp; Infrastructure Review Portal
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
