import React, { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AGREEMENT, AGREEMENT_INTRO } from "./agreement";
import { useWalletEnabled } from "./config";
import { useI18n } from "./i18n";
import { TERMS } from "./terms";
import { Button, Card, color, H2, Icon, Muted, Txt } from "./ui";

/** The Vendor Partner Agreement as tap-to-open sections (plus the wallet terms while the wallet is on). */
export function AgreementView() {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState<number | null>(0);
  const walletOn = useWalletEnabled();
  const sections = walletOn ? [...AGREEMENT, { title: t("walletTerms"), points: TERMS[lang] }] : AGREEMENT;
  return (
    <Card style={{ gap: 0, paddingVertical: 6 }}>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color.rose, alignItems: "center", justifyContent: "center" }}>
          <Icon name="document-text-outline" size={22} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt style={{ fontWeight: "700" }}>{t("agreementTitle")}</Txt>
          <Txt style={{ fontSize: 12, color: color.muted }}>{t("agreementTap")}</Txt>
        </View>
      </View>
      <Muted>{AGREEMENT_INTRO}</Muted>
      {lang === "ta" ? <Txt style={{ fontSize: 12, color: color.muted, marginTop: 6 }}>{t("agreementEnglish")}</Txt> : null}
      {sections.map((sec, i) => {
        const on = open === i;
        return (
          <View key={sec.title} style={{ borderTopWidth: 1, borderTopColor: color.line, marginTop: i === 0 ? 10 : 0 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => setOpen(on ? null : i)}
              style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12, gap: 8 }}>
              <Txt style={{ flex: 1, fontWeight: "600", fontSize: 14, color: on ? color.wine : color.ink }}>{sec.title}</Txt>
              <Icon name={on ? "chevron-up" : "chevron-down"} size={18} tint={color.muted} />
            </Pressable>
            {on && (
              <View style={{ gap: 8, paddingBottom: 12 }}>
                {sec.points.map((p, j) => (
                  <View key={j} style={{ flexDirection: "row", gap: 8 }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color.wine, marginTop: 7 }} />
                    <Txt style={{ flex: 1, fontSize: 13, lineHeight: 19 }}>{p}</Txt>
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      })}
    </Card>
  );
}

/** Full-screen agreement, opened from Profile. */
export function AgreementModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: color.bg }}>
        <View style={{ flexDirection: "row", alignItems: "center", padding: 12, gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t("close")} onPress={onClose} hitSlop={10} style={{ padding: 8 }}>
            <Icon name="close" size={24} tint={color.ink} />
          </Pressable>
          <H2>{t("agreement")}</H2>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}>
          <AgreementView />
          <Button title={t("close")} kind="secondary" onPress={onClose} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
