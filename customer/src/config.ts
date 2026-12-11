import Constants from "expo-constants";

interface SupportConfig {
  phone: string;
  whatsapp: string;
  email: string;
}

interface LegalConfig {
  privacyPolicyUrl: string;
  termsUrl: string;
  cancellationPolicyUrl: string;
  accountDeletionUrl: string;
}

const extra = (Constants.expoConfig?.extra ?? {}) as {
  support?: Partial<SupportConfig>;
  legal?: Partial<LegalConfig>;
};

/** Single source of truth for customer-support contact details (set in app.json `extra.support`). */
export const SUPPORT: SupportConfig = {
  phone: extra.support?.phone ?? "+917676076361",
  whatsapp: extra.support?.whatsapp ?? "917676076361",
  email: extra.support?.email ?? "support@nammapros.com",
};

/** Hosted legal pages required by the app stores (set in app.json `extra.legal`). */
export const LEGAL: LegalConfig = {
  privacyPolicyUrl: extra.legal?.privacyPolicyUrl ?? "https://nammapros.com/privacy-policy",
  termsUrl: extra.legal?.termsUrl ?? "https://nammapros.com/terms",
  cancellationPolicyUrl:
    extra.legal?.cancellationPolicyUrl ?? "https://nammapros.com/cancellation-policy",
  accountDeletionUrl: extra.legal?.accountDeletionUrl ?? "https://nammapros.com/account",
};

/** Developer-only tooling (backend switcher etc.) is compiled out of release builds. */
export const IS_DEV_BUILD = typeof __DEV__ !== "undefined" && __DEV__;
