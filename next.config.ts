import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Workers has no built-in image optimizer, and the app has no IMAGES binding.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "*.convex.cloud",
      },
    ],
  },
  typedRoutes: true,
};

export default nextConfig;
