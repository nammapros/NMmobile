import React, { useEffect, useState } from "react";
import * as Notifications from "expo-notifications";
import { AppState, Linking, Platform, View } from "react-native";
import { AccountActions } from "../account";
import { api, type JoiningFee, type Profile } from "../api";
import { DOC_KIND, pickImage, withRetry, type DocKey, type Docs } from "../photos";
import { PickSheet } from "../pickSheet";
import { useInAppPayment } from "../payment";
import { DOC_SECTIONS, TileRow, type DocSlot } from "./Join";
import { errorText } from "./Auth";
import { SUPPORT_WHATSAPP, useWalletEnabled } from "../config";
import { useI18n } from "../i18n";
import { Badge, Button, Card, color, H1, Header, Icon, LangToggle, Muted, Notice, Screen, SuccessBurst, Tracker, Txt, useBack } from "../ui";

/**
 * Onboarding after registering:  Submitted → Verified (team checks KYC) → Payment (online, only once verified)
 * → Activated (admin switches on app access). Jobs open only after activation.
 */
const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;
const openSupport = () => void Linking.openURL(`https://wa.me/${SUPPORT_WHATSAPP}`).catch(() => undefined);

type Common = { onRefresh: () => void; onSignOut: () => void; busy: boolean };

/** Coming back to the app (from the payment page, or after a notification) checks the status again. */
function useRefreshOnReturn(onRefresh: () => void) {
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => { if (state === "active") onRefresh(); });
    const pushed = Platform.OS === "web" ? null : Notifications.addNotificationReceivedListener(() => onRefresh());
    return () => { sub.remove(); pushed?.remove(); };
  }, [onRefresh]);
}

function Footer({ onRefresh, onSignOut, busy, support = true }: Common & { support?: boolean }) {
  const { t } = useI18n();
  return (
    <>
      <Button title={t("checkAgain")} kind="secondary" icon="refresh" busy={busy} onPress={onRefresh} />
      {support && <Button title={t("contactSupport")} kind="ghost" icon="logo-whatsapp" onPress={openSupport} />}
      <AccountActions onSignOut={onSignOut} />
    </>
  );
}

/** Step 2: the team is checking the documents. */
export function ReviewScreen(props: Common & { note?: string }) {
  const { t } = useI18n();
  useRefreshOnReturn(props.onRefresh);
  return (
    <Screen header={<Header logo right={<LangToggle />} />}>
      <Badge icon="document-text-outline" size={96} />
      <H1 center>{t("underVerification")}</H1>
      <Muted center>{t("underVerificationSub")}</Muted>
      <Tracker step={2} />
      <Notice tone="info" icon="notifications-outline" text={t("payAfterVerify")} />
      <Button title={t("contactSupport")} icon="logo-whatsapp" onPress={openSupport} />
      <Footer {...props} support={false} />
    </Screen>
  );
}

/** Step 3: documents verified, pay the joining fee online (or recharge the wallet, which includes it). */
export function FeeScreen({ fee, ...props }: Common & { fee: JoiningFee }) {
  const { t } = useI18n();
  const walletOn = useWalletEnabled();
  useRefreshOnReturn(props.onRefresh);
  // Paid inside the app (Razorpay Checkout); the server checks the payment, then the next screen follows.
  const pay = useInAppPayment(props.onRefresh, walletOn ? t("rechargeWallet") : t("feeTitle"));

  return (
    <Screen header={<Header logo right={<LangToggle />} />}>
      <Tracker step={3} />
      <Card style={{ alignItems: "center" }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: color.okBg, alignItems: "center", justifyContent: "center" }}>
          <Icon name="shield-checkmark" size={34} tint={color.ok} />
        </View>
        <H1 center>{t("docsVerified")}</H1>
        <Muted center>{walletOn ? t("rechargeToJoin") : t("payToContinue")}</Muted>
        {!walletOn && (
          <>
            <Txt style={{ fontSize: 13, color: color.muted }}>{t("feeTitle")}</Txt>
            <Txt style={{ fontSize: 40, fontWeight: "700", color: color.wine }}>{rupees(fee.amount_paise)}</Txt>
            <Muted center>{t("feeHint")}</Muted>
          </>
        )}
      </Card>
      <Notice tone="error" text={pay.error} />
      {pay.openedInBrowser ? <Notice tone="info" text={t("paidCheck")} /> : null}
      {fee.online_available ? (
        <Button title={walletOn ? t("rechargeWallet") : `${t("payOnline")} ${rupees(fee.amount_paise)}`}
          icon="card-outline" busy={pay.busy || props.busy} onPress={() => void pay.start(walletOn ? "recharge" : "fee")} />
      ) : null}
      {fee.online_available ? (
        <Button title={t("payInBrowser")} kind="ghost" icon="open-outline" disabled={pay.busy}
          onPress={() => void pay.startInBrowser(walletOn ? "recharge" : "fee")} />
      ) : <Notice tone="warn" text={t("feeOffline")} />}
      <Muted center>{t("paySecure")}</Muted>
      <Footer {...props} />
      {pay.checkout}
    </Screen>
  );
}

