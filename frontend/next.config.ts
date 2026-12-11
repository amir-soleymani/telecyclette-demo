import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Defaults from create-next-app for Next.js 16. "cacheComponents" makes data
  // fetching dynamic unless we opt in to caching; "partialPrefetching" must be
  // set alongside it. We don't rely on either yet.
  cacheComponents: true,
  partialPrefetching: true,

  // "standalone" bundles only the files the server needs, which keeps the
  // Docker image small (see frontend/Dockerfile).
  output: "standalone",

  // The dev server only serves its live-reload files to "localhost" unless we
  // allow other addresses. These patterns cover the usual home and office
  // Wi-Fi addresses, so a phone on the same Wi-Fi can open the dev server.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],

  // Turbopack is the tool that bundles our code. This rule sends every CSS
  // file through Tailwind, which turns the utility classes we use into CSS.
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
