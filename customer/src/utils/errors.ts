/**
 * What customers see when something fails. Server, payment-provider and system
 * error text is never shown; screens pass a short fallback for their context.
 */
import { ApiError } from "../api";

export const GENERIC_ERROR = "Something went wrong. Please try again.";
export const NETWORK_ERROR = "No internet connection. Please check your connection and try again.";

/** An error whose message was written for customers and is safe to show as-is. */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

/**
 * The text to show for an error: our own customer-facing messages as written, a
 * connection message when the phone is offline, and otherwise the screen's fallback.
 */
export function userMessage(err: unknown, fallback: string = GENERIC_ERROR): string {
  if (err instanceof UserFacingError && err.message) return err.message;
  if (err instanceof ApiError && (err.code === "NETWORK_ERROR" || err.code === "TIMEOUT" || err.status === 0)) {
    return NETWORK_ERROR;
  }
  return fallback;
}
