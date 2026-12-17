import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef } from "react";
import {
  ActivityIndicator, BackHandler, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type PressableProps, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path, Rect } from "react-native-svg";
import { useI18n, type TextKey } from "./i18n";

/** NammaPros partner look: wine red on soft rose, Poppins, rounded cards, pill buttons, a city skyline at the foot. */
export const color = {
  wine: "#800020", wineDark: "#5c0017", rose: "#fbe9ee", roseSoft: "#fdf4f6", blush: "#f3c9d4",
  ink: "#1c1917", muted: "#6b6168", line: "#efe3e7", bg: "#fdf8f9", white: "#ffffff",
  ok: "#1f8a4c", okBg: "#e7f5ec", warn: "#9a5b00", warnBg: "#fff3d6", err: "#b42318", errBg: "#fdecea",
};

export const font = {
  regular: "Poppins_400Regular", medium: "Poppins_500Medium", semibold: "Poppins_600SemiBold", bold: "Poppins_700Bold",
};
const familyFor = (weight?: TextStyle["fontWeight"]) =>
  weight === "500" ? font.medium : weight === "600" ? font.semibold
    : weight === "700" || weight === "800" || weight === "900" || weight === "bold" ? font.bold : font.regular;

/** Text in Poppins. A fontWeight in the style picks the matching Poppins face (Android ignores weights on custom fonts). */
export function Txt({ style, ...rest }: TextProps) {
  const flat = StyleSheet.flatten(style) ?? {};
  return <Text {...rest} style={[{ color: color.ink, fontSize: 15 }, flat, { fontFamily: familyFor(flat.fontWeight), fontWeight: "normal" }]} />;
}

export type IconName = React.ComponentProps<typeof Ionicons>["name"];
export function Icon({ name, size = 22, tint = color.wine }: { name: IconName; size?: number; tint?: string }) {
  return <Ionicons name={name} size={size} color={tint} />;
}

export function Logo({ height = 34 }: { height?: number }) {
  return <Image source={require("../assets/brand/logo.png")} accessibilityLabel="namma pros." style={{ height, width: height * (968 / 201) }} resizeMode="contain" />;
}

/** Pink city skyline (temples, towers, domes, homes) that sits at the bottom of every screen. */
const SKYLINE = (() => {
  const heights = [18, 34, 22, 52, 26, 40, 16, 60, 30, 24, 44, 20, 36, 56, 22, 30, 48, 18, 38, 26, 42, 20];
  const shapes: { kind: "rect" | "path"; d?: string; x?: number; y?: number; w?: number; h?: number }[] = [];
  let x = 0;
  heights.forEach((h, i) => {
    const w = 14 + ((i * 7) % 12);
    const top = 100 - h;
    if (i % 5 === 3) {
      shapes.push({ kind: "path", d: `M${x} 100 L${x + 3} ${top + 10} L${x + w / 2} ${top - 8} L${x + w - 3} ${top + 10} L${x + w} 100 Z` });
    } else if (i % 4 === 1) {
      shapes.push({ kind: "rect", x, y: top + 8, w, h: h - 8 });
      shapes.push({ kind: "path", d: `M${x} ${top + 9} Q${x + w / 2} ${top - 8} ${x + w} ${top + 9} Z` });
    } else {
      shapes.push({ kind: "rect", x, y: top, w, h });
    }
    x += w + 2;
  });
  return { shapes, width: x };
})();

