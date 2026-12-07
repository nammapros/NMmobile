import React, { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Platform, View } from "react-native";
import { api, type CollectInfo, type Job, type JobAction } from "../api";
import { useI18n } from "../i18n";
import { pickImage, withRetry } from "../photos";
import { PickSheet } from "../pickSheet";
import { Button, Card, color, Field, H1, H2, Header, Label, LangToggle, Muted, Notice, Screen, Txt as Text, UploadTile, useBack } from "../ui";
import { statusLabel, when } from "./Home";

const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** "450" or "450.50" → paise; anything else → NaN. */
const toPaise = (text: string) => (/^\d+(\.\d{1,2})?$/.test(text.trim()) ? Math.round(parseFloat(text) * 100) : NaN);
const QUOTE_VALID_DAYS = 3;
const APPROVAL_POLL_MS = 15000;

function confirm(title: string, body: string, ok: string, cancel: string, onOk: () => void) {
  if (Platform.OS === "web") {
    if (globalThis.confirm?.(`${title}\n\n${body}`)) onOk();
    return;
  }
  Alert.alert(title, body, [{ text: cancel, style: "cancel" }, { text: ok, onPress: onOk }]);
}

/**
 * One job, from accepting to getting paid. The server's steps (domains/technicians/services.py TRANSITIONS):
 * ASSIGNED → EN_ROUTE → ARRIVED → INSPECTING → (quotation) AWAITING_QUOTATION_APPROVAL → IN_PROGRESS → SERVICE_COMPLETED.
 * Fixed-price jobs can start straight from INSPECTING. Starting work needs the customer's start OTP.
 * Payment due at the visit can be collected while the work is in progress or after it is done.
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

          {job.status === "ASSIGNED" && <Button title={t("actEnRoute")} busy={busy} onPress={() => void step("en-route")} />}
          {job.status === "EN_ROUTE" && <Button title={t("actArrived")} busy={busy} onPress={() => void step("arrived")} />}
          {job.status === "ARRIVED" && <Button title={t("actStartInspection")} busy={busy} onPress={() => void step("start-inspection")} />}
          {job.status === "INSPECTING" && <Inspecting job={job} busy={busy} run={run} onStart={(otp) => void step("start-work", otp)} />}
          {job.status === "AWAITING_QUOTATION_APPROVAL" && (
            <Awaiting job={job} busy={busy} onRefresh={() => void run(async () => undefined)} onStart={(otp) => void step("start-work", otp)} />
          )}
          {PHOTO_STATUSES.includes(job.status) && <JobPhotos jobId={id} />}
          {job.status === "IN_PROGRESS" && <Complete busy={busy} onSubmit={(body) => void run(() => api.complete(id, body), t("jobDone"))} />}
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

type Run = (fn: () => Promise<unknown>, done?: string) => Promise<void>;

/** Inspection form, then either a quotation or (fixed price) the start OTP. */
function Inspecting({ job, busy, run, onStart }: { job: Job; busy: boolean; run: Run; onStart: (otp: string) => void }) {
  const { t } = useI18n();
  const [reported, setReported] = useState(job.problem_description ?? "");
  const [diagnosis, setDiagnosis] = useState("");
  const [work, setWork] = useState("");
  const [parts, setParts] = useState("");
  const [extraQuote, setExtraQuote] = useState(false);
  const [error, setError] = useState("");
  const fixed = job.pricing_model === "FIXED_PRICE";
  const lastQuote = job.quotations?.[job.quotations.length - 1];

  if (!job.inspection) {
    return (
      <Card>
        <H2>{t("inspection")}</H2>
        <Field label={t("reportedIssue")} value={reported} onChangeText={setReported} multiline />
        <Field label={t("diagnosis")} value={diagnosis} onChangeText={setDiagnosis} multiline />
        <Field label={t("workRecommended")} value={work} onChangeText={setWork} multiline />
        <Field label={t("partsRequired")} value={parts} onChangeText={setParts} multiline />
        <Notice tone="error" text={error} />
        <Button title={t("submitInspection")} busy={busy} onPress={() => {
          if (!reported.trim() || !diagnosis.trim() || !work.trim()) { setError(t("fillAll")); return; }
          setError("");
          void run(() => api.inspect(job.id, {
            reported_issue: reported.trim(), diagnosis: diagnosis.trim(), work_recommended: work.trim(), parts_required: parts.trim(),
          }));
        }} />
      </Card>
    );
  }

  return (
    <>
      {lastQuote?.status === "REJECTED" && <Notice tone="warn" text={t("quoteRejected")} />}
      {fixed && (
        <Card>
          <Muted>{t("fixedPriceStart")}</Muted>
          <StartWork busy={busy} onStart={onStart} />
          {!extraQuote && <Button title={t("addExtraQuote")} kind="ghost" onPress={() => setExtraQuote(true)} />}
        </Card>
      )}
      {(!fixed || extraQuote) && <QuoteForm job={job} busy={busy} run={run} />}
    </>
  );
}

