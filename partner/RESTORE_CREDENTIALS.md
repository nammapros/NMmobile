# Restore Credentials (stay signed in on a new Android phone)

Google Play requires this from April 2027 (Play Console Help, answer 17492799: "Zero-Tap Sign-In restoration").

## How it works

- `modules/restore-credentials/` is a local Expo module, Android only (Kotlin, `androidx.credentials` 1.6.0).
  It is `null` on iOS, web and Expo Go, so those keep working as before.
- After sign-in (and on each signed-in launch until it succeeds) `ensureRestoreKey()` in `src/api.ts`:
  1. `POST /api/v1/auth/restore/register/options/` → WebAuthn creation options (ES256, rp id `nammapros.com`)
  2. `CreateRestoreCredentialRequest` (cloud backup; falls back to device-to-device only if there is no screen lock
     or backup account)
  3. `POST /api/v1/auth/restore/register/` with the response; the server stores the public key.
  4. Writes a marker (the credential id) in `noBackupFilesDir`. It is never backed up, so a new phone has none.
- On launch with no saved session, `restoreSession()`:
  `POST /auth/restore/options/` → `GetRestoreCredentialOption` → `POST /auth/restore/sign-in/` → partner-app tokens
  (15-day access, 30-day refresh). A 401 (server forgot the key) deletes the local key; a 403 (suspended/rejected)
  just shows the normal welcome screen.
- Sign-out and "Delete account" (which signs out) call `POST /auth/restore/revoke/` for this phone's key and
  `ClearCredentialStateRequest(TYPE_CLEAR_RESTORE_CREDENTIAL)`. Completing a deletion on the server also deletes
  every key of that account.

Requirements on the phone: Android 9+, Google Play services 24.22+. Restore keys are not backed up from Expo Go or
a debug build in a way you can rely on, and the key is bound to the app's signing certificate: **both phones must
run a build signed with the same key** (the Play-signed build from internal testing is the real test).

Server settings (optional): `RESTORE_CREDENTIAL_RP_ID` (default `nammapros.com`) and `RESTORE_CREDENTIAL_ORIGINS`
(comma-separated `android:apk-key-hash:<base64url SHA-256 of the signing cert>`; empty accepts any Android app origin).
Once you know the Play app-signing SHA-256 (Play Console → Test and release → App integrity), set it there.

## Testing on two Android phones

Needs the API with migration `users 0006_partner_restore_credential` applied, and an EAS/Play build that contains
this module (it is native code: an over-the-air JS update is not enough).

1. **Phone A** (old phone): Android 9+, a screen lock (PIN/pattern/password), signed in to a Google account with
   Backup on (Settings → Google → Backup). Install the build from the Play internal testing track.
2. Sign in to NMPRO Partner with the phone code. Check the server has the key:
   `PartnerRestoreCredential.objects.filter(user__phone_e164="+91…")` in a Django shell (or the admin DB).
3. Force a backup: Settings → Google → Backup → Back up now (or `adb shell bmgr backupnow --all`).
4. **Phone B** (new phone): factory reset, or a phone that has never had the app. During setup, sign in to the same
   Google account and choose to restore from Phone A — either the cloud backup (enter Phone A's screen lock when
   asked) or "copy from your old phone" with a cable / Wi-Fi.
5. Let Play restore apps (or install NMPRO Partner from the same testing track). Open it.
   **Expected:** a short loading screen, then the partner's home (or their onboarding step) with no SMS code.
   Server: that key's `last_used_at` is set.
6. Sign out on Phone B. Expected: back to the welcome screen; the key is gone on the server. Reopen the app: it stays
   signed out (no automatic sign-in).
7. Negative checks:
   - Suspend the partner in admin, repeat step 4–5 on a fresh phone: the app shows the welcome screen.
   - Sign out on Phone A *before* restoring Phone B: Phone B shows the welcome screen (server answers 401) and the
     carried-over key is deleted.
   - iOS and the web preview: sign-in and sign-out behave exactly as before.

Quick single-phone smoke test (no reset): sign in, then in a Django shell confirm a `PartnerRestoreCredential` row
exists; `adb shell pm clear com.nammapros.partner` wipes the app's data and its no-backup marker. If Android keeps
the restore key through that (uninstalling deletes it; clearing data is not documented either way), reopening the app
signs straight back in. If it shows the welcome screen, use the two-phone test.

## Not done yet

- Tier-1 retrieval in a `BackupAgent.onRestoreFinished()` (Android's guide recommends it so the session is ready
  before first launch). The app currently uses the guide's fallback: it reads the key on the first launch.
