import Constants from "expo-constants";

type Extra = { walletEnabled?: boolean; supportWhatsApp?: string };
const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/**
 * The prepaid wallet (recharge, ₹ per lead, transaction history) and its service agreement are built but stay hidden
 * until the API has the wallet endpoints (see README → Wallet). Set expo.extra.walletEnabled to true in app.json then.
 */
export const WALLET_ENABLED = extra.walletEnabled === true;

/** WhatsApp number (country code, no +) for "Contact Support". */
export const SUPPORT_WHATSAPP = extra.supportWhatsApp ?? "917676076361";
