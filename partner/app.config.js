// Adds Firebase (FCM, for push notifications) to the Android build once google-services.json is in this folder.
// Everything else lives in app.json. See README → "Firebase".
const fs = require("fs");
const path = require("path");

module.exports = ({ config }) => {
  const file = path.join(__dirname, "google-services.json");
  if (fs.existsSync(file)) {
    config.android = { ...config.android, googleServicesFile: "./google-services.json" };
  }
  return config;
};
