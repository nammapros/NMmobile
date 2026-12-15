import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Modal, Platform, Pressable, StatusBar, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { colors, spacing } from "../theme";

export interface InAppPage {
  title: string;
  url: string;
}

interface Props {
  page: InAppPage | null;
  onClose: () => void;
}

/** Hides the website's own header / footer so the page reads like an app screen. */
const CLEAN_PAGE_JS = `
(function () {
  try {
    var css = "body > header, header.sticky, body footer, nav[aria-label='Bottom mobile navigation'] { display: none !important; } body { padding-bottom: 0 !important; }";
    var style = document.createElement("style");
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);
  } catch (e) {}
})();
true;
`;

/**
 * Runs before the page's own scripts. The Meta Pixel snippet stops when \`fbq\`
 * already exists, so this empty stand-in keeps the Pixel from loading or sending
 * anything inside the app (nothing to declare to Meta via the app's Data safety).
 */
const BLOCK_TRACKING_JS = `
window.fbq = function () {};
window._fbq = window.fbq;
true;
`;

/** Added to the WebView user agent so the website can recognise the app and skip tracking. */
export const APP_USER_AGENT_MARKER = "NammaProsApp";

/**
 * Shows a NammaPros web page (privacy policy, terms, etc.) inside the app.
 * Links to other sites, mail and phone open outside the app.
 */
export function InAppPageModal({ page, onClose }: Props) {
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Fresh state for each page. WebView has no web implementation, so the
  // browser build opens the page in a new tab instead.
  useEffect(() => {
    if (!page) return;
    setFailed(false);
    setLoading(true);
    if (Platform.OS === "web") {
      Linking.openURL(page.url).catch(() => undefined);
      onClose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page?.url]);

  if (!page || Platform.OS === "web") return null;

  const allowedHost = (() => {
    try {
      return new URL(page.url).host;
    } catch {
      return "";
    }
  })();

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent={false}>
      <SafeAreaView style={styles.safeArea} edges={["top", "bottom", "left", "right"]}>
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.headerBtn} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="arrow-back" size={24} color={colors.ink} />
          </Pressable>
          <Text style={styles.headerTitle} numberOfLines={1}>{page.title}</Text>
          <View style={styles.headerBtn} />
        </View>

        {failed ? (
          <View style={styles.center}>
            <Ionicons name="cloud-offline-outline" size={44} color={colors.subtle} />
            <Text style={styles.failText}>Couldn&apos;t load this page. Check your connection and try again.</Text>
            <Pressable
              onPress={() => {
                setFailed(false);
                setLoading(true);
                setReloadKey((k) => k + 1);
              }}
              style={styles.retryBtn}
            >
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <WebView
              key={reloadKey}
              source={{ uri: page.url }}
              applicationNameForUserAgent={APP_USER_AGENT_MARKER}
              injectedJavaScriptBeforeContentLoaded={BLOCK_TRACKING_JS}
              injectedJavaScript={CLEAN_PAGE_JS}
              onLoadStart={() => setLoading(true)}
              onLoadEnd={() => setLoading(false)}
              onError={() => setFailed(true)}
              onHttpError={(e) => {
                if (e.nativeEvent.statusCode >= 400) setFailed(true);
              }}
              setSupportMultipleWindows={false}
              onShouldStartLoadWithRequest={(req) => {
                if (/^about:|^data:/i.test(req.url)) return true;
                try {
                  const u = new URL(req.url);
                  if ((u.protocol === "https:" || u.protocol === "http:") && u.host === allowedHost) return true;
                } catch {
                  // Not a web URL: hand it to the OS below.
                }
                Linking.openURL(req.url).catch(() => undefined);
                return false;
              }}
            />
            {loading && (
              <View style={styles.loadingOverlay} pointerEvents="none">
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
            )}
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingTop: Platform.OS === "android" ? Math.max(StatusBar.currentHeight || 28, 28) : 0,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    height: 52,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  headerBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  headerTitle: { flex: 1, textAlign: "center", fontSize: 17, fontWeight: "700", color: colors.ink },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md },
  failText: { fontSize: 14, color: colors.muted, textAlign: "center", lineHeight: 20 },
  retryBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.primary },
  retryText: { color: colors.white, fontWeight: "800" },
});
