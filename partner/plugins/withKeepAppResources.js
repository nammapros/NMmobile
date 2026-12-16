// Release builds shrink resources (Play technical quality, from February 2027). Android looks some of the app's
// resources up by name at run time, so the shrinker cannot see that they are used and would delete them:
// the job alert ringtone (res/raw/job_alert, played by the notification channel) and the images and sounds that
// React Native bundles from assets/ (drawable-* and raw). This keeps those and lets it remove the rest.
const fs = require("fs");
const path = require("path");
const { withDangerousMod } = require("expo/config-plugins");

const KEEP_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources xmlns:tools="http://schemas.android.com/tools"
    tools:keep="@raw/*,@drawable/*,@mipmap/*" />
`;

module.exports = function withKeepAppResources(config) {
  return withDangerousMod(config, ["android", async (cfg) => {
    const dir = path.join(cfg.modRequest.platformProjectRoot, "app", "src", "main", "res", "raw");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "keep.xml"), KEEP_XML);
    return cfg;
  }]);
};
