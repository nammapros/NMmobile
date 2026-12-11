import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { SUPPORT } from "../config";
import { reportError } from "../services/monitoring";
import { colors, radii, spacing } from "../theme";

interface State {
  hasError: boolean;
}

/**
 * Catches render errors anywhere below it, reports them, and shows a recovery
 * screen instead of a blank app.
 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    reportError(error, { componentStack: info.componentStack });
  }

  private reset = () => this.setState({ hasError: false });

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <View style={styles.container}>
        <Ionicons name="alert-circle-outline" size={56} color={colors.primary} />
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.body}>
          Sorry about that. Please try again. If this keeps happening, contact NammaPros support.
        </Text>
        <Pressable onPress={this.reset} style={styles.primaryBtn} accessibilityRole="button">
          <Text style={styles.primaryBtnText}>Try again</Text>
        </Pressable>
        <Pressable
          onPress={() =>
            Linking.openURL(
              `mailto:${SUPPORT.email}?subject=${encodeURIComponent("NammaPros app error")}`
            ).catch(() => undefined)
          }
          style={styles.secondaryBtn}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryBtnText}>Email support ({SUPPORT.email})</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    backgroundColor: colors.surface,
    gap: spacing.md,
  },
  title: { fontSize: 20, fontWeight: "800", color: colors.ink, textAlign: "center" },
  body: { fontSize: 14, color: colors.muted, textAlign: "center", lineHeight: 20 },
  primaryBtn: {
    marginTop: spacing.md,
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: colors.white, fontWeight: "800", fontSize: 15 },
  secondaryBtn: { minHeight: 44, paddingHorizontal: spacing.lg, justifyContent: "center" },
  secondaryBtnText: { color: colors.primary, fontWeight: "700", fontSize: 14 },
});
