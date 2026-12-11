import { bookingProgressIndex, bookingStatusLabel, isClosedBooking } from "../src/utils/bookingStatus";

describe("booking status mapping", () => {
  it("labels backend statuses", () => {
    expect(bookingStatusLabel("CONFIRMED_UNPAID")).toBe("Confirmed");
    expect(bookingStatusLabel("TECHNICIAN_EN_ROUTE")).toBe("On the way");
    expect(bookingStatusLabel("SOMETHING_NEW")).toBe("Something new");
  });

  it("classifies closed bookings", () => {
    expect(isClosedBooking("CLOSED")).toBe(true);
    expect(isClosedBooking("EXPIRED")).toBe(true);
    expect(isClosedBooking("AWAITING_PAYMENT")).toBe(false);
  });

  it("never shows progress for unpaid or cancelled bookings", () => {
    expect(bookingProgressIndex("AWAITING_PAYMENT")).toBe(-1);
    expect(bookingProgressIndex("CANCELLED")).toBe(-1);
    expect(bookingProgressIndex("TECHNICIAN_ASSIGNED")).toBe(1);
    expect(bookingProgressIndex("COMPLETED")).toBe(4);
  });
});
