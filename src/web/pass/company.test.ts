import { describe, it, expect, vi, afterEach } from 'vitest';

describe('seller details', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
  const load = async (vars: Record<string, string>) => {
    vi.resetModules();
    for (const k of ['NAME', 'TAX_ID', 'SUPPORT_EMAIL']) vi.stubEnv(`VITE_OPERATOR_${k}`, vars[k] ?? '');
    return import('./company');
  };
  it('are placeholders until the variables are set', async () => {
    const { COMPANY, isTodo } = await load({});
    expect([COMPANY.name, COMPANY.taxId, COMPANY.supportEmail].every(isTodo)).toBe(true);
  });
  it('come from the environment', async () => {
    const { COMPANY } = await load({ NAME: ' a ', TAX_ID: 'b', SUPPORT_EMAIL: 's@example.com' });
    expect(COMPANY).toEqual({ name: 'a', country: 'Thailand', taxId: 'b', supportEmail: 's@example.com' });
  });
});
