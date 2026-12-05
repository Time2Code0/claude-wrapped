import type { MetadataRoute } from "next";

import { cacheLife } from "next/cache";

import { config } from "@/config/site";

// biome-ignore lint/suspicious/useAwait: "use cache" requires an async function
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("max");

  return [
    {
      changeFrequency: "yearly",
      lastModified: new Date(),
      priority: 1,
      url: config.url,
    },
  ];
}
