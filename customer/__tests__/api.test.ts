/**
 * The API client must never invent data: every failure has to surface as an error.
 */
const store: Record<string, string> = {};
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (k: string) => store[k] ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    store[k] = v;
  }),
  deleteItemAsync: jest.fn(async (k: string) => {
    delete store[k];
  }),
}));
jest.mock("expo-constants", () => ({ expoConfig: { extra: {} } }));
jest.mock("../src/config", () => ({ IS_DEV_BUILD: false }));

const BASE = "https://api.test";
process.env.EXPO_PUBLIC_API_BASE_URL = BASE;

type ApiModule = typeof import("../src/api");

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    json: async () => body,
  };
}

let mod: ApiModule;
let fetchMock: jest.Mock;

beforeEach(async () => {
  for (const k of Object.keys(store)) delete store[k];
  jest.resetModules();
  fetchMock = jest.fn();
  (globalThis as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  mod = require("../src/api");
  await mod.initApiConfig();
});

async function signIn(access = "acc-1", refresh = "ref-1") {
  await mod.saveSession({ access, refresh }, { id: 7, phone_e164: "+919876543210" });
}

describe("no fake fallbacks", () => {
  it("requires sign-in for bookings instead of returning demo data", async () => {
    await expect(mod.api.bookings()).rejects.toMatchObject({ code: "NOT_AUTHENTICATED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("surfaces network failures as errors", async () => {
    await signIn();
    fetchMock.mockRejectedValueOnce(new TypeError("Network request failed"));
    await expect(mod.api.addresses()).rejects.toMatchObject({ code: "NETWORK_ERROR" });
  });

  it("surfaces offer failures instead of returning hardcoded coupons", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { detail: "boom" }));
    await expect(mod.api.offers()).rejects.toBeInstanceOf(mod.ApiError);
  });

  it("propagates booking confirmation errors", async () => {
    await signIn();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(409, { error: { code: "CONFLICT", message: "The price changed." } })
    );
    await expect(
      mod.api.confirmBooking({ hold_id: "h", quote_id: "q", accepted_total_paise: 100, key: "k" })
    ).rejects.toMatchObject({ status: 409, message: "The price changed." });
  });

  it("propagates cancel errors instead of cancelling locally", async () => {
    await signIn();
    fetchMock.mockResolvedValueOnce(jsonResponse(400, { detail: "Too late to cancel." }));
    await expect(mod.api.cancelBooking("b1", 3)).rejects.toMatchObject({ message: "Too late to cancel." });
  });

  it("sends the cancellation charge the customer accepted", async () => {
    await signIn();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { status: "CANCELLED", version: 4 }));
    await mod.api.cancelBooking("b1", 3, 0);
    const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
    expect(String(url)).toContain("/bookings/b1/cancel/");
    expect(JSON.parse(init.body)).toEqual({ expected_version: 3, accepted_fee_paise: 0 });
  });
});

