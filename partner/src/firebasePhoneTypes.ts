import type { TextKey } from "./i18n";

export interface FirebasePhone {
  /** Sends the SMS code. Resolves with a function that checks the typed code and returns a Firebase ID token. */
  send: (phone: string) => Promise<(code: string) => Promise<string>>;
  /** A fresh ID token for the signed-in phone (tokens last an hour), or null. */
  freshToken: (phone: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

/** A sign-in problem the screens show in the partner's language. */
export class PhoneCodeError extends Error {
  constructor(public key: TextKey) { super(key); }
}
