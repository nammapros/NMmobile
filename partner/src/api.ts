import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import RestoreCredentials from "../modules/restore-credentials";
import { setWalletEnabled } from "./config";
import type { RazorpayOrder, RazorpaySuccess } from "./razorpayTypes";
import { firebasePhone } from "./firebasePhone";

/** Backend: the NammaPros Django API. Set EXPO_PUBLIC_API_BASE_URL to point a dev build at a local server. */
export const API_BASE =
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  (Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined)?.apiBaseUrl ??
  "https://nammapros-api-production-177323361322.asia-southeast1.run.app";

export const PRIVACY_URL =
  (Constants.expoConfig?.extra as { privacyUrl?: string } | undefined)?.privacyUrl ?? "https://nammapros.com/privacy-policy";

export type Profile = {
  id: string; display_name: string; phone_e164: string; city: string; experience_years: number;
  verification_status: string; is_active: boolean; is_online: boolean; app_login_enabled?: boolean;
  skills: { id: string; code: string; is_verified: boolean }[];
  zones: { id: string; name: string; postal_code: string }[];
  documents: { id: string; kind: string; status: string }[];
  /** Why the team rejected the application (only while REJECTED). */
  review_note?: string;
  /** Areas the partner asked to work in; the team adds them to `zones` after checking. */
  requested_zone_ids?: string[];
  /** The partner's code to share with friends ("Invite partners"). */
  referral_code?: string;
};
export type Zone = { id: string; name: string; city: string; postal_code: string };
export type PartnerNotification = { id: string; event: string; booking_reference: string; created_at: string };
export type Referrals = { code: string; joined: number; verified: number };
export type DataRequest = { id: string; kind: "EXPORT" | "DELETE"; status: string; created_at: string };
/** What customers paid the partner directly, for a day, a month or a custom range (GET /technicians/earnings/report/). */
export type EarningsReport = {
  period: string; from: string; to: string; jobs: number;
  /** ALL = CASH + UPI collected at the visit; ONLINE = paid to NammaPros online for completed jobs (newer servers). */
  totals: { CASH: number; UPI: number; ALL: number; ONLINE?: number };
  rows: { id: string; date: string; booking_reference: string; service: string; job_id: string; amount_paise: number; method: string; kind: string }[];
};
export type Offer = {
  id: string; status: string; expires_at: string; booking_reference: string; service: string; package: string;
  start_at: string; end_at: string; zone: string; postal_code: string;
};
export type Quotation = {
  id: string; status: string; labour_paise: number; parts_paise: number; tax_paise: number; total_paise: number; valid_until: string;
  items: { description: string; quantity: number; unit_paise: number; total_paise: number }[];
};
export type Job = {
  id: string; status: string; booking_reference: string; service: string; package: string; start_at: string; end_at: string;
  zone: string; customer: { name: string; phone: string };
  address: { line_1: string; locality: string; city: string; postal_code: string; landmark: string; latitude?: number | null; longitude?: number | null };
  problem_description?: string;
  booking_status?: string; payment_status?: string; pricing_model?: string;
  inspection?: { reported_issue: string; diagnosis: string; work_recommended: string } | null;
  quotations?: Quotation[];
};
/** Job steps the server accepts at /technicians/jobs/<id>/<action>/. */
export type JobAction = "start" | "start-work";
export type CollectInfo = {
  service_due_paise: number; extra_work_due_paise: number; total_due_paise: number; payment_status: string;
  can_collect: boolean; upi_uri: string; upi_payee: string;
};
export type JoinOptions = {
  skills: string[]; zones: { id: string; name: string; city: string; postal_code: string }[];
  wallet?: { enabled: boolean; recharge_paise: number; lead_charge_paise: number; joining_fee_paise: number };
};
export type JoiningFee = {
  amount_paise: number; status: string; paid_at: string | null; settled: boolean; online_available: boolean;
  valid_until: string | null; membership_active: boolean; renewal_due: boolean; leads_this_year: number; leads_per_year: number | null;
  /** True once the team has verified the documents: only then can the fee be paid. */
  payable?: boolean;
};
export type Tokens = { access: string; refresh: string };
/**
 * Partner wallet (API: PARTNER_WALLET_ENABLED; app: expo.extra.walletEnabled). GET /technicians/wallet/,
 * POST /technicians/wallet/recharge/ → { payment_url } (Razorpay payment link) opened in the browser.
 */
