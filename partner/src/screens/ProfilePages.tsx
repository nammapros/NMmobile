import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Share, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  api, type Offer, type PartnerNotification, type Profile, type Referrals, type Zone,
} from "../api";
import { PLAY_STORE_URL } from "../config";
import { useI18n, type TextKey } from "../i18n";
import { serviceName, ServiceGrid, SkillIcon } from "../services";
import { Button, Card, color, H1, Header, Icon, Muted, Notice, s, Txt, useBack, type IconName } from "../ui";
import { when } from "./Home";

/** A full-screen page inside Home (Profile → My services, Work areas, Invite partners; the bell → Notifications). */
function Page({ title, onBack, children, onRefresh }: {
  title: string; onBack: () => void; children: React.ReactNode; onRefresh?: () => void;
}) {
  useBack(onBack);
  return (
    <SafeAreaView style={s.safe} edges={["top", "left", "right", "bottom"]}>
      <Header title={title} onBack={onBack} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: 32, backgroundColor: color.bg, flexGrow: 1 }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={false} onRefresh={onRefresh} /> : undefined}>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * Profile → My services: the services the partner does, with "verified" or "in review" from the team, and a grid
 * to ask for more (POST technicians/me/skills/). New services get jobs only after the team verifies them; a request
 * still in review can be withdrawn with ✕.
 */
