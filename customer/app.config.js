/**
 * Extends app.json. ANDROID_ABIS (set per build profile in eas.json) limits
 * which CPU architectures are compiled into the Android build:
 *   preview (APK)     -> arm64-v8a only: one ABI keeps the installable APK small.
 *   production (AAB)  -> armeabi-v7a + arm64-v8a: Play delivers each phone only its ABI.
 *   development/local -> unset: React Native's default (all four ABIs, incl. emulators).
 */
module.exports = ({ config }) => {
  const abis = (process.env.ANDROID_ABIS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (abis.length === 0) return config;

  const plugins = (config.plugins || []).map((plugin) => {
    if (Array.isArray(plugin) && plugin[0] === "expo-build-properties") {
      const [name, options = {}] = plugin;
      return [name, { ...options, android: { ...(options.android || {}), buildArchs: abis } }];
    }
    return plugin;
  });
  return { ...config, plugins };
};
