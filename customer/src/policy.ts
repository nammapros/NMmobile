import type { Booking, CancellationPreview, CancellationTerms } from "./types";

/**
 * Namma Pros Customer Cancellation & Refund Policy.
 * The server is the source of truth for windows and fees (GET /policies/cancellation/, quote
 * `cancellation_terms`, booking `cancellation`). These defaults are only used when it is unreachable.
 */
export const DEFAULT_CANCELLATION_TERMS: CancellationTerms = {
  version: "2026-12",
  policy_url: "https://nammapros.com/cancellation-refund-policy",
  free_cancellation_hours: 8,
  late_cancellation_hours: 3,
  review_fee_paise: 0,
  late_fee_paise: 0,
  visit_fee_paise: 0,
  free_reschedules: 1,
  reschedule_fee_paise: 0,
  refund_initiation_business_days: 7,
};

// TODO(business): fill in before release — the policy PDF leaves these blank.
export const POLICY_EFFECTIVE_DATE = "";
export const POLICY_SUPPORT_CONTACT = "";

export function rupees(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

function feeText(paise: number): string {
  return paise > 0 ? `a charge of ${rupees(paise)}` : "no charge";
}

/** Short summary for the checkout screen, built from the terms the server will snapshot. */
export function checkoutSummary(t: CancellationTerms): string[] {
  return [
    `Free cancellation up to ${t.free_cancellation_hours} hours before your slot — any advance is refunded in full.`,
    `${t.late_cancellation_hours}–${t.free_cancellation_hours} hours before: reviewed by Namma Pros, ${feeText(t.review_fee_paise)}.`,
    `Under ${t.late_cancellation_hours} hours before: ${feeText(t.late_fee_paise)}. Once the technician is on the way: ${feeText(t.visit_fee_paise)}.`,
    `${t.free_reschedules === 1 ? "One free reschedule" : `${t.free_reschedules} free reschedules`} up to ${t.free_cancellation_hours} hours before, subject to availability.`,
    `If Namma Pros or the technician cancels and you don't accept another slot, you get a full refund.`,
    `Refunds go to your original payment method, initiated within 5–7 business days.`,
  ];
}

/** Local estimate for demo bookings the server doesn't know about. Mirrors the server rules. */
export function estimateCancellation(booking: Booking, t: CancellationTerms = DEFAULT_CANCELLATION_TERMS): CancellationPreview {
  const start = booking.slot?.start_at ? new Date(booking.slot.start_at).getTime() : NaN;
  const hours = Number.isFinite(start) ? (start - Date.now()) / 3_600_000 : Infinity;
  const paid = ["PAID", "ADVANCE_PAID"].includes(booking.payment_status)
    ? booking.price?.advance_paise || booking.price?.total_paise || 0
    : 0;
  const travelling = ["TECHNICIAN_EN_ROUTE", "TECHNICIAN_ARRIVED"].includes(booking.status);
  const blocked = ["IN_PROGRESS", "COMPLETED", "CLOSED", "CANCELLED", "EXPIRED"].includes(booking.status);
  if (blocked || (hours <= 0 && !travelling)) {
    return { allowed: false, tier: "NOT_ALLOWED", fee_paise: 0, refund_paise: 0, paid_paise: paid,
      requires_review: false, message: "This booking can no longer be cancelled in the app. Contact support." };
  }
  const [tier, fee]: [CancellationPreview["tier"], number] = travelling
    ? ["TECHNICIAN_EN_ROUTE", t.visit_fee_paise]
    : hours >= t.free_cancellation_hours
      ? ["FREE", 0]
      : hours >= t.late_cancellation_hours
        ? ["REVIEW", t.review_fee_paise]
        : ["LATE", t.late_fee_paise];
  const refund = Math.max(0, paid - fee);
  return { allowed: true, tier, fee_paise: fee, refund_paise: refund, paid_paise: paid,
    requires_review: tier === "REVIEW" && fee > 0,
    message: fee > 0 ? `A cancellation charge of ${rupees(fee)} applies.` : "No cancellation charge applies." };
}

/** Body of the confirm-cancel dialog: exactly what the customer will be charged and refunded. */
export function cancellationConfirmText(p: CancellationPreview, t: CancellationTerms): string {
  const lines = [p.message];
  if (!p.message.includes("charge")) {
    lines.push(p.fee_paise > 0 ? `Cancellation charge: ${rupees(p.fee_paise)}.` : "No cancellation charge.");
  }
  if (p.paid_paise > 0 && !p.message.includes("refunded")) {
    lines.push(p.refund_paise > 0
      ? `Refund: ${rupees(p.refund_paise)} to your original payment method, initiated within ${t.refund_initiation_business_days} business days.`
      : "No refund is due.");
  }
  return lines.join("\n\n");
}

export interface PolicySection {
  title: string;
  points: string[];
}

/** Full policy text. Fee amounts come from the live terms. */
export function policySections(t: CancellationTerms): PolicySection[] {
  return [
    {
      title: "1. Advance booking & payment",
      points: [
        "Some services need an advance payment to confirm the appointment. The amount is shown before you pay.",
        "A booking is confirmed only after the advance is received and the booking confirmation is sent.",
        "Any advance paid is adjusted against the final invoice, unless a refund is due under this policy.",
        "Please keep your booking confirmation and payment receipt for reference.",
      ],
    },
    {
      title: "2. Customer cancellation",
      points: [
        `Cancel at least ${t.free_cancellation_hours} hours before the scheduled time and there is no cancellation charge.`,
        `Between ${t.late_cancellation_hours} and ${t.free_cancellation_hours} hours before, Namma Pros will review the circumstances and tell you any charge, in line with the terms shown at booking (currently ${feeText(t.review_fee_paise)}).`,
        `Less than ${t.late_cancellation_hours} hours before, a cancellation fee applies only if it was clearly shown before booking (currently ${feeText(t.late_fee_paise)}).`,
        `If the technician has already started travelling or has reached you, a reasonable visit or travel charge may be deducted only if it was shown before booking and is legally permissible (currently ${feeText(t.visit_fee_paise)}).`,
      ],
    },
    {
      title: "3. Rescheduling",
      points: [
        `You can reschedule once without a fee, subject to technician availability, if you tell us at least ${t.free_cancellation_hours} hours before the appointment.`,
        `Requests made less than ${t.free_cancellation_hours} hours before are handled based on technician availability and any charge shown at booking (currently ${feeText(t.reschedule_fee_paise)}).`,
        "If Namma Pros or the technician needs to reschedule, you can choose a new appointment or ask for a refund of any advance paid for that service.",
      ],
    },
    {
      title: "4. Refund eligibility",
      points: [
        "Full refund of the advance if Namma Pros cancels and cannot offer a suitable alternative appointment.",
        `If you cancel at least ${t.free_cancellation_hours} hours before, the advance is refunded in full, subject to any payment-provider charges that are legally permissible and were shown before payment.`,
        "If a service cannot be provided for reasons attributable to Namma Pros or the technician, you are not charged for it and any relevant advance is refunded.",
        "If a service was partly completed, any amount payable or refundable is assessed fairly on the work done, parts supplied and charges you approved.",
        "A refund will not be refused only because you raised a genuine service-quality complaint. Complaints are reviewed on the service record and evidence.",
      ],
    },
    {
      title: "5. Non-refundable or deductible charges",
      points: [
        "No cancellation, visit, travel, inspection or other charge is deducted unless it was clearly shown before booking or before the work was authorised.",
        "Any deduction must be reasonable, supported by the booking or service record, and permitted by law.",
        "Parts ordered specifically for you may be subject to supplier return conditions. Any non-refundable amount is explained and approved by you before the part is ordered.",
      ],
    },
    {
      title: "6. Refund processing time & method",
      points: [
        "Approved refunds are normally initiated within 5–7 business days after approval.",
        "Refunds go to your original payment method. If that is not possible, Namma Pros may contact you to arrange a lawful alternative.",
        "The time to credit depends on your bank, card issuer, UPI provider or payment service provider.",
        "Namma Pros will share a refund reference or transaction details when available.",
      ],
    },
    {
      title: "7. No-show & customer unavailability",
      points: [
        "If you are not at the confirmed address or cannot be reached at the appointment time, the booking may be treated as a missed appointment after reasonable attempts to contact you.",
        "Any visit or travel charge applies only if it was shown before booking and is legally permissible.",
        "Please make sure an adult is present and the technician can safely reach the appliance.",
      ],
    },
    {
      title: "8. Service complaints & rework",
      points: [
        "Report a service concern as soon as reasonably possible, with your booking reference and a description of the issue.",
        "Namma Pros may ask for photos, videos, invoices or other information to review it.",
        "Where a verified issue is attributable to the service, Namma Pros will review a remedy such as rework, a partial refund or another resolution, subject to the service scope and applicable law.",
        "Any labour or spare-part warranty is as stated in the quotation, invoice or warranty document. This policy does not reduce your rights under consumer law.",
      ],
    },
    {
      title: "9. How to request a cancellation or refund",
      points: [
        "Cancel from My Bookings in the app, or contact Namma Pros support through the app, website or booking confirmation.",
        "Give your name, registered mobile number, booking ID, appointment date and reason.",
        "Never share your UPI PIN, card PIN, password or OTP with anyone claiming to process a refund.",
      ],
    },
    {
      title: "10. Policy updates & your rights",
      points: [
        "Namma Pros may update this policy. The version that applies to a booking is the one shown when that booking was placed, subject to law.",
        "Nothing in this policy excludes or limits your rights under Indian consumer protection or other laws.",
      ],
    },
  ];
}
