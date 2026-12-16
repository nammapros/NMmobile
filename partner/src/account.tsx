import React, { useEffect, useState } from "react";
import { Linking } from "react-native";
import { api, PRIVACY_URL } from "./api";
import { useI18n } from "./i18n";
import { BrandDialog, Button, Notice } from "./ui";

/** Privacy policy link. Shown before sign-in too, as Play requires it to be reachable in the app. */
export function PrivacyLink() {
  const { t } = useI18n();
  return <Button title={t("privacy")} kind="ghost" onPress={() => void Linking.openURL(PRIVACY_URL)} />;
}

/**
 * Account deletion, with NammaPros pop-ups instead of the phone's system alerts: first "Delete your account?",
 * then "Request received". Deletion files a request with the server (POST /account/data-requests/), which emails
 * the support team; the team completes it within the policy's deadline. The partner stays signed in meanwhile
 * (signing out is a separate button), and the profile shows that the request is pending.
 */
export function useDeleteAccount() {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState<"closed" | "confirm" | "done">("closed");
  const [requested, setRequested] = useState(false);

  useEffect(() => {
    let active = true;
    api.dataRequests()
      .then((r) => { if (active) setRequested(r.results.some((x) => x.kind === "DELETE" && x.status === "RECEIVED")); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  const doDelete = async () => {
    setBusy(true);
    setError("");
    try {
      await api.requestDeletion("Requested in the partner app");
      setRequested(true);
      setStep("done");
    } catch (e) {
      setStep("closed");
      setError(e instanceof Error ? e.message : t("retry"));
    } finally {
      setBusy(false);
    }
  };

  const dialogs = (
    <>
      <BrandDialog visible={step === "confirm"} tone="danger" icon="trash-outline" title={t("deleteConfirmTitle")}
        message={t("deleteConfirmBody")} confirm={t("deleteAccount")} cancel={t("cancel")} busy={busy}
        onConfirm={() => void doDelete()} onCancel={() => setStep("closed")} />
      <BrandDialog visible={step === "done"} tone="ok" icon="mail-unread-outline" title={t("deleteRequestedTitle")}
        message={t("deleteRequested")} confirm={t("okay")} onConfirm={() => setStep("closed")} />
    </>
  );

  return { confirmDelete: () => { setError(""); setStep("confirm"); }, busy, error, requested, dialogs };
}

export function AccountActions({ onSignOut }: { onSignOut: () => void }) {
  const { t } = useI18n();
  const { confirmDelete, busy, error, requested, dialogs } = useDeleteAccount();
  return (
    <>
      <PrivacyLink />
      <Notice tone="error" text={error} />
      {requested ? <Notice tone="warn" icon="time-outline" text={t("deletePending")} />
        : <Button title={t("deleteAccount")} kind="ghost" busy={busy} onPress={confirmDelete} />}
      <Button title={t("signOut")} kind="ghost" onPress={onSignOut} />
      {dialogs}
    </>
  );
}
