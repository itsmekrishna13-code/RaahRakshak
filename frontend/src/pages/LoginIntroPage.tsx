import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, KeyRound, Mail, RefreshCw } from 'lucide-react';
import { sendEmailOtp, verifyEmailOtp } from '../api/supabaseAuth';
import { useApp } from '../context/AppContext';

export const LoginIntroPage: React.FC = () => {
  const { loginOperator, pushToast } = useApp();

  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleSendVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setStatusMessage(null);
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      setFormError('Enter a valid Gmail / email address.');
      return;
    }
    setSending(true);
    try {
      await sendEmailOtp(trimmedEmail);
      setOtpSent(true);
      setStatusMessage(
        `Verification email sent to ${trimmedEmail}. Open your inbox and click the sign-in link (or enter the 6-digit code below).`
      );
      pushToast({
        title: 'Verification Email Sent',
        description: `Check ${trimmedEmail} (including Spam/Promotions).`,
        variant: 'success',
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to send verification email.');
    } finally {
      setSending(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanCode = otpCode.replace(/\s+/g, '');
    if (cleanCode.length < 6) {
      setFormError('Enter the 6-digit verification code from your email.');
      return;
    }
    setVerifying(true);
    try {
      const user = await verifyEmailOtp(email, cleanCode);
      loginOperator(user.email);
      pushToast({
        title: 'Email Verified & Signed In',
        description: `Authenticated ${user.email} successfully.`,
        variant: 'success',
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid or expired verification code.');
    } finally {
      setVerifying(false);
    }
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
                  Sign in with Email Verification
                </h2>
                <p className="mt-1 text-xs text-white/75">
                  We&apos;ll send a real verification email / link to confirm your sign-in to
                  RAAHRAKSHAK.
                </p>
              </div>

              {!otpSent ? (
                <form onSubmit={(e) => void handleSendVerification(e)} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-medium text-white/90">
                      Gmail / Operator Email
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
                        placeholder="you@gmail.com"
                        className="h-10 w-full rounded-lg border border-white/20 bg-white/10 pl-9 pr-3 text-sm text-white placeholder:text-white/50 focus:border-[#E4FF97] focus:bg-white/15 focus:outline-none"
                      />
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
                    disabled={sending}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#E4FF97] px-4 text-sm font-semibold text-[#111111] shadow-sm transition-colors hover:bg-white disabled:opacity-60"
                  >
                    <span>{sending ? 'Sending Verification Email...' : 'Send Verification Email'}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleVerifyCode(e)} className="mt-6 space-y-4">
                  {statusMessage && (
                    <div className="flex items-start gap-2.5 rounded-lg border border-[#35E0C1]/45 bg-[#0E3A36]/55 px-3 py-2.5 text-xs text-white">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#35E0C1]" aria-hidden="true" />
                      <span>{statusMessage}</span>
                    </div>
                  )}

                  <div>
                    <label htmlFor="login-otp" className="block text-xs font-medium text-white/90">
                      6-Digit Email Code (optional if you click the email link)
                    </label>
                    <div className="relative mt-1.5">
                      <KeyRound
                        className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-white/60"
                        aria-hidden="true"
                      />
                      <input
                        id="login-otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={8}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="123456"
                        className="h-10 w-full rounded-lg border border-white/20 bg-white/10 pl-9 pr-3 font-mono text-sm tracking-widest text-white placeholder:text-white/40 focus:border-[#E4FF97] focus:bg-white/15 focus:outline-none"
                      />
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
                    disabled={verifying}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#E4FF97] px-4 text-sm font-semibold text-[#111111] shadow-sm transition-colors hover:bg-white disabled:opacity-60"
                  >
                    <span>{verifying ? 'Verifying...' : 'Verify Code & Sign In'}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setOtpSent(false);
                        setOtpCode('');
                        setFormError(null);
                        setStatusMessage(null);
                      }}
                      className="text-white/75 underline hover:text-white"
                    >
                      Change Email
                    </button>
                    <button
                      type="button"
                      disabled={sending}
                      onClick={(e) => void handleSendVerification(e)}
                      className="inline-flex items-center gap-1 text-[#E4FF97] hover:text-white disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      {sending ? 'Sending...' : 'Resend Email'}
                    </button>
                  </div>
                </form>
              )}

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
