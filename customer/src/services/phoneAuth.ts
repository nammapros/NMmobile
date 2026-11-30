export interface PhoneConfirmation {
  confirm: (code: string) => Promise<string>;
}

export async function sendPhoneOtp(_phone: string): Promise<PhoneConfirmation> {
  throw new Error("Phone sign-in requires the NammaPros Android or iOS development build.");
}

export function watchVerifiedPhone(_phone: string, _onVerified: (idToken: string) => void): () => void {
  return () => {};
}

export async function currentVerifiedPhoneToken(_phone: string): Promise<string | null> {
  return null;
}

export async function signOutPhoneAuth(): Promise<void> {}
