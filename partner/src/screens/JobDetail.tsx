import React, { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Platform, View } from "react-native";
import { api, type CollectInfo, type Job, type JobAction } from "../api";
import { useI18n } from "../i18n";
import { pickImage, withRetry } from "../photos";
import { PickSheet } from "../pickSheet";
import { jobCompletedMaybeAskForReview } from "../rating";
import { Button, Card, color, Field, H1, H2, Header, Icon, Label, LangToggle, Muted, Notice, Screen, Txt as Text, UploadTile, useBack } from "../ui";
import { statusLabel, when } from "./Home";

const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const APPROVAL_POLL_MS = 15000;

function confirm(title: string, body: string, ok: string, cancel: string, onOk: () => void) {
  if (Platform.OS === "web") {
    if (globalThis.confirm?.(`${title}\n\n${body}`)) onOk();
    return;
  }
  Alert.alert(title, body, [{ text: cancel, style: "cancel" }, { text: ok, onPress: onOk }]);
}

/**
 * One job: Took the job → Start job (the customer's start code) → Job completed, then collect payment.
 * "start" (POST /technicians/jobs/<id>/start/) goes straight from an accepted job to work in progress: no inspection
 * form and no quotation. Jobs already waiting on a quotation from the older flow still show it until they move on.
 */
export function JobDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const { t, lang } = useI18n();
  const [job, setJob] = useState<Job | null>(null);
  const [collect, setCollect] = useState<CollectInfo | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useBack(onBack);

  const load = useCallback(async () => {
    try {
      const j = await api.job(id);
      setJob(j);
      if (j.status === "IN_PROGRESS" || j.status === "SERVICE_COMPLETED") {
        setCollect(await api.collectInfo(id).catch(() => null));
      } else {
        setCollect(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("retry"));
    }
  }, [id, t]);

  useEffect(() => { void load(); }, [load]);

  // While the customer decides on a quotation, check for their answer.
  useEffect(() => {
    if (job?.status !== "AWAITING_QUOTATION_APPROVAL") return;
    const timer = setInterval(() => void load(), APPROVAL_POLL_MS);
    return () => clearInterval(timer);
  }, [job?.status, load]);

  /** Run one server step, show its error if it fails, then reload the job. */
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await fn();
      if (done) setMessage(done);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("retry"));
    } finally {
      await load();
      setBusy(false);
    }
  };
  const step = (action: JobAction, otp?: string) => run(() => api.jobAction(id, action, otp));

  const mapsUrl = (j: Job) => {
    const { latitude, longitude } = j.address;
    const q = latitude && longitude ? `${latitude},${longitude}`
      : encodeURIComponent([j.address.line_1, j.address.locality, j.address.city, j.address.postal_code].filter(Boolean).join(", "));
    return `https://www.google.com/maps/dir/?api=1&destination=${q}`;
  };

  const finished = job?.status === "SERVICE_COMPLETED" || job?.status === "CANCELLED";

  return (
    <Screen header={<Header title={job?.service ?? t("appName")} onBack={onBack} right={<LangToggle />} />}>
      {!job ? (error ? <><Notice tone="error" text={error} /><Button title={t("retry")} kind="secondary" onPress={() => { setError(""); void load(); }} /></>
        : <Muted>{t("loading")}</Muted>) : (
        <>
          <Card>
            <Text style={{ fontWeight: "800", color: color.wine }}>{when(job.start_at, lang, t("today"))}</Text>
            <H1>{job.service}</H1>
            <Muted>{job.package} · {job.booking_reference}</Muted>
            <Text style={{ fontWeight: "800", color: finished ? color.ok : color.ink }}>{statusLabel(job.status, t)}</Text>
          </Card>
          <Card>
            <Label>{t("customer")}</Label>
            <Text style={{ fontSize: 17, color: color.ink }}>{job.customer.name}</Text>
            <Label>{t("address")}</Label>
            <Text style={{ fontSize: 17, color: color.ink }}>
              {[job.address.line_1, job.address.locality, job.address.city, job.address.postal_code].filter(Boolean).join(", ")}
            </Text>
            {job.address.landmark ? <Muted>{job.address.landmark}</Muted> : null}
            {job.problem_description ? (<><Label>{t("problem")}</Label><Muted>{job.problem_description}</Muted></>) : null}
            {!finished && (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Button style={{ flex: 1 }} icon="call-outline" title={t("call")} kind="secondary" onPress={() => void Linking.openURL(`tel:${job.customer.phone}`)} />
                <Button style={{ flex: 1 }} icon="navigate-outline" title={t("navigate")} kind="secondary" onPress={() => void Linking.openURL(mapsUrl(job))} />
              </View>
            )}
          </Card>

          <Notice tone="error" text={error} />
          <Notice text={message} />

          <JobSteps status={job.status} />
          {BEFORE_START.includes(job.status) && <StartJob busy={busy} onStart={(otp) => void step("start", otp)} />}
          {job.status === "AWAITING_QUOTATION_APPROVAL" && (
            <Awaiting job={job} busy={busy} onRefresh={() => void run(async () => undefined)} onStart={(otp) => void step("start-work", otp)} />
          )}
          {job.status === "IN_PROGRESS" && <JobPhotos jobId={id} />}
          {job.status === "IN_PROGRESS" && (
            <Button title={t("jobCompletedBtn")} icon="checkmark-done" kind="ok" busy={busy} onPress={() =>
              confirm(t("jobCompletedBtn"), t("confirmComplete"), t("jobCompletedBtn"), t("cancel"),
                () => void run(async () => {
                  await api.complete(id, { checklist: ["Job completed"], work_notes: "Job completed" });
                  void jobCompletedMaybeAskForReview();  // Play's "Rate this app" pop-up, now and then
                }))} />
          )}
          {job.status === "SERVICE_COMPLETED" && <Notice text={t("jobDone")} />}
          {collect && (job.status === "IN_PROGRESS" || job.status === "SERVICE_COMPLETED") && (
            <Collect info={collect} busy={busy}
              onCollect={(method, upi_reference) => void run(() => api.collect(id, { method, amount_paise: collect.total_due_paise, upi_reference }), t("collected"))} />
          )}
          <Button title={t("refresh")} kind="ghost" busy={busy} onPress={() => void run(async () => undefined)} />
        </>
      )}
    </Screen>
  );
}

