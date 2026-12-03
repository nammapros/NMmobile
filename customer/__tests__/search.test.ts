import { searchServices, searchTerms } from "../src/utils/search";
import type { Service } from "../src/types";

const svc = (slug: string, name: string, category: string, description = ""): Service =>
  ({ id: slug, slug, name, category, category_name: category, description } as Service);

const CATALOG = [
  svc("general-ac-service", "General Ac Service", "ac"),
  svc("carpenter-window-ac-frame-installation", "Window AC frame installation", "carpenter"),
  svc("ac-repair-gas-refill", "AC Gas Refill", "ac"),
  svc("refrigerator-repair", "Refrigerator Repair Inspection", "refrigerator"),
  svc("full-house-cleaning", "Furnished apartment - Home deep cleaning", "full-house-cleaning"),
  svc("plumber-tap-repair", "Tap repair", "plumber", "Fix a leaking tap"),
  svc("washing-machine-installation", "Washing Machine Installation", "washing-machine"),
  svc("tv-installation", "TV Installation", "tv", "Wall mount with bracket replacement"),
];

const names = (q: string) => searchServices(CATALOG, q).map((s) => s.name);

describe("service search", () => {
  it("ignores filler words like 'service'", () => {
    expect(searchTerms("AC service near me")).toEqual(["ac"]);
  });

  it("matches everyday words to catalog names", () => {
    expect(names("fridge repair")).toEqual(["Refrigerator Repair Inspection"]);
    expect(names("tap leak")).toEqual(["Tap repair"]);
  });

  it("matches words in any order and tolerates one missing word in long queries", () => {
    expect(names("deep house cleaning")).toEqual(["Furnished apartment - Home deep cleaning"]);
    expect(names("installation machine washing")).toEqual(["Washing Machine Installation"]);
  });

  it("ranks real AC services above other services that mention AC", () => {
    expect(names("ac")).toEqual(["General Ac Service", "AC Gas Refill", "Window AC frame installation"]);
  });

  it("matches short words only as whole words", () => {
    // "tv" must not match inside other words; "ac" must not match "replacement".
    expect(names("tv")).toEqual(["TV Installation"]);
    expect(names("ac")).not.toContain("TV Installation");
  });

  it("returns nothing for unknown words", () => {
    expect(names("xyz")).toEqual([]);
    expect(names("   ")).toEqual([]);
  });
});
