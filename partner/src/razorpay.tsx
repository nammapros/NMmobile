// Web preview: Razorpay Checkout loads straight into the page (the phone builds use razorpay.native.tsx).
import { useEffect } from "react";
import { checkoutOptions, type CheckoutProps, type RazorpaySuccess } from "./razorpayTypes";

type RazorpayCtor = new (options: Record<string, unknown>) => { open: () => void; on: (e: string, fn: (r: unknown) => void) => void };

function loadScript(): Promise<RazorpayCtor> {
  const w = globalThis as unknown as { Razorpay?: RazorpayCtor; document?: Document };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  return new Promise((resolve, reject) => {
    const s = w.document!.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error("Razorpay did not load")));
    s.onerror = () => reject(new Error("Razorpay did not load"));
    w.document!.body.appendChild(s);
  });
}

export function RazorpayCheckout({ visible, order, description, onSuccess, onDismiss }: CheckoutProps) {
  useEffect(() => {
    if (!visible || !order) return;
    let failure: string | undefined;
    loadScript().then((Razorpay) => {
      const rzp = new Razorpay({
        ...checkoutOptions(order, description),
        handler: (r: RazorpaySuccess) => onSuccess(r),
        modal: { ondismiss: () => onDismiss(failure), escape: false },
      });
      rzp.on("payment.failed", (r) => { failure = (r as { error?: { description?: string } })?.error?.description ?? "Payment failed."; });
      rzp.open();
    }).catch(() => onDismiss("Payment could not load. Check your internet and try again."));
    // Open once per order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, order?.order_id]);
  return null;
}
