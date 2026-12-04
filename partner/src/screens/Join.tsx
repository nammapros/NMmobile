import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, Modal, Platform, Pressable, View } from "react-native";
import { ApiError, api, freshProof, sendPhoneCode, type CodeSent, type JoinOptions, type PhoneProof, type PickedFile } from "../api";
import { WALLET_ENABLED } from "../config";
import { useI18n } from "../i18n";
import { TERMS } from "../terms";
import {
  Badge, Button, Card, Checkbox, Chip, color, Field, H1, H2, Header, Icon, Label, LangToggle, Muted, Notice, Progress, Row, s,
  Screen, SuccessBurst, Txt, useBack, type IconName,
} from "../ui";
import { errorText, normalise } from "./Auth";

type DocKey = "aadhaar_front" | "aadhaar_back" | "pan" | "bank_passbook" | "address_proof" | "photo";
type Docs = Record<DocKey, PickedFile | null>;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_SIDE = 1600;

/** "AC_SPECIALIST" → "AC", "WATER_TANK_CLEANING_SPECIALIST" → "Water tank cleaning". */
function serviceName(code: string) {
  const text = code.replace(/_SPECIALIST$/, "").toLowerCase().split("_").filter(Boolean).join(" ");
  return text.replace(/\b(ac|tv|cctv)\b/g, (w) => w.toUpperCase()).replace(/^./, (c) => c.toUpperCase());
}

async function pickImage(fromCamera: boolean, name: string, selfie = false): Promise<PickedFile | null | "too-big"> {
  if (fromCamera && Platform.OS !== "web") {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"], quality: 0.7, allowsEditing: false,
    ...(selfie ? { cameraType: ImagePicker.CameraType.front } : {}),
  };
  const result = fromCamera && Platform.OS !== "web"
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.[0]) return null;
  const a = result.assets[0];
  // Phone cameras take 3–5 MB photos; five of them on mobile data outlast the server's 60-second limit and the
  // upload fails. A 1600 px JPEG is ~300 KB and still sharp enough to read Aadhaar and PAN details.
  if (Platform.OS !== "web") {
    try {
      const long = Math.max(a.width, a.height);
      const ctx = ImageManipulator.manipulate(a.uri);
      if (long > MAX_SIDE) ctx.resize(a.width >= a.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
      const image = await ctx.renderAsync();
      const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
      return { uri: saved.uri, name: `${name}.jpg`, type: "image/jpeg" };
    } catch { /* fall back to the original photo */ }
  }
  if (a.fileSize && a.fileSize > MAX_BYTES) return "too-big";
  const type = a.mimeType === "image/png" ? "image/png" : "image/jpeg";
  return { uri: a.uri, name: `${name}.${type === "image/png" ? "png" : "jpg"}`, type };
}

/** Documents as drawn: each row opens a sheet with one or two photo slots. */
type DocGroup = { id: string; icon: IconName; title: "aadhaarCard" | "panCard" | "bankPassbook" | "addressProof" | "livePhoto";
  hint?: "frontBack" | "frontPage" | "addressProofHint" | "takeSelfie"; slots: { key: DocKey; label: "uploadFront" | "uploadBack" | "uploadPan" | "bankPassbook" | "addressProof" | "uploadPhoto" }[];
  required: boolean; selfie?: boolean };
const GROUPS: DocGroup[] = [
  { id: "aadhaar", icon: "card-outline", title: "aadhaarCard", hint: "frontBack", required: true,
    slots: [{ key: "aadhaar_front", label: "uploadFront" }, { key: "aadhaar_back", label: "uploadBack" }] },
  { id: "pan", icon: "id-card-outline", title: "panCard", required: true, slots: [{ key: "pan", label: "uploadPan" }] },
  // The API does not store a bank passbook yet, so it is optional until it does.
  { id: "bank", icon: "book-outline", title: "bankPassbook", hint: "frontPage", required: false, slots: [{ key: "bank_passbook", label: "bankPassbook" }] },
  { id: "address", icon: "document-text-outline", title: "addressProof", hint: "addressProofHint", required: true, slots: [{ key: "address_proof", label: "addressProof" }] },
  { id: "photo", icon: "person-circle-outline", title: "livePhoto", hint: "takeSelfie", required: true, selfie: true, slots: [{ key: "photo", label: "uploadPhoto" }] },
];

/** Photo → document kind the API stores. The bank passbook has no kind on the server yet, so it is not sent. */
const UPLOADS: { key: DocKey; kind: string }[] = [
  { key: "aadhaar_front", kind: "AADHAAR_FRONT" }, { key: "aadhaar_back", kind: "AADHAAR_BACK" },
  { key: "pan", kind: "PAN" }, { key: "address_proof", kind: "ADDRESS" }, { key: "photo", kind: "PROFILE_PHOTO" },
];

/** Tries again after a dropped connection or a server hiccup (not after a refusal such as a bad photo). */
async function withRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fn();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      if (attempt >= tries || (status !== 0 && status < 500)) throw e;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

