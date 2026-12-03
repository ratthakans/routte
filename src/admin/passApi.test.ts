import { describe, it, expect, beforeAll, vi } from 'vitest';
import { passApi, routeTotals, thb, satangFromBaht, bpFromPct, pctFromBp, refUrl, channelPnl } from '@/admin/passApi';

describe('channel P&L', () => {
  it('takes merchants, commission and card fee off the price, per channel', () => {
    const rows = channelPnl(129000, 72000, 365, 0);
    const by = Object.fromEntries(rows.map((r) => [r.key, r]));
    expect(by.direct.feeSatang).toBe(4709);                      // 3.65% of ฿1,290, rounded
    expect(by.direct.marginSatang).toBe(129000 - 72000 - 4709);
    expect(by.hotel.commissionSatang).toBe(19350);
    expect(by.ota.commissionSatang).toBe(25800);
    expect(by.ota.marginSatang).toBe(129000 - 72000 - 25800 - 4709);
    expect(rows.map((r) => r.commissionBp)).toEqual([0, 1500, 500, 1500, 2000]);
  });
});

describe('money and totals', () => {
  it('formats satang once', () => {
    expect(thb(129000)).toBe('฿1,290');
    expect(thb(19350)).toBe('฿193.50');
    expect(satangFromBaht('12.5')).toBe(1250);
    expect(bpFromPct('15')).toBe(1500);
    expect(pctFromBp(500)).toBe('5');
  });
  it('mirrors the server go-live rules', () => {
    const route = { price_satang: 129000, store_value_satang: 155000, kind: 'full' as const };
    const stop = (v: number, b: number) => ({ poi_id: 'p', store_value_satang: v, merchant_budget_satang: b });
    const ok = routeTotals(route, [stop(40000, 18000), stop(35000, 18000), stop(40000, 18000), stop(40000, 18000)]);
    expect(ok.ready).toBe(true);
    expect(routeTotals(route, [stop(40000, 18000)]).ready).toBe(false);
    expect(routeTotals(route, [stop(40000, 40000), stop(35000, 40000), stop(40000, 40000), stop(40000, 40000)]).checks.find((c) => c.key === 'budget')?.ok).toBe(false);
  });
  it('builds the partner QR link', () => {
    expect(refUrl('old-town', 'sino')).toBe('https://routte.to/pass/old-town?ref=sino');
  });
});

describe('sample-data flows (mock mode mirrors the server)', () => {
  beforeAll(() => { vi.stubEnv('VITE_ADMIN_PASS_MOCK', '1'); });

  it('tax mode decides whether a juristic partner gets WHT', async () => {
    await passApi.setTaxMode('individual');
    const a = await passApi.buildRun('partner', '2000-01-01', '2100-01-01');
    const lines = await passApi.listLines(a.run_id);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every((l) => l.wht_satang === 0)).toBe(true);
    await passApi.setTaxMode('company');
    const b = await passApi.buildRun('partner', '2000-01-02', '2100-01-01');
    expect((await passApi.listLines(b.run_id)).some((l) => l.wht_satang > 0)).toBe(false); // already earned in the first run
    await passApi.setTaxMode('individual');
  });

  it('a refund after the run is locked queues a clawback for the next run', async () => {
    const run = (await passApi.listRuns()).find((r) => r.payee_kind === 'partner' && r.period_start === '2000-01-01')!;
    await passApi.setRunStatus(run, 'locked');
    const orders = await passApi.listOrders('', 'paid', 10, 0);
    const o = orders.rows.find((r) => r.ref_code === 'sino')!;
    await passApi.refundOrder(o.id, undefined, 'test refund');
    const next = await passApi.buildRun('partner', '2000-01-03', '2100-01-01');
    const lines = await passApi.listLines(next.run_id);
    const claw = lines.filter((l) => l.kind === 'clawback');
    expect(claw.length).toBe(1);
    expect(claw[0].amount_satang).toBeLessThan(0);
  });

  it('void needs a reason; a voided stop can be redeemed by hand', async () => {
    const { rows } = await passApi.listOrders('', 'paid', 10, 0);
    const o = rows.find((r) => r.ref_code === 'klook')!;
    const reds = await passApi.listRedemptions(o.id);
    await expect(passApi.voidRedemption(reds[0].id, '  ')).rejects.toThrow('reason_required');
    await passApi.voidRedemption(reds[0].id, 'wrong tap');
    await passApi.manualRedeem(o.id, reds[0].stop_id, 'phone failed');
    const after = await passApi.listRedemptions(o.id);
    expect(after[0].status).toBe('confirmed');
    expect(after[0].manual).toBe(true);
  });

  it('a sold route refuses structural changes but takes new text', async () => {
    const [route] = await passApi.listRoutes();
    const stops = await passApi.listStops(route.id);
    await expect(passApi.saveRoute({ ...route, price_satang: 99000 }, stops)).rejects.toThrow('route_locked');
    await expect(passApi.saveRoute(route, [stops[1], stops[0], stops[2], stops[3]])).rejects.toThrow('route_locked');
    const saved = await passApi.saveRoute({ ...route, blurb_en: 'New words' }, stops);
    expect(saved.blurb_en).toBe('New words');
  });

  it('hiding a guestbook note needs a reason and can be undone', async () => {
    await expect(passApi.setNoteStatus('n2', 'hidden', '')).rejects.toThrow('reason_required');
    await passApi.setNoteStatus('n2', 'hidden', 'phone number');
    expect((await passApi.listNotes('hidden', 50)).rows.map((n) => n.id)).toContain('n2');
    await passApi.setNoteStatus('n2', 'visible');
    expect((await passApi.listNotes('hidden', 50)).total).toBe(0);
  });

  it('partner report: payable is commission less what has been paid', async () => {
    const rows = await passApi.partnerSalesReport('2000-01-01', '2100-01-01');
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.payable_satang).toBe(r.commission_satang - r.paid_satang);
  });

  it('a draft route can swap stops and take a new stop at the front', async () => {
    const [live] = await passApi.listRoutes();
    const base = await passApi.listStops(live.id);
    const draft = await passApi.saveRoute({ ...live, id: '', slug: 'reorder-test' }, base.slice(0, 3).map((s) => ({ ...s, id: '' })));
    const [a, b, c] = await passApi.listStops(draft.id);
    await passApi.saveRoute(draft, [b, a, c]);
    expect((await passApi.listStops(draft.id)).map((s) => s.id)).toEqual([b.id, a.id, c.id]);
    await passApi.saveRoute(draft, [{ ...base[3], id: '' }, b, a, c]);
    const after = await passApi.listStops(draft.id);
    expect(after.map((s) => s.position)).toEqual([1, 2, 3, 4]);
    expect(after.slice(1).map((s) => s.id)).toEqual([b.id, a.id, c.id]);
  });

  it('sales start closed and the switch is recorded', async () => {
    expect((await passApi.getSettings()).sales_open).toBe(false);
    await passApi.setSalesOpen(true);
    expect((await passApi.getSettings()).sales_open).toBe(true);
    expect((await passApi.audit('pass_settings', 'sales_open')).length).toBeGreaterThan(0);
    await passApi.setSalesOpen(false);
  });
});
