import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing } from "../theme";

/**
 * NammaPros-styled replacement for the phone's system pop-up (Alert.alert).
 * Same call shape, so `Alert.alert(title, message, buttons)` becomes
 * `appAlert(title, message, buttons)`. Render <AppDialogHost /> once, last, at the app root.
 */
export interface AppDialogButton {
  text: string;
  style?: "default" | "cancel" | "destructive";
  onPress?: () => void;
}

type Tone = "info" | "success" | "warning" | "danger";

interface DialogRequest {
  id: number;
  title: string;
  message?: string;
  buttons: AppDialogButton[];
  tone: Tone;
}

let nextId = 1;
let queue: DialogRequest[] = [];
const listeners = new Set<(q: DialogRequest[]) => void>();
const emit = () => listeners.forEach((l) => l(queue));

/** Picks an icon from the wording, so callers don't have to. */
function toneFor(title: string, buttons: AppDialogButton[]): Tone {
  if (buttons.some((b) => b.style === "destructive")) return "danger";
  const t = title.toLowerCase();
  if (/thank|welcome|cancelled|confirmed|success|saved|received/.test(t)) return "success";
  if (/could not|couldn't|can't|unavailable|not completed|no .* found|failed|error/.test(t)) return "warning";
  return "info";
}

export function appAlert(title: string, message?: string, buttons?: AppDialogButton[]): void {
  const list = buttons && buttons.length > 0 ? buttons : [{ text: "OK" }];
  queue = [...queue, { id: nextId++, title, message, buttons: list, tone: toneFor(title, list) }];
  emit();
}

/** Removes a dialog, then runs the tapped button's action once it has closed. */
function dismiss(id: number, button?: AppDialogButton): void {
  queue = queue.filter((q) => q.id !== id);
  emit();
  // The action may open another dialog or screen, so let this one close first.
  if (button?.onPress) setTimeout(button.onPress, 0);
}

const TONE: Record<Tone, { icon: React.ComponentProps<typeof Ionicons>["name"]; color: string; bg: string }> = {
  info: { icon: "information-circle", color: colors.primary, bg: colors.primarySoft },
  success: { icon: "checkmark-circle", color: colors.success, bg: colors.successBg },
  warning: { icon: "alert-circle", color: colors.warning, bg: colors.warningBg },
  danger: { icon: "help-circle", color: colors.primary, bg: colors.primarySoft },
};

export function AppDialogHost() {
  const [items, setItems] = useState<DialogRequest[]>(queue);
  useEffect(() => {
    listeners.add(setItems);
    return () => {
      listeners.delete(setItems);
    };
  }, []);

  const current = items[0];
  if (!current) return null;

  const close = (button?: AppDialogButton) => dismiss(current.id, button);

  const cancelButton = current.buttons.find((b) => b.style === "cancel");
  const stacked = current.buttons.length > 2;
  // Cancel goes first (left), the main action last (right), as people expect.
  const ordered = stacked
    ? current.buttons
    : [...current.buttons].sort((a, b) => Number(b.style === "cancel") - Number(a.style === "cancel"));
  const tone = TONE[current.tone];

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => close(cancelButton ?? (current.buttons.length === 1 ? current.buttons[0] : undefined))}
    >
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityRole="alert" accessibilityViewIsModal>
          <View style={[styles.iconCircle, { backgroundColor: tone.bg }]}>
            <Ionicons name={tone.icon} size={30} color={tone.color} />
          </View>
          <Text style={styles.title}>{current.title}</Text>
          {Boolean(current.message) && (
            <ScrollView style={styles.messageScroll} contentContainerStyle={{ flexGrow: 0 }}>
              <Text style={styles.message}>{current.message}</Text>
            </ScrollView>
          )}
          <View style={[styles.buttons, stacked && styles.buttonsStacked]}>
            {ordered.map((b, i) => {
              const secondary = b.style === "cancel" || (ordered.length > 1 && i < ordered.length - 1 && !stacked);
              return (
                <Pressable
                  key={`${b.text}-${i}`}
                  onPress={() => close(b)}
                  style={({ pressed }) => [
                    styles.button,
                    !stacked && styles.buttonFlex,
                    secondary ? styles.buttonSecondary : styles.buttonPrimary,
                    pressed && { opacity: 0.8 },
                  ]}
                  accessibilityRole="button"
                >
                  <Text
                    style={[styles.buttonText, secondary ? styles.buttonTextSecondary : styles.buttonTextPrimary]}
                    numberOfLines={2}
                  >
                    {b.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(28, 25, 23, 0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    maxHeight: "85%",
    backgroundColor: colors.surface,
    borderRadius: 24,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 12,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  title: {
    fontSize: 19,
    fontWeight: "800",
    color: colors.ink,
    textAlign: "center",
  },
  messageScroll: {
    marginTop: spacing.sm,
    alignSelf: "stretch",
    flexGrow: 0,
  },
  message: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.inkSecondary,
    textAlign: "center",
  },
  buttons: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.lg,
    alignSelf: "stretch",
  },
  buttonsStacked: {
    flexDirection: "column",
  },
  button: {
    minHeight: 48,
    borderRadius: radii.lg,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  buttonFlex: { flex: 1 },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border },
  buttonText: { fontSize: 15, fontWeight: "800", textAlign: "center" },
  buttonTextPrimary: { color: colors.white },
  buttonTextSecondary: { color: colors.ink },
});
