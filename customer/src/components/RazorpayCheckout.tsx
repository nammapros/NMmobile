import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useMemo, useRef } from "react";
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { colors, spacing } from "../theme";

export interface RazorpayOrder {
  order_id: string;
  key_id: string;
  amount_paise: number;
  currency: string;
  /** When the backend stops accepting payment for this order (ISO time). */
  expires_at?: string;
}

export interface RazorpaySuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface Props {
  visible: boolean;
  order: RazorpayOrder | null;
  description: string;
  prefillContact?: string;
  onSuccess: (result: RazorpaySuccess) => void;
  /** User closed checkout, or Razorpay reported a failure (message is user-facing). */
  onDismiss: (failureMessage?: string) => void;
}

/**
 * Razorpay Standard Checkout rendered in a WebView.
 *
 * The amount and order come from the backend (`/bookings/{id}/payment-order/`);
 * the signature returned here MUST be verified server-side
 * (`/bookings/{id}/payment-verify/`) before treating the booking as paid.
 * `webview_intent: true` makes Razorpay hand UPI payments to installed UPI apps
 * via `upi://` links, which are opened with Linking below.
 */
export function RazorpayCheckout({
  visible,
  order,
  description,
  prefillContact,
  onSuccess,
  onDismiss,
}: Props) {
  const html = useMemo(() => {
    if (!order) return "";
    const options = {
      key: order.key_id,
      order_id: order.order_id,
      amount: order.amount_paise,
      currency: order.currency,
      name: "NammaPros",
      description,
      prefill: prefillContact ? { contact: prefillContact } : {},
      theme: { color: colors.primary },
      webview_intent: true,
    };
    return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>html,body{margin:0;height:100%;background:#fff;font-family:sans-serif}</style>
</head><body>
<script src="https://checkout.razorpay.com/v1/checkout.js" onerror="window.ReactNativeWebView.postMessage(JSON.stringify({type:'failed',fatal:true,message:'Payment checkout could not load. Please check your internet and try again.'}))"></script>
<script>
  function send(m){ window.ReactNativeWebView.postMessage(JSON.stringify(m)); }
  try {
    var options = ${JSON.stringify(options)};
    options.handler = function (r) { send({ type: "success", payload: r }); };
    options.modal = { ondismiss: function () { send({ type: "dismiss" }); }, escape: false };
    var rzp = new Razorpay(options);
    rzp.on("payment.failed", function (r) {
      // The provider's own error text is not shown to customers.
      send({ type: "failed", message: "Payment didn't go through. Please try again or use another payment method." });
    });
    rzp.open();
  } catch (e) {
    send({ type: "failed", fatal: true, message: "Payment checkout could not load. Please check your internet and try again." });
  }
</script>
</body></html>`;
  }, [order, description, prefillContact]);

  // Razorpay lets the customer retry inside checkout after a failed attempt, so a
  // failure is remembered and only reported if they then close the window.
  const lastFailure = useRef<string | undefined>(undefined);
  useEffect(() => {
    lastFailure.current = undefined;
  }, [order?.order_id, visible]);

  const handleMessage = (event: WebViewMessageEvent) => {
    let msg: { type?: string; payload?: RazorpaySuccess; message?: string; fatal?: boolean } = {};
    try {
      msg = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (msg.type === "success" && msg.payload?.razorpay_payment_id) onSuccess(msg.payload);
    else if (msg.type === "failed") {
      lastFailure.current = msg.message;
      if (msg.fatal) onDismiss(msg.message);
    } else if (msg.type === "dismiss") onDismiss(lastFailure.current);
  };

  return (
    <Modal visible={visible && Boolean(order)} animationType="slide" onRequestClose={() => onDismiss()}>
      <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
        <View style={styles.header}>
          <Pressable
            onPress={() => onDismiss()}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Close payment"
          >
            <Ionicons name="close" size={22} color={colors.ink} />
          </Pressable>
          <Text style={styles.title}>Secure payment</Text>
          <View style={styles.closeBtn} />
        </View>
        {order ? (
          <WebView
            originWhitelist={["*"]}
            source={{ html, baseUrl: "https://checkout.razorpay.com" }}
            onMessage={handleMessage}
            javaScriptEnabled
            domStorageEnabled
            thirdPartyCookiesEnabled
            sharedCookiesEnabled
            setSupportMultipleWindows={false}
            onError={() => onDismiss("Payment checkout could not load. Please check your internet and try again.")}
            startInLoadingState
            renderLoading={() => (
              <View style={styles.loading}>
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
            )}
            onShouldStartLoadWithRequest={(req) => {
              if (/^https?:|^about:|^data:/i.test(req.url)) return true;
              // upi://, intent://, tez://, phonepe://, paytmmp:// … → hand to the UPI app.
              Linking.openURL(req.url).catch(() =>
                onDismiss("No UPI app found to complete this payment. Try another method.")
              );
              return false;
            }}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    height: 52,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  closeBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 16, fontWeight: "700", color: colors.ink },
  loading: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
});
