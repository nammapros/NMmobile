import React, { useEffect, useState } from "react";
import * as Notifications from "expo-notifications";
import { AppState, Linking, Platform, View } from "react-native";
import { AccountActions } from "../account";
import { api, type JoiningFee } from "../api";
import { SUPPORT_WHATSAPP, WALLET_ENABLED } from "../config";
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
  const [paying, setPaying] = useState(false);
  const [opened, setOpened] = useState(false);
  const [error, setError] = useState("");
  useRefreshOnReturn(props.onRefresh);

  const pay = async () => {
    setPaying(true);
    setError("");
    try {
      const { payment_url } = WALLET_ENABLED ? await api.rechargeWallet() : await api.joiningFeeLink();
      await Linking.openURL(payment_url);
      setOpened(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("retry"));
    } finally {
      setPaying(false);
    }
  };

  return (
    <Screen header={<Header logo right={<LangToggle />} />}>
      <Tracker step={3} />
      <Card style={{ alignItems: "center" }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: color.okBg, alignItems: "center", justifyContent: "center" }}>
          <Icon name="shield-checkmark" size={34} tint={color.ok} />
        </View>
        <H1 center>{t("docsVerified")}</H1>
        <Muted center>{WALLET_ENABLED ? t("rechargeToJoin") : t("payToContinue")}</Muted>
        {!WALLET_ENABLED && (
          <>
            <Txt style={{ fontSize: 13, color: color.muted }}>{t("feeTitle")}</Txt>
            <Txt style={{ fontSize: 40, fontWeight: "700", color: color.wine }}>{rupees(fee.amount_paise)}</Txt>
            <Muted center>{t("feeHint")}</Muted>
          </>
        )}
      </Card>
      <Notice tone="error" text={error} />
      {opened ? <Notice tone="info" text={t("paidCheck")} /> : null}
      {fee.online_available ? (
        <Button title={WALLET_ENABLED ? t("rechargeWallet") : `${t("payOnline")} ${rupees(fee.amount_paise)}`}
          icon="card-outline" busy={paying} onPress={() => void pay()} />
      ) : <Notice tone="warn" text={t("feeOffline")} />}
      <Muted center>{t("paySecure")}</Muted>
      <Footer {...props} />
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
