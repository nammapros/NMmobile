import React from "react";
import { Modal, Platform, Pressable, View } from "react-native";
import { useI18n } from "./i18n";
import { Button, color, H2, Icon, Txt, type IconName } from "./ui";

/** Bottom sheet: take a photo or choose one from the gallery. A selfie is camera-only on the phone. */
export function PickSheet({ title, selfie, visible, onPick, onClose }: {
  title: string; selfie?: boolean; visible: boolean; onPick: (camera: boolean) => void; onClose: () => void;
}) {
  const { t } = useI18n();
  const camera = Platform.OS !== "web";
  const gallery = !selfie || Platform.OS === "web";
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "#1c1917a0" }} onPress={onClose} accessibilityLabel={t("close")} />
      <View style={{ backgroundColor: color.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 12 }}>
        <H2>{title}</H2>
        <View style={{ flexDirection: "row", gap: 12 }}>
          {camera && <Choice icon="camera-outline" label={t("takePhoto")} onPress={() => onPick(true)} />}
          {gallery && <Choice icon="images-outline" label={t("chooseFile")} onPress={() => onPick(false)} />}
        </View>
        <Button title={t("close")} kind="ghost" onPress={onClose} />
      </View>
    </Modal>
  );
}

function Choice({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({
      flex: 1, alignItems: "center", gap: 8, paddingVertical: 18, borderRadius: 16, borderWidth: 1, borderColor: color.line,
      backgroundColor: pressed ? color.rose : color.roseSoft })}>
      <Icon name={icon} size={30} />
      <Txt style={{ fontWeight: "600", fontSize: 14 }}>{label}</Txt>
    </Pressable>
  );
}
