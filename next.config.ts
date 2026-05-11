import type { NextConfig } from "next";

// CSP relativamente permissiva mas que fecha as portas óbvias:
// - script-src/style-src com 'unsafe-inline' porque Tailwind injeta <style> inline
//   e Next gera scripts inline em dev. Endurecer com nonces é trabalho adicional
//   não justificado neste momento.
// - connect-src 'self': o cliente só conversa com /api/*; integrações externas
//   (Pipefy, OpenAI) são todas server-side.
// - img-src libera https: pra avatares Google e imagens externas eventuais.
// - frame-ancestors 'none' + X-Frame-Options DENY: bloqueia clickjacking.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
