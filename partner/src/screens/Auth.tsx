import React, { useState } from "react";
import { Image, Linking, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { PRIVACY_URL, api, sendPhoneCode, type CodeSent } from "../api";
import { PhoneCodeError } from "../firebasePhoneTypes";
import { useI18n } from "../i18n";
import { Button, color, Field, H1, Header, Icon, LangToggle, Logo, Muted, Notice, Screen, Skyline, Txt, useBack } from "../ui";

/** Splash-style welcome: logo, tagline, the partners photo and a wine panel with Get Started. */
export function Welcome({ onLogin, onJoin, expired }: { onLogin: () => void; onJoin: () => void; expired?: boolean }) {
  const { t } = useI18n();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.white }} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} bounces={false}>
        <View style={{ alignItems: "flex-end", paddingHorizontal: 16, paddingTop: 8 }}><LangToggle /></View>
        <View style={{ alignItems: "center", gap: 6, paddingTop: 4 }}>
          <Logo height={46} />
          <Txt style={{ fontSize: 15, fontWeight: "600" }}>{t("tagline")}</Txt>
        </View>
        {expired ? <View style={{ paddingHorizontal: 20, paddingTop: 12 }}><Notice tone="warn" text={t("sessionExpired")} /></View> : null}

        {/* The photo stands on the wine panel; the panel's arch rises over the bottom of the photo so the cut edge
            never shows, and the rose circle sits behind the two partners. */}
        <View style={{ flex: 1, minHeight: 300, justifyContent: "flex-end", alignItems: "center", marginTop: 12 }}>
          <View style={{ position: "absolute", top: 30, width: 260, height: 260, borderRadius: 130, backgroundColor: color.rose }} />
          <Image source={require("../../assets/brand/partners.webp")} accessibilityIgnoresInvertColors
            style={{ height: 380, maxWidth: "96%", aspectRatio: 838 / 909, marginBottom: -2 }} resizeMode="contain" />
        </View>

        <View style={{ backgroundColor: color.wine, paddingTop: 22, paddingBottom: 36, paddingHorizontal: 28, gap: 6, alignItems: "center" }}>
          <Svg width="100%" height={ARCH} viewBox="0 0 100 20" preserveAspectRatio="none" style={{ position: "absolute", top: 1 - ARCH, left: 0, right: 0 }}>
            <Path d="M0 20 Q50 -6 100 20 Z" fill={color.wine} />
          </Svg>
          <Txt style={{ color: color.white, fontSize: 24, fontWeight: "700", textAlign: "center" }}>{t("becomePartner")}</Txt>
          <Txt style={{ color: "#f8d7df", fontSize: 14 }}>{t("moreWork")}</Txt>
          <Button title={t("getStarted")} kind="light" iconRight="arrow-forward" onPress={onJoin} style={{ alignSelf: "stretch", marginTop: 14 }} />
          <Pressable accessibilityRole="button" onPress={onLogin} style={{ paddingVertical: 12 }}>
            <Txt style={{ color: color.white, fontWeight: "600" }}>{t("alreadyPartner")}</Txt>
          </Pressable>
          {/* Play: the privacy policy must be reachable before signing in. */}
          <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(PRIVACY_URL)} hitSlop={8}
            style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 4 }}>
            <Icon name="lock-closed-outline" size={13} tint="#f8d7dfcc" />
            <Txt style={{ color: "#f8d7dfcc", fontSize: 12, textDecorationLine: "underline" }}>{t("privacy")}</Txt>
          </Pressable>
          <View style={{ height: 40 }} />
          <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 60 }}>
            <SkylineOnWine />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Height of the wine arch that rises over the foot of the partners photo. */
const ARCH = 56;

function SkylineOnWine() {
  return <View style={{ flex: 1, opacity: 0.35 }}><Skyline height={60} opacity={1} /></View>;
}

const normalise = (phone: string) => {
  const digits = phone.replace(/[^\d+]/g, "");
  return /^\d{10}$/.test(digits) ? `+91${digits}` : digits;
};

export function Login({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const { t } = useI18n();
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState<CodeSent | null>(null);
  const challenge = sent !== null;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reset = () => { setSent(null); setCode(""); };
  useBack(challenge ? reset : onBack);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try { await fn(); } catch (e) { setError(errorText(e, t)); } finally { setBusy(false); }
  };

  return (
    <Screen header={<Header logo onBack={challenge ? reset : onBack} right={<LangToggle />} />}>
      <View style={{ gap: 4 }}>
        <H1>{t("welcomeBack")}</H1>
        <Muted>{t("signInHint")}</Muted>
      </View>
      <Field label={t("phone")} icon="call-outline" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel"
        textContentType="telephoneNumber" editable={!challenge} />
      {challenge ? (
        <>
          <Muted>{t("codeSentTo")} {phone}</Muted>
          <Field label={t("code")} icon="keypad-outline" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, ""))} keyboardType="number-pad"
            autoComplete="sms-otp" textContentType="oneTimeCode" maxLength={6} autoFocus />
          {sent?.devCode ? <Notice tone="warn" text={`${t("devCode")}: ${sent.devCode}`} /> : null}
        </>
      ) : null}
      <Notice tone="error" text={error} />
      {!challenge ? (
        <Button title={t("sendCode")} iconRight="arrow-forward" busy={busy} disabled={phone.replace(/\D/g, "").length < 10}
          onPress={() => run(async () => {
            setSent(await sendPhoneCode(normalise(phone), "login"));
          })} />
      ) : (
        <>
          <Button title={t("verifyCode")} iconRight="arrow-forward" busy={busy} disabled={code.length < 4}
            onPress={() => run(async () => {
              if (!sent) return;
              await api.signIn(normalise(phone), await sent.verify(code));
              onDone();
            })} />
          <Button title={t("changeNumber")} kind="ghost" onPress={reset} />
        </>
      )}
    </Screen>
  );
}

/** The message to show for a failed step: sign-in problems in the partner's language, else the server's text. */
function errorText(e: unknown, t: ReturnType<typeof useI18n>["t"]) {
  if (e instanceof PhoneCodeError) return t(e.key);
  return e instanceof Error ? e.message : t("retry");
}

export { errorText, normalise };