export type WalletTx = {
  id: string; kind: "RECHARGE" | "JOINING_FEE" | "LEAD" | "REFUND" | "ADJUSTMENT" | string;
  amount_paise: number; balance_after_paise?: number; created_at: string; note?: string;
  /** The job a lead charge (or its refund) was for. */
  job?: { id: string; booking_reference: string; service: string } | null;
};
export type Wallet = {
  balance_paise: number; lead_charge_paise: number; low_balance_paise: number; recharge_paise?: number; transactions: WalletTx[];
};
/** A photo or PDF picked on the phone, sent as a multipart file. */
export type PickedFile = { uri: string; name: string; type: string };

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

// ---- token storage (Keychain / Keystore; browser storage only for the web preview) ----
const KEY = "nmpro.partner.tokens";
let tokens: Tokens | null = null;

async function readTokens(): Promise<Tokens | null> {
  try {
    const raw = Platform.OS === "web" ? globalThis.localStorage?.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    return null;
  }
}

async function writeTokens(next: Tokens | null) {
  tokens = next;
  try {
    if (Platform.OS === "web") {
      if (next) globalThis.localStorage?.setItem(KEY, JSON.stringify(next));
      else globalThis.localStorage?.removeItem(KEY);
    } else if (next) await SecureStore.setItemAsync(KEY, JSON.stringify(next));
    else await SecureStore.deleteItemAsync(KEY);
  } catch { /* the app keeps working for this session */ }
}

export async function loadSession(): Promise<boolean> {
  tokens = await readTokens();
  return Boolean(tokens?.access);
}

/** Called once when the saved session can no longer be refreshed, so the app can go back to sign-in. */
let sessionExpired: (() => void) | null = null;
export function onSessionExpired(fn: (() => void) | null) { sessionExpired = fn; }

/** The Expo push token registered for this sign-in, so sign-out can switch it off. */
let pushToken: string | null = null;
export function setPushToken(token: string | null) { pushToken = token; }

export async function signOut() {
  const refresh = tokens?.refresh;
  await forgetRestoreKey();
  if (pushToken) await raw("/api/devices/register/", "DELETE", { token: pushToken }).catch(() => undefined);
  pushToken = null;
  await writeTokens(null);
  if (refresh) await raw("/auth/logout/", "POST", { refresh }).catch(() => undefined);
  await firebasePhone?.signOut();
}

// ---- Android Restore Credentials: stay signed in when moving to a new phone ----
// After sign-in the app stores a restore key (a passkey-like key that Android backs up and moves to the partner's
// next phone). On a new phone with no saved session, the app signs in with it instead of asking for an SMS code.
// Android only (modules/restore-credentials); iOS, web and Expo Go skip all of this.
const restoreKeys = Platform.OS === "android" && RestoreCredentials?.isSupported() ? RestoreCredentials : null;
let creatingRestoreKey: Promise<void> | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
}

/** Gives this install a restore key once (Android keeps a marker that is never backed up). Best effort. */
export function ensureRestoreKey(): Promise<void> {
  if (!restoreKeys || !tokens?.access || restoreKeys.getMarker()) return Promise.resolve();
  creatingRestoreKey ??= (async () => {
    try {
      const options = await request<object>("/auth/restore/register/options/", "POST", {});
      const responseJson = await restoreKeys.create(JSON.stringify(options));
      const saved = await request<{ credential_id: string }>("/auth/restore/register/", "POST", { response: responseJson });
      restoreKeys.setMarker(saved.credential_id);
    } catch { /* no Play services, no screen lock, offline…: the next launch tries again */ }
  })().finally(() => { creatingRestoreKey = null; });
  return creatingRestoreKey;
}

/** First launch on a new phone (no saved session): signs in with the restore key Android carried over. */
export async function restoreSession(): Promise<boolean> {
  if (!restoreKeys) return false;
  try {
    const options = await request<object>("/auth/restore/options/", "POST", {});
    const assertion = await withTimeout(restoreKeys.get(JSON.stringify(options)), 15_000);
    if (!assertion) return false;
    const res = await raw("/auth/restore/sign-in/", "POST", { response: assertion }, false);
    // 401: the server no longer knows this key (signed out elsewhere, account deleted). Stop offering it.
    if (res.status === 401) { await restoreKeys.clear(); return false; }
    if (!res.ok) return false;  // 403: suspended or rejected; the partner sees why after a normal sign-in
    const result = (await res.json()) as Tokens & { credential_id: string };
    await writeTokens({ access: result.access, refresh: result.refresh });
    restoreKeys.setMarker(result.credential_id);
    return true;
  } catch {
    return false;
  }
}

