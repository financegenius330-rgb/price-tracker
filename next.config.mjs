/** @type {import('next').NextConfig} */
const nextConfig = {
  // Product images come from arbitrary shop domains, so allow any remote host.
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
};

export default nextConfig;
