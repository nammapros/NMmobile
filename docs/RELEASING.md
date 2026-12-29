# Releasing changes

[Back to the handbook](README.md)

| Part | How it goes live | Typical wait |
|---|---|---|
| Backend | Push to `nmpro` `main` | Minutes |
| Website | Push to `nmfrontend` `main` | Minutes |
| Admin panel | Push to `nm-admin` `main` | Minutes |
| Apps | EAS build, upload, Google review | Hours to several days |

**Order matters.** When a feature needs both, release the backend first, then the website and admin panel, and the apps last.
The backend must keep working with app versions already on people's phones.

A push to `main` in the first three goes to real customers. Use a branch and a pull request.

## Release an app to Google Play

Examples use the customer app. For the partner app, use the `partner` folder.

### 1. Check

```bash
cd customer
npm ci
npm run typecheck && npm run lint && npm test
```

For the partner app, run `npx tsc --noEmit` and test by hand.

### 2. Set the version

Raise `expo.version` in `app.json` (for example `1.0.0` to `1.0.1`) and in `package.json`. Don't edit the Android version
code: EAS keeps it and raises it for each production build. The `versionCode` in `app.json` is not used.

### 3. Try a test build on a real phone

```bash
npx eas-cli build -p android --profile preview
```

Test: sign-in with a real SMS, location, search, add to cart, choose a slot, book, pay, cancel, sign out.

### 4. Build for Google Play

```bash
npx eas-cli build -p android --profile production
```

This makes an `.aab` file. EAS holds the upload key. If EAS ever offers to create a **new** key for an app that is already on
Play, stop: Google rejects uploads signed with a different key.

### 5. Upload

1. Play Console → the app → **Test and release → Testing → Internal testing → Create new release**. Upload the `.aab`.
2. Install it **from Play** and test sign-in and one booking. Play signs the app again with a different certificate, so a
   build that worked from EAS can fail from Play.
3. **Promote release → Production**, and add release notes.
4. Open **Publishing overview** and click **Send for review**. Saving alone does not send anything.

### 6. Keep the declarations true

Before sending, check these if the release changes a permission, a library or what data is collected:

- App content → Data safety
- App content → Location permissions and any other permission declaration
- The privacy policy on the website
- App access: the reviewer test login must still work

### 7. Afterwards

Watch **Android vitals → Crashes and ANRs** and **Reviews** for a few days. A released version cannot be taken back from
phones. To fix a problem, release a higher version. During a staged rollout you can halt it.

## Data safety answers for the customer app

The first submission was rejected in December 2026 because location was not declared. The approved answers declare
**both** precise and approximate location. The app also collects name, phone, address and booking details. Data is encrypted
in transit and users can request deletion. Keep these answers complete when you edit the form.

For the partner app, see [PLAY_REVIEW_NOTES.md](../partner/PLAY_REVIEW_NOTES.md).