function Awaiting({ job, busy, onRefresh, onStart }: { job: Job; busy: boolean; onRefresh: () => void; onStart: (otp: string) => void }) {
  const { t } = useI18n();
  const quote = job.quotations?.[job.quotations.length - 1];
  const approved = quote?.status === "APPROVED";
  return (
    <Card>
      <H2>{t("quotation")}</H2>
      {quote && (
        <>
          {quote.items.map((i, n) => <Muted key={n}>{i.description} × {i.quantity} · {rupees(i.total_paise)}</Muted>)}
          {quote.labour_paise > 0 && <Muted>{t("labour").replace(" (₹)", "")} · {rupees(quote.labour_paise)}</Muted>}
          <Text style={{ fontSize: 20, fontWeight: "900", color: color.wine }}>{t("total")}: {rupees(quote.total_paise)}</Text>
        </>
      )}
      {approved ? (
        <>
          <Notice text={t("quoteApproved")} />
          <StartWork busy={busy} onStart={onStart} />
        </>
      ) : (
        <>
          <Notice tone="warn" text={t("waitingApproval")} />
          <Button title={t("refresh")} kind="secondary" busy={busy} onPress={onRefresh} />
        </>
      )}
    </Card>
  );
}

/** Before the work starts the partner only enters the customer's start code (shown in the customer's app). */
const BEFORE_START = ["ASSIGNED", "EN_ROUTE", "ARRIVED", "INSPECTING"];

function StartJob({ busy, onStart }: { busy: boolean; onStart: (otp: string) => void }) {
  const { t } = useI18n();
  return (
    <Card>
      <H2>{t("startJob")}</H2>
      <Muted>{t("startJobHint")}</Muted>
      <StartWork busy={busy} onStart={onStart} />
    </Card>
  );
}

function StartWork({ busy, onStart }: { busy: boolean; onStart: (otp: string) => void }) {
  const { t } = useI18n();
  const [otp, setOtp] = useState("");
  return (
    <>
      <Field label={t("startOtp")} icon="keypad-outline" value={otp} onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" maxLength={6} />
      <Button title={t("startJob")} icon="play" kind="ok" busy={busy} disabled={otp.length < 4} onPress={() => onStart(otp)} />
    </>
  );
}

