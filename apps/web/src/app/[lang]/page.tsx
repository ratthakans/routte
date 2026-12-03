import Landing from '@/views/Landing';
import WebShell from '@/web/WebShell';
import { listRoutesServer } from '@/lib/passServer';

export const dynamicParams = false;
export const revalidate = 300; // seconds; must be a literal (keep in step with REVALIDATE_S) // the route picker reads the live catalogue
export const generateStaticParams = () => [{ lang: 'th' }, { lang: 'en' }];

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const routes = await listRoutesServer();
  return <WebShell lang={lang} route="home"><Landing routes={routes} /></WebShell>;
}
