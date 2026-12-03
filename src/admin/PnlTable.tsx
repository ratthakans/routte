import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { channelPnl, thb, satangFromBaht } from '@/admin/passApi';

/** What Routte keeps on one pass, per sales channel. Card fees are an assumption you can change. */
export const PnlTable = ({ priceSatang, merchantSatang }: { priceSatang: number; merchantSatang: number }) => {
  const [feePct, setFeePct] = useState('3.65');
  const [feeFixed, setFeeFixed] = useState('0');
  const rows = channelPnl(priceSatang, merchantSatang, Math.round((Number(feePct) || 0) * 100), satangFromBaht(feeFixed));
  return (
    <section className="rounded-xl border hairline surface-1 p-4 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-semibold text-sm">Margin per channel (one pass)</h3>
          <p className="text-xs text-muted-foreground">Price − merchant budget − channel commission − card fee. Before refunds and unredeemed stops.</p>
        </div>
        <div className="flex gap-2">
          <label className="text-[11px] text-muted-foreground">Card fee %<Input className="w-24 h-8" type="number" step="0.01" min={0} value={feePct} onChange={(e) => setFeePct(e.target.value)} /></label>
          <label className="text-[11px] text-muted-foreground">+ fixed ฿<Input className="w-24 h-8" type="number" step="0.5" min={0} value={feeFixed} onChange={(e) => setFeeFixed(e.target.value)} /></label>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="text-muted-foreground text-left"><tr>
            <th className="py-1.5 pr-3">Channel</th><th className="py-1.5 pr-3 text-right">Price</th><th className="py-1.5 pr-3 text-right">Merchants</th>
            <th className="py-1.5 pr-3 text-right">Commission</th><th className="py-1.5 pr-3 text-right">Card fee</th><th className="py-1.5 text-right">Routte margin</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t hairline">
                <td className="py-1.5 pr-3">{r.label}{r.commissionBp ? ` · ${r.commissionBp / 100}%` : ''}</td>
                <td className="py-1.5 pr-3 text-right">{thb(r.priceSatang)}</td>
                <td className="py-1.5 pr-3 text-right">−{thb(r.merchantSatang)}</td>
                <td className="py-1.5 pr-3 text-right">{r.commissionSatang ? `−${thb(r.commissionSatang)}` : '—'}</td>
                <td className="py-1.5 pr-3 text-right">−{thb(r.feeSatang)}</td>
                <td className={`py-1.5 text-right font-semibold ${r.marginSatang < 0 ? 'text-destructive' : ''}`}>{thb(r.marginSatang)} <span className="text-muted-foreground font-normal">({r.marginPct}%)</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted-foreground">The 3.65% default is an assumption: set it to the rate on your Stripe account (foreign cards usually cost more).</p>
    </section>
  );
};
