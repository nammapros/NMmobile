import React, { useCallback, useEffect, useState } from "react";
import { AppState, View } from "react-native";
import { api, type Wallet as WalletData } from "../api";
import { useInAppPayment } from "../payment";
import { useI18n, type TextKey } from "../i18n";
import { Button, Card, color, H2, Header, Icon, LangToggle, Muted, Notice, Screen, Txt, useBack } from "../ui";
import { rupees } from "./Home";

const TX_LABEL: Record<string, TextKey> = {
  RECHARGE: "txRecharge", JOINING_FEE: "txJoiningFee", LEAD: "txLead", REFUND: "txRefund", ADJUSTMENT: "txAdjustment",
};

/** Wallet balance, recharge and history (every recharge, the joining fee and ₹ per accepted lead). Shown while the server has the wallet on. */
export function Wallet({ onBack }: { onBack: () => void }) {
  const { t, lang } = useI18n();
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [error, setError] = useState("");
  useBack(onBack);

  const load = useCallback(async () => {
    try { setWallet(await api.wallet()); setError(""); } catch (e) { setError(e instanceof Error ? e.message : t("retry")); }
  }, [t]);
  useEffect(() => { void load(); }, [load]);
  // Coming back from the payment page: the server checks the payment link and credits the balance.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => { if (state === "active") void load(); });
    return () => sub.remove();
  }, [load]);

  const pay = useInAppPayment(() => void load(), t("rechargeWallet"));

  const locale = lang === "ta" ? "ta-IN" : "en-IN";
  const low = wallet && wallet.balance_paise < wallet.low_balance_paise;

  return (
    <Screen header={<Header title={t("wallet")} onBack={onBack} right={<LangToggle />} />}
      footer={<>
        {pay.paid ? <Notice text={t("rechargeDone")} /> : null}
        {pay.openedInBrowser ? <Notice tone="info" text={t("paidCheck")} /> : null}
        <Notice tone="error" text={pay.error} />
        <Button title={wallet?.recharge_paise ? `${t("rechargeWallet")} · ${rupees(wallet.recharge_paise)}` : t("rechargeWallet")}
          icon="add-circle-outline" busy={pay.busy} onPress={() => void pay.start("recharge")} />
        <Button title={t("payInBrowser")} kind="ghost" icon="open-outline" disabled={pay.busy} onPress={() => void pay.startInBrowser("recharge")} />
      </>}>
      <Card style={{ alignItems: "center", backgroundColor: color.rose, borderColor: color.rose, paddingVertical: 24 }}>
        <Icon name="wallet" size={44} />
        <Txt style={{ fontSize: 16, fontWeight: "500" }}>{t("availableBalance")}</Txt>
        <Txt style={{ fontSize: 40, fontWeight: "700", color: color.wine }}>{wallet ? rupees(wallet.balance_paise) : "—"}</Txt>
      </Card>
      {low ? <Notice tone="warn" text={t("lowBalance")} /> : null}
      <Notice tone="error" text={error} />
      <H2>{t("txHistory")}</H2>
      {wallet && wallet.transactions.length === 0 ? <Muted>{t("noTransactions")}</Muted> : null}
      {wallet?.transactions.map((tx) => {
        const credit = tx.amount_paise >= 0;
        return (
          <Card key={tx.id} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12 }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: credit ? color.okBg : color.errBg }}>
              <Icon name={credit ? "arrow-up" : "arrow-down"} size={20} tint={credit ? color.ok : color.err} />
            </View>
            <View style={{ flex: 1 }}>
              <Txt style={{ fontWeight: "600" }}>{TX_LABEL[tx.kind] ? t(TX_LABEL[tx.kind]) : tx.note || tx.kind}</Txt>
              {tx.job ? <Txt style={{ fontSize: 13 }} numberOfLines={1}>{tx.job.service} · #{tx.job.booking_reference}</Txt> : null}
              <Txt style={{ fontSize: 12, color: color.muted }}>
                {new Date(tx.created_at).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
              </Txt>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Txt style={{ fontWeight: "700", color: credit ? color.ok : color.err }}>{credit ? "+ " : "- "}{rupees(Math.abs(tx.amount_paise))}</Txt>
              {tx.balance_after_paise !== undefined ? (
                <Txt style={{ fontSize: 11, color: color.muted }}>{t("balanceAfter")} {rupees(tx.balance_after_paise)}</Txt>
              ) : null}
            </View>
          </Card>
        );
      })}
      {pay.checkout}
    </Screen>
  );
}
