/**
 * Service search over the catalog already loaded in the app.
 *
 * The query is split into words; each word (or a synonym of it) is looked up in
 * the service name, category, slug, summary, description and package names.
 * Results are ranked so services whose name matches come first.
 */
import type { Service } from "../types";

/** Words that don't narrow a search ("ac service" means the same as "ac"). */
const STOP_WORDS = new Set([
  "service",
  "services",
  "servicing",
  "for",
  "and",
  "the",
  "a",
  "an",
  "in",
  "of",
  "my",
  "at",
  "near",
  "me",
  "home",
  "book",
  "booking",
  "&",
]);

/** Everyday words customers type, mapped to the words the catalog uses. */
const SYNONYMS: Record<string, string[]> = {
  fridge: ["refrigerator"],
  refrigerator: ["fridge"],
  ac: ["air conditioner", "air-conditioning"],
  aircon: ["ac"],
  airconditioner: ["ac"],
  conditioner: ["ac"],
  tv: ["television"],
  television: ["tv"],
  geyser: ["water heater"],
  heater: ["geyser"],
  ro: ["water purifier"],
  purifier: ["water purifier", "ro"],
  oven: ["microwave"],
  microwave: ["oven"],
  washer: ["washing machine"],
  clean: ["cleaning"],
  cleaner: ["cleaning"],
  cleaning: ["clean"],
  deep: ["full", "intense", "deep"],
  house: ["full house", "home"],
  fix: ["repair"],
  repair: ["fix", "inspection"],
  leak: ["leakage", "repair"],
  leakage: ["leak"],
  tap: ["faucet"],
  faucet: ["tap"],
  pipe: ["plumber", "pipe"],
  plumbing: ["plumber"],
  electrical: ["electrician"],
  wiring: ["electrician", "wire"],
  carpentry: ["carpenter"],
  furniture: ["carpenter", "sofa"],
  install: ["installation"],
  installation: ["install"],
  uninstall: ["uninstallation"],
  gas: ["gas refill"],
  mosquito: ["mosquito net"],
  net: ["mosquito net"],
  sump: ["water tank", "underground"],
  tank: ["water tank"],
  pest: ["pest control"],
  camera: ["cctv"],
  cctv: ["camera"],
  stove: ["chimney", "kitchen"],
  dish: ["dishwasher"],
};

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** "fridges" → "fridge", "taps" → "tap" (not "gas" → "ga"). */
function singular(word: string): string {
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
}

/** The query's meaningful words, already in singular form. */
export function searchTerms(query: string): string[] {
  const words = normalize(query).split(" ").filter(Boolean);
  const kept = words.filter((w) => !STOP_WORDS.has(w)).map(singular);
  // A query made only of stop words ("service") still searches for them.
  return kept.length > 0 ? kept : words.map(singular);
}

/** Matches a whole word for very short terms ("ac", "tv", "ro"), otherwise any substring. */
function contains(haystack: string, needle: string): boolean {
  if (!needle) return false;
  if (needle.length <= 2) return new RegExp(`(^| )${needle}( |$)`).test(haystack);
  return haystack.includes(needle);
}

interface Indexed {
  name: string;
  category: string;
  rest: string;
}

function indexService(s: Service): Indexed {
  const packages = (s.packages ?? []).map((p) => p.name).join(" ");
  return {
    name: ` ${normalize(s.name || "")} `.trim(),
    category: normalize(`${s.category_name || ""} ${s.category || ""}`),
    rest: normalize(
      [s.slug, s.summary, s.short_description, s.description, packages].filter(Boolean).join(" ")
    ),
  };
}

/**
 * 3 for a name match (4 if the category matches too, so "ac" ranks AC-category
 * services above e.g. a carpenter's "Window AC frame"), 2 for category / slug,
 * 1 for description; 0 = no match.
 */
function termScore(doc: Indexed, term: string): number {
  const variants = [term, ...(SYNONYMS[term] ?? []).map(normalize)];
  let best = 0;
  for (const v of variants) {
    const inCategory = contains(doc.category, v);
    if (contains(doc.name, v)) best = Math.max(best, inCategory ? 4 : 3);
    else if (inCategory) best = Math.max(best, 2);
    else if (contains(doc.rest, v)) best = Math.max(best, 1);
  }
  return best;
}

/**
 * Services matching the query, best first. Every word must match, except that
 * one word may be missing from queries of three or more words.
 */
export function searchServices<T extends Service>(services: T[], query: string): T[] {
  const terms = searchTerms(query);
  if (terms.length === 0) return [];
  const allowedMisses = terms.length >= 3 ? 1 : 0;

  const scored: { service: T; score: number; order: number }[] = [];
  services.forEach((service, order) => {
    const doc = indexService(service);
    let score = 0;
    let misses = 0;
    for (const term of terms) {
      const s = termScore(doc, term);
      if (s === 0) misses += 1;
      score += s;
    }
    if (misses <= allowedMisses) scored.push({ service, score, order });
  });

  return scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((x) => x.service);
}