/** Took the job → Started → Completed. */
function JobSteps({ status }: { status: string }) {
  const { t } = useI18n();
  if (status === "CANCELLED") return null;
  // Accepting is already done here, so the current step is Start (2), then Complete (3); 4 = all done.
  const step = status === "SERVICE_COMPLETED" ? 4 : status === "IN_PROGRESS" ? 3 : 2;
  const names = [t("stepTook"), t("stepStarted"), t("stepCompleted")];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 4 }}>
      {names.map((n, i) => {
        const done = i + 1 < step;
        const now = i + 1 === step;
        return (
          <React.Fragment key={n}>
            {i > 0 && <View style={{ flex: 1, height: 2, backgroundColor: i + 1 <= step ? color.wine : color.line, marginBottom: 18 }} />}
            <View style={{ alignItems: "center", gap: 4, width: 76 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center",
                backgroundColor: done ? color.ok : now ? color.wine : color.white, borderWidth: 1.5, borderColor: done ? color.ok : now ? color.wine : color.line }}>
                {done ? <Icon name="checkmark" size={16} tint={color.white} /> : <Text style={{ fontSize: 12, fontWeight: "600", color: now ? color.white : color.muted }}>{i + 1}</Text>}
              </View>
              <Text style={{ fontSize: 11, textAlign: "center", color: done || now ? color.ink : color.muted }}>{n}</Text>
            </View>
          </React.Fragment>
        );
      })}
    </View>
  );
}

function Collect({ info, busy, onCollect }: { info: CollectInfo; busy: boolean; onCollect: (method: "CASH" | "UPI", ref?: string) => void }) {
  const { t } = useI18n();
  const [upiRef, setUpiRef] = useState("");
  if (!info.can_collect) {
    return <Card><H2>{t("payment")}</H2><Muted>{t("nothingDue")}</Muted></Card>;
  }
  const amount = rupees(info.total_due_paise);
  const ask = (method: "CASH" | "UPI") =>
    confirm(t("payment"), `${t("confirmCollect")} ${amount}`, method === "CASH" ? t("collectCash") : t("collectUpi"), t("cancel"),
      () => onCollect(method, method === "UPI" ? upiRef.trim() : undefined));
  return (
    <Card>
      <H2>{t("payment")}</H2>
      <Label>{t("amountDue")}</Label>
      <Text style={{ fontSize: 36, fontWeight: "900", color: color.wine }}>{amount}</Text>
      <Button title={t("collectCash")} kind="ok" busy={busy} onPress={() => ask("CASH")} />
      {info.upi_uri ? <Button title={t("openUpi")} kind="secondary" onPress={() => void Linking.openURL(info.upi_uri).catch(() => undefined)} /> : null}
      <Field label={t("upiRef")} value={upiRef} onChangeText={(v) => setUpiRef(v.slice(0, 40))} />
      <Button title={t("collectUpi")} kind="ok" busy={busy} onPress={() => ask("UPI")} />
    </Card>
  );
}

/** Before and after photos: taken while inspecting or working, sent straight to the job record. */
const PHOTO_STATUSES = ["INSPECTING", "AWAITING_QUOTATION_APPROVAL", "IN_PROGRESS"];
function JobPhotos({ jobId }: { jobId: string }) {
  const { t } = useI18n();
  const [shots, setShots] = useState<{ BEFORE?: string; AFTER?: string }>({});
  const [sheet, setSheet] = useState<"BEFORE" | "AFTER" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const take = async (kind: "BEFORE" | "AFTER", camera: boolean) => {
    setSheet(null);
    const f = await pickImage(camera, `${kind.toLowerCase()}-${jobId.slice(0, 8)}`);
    if (f === "too-big") { setError(t("photoTooBig")); return; }
    if (!f) return;
    setBusy(true);
    setError("");
    try {
      await withRetry(() => api.uploadJobPhoto(jobId, kind, f));
      setShots((p) => ({ ...p, [kind]: f.uri }));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("retry"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <H2>{t("jobPhotos")}</H2>
      <Muted>{t("jobPhotosHint")}</Muted>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <UploadTile label={t("beforePhoto")} icon="camera-outline" uri={shots.BEFORE} onPress={() => !busy && setSheet("BEFORE")} />
        <UploadTile label={t("afterPhoto")} icon="camera-outline" uri={shots.AFTER} onPress={() => !busy && setSheet("AFTER")} />
      </View>
      {busy ? <Muted center>{t("uploadingDocs")}…</Muted> : null}
      <Notice tone="error" text={error} />
      <PickSheet title={sheet === "AFTER" ? t("afterPhoto") : t("beforePhoto")} visible={!!sheet}
        onPick={(camera) => sheet && void take(sheet, camera)} onClose={() => setSheet(null)} />
    </Card>
  );
}
