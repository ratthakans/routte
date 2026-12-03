import DataPage from '@/web/DataPage';
import WebShell from '@/web/WebShell';

export const dynamicParams = false;
export const generateStaticParams = () => [{ lang: 'en' }];

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return <WebShell lang={lang} route="data"><DataPage /></WebShell>;
}
