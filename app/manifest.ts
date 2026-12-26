import type { MetadataRoute } from "next";

/**
 * Home screen install: the name, the colours and the two icon sizes. No service
 * worker and no offline cache, so nothing stale can survive a deploy.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Udan — voice gym coach",
    short_name: "Udan",
    description:
      "A hands-free voice coach for the gym. Say your goal, it builds the session and calls every set out loud, in your language.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#171717",
    theme_color: "#171717",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