export function Skyline({ height = 90, opacity = 0.45 }: { height?: number; opacity?: number }) {
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height, opacity }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${SKYLINE.width} 100`} preserveAspectRatio="none">
        {SKYLINE.shapes.map((p, i) => (p.kind === "rect"
          ? <Rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} fill={color.blush} />
          : <Path key={i} d={p.d} fill={color.blush} />))}
      </Svg>
    </View>
  );
}

/** Light header: back arrow, the logo or a title, and actions on the right. */
export function Header({ title, onBack, right, logo }: { title?: string; onBack?: () => void; right?: React.ReactNode; logo?: boolean }) {
  return (
    <View style={s.header}>
      <View style={{ width: 44 }}>
        {onBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={10} style={s.iconBtn}>
            <Icon name="arrow-back" size={24} tint={color.ink} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ flex: 1, alignItems: "center" }}>
        {logo || !title ? <Logo height={28} /> : <Txt style={s.headerTitle} numberOfLines={1}>{title}</Txt>}
      </View>
      <View style={{ minWidth: 44, flexDirection: "row", justifyContent: "flex-end", gap: 6 }}>{right}</View>
    </View>
  );
}

/** Older screens call TopBar with the app name; it is the light header with the logo. */
export function TopBar({ right, onBack }: { title?: string; right?: React.ReactNode; onBack?: () => void }) {
  return <Header logo right={right} onBack={onBack} />;
}

export function Screen({ children, scroll = true, header, skyline = true, footer }: {
  children: React.ReactNode; scroll?: boolean; header?: React.ReactNode; skyline?: boolean; footer?: React.ReactNode;
}) {
  return (
    <SafeAreaView style={s.safe} edges={["top", "left", "right", "bottom"]}>
      <LinearGradient colors={[color.white, color.roseSoft]} style={StyleSheet.absoluteFill} />
      {skyline && <Skyline />}
      {header}
      {scroll ? (
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      ) : <View style={[s.content, { flex: 1 }]}>{children}</View>}
      {footer ? <View style={s.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function LangToggle() {
  const { t, toggle } = useI18n();
  return (
    <Pressable accessibilityRole="button" onPress={toggle} style={s.langBtn}>
      <Txt style={s.langText}>{t("language")}</Txt>
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function H1({ children, center }: { children: React.ReactNode; center?: boolean }) {
  return <Txt style={[s.h1, center && { textAlign: "center" }]} accessibilityRole="header">{children}</Txt>;
}
export function H2({ children, center }: { children: React.ReactNode; center?: boolean }) {
  return <Txt style={[s.h2, center && { textAlign: "center" }]} accessibilityRole="header">{children}</Txt>;
}
export function Muted({ children, center }: { children: React.ReactNode; center?: boolean }) {
  return <Txt style={[s.muted, center && { textAlign: "center" }]}>{children}</Txt>;
}
export function Label({ children }: { children: React.ReactNode }) { return <Txt style={s.label}>{children}</Txt>; }

type BtnKind = "primary" | "secondary" | "ghost" | "ok" | "light";
export function Button({ title, kind = "primary", busy, style, icon, iconRight, ...rest }: PressableProps & {
  title: string; kind?: BtnKind; busy?: boolean; style?: StyleProp<ViewStyle>; icon?: IconName; iconRight?: IconName;
}) {
  const disabled = rest.disabled || busy;
  const fg = kind === "primary" || kind === "ok" ? color.white : kind === "ghost" ? color.ink : color.wine;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled, busy: !!busy }} {...rest} disabled={disabled}
      style={({ pressed }) => [s.btn, s[`btn_${kind}`], disabled && s.btnDisabled, pressed && !disabled && { opacity: 0.85 }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, maxWidth: "100%" }}>
          {icon ? <Icon name={icon} size={20} tint={fg} /> : null}
          <Txt style={[s.btnText, { color: fg, flexShrink: 1, textAlign: "center" }]} numberOfLines={2}>{title}</Txt>
          {iconRight ? <Icon name={iconRight} size={20} tint={fg} /> : null}
        </View>
      )}
    </Pressable>
  );
}

/** Input in a rounded card. With an icon it reads like the mockups (label as the placeholder); a small label appears once filled. */
export function Field({ label, icon, right, ...rest }: TextInputProps & { label: string; icon?: IconName; right?: React.ReactNode }) {
  const filled = Boolean(rest.value);
  const multiline = Boolean(rest.multiline);
  return (
    <View style={{ gap: 4 }}>
      {(!icon || filled || multiline) && <Txt style={s.fieldLabel}>{label}</Txt>}
      <View style={[s.field, rest.editable === false && { backgroundColor: color.roseSoft }, multiline && { alignItems: "flex-start", paddingVertical: 10 }]}>
        {icon ? <Icon name={icon} size={20} tint={color.muted} /> : null}
        <TextInput placeholderTextColor="#9b8f95" accessibilityLabel={label} placeholder={icon && !multiline ? label : rest.placeholder}
          {...rest} style={[s.input, multiline && { minHeight: 72, textAlignVertical: "top" }]} />
        {right}
      </View>
    </View>
  );
}

/** List row for a document or setting: icon, title, hint, and a tick once done. */
export function Row({ icon, title, hint, done, onPress, preview }: {
  icon: IconName; title: string; hint?: string; done?: boolean; onPress?: () => void; preview?: string;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ checked: !!done }} onPress={onPress}
      style={({ pressed }) => [s.row, done && { borderColor: color.ok }, pressed && { opacity: 0.85 }]}>
      <View style={s.rowIcon}>
        {preview ? <Image source={{ uri: preview }} style={{ width: 44, height: 44, borderRadius: 10 }} /> : <Icon name={icon} size={24} tint={color.ink} />}
      </View>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontWeight: "600", fontSize: 15 }}>{title}</Txt>
        {hint ? <Txt style={{ fontSize: 12, color: color.muted }}>{hint}</Txt> : null}
      </View>
      <Icon name={done ? "checkmark-circle" : "chevron-forward"} size={22} tint={done ? color.ok : color.muted} />
    </Pressable>
  );
}

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress} style={[s.chip, on && s.chipOn]}>
      {on ? <Icon name="checkmark" size={16} /> : null}
      <Txt style={[s.chipText, on && { color: color.wine }]}>{label}</Txt>
    </Pressable>
  );
}

export function Checkbox({ checked, onPress, children }: { checked: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onPress} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
      <View style={[s.box, checked && { backgroundColor: color.wine, borderColor: color.wine }]}>
        {checked && <Icon name="checkmark" size={16} tint={color.white} />}
      </View>
      <Txt style={{ flex: 1, fontSize: 14 }}>{children}</Txt>
    </Pressable>
  );
}

export function Notice({ text, tone = "ok", icon }: { text: string; tone?: "ok" | "warn" | "error" | "info"; icon?: IconName }) {
  if (!text) return null;
  const bg = tone === "error" ? color.errBg : tone === "warn" ? color.warnBg : tone === "info" ? color.rose : color.okBg;
  const fg = tone === "error" ? color.err : tone === "warn" ? color.warn : tone === "info" ? color.wine : color.ok;
  const name: IconName = icon ?? (tone === "error" ? "alert-circle-outline" : tone === "warn" ? "time-outline" : tone === "info" ? "information-circle-outline" : "checkmark-circle-outline");
  return (
    <View accessibilityLiveRegion="polite" style={[s.notice, { backgroundColor: bg }]}>
      <Icon name={name} size={20} tint={fg} />
      <Txt style={{ flex: 1, color: fg, fontWeight: "500", fontSize: 14 }}>{text}</Txt>
    </View>
  );
}

/** Round icon on a soft rose blob: the illustrations on the status screens. */
export function Badge({ icon, size = 120, tint = color.wine, bg = color.rose }: { icon: IconName; size?: number; tint?: string; bg?: string }) {
  return (
    <View style={{ alignSelf: "center", width: size * 1.5, height: size * 1.2, alignItems: "center", justifyContent: "center" }}>
      <View style={{ position: "absolute", width: size * 1.4, height: size, borderRadius: size, backgroundColor: bg, transform: [{ rotate: "-8deg" }] }} />
      <Icon name={icon} size={size * 0.7} tint={tint} />
    </View>
  );
}

/** Green tick with confetti rays: "Registration Successful", "Profile Activated". */
export function SuccessBurst({ size = 110 }: { size?: number }) {
  const rays = ["#e11d48", "#f59e0b", "#16a34a", "#3b82f6", "#a21caf", "#f97316", "#0ea5e9", "#84cc16"];
  return (
    <View style={{ alignSelf: "center", width: size * 1.9, height: size * 1.7, alignItems: "center", justifyContent: "center" }}>
      {rays.map((c, i) => {
        const a = (i / rays.length) * Math.PI * 2;
        const r = size * 0.78;
        return <View key={i} style={{ position: "absolute", width: 5, height: 16, borderRadius: 3, backgroundColor: c,
          left: size * 0.95 + Math.cos(a) * r - 2.5, top: size * 0.85 + Math.sin(a) * r - 8, transform: [{ rotate: `${(a * 180) / Math.PI + 90}deg` }] }} />;
      })}
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: "#22a84a", alignItems: "center", justifyContent: "center",
        borderWidth: 6, borderColor: "#d9f2e1" }}>
        <Icon name="checkmark" size={size * 0.62} tint={color.white} />
      </View>
    </View>
  );
}

/** Submitted → Under review → Approved. */
/** Submitted → Verified → Payment → Activated. step 5 = all done. */
export function Tracker({ step }: { step: 1 | 2 | 3 | 4 | 5 }) {
  const { t } = useI18n();
  // Finished steps say what happened ("Verified"); the current one says what is happening now ("Verifying").
  const names: TextKey[] = ["trackSubmitted", "trackVerified", "trackPayment", "trackActivated"];
  const nowNames: TextKey[] = ["trackSubmitted", "trackVerifying", "trackPaymentDue", "trackActivating"];
  return (
    <View style={{ flexDirection: "row", marginVertical: 8 }}>
      {names.map((k, i) => {
        const n = i + 1;
        const done = n < step;
        const now = n === step;
        return (
          <View key={k} style={{ flex: 1, alignItems: "center", gap: 6 }}>
            {i > 0 && <View style={{ position: "absolute", top: 15, right: "50%", width: "100%", height: 3, backgroundColor: done || now ? (done ? color.ok : color.wine) : color.line }} />}
            <View style={[s.dot, done && { backgroundColor: color.ok, borderColor: color.ok }, now && { backgroundColor: color.wine, borderColor: color.wine }]}>
              <Icon name={done ? "checkmark" : now ? "time" : "ellipse-outline"} size={16} tint={done || now ? color.white : color.muted} />
            </View>
            <Txt style={{ fontSize: 12, textAlign: "center", color: now || done ? color.ink : color.muted, fontWeight: now ? "600" : "400" }}>{t(now ? nowNames[i]! : k)}</Txt>
          </View>
        );
      })}
    </View>
  );
}

/** Thin progress bar for the join steps. */
export function Progress({ step, of }: { step: number; of: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessibilityLabel={`${step} / ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < step ? color.wine : color.line }} />
      ))}
    </View>
  );
}

