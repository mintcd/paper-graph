/** @type {import('next').NextConfig} */
import packageJson from './package.json' with { type: 'json' };

const nextConfig = {
  env: {
    NEXT_PUBLIC_APP_VERSION: packageJson.version
  },
  reactStrictMode: false,
  skipTrailingSlashRedirect: true,
  turbopack: {},
  allowedDevOrigins: ['10.138.150.171'],
};

export default nextConfig;

