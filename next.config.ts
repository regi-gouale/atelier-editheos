import type { NextConfig } from 'next';
const config: NextConfig = { experimental: { goRoutes: true }, turbopack: { rules: { '*.css': { loaders: ['@tailwindcss/turbopack'] } } } };
export default config;
