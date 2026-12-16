import type { CancellationTerms } from "./types";

/**
 * NammaPros Customer Cancellation & Refund Policy.
 * The server is the source of truth for windows and fees (GET /policies/cancellation/, quote and booking
 * `cancellation_terms`). These defaults only fill the policy screen while the live terms load.
 */
export const DEFAULT_CANCELLATION_TERMS: CancellationTerms = {
  version: "2026-12",
  policy_url: "https://nammapros.com/cancellation-policy",
  free_cancellation_hours: 8,
  late_cancellation_hours: 3,
  review_fee_paise: 0,
  late_fee_paise: 0,
  visit_fee_paise: 0,
  free_reschedules: 1,
  reschedule_fee_paise: 0,
  refund_initiation_business_days: 7,
};

/** Shown on the policy screen once the business sets it. */
export const POLICY_EFFECTIVE_DATE = "16 December 2026";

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
    `${t.late_cancellation_hours}–${t.free_cancellation_hours} hours before: ${feeText(t.review_fee_paise)}.`,
    `Under ${t.late_cancellation_hours} hours before: ${feeText(t.late_fee_paise)}. Once the technician is on the way: ${feeText(t.visit_fee_paise)}.`,
    `${t.free_reschedules === 1 ? "One free reschedule" : `${t.free_reschedules} free reschedules`} up to ${t.free_cancellation_hours} hours before, subject to availability.`,
    `If NammaPros or the technician cancels and you don't accept another slot, you get a full refund.`,
    `Refunds go to your original payment method, initiated within ${t.refund_initiation_business_days} business days.`,
  ];
}

export interface PolicySection {
  title: string;
  points: string[];
}

/** Full policy text (same as nammapros.com/cancellation-policy). Fee amounts come from the live terms. */
export function policySections(t: CancellationTerms): PolicySection[] {
  const charge = (paise: number) => (paise > 0 ? `a charge of ${rupees(paise)}` : "no charge");
  return [
    {
      title: "1. Charges at a glance",
      points: [
        `Cancel ${t.free_cancellation_hours} hours or more before your slot: no charge.`,
        `Cancel ${t.late_cancellation_hours}–${t.free_cancellation_hours} hours before: ${charge(t.review_fee_paise)}.`,
        `Cancel less than ${t.late_cancellation_hours} hours before: ${charge(t.late_fee_paise)}.`,
        `Cancel after the technician has started travelling: ${charge(t.visit_fee_paise)} (travel or visit charge).`,
        `Reschedule: ${charge(t.reschedule_fee_paise)}.`,
        "If a charge is ever introduced, its amount and conditions are shown before you book, and it applies only to bookings made after that. The terms shown when you book apply to that booking.",
      ],
    },
    {
      title: "2. Advance booking & payment",
      points: [
        "Some services need an advance payment to confirm the appointment. The amount is shown before you pay.",
        "Any advance paid is adjusted against the final invoice, unless a refund is due under this policy.",
      ],
    },
    {
      title: "3. Cancelling",
      points: [
        "Cancel from My Bookings in the app or on the website, or contact customer care.",
        "Any advance or full online payment is refunded in full, as described in section 7.",
      ],
    },
    {
      title: "4. Rescheduling",
      points: [
        `You can move your booking ${t.free_reschedules === 1 ? "once" : `${t.free_reschedules} times`} yourself, free, at least ${t.free_cancellation_hours} hours before the slot.`,
        "For later changes or another reschedule, contact customer care. We move it to another slot when a technician is available; if none is, you can cancel for a full refund.",
        "If NammaPros or the technician needs to reschedule, you choose a new slot or a full refund of what you paid for that service.",
      ],
    },
    {
      title: "5. If you are not available",
      points: [
        "The technician waits at least 15 minutes at your address and calls you at least twice; our support team also tries to reach you once.",
        `If we still cannot reach you, the visit is marked as missed and you get a message. Missed-visit charge: ${charge(t.visit_fee_paise)}.`,
        "You can book again, or ask for a refund of any advance, as in section 7.",
      ],
    },
    {
      title: "6. If the technician does not arrive",
      points: [
        "Tell us if your technician has not arrived by the end of your slot. We register a complaint and send you its reference.",
        "We tell you what happened and offer the earliest available slot with another technician.",
        "If you prefer, we cancel the booking and refund everything you paid for it in full.",
      ],
    },
    {
      title: "7. Refunds: steps and timelines",
      points: [
        "1. Request received (app, website or customer care): we acknowledge within 48 hours.",
        "2. Review: we check the booking, payment and service record, and may ask you for details or photos.",
        "3. Decision: approved or rejected within 7 business days, with the reason. Cancellations eligible for a full refund are approved straight away.",
        `4. Refund initiated within ${t.refund_initiation_business_days} business days of approval, with a refund reference. Your bank or UPI app usually takes 5–7 business days to show it.`,
        "Paid online: refunded to the same card, UPI or bank account.",
        "Paid by cash or directly to the technician by UPI: refunded by UPI or bank transfer to an account in your name, after we confirm your identity with a code sent to your registered phone.",
        "Partly done services: we send an itemised statement of what you paid, the work done and approved parts, and the amount refunded.",
        "A refund will not be refused only because you made a genuine complaint.",
      ],
    },
    {
      title: "8. Extra work & spare parts",
      points: [
        "Extra repairs or parts are charged only after you approve the technician's itemised quotation in the app. If you decline, you pay only for the booked service or inspection.",
        "Parts ordered specially for you follow the supplier's return rules, which we explain before you approve the order.",
      ],
    },
    {
      title: "9. Service complaints & warranty",
      points: [
        "Report a problem as soon as reasonably possible, with your booking ID and photos if you can.",
        "We acknowledge within 48 hours, decide within 7 business days and aim to resolve it (rework, repair or refund) within 15 days.",
        "If the same problem returns within 30 days, we fix it with no labour or visit charge (see nammapros.com/warranty).",
      ],
    },
    {
      title: "10. Contact & your rights",
      points: [
        "Customer care: +91 78456 60306 or support@nammapros.com.",
        "Never share your UPI PIN, card PIN, password or OTP with anyone claiming to process a refund.",
        "Nothing in this policy limits your rights under the Consumer Protection Act, 2019. You can approach the consumer commission or the National Consumer Helpline (1915) at any time.",
      ],
    },
  ];
}