/** Sign-out and account deletion: the server forgets this phone's key and Android deletes it. */
async function forgetRestoreKey() {
  if (!restoreKeys) return;
  const credentialId = restoreKeys.getMarker();
  if (credentialId && tokens?.access) {
    await raw("/auth/restore/revoke/", "POST", { credential_id: credentialId }).catch(() => undefined);
  }
  await restoreKeys.clear().catch(() => undefined);
}

/** How the partner proved the phone number: a Firebase ID token (app builds) or the server's own code. */
export type PhoneProof = { firebase_token: string } | { challenge_id: string; code: string };
export type CodeSent = { devCode: string; verify: (code: string) => Promise<PhoneProof> };

/** Sends the sign-in code by SMS. Firebase sends it in the Android/iOS builds; elsewhere the server does. */
export async function sendPhoneCode(phone: string, purpose: "login" | "join"): Promise<CodeSent> {
  if (firebasePhone) {
    const confirm = await firebasePhone.send(phone);
    return { devCode: "", verify: async (code) => ({ firebase_token: await confirm(code) }) };
  }
  const r = purpose === "login" ? await api.otpRequest(phone) : await api.joinOtp(phone);
  // A test code is shown only in development builds, never in a store build.
  return { devCode: __DEV__ ? r.development_code ?? "" : "", verify: async (code) => ({ challenge_id: r.challenge_id, code }) };
}

/** Refreshes a Firebase proof before use (ID tokens last an hour); the server code needs nothing. */
export async function freshProof(phone: string, proof: PhoneProof): Promise<PhoneProof> {
  if (!("firebase_token" in proof) || !firebasePhone) return proof;
  return { firebase_token: (await firebasePhone.freshToken(phone)) ?? proof.firebase_token };
}

function errorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return typeof payload === "string" ? payload : null;
  const p = payload as { error?: { message?: string; fields?: Record<string, string[] | string> }; detail?: string };
  const field = p.error?.fields ? Object.values(p.error.fields).flat()[0] : undefined;
  return (typeof field === "string" ? field : null) ?? p.error?.message ?? p.detail ?? null;
}

const OFFLINE = "No internet connection. Check your network and try again.";
const UPLOAD_FAILED = "The upload did not finish. Check your network (Wi-Fi is faster) and try again.";

async function raw(path: string, method: string, body?: unknown, auth = true): Promise<Response> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const headers: Record<string, string> = { "X-NMPRO-Client": "partner-app", Accept: "application/json" };
  if (body && !isForm) headers["Content-Type"] = "application/json";
  if (auth && tokens?.access) headers.Authorization = `Bearer ${tokens.access}`;
  try {
    // Most routes live under /api/v1; a few (device registration) sit directly under /api.
    const url = path.startsWith("/api/") ? `${API_BASE}${path}` : `${API_BASE}/api/v1${path}`;
    if (isForm && Platform.OS !== "web") return await sendForm(url, method, headers, body as FormData);
    return await fetch(url, {
      method, headers, credentials: "omit",
      ...(body ? { body: isForm ? (body as FormData) : JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError(isForm ? UPLOAD_FAILED : OFFLINE, 0);
  }
}

/**
 * Sends a form with photos through React Native's own networking (XMLHttpRequest). Expo SDK 58 replaces the
 * global fetch with expo/fetch, which cannot send React Native's { uri, name, type } file parts and fails
 * before anything leaves the phone. XMLHttpRequest is untouched and streams the file from disk.
 */
function sendForm(url: string, method: string, headers: Record<string, string>, body: FormData): Promise<Response> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.timeout = 90_000;
    xhr.onload = () => {
      const type = xhr.getResponseHeader("Content-Type") ?? "application/json";
      resolve(new Response(xhr.status === 204 ? null : xhr.responseText, { status: xhr.status, headers: { "Content-Type": type } }));
    };
    xhr.onerror = () => reject(new Error("network"));
    xhr.ontimeout = () => reject(new Error("timeout"));
    xhr.send(body);
  });
}

/** "offline" keeps the saved session (a network blip must not sign the partner out); "expired" clears it. */
type RefreshResult = "ok" | "expired" | "offline";
let refreshing: Promise<RefreshResult> | null = null;
async function refreshTokens(): Promise<RefreshResult> {
  if (!tokens?.refresh) return "expired";
  refreshing ??= (async (): Promise<RefreshResult> => {
    const res = await raw("/auth/refresh/", "POST", { refresh: tokens?.refresh }, false).catch(() => null);
    if (!res || res.status >= 500) return "offline";
    if (!res.ok) { await writeTokens(null); return "expired"; }
    const next = (await res.json()) as Tokens;
    await writeTokens({ access: next.access, refresh: next.refresh });
    return "ok";
  })().finally(() => { refreshing = null; });
  return refreshing;
}

