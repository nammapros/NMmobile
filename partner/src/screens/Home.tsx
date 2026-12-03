import React, { useCallback, useEffect, useState } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AccountActions } from "../account";
import { askNotificationPermission, registerForPush, useJobAlerts } from "../alerts";
import { api, ApiError, type Job, type Offer, type Profile, type Wallet } from "../api";
import { WALLET_ENABLED } from "../config";
import { useI18n, type TextKey } from "../i18n";
import { Button, Card, color, H1, H2, Header, Icon, LangToggle, Muted, Notice, s, Skyline, Txt, type IconName } from "../ui";

const DONE = ["SERVICE_COMPLETED", "CANCELLED"];
export const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

export function when(iso: string, lang: string, today: string) {
  const d = new Date(iso);
  const isToday = new Date().toDateString() === d.toDateString();
  const locale = lang === "ta" ? "ta-IN" : "en-IN";
  const day = isToday ? today : d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
  return `${day} · ${d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}`;
}

/** "IN_PROGRESS" → "Work in progress" (falls back to the raw status for anything new from the server). */
export function statusLabel(status: string, t: (k: TextKey) => string) {
  return t(`status_${status}` as TextKey) ?? status;
}

function InfoLine({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", paddingVertical: 6 }}>
      <Icon name={icon} size={22} tint={color.ink} />
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

export function Home({ profile, onOpenJob, onOpenWallet, onSignOut }: {
  profile: Profile; onOpenJob: (id: string) => void; onOpenWallet: () => void; onSignOut: () => void;
}) {
  const { t, lang } = useI18n();
  const [online, setOnline] = useState(profile.is_online);
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [busy, setBusy] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const alerts = useJobAlerts(online);

  const loadJobs = useCallback(async () => {
    const r = await api.jobs().catch(() => null);
    setJobs(r ? r.jobs : []);
    if (WALLET_ENABLED) setWallet(await api.wallet().catch(() => null));
  }, []);
  useEffect(() => { const timer = setTimeout(() => void loadJobs(), 0); return () => clearTimeout(timer); }, [loadJobs]);

  useEffect(() => {
    if (alerts.note !== "taken") return;
    const timer = setTimeout(() => { setMessage({ text: t("jobTaken"), tone: "error" }); alerts.setNote(""); }, 0);
    return () => clearTimeout(timer);
  }, [alerts, t]);

  const switchOnline = async (next: boolean) => {
    setBusy(true);
    setMessage(null);
    try {
      if (next) {
        await askNotificationPermission().catch(() => false);
        registerForPush().catch(() => undefined);
      }
      const p = await api.setOnline(next);
      setOnline(p.is_online);
      if (!next) alerts.close();
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : t("retry"), tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const accept = async (offer: Offer) => {
    setBusy(true);
    alerts.close();
    try {
      const r = await api.offerAction(offer.id, "accept");
      setListOpen(false);
      setMessage({ text: t("jobAccepted"), tone: "ok" });
      await loadJobs();
      void alerts.reload();
      if (r.assignment_id) onOpenJob(r.assignment_id);
    } catch (e) {
      setMessage({ text: e instanceof ApiError && e.status === 409 ? t("jobTaken") : e instanceof Error ? e.message : t("retry"), tone: "error" });
      void alerts.reload();
    } finally {
      setBusy(false);
    }
  };

  const decline = async (offer: Offer) => {
    alerts.close();
    await api.offerAction(offer.id, "decline").catch(() => undefined);
    void alerts.reload();
  };

  // Completed jobs stay listed until they are paid, so the partner can still collect at the visit.
  const upcoming = (jobs ?? []).filter((j) => !DONE.includes(j.status) || (j.status === "SERVICE_COMPLETED" && j.payment_status !== "PAID"))
    .sort((a, b) => +new Date(a.start_at) - +new Date(b.start_at));
  const leadCharge = WALLET_ENABLED && wallet ? wallet.lead_charge_paise : 0;

  return (
    <SafeAreaView style={s.safe} edges={["top", "left", "right"]}>
      <Skyline />
      <Header logo right={<LangToggle />} />
      <ScrollView contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={false} onRefresh={() => { void loadJobs(); void alerts.reload(); }} />}>
        <H1>{t("hello")}, {profile.display_name.split(" ")[0]} 👋</H1>

        <Card style={{ backgroundColor: online ? color.wine : color.white, borderColor: online ? color.wine : color.line }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: online ? "#ffffff26" : color.rose }}>
              <Icon name={online ? "radio" : "radio-outline"} size={26} tint={online ? color.white : color.wine} />
            </View>
            <Txt style={{ flex: 1, fontWeight: "600", color: online ? color.white : color.ink }}>{online ? t("online") : t("offline")}</Txt>
          </View>
          <Button title={online ? t("goOffline") : t("goOnline")} kind={online ? "light" : "primary"} icon="power" busy={busy} onPress={() => void switchOnline(!online)} />
          {online && alerts.offers.length > 0 && (
            <Button title={`${t("jobRequests")} · ${alerts.offers.length}`} kind="light" icon="notifications-outline" onPress={() => setListOpen(true)} />
          )}
        </Card>

        {WALLET_ENABLED && (
          <Pressable accessibilityRole="button" onPress={onOpenWallet}>
            <Card style={{ flexDirection: "row", alignItems: "center", backgroundColor: color.rose }}>
              <Icon name="wallet" size={30} />
              <View style={{ flex: 1 }}>
                <Txt style={{ color: color.muted, fontSize: 13 }}>{t("availableBalance")}</Txt>
                <Txt style={{ fontSize: 22, fontWeight: "700", color: color.wine }}>{wallet ? rupees(wallet.balance_paise) : "—"}</Txt>
              </View>
              <Icon name="chevron-forward" tint={color.muted} />
            </Card>
          </Pressable>
        )}

        {message && <Notice tone={message.tone} text={message.text} />}

        <H2>{t("upcoming")}</H2>
        {jobs === null ? <Muted>{t("loading")}</Muted> : upcoming.length === 0 ? (
          <Card style={{ alignItems: "center" }}>
            <Icon name="calendar-outline" size={36} tint={color.blush} />
            <Muted center>{t("noJobs")}</Muted>
          </Card>
        ) : upcoming.map((j) => (
          <Pressable key={j.id} accessibilityRole="button" onPress={() => onOpenJob(j.id)}>
            <Card>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Txt style={{ fontWeight: "600", color: color.wine }}>{when(j.start_at, lang, t("today"))}</Txt>
                <View style={{ backgroundColor: color.rose, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                  <Txt style={{ fontSize: 12, fontWeight: "600", color: color.wine }}>{statusLabel(j.status, t)}</Txt>
                </View>
              </View>
              <Txt style={{ fontSize: 17, fontWeight: "700" }}>{j.service}</Txt>
              <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                <Icon name="location-outline" size={16} tint={color.muted} />
                <Muted>{j.package} · {j.address.locality}, {j.address.city}</Muted>
              </View>
            </Card>
          </Pressable>
        ))}

        <H2>{t("account")}</H2>
        <Card>
          <AccountActions onSignOut={onSignOut} />
        </Card>
      </ScrollView>

      {/* Ringing job pop-up ("New Lead") */}
      <Modal visible={!!alerts.ringing} transparent animationType="slide" onRequestClose={alerts.close}>
        <View style={{ flex: 1, backgroundColor: "#1c1917b3", justifyContent: "flex-end" }}>
          {alerts.ringing && (
            <View style={{ backgroundColor: color.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Icon name="notifications" size={26} />
                  <Txt style={{ fontSize: 22, fontWeight: "700" }}>{t("newLead")}</Txt>
                </View>
                {leadCharge > 0 && (
                  <View style={{ backgroundColor: color.wine, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4 }}>
                    <Txt style={{ color: color.white, fontWeight: "700", fontSize: 18 }}>{rupees(leadCharge)}</Txt>
                  </View>
                )}
              </View>
              <Card>
                <InfoLine icon="construct-outline">
                  <Txt style={{ fontSize: 12, color: color.muted }}>{t("service")}</Txt>
                  <Txt style={{ fontSize: 17, fontWeight: "600" }}>{alerts.ringing.service}</Txt>
                  <Muted>{alerts.ringing.package}</Muted>
                </InfoLine>
                <InfoLine icon="time-outline">
                  <Txt style={{ fontSize: 12, color: color.muted }}>{t("preferredTime")}</Txt>
                  <Txt style={{ fontSize: 16, fontWeight: "500" }}>{when(alerts.ringing.start_at, lang, t("today"))}</Txt>
                </InfoLine>
                <InfoLine icon="location-outline">
                  <Txt style={{ fontSize: 12, color: color.muted }}>{t("area")}</Txt>
                  <Txt style={{ fontSize: 16, fontWeight: "500" }}>{alerts.ringing.zone} – {alerts.ringing.postal_code}</Txt>
                </InfoLine>
              </Card>
              <Muted center>{t("firstToAccept")}</Muted>
              <Button title={t("acceptCall")} icon="checkmark" busy={busy} onPress={() => alerts.ringing && void accept(alerts.ringing)} />
              <Button title={t("reject")} kind="secondary" onPress={() => alerts.ringing && void decline(alerts.ringing)} />
              {leadCharge > 0 && <Notice tone="warn" icon="information-circle" text={`${rupees(leadCharge)} ${t("leadCharge")}`} />}
            </View>
          )}
        </View>
      </Modal>

      {/* Open requests */}
      <Modal visible={listOpen && !alerts.ringing} transparent animationType="slide" onRequestClose={() => setListOpen(false)}>
        <View style={{ flex: 1, backgroundColor: "#1c1917b3", justifyContent: "flex-end" }}>
          <View style={{ backgroundColor: color.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 12, maxHeight: "85%" }}>
            <H2>{t("jobRequests")}</H2>
            <ScrollView contentContainerStyle={{ gap: 10 }}>
              {alerts.offers.length === 0 ? <Muted>{t("noRequests")}</Muted> : alerts.offers.map((o) => (
                <Card key={o.id}>
                  <Txt style={{ fontWeight: "700" }}>{o.service}</Txt>
                  <Muted>{o.package} · {when(o.start_at, lang, t("today"))} · {o.zone}</Muted>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Button style={{ flex: 1 }} title={t("accept")} busy={busy} onPress={() => void accept(o)} />
                    <Button style={{ flex: 1 }} title={t("decline")} kind="secondary" onPress={() => void decline(o)} />
                  </View>
                </Card>
              ))}
            </ScrollView>
            <Button title={t("close")} kind="ghost" onPress={() => setListOpen(false)} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
