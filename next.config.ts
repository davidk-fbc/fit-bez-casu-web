import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // /kucharky was a free path. The cookbooks section holds exactly one
  // cookbook, so the section URL leads to it rather than to a one-item
  // index - temporary (307) on purpose, because a second cookbook turns
  // /kucharky into a real index page and this entry simply goes away.
  redirects() {
    return [
      {
        source: "/kucharky",
        destination: "/kucharky/vanocni-kucharka",
        permanent: false,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "usuhuricohbyqpnwtmkq.supabase.co",
        pathname: "/storage/v1/object/public/blog-images/**",
      },
      {
        protocol: "https",
        hostname: "usuhuricohbyqpnwtmkq.supabase.co",
        pathname: "/storage/v1/object/public/private-page-images/**",
      },
    ],
  },
};

export default nextConfig;
