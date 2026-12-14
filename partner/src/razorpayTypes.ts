export interface RazorpayOrder {
  order_id: string;
  key_id: string;
  amount_paise: number;
  currency: string;
  name?: string;
  phone?: string;
}

export interface RazorpaySuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface CheckoutProps {
  visible: boolean;
  order: RazorpayOrder | null;
  description: string;
  onSuccess: (result: RazorpaySuccess) => void;
  /** Closed, or Razorpay reported a failure (message is shown to the partner). */
  onDismiss: (failureMessage?: string) => void;
}

/** Razorpay Standard Checkout options; the amount and order always come from the server. */
export function checkoutOptions(order: RazorpayOrder, description: string) {
  return {
    key: order.key_id,
    order_id: order.order_id,
    amount: order.amount_paise,
    currency: order.currency,
    name: "NammaPros",
    description,
    prefill: { ...(order.phone ? { contact: order.phone } : {}), ...(order.name ? { name: order.name } : {}) },
    theme: { color: "#800020" },
    webview_intent: true,
  };
}
