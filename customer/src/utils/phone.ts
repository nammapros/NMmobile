/** Normalises any user-typed Indian mobile number to E.164 (+91XXXXXXXXXX). */
export function formatIndianPhoneNumber(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");
  const last10 = digits.slice(-10);
  return `+91${last10}`;
}

/** Whether the input is a valid Indian mobile number (10 digits starting 6-9). */
export function isValidIndianPhoneNumber(phone: string): boolean {
  return /^\+91[6-9]\d{9}$/.test(formatIndianPhoneNumber(phone));
}

/** Formats an E.164 Indian number for display, e.g. "+91 98765 43210". */
export function displayIndianPhoneNumber(phone: string | undefined | null): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "").slice(-10);
  if (digits.length !== 10) return phone;
  return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
}
