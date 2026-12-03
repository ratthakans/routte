import PersonalizedItinerary from '@/views/seo/PersonalizedItinerary';
import WebShell from '@/web/WebShell';

export const dynamicParams = false;
export const generateStaticParams = () => [{ lang: 'en' }];

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return <WebShell lang={lang} route="seo-personalized"><PersonalizedItinerary /></WebShell>;
}
