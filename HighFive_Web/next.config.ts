import type { NextConfig } from "next";

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self' blob: https://*.supabase.co",
  "worker-src 'self' blob:",
].join("; ");

const nextConfig: NextConfig = {
  turbopack: {
    resolveAlias: {
      "@mediapipe/hands": "./app/vendor/HighFive_mediapipeHands.ts",
    },
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        {key: "Content-Security-Policy", value: contentSecurityPolicy},
        {key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), browsing-topics=()"},
        {key: "Referrer-Policy", value: "no-referrer"},
        {key: "X-Content-Type-Options", value: "nosniff"},
        {key: "X-Frame-Options", value: "DENY"},
      ],
    }];
  },
};

export default nextConfig;
