import * as Location from "expo-location";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { api, freshProof, sendPhoneCode, type CodeSent, type JoinOptions, type PhoneProof } from "../api";
import { AgreementView } from "../agreementView";
import { useI18n, type TextKey } from "../i18n";
import { DOC_KIND, pickImage, withRetry, type DocKey, type Docs } from "../photos";
import { PickSheet } from "../pickSheet";
import {
  Button, Checkbox, Chip, color, Field, H1, Header, Icon, Label, LangToggle, Muted, Notice, s, Screen, StepDots,
  SuccessBurst, Txt, UploadTile, useBack, type IconName,
} from "../ui";
import { errorText, normalise } from "./Auth";

/** "AC_SPECIALIST" → "AC", "WATER_TANK_CLEANING_SPECIALIST" → "Water tank cleaning". */
export function serviceName(code: string) {
  const text = code.replace(/_SPECIALIST$/, "").toLowerCase().split("_").filter(Boolean).join(" ");
  return text.replace(/\b(ac|tv|cctv)\b/g, (w) => w.toUpperCase()).replace(/^./, (c) => c.toUpperCase());
}

/** Document tiles, in the order shown: section title, tiles (two side by side), required or not. */
type Slot = { key: DocKey; label: TextKey; icon: IconName; selfie?: boolean };
const SECTIONS: { title: TextKey; hint?: TextKey; required: boolean; slots: Slot[] }[] = [
  { title: "aadhaarCard", required: true, slots: [
    { key: "aadhaar_front", label: "uploadFront", icon: "card-outline" }, { key: "aadhaar_back", label: "uploadBack", icon: "card-outline" }] },
  { title: "panCard", required: true, slots: [{ key: "pan", label: "uploadPan", icon: "id-card-outline" }] },
  { title: "addressProof", hint: "addressProofHint", required: true, slots: [{ key: "address_proof", label: "addressProof", icon: "document-text-outline" }] },
  { title: "livePhoto", hint: "takeSelfie", required: true, slots: [{ key: "photo", label: "uploadPhoto", icon: "person-outline", selfie: true }] },
  { title: "bankPassbook", hint: "frontPage", required: false, slots: [{ key: "bank_passbook", label: "bankPassbook", icon: "book-outline" }] },
];
const UPLOADS = (Object.keys(DOC_KIND) as DocKey[]);
/** Partners need at least this many years of experience to apply. */
const MIN_EXPERIENCE = 3;

/** Tiles two to a row, like the reference: a single tile keeps half the width. */
export function TileRow({ slots, docs, onTap }: { slots: Slot[]; docs: Docs; onTap: (slot: Slot) => void }) {
  const { t } = useI18n();
  return (
    <View style={{ flexDirection: "row", gap: 12 }}>
      {slots.map((slot) => <UploadTile key={slot.key} label={t(slot.label)} icon={slot.icon} uri={docs[slot.key]?.uri} onPress={() => onTap(slot)} />)}
      {slots.length === 1 && <View style={{ flex: 1 }} />}
    </View>
  );
}
export { SECTIONS as DOC_SECTIONS, type Slot as DocSlot };

