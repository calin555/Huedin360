import type { NextConfig } from 'next';

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;

const config: NextConfig = {
  poweredByHeader: false,
  images: supabase
    ? { remotePatterns: [{ protocol: supabase.protocol.replace(':', '') as 'http' | 'https', hostname: supabase.hostname, pathname: '/storage/v1/object/public/media/**' }] }
    : undefined,
  // Fontul din PDF este citit de pe disc la rulare.
  outputFileTracingIncludes: { '/api/**': ['./assets/*.ttf'] },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(self), microphone=(self), payment=()' },
        ],
      },
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    ];
  },
};
export default config;
