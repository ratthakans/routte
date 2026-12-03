'use client';
// Title, description, canonical, hreflang and the og/twitter cards for one public page.
// React 19 hoists <title>, <meta> and <link> rendered anywhere into <head>, so the pages keep
// calling <PageMeta/> exactly as they did under react-helmet-async.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useWeb } from '@/compat/context';

const BASE = 'https://routte.to';
const OG_IMAGE = `${BASE}/og-image.png`;

const PageMeta = ({ path, title, description, image = OG_IMAGE, noindex, alternates, children }: {
  path: string; title: string; description: string; image?: string; noindex?: boolean; /** hreflang even on a noindex page (the pass pages, ready for indexing). */ alternates?: boolean; children?: ReactNode;
}) => {
  const { i18n } = useTranslation();
  const { lang, langs } = useWeb();
  const tail = path === '/' ? '' : path; // Next serves /en, not /en/
  const url = `${BASE}/${lang}${tail}`;
  const locale = i18n.language?.startsWith('th') ? 'th_TH' : i18n.language?.startsWith('zh') ? 'zh_CN' : 'en_US';
  const tag = (l: string) => (l === 'zh' ? 'zh-Hans' : l);
  return (
    <>
      <title>{title}</title>
      <meta name="description" content={description} />
      {!noindex && <link rel="canonical" href={url} />}
      {noindex && <meta name="robots" content="noindex" />}
      {(alternates || !noindex) && langs.map((l) => <link key={l} rel="alternate" hrefLang={tag(l)} href={`${BASE}/${l}${tail}`} />)}
      {(alternates || !noindex) && <link rel="alternate" hrefLang="x-default" href={langs.length > 1 ? `${BASE}${path}` : `${BASE}/${langs[0]}${tail}`} />}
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
    </>
  );
};

export default PageMeta;
