import React, { useCallback, useEffect, useState } from "react";
import { Linking, Modal, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useDeleteAccount } from "../account";
import { AgreementModal } from "../agreementView";
import { askNotificationPermission, registerForPush, useJobAlerts } from "../alerts";
import { api, ApiError, PRIVACY_URL, type EarningsReport, type Job, type Offer, type Profile, type Wallet } from "../api";
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_WHATSAPP, useWalletEnabled } from "../config";
import { useI18n, type TextKey } from "../i18n";
import {
  Button, Card, Chip, color, H1, H2, Header, Icon, Muted, Notice, s, StatCard, TabBar, Txt, type IconName, type Tab,
} from "../ui";
import { rateApp } from "../rating";
import { AreasPage, InvitePage, NotificationsPage, ServicesPage } from "./ProfilePages";

const DONE = ["SERVICE_COMPLETED", "CANCELLED"];
export const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

export function when(iso: string, lang: string, today: string) {
  const d = new Date(iso);
  const isToday = new Date().toDateString() === d.toDateString();
  const locale = lang === "ta" ? "ta-IN" : "en-IN";
  const day = isToday ? today : d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
  return `${day}, ${d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}`;
}

/** "IN_PROGRESS" → "Work in progress" (falls back to the raw status for anything new from the server). */
export function statusLabel(status: string, t: (k: TextKey) => string) {
  return t(`status_${status}` as TextKey) ?? status;
}

/** An icon for the service, from words in its name. */
function serviceIcon(service: string): IconName {
  const n = service.toLowerCase();
  if (/\bac\b|air|fridge|refrigerator|cool/.test(n)) return "snow-outline";
  if (/clean|deep|sofa|tank|pest/.test(n)) return "sparkles-outline";
  if (/plumb|water|tap|leak/.test(n)) return "water-outline";
  if (/electric|wiring|fan|light|switch/.test(n)) return "flash-outline";
  if (/paint/.test(n)) return "color-palette-outline";
  if (/wash|machine|laundry/.test(n)) return "shirt-outline";
  if (/carpent|wood|door/.test(n)) return "hammer-outline";
  return "construct-outline";
}

function statusTone(status: string) {
  if (status === "SERVICE_COMPLETED") return { bg: color.okBg, fg: color.ok };
  if (status === "CANCELLED") return { bg: color.errBg, fg: color.err };
  if (status === "ASSIGNED") return { bg: color.rose, fg: color.wine };
  return { bg: color.warnBg, fg: color.warn };
}

