import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import i18n from '@/i18n';

const { resetPasswordForEmail, signUp, resend } = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(async () => ({ error: null })),
  signUp: vi.fn(async () => ({ data: { session: null }, error: null })),
  resend: vi.fn(async () => ({ error: null })),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), rpc: vi.fn(), auth: { getSession: async () => ({ data: { session: null } }), resetPasswordForEmail, signUp, resend, signInWithPassword: vi.fn() } },
}));
vi.mock('@/lib/merchant', async (orig) => ({ ...(await orig<Record<string, unknown>>()), getMyVenues: vi.fn(async () => []) }));

import MerchantLogin from './MerchantLogin';

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;
const renderLogin = () => render(
  <MemoryRouter initialEntries={['/login']}>
    <Routes><Route path="/login" element={<MerchantLogin />} /><Route path="*" element={<Where />} /></Routes>
  </MemoryRouter>,
);

describe('MerchantLogin account basics', () => {
  beforeEach(async () => { vi.clearAllMocks(); await i18n.changeLanguage('en'); });
  afterEach(cleanup);

  it('has autofill attributes on the email and password fields', () => {
    renderLogin();
    expect(screen.getByLabelText(i18n.t('merchant.login.email')).getAttribute('autocomplete')).toBe('email');
    expect(screen.getByLabelText(i18n.t('merchant.login.password')).getAttribute('autocomplete')).toBe('current-password');
  });

  it('forgot password sends a reset email to the web origin and moves to the reset screen', async () => {
    renderLogin();
    fireEvent.click(screen.getByText(i18n.t('merchant.login.forgotPassword')));
    fireEvent.change(screen.getByLabelText(i18n.t('merchant.login.email')), { target: { value: 'owner@cafe.test' } });
    fireEvent.click(screen.getByRole('button', { name: i18n.t('merchant.login.resetSend') }));
    await waitFor(() => expect(resetPasswordForEmail).toHaveBeenCalledTimes(1));
    const [email, opts] = resetPasswordForEmail.mock.calls[0] as unknown as [string, { redirectTo: string }];
    expect(email).toBe('owner@cafe.test');
    expect(opts.redirectTo).toMatch(/^https?:\/\/.+\/\?reset=1$/);
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/reset'));
  });

  it('shows a check-your-email screen after sign up, with resend', async () => {
    renderLogin();
    fireEvent.click(screen.getByText(i18n.t('merchant.login.newHere')));
    fireEvent.change(screen.getByLabelText(i18n.t('merchant.login.email')), { target: { value: 'new@cafe.test' } });
    fireEvent.change(screen.getByLabelText(i18n.t('merchant.login.password')), { target: { value: 'longenough1' } });
    fireEvent.click(screen.getByRole('button', { name: i18n.t('merchant.common.createAccount') }));
    await screen.findByText(i18n.t('merchant.login.checkEmailTitle'));
    expect(screen.getByText(/new@cafe\.test/)).toBeTruthy();
    fireEvent.click(screen.getByText(i18n.t('merchant.login.resend')));
    await waitFor(() => expect(resend).toHaveBeenCalledWith({ type: 'signup', email: 'new@cafe.test' }));
  });
});
