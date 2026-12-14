import React, { useEffect, useMemo, useRef } from "react";
import { ActivityIndicator, Linking, Modal, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { checkoutOptions, type CheckoutProps, type RazorpaySuccess } from "./razorpayTypes";
import { color, Icon, Txt } from "./ui";

/**
 * Razorpay Checkout inside the app (as in the customer app): card, UPI and net banking without leaving the app.
 * UPI payments hand over to the installed UPI app. The signature returned here is verified by the server
 * before anything is credited.
 */
export function RazorpayCheckout({ visible, order, description, onSuccess, onDismiss }: CheckoutProps) {
  const html = useMemo(() => {
    if (!order) return "";
    return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>html,body{margin:0;height:100%;background:#fff;font-family:sans-serif}</style>
</head><body>
<script src="https://checkout.razorpay.com/v1/checkout.js" onerror="window.ReactNativeWebView.postMessage(JSON.stringify({type:'failed',fatal:true,message:'Payment could not load. Check your internet and try again.'}))"></script>
<script>
  function send(m){ window.ReactNativeWebView.postMessage(JSON.stringify(m)); }
  try {
    var options = ${JSON.stringify(checkoutOptions(order, description))};
    options.handler = function (r) { send({ type: "success", payload: r }); };
    options.modal = { ondismiss: function () { send({ type: "dismiss" }); }, escape: false };
    var rzp = new Razorpay(options);
    rzp.on("payment.failed", function (r) { send({ type: "failed", message: (r && r.error && r.error.description) || "Payment failed." }); });
    rzp.open();
  } catch (e) {
    send({ type: "failed", fatal: true, message: "Payment could not load. Check your internet and try again." });
  }
</script>
</body></html>`;
  }, [order, description]);

  // Razorpay lets the partner retry after a failed attempt, so a failure is only reported if they then close it.
  const lastFailure = useRef<string | undefined>(undefined);
  useEffect(() => { lastFailure.current = undefined; }, [order?.order_id, visible]);

  const onMessage = (event: WebViewMessageEvent) => {
    let msg: { type?: string; payload?: RazorpaySuccess; message?: string; fatal?: boolean } = {};
    try { msg = JSON.parse(event.nativeEvent.data); } catch { return; }
    if (msg.type === "success" && msg.payload?.razorpay_payment_id) onSuccess(msg.payload);
    else if (msg.type === "failed") { lastFailure.current = msg.message; if (msg.fatal) onDismiss(msg.message); }
    else if (msg.type === "dismiss") onDismiss(lastFailure.current);
  };

  return (
    <Modal visible={visible && Boolean(order)} animationType="slide" onRequestClose={() => onDismiss()}>
      <SafeAreaView style={{ flex: 1, backgroundColor: color.white }} edges={["top", "bottom"]}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, height: 52,
          borderBottomWidth: 1, borderBottomColor: color.line }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close payment" onPress={() => onDismiss()} hitSlop={8}
            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Icon name="close" size={22} tint={color.ink} />
          </Pressable>
          <Txt style={{ fontSize: 16, fontWeight: "700" }}>Secure payment</Txt>
          <View style={{ width: 44 }} />
        </View>
        {order ? (
          <WebView
            originWhitelist={["*"]}
            source={{ html, baseUrl: "https://checkout.razorpay.com" }}
            onMessage={onMessage}
            javaScriptEnabled
            domStorageEnabled
            thirdPartyCookiesEnabled
            sharedCookiesEnabled
            setSupportMultipleWindows={false}
            onError={() => onDismiss("Payment could not load. Check your internet and try again.")}
            startInLoadingState
            renderLoading={() => (
              <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
                <ActivityIndicator size="large" color={color.wine} />
              </View>
            )}
            onShouldStartLoadWithRequest={(req) => {
              if (/^https?:|^about:|^data:/i.test(req.url)) return true;
              // upi://, intent://, tez://, phonepe://, paytmmp:// … → hand to the UPI app.
              Linking.openURL(req.url).catch(() => onDismiss("No UPI app found to complete this payment. Try another method."));
              return false;
            }}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}
