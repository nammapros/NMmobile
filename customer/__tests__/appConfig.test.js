/* global describe, it, expect, __dirname */
/**
 * Guards app.json: a duplicated key (e.g. two "plugins" arrays after a merge)
 * is valid JSON but silently drops the first value, removing native modules
 * from the build.
 */
const fs = require("fs");
const path = require("path");

const raw = fs.readFileSync(path.join(__dirname, "..", "app.json"), "utf8");

function findDuplicateKeys(text) {
  const dupes = [];
  const stack = [];
  const tokens = /"((?:[^"\\]|\\.)*)"\s*:|[{}]/g;
  let m;
  while ((m = tokens.exec(text))) {
    if (m[0] === "{") stack.push(new Set());
    else if (m[0] === "}") stack.pop();
    else {
      const keys = stack[stack.length - 1];
      if (keys.has(m[1])) dupes.push(m[1]);
      keys.add(m[1]);
    }
  }
  return dupes;
}

describe("app.json", () => {
  it("has no duplicate keys", () => {
    expect(findDuplicateKeys(raw)).toEqual([]);
  });

  it("keeps every native config plugin the app depends on", () => {
    const plugins = JSON.parse(raw).expo.plugins.map((p) =>
      typeof p === "string" ? p : p[0]
    );
    expect(plugins).toEqual(
      expect.arrayContaining([
        "@react-native-firebase/app",
        "@react-native-firebase/auth",
        "expo-build-properties",
        "@sentry/react-native",
        "expo-location",
      ])
    );
  });
});
