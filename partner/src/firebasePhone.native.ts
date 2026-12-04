// Android/iOS: Firebase sends and checks the SMS code (project nammapro-api, app com.nammapros.partner).
// Expo Go has no Firebase native module; there the app falls back to the server's own SMS code (development only).
import { PhoneCodeError, type FirebasePhone } from "./firebasePhoneTypes";
import type { TextKey } from "./i18n";

type AuthModule = typeof import("@react-native-firebase/auth");

let mod: AuthModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  mod = require("@react-native-firebase/auth") as AuthModule;
  mod.getAuth();
} catch {
  mod = null;
}

const MESSAGES: Record<string, TextKey> = {
  "auth/invalid-verification-code": "codeWrong",
  "auth/code-expired": "codeExpired",
  "auth/session-expired": "codeExpired",
  "auth/too-many-requests": "codeTooMany",
  "auth/quota-exceeded": "codeTooMany",
  "auth/invalid-phone-number": "phoneInvalid",
  "auth/network-request-failed": "noInternet",
};

function friendly(e: unknown): Error {
  const code = (e as { code?: string })?.code ?? "";
  return new PhoneCodeError(MESSAGES[code] ?? "codeSendFailed");
}

export const firebasePhone: FirebasePhone | null = mod && {
  send: async (phone) => {
    const auth = mod!;
    let confirmation;
    try {
      confirmation = await auth.signInWithPhoneNumber(auth.getAuth(), phone);
    } catch (e) {
      throw friendly(e);
    }
    return async (code) => {
      // Android can read the SMS and sign in by itself before the partner types the code.
      const already = auth.getAuth().currentUser;
      if (already?.phoneNumber === phone) return already.getIdToken();
      try {
        const credential = await confirmation.confirm(code);
        if (!credential?.user || credential.user.phoneNumber !== phone) throw new PhoneCodeError("codeWrong");
        return await credential.user.getIdToken();
      } catch (e) {
        throw e instanceof PhoneCodeError ? e : friendly(e);
      }
    };
  },
  freshToken: async (phone) => {
    const user = mod!.getAuth().currentUser;
    return user?.phoneNumber === phone ? user.getIdToken() : null;
  },
  signOut: async () => { await mod!.signOut(mod!.getAuth()).catch(() => undefined); },
};
