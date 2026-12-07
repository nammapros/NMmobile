import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../api";
import {
  DEFAULT_CANCELLATION_TERMS,
  POLICY_EFFECTIVE_DATE,
  POLICY_SUPPORT_CONTACT,
  policySections,
} from "../policy";
import { colors, radii, spacing } from "../theme";
import type { CancellationTerms } from "../types";

/** Full Customer Cancellation & Refund Policy. Pass `terms` from a booking to show the version it was booked under. */
export function CancellationPolicyModal({
  visible,
  onClose,
  terms,
}: {
  visible: boolean;
  onClose: () => void;
  terms?: CancellationTerms;
}) {
  const [liveTerms, setLiveTerms] = useState<CancellationTerms>(terms || DEFAULT_CANCELLATION_TERMS);

  useEffect(() => {
    if (!visible) return;
    if (terms) {
      setLiveTerms(terms);
      return;
    }
    let active = true;
    api.cancellationPolicy().then((t) => active && setLiveTerms(t));
    return () => {
      active = false;
    };
  }, [visible, terms]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea} edges={["top", "left", "right", "bottom"]}>
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.headerBtn} accessibilityRole="button" accessibilityLabel="Close policy">
            <Ionicons name="arrow-back" size={24} color={colors.ink} />
          </Pressable>
          <Text style={styles.headerTitle}>Cancellation &amp; Refund Policy</Text>
          <View style={{ width: 36 }} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.intro}>
            How you can cancel or reschedule a booking and when an advance payment is refunded. Please review it
            before confirming a booking.
          </Text>
          {Boolean(POLICY_EFFECTIVE_DATE) && <Text style={styles.meta}>Effective {POLICY_EFFECTIVE_DATE}</Text>}
          {policySections(liveTerms).map((section) => (
            <View key={section.title} style={styles.section}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              {section.points.map((point) => (
                <View key={point} style={styles.pointRow}>
                  <Text style={styles.bullet}>•</Text>
                  <Text style={styles.point}>{point}</Text>
                </View>
              ))}
            </View>
          ))}
          <Text style={styles.ack}>
            By placing a booking you acknowledge this policy was made available before payment and agree to the
            booking, cancellation and refund terms shown, subject always to your rights under applicable law.
          </Text>
          {Boolean(POLICY_SUPPORT_CONTACT) && <Text style={styles.meta}>Support: {POLICY_SUPPORT_CONTACT}</Text>}
          {Boolean(liveTerms.policy_url) && (
            <Pressable onPress={() => Linking.openURL(liveTerms.policy_url).catch(() => undefined)}>
              <Text style={styles.link}>View on nammapros.com</Text>
            </Pressable>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  headerBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 17, fontWeight: "700", color: colors.ink },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl },
  intro: { fontSize: 14, color: colors.body, lineHeight: 20, marginBottom: spacing.md },
  meta: { fontSize: 13, color: colors.muted, marginBottom: spacing.md },
  section: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.heading, marginBottom: spacing.sm },
  pointRow: { flexDirection: "row", marginTop: spacing.xs },
  bullet: { width: 14, color: colors.primary, fontSize: 14, lineHeight: 20 },
  point: { flex: 1, fontSize: 13.5, color: colors.body, lineHeight: 20 },
  ack: { fontSize: 13, color: colors.inkSecondary, lineHeight: 19, marginTop: spacing.sm, marginBottom: spacing.md },
  link: { fontSize: 14, color: colors.primary, fontWeight: "600" },
});