export async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const hadSession = Boolean(tokens?.access);
  let res = await raw(path, method, body);
  // The API answers an expired access token (it lasts an hour) with 403 AUTHENTICATION_FAILED, not 401,
  // because its bearer check names no auth scheme. Both mean "renew the token and try again".
  let payload: unknown = undefined;
  if (res.status === 403 && hadSession) {
    payload = await res.json().catch(() => null);
    if ((payload as { error?: { code?: string } } | null)?.error?.code === "AUTHENTICATION_FAILED") payload = "renew";
  }
  if ((res.status === 401 || payload === "renew") && hadSession) {
    const refreshed = await refreshTokens();
    if (refreshed === "ok") { res = await raw(path, method, body); payload = undefined; }
    else if (refreshed === "expired") { sessionExpired?.(); throw new ApiError("Please sign in again.", 401); }
    else throw new ApiError(OFFLINE, 0);
  }
  if (!res.ok) {
    if (payload === undefined || payload === "renew") payload = await res.json().catch(() => null);
    throw new ApiError(errorMessage(payload) ?? "Something went wrong. Please try again.", res.status);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

async function form(fields: Record<string, string>, files: Record<string, PickedFile | null>) {
  const body = new FormData();
  Object.entries(fields).forEach(([k, v]) => body.append(k, v));
  for (const [k, f] of Object.entries(files)) {
    if (!f) continue;
    if (Platform.OS === "web") {
      // The browser preview needs a real Blob; phones send { uri, name, type } as the file part.
      const blob = await (await fetch(f.uri)).blob();
      body.append(k, blob, f.name);
    } else {
      body.append(k, f as unknown as Blob);
    }
  }
  return body;
}

export const api = {
  // Sign in (approved partners) and join (new partners)
  otpRequest: (phone_e164: string) =>
    request<{ challenge_id: string; development_code?: string }>("/auth/otp/request/", "POST", { phone_e164, app: "partner" }),
  otpVerify: async (phone_e164: string, challenge_id: string, code: string) => {
    const result = await request<Tokens & { id: number }>("/auth/otp/verify/", "POST", { phone_e164, challenge_id, code, app: "partner" });
    await writeTokens({ access: result.access, refresh: result.refresh });
  },
  signIn: async (phone_e164: string, proof: PhoneProof) => {
    if ("firebase_token" in proof) {
      const result = await request<Tokens & { id: number }>("/auth/firebase/partner/", "POST", { id_token: proof.firebase_token });
      await writeTokens({ access: result.access, refresh: result.refresh });
    } else {
      await api.otpVerify(phone_e164, proof.challenge_id, proof.code);
    }
  },
  joinOptions: async () => {
    const options = await request<JoinOptions>("/technicians/join-options/");
    if (options.wallet) setWalletEnabled(options.wallet.enabled);
    return options;
  },
  joinOtp: (phone: string) => request<{ challenge_id: string; development_code?: string }>("/technicians/join-otp/", "POST", { phone }),
  joinRequest: async (fields: Record<string, string>, files: Record<string, PickedFile | null>) => {
    const result = await request<Tokens & { status: string; joining_fee: JoiningFee }>("/technicians/join-requests/", "POST", await form(fields, files));
    if (result.access) await writeTokens({ access: result.access, refresh: result.refresh });
    return result;
  },
  joiningFee: () => request<JoiningFee>("/technicians/joining-fee/"),
  /** Razorpay payment link for the joining fee (server refuses until the documents are verified). */
  joiningFeeLink: () => request<{ payment_url: string; amount_paise: number }>("/technicians/joining-fee/link/", "POST", {}),
  /** After the documents are uploaded: sends the application for review (409 = already sent, which is fine). */
  submitApplication: () => request<Profile>("/technicians/submit/", "POST", {}).catch((e) => {
    if (e instanceof ApiError && e.status === 409) return null;
    throw e;
  }),
  /** Extra documents after joining (kinds the server knows: ADDRESS, CERTIFICATION, …). */
  uploadDocument: async (kind: string, file: PickedFile) =>
    request<{ id: string }>("/technicians/documents/", "POST", await form({ kind }, { file })),

  /** Before/after photo for an active job (the server takes them while inspecting or working). */
  uploadJobPhoto: async (jobId: string, kind: "BEFORE" | "AFTER", file: PickedFile) =>
    request<{ id: string }>("/technicians/documents/", "POST", await form({ kind, job_id: jobId }, { file })),
  earnings: (params: Record<string, string>) =>
    request<EarningsReport>(`/technicians/earnings/report/?${new URLSearchParams(params).toString()}`),

  // Wallet (planned, see Wallet type)
  wallet: async () => {
    try {
      const w = await request<Wallet>("/technicians/wallet/");
      setWalletEnabled(true);
      return w;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setWalletEnabled(false);
      throw e;
    }
  },
  /** In-app checkout: a Razorpay order for one recharge, then the server checks the payment and credits it. */
  rechargeOrder: () => request<RazorpayOrder>("/technicians/wallet/recharge/order/", "POST", {}),
  verifyRecharge: (result: RazorpaySuccess) => request<Wallet>("/technicians/wallet/recharge/verify/", "POST", result),
  /** In-app checkout for the joining fee (while the wallet is off). */
  joiningFeeOrder: () => request<RazorpayOrder>("/technicians/joining-fee/order/", "POST", {}),
  verifyJoiningFee: (result: RazorpaySuccess) => request<JoiningFee>("/technicians/joining-fee/verify/", "POST", result),
  rechargeWallet: () => request<{ id: string; amount_paise: number; payment_url: string }>("/technicians/wallet/recharge/", "POST", {}),

  // Signed in
  me: () => request<Profile>("/technicians/me/"),
  setOnline: (is_online: boolean) => request<Profile>("/technicians/me/", "PATCH", { is_online }),
  offers: () => request<{ offers: Offer[] }>("/technicians/job-offers/"),
  offerAction: (id: string, action: "accept" | "decline") =>
    request<{ assignment_id?: string; status: string }>(`/technicians/job-offers/${id}/${action}/`, "POST"),
  jobs: () => request<{ jobs: Job[] }>("/technicians/jobs/"),
  job: (id: string) => request<Job>(`/technicians/jobs/${id}/`),

  // Job flow after accepting: travel → inspect → quote (or fixed price) → start with the customer's OTP → complete → collect
  jobAction: (id: string, action: JobAction, otp?: string) =>
    request<{ id: string; status: string }>(`/technicians/jobs/${id}/${action}/`, "POST", otp ? { otp } : {}),
  inspect: (id: string, body: { reported_issue: string; diagnosis: string; work_recommended: string; parts_required?: string; notes?: string }) =>
    request<{ id: string }>(`/technicians/jobs/${id}/inspect/`, "POST", body),
  quote: (id: string, body: { labour_paise: number; items: { description: string; quantity: number; unit_paise: number }[]; valid_until: string }) =>
    request<Quotation>(`/technicians/jobs/${id}/quotation/`, "POST", body),
  complete: (id: string, body: { checklist: string[]; parts_used?: string; work_notes: string }) =>
    request<{ id: string; status: string }>(`/technicians/jobs/${id}/complete/`, "POST", body),
  collectInfo: (id: string) => request<CollectInfo>(`/technicians/jobs/${id}/collect/`),
  collect: (id: string, body: { method: "CASH" | "UPI"; amount_paise: number; upi_reference?: string }) =>
    request<{ collected_paise: number; payment_status: string }>(`/technicians/jobs/${id}/collect/`, "POST", body),

  // Push notifications and account
  registerDevice: (token: string, platform: "ANDROID" | "IOS") =>
    request<{ id: string }>("/api/devices/register/", "POST", { token, platform }),
  requestDeletion: (reason = "") => request<{ id: string; status: string }>("/account/data-requests/", "POST", { reason }),
  dataRequests: () => request<{ results: DataRequest[]; deletion_days: number }>("/account/data-requests/"),

  // Profile pages
  /** All service areas (every city); the partner picks areas in their own city. */
  zones: () => request<{ zones: Zone[] }>("/technicians/zones/"),
  /** Ask to work in these areas (the full list the partner wants); the team approves them. */
  requestAreas: (requested_zone_ids: string[]) => request<Profile>("/technicians/me/", "PATCH", { requested_zone_ids }),
  /** Ask to add a service; it is "in review" until the team verifies it (no jobs for it before then). */
  requestService: (code: string) => request<Profile>("/technicians/me/skills/", "POST", { code }),
  /** Withdraw a service request that is still in review. */
  withdrawService: (code: string) => request<Profile>(`/technicians/me/skills/${encodeURIComponent(code)}/`, "DELETE"),
  notifications: () => request<{ notifications: PartnerNotification[] }>("/technicians/notifications/"),
  referrals: () => request<Referrals>("/technicians/referrals/"),
};
