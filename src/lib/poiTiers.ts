export type Tier = 'standard' | 'pro' | 'premium';

export const TIER_CONFIG: Record<Tier, { months: number; priceTHB: number; boost: number; label: string }> = {
  standard: { months: 1, priceTHB: 500, boost: 0, label: 'Standard' },
  pro: { months: 3, priceTHB: 1500, boost: 5, label: 'Pro' },
  premium: { months: 6, priceTHB: 2500, boost: 15, label: 'Premium' },
};

export const computeExpiry = (tier: Tier, from = new Date()): Date => {
  const d = new Date(from);
  d.setMonth(d.getMonth() + TIER_CONFIG[tier].months);
  return d;
};

export const daysUntil = (iso: string): number => {
  return Math.ceil((new Date(iso).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
};
