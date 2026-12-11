/**
 * Crash and error reporting (Sentry).
 *
 * Reporting is enabled only when EXPO_PUBLIC_SENTRY_DSN is set at build time
 * and the build is not a development build. Without a DSN the app runs
 * normally and nothing is sent.
 */
import * as Sentry from "@sentry/react-native";
import Constants from "expo-constants";
import { IS_DEV_BUILD } from "../config";

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN || "";

export const isMonitoringEnabled = Boolean(dsn) && !IS_DEV_BUILD;

export function initMonitoring(): void {
  if (!isMonitoringEnabled) return;
  Sentry.init({
    dsn,
    environment: process.env.EXPO_PUBLIC_APP_ENV || "production",
    release: `nmpro-customer@${Constants.expoConfig?.version ?? "unknown"}`,
    // Do not attach IP addresses / request bodies; bookings contain addresses and phone numbers.
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
  });
}

export function reportError(error: unknown, context?: Record<string, unknown>): void {
  if (IS_DEV_BUILD) {
    console.error(error, context);
  }
  if (!isMonitoringEnabled) return;
  Sentry.captureException(error, context ? { extra: context } : undefined);
}

export function setMonitoringUser(id: number | string | null): void {
  if (!isMonitoringEnabled) return;
  // Only the opaque account id — never the phone number.
  Sentry.setUser(id == null ? null : { id: String(id) });
}

export const wrapRoot = <P extends Record<string, unknown>>(component: React.ComponentType<P>) =>
  isMonitoringEnabled ? Sentry.wrap(component) : component;
