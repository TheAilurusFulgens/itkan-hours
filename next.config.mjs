/** @type {import('next').NextConfig} */
const nextConfig = {
  // Let Node load the Postgres driver directly instead of bundling it.
  serverExternalPackages: ["pg"],
};

export default nextConfig;
