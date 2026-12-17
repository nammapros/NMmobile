import React from "react";
import { Linking, Pressable, View } from "react-native";
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_WHATSAPP } from "./config";
import { useI18n } from "./i18n";
import { color, Icon, Txt, type IconName } from "./ui";

/** "+919944650306" → "+91 99446 50306" */
export const prettyPhone = (e164: string) => e164.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");

const open = (url: string) => void Linking.openURL(url).catch(() => undefined);

/**
 * NammaPros customer care: the number and email shown in full, and three equal buttons (Call, WhatsApp, Email)
 * so nothing wraps into a column on small phones. Used in Profile and on the onboarding status screens.
 */
export function SupportCard({ title = true }: { title?: boolean }) {
  const { t } = useI18n();
  const actions: { key: string; icon: IconName; label: string; tint: string; bg: string; url: string }[] = [
    { key: "call", icon: "call", label: t("callShort"), tint: color.wine, bg: color.rose, url: `tel:${SUPPORT_PHONE}` },
    { key: "wa", icon: "logo-whatsapp", label: "WhatsApp", tint: "#128C4A", bg: "#e7f6ec", url: `https://wa.me/${SUPPORT_WHATSAPP}` },
    { key: "mail", icon: "mail", label: t("emailShort"), tint: color.wine, bg: color.rose, url: `mailto:${SUPPORT_EMAIL}` },
  ];
  return (
    <View style={{ backgroundColor: color.white, borderRadius: 20, borderWidth: 1, borderColor: color.line, padding: 16, gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: color.wine, alignItems: "center", justifyContent: "center" }}>
          <Icon name="headset" size={22} tint={color.white} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          {title ? <Txt style={{ fontWeight: "700", fontSize: 15 }}>{t("customerCare")}</Txt> : null}
          <Txt style={{ fontSize: 15, fontWeight: "600", color: color.wine }} numberOfLines={1} selectable>{prettyPhone(SUPPORT_PHONE)}</Txt>
          <Txt style={{ fontSize: 12, color: color.muted }} numberOfLines={1} selectable>{SUPPORT_EMAIL}</Txt>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {actions.map((a) => (
          <Pressable key={a.key} accessibilityRole="button" accessibilityLabel={a.key === "wa" ? `WhatsApp ${t("customerCare")}` : a.label}
            onPress={() => open(a.url)}
            style={({ pressed }) => ({ flex: 1, minHeight: 64, borderRadius: 14, backgroundColor: a.bg, alignItems: "center",
              justifyContent: "center", gap: 4, paddingVertical: 10, opacity: pressed ? 0.8 : 1 })}>
            <Icon name={a.icon} size={22} tint={a.tint} />
            <Txt style={{ fontSize: 12.5, fontWeight: "600", color: a.tint }} numberOfLines={1}>{a.label}</Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
