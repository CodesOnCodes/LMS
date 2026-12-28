import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Room for one 10 MB upload plus the form around it.
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
      ],
    }];
  },
};
export default config;
