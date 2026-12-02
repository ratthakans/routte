import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import i18n from '@/i18n';

vi.mock('@/lib/haptic', () => ({ haptic: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(), from: vi.fn(), channel: vi.fn(), removeChannel: vi.fn() } }));

import PassToday from './PassToday';

describe('PassToday (mock mode, contract v2 shapes)', () => {
  beforeEach(async () => { vi.stubEnv('VITE_PASS_MOCK', '1'); await i18n.changeLanguage('en'); });
  afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

  it('shows what to serve big, the counts, and a redemption arriving live', async () => {
    render(<PassToday poiId="p1" onOpenHistory={() => {}} />);
    expect((await screen.findAllByText(/One pour-over coffee/)).length).toBeGreaterThan(0);
    expect(screen.getByText(/Iced pulled tea/)).toBeTruthy();
    expect(screen.getByText('1 served today · 4 passes still to come')).toBeTruthy();
    expect(screen.getByText(/Worth ฿180/)).toBeTruthy();
    fireEvent.click(screen.getByText(i18n.t('merchant.pass.simulate')));
    await waitFor(() => expect(screen.getByText('2 served today · 3 passes still to come')).toBeTruthy());
    expect(screen.getByText(/Worth ฿360/)).toBeTruthy();
    // no guest names anywhere: the server sends none
    expect(screen.queryByText(/Anna|Tom/)).toBeNull();
  });

  it('opens history and statement', async () => {
    const open = vi.fn();
    render(<PassToday poiId="p1" onOpenHistory={open} />);
    fireEvent.click(await screen.findByText(i18n.t('merchant.pass.historyAndStatement')));
    expect(open).toHaveBeenCalled();
  });
});
