import {
  formatSlotDayLong,
  formatSlotTime,
  groupSlotsByDay,
  groupSlotsByDayPart,
  istDayKey,
  newIdempotencyKey,
  slotDayPart,
  formatSlotRange,
  slotsForFirstDays,
} from "../src/utils/checkout";

describe("checkout slot helpers (IST)", () => {
  it("converts UTC to IST wall-clock time", () => {
    // 04:00Z = 09:30 IST
    expect(formatSlotTime("2026-12-05T04:00:00Z")).toBe("09:30 AM");
    // 12:30Z = 18:00 IST
    expect(formatSlotTime("2026-12-05T12:30:00Z")).toBe("06:00 PM");
    // 06:30Z = 12:00 IST
    expect(formatSlotTime("2026-12-05T06:30:00Z")).toBe("12:00 PM");
  });

  it("uses the IST calendar day, not UTC", () => {
    // 20:00Z on Dec 4 is 01:30 on Dec 5 in IST
    expect(istDayKey("2026-12-04T20:00:00Z")).toBe("2026-12-05");
    expect(formatSlotDayLong("2026-12-04T20:00:00Z")).toBe("Sat, Dec 5");
  });

  it("groups slots by day in order with Today/Tomorrow labels", () => {
    const now = new Date("2026-12-01T03:00:00Z"); // Dec 1, 08:30 IST
    const slots = [
      { id: "c", start_at: "2026-12-03T05:00:00Z", end_at: "2026-12-03T07:00:00Z" },
      { id: "a", start_at: "2026-12-01T08:00:00Z", end_at: "2026-12-01T10:00:00Z" },
      { id: "b", start_at: "2026-12-02T04:30:00Z", end_at: "2026-12-02T06:30:00Z" },
      { id: "a2", start_at: "2026-12-01T10:00:00Z", end_at: "2026-12-01T12:00:00Z" },
    ];
    const days = groupSlotsByDay(slots, now);
    expect(days.map((d) => d.label)).toEqual(["Today", "Tomorrow", "Thu"]);
    expect(days[0].slots.map((s) => s.id)).toEqual(["a", "a2"]);
    expect(days[2].date).toBe("03");
    expect(days[2].month).toBe("Dec");
  });

  it("splits a day into morning / afternoon / evening in IST", () => {
    expect(slotDayPart("2026-12-05T04:00:00Z")).toBe("Morning"); // 09:30 IST
    expect(slotDayPart("2026-12-05T06:30:00Z")).toBe("Afternoon"); // 12:00 IST
    expect(slotDayPart("2026-12-05T10:30:00Z")).toBe("Evening"); // 16:00 IST
    const groups = groupSlotsByDayPart([
      { id: "m", start_at: "2026-12-05T03:30:00Z", end_at: "2026-12-05T05:30:00Z" },
      { id: "e", start_at: "2026-12-05T12:30:00Z", end_at: "2026-12-05T14:30:00Z" },
    ]);
    expect(groups.map((g) => g.part)).toEqual(["Morning", "Evening"]);
  });

  it("shows slot times as '8:00 am - 10:00 am' in IST", () => {
    // 02:30Z = 08:00 IST, 04:30Z = 10:00 IST
    expect(formatSlotRange("2026-12-13T02:30:00Z", "2026-12-13T04:30:00Z")).toBe("8:00 am - 10:00 am");
    expect(formatSlotRange("2026-12-13T06:30:00Z", "2026-12-13T08:30:00Z")).toBe("12:00 pm - 2:00 pm");
    expect(formatSlotRange("2026-12-13T10:30:00Z", "2026-12-13T12:30:00Z")).toBe("4:00 pm - 6:00 pm");
    expect(formatSlotRange("2026-12-13T02:30:00Z")).toBe("8:00 am");
  });

  it("keeps the first 3 days that have slots", () => {
    const slot = (id: string, start: string) => ({ id, start_at: start, end_at: start });
    const kept = slotsForFirstDays([
      slot("d4", "2026-12-16T02:30:00Z"),
      slot("d1", "2026-12-12T10:30:00Z"),
      slot("d2", "2026-12-13T02:30:00Z"),
      slot("d3", "2026-12-15T02:30:00Z"), // a day with no slots in between is skipped
      slot("d2b", "2026-12-13T04:30:00Z"),
    ]);
    expect(kept.map((s) => s.id).sort()).toEqual(["d1", "d2", "d2b", "d3"]);
  });

  it("generates unique idempotency keys", () => {
    expect(newIdempotencyKey()).not.toBe(newIdempotencyKey());
  });
});
