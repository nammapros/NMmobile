/**
 * Phone-number sign-in via the native Firebase SDK (@react-native-firebase/auth).
 *
 * The native SDK performs Play Integrity (Android) / APNs + reCAPTCHA (iOS) app
 * verification itself, which the Identity Toolkit REST API cannot do from a
 * mobile app. There is deliberately NO test-code or offline fallback here: if
 * Firebase or the NammaPros backend rejects the sign-in, the user is not signed in.
 *
 * Firebase test numbers (Console → Authentication → Sign-in method → Phone)
 * are the supported way to sign in during QA.
 */
import type { ConfirmationResult } from "@react-native-firebase/auth";
import { api, type Tokens } from "../api";
import { reportError } from "./monitoring";
import { UserFacingError, userMessage } from "../utils/errors";
import type { UserProfile } from "../types";
import { formatIndianPhoneNumber, isValidIndianPhoneNumber } from "../utils/phone";

export { formatIndianPhoneNumber, isValidIndianPhoneNumber } from "../utils/phone";

export interface SendOtpResult {
  phoneNumber: string;
  message: string;
}

let pendingConfirmation: ConfirmationResult | null = null;

type FirebaseAuthModule = typeof import("@react-native-firebase/auth");
let firebaseModule: FirebaseAuthModule | null = null;

export const SIGN_IN_UNAVAILABLE_MESSAGE =
  "Sign-in isn't available in this build of the app. Please install the latest version.";

/**
 * Loads the native Firebase module on first use instead of at app start, so a
 * binary built without it (e.g. Expo Go, or an iOS build before
 * GoogleService-Info.plist is added) still opens; only sign-in is unavailable.
 */
function firebase(): FirebaseAuthModule {
  if (firebaseModule) return firebaseModule;
  try {
    firebaseModule = require("@react-native-firebase/auth") as FirebaseAuthModule;
    firebaseModule.getAuth();
    return firebaseModule;
  } catch {
    firebaseModule = null;
    throw new UserFacingError(SIGN_IN_UNAVAILABLE_MESSAGE);
  }
}

/** Whether phone sign-in can work in this binary. */
export function isPhoneSignInAvailable(): boolean {
  try {
    firebase();
    return true;
  } catch {
    return false;
  }
}

/** Firebase errors caused by project/app setup rather than by the user. */
const SETUP_ERROR_CODES = new Set([
  "auth/app-not-authorized", // signing SHA-1/SHA-256 not registered for this Android app
  "auth/missing-client-identifier", // Play Integrity / app verification could not run
  "auth/invalid-app-credential",
  "auth/app-not-verified",
  "auth/captcha-check-failed",
  "auth/operation-not-allowed", // Phone provider disabled in Firebase Authentication
  "auth/internal-error",
]);

function friendlyFirebaseError(err: unknown, fallback: string): UserFacingError {
  const code = (err as { code?: string } | null)?.code ?? "";
  switch (code) {
    case "auth/invalid-phone-number":
      return new UserFacingError("Invalid mobile number. Please check and try again.");
    case "auth/too-many-requests":
    case "auth/quota-exceeded":
      return new UserFacingError("Too many attempts. Please try again after some time.");
    case "auth/invalid-verification-code":
      return new UserFacingError("Incorrect 6-digit code. Please check and retry.");
    case "auth/session-expired":
    case "auth/code-expired":
      return new UserFacingError("Verification code has expired. Please request a new OTP.");
    case "auth/network-request-failed":
      return new UserFacingError("No internet connection. Please check your network and try again.");
  }
  // Setup problems and anything unexpected: keep the message friendly but show
  // the Firebase code so support can tell which setting is wrong.
  reportError(err, { where: "firebase-phone-auth", code });
  // The Firebase code goes to crash reporting only; customers see plain wording.
  return new UserFacingError(
    SETUP_ERROR_CODES.has(code) ? "Sign-in is temporarily unavailable. Please try again later." : fallback
  );
}

/**
 * 1. Ask Firebase to send an SMS OTP.
 * `forceResend` must be true for "Resend OTP": without it Android reuses the
 * verification already in progress and no new SMS is sent.
 */
