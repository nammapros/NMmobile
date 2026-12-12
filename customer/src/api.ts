import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { IS_DEV_BUILD } from "./config";
import type {
  Address,
  LocationSuggestion,
  ResolvedLocation,
  ServiceReviewPage,
  Booking,
  CancellationTerms,
  CatalogResponse,
  CustomerProfile,
  Hold,
  PublicOffer,
  Quote,
  Service,
  Slot,
  UserProfile,
} from "./types";

export const CLOUD_RUN_URL_1 = "https://nammapros-api-production-177323361322.asia-southeast1.run.app";
export const CLOUD_RUN_URL_2 = "https://nammapros-api-production-xlexcj72qa-as.a.run.app";

export const DEFAULT_API_BASE =
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  (Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined)?.apiBaseUrl ||
  CLOUD_RUN_URL_1;

const API_BASE_STORAGE_KEY = "nmpro.customer.api_base";
const TOKENS_STORAGE_KEY = "nmpro.customer.tokens";
const PROFILE_STORAGE_KEY = "nmpro.customer.profile";
/** Removed feature; key is still cleared on startup so old installs don't keep fake data. */
const LEGACY_DEMO_BOOKINGS_KEY = "nmpro.customer.demo_bookings";

export interface Tokens {
  access: string;
  refresh: string;
}

let currentApiBase = DEFAULT_API_BASE;
let currentTokens: Tokens | null = null;
let currentProfile: UserProfile | null = null;

// ---------------------------------------------------------------------------
// Session-expiry notification (so the UI can sign the user out)
// ---------------------------------------------------------------------------
type SessionListener = () => void;
const sessionExpiredListeners = new Set<SessionListener>();

export function onSessionExpired(listener: SessionListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

// ---------------------------------------------------------------------------
// Cross-platform secure storage
// ---------------------------------------------------------------------------
async function getStoredItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS === "web") {
      return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function setStoredItem(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Storage failures only cost persistence across restarts; the in-memory session still works.
  }
}

async function removeStoredItem(key: string): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") localStorage.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Nothing to remove.
  }
}

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * The customer has to sign in again (login expired or never signed in). The app
 * opens the sign-in sheet instead of showing these as error messages.
 */
export function isSignInRequired(err: unknown): boolean {
  return err instanceof ApiError && (err.code === "SESSION_EXPIRED" || err.code === "NOT_AUTHENTICATED");
}

export async function initApiConfig(): Promise<string> {
  // A custom backend URL can only be set from the developer menu in dev builds.
  // Release builds always talk to the production API, even if an old value is stored.
  const savedBase = IS_DEV_BUILD ? await getStoredItem(API_BASE_STORAGE_KEY) : null;
  if (!IS_DEV_BUILD) await removeStoredItem(API_BASE_STORAGE_KEY);
  currentApiBase =
    savedBase && savedBase.startsWith("https://") ? savedBase : DEFAULT_API_BASE;

  await removeStoredItem(LEGACY_DEMO_BOOKINGS_KEY);

  const rawTokens = await getStoredItem(TOKENS_STORAGE_KEY);
  currentTokens = null;
  if (rawTokens) {
    try {
      const parsed = JSON.parse(rawTokens) as Tokens;
      // Older builds could store locally-invented tokens; never send those to the API.
      if (parsed?.access && !parsed.access.startsWith("cust_fb_")) currentTokens = parsed;
    } catch {
      currentTokens = null;
    }
  }

  const rawProfile = await getStoredItem(PROFILE_STORAGE_KEY);
  currentProfile = null;
  if (rawProfile && currentTokens) {
    try {
      currentProfile = JSON.parse(rawProfile);
    } catch {
      currentProfile = null;
    }
  }
  if (!currentTokens) {
    await removeStoredItem(TOKENS_STORAGE_KEY);
    await removeStoredItem(PROFILE_STORAGE_KEY);
  }

  return currentApiBase;
}

export function getApiBaseUrl(): string {
  return currentApiBase;
}

/** Dev builds only. No-op in release builds. */
export async function setApiBaseUrl(newUrl: string): Promise<void> {
  if (!IS_DEV_BUILD) return;
  currentApiBase = newUrl.replace(/\/+$/, "");
  await setStoredItem(API_BASE_STORAGE_KEY, currentApiBase);
}

export function getCurrentTokens(): Tokens | null {
  return currentTokens;
}

export function getCurrentProfile(): UserProfile | null {
  return currentProfile;
}

export function isSignedIn(): boolean {
  return Boolean(currentTokens?.access);
}

