import path from 'node:path';
import type { NextConfig } from 'next';

// Same language redirects the Vite site has in vercel.json: `/` and the old unprefixed URLs go to
// /th or /en by the routte-lang cookie, then Accept-Language, then English.
const BOTH = 'privacy|terms|support|how-routte-chooses|launch';
const EN_ONLY = 'data|data-terms|chiang-mai-day-trip-ai|personalized-travel-itinerary|ai-trip-planner-thailand|bangkok-itinerary-ai|lampang-things-to-do';

const langRules = (source: string, dest: (l: string) => string) => [
  { source, has: [{ type: 'cookie' as const, key: 'routte-lang', value: 'th' }], destination: dest('th'), permanent: false },
  { source, has: [{ type: 'cookie' as const, key: 'routte-lang', value: 'en' }], destination: dest('en'), permanent: false },
  { source, has: [{ type: 'header' as const, key: 'accept-language', value: '^\\s*th.*' }], destination: dest('th'), permanent: false },
  { source, destination: dest('en'), permanent: false },
];

// Carried over from the Vite site's vercel.json (the non-admin hosts), report-only like there. Differences: Next
// injects inline scripts for hydration, so script-src needs 'unsafe-inline' (a nonce policy would force every page
// to render dynamically); everything else is the same list. Tighten after watching the reports.
const SUPABASE = 'https://hykhcatdsydtdhtgwrrb.supabase.co';
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob:",
  `connect-src 'self' ${SUPABASE} wss://hykhcatdsydtdhtgwrrb.supabase.co`,
  'frame-src \'self\' https://checkout.stripe.com https://js.stripe.com',
  "form-action 'self' https://checkout.stripe.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: { root: path.join(__dirname) },
  experimental: { globalNotFound: true },
  trailingSlash: false,
  async redirects() {
    return [
      ...langRules('/', (l) => `/${l}`),
      ...langRules(`/:path(${BOTH})`, (l) => `/${l}/:path`),
      { source: `/:path(${EN_ONLY})`, destination: '/en/:path', permanent: false },
      { source: `/th/:path(${EN_ONLY})`, destination: '/en/:path', permanent: false },
      // Chinese exists for the pass pages only (cookie or device language), everything else stays th/en.
      { source: '/pass/:slug', has: [{ type: 'cookie' as const, key: 'routte-lang', value: 'zh' }], destination: '/zh/pass/:slug', permanent: false },
      { source: '/pass/:slug', missing: [{ type: 'cookie' as const, key: 'routte-lang' }], has: [{ type: 'header' as const, key: 'accept-language', value: '^\\s*zh.*' }], destination: '/zh/pass/:slug', permanent: false },
      ...langRules('/pass/:slug', (l) => `/${l}/pass/:slug`),
      { source: '/zh', destination: '/en', permanent: false },
      { source: `/zh/:path(${BOTH}|${EN_ONLY}|app)`, destination: '/en/:path', permanent: false },
      { source: '/welcome', destination: '/', permanent: true },
      { source: '/chiang-mai-live', destination: '/launch', permanent: true },
    ];
  },
  async rewrites() {
    // One static shell serves every wallet link; the token never reaches the server's page code.
    return [
      { source: '/pass/w/:token', destination: '/pass/w/_' },
      { source: '/:lang(th|en|zh)/pass/w/:token', destination: '/pass/w/_' },
    ];
  },
  async headers() {
    return [{
      // The wallet link carries the secret token: no caching, no indexing, no Referer.
      source: '/:prefix(th|en|zh)?/pass/w/:token',
      headers: [
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'Cache-Control', value: 'private, no-store' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        { key: 'Content-Security-Policy-Report-Only', value: CSP },
      ],
    }, {
      source: '/fonts/(.*)',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
    }, {
      source: '/((?!pass/w/|th/pass/w/|en/pass/w/|zh/pass/w/).*)',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        { key: 'Content-Security-Policy-Report-Only', value: CSP },
        { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), bluetooth=(), serial=(), hid=(), browsing-topics=()' },
      ],
    }];
  },
};

export default config;
