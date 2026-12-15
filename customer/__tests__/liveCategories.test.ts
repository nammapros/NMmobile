import { isCategoryLive, liveCategorySlugs } from "../src/utils/liveCategories";
import type { CatalogResponse } from "../src/types";

const catalog = (services: { category: string; is_active?: boolean }[]) =>
  ({ categories: [], services } as unknown as CatalogResponse);

describe("hiding Home links to empty categories", () => {
  it("hides a category with no live services, e.g. one switched off in admin", () => {
    const live = liveCategorySlugs(catalog([{ category: "kitchen-cleaning" }, { category: "bathroom-cleaning", is_active: false }]));
    expect(isCategoryLive(live, "kitchen-cleaning")).toBe(true);
    expect(isCategoryLive(live, "bathroom-cleaning")).toBe(false);
  });

  it("hides nothing until the catalog has loaded", () => {
    expect(isCategoryLive(liveCategorySlugs(null), "bathroom-cleaning")).toBe(true);
  });
});
