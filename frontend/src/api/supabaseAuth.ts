/**
 * Lightweight Supabase Auth REST helper for Email Verification (OTP + Magic Link).
 * Uses ONLY the public publishable client key (safe for browser apps; never service_role).
 */

const SUPABASE_URL = (
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ||
  'https://xvqbfwefbzvnilomptlv.supabase.co'
).replace(/\/+$/, '');

const SUPABASE_PUBLIC_KEY =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
  'sb_publishable_TrxrLm5Js467bodXpAtHtA_FHEFgq7B';

export interface VerifiedEmailUser {
  email: string;
  id?: string;
}

function authHeaders(bearerToken?: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_PUBLIC_KEY,
    ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
  };
}

function parseAuthError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const p = payload as { msg?: string; message?: string; error_description?: string; error?: string };
  return p.msg || p.message || p.error_description || p.error || fallback;
}

export async function sendEmailOtp(email: string): Promise<void> {
  const redirectTo = typeof window !== 'undefined' ? window.location.origin : '';
  const url = `${SUPABASE_URL}/auth/v1/otp${redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : ''}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      create_user: true,
    }),
  });
  if (!res.ok) {
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      // ignore
    }
    if (res.status === 429) {
      throw new Error(
        'Email rate limit reached (Supabase default SMTP allows ~3–4 emails/hr). Please wait a bit or use Demo Access.'
      );
    }
    throw new Error(parseAuthError(body, 'Unable to send verification email.'));
  }
}

export async function verifyEmailOtp(email: string, code: string): Promise<VerifiedEmailUser> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanCode = code.replace(/\s+/g, '');

  // Try 'email' first (existing users), then 'signup' (first-time verification) if needed
  const attempts: Array<'email' | 'magiclink' | 'signup'> = ['email', 'signup', 'magiclink'];
  let lastMsg = 'Invalid or expired verification code.';

  for (const type of attempts) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        type,
        email: cleanEmail,
        token: cleanCode,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { user?: { id?: string; email?: string } };
      return {
        email: data.user?.email || cleanEmail,
        id: data.user?.id,
      };
    }
    try {
      const errBody = await res.json();
      lastMsg = parseAuthError(errBody, lastMsg);
    } catch {
      // ignore
    }
  }

  throw new Error(lastMsg);
}

/**
 * Checks URL hash for a Supabase magic-link access token (`#access_token=...`),
 * verifies it against `/auth/v1/user`, and cleans the hash from the URL bar.
 */
export async function consumeMagicLinkFromUrl(): Promise<VerifiedEmailUser | null> {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  if (!hash.includes('access_token=')) return null;

  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const accessToken = params.get('access_token');
  if (!accessToken) return null;

  // Clean token out of URL bar immediately
  try {
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
  } catch {
    // ignore
  }

  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: 'GET',
    headers: authHeaders(accessToken),
  });
  if (!res.ok) return null;
  const user = (await res.json()) as { id?: string; email?: string };
  if (!user.email) return null;
  return { email: user.email, id: user.id };
}
