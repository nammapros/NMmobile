import { getAuth, onAuthStateChanged, signInWithPhoneNumber, signOut } from "@react-native-firebase/auth";
import type { PhoneConfirmation } from "./phoneAuth";

export async function sendPhoneOtp(phone: string): Promise<PhoneConfirmation> {
  const confirmation = await signInWithPhoneNumber(getAuth(), phone);
  return {
    confirm: async (code: string) => {
      const credential = await confirmation.confirm(code);
      if (!credential?.user || credential.user.phoneNumber !== phone) {
        throw new Error("The verified phone number did not match. Please try again.");
      }
      return credential.user.getIdToken();
    },
  };
}

export function watchVerifiedPhone(phone: string, onVerified: (idToken: string) => void): () => void {
  return onAuthStateChanged(getAuth(), (user) => {
    if (user?.phoneNumber === phone) {
      user.getIdToken().then(onVerified).catch(() => {});
    }
  });
}

export async function currentVerifiedPhoneToken(phone: string): Promise<string | null> {
  const user = getAuth().currentUser;
  return user?.phoneNumber === phone ? user.getIdToken() : null;
}

export async function signOutPhoneAuth(): Promise<void> {
  await signOut(getAuth());
}
