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
      ...langRules('/pass/:slug', (l) => `/${l}/pass/:slug`),
      { source: '/welcome', destination: '/', permanent: true },
      { source: '/chiang-mai-live', destination: '/launch', permanent: true },
    ];
  },
  async rewrites() {
    // One static shell serves every wallet link; the token never reaches the server's page code.
    return [
      { source: '/pass/w/:token', destination: '/pass/w/_' },
      { source: '/:lang(th|en)/pass/w/:token', destination: '/pass/w/_' },
    ];
  },
  async headers() {
    return [{
      // The wallet link carries the secret token: no caching, no indexing, no Referer.
      source: '/:prefix(th|en)?/pass/w/:token',
      headers: [
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'Cache-Control', value: 'private, no-store' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
      ],
    }, {
      source: '/((?!pass/w/|th/pass/w/|en/pass/w/).*)',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), bluetooth=(), serial=(), hid=(), browsing-topics=()' },
      ],
    }];
  },
};

export default config;
