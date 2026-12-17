import NetInfo from "@react-native-community/netinfo";
import React, { useEffect, useRef, useState } from "react";
import { Animated, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useI18n } from "./i18n";
import { color, Icon, Txt } from "./ui";

/**
 * A slim bar that slides in above the bottom of the screen while the phone has no internet, and a short
 * "Back online" when it returns, so a weak signal never looks like the app is broken.
 */
export function OfflineBanner() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<"online" | "offline" | "back">("online");
  const slide = useRef(new Animated.Value(0)).current;
  const wasOffline = useRef(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = NetInfo.addEventListener((net) => {
      // isInternetReachable is null while unknown: only a clear "no" counts as offline.
      const offline = net.isConnected === false || net.isInternetReachable === false;
      if (offline) {
        if (timer) clearTimeout(timer);
        timer = undefined;
        wasOffline.current = true;
        setState("offline");
      } else if (wasOffline.current) {
        // Only the first "online" after an outage starts the timer; later online events must not cancel it,
        // or "Back online" would stay on screen for good.
        wasOffline.current = false;
        setState("back");
        timer = setTimeout(() => { timer = undefined; setState("online"); }, 2500);
      }
    });
    return () => { unsubscribe(); if (timer) clearTimeout(timer); };
  }, []);

  useEffect(() => {
    Animated.timing(slide, { toValue: state === "online" ? 0 : 1, duration: 220, useNativeDriver: true }).start();
  }, [slide, state]);

  const offline = state === "offline";
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite"
      style={{ position: "absolute", left: 16, right: 16, bottom: insets.bottom + 76, opacity: slide,
        transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }}>
      {state !== "online" && (
        <View accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14,
          paddingHorizontal: 14, paddingVertical: 11, backgroundColor: offline ? "#1c1917" : color.ok,
          shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}>
          <Icon name={offline ? "cloud-offline-outline" : "cloud-done-outline"} size={20} tint={color.white} />
          <View style={{ flex: 1 }}>
            <Txt style={{ color: color.white, fontWeight: "600", fontSize: 14 }}>{offline ? t("offlineTitle") : t("backOnline")}</Txt>
            {offline ? <Txt style={{ color: "#ffffffcc", fontSize: 12 }}>{t("offlineHintBar")}</Txt> : null}
          </View>
        </View>
      )}
    </Animated.View>
  );
}
