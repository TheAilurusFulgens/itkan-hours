/** @type {import('next').NextConfig} */
const nextConfig = {
  // libSQL ships a native module; let Node load it directly instead of bundling it.
  serverExternalPackages: ["@libsql/client", "libsql"],
};

export default nextConfig;
