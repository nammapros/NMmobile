/**
 * Checkout helpers. Slot times come from the backend as UTC ISO strings and are
 * always displayed in India Standard Time (UTC+05:30, no DST), matching the
 * website, regardless of the phone's timezone.
 */
import type { Slot } from "../types";

const IST_OFFSET_MS = 330 * 60 * 1000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** A Date whose UTC fields read as IST wall-clock time. */
function toIst(iso: string): Date {
  return new Date(new Date(iso).getTime() + IST_OFFSET_MS);
}

/** "YYYY-MM-DD" in IST. */
export function istDayKey(iso: string): string {
  const d = toIst(iso);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** "09:30 AM" in IST. */
export function formatSlotTime(iso: string): string {
  const d = toIst(iso);
  const h24 = d.getUTCHours();
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${pad2(h12)}:${pad2(d.getUTCMinutes())} ${h24 >= 12 ? "PM" : "AM"}`;
}

/** "Sat, Dec 5" in IST. */
export function formatSlotDayLong(iso: string): string {
  const d = toIst(iso);
  return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export interface SlotDay {
  key: string;
  /** "Today", "Tomorrow" or weekday. */
  label: string;
  /** Day of month, "05". */
  date: string;
  full: string;
  slots: Slot[];
}

/** Groups slots by IST calendar day, in chronological order. */
export function groupSlotsByDay(slots: Slot[], now: Date = new Date()): SlotDay[] {
  const todayKey = istDayKey(now.toISOString());
  const tomorrowKey = istDayKey(new Date(now.getTime() + 86400000).toISOString());
  const sorted = [...slots].sort((a, b) => a.start_at.localeCompare(b.start_at));
  const days = new Map<string, SlotDay>();
  for (const slot of sorted) {
    const key = istDayKey(slot.start_at);
    let day = days.get(key);
    if (!day) {
      const d = toIst(slot.start_at);
      day = {
        key,
        label: key === todayKey ? "Today" : key === tomorrowKey ? "Tomorrow" : WEEKDAYS[d.getUTCDay()],
        date: pad2(d.getUTCDate()),
        full: formatSlotDayLong(slot.start_at),
        slots: [],
      };
      days.set(key, day);
    }
    day.slots.push(slot);
  }
  return [...days.values()];
}

/** Idempotency key for booking confirmation (one per hold/quote). */
export function newIdempotencyKey(): string {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
