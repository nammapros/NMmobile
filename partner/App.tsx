import { Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, useFonts } from "@expo-google-fonts/poppins";
import * as SecureStore from "expo-secure-store";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { registerForPush, setupNotifications } from "./src/alerts";
import { api, ApiError, ensureRestoreKey, loadSession, onSessionExpired, restoreSession, signOut, type JoiningFee,
  type Profile } from "./src/api";
import { I18nProvider } from "./src/i18n";
import { OfflineBanner } from "./src/offlineBanner";
import { Login, Welcome } from "./src/screens/Auth";
import { Home } from "./src/screens/Home";
import { JobDetail } from "./src/screens/JobDetail";
import { Join, Registered } from "./src/screens/Join";
import { Activated, ActivationScreen, FeeScreen, LockedScreen, ResubmitScreen, ReviewScreen } from "./src/screens/Status";
import { AnimatedSplash } from "./src/screens/Splash";
import { Wallet } from "./src/screens/Wallet";

/**
 * NMPRO Partner — the NammaPros technician app. Backend: the NammaPros Django API (bearer tokens).
 * Screens follow the account state: signed out → welcome/login/join; fee unpaid → fee (step 3);
 * waiting for approval → review (step 4); approved → jobs.
 */
type Route =
  | { name: "loading" }
  | { name: "welcome"; expired?: boolean } | { name: "login" } | { name: "join" }
  | { name: "review" }
  | { name: "fee"; fee: JoiningFee }
  | { name: "activation" }
  | { name: "locked"; note: string }
  | { name: "rejected"; profile: Profile }
  | { name: "registered" }
  | { name: "activated"; profile: Profile }
  | { name: "home"; profile: Profile }
  | { name: "job"; profile: Profile; id: string }
  | { name: "wallet"; profile: Profile };

/** "Profile Activated!" shows once per partner on this phone. */
const activatedKey = (id: string) => `nmpro.partner.activated.${id.replace(/[^\w.-]/g, "")}`;
async function seenActivation(id: string) {
  try {
    if (Platform.OS === "web") return globalThis.localStorage?.getItem(activatedKey(id)) === "1";
    return (await SecureStore.getItemAsync(activatedKey(id))) === "1";
  } catch { return true; }
}
async function markActivationSeen(id: string) {
  try {
    if (Platform.OS === "web") globalThis.localStorage?.setItem(activatedKey(id), "1");
    else await SecureStore.setItemAsync(activatedKey(id), "1");
  } catch { /* shows again next time */ }
}

function Root() {
  const [route, setRoute] = useState<Route>({ name: "loading" });
  const [introDone, setIntroDone] = useState(false);
  const [busy, setBusy] = useState(false);

  /** Work out where a signed-in partner belongs. */
  const resolve = useCallback(async () => {
    setBusy(true);
    try {
      await api.jobs();  // opens only for approved partners with app access
      const profile = await api.me();
      setRoute(await seenActivation(profile.id) ? { name: "home", profile } : { name: "activated", profile });
      registerForPush().catch(() => undefined);  // job offers reach the phone with the app closed
      void ensureRestoreKey();  // Android: stays signed in after moving to a new phone
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setRoute({ name: "welcome" });
      } else if (e instanceof ApiError && e.status === 403) {
        // Onboarding: under verification → pay (only once verified) → wait for the admin to activate.
        const [fee, me] = await Promise.all([api.joiningFee().catch(() => null), api.me().catch(() => null)]);
        const status = me?.verification_status ?? "";
        if (["REGISTERED", "PENDING_DOCUMENTS", "UNDER_REVIEW"].includes(status)) setRoute({ name: "review" });
        else if (status === "REJECTED" && me) setRoute({ name: "rejected", profile: me });
        else if (status === "VERIFIED" && me?.is_active && fee && !fee.settled) setRoute({ name: "fee", fee });
        else if (status === "VERIFIED" && me?.is_active && fee?.settled && !me.app_login_enabled) setRoute({ name: "activation" });
        else setRoute({ name: "locked", note: e.message });
        if (status && status !== "REJECTED" && status !== "SUSPENDED") void ensureRestoreKey();
        registerForPush().catch(() => undefined);  // "documents verified" / "account active" notifications
      } else {
        setRoute({ name: "locked", note: e instanceof Error ? e.message : "Please try again." });
      }
    } finally {
      setBusy(false);
    }
  }, []);

  // A session that can no longer be refreshed sends the partner back to sign in, from any screen.
  useEffect(() => {
    onSessionExpired(() => setRoute({ name: "welcome", expired: true }));
    return () => onSessionExpired(null);
  }, []);

  useEffect(() => {
    setupNotifications().catch(() => undefined);
    api.joinOptions().catch(() => undefined);  // learns whether the server has the wallet on
    let active = true;
    // No saved session on this phone: on Android, try the restore key carried over from the partner's old phone.
    loadSession().then(async (signedIn) => signedIn || await restoreSession()).then((signedIn) => {
      if (!active) return;
      if (signedIn) void resolve();
      else setRoute({ name: "welcome" });
    });
    return () => { active = false; };
  }, [resolve]);

  const doSignOut = async () => {
    await signOut();
    setRoute({ name: "welcome" });
  };

  // The animated intro plays once at launch and stays until the first screen is ready.
  if (!introDone || route.name === "loading") return <AnimatedSplash onDone={() => setIntroDone(true)} />;
  switch (route.name) {
    case "welcome": return <Welcome expired={route.expired} onLogin={() => setRoute({ name: "login" })} onJoin={() => setRoute({ name: "join" })} />;
    case "login": return <Login onDone={() => void resolve()} onBack={() => setRoute({ name: "welcome" })} />;
    case "join": return <Join onSubmitted={() => setRoute({ name: "registered" })} onBack={() => setRoute({ name: "welcome" })} />;
    case "registered": return <Registered onContinue={() => void resolve()} />;
    case "activated": return <Activated onStart={() => { void markActivationSeen(route.profile.id); setRoute({ name: "home", profile: route.profile }); }} />;
    case "wallet": return <Wallet onBack={() => setRoute({ name: "home", profile: route.profile })} />;
    case "review": return <ReviewScreen busy={busy} onRefresh={() => void resolve()} onSignOut={() => void doSignOut()} />;
    case "fee": return <FeeScreen fee={route.fee} busy={busy} onRefresh={() => void resolve()} onSignOut={() => void doSignOut()} />;
    case "activation": return <ActivationScreen busy={busy} onRefresh={() => void resolve()} onSignOut={() => void doSignOut()} />;
    case "rejected": return <ResubmitScreen profile={route.profile} busy={busy} onRefresh={() => void resolve()} onSignOut={() => void doSignOut()} />;
    case "locked": return <LockedScreen note={route.note} busy={busy} onRefresh={() => void resolve()} onSignOut={() => void doSignOut()} />;
    case "home": return <Home profile={route.profile} onOpenJob={(id) => setRoute({ name: "job", profile: route.profile, id })}
      onOpenWallet={() => setRoute({ name: "wallet", profile: route.profile })} onSignOut={() => void doSignOut()} />;
    case "job": return <JobDetail id={route.id} onBack={() => setRoute({ name: "home", profile: route.profile })} />;
  }
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold });
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <StatusBar style="dark" />
        <Root />
        <OfflineBanner />
      </I18nProvider>
    </SafeAreaProvider>
  );
}
