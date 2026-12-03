'use client';
export interface StaffCardProps {
  /** Thai line, for the person behind the counter. */
  th?: string;
  /** English line, for venues with foreign staff. */
  en?: string;
  className?: string;
}

/**
 * The "for staff" card under a redeem code. Deliberately not translated and
 * deliberately Thai-first: it is for the person behind the counter, not the
 * person holding the phone. Every venue is in Thailand, so a visitor running
 * the app in English still needs this line to be readable by Thai staff; the
 * English under it is for venues with foreign staff.
 *
 * Pass `th` / `en` when the instruction differs (e.g. "watch the guest tap"
 * instead of "scan this in the Merchant app").
 */
export default function StaffCard({
  th = 'สแกนรหัสนี้ในแอป Routte Merchant เพื่อใช้สิทธิ์ลูกค้า',
  en = 'Scan this in the Routte Merchant app to apply the member’s perk.',
  className = '',
}: StaffCardProps) {
  return (
    <div className={`rounded-2xl border border-accent/30 bg-accent/10 px-4 py-3 max-w-[300px] mx-auto ${className}`}>
      <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1.5">
        สำหรับพนักงาน · FOR STAFF
      </p>
      <p className="text-[13px] font-semibold text-foreground leading-snug">{th}</p>
      <p className="text-[11px] text-muted-foreground leading-snug mt-1">{en}</p>
    </div>
  );
}