export function ServicesPage({ profile, onBack, onProfile }: { profile: Profile; onBack: () => void; onProfile: (p: Profile) => void }) {
  const { t } = useI18n();
  const [all, setAll] = useState<string[] | null>(null);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  useEffect(() => { api.joinOptions().then((o) => setAll(o.skills)).catch(() => setAll([])); }, []);

  const verified = profile.skills.filter((sk) => sk.is_verified).length;
  const mine = new Set(profile.skills.map((sk) => sk.code));
  const more = (all ?? []).filter((code) => !mine.has(code));

  const change = async (code: string, add: boolean) => {
    setBusy(code);
    setMessage(null);
    try {
      onProfile(add ? await api.requestService(code) : await api.withdrawService(code));
      setMessage({ tone: "ok", text: `${serviceName(code)}: ${t(add ? "serviceRequested" : "serviceWithdrawn")}` });
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error ? e.message : t("retry") });
    } finally {
      setBusy("");
    }
  };

  return (
    <Page title={t("myServices")} onBack={onBack}>
      <H1>{t("myServices")}</H1>
      <Muted>{t("myServicesSub")}</Muted>
      {profile.skills.length === 0 ? <Notice tone="info" text={t("noServices")} /> : (
        <>
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {profile.skills.map((sk, i) => (
              <View key={sk.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12,
                borderTopWidth: i ? 1 : 0, borderColor: color.line }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: color.rose, alignItems: "center", justifyContent: "center" }}>
                  <SkillIcon code={sk.code} size={22} />
                </View>
                <Txt style={{ flex: 1, fontSize: 15 }}>{serviceName(sk.code)}</Txt>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
                  backgroundColor: sk.is_verified ? color.okBg : color.warnBg }}>
                  <Icon name={sk.is_verified ? "shield-checkmark" : "time-outline"} size={12} tint={sk.is_verified ? color.ok : color.warn} />
                  <Txt style={{ fontSize: 11, fontWeight: "600", color: sk.is_verified ? color.ok : color.warn }}>
                    {sk.is_verified ? t("verifiedShort") : t("inReview")}
                  </Txt>
                </View>
                {!sk.is_verified && (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${t("remove")} ${serviceName(sk.code)}`} hitSlop={8}
                    disabled={!!busy} onPress={() => void change(sk.code, false)}>
                    <Icon name="close-circle-outline" size={22} tint={color.muted} />
                  </Pressable>
                )}
              </View>
            ))}
          </Card>
          <Muted>{`${verified} / ${profile.skills.length} ${t("servicesVerified")}`}</Muted>
        </>
      )}
      {message && <Notice tone={message.tone} text={message.text} />}

      <Txt style={{ fontWeight: "600", marginTop: 4 }}>{t("addService")}</Txt>
      {all === null ? <Muted>{t("loading")}</Muted> : more.length === 0 ? <Muted>{t("allServicesAdded")}</Muted> : (
        <>
          <Muted>{t("addServiceHint")}</Muted>
          <ServiceGrid skills={more} selected={busy ? [busy] : []} onToggle={(code) => { if (!busy) void change(code, true); }} />
        </>
      )}
      <Notice tone="info" icon="information-circle-outline" text={t("changeServicesHint")} />
    </Page>
  );
}

/**
 * Profile → Work areas: the areas the team has approved, the ones waiting for approval, and a search to ask
 * for more areas in the partner's city (PATCH technicians/me/ requested_zone_ids; the team approves them).
 */
export function AreasPage({ profile, onBack, onProfile }: { profile: Profile; onBack: () => void; onProfile: (p: Profile) => void }) {
  const { t } = useI18n();
  const [zones, setZones] = useState<Zone[] | null>(null);
  const [query, setQuery] = useState("");
  const [requested, setRequested] = useState<string[]>(profile.requested_zone_ids ?? []);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    api.zones().then((r) => setZones(r.zones)).catch(() => setZones([]));
  }, []);

  const approved = new Set(profile.zones.map((z) => z.id));
  const pending = (zones ?? []).filter((z) => requested.includes(z.id) && !approved.has(z.id));
  const city = profile.city.trim().toLowerCase();
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return (zones ?? []).filter((z) => (!city || z.city.toLowerCase() === city) && !approved.has(z.id) && !requested.includes(z.id)
      && (z.name.toLowerCase().includes(q) || z.postal_code.startsWith(q))).slice(0, 12);
  }, [query, zones, city, approved, requested]);

  const save = async (next: string[], done: TextKey) => {
    setBusy(true);
    setMessage(null);
    try {
      const p = await api.requestAreas(next);
      setRequested(p.requested_zone_ids ?? next);
      onProfile(p);
      setMessage({ tone: "ok", text: t(done) });
      setQuery("");
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error ? e.message : t("retry") });
    } finally {
      setBusy(false);
    }
  };

  const row = (z: { id: string; name: string; postal_code: string }, right: React.ReactNode, icon: IconName, i: number) => (
    <View key={z.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: color.line }}>
      <Icon name={icon} size={20} />
      <View style={{ flex: 1 }}>
        <Txt style={{ fontSize: 15 }}>{z.name}</Txt>
        <Txt style={{ fontSize: 12, color: color.muted }}>{z.postal_code}</Txt>
      </View>
      {right}
    </View>
  );

  return (
    <Page title={t("workAreas")} onBack={onBack}>
      <H1>{t("workAreas")}</H1>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="business-outline" size={16} tint={color.muted} />
        <Muted>{`${t("city")}: ${profile.city || "—"}`}</Muted>
      </View>

      <Txt style={{ fontWeight: "600" }}>{t("approvedAreas")}</Txt>
      <Card style={{ gap: 0, paddingVertical: profile.zones.length ? 4 : 14 }}>
        {profile.zones.length === 0 ? <Muted>{t("noApprovedAreas")}</Muted>
          : profile.zones.map((z, i) => row(z, <Icon name="checkmark-circle" size={20} tint={color.ok} />, "location", i))}
      </Card>

      {pending.length > 0 && (
        <>
          <Txt style={{ fontWeight: "600" }}>{t("pendingAreas")}</Txt>
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {pending.map((z, i) => row(z, (
              <Pressable accessibilityRole="button" accessibilityLabel={t("remove")} disabled={busy} hitSlop={8}
                onPress={() => void save(requested.filter((id) => id !== z.id), "areaRemoved")}>
                <Icon name="close-circle-outline" size={22} tint={color.muted} />
              </Pressable>
            ), "time-outline", i))}
          </Card>
        </>
      )}

      <Txt style={{ fontWeight: "600" }}>{t("addArea")}</Txt>
      <View style={[s.field, { paddingVertical: 4 }]}>
        <Icon name="search" size={20} tint={color.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder={t("searchArea")} placeholderTextColor="#9b8f95"
          style={{ flex: 1, fontSize: 15, paddingVertical: 10, color: color.ink, fontFamily: "Poppins_400Regular" }} />
      </View>
      {zones === null ? <Muted>{t("loading")}</Muted> : query.trim() !== "" && (
        <Card style={{ gap: 0, paddingVertical: results.length ? 4 : 14 }}>
          {results.length === 0 ? <Muted>{t("noAreaFound")}</Muted> : results.map((z, i) => row(z, (
            <Button title={t("add")} kind="secondary" busy={busy} style={{ paddingVertical: 6, paddingHorizontal: 14, minHeight: 0 }}
              onPress={() => void save([...requested, z.id], "areaRequested")} />
          ), "location-outline", i))}
        </Card>
      )}
      {message && <Notice tone={message.tone} text={message.text} />}
      <Notice tone="info" icon="information-circle-outline" text={t("areasHint")} />
    </Page>
  );
}

/** Profile → Invite partners: the partner's code and a share button (WhatsApp, SMS…) with the Play Store link. */
export function InvitePage({ profile, onBack }: { profile: Profile; onBack: () => void }) {
  const { t } = useI18n();
  const [stats, setStats] = useState<Referrals | null>(null);
  const load = useCallback(() => { api.referrals().then(setStats).catch(() => setStats(null)); }, []);
  useEffect(() => { load(); }, [load]);
  const code = stats?.code || profile.referral_code || "";
  const link = `${PLAY_STORE_URL}&referrer=${encodeURIComponent(`utm_source=partner&utm_campaign=${code}`)}`;

  const share = () => void Share.share({
    title: t("inviteTitle"),
    message: `${t("inviteMessage")}\n\n${t("referralCode")}: ${code}\n${link}`,
  }).catch(() => undefined);

  return (
    <Page title={t("invitePartners")} onBack={onBack} onRefresh={load}>
      <View style={{ backgroundColor: color.wine, borderRadius: 24, padding: 22, gap: 10, alignItems: "center", overflow: "hidden" }}>
        <View style={{ position: "absolute", right: -30, top: -30, width: 140, height: 140, borderRadius: 70, backgroundColor: "#ffffff14" }} />
        <View style={{ position: "absolute", left: -40, bottom: -50, width: 160, height: 160, borderRadius: 80, backgroundColor: "#ffffff10" }} />
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: "#ffffff26", alignItems: "center", justifyContent: "center" }}>
          <Icon name="gift" size={32} tint={color.white} />
        </View>
        <Txt style={{ color: color.white, fontSize: 21, fontWeight: "700", textAlign: "center" }}>{t("inviteTitle")}</Txt>
        <Txt style={{ color: "#f8d7df", fontSize: 14, textAlign: "center" }}>{t("inviteSub")}</Txt>
        <View style={{ backgroundColor: color.white, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 18, marginTop: 6, alignItems: "center",
          borderWidth: 1.5, borderStyle: "dashed", borderColor: color.blush }}>
          <Txt style={{ fontSize: 11, color: color.muted }}>{t("yourCode")}</Txt>
          <Txt style={{ fontSize: 24, fontWeight: "700", color: color.wine, letterSpacing: 2 }} selectable>{code || "—"}</Txt>
        </View>
        <Button title={t("shareApp")} kind="light" icon="share-social-outline" onPress={share} disabled={!code}
          style={{ alignSelf: "stretch", marginTop: 8 }} />
      </View>

      <View style={{ flexDirection: "row", gap: 10 }}>
        {([["people-outline", stats?.joined, "friendsJoined"], ["shield-checkmark-outline", stats?.verified, "friendsVerified"]] as const)
          .map(([icon, value, label]) => (
            <Card key={label} style={{ flex: 1, alignItems: "center", gap: 4 }}>
              <Icon name={icon} size={24} />
              <Txt style={{ fontSize: 22, fontWeight: "700", color: color.wine }}>{value ?? "—"}</Txt>
              <Txt style={{ fontSize: 12, color: color.muted, textAlign: "center" }}>{t(label)}</Txt>
            </Card>
          ))}
      </View>

      <Card>
        <Txt style={{ fontWeight: "600" }}>{t("howItWorks")}</Txt>
        {(["inviteStep1", "inviteStep2", "inviteStep3"] as const).map((k, i) => (
          <View key={k} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: color.rose, alignItems: "center", justifyContent: "center" }}>
              <Txt style={{ fontSize: 12, fontWeight: "700", color: color.wine }}>{i + 1}</Txt>
            </View>
            <Txt style={{ flex: 1, fontSize: 14 }}>{t(k)}</Txt>
          </View>
        ))}
      </Card>
    </Page>
  );
}

const EVENT_TEXT: Record<string, { icon: IconName; key: TextKey }> = {
  NEW_JOB_OFFER: { icon: "flash-outline", key: "ev_NEW_JOB_OFFER" },
  TECHNICIAN_VERIFIED: { icon: "shield-checkmark-outline", key: "ev_TECHNICIAN_VERIFIED" },
  TECHNICIAN_REJECTED: { icon: "alert-circle-outline", key: "ev_TECHNICIAN_REJECTED" },
  TECHNICIAN_SUSPENDED: { icon: "pause-circle-outline", key: "ev_TECHNICIAN_SUSPENDED" },
  QUOTATION_APPROVED: { icon: "checkmark-circle-outline", key: "ev_QUOTATION_APPROVED" },
  QUOTATION_REJECTED: { icon: "close-circle-outline", key: "ev_QUOTATION_REJECTED" },
  BOOKING_CANCELLED: { icon: "calendar-clear-outline", key: "ev_BOOKING_CANCELLED" },
};

/**
 * The bell (top right): open job requests to accept or decline first, then recent updates from NammaPros
 * (verification, new leads, quotation answers, cancellations).
 */
export function NotificationsPage({ offers, online, busy, onAccept, onDecline, onBack, onReload }: {
  offers: Offer[]; online: boolean; busy: boolean; onAccept: (o: Offer) => void; onDecline: (o: Offer) => void;
  onBack: () => void; onReload: () => void;
}) {
  const { t, lang } = useI18n();
  const [items, setItems] = useState<PartnerNotification[] | null>(null);
  const load = useCallback(() => {
    api.notifications().then((r) => setItems(r.notifications)).catch(() => setItems([]));
    onReload();
  }, [onReload]);
  useEffect(() => { load(); }, [load]);

  return (
    <Page title={t("notifications")} onBack={onBack} onRefresh={load}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Txt style={{ fontSize: 17, fontWeight: "700" }}>{t("jobRequests")}</Txt>
        {offers.length > 0 && (
          <View style={{ backgroundColor: color.wine, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Txt style={{ color: color.white, fontSize: 12, fontWeight: "700" }}>{offers.length}</Txt>
          </View>
        )}
      </View>
      {!online && <Notice tone="warn" text={t("offline")} />}
      {offers.length === 0 ? (
        <Card style={{ alignItems: "center", paddingVertical: 18 }}>
          <Icon name="briefcase-outline" size={30} tint={color.blush} />
          <Muted center>{t("noRequests")}</Muted>
        </Card>
      ) : offers.map((o) => (
        <Card key={o.id}>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: color.rose, alignItems: "center", justifyContent: "center" }}>
              <Icon name="flash" size={22} />
            </View>
            <View style={{ flex: 1 }}>
              <Txt style={{ fontWeight: "700" }}>{o.service}</Txt>
              <Muted>{when(o.start_at, lang, t("today"))} · {o.zone}</Muted>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button style={{ flex: 1 }} title={t("accept")} busy={busy} onPress={() => onAccept(o)} />
            <Button style={{ flex: 1 }} title={t("decline")} kind="secondary" onPress={() => onDecline(o)} />
          </View>
        </Card>
      ))}

      <Txt style={{ fontSize: 17, fontWeight: "700", marginTop: 6 }}>{t("updates")}</Txt>
      {items === null ? <Muted>{t("loading")}</Muted> : items.length === 0 ? (
        <Card style={{ alignItems: "center", paddingVertical: 18 }}>
          <Icon name="notifications-off-outline" size={30} tint={color.blush} />
          <Muted center>{t("noUpdates")}</Muted>
        </Card>
      ) : (
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          {items.map((n, i) => {
            const meta = EVENT_TEXT[n.event] ?? { icon: "notifications-outline" as IconName, key: "ev_OTHER" as TextKey };
            return (
              <View key={n.id} style={{ flexDirection: "row", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: color.line }}>
                <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: color.rose, alignItems: "center", justifyContent: "center" }}>
                  <Icon name={meta.icon} size={20} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt style={{ fontSize: 14 }}>{t(meta.key)}{n.booking_reference ? ` · #${n.booking_reference}` : ""}</Txt>
                  <Txt style={{ fontSize: 12, color: color.muted }}>{when(n.created_at, lang, t("today"))}</Txt>
                </View>
              </View>
            );
          })}
        </Card>
      )}
    </Page>
  );
}
