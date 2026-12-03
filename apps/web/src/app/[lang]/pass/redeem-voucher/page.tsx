import { notFound } from 'next/navigation';
import VoucherPage from '@/views/pass/VoucherPage';
import WebShell from '@/web/WebShell';
import { OTA_HANDOFF } from '@/web/flags';

// /<lang>/pass/redeem-voucher — behind NEXT_PUBLIC_OTA_HANDOFF (off): a real 404 until the flag is on.
export const dynamicParams = false;
export const generateStaticParams = () => [{ lang: 'th' }, { lang: 'en' }, { lang: 'zh' }];

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  if (!OTA_HANDOFF) notFound();
  const { lang } = await params;
  return <WebShell lang={lang} route="voucher"><VoucherPage /></WebShell>;
}
