// Standalone landing for Stripe Checkout redirects. Stripe requires an https
// return URL, but the in-app browser (native) and the app-only wall make the
// real /profile etc. unusable as a return target — this page is web-safe (it's
// in WEB_OK), shows a friendly result, and the native app closes the sheet +
// refetches on `browserFinished`, so nothing here needs the app session.
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

export default function PayReturn() {
  const [params] = useSearchParams();
  const status = params.get('status') === 'cancel' ? 'cancel' : 'ok';

  const { title, sub } = useMemo(() => {
    if (status === 'cancel') {
      return { title: 'ยกเลิกแล้ว', sub: 'ยังไม่มีการตัดเงิน กลับไปที่แอปเพื่อลองใหม่ได้เลย' };
    }
    return { title: 'สำเร็จ', sub: 'เรียบร้อยแล้ว — ปิดหน้านี้แล้วกลับไปที่แอป Routte ได้เลย' };
  }, [status]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-6 safe-area-top">
      <div className="w-full max-w-sm text-center flex flex-col items-center gap-5">
        <div
          className={`w-16 h-16 rounded-2xl flex items-center justify-center text-3xl ${
            status === 'ok' ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground'
          }`}
          aria-hidden
        >
          {status === 'ok' ? '✓' : '×'}
        </div>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-display font-bold text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">{sub}</p>
        </div>
        <p className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground/60">
          Routte · Secure checkout by Stripe
        </p>
      </div>
    </div>
  );
}
