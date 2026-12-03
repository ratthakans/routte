import { notFound } from 'next/navigation';
import PassSalesPage from '@/views/pass/PassSalesPage';
import WebShell from '@/web/WebShell';
import { SAMPLE_SLUG } from '@/web/pass/slugs';
import { getRouteServer, listRoutesServer } from '@/lib/passServer';

// Routes come from the backend: known ones are prerendered, new ones (built in admin) render on first request and are
// regenerated every few minutes. An unknown slug is a real 404. The sample route is never rendered here.
export const dynamicParams = true;
export const revalidate = 300; // seconds; must be a literal (keep in step with REVALIDATE_S)

export async function generateStaticParams() {
  const routes = await listRoutesServer();
  return ['th', 'en', 'zh'].flatMap((lang) => routes.map((r) => ({ lang, slug: String(r.slug) })));
}

export default async function Page({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang, slug } = await params;
  if (lang !== 'th' && lang !== 'en' && lang !== 'zh') notFound();
  // `sample` is the preview route: a client-only shell that shows the sample with ?mock=1 and is "not found" without it.
  const route = slug === SAMPLE_SLUG ? null : await getRouteServer(slug);
  if (!route && slug !== SAMPLE_SLUG) notFound();
  return <WebShell lang={lang} route="pass"><PassSalesPage initial={route} /></WebShell>;
}
