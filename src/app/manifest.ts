import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "IEUMSAE",
    short_name: "IEUMSAE",
    description: "기록에서 나를 찾다.",
    start_url: "/launch",
    scope: "/",
    display: "standalone",
    background_color: "#f8f0e5",
    theme_color: "#f8f0e5",
    icons: [
      { src: "/app-icon.png", sizes: "512x512", type: "image/png" },
      { src: "/app-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
