import { MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useEffect, useRef } from "react";
import { Animated, Easing, Image, StyleSheet, View, useWindowDimensions } from "react-native";
import { useI18n } from "../i18n";
import { color, Skyline, Txt } from "../ui";

type McIcon = React.ComponentProps<typeof MaterialCommunityIcons>["name"];
/** The trades a NammaPros partner does, circling the logo. */
const TOOLS: McIcon[] = [
  "air-conditioner", "pipe-wrench", "lightning-bolt", "broom", "washing-machine", "television", "hand-saw", "fridge-outline",
];
const INTRO_MS = 2300;

/**
 * Animated intro after the native splash (same wine background and white logo, so the hand-off is seamless):
 * the logo settles in, service icons pop out around it and slowly orbit, a pulse ring spreads, then the tagline.
 * Calls onDone once the intro has played; the app shows it until its first screen is ready too.
 */
export function AnimatedSplash({ onDone }: { onDone?: () => void }) {
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const logo = useRef(new Animated.Value(0)).current;
  const burst = useRef(TOOLS.map(() => new Animated.Value(0))).current;
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const tagline = useRef(new Animated.Value(0)).current;
  const doneRef = useRef(onDone);
  useEffect(() => { doneRef.current = onDone; }, [onDone]);

  useEffect(() => {
    const native = { useNativeDriver: true };
    Animated.timing(logo, { toValue: 1, duration: 550, easing: Easing.out(Easing.back(1.6)), ...native }).start();
    Animated.stagger(70, burst.map((v) => Animated.spring(v, { toValue: 1, friction: 6, tension: 70, ...native }))).start();
    const spinning = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, ...native }));
    const pulsing = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), ...native }));
    spinning.start();
    pulsing.start();
    Animated.timing(tagline, { toValue: 1, duration: 500, delay: 900, ...native }).start();
    const timer = setTimeout(() => doneRef.current?.(), INTRO_MS);
    return () => { clearTimeout(timer); spinning.stop(); pulsing.stop(); };
  }, [logo, burst, spin, pulse, tagline]);

  const radius = Math.min(width * 0.36, 150);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const counter = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-360deg"] });

  return (
    <View style={styles.root} accessibilityLabel="NammaPros Partner">
      <View style={styles.center}>
        {/* Pulse ring spreading from the logo */}
        <Animated.View pointerEvents="none" style={[styles.ring, {
          width: radius * 2, height: radius * 2, borderRadius: radius,
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
          transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1.25] }) }],
        }]} />
        {/* Orbit of service icons */}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, { transform: [{ rotate }] }]}>
          {TOOLS.map((name, i) => {
            const angle = (i / TOOLS.length) * Math.PI * 2 - Math.PI / 2;
            const v = burst[i]!;
            return (
              <Animated.View key={name} style={[styles.tool, {
                opacity: v,
                transform: [
                  { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * radius] }) },
                  { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * radius] }) },
                  { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) },
                  { rotate: counter },
                ],
              }]}>
                <MaterialCommunityIcons name={name} size={24} color={color.white} />
              </Animated.View>
            );
          })}
        </Animated.View>
        <Animated.View style={{ opacity: logo, transform: [{ scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }}>
          <Image source={require("../../assets/splash-icon.png")} style={{ width: 280, height: 280 }} resizeMode="contain"
            accessibilityIgnoresInvertColors />
        </Animated.View>
      </View>
      <Animated.View style={[styles.taglineBox, {
        opacity: tagline, transform: [{ translateY: tagline.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
      }]}>
        <Txt style={styles.tagline}>{t("tagline")}</Txt>
      </Animated.View>
      <View pointerEvents="none" style={styles.skyline}><Skyline height={70} opacity={0.18} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.wine },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", borderWidth: 2, borderColor: color.white },
  tool: {
    position: "absolute", width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center",
    backgroundColor: "#ffffff26", borderWidth: 1, borderColor: "#ffffff40",
  },
  taglineBox: { position: "absolute", left: 0, right: 0, bottom: 110, alignItems: "center" },
  tagline: { color: color.white, fontSize: 16, fontWeight: "600", letterSpacing: 0.3 },
  skyline: { position: "absolute", left: 0, right: 0, bottom: 0, height: 70 },
});