function JobCard({ job, onOpen }: { job: Job; onOpen: () => void }) {
  const { t, lang } = useI18n();
  const tone = statusTone(job.status);
  return (
    <Pressable accessibilityRole="button" onPress={onOpen} style={({ pressed }) => [s.card, { flexDirection: "row", gap: 12, padding: 12 }, pressed && { opacity: 0.9 }]}>
      <View style={{ width: 64, height: 64, borderRadius: 14, backgroundColor: color.rose, alignItems: "center", justifyContent: "center" }}>
        <Icon name={serviceIcon(job.service)} size={30} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
          <Txt style={{ flex: 1, fontWeight: "700", fontSize: 15 }} numberOfLines={1}>{job.service}</Txt>
          <Icon name="chevron-forward" size={18} tint={color.muted} />
        </View>
        <View style={{ flexDirection: "row", gap: 5, alignItems: "center" }}>
          <Icon name="calendar-outline" size={14} tint={color.muted} />
          <Txt style={{ fontSize: 12, color: color.muted }}>{when(job.start_at, lang, t("today"))}</Txt>
        </View>
        <View style={{ flexDirection: "row", gap: 5, alignItems: "center" }}>
          <Icon name="location-outline" size={14} tint={color.muted} />
          <Txt style={{ fontSize: 12, color: color.muted, flex: 1 }} numberOfLines={1}>{job.address.locality}, {job.address.city}</Txt>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
          <View style={{ backgroundColor: tone.bg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Txt style={{ fontSize: 11, fontWeight: "600", color: tone.fg }}>{statusLabel(job.status, t)}</Txt>
          </View>
          <View style={{ backgroundColor: color.wine, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 }}>
            <Txt style={{ fontSize: 12, fontWeight: "600", color: color.white }}>{t("viewDetails")}</Txt>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function EmptyJobs({ text }: { text: string }) {
  return (
    <Card style={{ alignItems: "center", paddingVertical: 24 }}>
      <Icon name="calendar-clear-outline" size={36} tint={color.blush} />
      <Muted center>{text}</Muted>
    </Card>
  );
}

function InfoLine({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", paddingVertical: 6 }}>
      <Icon name={icon} size={22} tint={color.ink} />
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

/**
 * The partner's app after activation: Home (overview, online switch, upcoming jobs), Jobs, Earnings and Profile,
 * with the ringing "New Lead" pop-up on every tab.
 */
type SubPage = "services" | "areas" | "invite" | "notifications";

export function Home({ profile: initialProfile, onOpenJob, onOpenWallet, onSignOut }: {
  profile: Profile; onOpenJob: (id: string) => void; onOpenWallet: () => void; onSignOut: () => void;
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("home");
  const [profile, setProfile] = useState(initialProfile);
  const [page, setPage] = useState<SubPage | null>(null);
  const [online, setOnline] = useState(profile.is_online);
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const alerts = useJobAlerts(online);
  const walletOn = useWalletEnabled();

  const loadJobs = useCallback(async () => {
    const r = await api.jobs().catch(() => null);
    setJobs(r ? r.jobs : []);
    // Asked every time: the wallet shows as soon as the server switches it on, and hides when it is off.
    setWallet(await api.wallet().catch(() => null));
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
      setPage(null);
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

  const refresh = () => { void loadJobs(); void alerts.reload(); };
  const reloadOffers = useCallback(() => { void alerts.reload(); }, [alerts.reload]);  // eslint-disable-line react-hooks/exhaustive-deps
  const bell = (
    <Pressable accessibilityRole="button" accessibilityLabel={t("notifications")} onPress={() => setPage("notifications")} hitSlop={8} style={s.iconBtn}>
      <Icon name="notifications-outline" size={24} tint={color.ink} />
      {alerts.offers.length > 0 && (
        <View style={{ position: "absolute", top: 2, right: 2, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4,
          backgroundColor: color.wine, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: color.white }}>
          <Txt style={{ color: color.white, fontSize: 10, fontWeight: "700", lineHeight: 13 }}>{alerts.offers.length > 9 ? "9+" : alerts.offers.length}</Txt>
        </View>
      )}
    </Pressable>
  );
  const lead = (
    <LeadModal offer={alerts.ringing} busy={busy} leadCharge={walletOn && wallet ? wallet.lead_charge_paise : 0}
      onAccept={(o) => void accept(o)} onDecline={(o) => void decline(o)} onClose={alerts.close} />
  );

  // Profile pages and the notifications page open over the tabs; the ringing lead pop-up still shows on top.
  if (page) {
    const back = () => setPage(null);
    return (
      <>
        {page === "services" && <ServicesPage profile={profile} onBack={back} onProfile={setProfile} />}
        {page === "areas" && <AreasPage profile={profile} onBack={back} onProfile={setProfile} />}
        {page === "invite" && <InvitePage profile={profile} onBack={back} />}
        {page === "notifications" && (
          <NotificationsPage offers={alerts.offers} online={online} busy={busy} onAccept={(o) => void accept(o)}
            onDecline={(o) => void decline(o)} onBack={back} onReload={reloadOffers} />
        )}
        {lead}
      </>
    );
  }

  return (
    <SafeAreaView style={s.safe} edges={["top", "left", "right"]}>
      <Header logo right={bell} />
      <View style={{ flex: 1, backgroundColor: color.bg }}>
        {tab === "home" && (
          <HomeTab profile={profile} jobs={jobs} online={online} busy={busy} wallet={wallet} message={message}
            requests={alerts.offers.length} onRefresh={refresh} onToggle={() => void switchOnline(!online)}
            onRequests={() => setPage("notifications")} onOpenJob={onOpenJob} onAllJobs={() => setTab("jobs")} onOpenWallet={onOpenWallet} />
        )}
        {tab === "jobs" && <JobsTab jobs={jobs} onRefresh={refresh} onOpenJob={onOpenJob} />}
        {tab === "earnings" && <EarningsTab />}
        {tab === "profile" && <ProfileTab profile={profile} online={online} wallet={walletOn ? wallet : null} onOpenWallet={onOpenWallet}
          onSignOut={onSignOut} onPage={setPage} />}
      </View>
      <TabBar tab={tab} onTab={setTab} badge={alerts.offers.length} />

      {lead}
    </SafeAreaView>
  );
}

function greetingKey(): TextKey {
  const h = new Date().getHours();
  return h < 12 ? "goodMorning" : h < 17 ? "goodAfternoon" : "goodEvening";
}

function HomeTab({ profile, jobs, online, busy, wallet, message, requests, onRefresh, onToggle, onRequests, onOpenJob, onAllJobs, onOpenWallet }: {
  profile: Profile; jobs: Job[] | null; online: boolean; busy: boolean; wallet: Wallet | null;
  message: { text: string; tone: "ok" | "error" } | null; requests: number;
  onRefresh: () => void; onToggle: () => void; onRequests: () => void; onOpenJob: (id: string) => void; onAllJobs: () => void; onOpenWallet: () => void;
}) {
  const { t } = useI18n();
  const walletOn = useWalletEnabled();
  // Completed jobs stay listed until they are paid, so the partner can still collect at the visit.
  // Active jobs first (soonest at the top), then finished ones still waiting for payment.
  const upcoming = (jobs ?? []).filter((j) => !DONE.includes(j.status) || (j.status === "SERVICE_COMPLETED" && j.payment_status !== "PAID"))
    .sort((a, b) => Number(a.status === "SERVICE_COMPLETED") - Number(b.status === "SERVICE_COMPLETED") || +new Date(a.start_at) - +new Date(b.start_at));
  const todayCount = (jobs ?? []).filter((j) => j.status !== "CANCELLED" && new Date(j.start_at).toDateString() === new Date().toDateString()).length;
  const completed = (jobs ?? []).filter((j) => j.status === "SERVICE_COMPLETED").length;

  return (
    <ScrollView contentContainerStyle={[s.content, { paddingBottom: 32 }]} refreshControl={<RefreshControl refreshing={false} onRefresh={onRefresh} />}>
      <View style={{ gap: 2 }}>
        <H1>{t(greetingKey())}, {profile.display_name.split(" ")[0]}!</H1>
        <Muted>{t("workOverview")}</Muted>
      </View>

      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, backgroundColor: online ? color.wine : color.white, borderColor: online ? color.wine : color.line }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: online ? "#7ee2a1" : color.blush }} />
        <View style={{ flex: 1 }}>
          <Txt style={{ fontWeight: "600", color: online ? color.white : color.ink }}>{online ? t("youAreOnline") : t("youAreOffline")}</Txt>
          <Txt style={{ fontSize: 12, color: online ? "#ffffffcc" : color.muted }}>{online ? t("onlineHint") : t("offlineHint")}</Txt>
        </View>
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: online, busy }} disabled={busy} onPress={onToggle}
          style={{ width: 54, height: 30, borderRadius: 15, padding: 3, backgroundColor: online ? "#ffffff40" : color.line, justifyContent: "center" }}>
          <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: color.white, alignSelf: online ? "flex-end" : "flex-start" }} />
        </Pressable>
      </Card>

      <View style={{ flexDirection: "row", gap: 10 }}>
        <StatCard icon="flash-outline" value={requests} label={t("newRequests")} highlight onPress={onRequests} />
        <StatCard icon="calendar-outline" value={todayCount} label={t("todaysJobs")} />
        <StatCard icon="checkmark-done-outline" value={completed} label={t("completedJobs")} />
      </View>

      {walletOn && (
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

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <H2>{t("upcoming")}</H2>
        <Pressable accessibilityRole="button" onPress={onAllJobs} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
          <Txt style={{ fontSize: 13, fontWeight: "600", color: color.wine }}>{t("viewAll")}</Txt>
          <Icon name="arrow-forward" size={16} />
        </Pressable>
      </View>
      {jobs === null ? <Muted>{t("loading")}</Muted> : upcoming.length === 0 ? <EmptyJobs text={t("noJobs")} />
        : upcoming.slice(0, 4).map((j) => <JobCard key={j.id} job={j} onOpen={() => onOpenJob(j.id)} />)}
    </ScrollView>
  );
}

function JobsTab({ jobs, onRefresh, onOpenJob }: { jobs: Job[] | null; onRefresh: () => void; onOpenJob: (id: string) => void }) {
  const { t } = useI18n();
  const [view, setView] = useState<"upcoming" | "history">("upcoming");
  const list = (jobs ?? []).filter((j) => (view === "upcoming" ? !DONE.includes(j.status) : DONE.includes(j.status)))
    .sort((a, b) => (view === "upcoming" ? 1 : -1) * (+new Date(a.start_at) - +new Date(b.start_at)));
  return (
    <ScrollView contentContainerStyle={[s.content, { paddingBottom: 32 }]} refreshControl={<RefreshControl refreshing={false} onRefresh={onRefresh} />}>
      <H1>{t("myJobs")}</H1>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Chip label={t("upcomingTab")} on={view === "upcoming"} onPress={() => setView("upcoming")} />
        <Chip label={t("historyTab")} on={view === "history"} onPress={() => setView("history")} />
      </View>
      {jobs === null ? <Muted>{t("loading")}</Muted> : list.length === 0
        ? <EmptyJobs text={view === "upcoming" ? t("noJobs") : t("noHistory")} />
        : list.map((j) => <JobCard key={j.id} job={j} onOpen={() => onOpenJob(j.id)} />)}
    </ScrollView>
  );
}

type Period = "day" | "month" | "last30";
function periodParams(p: Period): Record<string, string> {
  if (p !== "last30") return { period: p };
  const to = new Date();
  const from = new Date(Date.now() - 29 * 86400000);
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { period: "custom", from: iso(from), to: iso(to) };
}

function EarningsTab() {
  const { t, lang } = useI18n();
  const [period, setPeriod] = useState<Period>("month");
  const [report, setReport] = useState<EarningsReport | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async (p: Period) => {
    setError("");
    setReport(null);
    try { setReport(await api.earnings(periodParams(p))); } catch (e) { setError(e instanceof Error ? e.message : t("retry")); }
  }, [t]);
  useEffect(() => { const timer = setTimeout(() => void load(period), 0); return () => clearTimeout(timer); }, [load, period]);

  const locale = lang === "ta" ? "ta-IN" : "en-IN";
  return (
    <ScrollView contentContainerStyle={[s.content, { paddingBottom: 32 }]} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load(period)} />}>
      <H1>{t("earnings")}</H1>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <Chip label={t("periodToday")} on={period === "day"} onPress={() => setPeriod("day")} />
        <Chip label={t("periodMonth")} on={period === "month"} onPress={() => setPeriod("month")} />
        <Chip label={t("period30")} on={period === "last30"} onPress={() => setPeriod("last30")} />
      </View>
      <Notice tone="error" text={error} />
      <Card style={{ backgroundColor: color.wine, borderColor: color.wine }}>
        <Txt style={{ color: "#ffffffcc", fontSize: 13 }}>{t("totalCollected")}</Txt>
        <Txt style={{ color: color.white, fontSize: 30, fontWeight: "700" }}>{report ? rupees(report.totals.ALL) : "—"}</Txt>
        {report?.totals.ONLINE ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: -4 }}>
            <Icon name="card-outline" size={14} tint="#ffffffcc" />
            <Txt style={{ color: "#ffffffcc", fontSize: 12 }}>{`+ ${rupees(report.totals.ONLINE)} ${t("paidOnline")}`}</Txt>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", gap: 10 }}>
          {([["cash", report?.totals.CASH], ["upi", report?.totals.UPI]] as const).map(([k, v]) => (
            <View key={k} style={{ flex: 1, backgroundColor: "#ffffff1f", borderRadius: 12, padding: 10 }}>
              <Txt style={{ color: "#ffffffcc", fontSize: 12 }}>{t(k)}</Txt>
              <Txt style={{ color: color.white, fontWeight: "700" }}>{v === undefined ? "—" : rupees(v)}</Txt>
            </View>
          ))}
          <View style={{ flex: 1, backgroundColor: "#ffffff1f", borderRadius: 12, padding: 10 }}>
            <Txt style={{ color: "#ffffffcc", fontSize: 12 }}>{t("tabJobs")}</Txt>
            <Txt style={{ color: color.white, fontWeight: "700" }}>{report ? report.jobs : "—"}</Txt>
          </View>
        </View>
      </Card>
      <Muted>{t("earningsNote")}</Muted>
      {report && report.rows.length === 0 && <EmptyJobs text={t("noEarnings")} />}
      {report?.rows.map((r) => (
        <Card key={r.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: color.rose, alignItems: "center", justifyContent: "center" }}>
            <Icon name={r.method === "UPI" ? "phone-portrait-outline" : "cash-outline"} size={20} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt style={{ fontWeight: "600" }} numberOfLines={1}>{r.service}</Txt>
            <Txt style={{ fontSize: 12, color: color.muted }}>
              {new Date(r.date).toLocaleDateString(locale, { day: "numeric", month: "short" })} · {r.method} · #{r.booking_reference}
            </Txt>
          </View>
          <Txt style={{ fontWeight: "700", color: color.ok }}>{rupees(r.amount_paise)}</Txt>
        </Card>
      ))}
    </ScrollView>
  );
}