const STEPS: TextKey[] = ["stepAbout", "stepDocs", "stepFee", "stepReview"];
export function Steps({ step }: { step: 1 | 2 | 3 | 4 }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: 6 }}>
      <Progress step={step} of={4} />
      <Txt style={{ fontSize: 12, color: color.muted }}>{step} / 4 · {t(STEPS[step - 1])}</Txt>
    </View>
  );
}

/** Android back button: run `onBack` instead of closing the app while this screen is shown. */
export function useBack(onBack: (() => void) | null) {
  const ref = useRef(onBack);
  useEffect(() => { ref.current = onBack; });
  const enabled = Boolean(onBack);
  useEffect(() => {
    if (!enabled) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!ref.current) return false;
      ref.current();
      return true;
    });
    return () => sub.remove();
  }, [enabled]);
}

/**
 * NammaPros-branded pop-up (instead of the phone's plain system alert): an icon badge, title, message and up to
 * two pill buttons. tone "danger" shows a red badge for destructive questions.
 */
export function BrandDialog({ visible, icon, title, message, tone = "brand", confirm, cancel, onConfirm, onCancel, busy }: {
  visible: boolean; icon: IconName; title: string; message: string; tone?: "brand" | "danger" | "ok";
  confirm: string; cancel?: string; onConfirm: () => void; onCancel?: () => void; busy?: boolean;
}) {
  const tint = tone === "danger" ? color.err : tone === "ok" ? color.ok : color.wine;
  const bg = tone === "danger" ? color.errBg : tone === "ok" ? color.okBg : color.rose;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel ?? onConfirm}>
      <View style={{ flex: 1, backgroundColor: "#1c1917a6", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <View accessibilityRole="alert" style={{ width: "100%", maxWidth: 380, backgroundColor: color.white, borderRadius: 24,
          paddingHorizontal: 22, paddingTop: 26, paddingBottom: 18, gap: 10, alignItems: "center", overflow: "hidden" }}>
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 6, backgroundColor: color.wine }} />
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
            <Icon name={icon} size={32} tint={tint} />
          </View>
          <Logo height={20} />
          <Txt style={{ fontSize: 19, fontWeight: "700", textAlign: "center" }}>{title}</Txt>
          <Txt style={{ fontSize: 14, color: color.muted, textAlign: "center", lineHeight: 21 }}>{message}</Txt>
          <View style={{ alignSelf: "stretch", gap: 4, marginTop: 8 }}>
            <Button title={confirm} busy={busy} onPress={onConfirm}
              style={tone === "danger" ? { backgroundColor: color.err, borderColor: color.err } : undefined} />
            {cancel && onCancel ? <Button title={cancel} kind="ghost" onPress={onCancel} /> : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: color.white, gap: 24 }}>
      <Logo height={40} />
      <ActivityIndicator size="large" color={color.wine} />
    </View>
  );
}

