import Terms from '@/views/legal/Terms';
import WebShell from '@/web/WebShell';

export const dynamicParams = false;
export const generateStaticParams = () => [{ lang: 'th' }, { lang: 'en' }];

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return <WebShell lang={lang} route="terms"><Terms /></WebShell>;
}
