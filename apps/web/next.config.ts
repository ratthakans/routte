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
      { source: '/pass/:slug', destination: '/en/pass/:slug', permanent: false },
      { source: '/th/pass/:slug', destination: '/en/pass/:slug', permanent: false },
      { source: '/welcome', destination: '/', permanent: true },
      { source: '/chiang-mai-live', destination: '/launch', permanent: true },
    ];
  },
  async headers() {
    return [{
      source: '/(.*)',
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
