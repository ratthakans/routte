// One place that turns whatever a call threw or returned (a reason code, a
// Supabase/PostgREST error, a network failure) into a sentence in the staff
// member's language. Raw `error.message` is English prose from the server and
// must never reach a Thai counter screen.
import type { TFunction } from 'i18next';
import { reasonText } from '@/lib/merchant';

const PATTERNS: [RegExp, string][] = [
  [/invalid login credentials|invalid_credentials/i, 'invalidCredentials'],
  [/email not confirmed|email_not_confirmed/i, 'emailNotConfirmed'],
  [/already registered|already been registered|user_already_exists/i, 'userExists'],
  [/password should be|weak_password|at least \d+ characters/i, 'weakPassword'],
  [/rate limit|too many requests|over_request_rate_limit|over_email_send_rate_limit/i, 'rateLimited'],
  [/failed to fetch|networkerror|network request failed|load failed|offline|timeout|timed out/i, 'network'],
  [/not signed in|not_signed_in|jwt|unauthenticated|session.*(expired|missing)/i, 'notSignedIn'],
  [/invalid_value/i, 'invalidValue'],
  [/invalid_override/i, 'invalidOverride'],
  [/not_deleted/i, 'notDeleted'],
  [/otp.*(expired|invalid)|token has expired|token_expired|invalid.*token/i, 'codeInvalid'],
];

/** `fallbackKey` (a full i18n key) is used when nothing recognisable matches. */
export function errorText(t: TFunction, err: unknown, fallbackKey = 'merchant.errors.generic'): string {
  const e = err as { code?: unknown; message?: unknown; error?: unknown } | string | null | undefined;
  const raw = typeof e === 'string' ? e : String(e?.code ?? e?.error ?? e?.message ?? '');
  const msg = typeof e === 'string' ? e : String(e?.message ?? raw);
  const known = reasonText(t as (k: string) => string, raw) || reasonText(t as (k: string) => string, msg);
  if (known) return known;
  for (const [re, key] of PATTERNS) if (re.test(raw) || re.test(msg)) return t(`merchant.errors.${key}`);
  return t(fallbackKey);
}