export function Join({ onSubmitted, onBack }: { onSubmitted: () => void; onBack: () => void }) {
  const { t } = useI18n();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [options, setOptions] = useState<JoinOptions | null>(null);
  const [optionsError, setOptionsError] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [altPhone, setAltPhone] = useState("");
  const [email, setEmail] = useState("");
  const [gps, setGps] = useState<{ latitude: number; longitude: number; place: string } | null>(null);
  const [sent, setSent] = useState<CodeSent | null>(null);
  const challenge = sent !== null;
  const [code, setCode] = useState("");
  const [proof, setProof] = useState<PhoneProof | null>(null);
  const [skills, setSkills] = useState<string[]>([]);
  const [city, setCity] = useState("");
  const [zones, setZones] = useState<string[]>([]);
  const [years, setYears] = useState("");
  const [docs, setDocs] = useState<Docs>({});
  const [sheet, setSheet] = useState<Slot | null>(null);
  const [consent, setConsent] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const joined = useRef(false);
  const uploaded = useRef<Partial<Record<DocKey, string>>>({});

  const loadOptions = useCallback(() => {
    setOptionsError(false);
    setOptions(null);
    api.joinOptions().then(setOptions).catch(() => {
      setOptions({ skills: [], zones: [] });
      setOptionsError(true);
    });
  }, []);
  useEffect(() => { loadOptions(); }, [loadOptions]);

  const goBack = () => { setError(""); if (step === 1) onBack(); else setStep((step - 1) as 1 | 2 | 3); };
  useBack(sheet ? () => setSheet(null) : goBack);

  const cities = useMemo(() => Array.from(new Set((options?.zones ?? []).map((z) => z.city))).sort(), [options]);
  const cityZones = (options?.zones ?? []).filter((z) => z.city === city);
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const validEmail = !email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const detailsDone = Boolean(name.trim() && phone.replace(/\D/g, "").length >= 10 && challenge && code.length >= 4 && validEmail);
  const yearsOk = Number(years) >= MIN_EXPERIENCE;
  const locationDone = Boolean(skills.length && city && (cityZones.length === 0 || zones.length) && yearsOk);
  const docsDone = SECTIONS.every((sec) => !sec.required || sec.slots.every((slot) => docs[slot.key]));
  const labels = [t("stepAboutYou"), t("stepWork"), t("stepDocuments"), t("stepAgreement")];

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try { await fn(); } catch (e) { setError(errorText(e, t)); } finally { setBusy(false); }
  };

  const getLocation = () => run(async () => {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) { setError(t("locationDenied")); return; }
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const { latitude, longitude } = pos.coords;
    let place = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
    try {
      const [a] = await Location.reverseGeocodeAsync({ latitude, longitude });
      const text = [a?.district ?? a?.subregion, a?.city, a?.postalCode].filter(Boolean).join(", ");
      if (text) place = text;
    } catch { /* coordinates are enough */ }
    setGps({ latitude, longitude, place });
  });

  const pick = async (slot: Slot, camera: boolean) => {
    setSheet(null);
    const f = await pickImage(camera, slot.key, slot.selfie);
    if (f === "too-big") { setError(t("photoTooBig")); return; }
    if (f) { setError(""); setDocs((d) => ({ ...d, [slot.key]: f })); }
  };

  // Details go first in a small request (that also signs the partner in), then each photo on its own with
  // automatic retries, then "submit for review". A weak signal only ever repeats the one photo that failed,
  // and tapping the button again resumes where it stopped instead of starting over.
  const submit = () => run(async () => {
    if (!joined.current) {
      await api.joinRequest({
        name: name.trim(), phone: normalise(phone), city, experience_years: years, skills: skills.join(","),
        zone_ids: zones.join(","), consent: "true", terms_accepted: "true",
        ...(proof ? await freshProof(normalise(phone), proof) : {}),
        ...(altPhone.trim() ? { alt_phone: normalise(altPhone) } : {}),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(gps ? { latitude: gps.latitude.toFixed(6), longitude: gps.longitude.toFixed(6) } : {}),
      }, {});
      joined.current = true;
    }
    const todo = UPLOADS.filter((key) => docs[key] && uploaded.current[key] !== docs[key]!.uri);
    let n = UPLOADS.filter((key) => docs[key]).length - todo.length;
    const total = n + todo.length;
    for (const key of todo) {
      setUploading({ done: n, total });
      const file = docs[key]!;
      await withRetry(() => api.uploadDocument(DOC_KIND[key]!, file));
      uploaded.current[key] = file.uri;
      n += 1;
    }
    setUploading({ done: total, total });
    await withRetry(() => api.submitApplication());
    onSubmitted();
  }).finally(() => setUploading(null));

  const header = <Header logo onBack={goBack} right={<LangToggle />} />;
  const dots = <StepDots step={step} labels={labels} />;
  const footer = (button: React.ReactNode, extra?: React.ReactNode) => (
    <>
      {extra}
      {uploading ? <Muted center>{`${t("uploadingDocs")} ${Math.min(uploading.done + 1, uploading.total)} / ${uploading.total}`}</Muted> : null}
      <Notice tone="error" text={error} />
      {button}
    </>
  );

  if (step === 1) {
    return (
      <Screen header={header} footer={footer(
        <Button title={t("continueBtn")} iconRight="arrow-forward" busy={busy} disabled={!detailsDone} onPress={() => run(async () => {
          // Check the SMS code once, on leaving this step; the proof goes with the application.
          if (!proof && sent) setProof(await sent.verify(code));
          setStep(2);
        })} />)}>
        <View style={{ gap: 2 }}><H1>{t("becomePartner")}</H1></View>
        {dots}
        <Txt style={{ fontSize: 18, fontWeight: "600" }}>{t("aboutYourself")}</Txt>
        <Field label={t("nameAsAadhaar")} icon="person-outline" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
        <Field label={t("phone")} icon="call-outline" value={phone} onChangeText={setPhone} keyboardType="phone-pad" editable={!challenge}
          right={!challenge ? (
            <Pressable accessibilityRole="button" disabled={busy || phone.replace(/\D/g, "").length < 10} style={sendBtn(phone.replace(/\D/g, "").length >= 10)}
              onPress={() => run(async () => {
                setSent(await sendPhoneCode(normalise(phone), "join"));
              })}>
              <Txt style={{ color: color.white, fontSize: 12, fontWeight: "600" }}>{t("sendCode")}</Txt>
            </Pressable>
          ) : <Icon name="checkmark-circle" tint={color.ok} />} />
        {challenge ? (
          <>
            <Field label={t("code")} icon="keypad-outline" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={6}
              autoComplete="sms-otp" textContentType="oneTimeCode" editable={!proof} />
            {sent?.devCode ? <Notice tone="warn" text={`${t("devCode")}: ${sent.devCode}`} /> : null}
            <Pressable onPress={() => { setSent(null); setCode(""); setProof(null); }}>
              <Txt style={{ color: color.wine, fontWeight: "600", fontSize: 13 }}>{t("changeNumber")}</Txt>
            </Pressable>
          </>
        ) : <Muted>{t("verifyPhone")}</Muted>}
        <Field label={`${t("altPhone")} (${t("optional")})`} icon="call-outline" value={altPhone} onChangeText={setAltPhone} keyboardType="phone-pad" />
        <Field label={`${t("email")} (${t("optional")})`} icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <View style={[s.field, { paddingVertical: 8 }]}>
          <Icon name="location-outline" size={20} tint={color.muted} />
          <View style={{ flex: 1 }}>
            <Txt style={{ fontSize: 15, color: gps ? color.ink : "#9b8f95" }}>{gps ? t("locationSaved") : t("gps")}</Txt>
            {gps ? <Txt style={{ fontSize: 12, color: color.muted }} numberOfLines={1}>{gps.place}</Txt> : null}
          </View>
          <Pressable accessibilityRole="button" onPress={getLocation} disabled={busy} style={sendBtn(true)}>
            <Icon name="locate" size={14} tint={color.white} />
            <Txt style={{ color: color.white, fontSize: 12, fontWeight: "600" }}>{t("getLocation")}</Txt>
          </Pressable>
        </View>
        <Txt style={{ fontSize: 12, color: color.muted, marginTop: -6, marginLeft: 4 }}>{t("locationWhy")}</Txt>
      </Screen>
    );
  }

  if (step === 2) {
    return (
      <Screen header={header} footer={footer(
        <Button title={t("continueBtn")} iconRight="arrow-forward" disabled={!locationDone} onPress={() => { setError(""); setStep(3); }} />)}>
        <H1>{t("becomePartner")}</H1>
        {dots}
        <View style={{ gap: 2 }}>
          <Txt style={{ fontSize: 18, fontWeight: "600" }}>{t("workLocation")}</Txt>
          <Muted>{t("workLocationSub")}</Muted>
        </View>
        {optionsError ? (
          <>
            <Notice tone="error" text={t("optionsFailed")} />
            <Button title={t("retry")} kind="secondary" onPress={loadOptions} />
          </>
        ) : options === null ? <Muted>{t("loading")}</Muted> : null}
        <Label>{t("pickSkills")}</Label>
        <View style={s.chips}>
          {(options?.skills ?? []).map((c) => <Chip key={c} label={serviceName(c)} on={skills.includes(c)} onPress={() => setSkills(toggle(skills, c))} />)}
        </View>
        <Label>{t("city")}</Label>
        <View style={s.chips}>
          {cities.map((c) => <Chip key={c} label={c} on={city === c} onPress={() => { setCity(c); setZones([]); }} />)}
        </View>
        {cityZones.length > 0 && (
          <>
            <Label>{t("pickAreas")}</Label>
            <View style={s.chips}>
              {cityZones.map((z) => <Chip key={z.id} label={`${z.name} · ${z.postal_code}`} on={zones.includes(z.id)} onPress={() => setZones(toggle(zones, z.id))} />)}
            </View>
          </>
        )}
        <Field label={t("experienceMin")} icon="ribbon-outline" value={years} onChangeText={(v) => setYears(v.replace(/\D/g, "").slice(0, 2))} keyboardType="number-pad" />
        {years !== "" && !yearsOk ? <Notice tone="error" text={t("experienceTooLow")} /> : null}
        <Notice tone="info" text={t("updateLater")} />
      </Screen>
    );
  }

  if (step === 3) {
    return (
      <Screen header={header} footer={footer(
        <Button title={t("continueBtn")} iconRight="arrow-forward" disabled={!docsDone} onPress={() => { setError(""); setStep(4); }} />)}>
        <H1>{t("completeVerification")}</H1>
        {dots}
        <Muted>{t("submitDocsSub")}</Muted>
        {SECTIONS.map((sec) => (
          <View key={sec.title} style={{ gap: 8 }}>
            <Txt style={{ fontWeight: "600", fontSize: 15 }}>
              {t(sec.title)}{sec.required ? "" : ` · ${t("optional")}`}
              {sec.hint ? <Txt style={{ fontSize: 12, color: color.muted }}>{`  ${t(sec.hint)}`}</Txt> : null}
            </Txt>
            <TileRow slots={sec.slots} docs={docs} onTap={setSheet} />
          </View>
        ))}
        <Notice tone="ok" icon="shield-checkmark-outline" text={t("docsSecure")} />
        <PickSheet title={sheet ? t(sheet.label) : ""} selfie={sheet?.selfie} visible={!!sheet}
          onPick={(camera) => sheet && void pick(sheet, camera)} onClose={() => setSheet(null)} />
      </Screen>
    );
  }

  // Step 4: the Vendor Partner Agreement, then submit.
  return (
    <Screen header={header} footer={footer(
      <Button title={t("submitVerification")} icon="shield-checkmark-outline" busy={busy} disabled={!agreed || !consent} onPress={() => void submit()} />,
      <>
        <Checkbox checked={consent} onPress={() => setConsent(!consent)}>{t("consent")}</Checkbox>
        <Checkbox checked={agreed} onPress={() => setAgreed(!agreed)}>{t("agreeAgreement")}</Checkbox>
      </>,
    )}>
      <H1>{t("agreement")}</H1>
      {dots}
      <Muted>{t("agreementSub")}</Muted>
      <AgreementView />
    </Screen>
  );
}

const sendBtn = (on: boolean) => ({
  flexDirection: "row" as const, alignItems: "center" as const, gap: 4, backgroundColor: color.wine, opacity: on ? 1 : 0.4,
  borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8,
});

/** "Registration Successful!" right after submitting. */
export function Registered({ onContinue }: { onContinue: () => void }) {
  const { t } = useI18n();
  useBack(onContinue);
  return (
    <Screen header={<Header logo right={<LangToggle />} />} footer={<Button title={t("continueBtn")} iconRight="arrow-forward" onPress={onContinue} />}>
      <SuccessBurst />
      <H1 center>{t("regSuccess")}</H1>
      <Muted center>{t("regSuccessSub")}</Muted>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: color.rose, borderRadius: 18, padding: 16, alignSelf: "center" }}>
        <Icon name="time-outline" size={36} />
        <View>
          <Txt style={{ fontWeight: "600" }}>{t("verifyTime")}</Txt>
          <Txt style={{ color: color.wine, fontWeight: "700", fontSize: 16 }}>{t("within48")}</Txt>
        </View>
      </View>
      <View style={{ alignItems: "center", marginTop: 8 }}><Icon name="people-outline" size={56} tint={color.wine} /></View>
    </Screen>
  );
}
