import * as SecureStore from "expo-secure-store";
import * as StoreReview from "expo-store-review";
import { Linking, Platform } from "react-native";
import { PLAY_STORE_URL } from "./config";

/**
 * Google Play's in-app review pop-up ("Rate NMPRO Partner"), shown by Play itself inside the app.
 * We ask at a happy moment, after the partner finishes a job: from the 2nd finished job on, at most once every
 * 60 days. Play also limits how often the pop-up really shows, so it may not appear every time we ask.
 */
const KEY = "nmpro.partner.review";
const ASK_AFTER_JOBS = 2;
const ASK_EVERY_MS = 60 * 24 * 60 * 60 * 1000;

type State = { jobs: number; askedAt: number };

async function read(): Promise<State> {
  try {
    const raw = Platform.OS === "web" ? globalThis.localStorage?.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    return raw ? { jobs: 0, askedAt: 0, ...(JSON.parse(raw) as Partial<State>) } : { jobs: 0, askedAt: 0 };
  } catch {
    return { jobs: 0, askedAt: 0 };
  }
}

async function write(state: State) {
  const raw = JSON.stringify(state);
  try {
    if (Platform.OS === "web") globalThis.localStorage?.setItem(KEY, raw);
    else await SecureStore.setItemAsync(KEY, raw);
  } catch { /* asks again later */ }
}

/** Call after a job is completed. Best effort: never throws. */
export async function jobCompletedMaybeAskForReview() {
  try {
    const state = await read();
    state.jobs += 1;
    const due = state.jobs >= ASK_AFTER_JOBS && Date.now() - state.askedAt > ASK_EVERY_MS;
    if (due && Platform.OS !== "web" && (await StoreReview.isAvailableAsync())) {
      state.askedAt = Date.now();
      await write(state);
      await StoreReview.requestReview();
      return;
    }
    await write(state);
  } catch { /* the review pop-up is optional */ }
}

/**
 * "Rate the app" in Profile: opens the app's Play Store page, where a rating always works (Play may quietly skip
 * its in-app pop-up when it was shown recently, which would make the button look broken).
 */
export async function rateApp() {
  if (Platform.OS === "android") {
    const ok = await Linking.openURL("market://details?id=com.nammapros.partner&showAllReviews=true").then(() => true, () => false);
    if (ok) return;
  }
  await Linking.openURL(PLAY_STORE_URL).catch(() => undefined);
}
