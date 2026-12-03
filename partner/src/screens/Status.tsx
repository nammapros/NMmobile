import React, { useState } from "react";
import { Linking, View } from "react-native";
import { AccountActions } from "../account";
import { api, type JoiningFee } from "../api";
import { SUPPORT_WHATSAPP, WALLET_ENABLED } from "../config";
import { useI18n } from "../i18n";
import { Badge, Button, Card, color, H1, Header, Icon, LangToggle, Muted, Notice, Screen, SuccessBurst, Tracker, Txt, useBack } from "../ui";

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;
const openSupport = () => void Linking.openURL(`https://wa.me/${SUPPORT_WHATSAPP}`).catch(() => undefined);

/** Step 3. Online payment in the app comes later; for now the team collects the fee and marks it paid. */
export function FeeScreen({ fee, onRefresh, onSignOut, busy }: {
  fee: JoiningFee; firstJoin: boolean; onRefresh: () => void; onSignOut: () => void; busy: boolean;
}) {
  const { t } = useI18n();
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [opened, setOpened] = useState(false);
  const recharge = async () => {
    setPaying(true);
    setError("");
    try {
      const { payment_url } = await api.rechargeWallet();
      await Linking.openURL(payment_url);
      setOpened(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("retry"));
    } finally {
      setPaying(false);
    }
  };
  if (WALLET_ENABLED) {
    // Wallet model: the first recharge pays the joining fee and starts the membership.
    return (
      <Screen header={<Header logo right={<LangToggle />} />}>
        <Tracker step={1} />
        <Card style={{ alignItems: "center" }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: color.rose, alignItems: "center", justifyContent: "center" }}>
            <Icon name="wallet-outline" size={34} />
          </View>
          <H1 center>{t("rechargeWallet")}</H1>
          <Muted center>{t("rechargeToJoin")}</Muted>
        </Card>
        <Notice tone="error" text={error} />
        {opened ? <Notice tone="info" text={t("paidCheck")} /> : null}
        <Button title={t("rechargeWallet")} icon="add-circle-outline" busy={paying} onPress={() => void recharge()} />
        <Button title={t("checkAgain")} kind="secondary" icon="refresh" busy={busy} onPress={onRefresh} />
        <Button title={t("contactSupport")} kind="ghost" icon="logo-whatsapp" onPress={openSupport} />
        <AccountActions onSignOut={onSignOut} />
      </Screen>
    );
  }
  return (
    <Screen header={<Header logo right={<LangToggle />} />}>
      <Tracker step={1} />
      <Card style={{ alignItems: "center" }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: color.rose, alignItems: "center", justifyContent: "center" }}>
          <Icon name="wallet-outline" size={34} />
        </View>
        <H1 center>{t("feeTitle")}</H1>
        <Muted center>{t("feeHint")}</Muted>
        <Txt style={{ fontSize: 40, fontWeight: "700", color: color.wine }}>{rupees(fee.amount_paise)}</Txt>
      </Card>
      <Notice tone="warn" text={t("feeOffline")} />
      <Button title={t("checkAgain")} icon="refresh" busy={busy} onPress={onRefresh} />
      <Button title={t("contactSupport")} kind="secondary" icon="logo-whatsapp" onPress={openSupport} />
      <AccountActions onSignOut={onSignOut} />
    </Screen>
  );
}

/** Step 4 "Under Verification", and any other "jobs are locked" state (with the server's own reason). */
export function ReviewScreen({ inReview, note, onRefresh, onSignOut, busy }: {
  inReview: boolean; note: string; onRefresh: () => void; onSignOut: () => void; busy: boolean;
}) {
  const { t } = useI18n();
  return (
    <Screen header={<Header logo right={<LangToggle />} />}>
      <Badge icon={inReview ? "document-text-outline" : "lock-closed-outline"} size={96} />
      <H1 center>{inReview ? t("underVerification") : t("yourStatus")}</H1>
      <Muted center>{inReview ? t("underVerificationSub") : note}</Muted>
      {inReview && <Tracker step={2} />}
      {inReview && note ? <Notice tone="info" text={note} /> : null}
      <Button title={t("contactSupport")} icon="logo-whatsapp" onPress={openSupport} />
      <Button title={t("checkAgain")} kind="secondary" icon="refresh" busy={busy} onPress={onRefresh} />
      <AccountActions onSignOut={onSignOut} />
    </Screen>
  );
}

/** Shown once, the first time an approved partner opens the app. */
export function Activated({ onStart }: { onStart: () => void }) {
  const { t } = useI18n();
  useBack(onStart);
  return (
    <Screen header={<Header logo right={<LangToggle />} />} footer={<Button title={t("startReceiving")} iconRight="arrow-forward" onPress={onStart} />}>
      <SuccessBurst />
      <H1 center>{t("profileActivated")}</H1>
      <Muted center>{t("profileActivatedSub")}</Muted>
      <Tracker step={4} />
      <Badge icon="megaphone-outline" size={80} />
    </Screen>
  );
}
