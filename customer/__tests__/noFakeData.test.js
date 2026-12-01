/* global describe, it, expect, __dirname */
/**
 * Launch guard: the UI must never invent ratings, review counts, discounts,
 * prices, arrival times, or ship another company's branded photos.
 * Several of these were reintroduced once by a merge, hence this test.
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.(tsx?|jsx?)$/.test(e.name) ? [p] : [];
  });
}

const files = [...sourceFiles(path.join(root, "src")), path.join(root, "App.tsx")];

const FORBIDDEN = [
  { name: "hardcoded rating fallback", re: /:\s*"[345]\.\d"/ },
  { name: "hardcoded review count", re: /\(\s*\d+\+?\s*reviews\)|\|\|\s*\d+\s*\}\+?\s*reviews/ },
  { name: "invented MRP multiplier", re: /price\w*\s*\*\s*1\.\d/i },
  { name: "placeholder price", re: /\?\?\s*(49900|19900|126000)\b/ },
  { name: "promised arrival time", re: /In \d+ mins/ },
  { name: "competitor branded photo", re: /images\/hero\/|purple-squad/i },
];

describe("no invented data in the UI", () => {
  for (const rule of FORBIDDEN) {
    it(`has no ${rule.name}`, () => {
      const hits = files.flatMap((f) =>
        fs
          .readFileSync(f, "utf8")
          .split("\n")
          .map((line, i) => (rule.re.test(line) ? `${path.relative(root, f)}:${i + 1}: ${line.trim()}` : null))
          .filter(Boolean)
      );
      expect(hits).toEqual([]);
    });
  }
});
