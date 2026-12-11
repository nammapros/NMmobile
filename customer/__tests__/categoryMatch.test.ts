import { matchesCategory } from "../src/screens/ServicesScreen";
import type { Service } from "../src/types";

const svc = (slug: string, category: string) => ({ id: slug, slug, name: slug, category } as Service);

describe("category lists use the backend category only", () => {
  it("keeps other categories' services out even when their slug mentions the category", () => {
    const leaks: [string, string, string][] = [
      ["ac", "carpenter-window-curtain-window-ac-frame-installation", "carpenter"],
      ["tv", "tv-installation", "electrician"],
      ["washing-machine", "plumber-washing-machine-inlet-outlet-installation", "plumber"],
      ["geyser", "plumber-geyser-inlet-outlet-connection", "plumber"],
      ["cctv", "electrician-wireless-cctv-installation", "electrician"],
      ["mosquito-net", "carpenter-window-curtain-mosquito-net-installation", "carpenter"],
      ["sofa", "carpenter-wooden-sofa-repair", "carpenter"],
    ];
    for (const [target, slug, category] of leaks) {
      expect(matchesCategory(svc(slug, category), target)).toBe(false);
      expect(matchesCategory(svc(slug, category), category)).toBe(true);
    }
  });

  it("lists a category's own services", () => {
    expect(matchesCategory(svc("general-ac-service", "ac"), "ac")).toBe(true);
    expect(matchesCategory(svc("general-ac-service", "ac"), "air-conditioning")).toBe(true);
    expect(matchesCategory(svc("sofa-repair", "sofa"), "sofa-repair")).toBe(true);
  });

  it("combines grouped categories", () => {
    expect(matchesCategory(svc("tv-repair", "tv"), "appliances")).toBe(true);
    expect(matchesCategory(svc("chimney-cleaning", "chimney"), "appliances")).toBe(true);
    expect(matchesCategory(svc("kitchen-cleaning", "kitchen-cleaning"), "cleaning")).toBe(true);
    expect(matchesCategory(svc("tv-installation", "electrician"), "appliances")).toBe(false);
    expect(matchesCategory(svc("anything", "plumber"), "all")).toBe(true);
  });
});