/** Numbered steps joined by a line (1 — 2 — 3 — 4), the current one filled, finished ones ticked. */
export function StepDots({ step, labels }: { step: number; labels: string[] }) {
  return (
    <View style={{ gap: 8 }} accessibilityLabel={`${step} / ${labels.length} · ${labels[step - 1]}`}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {labels.map((_, i) => {
          const n = i + 1;
          const done = n < step;
          const now = n === step;
          return (
            <React.Fragment key={n}>
              {i > 0 && <View style={{ flex: 1, height: 2, backgroundColor: n <= step ? color.wine : color.line }} />}
              <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center",
                backgroundColor: done || now ? color.wine : color.white, borderWidth: 1.5, borderColor: done || now ? color.wine : color.line }}>
                {done ? <Icon name="checkmark" size={16} tint={color.white} />
                  : <Txt style={{ fontSize: 13, fontWeight: "600", color: now ? color.white : color.muted }}>{n}</Txt>}
              </View>
            </React.Fragment>
          );
        })}
      </View>
      <Txt style={{ fontSize: 12, color: color.muted }}>{labels[step - 1]}</Txt>
    </View>
  );
}

/** Dashed tile that takes a photo ("+ Upload Front"); shows the photo with a green tick once picked. */
export function UploadTile({ label, icon = "id-card-outline", uri, onPress, hint }: {
  label: string; icon?: IconName; uri?: string; onPress: () => void; hint?: string;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ checked: !!uri }} onPress={onPress}
      style={({ pressed }) => [s.tile, uri && { borderStyle: "solid", borderColor: color.ok, backgroundColor: color.white }, pressed && { opacity: 0.85 }]}>
      {uri ? (
        <>
          <Image source={{ uri }} style={{ width: "100%", height: 86, borderRadius: 10 }} resizeMode="cover" />
          <View style={{ position: "absolute", top: 6, right: 6, backgroundColor: color.white, borderRadius: 12 }}>
            <Icon name="checkmark-circle" size={24} tint={color.ok} />
          </View>
          <Txt style={{ fontSize: 12, color: color.ok, fontWeight: "600" }} numberOfLines={1}>{label}</Txt>
        </>
      ) : (
        <>
          <View style={{ height: 52, justifyContent: "center" }}><Icon name={icon} size={30} tint={color.wine} /></View>
          <Txt style={{ fontSize: 13, fontWeight: "600", textAlign: "center" }} numberOfLines={2}>+ {label}</Txt>
          {hint ? <Txt style={{ fontSize: 11, color: color.muted, textAlign: "center" }} numberOfLines={2}>{hint}</Txt> : null}
        </>
      )}
    </Pressable>
  );
}

