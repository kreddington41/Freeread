/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow large responses from proxied sites
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
}

module.exports = nextConfig
