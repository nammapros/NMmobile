import React, { useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { api, PRIVACY_URL } from "./api";
import { useI18n } from "./i18n";
import { BrandDialog, Button, color, Icon, Notice, Txt, type IconName } from "./ui";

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

function ActionRow({ icon, label, onPress, danger, first }: {
  icon: IconName; label: string; onPress?: () => void; danger?: boolean; first?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={!onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 16,
        borderTopWidth: first ? 0 : 1, borderColor: color.line, opacity: pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={20} tint={danger ? color.err : color.wine} />
      <Txt style={{ flex: 1, fontSize: 15, color: danger ? color.err : color.ink }} numberOfLines={1}>{label}</Txt>
      {onPress ? <Icon name="chevron-forward" size={18} tint={color.muted} /> : null}
    </Pressable>
  );
}

/** Privacy policy, sign-out and account deletion as one tidy card (onboarding and status screens). */
/** deleteAs "row": red row in the card (default). "link": a small quiet link under the card (Play still needs
 *  in-app deletion to be reachable, but it should not stand out while documents are being checked). */
export function AccountActions({ onSignOut, deleteAs = "row" }: { onSignOut: () => void; deleteAs?: "row" | "link" }) {
  const { t } = useI18n();
  const { confirmDelete, busy, error, requested, dialogs } = useDeleteAccount();
  return (
    <>
      <View style={{ backgroundColor: color.white, borderRadius: 18, borderWidth: 1, borderColor: color.line, overflow: "hidden" }}>
        <ActionRow first icon="lock-closed-outline" label={t("privacy")} onPress={() => void Linking.openURL(PRIVACY_URL)} />
        <ActionRow icon="log-out-outline" label={t("signOut")} onPress={onSignOut} />
        {deleteAs === "link" ? null : requested
          ? <ActionRow icon="time-outline" label={t("deletePendingShort")} />
          : <ActionRow icon="trash-outline" label={busy ? t("loading") : t("deleteAccount")} danger onPress={busy ? undefined : confirmDelete} />}
      </View>
      {deleteAs === "link" && !requested && (
        <Pressable accessibilityRole="button" onPress={busy ? undefined : confirmDelete} hitSlop={8} style={{ alignSelf: "center", paddingVertical: 6 }}>
          <Txt style={{ fontSize: 12, color: color.muted, textDecorationLine: "underline" }}>{t("deleteAccount")}</Txt>
        </Pressable>
      )}
      {requested && <Notice tone="warn" icon="mail-unread-outline" text={t("deletePending")} />}
      <Notice tone="error" text={error} />
      {dialogs}
    </>
  );
}