export async function saveSession(tokens: Tokens, profile: UserProfile): Promise<void> {
  currentTokens = tokens;
  currentProfile = profile;
  await setStoredItem(TOKENS_STORAGE_KEY, JSON.stringify(tokens));
  await setStoredItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
}

/** Updates the stored profile (name / email) without touching the tokens. */
export async function updateStoredProfile(profile: UserProfile): Promise<void> {
  currentProfile = profile;
  await setStoredItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
}

export async function clearSession(): Promise<void> {
  currentTokens = null;
  currentProfile = null;
  await removeStoredItem(TOKENS_STORAGE_KEY);
  await removeStoredItem(PROFILE_STORAGE_KEY);
}

// ---------------------------------------------------------------------------
// CSRF
//
// Only `/auth/firebase/` is CSRF-protected on the backend (it creates a Django
// session as well as issuing bearer tokens). Every other call authenticates with
// the bearer token, which DRF does not CSRF-check. For the protected call we:
//   1. GET /auth/csrf/ with cookies enabled, so the native cookie jar keeps `csrftoken`;
//   2. send the token from the JSON body as X-CSRFToken, plus the cookie explicitly
//      when the platform exposes Set-Cookie (it is ignored when the jar already has it);
//   3. send Referer = API origin, which Django requires for HTTPS CSRF checks.
// ---------------------------------------------------------------------------
const CSRF_PATHS = new Set(["/auth/firebase/"]);

async function fetchCsrf(): Promise<{ token: string; cookie: string }> {
  try {
    const res = await fetch(`${currentApiBase}/api/v1/auth/csrf/`, {
      headers: { Referer: `${currentApiBase}/`, "X-NMPRO-Client": "customer-app" },
      credentials: "include",
    });
    const data = (await res.json()) as { csrf_token?: string };
    const cookie = /csrftoken=([^;]+)/.exec(res.headers.get("set-cookie") || "")?.[1] || "";
    return { token: data?.csrf_token || cookie, cookie };
  } catch {
    return { token: "", cookie: "" };
  }
}

function isCsrfFailure(status: number, errorData: any): boolean {
  if (status !== 403) return false;
  return JSON.stringify(errorData ?? "").toLowerCase().includes("csrf");
}

interface RequestOptions {
  retriedAuth?: boolean;
  retriedCsrf?: boolean;
}