export async function sendFirebaseOtp(rawPhone: string, forceResend = false): Promise<SendOtpResult> {
  const phoneNumber = formatIndianPhoneNumber(rawPhone);
  if (!isValidIndianPhoneNumber(phoneNumber)) {
    throw new UserFacingError("Please enter a valid 10-digit Indian mobile number.");
  }
  try {
    const fb = firebase();
    if (forceResend) {
      // The modular signInWithPhoneNumber() drops RNFB's forceResend flag, so a
      // resend through it never sends a new SMS on Android. Call the same auth
      // instance method it wraps, with the flag.
      const auth = fb.getAuth() as unknown as {
        signInWithPhoneNumber(phone: string, forceResend?: boolean): Promise<ConfirmationResult>;
      };
      pendingConfirmation = await auth.signInWithPhoneNumber(phoneNumber, true);
    } else {
      pendingConfirmation = await fb.signInWithPhoneNumber(fb.getAuth(), phoneNumber);
    }
  } catch (err) {
    if (err instanceof Error && err.message === SIGN_IN_UNAVAILABLE_MESSAGE) throw err;
    pendingConfirmation = null;
    throw friendlyFirebaseError(err, "Could not send verification code. Please try again.");
  }
  return { phoneNumber, message: `Verification code sent via SMS to ${phoneNumber}.` };
}

/** Exchanges a Firebase ID token for NammaPros API tokens. Throws if the backend refuses. */
async function exchangeWithBackend(idToken: string): Promise<{ tokens: Tokens; profile: UserProfile }> {
  let result: Awaited<ReturnType<typeof api.firebaseAuth>>;
  try {
    result = await api.firebaseAuth(idToken);
  } catch (err) {
    // Never show the server's wording; a dropped connection gets its own message.
    throw new UserFacingError(userMessage(err, "We couldn't sign you in right now. Please try again in a moment."));
  } finally {
    // The NammaPros backend session is the source of truth; drop the Firebase session.
    try {
      const fb = firebase();
      await fb.signOut(fb.getAuth());
    } catch {
      // Nothing to sign out of.
    }
  }
  if (!result?.access || !result?.refresh) {
    throw new UserFacingError("We couldn't sign you in right now. Please try again in a moment.");
  }
  return {
    tokens: { access: result.access, refresh: result.refresh },
    profile: {
      id: result.id,
      phone_e164: result.phone_e164,
      role: result.role || "CUSTOMER",
    },
  };
}

/** 2. Verify the OTP with Firebase and exchange the result with the backend. */
export async function authenticateWithFirebaseOtp(
  code: string
): Promise<{ tokens: Tokens; profile: UserProfile }> {
  const cleanCode = code.replace(/\D/g, "");
  if (cleanCode.length !== 6) {
    throw new UserFacingError("Please enter the complete 6-digit verification code.");
  }

  let idToken: string | undefined;
  const alreadySignedIn = firebase().getAuth().currentUser;
  if (alreadySignedIn) {
    // Android may have auto-verified the SMS before the user typed it.
    idToken = await alreadySignedIn.getIdToken();
  } else {
    if (!pendingConfirmation) {
      throw new UserFacingError("Your verification session expired. Please request a new OTP.");
    }
    try {
      const credential = await pendingConfirmation.confirm(cleanCode);
      idToken = await credential?.user.getIdToken();
    } catch (err) {
      throw friendlyFirebaseError(err, "Invalid verification code. Please check and try again.");
    }
  }
  if (!idToken) {
    throw new UserFacingError("Verification failed. Please request a new OTP.");
  }
  pendingConfirmation = null;
  return exchangeWithBackend(idToken);
}

/**
 * Android can verify the SMS automatically. Calls `onVerified` with backend
 * tokens if that happens while the OTP screen is open. Returns an unsubscribe fn.
 */
export function listenForAutoVerification(
  onVerified: (session: { tokens: Tokens; profile: UserProfile }) => void,
  onError: (err: Error) => void
): () => void {
  let handled = false;
  let fb: FirebaseAuthModule;
  try {
    fb = firebase();
  } catch {
    return () => undefined;
  }
  return fb.onAuthStateChanged(fb.getAuth(), (user) => {
    if (!user || handled) return;
    handled = true;
    pendingConfirmation = null;
    user
      .getIdToken()
      .then(exchangeWithBackend)
      .then(onVerified)
      .catch((err: unknown) =>
        onError(err instanceof UserFacingError ? err : new UserFacingError(userMessage(err, "Sign-in failed. Please try again.")))
      );
  });
}

export function cancelPendingOtp(): void {
  pendingConfirmation = null;
}