export function Join({ onSubmitted, onBack }: { onSubmitted: () => void; onBack: () => void }) {
  const { t, lang } = useI18n();
  const lastStep = WALLET_ENABLED ? 4 : 3;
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
  const [docs, setDocs] = useState<Docs>({ aadhaar_front: null, aadhaar_back: null, pan: null, bank_passbook: null, address_proof: null, photo: null });
  const [sheet, setSheet] = useState<DocGroup | null>(null);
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
  const locationDone = Boolean(skills.length && city && (cityZones.length === 0 || zones.length));
  const groupDone = (g: DocGroup) => g.slots.every((slot) => docs[slot.key]);
  const docsDone = GROUPS.every((g) => !g.required || groupDone(g)) && (WALLET_ENABLED || consent);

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

  const pick = (key: DocKey, selfie?: boolean) => async (camera: boolean) => {
    const f = await pickImage(camera, key, selfie);
    if (f === "too-big") { setError(t("photoTooBig")); return; }
    if (f) { setError(""); setDocs((d) => ({ ...d, [key]: f })); }
  };

  // Details go first in a small request (that also signs the partner in), then each photo on its own with
  // automatic retries, then "submit for review". A weak signal only ever repeats the one photo that failed,
  // and tapping the button again resumes where it stopped instead of starting over.
  const submit = () => run(async () => {
    if (!joined.current) {
      await api.joinRequest({
        name: name.trim(), phone: normalise(phone), city, experience_years: years || "0", skills: skills.join(","),
        zone_ids: zones.join(","), consent: "true", ...(proof ? await freshProof(normalise(phone), proof) : {}),
        ...(altPhone.trim() ? { alt_phone: normalise(altPhone) } : {}),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(gps ? { latitude: gps.latitude.toFixed(6), longitude: gps.longitude.toFixed(6) } : {}),
        ...(WALLET_ENABLED ? { terms_accepted: "true" } : {}),
      }, {});
      joined.current = true;
    }
    const todo = UPLOADS.filter(({ key }) => docs[key] && uploaded.current[key] !== docs[key]!.uri);
    let n = UPLOADS.filter(({ key }) => docs[key]).length - todo.length;
    const total = n + todo.length;
    for (const { key, kind } of todo) {
      setUploading({ done: n, total });
      const file = docs[key]!;
      await withRetry(() => api.uploadDocument(kind, file));
      uploaded.current[key] = file.uri;
      n += 1;
    }
    setUploading({ done: total, total });
    await withRetry(() => api.submitApplication());
    onSubmitted();
  }).finally(() => setUploading(null));

  const header = <Header logo onBack={goBack} right={<LangToggle />} />;
  const progress = <Progress step={step} of={lastStep} />;

  if (step === 1) {
    return (
      <Screen header={header} footer={<>
        <Notice tone="error" text={error} />
        <Button title={t("next")} iconRight="arrow-forward" busy={busy} disabled={!detailsDone} onPress={() => run(async () => {
          // Check the SMS code once, on leaving this step; the proof goes with the application.
          if (!proof && sent) setProof(await sent.verify(code));
          setStep(2);
        })} />
      </>}>
        {progress}
        <View style={{ gap: 2 }}><H1>{t("registration")}</H1><Muted>{t("fillDetails")}</Muted></View>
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
      </Screen>
    );
  }

  if (step === 2) {
    return (
      <Screen header={header} footer={<>
        <Notice tone="error" text={error} />
        <Button title={t("next")} iconRight="arrow-forward" disabled={!locationDone} onPress={() => { setError(""); setStep(3); }} />
      </>}>
        {progress}
        <View style={{ gap: 2 }}><H1>{t("workLocation")}</H1><Muted>{t("workLocationSub")}</Muted></View>
        <Badge icon="location" size={84} />
        {optionsError ? (
          <>
            <Notice tone="error" text={t("optionsFailed")} />
            <Button title={t("retry")} kind="secondary" onPress={loadOptions} />
          </>
        ) : options === null ? <Muted>{t("loading")}</Muted> : null}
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
        <Label>{t("pickSkills")}</Label>
        <View style={s.chips}>
          {(options?.skills ?? []).map((c) => <Chip key={c} label={serviceName(c)} on={skills.includes(c)} onPress={() => setSkills(toggle(skills, c))} />)}
        </View>
        <Field label={t("experience")} icon="ribbon-outline" value={years} onChangeText={(v) => setYears(v.replace(/\D/g, "").slice(0, 2))} keyboardType="number-pad" />
        <Notice tone="info" text={t("updateLater")} />
      </Screen>
    );
  }

  if (step === 3) {
    return (
      <Screen header={header} footer={<>
        {uploading ? <Muted center>{`${t("uploadingDocs")} ${Math.min(uploading.done + 1, uploading.total)} / ${uploading.total}`}</Muted> : null}
        <Notice tone="error" text={error} />
        <Button title={WALLET_ENABLED ? t("next") : t("uploadDocuments")} icon={WALLET_ENABLED ? undefined : "camera-outline"}
          iconRight={WALLET_ENABLED ? "arrow-forward" : undefined} busy={busy} disabled={!docsDone}
          onPress={() => (WALLET_ENABLED ? setStep(4) : void submit())} />
      </>}>
        {progress}
        <View style={{ gap: 2 }}><H1>{t("submitDocs")}</H1><Muted>{t("submitDocsSub")}</Muted></View>
        {GROUPS.map((g) => (
          <Row key={g.id} icon={g.icon} done={groupDone(g)} onPress={() => setSheet(g)} preview={docs[g.slots[0].key]?.uri}
            title={t(g.title)} hint={[g.hint ? t(g.hint) : "", g.required ? "" : t("optional")].filter(Boolean).join(" · ")} />
        ))}
        <Notice tone="info" icon="shield-checkmark-outline" text={t("docsSecure")} />
        {!WALLET_ENABLED && <Checkbox checked={consent} onPress={() => setConsent(!consent)}>{t("consent")}</Checkbox>}
        <DocSheet group={sheet} docs={docs} onPick={pick} onClose={() => setSheet(null)} />
      </Screen>
    );
  }

  // Step 4 (wallet only): service agreement.
  return (
    <Screen header={<Header title={t("agreement")} onBack={goBack} right={<LangToggle />} />} footer={<>
      <Checkbox checked={agreed} onPress={() => setAgreed(!agreed)}>{t("agree")}</Checkbox>
      {uploading ? <Muted center>{`${t("uploadingDocs")} ${Math.min(uploading.done + 1, uploading.total)} / ${uploading.total}`}</Muted> : null}
      <Notice tone="error" text={error} />
      <Button title={t("continueBtn")} iconRight="arrow-forward" busy={busy} disabled={!agreed} onPress={() => void submit()} />
    </>}>
      {progress}
      <Muted center>{t("agreementSub")}</Muted>
      <Card>
        <View style={{ alignItems: "center", gap: 6 }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: color.rose, alignItems: "center", justifyContent: "center" }}>
            <Icon name="document-text-outline" size={30} />
          </View>
          <H2>{t("terms")}</H2>
        </View>
        {TERMS[lang].map((line, i) => (
          <View key={i} style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: color.wine, alignItems: "center", justifyContent: "center", marginTop: 1 }}>
              <Txt style={{ color: color.white, fontSize: 11, fontWeight: "700" }}>{i + 1}</Txt>
            </View>
            <Txt style={{ flex: 1, fontSize: 13, lineHeight: 19 }}>{line}</Txt>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const sendBtn = (on: boolean) => ({
  flexDirection: "row" as const, alignItems: "center" as const, gap: 4, backgroundColor: color.wine, opacity: on ? 1 : 0.4,
  borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8,
});

function DocSheet({ group, docs, onPick, onClose }: {
  group: DocGroup | null; docs: Docs; onPick: (key: DocKey, selfie?: boolean) => (camera: boolean) => Promise<void>; onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Modal visible={!!group} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "#1c1917a0" }} onPress={onClose} accessibilityLabel={t("close")} />
      {group && (
        <View style={{ backgroundColor: color.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 14 }}>
          <H2>{t(group.title)}</H2>
          <View style={{ flexDirection: "row", gap: 12 }}>
            {group.slots.map((slot) => {
              const file = docs[slot.key];
              return (
                <View key={slot.key} style={{ flex: 1, gap: 8, padding: 10, borderRadius: 16, borderWidth: 2, borderStyle: file ? "solid" : "dashed",
                  borderColor: file ? color.ok : color.blush, backgroundColor: file ? color.okBg : color.roseSoft, alignItems: "center" }}>
                  {file ? <Image source={{ uri: file.uri }} style={{ width: "100%", height: 90, borderRadius: 10 }} resizeMode="cover" />
                    : <View style={{ height: 90, justifyContent: "center" }}><Icon name={group.icon} size={40} tint={color.blush} /></View>}
                  <Txt style={{ fontWeight: "600", fontSize: 13, textAlign: "center" }}>{t(slot.label)}</Txt>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {Platform.OS !== "web" && (
                      <Pressable accessibilityRole="button" accessibilityLabel={`${t("takePhoto")}: ${t(slot.label)}`} onPress={() => void onPick(slot.key, group.selfie)(true)} style={sheetBtn}>
                        <Icon name="camera-outline" size={20} />
                      </Pressable>
                    )}
                    {!group.selfie && (
                      <Pressable accessibilityRole="button" accessibilityLabel={`${t("chooseFile")}: ${t(slot.label)}`} onPress={() => void onPick(slot.key)(false)} style={sheetBtn}>
                        <Icon name="images-outline" size={20} />
                      </Pressable>
                    )}
                    {group.selfie && Platform.OS === "web" && (
                      <Pressable accessibilityRole="button" onPress={() => void onPick(slot.key)(false)} style={sheetBtn}><Icon name="images-outline" size={20} /></Pressable>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
          <Button title={t("close")} kind="secondary" onPress={onClose} />
        </View>
      )}
    </Modal>
  );
}
const sheetBtn = { width: 48, height: 40, borderRadius: 12, backgroundColor: color.white, borderWidth: 1, borderColor: color.line, alignItems: "center" as const, justifyContent: "center" as const };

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
