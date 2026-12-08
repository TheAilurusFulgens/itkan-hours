/** @type {import('next').NextConfig} */
const nextConfig = {
  // Let Node load the Postgres driver directly instead of bundling it.
  serverExternalPackages: ["pg"],

  // Security headers on every page. Most importantly, no other site may show ours in a
  // frame, so nobody can trick a logged-in mentor into clicking a button they can't see.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
    ];
  },
};

export default nextConfig;
