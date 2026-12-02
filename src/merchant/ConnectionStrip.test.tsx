import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import '@/i18n';
import i18n from '@/i18n';
import ConnectionStrip from './ConnectionStrip';

describe('ConnectionStrip', () => {
  afterEach(cleanup);

  it('shows nothing online, the offline strip when the network drops, and "back online" after', async () => {
    await i18n.changeLanguage('en');
    render(<ConnectionStrip />);
    expect(screen.queryByRole('status')).toBeNull();
    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(screen.getByRole('status').textContent).toContain(i18n.t('merchant.conn.offline'));
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(screen.getByRole('status').textContent).toContain(i18n.t('merchant.conn.backOnline'));
  });
});