type Line = { description: string; qty: string; price: string };

function QuoteForm({ job, busy, run }: { job: Job; busy: boolean; run: Run }) {
  const { t } = useI18n();
  const [labour, setLabour] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState("");

  const labourPaise = labour.trim() ? toPaise(labour) : 0;
  const items = lines.map((l) => ({ description: l.description.trim(), quantity: parseInt(l.qty, 10), unit_paise: toPaise(l.price) }));
  const valid = !Number.isNaN(labourPaise)
    && items.every((i) => i.description && i.quantity >= 1 && i.quantity <= 100 && !Number.isNaN(i.unit_paise));
  const total = valid ? labourPaise + items.reduce((sum, i) => sum + i.quantity * i.unit_paise, 0) : 0;
  const setLine = (n: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, i) => (i === n ? { ...l, ...patch } : l)));

  return (
    <Card>
      <H2>{t("quotation")}</H2>
      <Field label={t("labour")} value={labour} onChangeText={setLabour} keyboardType="decimal-pad" />
      {lines.map((l, n) => (
        <View key={n} style={{ gap: 6, borderTopWidth: 1, borderColor: color.line, paddingTop: 8 }}>
          <Field label={t("itemName")} value={l.description} onChangeText={(v) => setLine(n, { description: v })} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}><Field label={t("qty")} value={l.qty} onChangeText={(v) => setLine(n, { qty: v.replace(/\D/g, "").slice(0, 3) })} keyboardType="number-pad" /></View>
            <View style={{ flex: 2 }}><Field label={t("unitPrice")} value={l.price} onChangeText={(v) => setLine(n, { price: v })} keyboardType="decimal-pad" /></View>
          </View>
          <Button title={t("remove")} kind="ghost" onPress={() => setLines((ls) => ls.filter((_, i) => i !== n))} />
        </View>
      ))}
      <Button title={`+ ${t("addItem")}`} kind="secondary" onPress={() => setLines((ls) => [...ls, { description: "", qty: "1", price: "" }])} />
      <Text style={{ fontSize: 20, fontWeight: "900", color: color.wine }}>{t("total")}: {rupees(total)}</Text>
      <Notice tone="error" text={error} />
      <Button title={t("sendQuote")} busy={busy} onPress={() => {
        if (!valid || total <= 0) { setError(t("fillAll")); return; }
        setError("");
        const validUntil = new Date(Date.now() + QUOTE_VALID_DAYS * 24 * 3600 * 1000).toISOString();
        void run(() => api.quote(job.id, { labour_paise: labourPaise, items, valid_until: validUntil }));
      }} />
    </Card>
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

function StartWork({ busy, onStart }: { busy: boolean; onStart: (otp: string) => void }) {
  const { t } = useI18n();
  const [otp, setOtp] = useState("");
  return (
    <>
      <Field label={t("startOtp")} value={otp} onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" maxLength={6} />
      <Button title={t("startWork")} kind="ok" busy={busy} disabled={otp.length < 4} onPress={() => onStart(otp)} />
    </>
  );
}

function Complete({ busy, onSubmit }: { busy: boolean; onSubmit: (body: { checklist: string[]; parts_used: string; work_notes: string }) => void }) {
  const { t } = useI18n();
  const [checklist, setChecklist] = useState("");
  const [parts, setParts] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  return (
    <Card>
      <H2>{t("completion")}</H2>
      <Field label={t("checklist")} value={checklist} onChangeText={setChecklist} multiline />
      <Field label={t("partsUsed")} value={parts} onChangeText={setParts} multiline />
      <Field label={t("workNotes")} value={notes} onChangeText={setNotes} multiline />
      <Notice tone="error" text={error} />
      <Button title={t("markComplete")} kind="ok" busy={busy} onPress={() => {
        const items = checklist.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 30).map((l) => l.slice(0, 160));
        if (!items.length || !notes.trim()) { setError(t("fillAll")); return; }
        setError("");
        onSubmit({ checklist: items, parts_used: parts.trim(), work_notes: notes.trim() });
      }} />
    </Card>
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
