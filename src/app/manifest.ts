import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RestaurantVoice",
    short_name: "RestaurantVoice",
    description: "Bestellungen, Reservierungen und Anrufe Ihrer KI-Telefonassistentin",
    start_url: "/dashboard/orders",
    display: "standalone",
    background_color: "#fafafa",
    theme_color: "#059669",
    lang: "de",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
