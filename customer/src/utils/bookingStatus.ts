/** Maps backend booking statuses (domains/bookings/states.py) to customer-facing UI. */

export const CLOSED_STATUSES = ["COMPLETED", "CLOSED", "CANCELLED", "EXPIRED"];

const LABELS: Record<string, string> = {
  DRAFT: "Draft",
  REQUESTED: "Requested",
  AWAITING_PAYMENT: "Awaiting payment",
  PENDING_PAYMENT: "Awaiting payment",
  PAYMENT_FAILED: "Payment failed",
  CONFIRMED: "Confirmed",
  CONFIRMED_UNPAID: "Confirmed",
  TECHNICIAN_ASSIGNED: "Professional assigned",
  TECHNICIAN_EN_ROUTE: "On the way",
  TECHNICIAN_ARRIVED: "Professional arrived",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CLOSED: "Completed",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
};

export function bookingStatusLabel(status: string): string {
  return LABELS[status] ?? status.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

export function isClosedBooking(status: string): boolean {
  return CLOSED_STATUSES.includes(status);
}

export const PROGRESS_STEPS = ["Confirmed", "Assigned", "On the way", "In progress", "Completed"] as const;

/** Index into PROGRESS_STEPS reached so far, or -1 if not yet confirmed / cancelled. */
export function bookingProgressIndex(status: string): number {
  switch (status) {
    case "CONFIRMED":
    case "CONFIRMED_UNPAID":
    case "REQUESTED":
      return 0;
    case "TECHNICIAN_ASSIGNED":
      return 1;
    case "TECHNICIAN_EN_ROUTE":
    case "TECHNICIAN_ARRIVED":
      return 2;
    case "IN_PROGRESS":
      return 3;
    case "COMPLETED":
    case "CLOSED":
      return 4;
    default:
      return -1;
  }
}

const REFUND_LABELS: Record<string, string> = {
  REQUESTED: "requested, awaiting approval",
  APPROVED: "approved",
  PROCESSING: "sent to your bank",
  SUCCEEDED: "completed",
  FAILED: "needs attention, please contact support",
  REJECTED: "not approved, please contact support",
};

export function refundStatusLabel(status: string): string {
  return REFUND_LABELS[status] ?? status.replace(/_/g, " ").toLowerCase();
}