function SettingRow({ icon, label, value, onPress, danger }: { icon: IconName; label: string; value?: string; onPress?: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={!onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, opacity: pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={21} tint={danger ? color.err : color.wine} />
      <Txt style={{ flex: 1, fontSize: 15, color: danger ? color.err : color.ink }}>{label}</Txt>
      {value ? <Txt style={{ fontSize: 13, color: color.muted }}>{value}</Txt> : null}
      {onPress ? <Icon name="chevron-forward" size={18} tint={color.muted} /> : null}
    </Pressable>
  );
}

function ProfileTab({ profile, online, wallet, onOpenWallet, onSignOut, onPage }: {
  profile: Profile; online: boolean; wallet: Wallet | null; onOpenWallet: () => void; onSignOut: () => void;
  onPage: (page: SubPage) => void;
}) {
  const { t, toggle } = useI18n();
  const [agreement, setAgreement] = useState(false);
  const { confirmDelete, busy, error, requested, dialogs } = useDeleteAccount();
  const initials = profile.display_name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  const divider = <View style={{ height: 1, backgroundColor: color.line }} />;
  return (
    <ScrollView contentContainerStyle={[s.content, { paddingBottom: 32 }]}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: color.wine, alignItems: "center", justifyContent: "center" }}>
          <Txt style={{ color: color.white, fontSize: 22, fontWeight: "700" }}>{initials || "P"}</Txt>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={{ fontSize: 18, fontWeight: "700" }} numberOfLines={1}>{profile.display_name}</Txt>
          <Txt style={{ fontSize: 13, color: color.muted }}>{profile.phone_e164} · {profile.city}</Txt>
          <View style={{ flexDirection: "row", gap: 6, marginTop: 2 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: color.okBg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Icon name="shield-checkmark" size={12} tint={color.ok} />
              <Txt style={{ fontSize: 11, color: color.ok, fontWeight: "600" }}>{t("verifiedPartner")}</Txt>
            </View>
            <View style={{ backgroundColor: online ? color.rose : color.line, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Txt style={{ fontSize: 11, color: online ? color.wine : color.muted, fontWeight: "600" }}>{online ? t("onlineShort") : t("offlineShort")}</Txt>
            </View>
          </View>
        </View>
      </Card>

      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <SettingRow icon="construct-outline" label={t("myServices")} value={String(profile.skills.length)} onPress={() => onPage("services")} />
        {divider}
        <SettingRow icon="map-outline" label={t("workAreas")} value={String(profile.zones.length)} onPress={() => onPage("areas")} />
      </Card>

      <Pressable accessibilityRole="button" onPress={() => onPage("invite")}>
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: color.rose, borderColor: color.blush }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: color.wine, alignItems: "center", justifyContent: "center" }}>
            <Icon name="gift-outline" size={22} tint={color.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt style={{ fontWeight: "700", color: color.wine }}>{t("invitePartners")}</Txt>
            <Txt style={{ fontSize: 12, color: color.muted }}>{t("invitePartnersSub")}</Txt>
          </View>
          <Icon name="chevron-forward" size={18} tint={color.wine} />
        </Card>
      </Pressable>

      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {wallet ? (<>
          <SettingRow icon="wallet-outline" label={t("wallet")} value={rupees(wallet.balance_paise)} onPress={onOpenWallet} />
          {divider}
        </>) : null}
        <SettingRow icon="language-outline" label={t("languageLabel")} value={t("language")} onPress={toggle} />
        {divider}
        <SettingRow icon="document-text-outline" label={t("agreement")} onPress={() => setAgreement(true)} />
        {divider}
        <SettingRow icon="star-outline" label={t("rateApp")} onPress={() => void rateApp()} />
        {divider}
        <SettingRow icon="lock-closed-outline" label={t("privacy")} onPress={() => void Linking.openURL(PRIVACY_URL)} />
      </Card>

      <Txt style={{ fontWeight: "600", marginBottom: -4 }}>{t("customerCare")}</Txt>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <SettingRow icon="call-outline" label={t("callSupport")} value={SUPPORT_PHONE.replace(/^\+91/, "+91 ")} onPress={() => void Linking.openURL(`tel:${SUPPORT_PHONE}`)} />
        {divider}
        <SettingRow icon="logo-whatsapp" label={t("contactSupport")} onPress={() => void Linking.openURL(`https://wa.me/${SUPPORT_WHATSAPP}`)} />
        {divider}
        <SettingRow icon="mail-outline" label={t("emailSupport")} value={SUPPORT_EMAIL} onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
      </Card>

      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <SettingRow icon="log-out-outline" label={t("signOut")} onPress={onSignOut} />
        {divider}
        {requested
          ? <SettingRow icon="time-outline" label={t("deletePendingShort")} />
          : <SettingRow icon="trash-outline" label={busy ? t("loading") : t("deleteAccount")} onPress={busy ? undefined : confirmDelete} danger />}
      </Card>
      {requested && <Notice tone="warn" icon="mail-unread-outline" text={t("deletePending")} />}
      <Notice tone="error" text={error} />
      {dialogs}
      <AgreementModal visible={agreement} onClose={() => setAgreement(false)} />
    </ScrollView>
  );
}

function RequestCard({ offer, busy, onAccept, onDecline }: { offer: Offer; busy: boolean; onAccept: () => void; onDecline: () => void }) {
  const { t, lang } = useI18n();
  return (
    <Card>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: color.rose, alignItems: "center", justifyContent: "center" }}>
          <Icon name={serviceIcon(offer.service)} size={24} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt style={{ fontWeight: "700" }}>{offer.service}</Txt>
          <Muted>{when(offer.start_at, lang, t("today"))} · {offer.zone}</Muted>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button style={{ flex: 1 }} title={t("accept")} busy={busy} onPress={onAccept} />
        <Button style={{ flex: 1 }} title={t("decline")} kind="secondary" onPress={onDecline} />
      </View>
    </Card>
  );
}

