import PassSalesPage from '@/views/pass/PassSalesPage';
import WebShell from '@/web/WebShell';
import { PASS_SLUGS } from '@/web/pass/slugs';

export const dynamicParams = false;
// Known slugs are prerendered (with the sample as first paint); the live route replaces it in the browser.
export const generateStaticParams = () => ['th', 'en'].flatMap((lang) => PASS_SLUGS.map((slug) => ({ lang, slug })));

export default async function Page({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang } = await params;
  return <WebShell lang={lang} route="pass"><PassSalesPage /></WebShell>;
}