/** Small figure card on Home: "12 New requests". */
export function StatCard({ icon, value, label, highlight, onPress }: {
  icon: IconName; value: string | number; label: string; highlight?: boolean; onPress?: () => void;
}) {
  return (
    <Pressable accessibilityRole={onPress ? "button" : undefined} onPress={onPress} disabled={!onPress}
      style={[s.stat, highlight && { backgroundColor: color.rose, borderColor: color.blush }]}>
      <Icon name={icon} size={20} tint={color.wine} />
      <Txt style={{ fontSize: 24, fontWeight: "700", color: color.ink }}>{value}</Txt>
      <Txt style={{ fontSize: 12, color: color.muted }} numberOfLines={2}>{label}</Txt>
    </Pressable>
  );
}

export type Tab = "home" | "jobs" | "earnings" | "profile";
/** Bottom navigation: Home, Jobs, Earnings, Profile. */
export function TabBar({ tab, onTab, badge }: { tab: Tab; onTab: (t: Tab) => void; badge?: number }) {
  const { t } = useI18n();
  const items: { key: Tab; icon: IconName; on: IconName; label: TextKey }[] = [
    { key: "home", icon: "home-outline", on: "home", label: "tabHome" },
    { key: "jobs", icon: "calendar-outline", on: "calendar", label: "tabJobs" },
    { key: "earnings", icon: "wallet-outline", on: "wallet", label: "tabEarnings" },
    { key: "profile", icon: "person-outline", on: "person", label: "tabProfile" },
  ];
  return (
    <SafeAreaView edges={["bottom"]} style={s.tabBar}>
      {items.map((it) => {
        const on = tab === it.key;
        return (
          <Pressable key={it.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onTab(it.key)} style={s.tabItem}>
            <View>
              <Icon name={on ? it.on : it.icon} size={23} tint={on ? color.wine : color.muted} />
              {it.key === "home" && badge ? <View style={s.tabBadge} /> : null}
            </View>
            <Txt style={{ fontSize: 11, color: on ? color.wine : color.muted, fontWeight: on ? "600" : "400" }}>{t(it.label)}</Txt>
          </Pressable>
        );
      })}
    </SafeAreaView>
  );
}

