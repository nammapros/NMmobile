import type { CatalogResponse } from "../types";

/**
 * Category slugs that have at least one active service in the loaded catalog,
 * or null while the catalog hasn't loaded (then nothing is hidden).
 * Used to hide Home banners and tiles that would open an empty list, e.g. a
 * category switched off in admin. They come back on their own when it's switched on.
 */
export function liveCategorySlugs(catalog: CatalogResponse | null | undefined): Set<string> | null {
  if (!catalog?.services) return null;
  return new Set(catalog.services.filter((s) => s.is_active !== false && s.category).map((s) => s.category));
}

export function isCategoryLive(live: Set<string> | null, slug: string | undefined): boolean {
  if (!live || !slug) return true;
  return live.has(slug);
}
