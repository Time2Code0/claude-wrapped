import type { NextConfig } from "next";

import "./src/env";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    agentUpgrade: "latest",
  },
  partialPrefetching: true,
};

export default nextConfig;