async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
  customHeaders?: Record<string, string>,
  opts: RequestOptions = {}
): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-NMPRO-Client": "customer-app",
    Referer: currentApiBase,
    ...customHeaders,
  };

  const needsCsrf = method !== "GET" && CSRF_PATHS.has(path);
  if (needsCsrf) {
    const { token, cookie } = await fetchCsrf();
    if (token) headers["X-CSRFToken"] = token;
    if (cookie) headers.Cookie = `csrftoken=${cookie}`;
    headers.Referer = `${currentApiBase}/`;
  }

  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  if (body && !isForm) headers["Content-Type"] = "application/json";
  if (currentTokens?.access) headers.Authorization = `Bearer ${currentTokens.access}`;

  let response: Response;
  try {
    response = await fetch(`${currentApiBase}/api/v1${path}`, {
      method,
      headers,
      credentials: needsCsrf ? "include" : "omit",
      signal: controller.signal,
      body: body ? (isForm ? (body as FormData) : JSON.stringify(body)) : undefined,
    });
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err?.name === "AbortError") {
      throw new ApiError("Request timed out. Please check your connection.", 0, "TIMEOUT");
    }
    throw new ApiError("No internet connection. Please check your network.", 0, "NETWORK_ERROR");
  }
  clearTimeout(timeoutId);

  // The API reports an expired access token as 403 AUTHENTICATION_FAILED rather than 401; both mean "renew it".
  let errorData: any;
  let authExpired = response.status === 401;
  if (response.status === 403) {
    errorData = await response.json().catch(() => null);
    authExpired = errorData?.error?.code === "AUTHENTICATION_FAILED";
  }

  if (authExpired && currentTokens?.refresh && !opts.retriedAuth) {
    const outcome = await tryRefreshToken();
    if (outcome === "unreachable") {
      // The login is still valid; we just couldn't renew it. Keep the customer signed in.
      throw new ApiError(
        "Couldn't reach NammaPros. Please check your connection and try again.",
        0,
        "NETWORK_ERROR"
      );
    }
    if (outcome === "renewed") {
      return request<T>(path, method, body, customHeaders, { ...opts, retriedAuth: true });
    }
    await expireSession();
    throw new ApiError("Your session has expired. Please sign in again.", 401, "SESSION_EXPIRED");
  }

  // Still refused after a fresh login, or signed in without a refresh token: sign in again
  // (the app opens the sign-in sheet; the server's message is never shown).
  if (authExpired && currentTokens) {
    await expireSession();
    throw new ApiError("Your session has expired. Please sign in again.", 401, "SESSION_EXPIRED");
  }

  if (!response.ok) {
    if (errorData === undefined) errorData = await response.json().catch(() => null);
    if (isCsrfFailure(response.status, errorData) && !opts.retriedCsrf) {
      return request<T>(path, method, body, customHeaders, { ...opts, retriedCsrf: true });
    }
    const message =
      errorData?.error?.message ??
      errorData?.detail ??
      (typeof errorData === "string" ? errorData : `Request failed with status ${response.status}`);
    const code = errorData?.error?.code ?? "API_ERROR";
    throw new ApiError(message, response.status, code);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** "rejected" means the server refused the refresh token; only that signs the customer out. */
type RefreshOutcome = "renewed" | "rejected" | "unreachable";

const REFRESH_TIMEOUT_MS = 15000;

let refreshInFlight: Promise<RefreshOutcome> | null = null;

/** Single-flight: the backend revokes a refresh token once used, so parallel refreshes must share one call. */
function tryRefreshToken(): Promise<RefreshOutcome> {
  if (!refreshInFlight) {
    refreshInFlight = doRefreshToken().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function doRefreshToken(): Promise<RefreshOutcome> {
  if (!currentTokens?.refresh) return "rejected";
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);
  try {
    const res = await fetch(`${currentApiBase}/api/v1/auth/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-NMPRO-Client": "customer-app" },
      credentials: "omit",
      signal: controller.signal,
      body: JSON.stringify({ refresh: currentTokens.refresh }),
    });
    // 401: expired, revoked or inactive account. 400: malformed token.
    if (res.status === 401 || res.status === 400) return "rejected";
    // Anything else (5xx, rate limit, gateway error) says nothing about the login itself.
    if (!res.ok) return "unreachable";
    const data = await res.json();
    if (!data.access) return "unreachable";
    currentTokens = { access: data.access, refresh: data.refresh || currentTokens.refresh };
    await setStoredItem(TOKENS_STORAGE_KEY, JSON.stringify(currentTokens));
    return "renewed";
  } catch {
    return "unreachable";
  } finally {
    clearTimeout(timeoutId);
  }
}

async function expireSession(): Promise<void> {
  await clearSession();
  sessionExpiredListeners.forEach((listener) => listener());
}

function requireAuth(): void {
  if (!currentTokens?.access) {
    throw new ApiError("Please sign in to continue.", 401, "NOT_AUTHENTICATED");
  }
}

// ---------------------------------------------------------------------------
// API methods. Every method either returns real server data or throws.
// ---------------------------------------------------------------------------

let cachedCatalog: CatalogResponse | null = null;
let catalogCacheTimestamp = 0;
const CATALOG_CACHE_TTL = 3 * 60 * 1000;

const serviceDetailCache = new Map<string, { data: Service; timestamp: number }>();
const SERVICE_CACHE_TTL = 5 * 60 * 1000;

export const api = {
  /** Dev builds only: checks a backend URL is reachable. */
  ping: async (url?: string): Promise<{ success: boolean; latencyMs: number }> => {
    const target = url || currentApiBase;
    const start = Date.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(`${target}/api/v1/catalog/`, { signal: controller.signal });
      clearTimeout(timeoutId);
      return { success: res.ok, latencyMs: Date.now() - start };
    } catch {
      return { success: false, latencyMs: Date.now() - start };
    }
  },

  firebaseAuth: async (
    idToken: string
  ): Promise<{ id: number; phone_e164: string; role: string; access: string; refresh: string }> => {
    return request("/auth/firebase/", "POST", { id_token: idToken });
  },

  catalog: async (forceRefresh = false): Promise<CatalogResponse> => {
    if (!forceRefresh && cachedCatalog && Date.now() - catalogCacheTimestamp < CATALOG_CACHE_TTL) {
      return cachedCatalog;
    }
    const data = await request<CatalogResponse>("/catalog/");
    cachedCatalog = data;
    catalogCacheTimestamp = Date.now();
    return data;
  },

  serviceDetail: async (slug: string, pincode?: string, forceRefresh = false): Promise<Service> => {
    const cacheKey = `${slug}:${pincode || ""}`;
    const cached = serviceDetailCache.get(cacheKey);
    if (!forceRefresh && cached && Date.now() - cached.timestamp < SERVICE_CACHE_TTL) {
      return cached.data;
    }
    const q = pincode ? `?pincode=${encodeURIComponent(pincode)}` : "";
    const data = await request<Service>(`/services/${encodeURIComponent(slug)}/${q}`);
    serviceDetailCache.set(cacheKey, { data, timestamp: Date.now() });
    return data;
  },

  /** Newest customer reviews for a service (public; id or slug). */
  serviceReviews: async (serviceIdOrSlug: string, pageSize = 10): Promise<ServiceReviewPage> =>
    request<ServiceReviewPage>(
      `/services/${encodeURIComponent(serviceIdOrSlug)}/reviews/?page=1&page_size=${pageSize}`
    ),

  publicSlots: async (params: {
    package_id?: string;
    service_id?: string;
    postal_code?: string;
    city?: string;
  }): Promise<{ slots: Slot[] }> => {
    const q = new URLSearchParams();
    if (params.package_id) q.set("package_id", params.package_id);
    if (params.service_id) q.set("service_id", params.service_id);
    if (params.postal_code) q.set("postal_code", params.postal_code);
    if (params.city) q.set("city", params.city);
    return request<{ slots: Slot[] }>(`/slots/?${q.toString()}`);
  },

  serviceability: async (package_id: string, address_id: string): Promise<{ supported: boolean; reason: string | null }> => {
    requireAuth();
    return request("/serviceability/check/", "POST", { package_id, address_id });
  },

  /** Live slots for a saved address (authenticated, address-accurate). */
  availableSlots: async (package_id: string, address_id: string, days = 14): Promise<{ slots: Slot[] }> => {
    requireAuth();
    const start = new Date();
    const end = new Date(start.getTime() + days * 86400000);
    const q = new URLSearchParams({
      package_id,
      address_id,
      start: start.toISOString(),
      end: end.toISOString(),
    });
    return request<{ slots: Slot[] }>(`/availability/slots/?${q.toString()}`);
  },

  releaseHold: async (hold_id: string): Promise<void> => {
    requireAuth();
    return request<void>(`/checkout/holds/${encodeURIComponent(hold_id)}/`, "DELETE");
  },

  createHold: async (package_id: string, address_id: string, slot_id: string): Promise<Hold> => {
    requireAuth();
    return request<Hold>("/checkout/holds/", "POST", { package_id, address_id, slot_id });
  },

  quote: async (
    hold_id: string,
    items?: { package_id: string; quantity: number }[],
    coupon_code?: string
  ): Promise<Quote> => {
    requireAuth();
    return request<Quote>("/checkout/quote/", "POST", {
      hold_id,
      ...(items && items.length > 0 ? { items } : {}),
      ...(coupon_code ? { coupon_code } : {}),
    });
  },

  confirmBooking: async (params: {
    hold_id: string;
    quote_id: string;
    accepted_total_paise: number;
    problem_description?: string;
    key: string;
  }): Promise<Booking> => {
    requireAuth();
    return request<Booking>(
      "/bookings/",
      "POST",
      {
        hold_id: params.hold_id,
        quote_id: params.quote_id,
        accepted_total_paise: params.accepted_total_paise,
        terms_accepted: true,
        problem_description: params.problem_description || "",
      },
      { "Idempotency-Key": params.key }
    );
  },

  /** Creates a Razorpay order for a booking that is AWAITING_PAYMENT. */
  paymentOrder: async (
    bookingId: string
  ): Promise<{ order_id: string; key_id: string; amount_paise: number; currency: string; expires_at: string }> => {
    requireAuth();
    return request(`/bookings/${encodeURIComponent(bookingId)}/payment-order/`, "POST", {}, {
      "Idempotency-Key": `order-${bookingId}`,
    });
  },

  /** Server-side signature verification of a Razorpay payment. */
  verifyPayment: async (
    bookingId: string,
    payment: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
  ): Promise<{ booking_id: string; status: string; payment_status: string }> => {
    requireAuth();
    return request(`/bookings/${encodeURIComponent(bookingId)}/payment-verify/`, "POST", payment);
  },

  bookings: async (page = 1): Promise<{ count: number; results: Booking[] }> => {
    requireAuth();
    return request<{ count: number; results: Booking[] }>(`/bookings/?page=${page}`);
  },

  booking: async (id: string): Promise<Booking> => {
    requireAuth();
    return request<Booking>(`/bookings/${encodeURIComponent(id)}/`);
  },

  /** `acceptedFeePaise` is the charge shown to the customer; the server refuses to apply a higher one. */
  cancelBooking: async (
    id: string,
    expected_version = 1,
    acceptedFeePaise?: number
  ): Promise<{ status: string; version: number; message?: string; refund_paise?: number; fee_paise?: number }> => {
    requireAuth();
    return request(`/bookings/${encodeURIComponent(id)}/cancel/`, "POST", {
      expected_version,
      ...(acceptedFeePaise != null ? { accepted_fee_paise: acceptedFeePaise } : {}),
    });
  },

  /** Current cancellation & refund terms (public). */
  cancellationPolicy: async (): Promise<CancellationTerms> =>
    request<CancellationTerms>("/policies/cancellation/"),

  technicianLocation: async (bookingId: string) => {
    requireAuth();
    return request<{
      sharing: boolean;
      status: string | null;
      latitude?: number;
      longitude?: number;
      destination?: { latitude: number; longitude: number };
    }>(`/bookings/${encodeURIComponent(bookingId)}/technician-location/`);
  },

  offers: async (): Promise<{ offers: PublicOffer[] }> => {
    return request<{ offers: PublicOffer[] }>("/offers/");
  },

  addresses: async (): Promise<{ addresses: Address[] }> => {
    requireAuth();
    return request<{ addresses: Address[] }>("/customers/addresses/");
  },

  createAddress: async (address: Omit<Address, "id">): Promise<Address> => {
    requireAuth();
    return request<Address>("/customers/addresses/", "POST", address);
  },

  /** Partial update of a saved address; the backend rebuilds line_1 from house + street. */
  updateAddress: async (id: string, changes: Partial<Omit<Address, "id" | "line_1">>): Promise<Address> => {
    requireAuth();
    return request<Address>(`/customers/addresses/${encodeURIComponent(id)}/`, "PATCH", changes);
  },

  // ---- Customer profile ----

  me: async (): Promise<CustomerProfile> => {
    requireAuth();
    return request<CustomerProfile>("/auth/me/");
  },

  updateMe: async (changes: { full_name?: string; email?: string }): Promise<CustomerProfile> => {
    requireAuth();
    return request<CustomerProfile>("/auth/me/", "PATCH", changes);
  },

  // ---- Location search (Google Maps, proxied by the backend; no key in the app) ----

  locationAutocomplete: async (
    input: string,
    opts: { lat?: number; lng?: number; city?: string } = {}
  ): Promise<{ suggestions: LocationSuggestion[] }> => {
    const q = new URLSearchParams({ input });
    if (opts.lat != null) q.set("lat", String(opts.lat));
    if (opts.lng != null) q.set("lng", String(opts.lng));
    if (opts.city) q.set("city", opts.city);
    return request(`/location/autocomplete/?${q.toString()}`);
  },

  locationGeocode: async (placeId: string): Promise<ResolvedLocation> =>
    request(`/location/geocode/?place_id=${encodeURIComponent(placeId)}`),

  locationReverseGeocode: async (lat: number, lng: number): Promise<ResolvedLocation> =>
    request(`/location/reverse-geocode/?lat=${lat}&lng=${lng}`),

  serviceAreaCheck: async (params: { postal_code?: string; city?: string; locality?: string }): Promise<{
    supported: boolean;
    is_supported?: boolean;
    service_area: { id: string; name: string; city: string; postal_code: string } | null;
  }> => {
    const q = new URLSearchParams();
    if (params.postal_code) q.set("postal_code", params.postal_code);
    if (params.city) q.set("city", params.city);
    if (params.locality) q.set("locality", params.locality);
    return request(`/service-areas/check/?${q.toString()}`);
  },

  /** Revokes the refresh token server-side. Best effort; local sign-out happens regardless. */
  logout: async (): Promise<void> => {
    if (!currentTokens?.access) return;
    await request<void>("/auth/logout/", "POST", { refresh: currentTokens.refresh });
  },

  /** Files an account-deletion request (processed by NammaPros within the stated number of days). */
  requestAccountDeletion: async (reason = ""): Promise<{ id: string; status: string }> => {
    requireAuth();
    return request("/account/data-requests/", "POST", { reason });
  },

  accountDataRequests: async (): Promise<{
    results: { id: string; kind: string; status: string; created_at: string }[];
    deletion_days: number;
  }> => {
    requireAuth();
    return request("/account/data-requests/");
  },

  submitReview: async (id: string, rating: number, comment: string, tags: string[] = []) => {
    requireAuth();
    return request(`/bookings/${encodeURIComponent(id)}/review/`, "POST", { rating, comment, tags });
  },
};
