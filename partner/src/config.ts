import Constants from "expo-constants";
import { useSyncExternalStore } from "react";

type Extra = { walletEnabled?: boolean; supportWhatsApp?: string };
const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/**
 * The prepaid wallet (balance, recharge, ₹ per accepted lead, history) follows the server: it shows while the API has
 * PARTNER_WALLET_ENABLED on (join-options says so before sign-in; the wallet endpoint answers 404 while it is off).
 * expo.extra.walletEnabled only sets what the app assumes before the server has answered.
 */
let walletOn = extra.walletEnabled === true;
const listeners = new Set<() => void>();
export function setWalletEnabled(on: boolean) {
  if (on === walletOn) return;
  walletOn = on;
  listeners.forEach((fn) => fn());
}
export function walletEnabled() { return walletOn; }
export function useWalletEnabled() {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, walletEnabled, walletEnabled);
}

/** WhatsApp number (country code, no +) for "Contact Support". */
export const SUPPORT_WHATSAPP = extra.supportWhatsApp ?? "917676076361";
