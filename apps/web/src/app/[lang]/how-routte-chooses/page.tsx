import HowRoutteChooses from '@/views/legal/HowRoutteChooses';
import WebShell from '@/web/WebShell';

export const dynamicParams = false;
export const generateStaticParams = () => [{ lang: 'th' }, { lang: 'en' }];

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return <WebShell lang={lang} route="how-routte-chooses"><HowRoutteChooses /></WebShell>;
}
