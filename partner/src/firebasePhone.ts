// Web and other platforms: no Firebase phone sign-in, so the app uses the server's own SMS code.
// The Android and iOS builds load firebasePhone.native.ts instead.
import type { FirebasePhone } from "./firebasePhoneTypes";

export const firebasePhone: FirebasePhone | null = null;
