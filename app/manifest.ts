import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "夕日（Yuuhi）",
    short_name: "夕日",
    start_url: "/",
    display: "standalone",
    background_color: "#edf2f6",
    theme_color: "#edf2f6",
    icons: [{ src: "/sunset.svg", type: "image/svg+xml", sizes: "any" }],
  };
}
