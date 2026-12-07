import React, { useState } from "react";
import { Alert, Linking, Platform } from "react-native";
import { api, PRIVACY_URL } from "./api";
import { useI18n } from "./i18n";
import { Button, Notice } from "./ui";

/** Privacy policy link. Shown before sign-in too, as Play requires it to be reachable in the app. */
export function PrivacyLink() {
  const { t } = useI18n();
  return <Button title={t("privacy")} kind="ghost" onPress={() => void Linking.openURL(PRIVACY_URL)} />;
}

/**
 * Privacy policy, account deletion and sign-out. Deletion files a request with the server
 * (POST /account/data-requests/); the team completes it within the policy's deadline. Then the partner is signed out.
 */
export function useDeleteAccount(onSignOut: () => void) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const doDelete = async () => {
    setBusy(true);
    setError("");
    try {
      await api.requestDeletion("Requested in the partner app");
      if (Platform.OS === "web") globalThis.alert?.(t("deleteRequested"));
      else Alert.alert(t("deleteAccount"), t("deleteRequested"));
      onSignOut();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("retry"));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () => {
    if (Platform.OS === "web") {
      if (globalThis.confirm?.(`${t("deleteConfirmTitle")}\n\n${t("deleteConfirmBody")}`)) void doDelete();
      return;
    }
    Alert.alert(t("deleteConfirmTitle"), t("deleteConfirmBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("deleteAccount"), style: "destructive", onPress: () => void doDelete() },
    ]);
  };

  return { confirmDelete, busy, error };
}

export function AccountActions({ onSignOut }: { onSignOut: () => void }) {
  const { t } = useI18n();
  const { confirmDelete, busy, error } = useDeleteAccount(onSignOut);
  return (
    <>
      <PrivacyLink />
      <Notice tone="error" text={error} />
      <Button title={t("deleteAccount")} kind="ghost" busy={busy} onPress={confirmDelete} />
      <Button title={t("signOut")} kind="ghost" onPress={onSignOut} />
    </>
  );
}
