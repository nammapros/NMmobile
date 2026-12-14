jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("expo-constants", () => ({ expoConfig: { extra: {} } }));
jest.mock("../src/config", () => ({ IS_DEV_BUILD: false }));

import { ApiError } from "../src/api";
import { GENERIC_ERROR, NETWORK_ERROR, UserFacingError, userMessage } from "../src/utils/errors";

describe("errors shown to customers", () => {
  it("never shows server wording", () => {
    const server = new ApiError("The price changed. Request and accept a new quote.", 409, "CONFLICT");
    expect(userMessage(server, "Could not confirm the booking. Please try again.")).toBe(
      "Could not confirm the booking. Please try again."
    );
    expect(userMessage(new ApiError("Authentication token has expired.", 403, "AUTHENTICATION_FAILED"))).toBe(GENERIC_ERROR);
  });

  it("never shows system or library errors", () => {
    expect(userMessage(new TypeError("undefined is not a function"))).toBe(GENERIC_ERROR);
    expect(userMessage(new Error("auth/internal-error"))).toBe(GENERIC_ERROR);
    expect(userMessage("boom")).toBe(GENERIC_ERROR);
  });

  it("explains a lost connection", () => {
    expect(userMessage(new ApiError("No internet connection. Please check your network.", 0, "NETWORK_ERROR"))).toBe(NETWORK_ERROR);
    expect(userMessage(new ApiError("Request timed out.", 0, "TIMEOUT"))).toBe(NETWORK_ERROR);
  });

  it("shows the app's own customer messages as written", () => {
    expect(userMessage(new UserFacingError("Incorrect 6-digit code. Please check and retry."))).toBe(
      "Incorrect 6-digit code. Please check and retry."
    );
  });
});
