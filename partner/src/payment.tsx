import React, { useState } from "react";
import { Linking } from "react-native";
import { api, ApiError } from "./api";
import { RazorpayCheckout } from "./razorpay";
import type { RazorpayOrder, RazorpaySuccess } from "./razorpayTypes";

export type PayKind = "recharge" | "fee";

/**
 * Pay inside the app: ask the server for a Razorpay order, open Razorpay Checkout in the app, then have the server
 * verify the payment before the wallet or joining fee changes. If the server is older and has no in-app order yet
 * (404), it falls back to the payment page in the browser.
 */
export function useInAppPayment(onPaid: () => void, description: string) {
  const [order, setOrder] = useState<RazorpayOrder | null>(null);
  const [kind, setKind] = useState<PayKind>("recharge");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paid, setPaid] = useState(false);
  const [openedInBrowser, setOpenedInBrowser] = useState(false);

  /** The same payment on Razorpay's page in the browser (a fallback if the in-app checkout cannot load). */
  const startInBrowser = async (k: PayKind) => {
    setBusy(true);
    setError("");
    try {
      const { payment_url } = k === "recharge" ? await api.rechargeWallet() : await api.joiningFeeLink();
      await Linking.openURL(payment_url);
      setOpenedInBrowser(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const start = async (k: PayKind) => {
    setKind(k);
    setBusy(true);
    setError("");
    setPaid(false);
    try {
      setOrder(k === "recharge" ? await api.rechargeOrder() : await api.joiningFeeOrder());
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        try {
          const { payment_url } = k === "recharge" ? await api.rechargeWallet() : await api.joiningFeeLink();
          await Linking.openURL(payment_url);
          setOpenedInBrowser(true);
        } catch (e2) {
          setError(e2 instanceof Error ? e2.message : "Please try again.");
        }
      } else {
        setError(e instanceof Error ? e.message : "Please try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  const onSuccess = async (result: RazorpaySuccess) => {
    setOrder(null);
    setBusy(true);
    try {
      if (kind === "recharge") await api.verifyRecharge(result);
      else await api.verifyJoiningFee(result);
      setPaid(true);
      onPaid();
    } catch (e) {
      // Money may have left the account even if this check failed; the wallet screen re-checks with Razorpay.
      setError(e instanceof Error ? e.message : "Please try again.");
      onPaid();
    } finally {
      setBusy(false);
    }
  };

  const checkout = (
    <RazorpayCheckout visible={order !== null} order={order} description={description}
      onSuccess={(r) => void onSuccess(r)} onDismiss={(msg) => { setOrder(null); if (msg) setError(msg); }} />
  );
  return { start, startInBrowser, busy, error, paid, openedInBrowser, checkout };
}