describe("CSRF", () => {
  it("is only fetched for the Firebase login call", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { csrf_token: "tok" }, { "set-cookie": "csrftoken=cookie123; Path=/" }))
      .mockResolvedValueOnce(jsonResponse(200, { id: 1, phone_e164: "+91", role: "CUSTOMER", access: "a", refresh: "r" }));
    await mod.api.firebaseAuth("id-token");
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}/api/v1/auth/csrf/`);
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe(`${BASE}/api/v1/auth/firebase/`);
    expect(init.headers["X-CSRFToken"]).toBe("tok");
    expect(init.headers.Cookie).toBe("csrftoken=cookie123");
    expect(init.headers.Referer).toBe(`${BASE}/`);
    expect(init.credentials).toBe("include");

    await signIn();
    fetchMock.mockClear();
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { id: "addr" }));
    await mod.api.createAddress({} as never);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].headers["X-CSRFToken"]).toBeUndefined();
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer acc-1");
    expect(fetchMock.mock.calls[0][1].credentials).toBe("omit");
  });
});

describe("token refresh", () => {
  it("refreshes once for concurrent 401s (backend rotates refresh tokens)", async () => {
    await signIn("old", "ref-1");
    let refreshCalls = 0;
    fetchMock.mockImplementation(async (url: string, init: { headers?: Record<string, string> }) => {
      if (url.endsWith("/auth/refresh/")) {
        refreshCalls += 1;
        return jsonResponse(200, { access: "new", refresh: "ref-2" });
      }
      return init.headers?.Authorization === "Bearer new"
        ? jsonResponse(200, { count: 0, results: [] })
        : jsonResponse(401, { detail: "expired" });
    });
    await Promise.all([mod.api.bookings(), mod.api.bookings(), mod.api.addresses()]);
    expect(refreshCalls).toBe(1);
    expect(mod.getCurrentTokens()).toEqual({ access: "new", refresh: "ref-2" });
  });

  it.each([
    ["the connection drops", () => Promise.reject(new TypeError("Network request failed"))],
    ["the server has an error", async () => jsonResponse(500, {})],
    ["the server is unavailable", async () => jsonResponse(503, {})],
    ["the server is rate limiting", async () => jsonResponse(429, {})],
  ])("stays signed in when %s during refresh, then recovers", async (_name, refreshReply) => {
    await signIn("old", "ref-1");
    const listener = jest.fn();
    mod.onSessionExpired(listener);
    let reply: () => Promise<unknown> = refreshReply;
    fetchMock.mockImplementation(async (url: string, init: { headers?: Record<string, string> }) => {
      if (url.endsWith("/auth/refresh/")) return reply();
      return init.headers?.Authorization === "Bearer new"
        ? jsonResponse(200, { count: 0, results: [] })
        : jsonResponse(401, { detail: "expired" });
    });

    await expect(mod.api.bookings()).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    expect(listener).not.toHaveBeenCalled();
    expect(mod.getCurrentTokens()).toEqual({ access: "old", refresh: "ref-1" });
    expect(store["nmpro.customer.tokens"]).toContain("ref-1");

    reply = async () => jsonResponse(200, { access: "new", refresh: "ref-2" });
    await expect(mod.api.bookings()).resolves.toMatchObject({ count: 0 });
    expect(mod.getCurrentTokens()).toEqual({ access: "new", refresh: "ref-2" });
  });

  it("renews an expired login the API reports as 403 AUTHENTICATION_FAILED", async () => {
    await signIn("old", "ref-1");
    fetchMock.mockImplementation(async (url: string, init: { headers?: Record<string, string> }) => {
      if (url.endsWith("/auth/refresh/")) return jsonResponse(200, { access: "new", refresh: "ref-2" });
      return init.headers?.Authorization === "Bearer new"
        ? jsonResponse(200, { count: 0, results: [] })
        : jsonResponse(403, { error: { code: "AUTHENTICATION_FAILED", message: "Authentication token has expired." } });
    });
    await expect(mod.api.bookings()).resolves.toMatchObject({ count: 0 });
    expect(mod.getCurrentTokens()).toEqual({ access: "new", refresh: "ref-2" });
  });

  it("does not renew the login for an ordinary 403", async () => {
    await signIn("old", "ref-1");
    fetchMock.mockClear();
    fetchMock.mockResolvedValue(jsonResponse(403, { error: { code: "PERMISSION_DENIED", message: "Not allowed." } }));
    await expect(mod.api.bookings()).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("signs out and notifies when the server rejects the refresh token", async () => {
    await signIn();
    const listener = jest.fn();
    mod.onSessionExpired(listener);
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith("/auth/refresh/") ? jsonResponse(401, {}) : jsonResponse(401, { detail: "expired" })
    );
    const error = await mod.api.bookings().catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "SESSION_EXPIRED" });
    // The app treats this as "open sign-in", not as an error message.
    expect(mod.isSignInRequired(error)).toBe(true);
    expect(mod.isSignInRequired(new mod.ApiError("boom", 500, "API_ERROR"))).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(mod.getCurrentTokens()).toBeNull();
  });
});

describe("expired login reported as 403 by the API", () => {
  const expired = () =>
    jsonResponse(403, { error: { code: "AUTHENTICATION_FAILED", message: "Authentication token has expired." } });

  it("renews the login and retries", async () => {
    await signIn("old", "ref-1");
    fetchMock.mockImplementation(async (url: string, init: { headers?: Record<string, string> }) => {
      if (url.endsWith("/auth/refresh/")) return jsonResponse(200, { access: "new", refresh: "ref-2" });
      return init.headers?.Authorization === "Bearer new" ? jsonResponse(200, { count: 0, results: [] }) : expired();
    });
    await expect(mod.api.bookings()).resolves.toMatchObject({ count: 0 });
  });

  it("asks to sign in again, never shows the server message, if still refused after renewing", async () => {
    await signIn("old", "ref-1");
    const listener = jest.fn();
    mod.onSessionExpired(listener);
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith("/auth/refresh/") ? jsonResponse(200, { access: "new", refresh: "ref-2" }) : expired()
    );
    const error = await mod.api.bookings().catch((e: unknown) => e);
    expect(mod.isSignInRequired(error)).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(mod.getCurrentTokens()).toBeNull();
  });
});

describe("startup", () => {
  it("drops locally-invented tokens from older builds", async () => {
    store["nmpro.customer.tokens"] = JSON.stringify({ access: "cust_fb_123", refresh: "cust_fb_ref_123" });
    store["nmpro.customer.profile"] = JSON.stringify({ id: 1, phone_e164: "+91" });
    store["nmpro.customer.demo_bookings"] = "[]";
    await mod.initApiConfig();
    expect(mod.getCurrentTokens()).toBeNull();
    expect(mod.getCurrentProfile()).toBeNull();
    expect(store["nmpro.customer.demo_bookings"]).toBeUndefined();
  });

  it("ignores a stored custom backend URL in release builds", async () => {
    store["nmpro.customer.api_base"] = "https://evil.example";
    expect(await mod.initApiConfig()).toBe(BASE);
    await mod.setApiBaseUrl("https://evil.example");
    expect(mod.getApiBaseUrl()).toBe(BASE);
  });
});

describe("location search", () => {
  it("works without sign-in and passes the city through", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { suggestions: [{ id: "p1", description: "Adyar, Chennai", main_text: "Adyar", secondary_text: "Chennai" }] })
    );
    const res = await mod.api.locationAutocomplete("Adyar", { city: "Chennai" });
    expect(res.suggestions[0].id).toBe("p1");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE}/api/v1/location/autocomplete/?input=Adyar&city=Chennai`);
    expect(init.headers.Authorization).toBeUndefined();
  });

  it("surfaces provider errors instead of inventing places", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(400, { error: { message: "Maps unavailable", code: "UPSTREAM" } }));
    await expect(mod.api.locationGeocode("p1")).rejects.toMatchObject({ message: "Maps unavailable" });
  });
});