/** Ringing job pop-up ("New Lead"). */
function LeadModal({ offer, busy, leadCharge, onAccept, onDecline, onClose }: {
  offer: Offer | null; busy: boolean; leadCharge: number; onAccept: (o: Offer) => void; onDecline: (o: Offer) => void; onClose: () => void;
}) {
  const { t, lang } = useI18n();
  return (
    <Modal visible={!!offer} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "#1c1917b3", justifyContent: "flex-end" }}>
        {offer && (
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
              <InfoLine icon={serviceIcon(offer.service)}>
                <Txt style={{ fontSize: 12, color: color.muted }}>{t("service")}</Txt>
                <Txt style={{ fontSize: 17, fontWeight: "600" }}>{offer.service}</Txt>
                <Muted>{offer.package}</Muted>
              </InfoLine>
              <InfoLine icon="time-outline">
                <Txt style={{ fontSize: 12, color: color.muted }}>{t("preferredTime")}</Txt>
                <Txt style={{ fontSize: 16, fontWeight: "500" }}>{when(offer.start_at, lang, t("today"))}</Txt>
              </InfoLine>
              <InfoLine icon="location-outline">
                <Txt style={{ fontSize: 12, color: color.muted }}>{t("area")}</Txt>
                <Txt style={{ fontSize: 16, fontWeight: "500" }}>{offer.zone} – {offer.postal_code}</Txt>
              </InfoLine>
            </Card>
            <Muted center>{t("firstToAccept")}</Muted>
            <Button title={t("acceptCall")} icon="checkmark" busy={busy} onPress={() => onAccept(offer)} />
            <Button title={t("reject")} kind="secondary" onPress={() => onDecline(offer)} />
            {leadCharge > 0 && <Notice tone="warn" icon="information-circle" text={`${rupees(leadCharge)} ${t("leadCharge")}`} />}
          </View>
        )}
      </View>
    </Modal>
  );
}
