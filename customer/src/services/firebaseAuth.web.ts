/**
 * Web build stub. Phone sign-in uses the native Firebase SDK and is only
 * available in the Android / iOS apps. Same exports as firebaseAuth.ts.
 */
import type { Tokens } from "../api";
import { UserFacingError } from "../utils/errors";
import type { UserProfile } from "../types";

export { formatIndianPhoneNumber, isValidIndianPhoneNumber } from "../utils/phone";

export interface SendOtpResult {
  phoneNumber: string;
  message: string;
}

const UNSUPPORTED = "Sign-in is available in the NammaPros mobile app.";

export const SIGN_IN_UNAVAILABLE_MESSAGE = UNSUPPORTED;

export function isPhoneSignInAvailable(): boolean {
  return false;
}

export async function sendFirebaseOtp(_rawPhone: string, _forceResend = false): Promise<SendOtpResult> {
  throw new UserFacingError(UNSUPPORTED);
}

export async function authenticateWithFirebaseOtp(
  _code: string
): Promise<{ tokens: Tokens; profile: UserProfile }> {
  throw new UserFacingError(UNSUPPORTED);
}

export function listenForAutoVerification(
  _onVerified: (session: { tokens: Tokens; profile: UserProfile }) => void,
  _onError: (err: Error) => void
): () => void {
  return () => undefined;
}

export function cancelPendingOtp(): void {}
