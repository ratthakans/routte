import { describe, it, expect, afterAll } from 'vitest';
import i18n from '@/i18n';
import { errorText } from './errors';

const t = i18n.t.bind(i18n) as unknown as Parameters<typeof errorText>[0];

describe('errorText', () => {
  afterAll(() => { void i18n.changeLanguage('th'); });

  it('maps server prose and codes to the staff language, never the raw English', async () => {
    await i18n.changeLanguage('th');
    const raw = 'Invalid login credentials';
    const out = errorText(t, new Error(raw));
    expect(out).toBe(i18n.t('merchant.errors.invalidCredentials'));
    expect(out).not.toContain(raw);
    expect(errorText(t, { code: 'over_request_rate_limit' })).toBe(i18n.t('merchant.errors.rateLimited'));
    expect(errorText(t, 'not_signed_in')).toBe(i18n.t('merchant.errors.notSignedIn'));
    expect(errorText(t, new TypeError('Failed to fetch'))).toBe(i18n.t('merchant.errors.network'));
  });

  it('uses the scan reason strings for redemption codes', async () => {
    await i18n.changeLanguage('en');
    expect(errorText(t, 'limit_reached')).toBe(i18n.t('merchant.scan.reason.limit_reached'));
  });

  it('falls back to the caller key, then to the generic message, for unknown errors', async () => {
    await i18n.changeLanguage('en');
    expect(errorText(t, new Error('pq: weird internal thing'), 'merchant.place.saveFailed')).toBe(i18n.t('merchant.place.saveFailed'));
    expect(errorText(t, undefined)).toBe(i18n.t('merchant.errors.generic'));
  });
});
