/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.CHORD_HERO_NEXT_DIST_DIR || ".next",
  reactStrictMode: true
};

module.exports = nextConfig;