export const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.white },
  content: { padding: 20, gap: 14, paddingBottom: 120 },
  footer: { paddingHorizontal: 20, paddingBottom: 16, paddingTop: 8, gap: 10 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 10, minHeight: 56 },
  headerTitle: { fontSize: 18, fontWeight: "700" },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  langBtn: { borderWidth: 1.5, borderColor: color.blush, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: color.white },
  langText: { color: color.wine, fontWeight: "600", fontSize: 13 },
  card: { backgroundColor: color.white, borderRadius: 18, borderWidth: 1, borderColor: color.line, padding: 16, gap: 12,
    shadowColor: "#800020", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  h1: { fontSize: 24, fontWeight: "700", letterSpacing: -0.3 },
  h2: { fontSize: 18, fontWeight: "600" },
  muted: { fontSize: 14, color: color.muted, lineHeight: 21 },
  label: { fontSize: 14, fontWeight: "600" },
  fieldLabel: { fontSize: 12, fontWeight: "500", color: color.muted, marginLeft: 4 },
  btn: { minHeight: 54, borderRadius: 30, alignItems: "center", justifyContent: "center", paddingHorizontal: 22 },
  btn_primary: { backgroundColor: color.wine, shadowColor: "#800020", shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  btn_ok: { backgroundColor: color.wine },
  btn_secondary: { backgroundColor: color.white, borderWidth: 2, borderColor: color.wine },
  btn_light: { backgroundColor: color.white },
  btn_ghost: { backgroundColor: "transparent" },
  btnDisabled: { opacity: 0.45 },
  btnText: { fontSize: 16, fontWeight: "600" },
  field: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: color.line, borderRadius: 14,
    paddingHorizontal: 14, backgroundColor: color.white, shadowColor: "#800020", shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  input: { flex: 1, fontSize: 15, color: color.ink, fontFamily: font.regular, paddingVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: color.line, backgroundColor: color.white,
    shadowColor: "#800020", shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  rowIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: color.roseSoft },
  chip: { minHeight: 42, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: color.line, backgroundColor: color.white,
    flexDirection: "row", alignItems: "center", gap: 4 },
  chipOn: { borderColor: color.wine, backgroundColor: color.rose },
  chipText: { fontSize: 14, fontWeight: "500" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: color.blush, backgroundColor: color.white, alignItems: "center", justifyContent: "center", marginTop: 1 },
  notice: { borderRadius: 14, padding: 12, flexDirection: "row", gap: 10, alignItems: "center" },
  tile: { flex: 1, minHeight: 128, borderRadius: 14, borderWidth: 1.5, borderStyle: "dashed", borderColor: color.blush,
    backgroundColor: color.roseSoft, alignItems: "center", justifyContent: "center", padding: 8, gap: 4 },
  stat: { flex: 1, borderRadius: 16, borderWidth: 1, borderColor: color.line, backgroundColor: color.white, padding: 12, gap: 4 },
  tabBar: { flexDirection: "row", borderTopWidth: 1, borderTopColor: color.line, backgroundColor: color.white, paddingTop: 6 },
  tabItem: { flex: 1, alignItems: "center", gap: 2, paddingVertical: 4 },
  tabBadge: { position: "absolute", top: -1, right: -3, width: 9, height: 9, borderRadius: 5, backgroundColor: color.err, borderWidth: 1.5, borderColor: color.white },
  dot: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: color.line, backgroundColor: color.white, alignItems: "center", justifyContent: "center" },
});
