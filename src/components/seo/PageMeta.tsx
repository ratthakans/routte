import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

const BASE = 'https://routte.to';
const OG_IMAGE = `${BASE}/og-image.png`;

/**
 * Set by the prerendered public site, where the language is the first URL segment
 * (/en/…, /th/…). PageMeta then points the canonical at the prefixed URL and adds
 * hreflang alternates + x-default. The member app has no provider and is unchanged.
 */
export const WebLangContext = createContext<{ lang: 'th' | 'en'; langs: ('th' | 'en')[] } | null>(null);

/**
 * Title, description, canonical and the og/twitter cards for one public page.
 *
 * index.html carries the same tags for "/" (what a crawler that never runs JS
 * sees); they are marked data-rh there, so Helmet replaces them rather than
 * adding a second, contradicting set.
 */
const PageMeta = ({ path, title, description, image = OG_IMAGE, noindex, children }: {
  /** Path on routte.to, e.g. "/privacy". */
  path: string;
  title: string;
  description: string;
  image?: string;
  noindex?: boolean;
  /** Extra head tags, e.g. a JSON-LD script. */
  children?: ReactNode;
}) => {
  const { i18n } = useTranslation();
  const web = useContext(WebLangContext);
  const url = web ? `${BASE}/${web.lang}${path === '/' ? '/' : path}` : `${BASE}${path}`;
  const locale = i18n.language?.startsWith('th') ? 'th_TH' : 'en_US';
  return (
    <Helmet>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />
      {web && !noindex && web.langs.map((l) => <link key={l} rel="alternate" hrefLang={l} href={`${BASE}/${l}${path === '/' ? '/' : path}`} />)}
      {web && !noindex && <link rel="alternate" hrefLang="x-default" href={web.langs.length > 1 ? `${BASE}${path}` : `${BASE}/${web.langs[0]}${path === '/' ? '/' : path}`} />}
      {noindex && <meta name="robots" content="noindex" />}
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="Routte" />
      <meta property="og:locale" content={locale} />
      <meta property="og:url" content={url} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={image} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={image} />
      {children}
    </Helmet>
  );
};

export default PageMeta;
