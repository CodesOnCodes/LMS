import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "Nsaa", short_name: "Nsaa", start_url: "/home", display: "standalone", background_color: "#3b0d2c", theme_color: "#3b0d2c",
    icons: [192, 512].map((s) => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png" })) };
}
