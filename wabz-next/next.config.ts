import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone is for Docker; Vercel uses its own Next.js output tracing.
  ...(process.env.VERCEL ? {} : { output: "standalone" as const }),

  // Keep firebase-admin (and its JWKS stack) external so Vercel/Node load them
  // natively. Bundling triggers ERR_REQUIRE_ESM (jose@6 is ESM-only; jwks-rsa
  // still require()s it) and every /api/admin/* route returns 500.
  serverExternalPackages: ["firebase-admin", "jose", "jwks-rsa"],

  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
