# Job alerts when the app is closed: how to finish item 5

## What already works

- **Server** (`services/api/domains/notifications/expo_push.py`): every new job offer is sent through Expo push with
  `priority: "high"`, `channelId: "job-alerts"`, `sound: "job_alert.wav"` and `ttl: 600`.
- **App** (`partner/src/alerts.ts`): the `job-alerts` Android channel has MAX importance, the ringtone, and shows on
  the lock screen. Tapping the notification opens the ringing "New lead" pop-up.

So a partner with the app closed already gets a loud heads-up notification. What's still missing is what makes it
feel like a phone call.

## What to add, in order

### 1. Make sure the notification survives Xiaomi/Redmi/Oppo/Vivo battery savers (biggest real-world win)
Many Indian phones kill background apps, so pushes arrive late or not at all.
- In the app, after a partner goes online for the first time, show a one-time card: "Allow NMPRO Partner to run in
  the background", with buttons that open:
  - Battery optimisation: `IntentLauncher.startActivityAsync("android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS", { data: "package:com.nammapros.partner" })`
    (`expo-intent-launcher`; add the `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` permission. Play allows it for apps whose
    core job depends on timely alerts, so mention it in the Play declaration).
  - Autostart on Xiaomi: `Linking.openSettings()` plus a picture showing "Autostart → NMPRO Partner → On".
- Test on your Redmi Note 7 Pro: lock the phone, swipe the app away, send a job offer from admin.

### 2. Full-screen "incoming job" screen on the lock screen (like a call)
Expo Notifications can't do this, so it needs a small native piece.
- Use **Notifee** (`@notifee/react-native`, works in Expo dev and EAS builds with its config plugin) and send the job
  as a **data-only** high-priority push (no `title`/`body`), so the app's background handler builds the notification
  itself with `android.fullScreenAction` and `android.category: AndroidCategory.CALL`.
- Add `USE_FULL_SCREEN_INTENT` to `app.json` → `android.permissions`.
- **Play rule (important):** since Android 14, Play only lets apps use full-screen intents if their *core function*
  is calls or alarms, and you must fill in the "Full-screen intent" declaration in Play Console. A job-alert app may
  be refused. If it is, the heads-up notification from step 1 is the fallback, and it is already in place.
- Server change: in `expo_push.send_to_user`, for `NEW_JOB_OFFER` send `{"to": token, "data": {...}, "priority": "high"}`
  with no `title`/`body`, or switch that one message type to Firebase Cloud Messaging directly.

### 3. Ring even in Do Not Disturb (optional)
- Set `bypassDnd: true` on the `job-alerts` channel (`setNotificationChannelAsync`). Android only honours it after the
  partner allows "Override Do Not Disturb" for the app; link them there from the same one-time card.

### 4. Keep ringing until answered, then stop everywhere
- Use Notifee's `android.loopSound: true` (or `ongoing: true` plus a 30-second timeout that cancels it).
- When another partner takes the job, the server already marks the offer taken. Send a second data push
  (`{"type": "OFFER_CLOSED", "offer_id": ...}`) so other phones cancel their ringing notification with
  `notifee.cancelNotification(offerId)`.

## How to test
1. Build a **production** or **preview** APK. Push doesn't work in Expo Go.
2. Partner goes online, locks the phone and swipes the app away.
3. From admin, offer a job to that partner. Check: rings within ~5 s, shows on the lock screen, tapping opens the
   "New lead" pop-up, and Accept works.
4. Repeat with battery saver on and in Do Not Disturb.

## Suggested order of work
Step 1 (a day: settings card plus testing) gives most of the benefit. Do steps 2–4 together later, after checking
Play's full-screen intent rules for your listing.
