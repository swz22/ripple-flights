import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  // Preview images read replay data from disk, so ship those files with them.
  outputFileTracingIncludes: {
    "/opengraph-image": ["./public/replay/*.json"],
    "/replay/[date]/opengraph-image": ["./public/replay/*.json"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