/** Step 4: paid, waiting for the admin to activate the account. */
export function ActivationScreen(props: Common) {
  const { t } = useI18n();
  useRefreshOnReturn(props.onRefresh);
  return (
    <Screen header={<Header logo right={<LangToggle />} />}>
      <SuccessBurst size={90} />
      <H1 center>{t("paymentReceived")}</H1>
      <Muted center>{t("awaitingActivation")}</Muted>
      <Tracker step={4} />
      <Footer {...props} />
    </Screen>
  );
}

/** Not approved, suspended, or anything else that keeps jobs locked (with the server's reason). */
export function LockedScreen({ note, ...props }: Common & { note: string }) {
  const { t } = useI18n();
  return (
    <Screen header={<Header logo right={<LangToggle />} />}>
      <Badge icon="lock-closed-outline" size={96} />
      <H1 center>{t("yourStatus")}</H1>
      <Muted center>{note}</Muted>
      <Button title={t("contactSupport")} icon="logo-whatsapp" onPress={openSupport} />
      <Footer {...props} support={false} />
    </Screen>
  );
}

/** Shown once, the first time an activated partner opens the app. */
export function Activated({ onStart }: { onStart: () => void }) {
  const { t } = useI18n();
  useBack(onStart);
  return (
    <Screen header={<Header logo right={<LangToggle />} />} footer={<Button title={t("startReceiving")} iconRight="arrow-forward" onPress={onStart} />}>
      <SuccessBurst />
      <H1 center>{t("profileActivated")}</H1>
      <Muted center>{t("profileActivatedSub")}</Muted>
      <Tracker step={5} />
      <Badge icon="megaphone-outline" size={80} />
    </Screen>
  );
}

/**
 * The team rejected the application: show why, let the partner replace the documents, and send it back for review
 * (POST /technicians/documents/ for each new photo, then /technicians/submit/).
 */
export function ResubmitScreen({ profile, ...props }: Common & { profile: Profile }) {
  const { t } = useI18n();
  const [docs, setDocs] = useState<Docs>({});
  const [sheet, setSheet] = useState<DocSlot | null>(null);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  useBack(sheet ? () => setSheet(null) : null);
  const rejectedKinds = new Set(profile.documents.filter((d) => d.status === "REJECTED").map((d) => d.kind));
  const sections = DOC_SECTIONS.filter((sec) => sec.slots.some((slot) => DOC_KIND[slot.key]));
  const picked = (Object.keys(docs) as DocKey[]).filter((k) => DOC_KIND[k]);

  const pick = async (slot: DocSlot, camera: boolean) => {
    setSheet(null);
    const f = await pickImage(camera, slot.key, slot.selfie);
    if (f === "too-big") { setError(t("photoTooBig")); return; }
    if (f) { setError(""); setDocs((d) => ({ ...d, [slot.key]: f })); }
  };

  const send = async () => {
    setSending(true);
    setError("");
    try {
      for (const [i, key] of picked.entries()) {
        setProgress(`${t("uploadingDocs")} ${i + 1} / ${picked.length}`);
        await withRetry(() => api.uploadDocument(DOC_KIND[key]!, docs[key]!));
      }
      setProgress("");
      await withRetry(() => api.submitApplication());
      props.onRefresh();
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setSending(false);
      setProgress("");
    }
  };

  return (
    <Screen header={<Header logo right={<LangToggle />} />} footer={<>
      {progress ? <Muted center>{progress}</Muted> : null}
      <Notice tone="error" text={error} />
      <Button title={t("sendAgain")} icon="cloud-upload-outline" busy={sending} disabled={picked.length === 0} onPress={() => void send()} />
    </>}>
      <Badge icon="alert-circle-outline" size={84} tint={color.err} bg={color.errBg} />
      <H1 center>{t("notApprovedTitle")}</H1>
      <Muted center>{t("notApprovedSub")}</Muted>
      <Card style={{ backgroundColor: color.errBg, borderColor: color.errBg }}>
        <Txt style={{ fontWeight: "600", color: color.err }}>{t("reasonLabel")}</Txt>
        <Txt style={{ color: color.ink }}>{profile.review_note || t("noReasonGiven")}</Txt>
      </Card>
      <Txt style={{ fontWeight: "600", fontSize: 16 }}>{t("replaceDocs")}</Txt>
      {sections.map((sec) => (
        <View key={sec.title} style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Txt style={{ fontWeight: "600" }}>{t(sec.title)}</Txt>
            {sec.slots.some((slot) => rejectedKinds.has(DOC_KIND[slot.key]!)) && (
              <View style={{ backgroundColor: color.errBg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                <Txt style={{ fontSize: 11, color: color.err, fontWeight: "600" }}>{t("needsNewPhoto")}</Txt>
              </View>
            )}
          </View>
          <TileRow slots={sec.slots} docs={docs} onTap={setSheet} />
        </View>
      ))}
      <Button title={t("contactSupport")} kind="ghost" icon="logo-whatsapp" onPress={openSupport} />
      <AccountActions onSignOut={props.onSignOut} />
      <PickSheet title={sheet ? t(sheet.label) : ""} selfie={sheet?.selfie} visible={!!sheet}
        onPick={(camera) => sheet && void pick(sheet, camera)} onClose={() => setSheet(null)} />
    </Screen>
  );
}
