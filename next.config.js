/** @type {import('next').NextConfig} */
const nextConfig = {
  // Inline Netlify build context to keep payment endpoints disabled in previews.
  env: { TMF_NETLIFY_BUILD_CONTEXT: process.env.CONTEXT || 'local' },
  allowedDevOrigins: ["*.preview.same-app.com"],
  async redirects() {
    return [
      // SEO consolidation: one canonical page for "Christmas parties Epping".
      {
        source: "/private-hire/christmas-parties",
        destination: "/christmas/christmas-parties",
        permanent: true,
      },
    ];
  },
  images: {
    unoptimized: true,
    domains: [
      "source.unsplash.com",
      "images.unsplash.com",
      "ext.same-assets.com",
      "ugc.same-assets.com",
    ],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "source.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "ext.same-assets.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "ugc.same-assets.com",
        pathname: "/**",
      },
    ],
  },
};

module.exports = nextConfig;
