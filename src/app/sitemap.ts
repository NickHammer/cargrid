import type { MetadataRoute } from "next";
import { getArchiveDates } from "@/lib/grids";
import { localDateString } from "@/lib/date";
import { SITE_URL } from "@/lib/site";

// Required by the static export: written once at build time.
export const dynamic = "force-static";

/**
 * Only boards that are already past when the site is built. Pages exist for
 * every scheduled date, but a future one just says it has not opened yet.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const archive = getArchiveDates(localDateString()).map((date) => `/archive/${date}/`);
  return ["/", "/archive/", "/credits/", ...archive].map((path) => ({ url: SITE_URL + path }));
}
