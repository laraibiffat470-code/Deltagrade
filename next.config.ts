import type { NextConfig } from "next";

// Static export: the site is plain files on Netlify; all data goes through Supabase (RLS + the grade function).
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: { root: process.cwd() },
};

export default nextConfig;
