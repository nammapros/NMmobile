/**
 * Namma Pros Vendor Partner Agreement (from Namma_Pros_Vendor_Partner_Agreement.pdf). Partners accept it at registration
 * (sent as terms_accepted with PARTNER_TERMS_VERSION on the server) and can read it again from Profile.
 * The PDF notes it is a template: have the final text reviewed by an Indian lawyer, then bump AGREEMENT_VERSION here and
 * PARTNER_TERMS_VERSION on the API together.
 */
export const AGREEMENT_VERSION = "2026-12";

export type AgreementSection = { title: string; points: string[] };

export const AGREEMENT_INTRO =
  "This Vendor Partner Agreement is between Namma Pros (the Platform) and the individual or business registering and " +
  "providing services through Namma Pros (the Vendor). Both parties agree to the following terms and conditions.";

export const AGREEMENT: AgreementSection[] = [
  { title: "1. Vendor Registration & Verification", points: [
    "Provide accurate personal, business and contact information.",
    "Submit valid identity proof and other documents reasonably requested by Namma Pros.",
    "Provide genuine information about your skills, experience and service capabilities.",
    "Namma Pros may verify vendor details before approving registration.",
    "Promptly inform Namma Pros about changes to your contact details or business information.",
  ] },
  { title: "2. Vendor Responsibilities", points: [
    "Provide professional and quality service to customers.",
    "Arrive at the confirmed appointment time, or promptly inform the customer and Namma Pros of a delay.",
    "Communicate politely and professionally with customers.",
    "Do not charge customers more than the approved quotation without their prior consent.",
    "Do not use fake reviews, misleading information or fraudulent practices.",
    "Maintain cleanliness and safety while performing services.",
    "Follow applicable laws, safety standards and technical requirements.",
  ] },
  { title: "3. Booking & Job Acceptance", points: [
    "Service requests may be assigned based on your availability, location and service category.",
    "Accept or reject assigned jobs promptly.",
    "Once a job is accepted, make reasonable efforts to complete the service.",
    "Inform Namma Pros immediately if you cannot attend an accepted booking.",
    "Do not cancel confirmed bookings without a valid reason and timely communication.",
  ] },
  { title: "4. Pricing & Customer Payments", points: [
    "Follow the pricing structure agreed with Namma Pros.",
    "Explain additional charges to the customer and get approval before work proceeds.",
    "Do not collect unauthorised additional payments.",
    "Follow the customer payment process communicated by Namma Pros.",
    "Provide accurate job-completion details and payment information.",
  ] },
  { title: "5. Commission & Service Charges", points: [
    "Namma Pros may charge a commission or platform fee for completed service bookings.",
    "Commission rates will be communicated to you before you accept jobs.",
    "Vendor payouts will be processed according to the agreed payment cycle.",
    "Any applicable deductions will be communicated transparently.",
    "You are responsible for your applicable taxes and statutory obligations.",
  ] },
  { title: "6. Customer Protection & Service Warranty", points: [
    "Provide services according to the agreed scope of work.",
    "Do not replace parts or perform additional repairs without customer approval.",
    "Explain the warranty applicable to the service or spare parts.",
    "Respond to customer complaints related to your completed work.",
    "If an issue arises due to your workmanship, cooperate in resolving it.",
    "Refund, rework or compensation responsibility will be decided based on the circumstances and agreed service terms.",
  ] },
  { title: "7. Customer Data & Privacy", points: [
    "Keep customer information strictly confidential.",
    "Do not share customer phone numbers, addresses or personal details with third parties except as authorised or legally required.",
    "Do not misuse customer information for personal marketing.",
    "Do not sell or transfer customer information.",
    "Use customer information only to complete the assigned service and related legitimate communication.",
    "Follow applicable data protection and privacy laws.",
  ] },
  { title: "8. Direct Booking & Platform Protection", points: [
    "Do not use customer details obtained through Namma Pros to divert platform-generated bookings in breach of disclosed platform rules.",
    "Do not misrepresent yourself as the owner or authorised representative of Namma Pros.",
    "Do not misuse Namma Pros branding, logo, website or marketing materials.",
    "Do not encourage customers to bypass the agreed platform payment or booking procedures.",
    "Suspected misuse of platform-generated leads may be investigated and may lead to action under this Agreement.",
  ] },
  { title: "9. Cancellation & Penalties", points: [
    "Give advance notice if you cannot attend a confirmed booking.",
    "Repeated last-minute cancellations without valid reasons may result in temporary suspension.",
    "Customer complaints involving misconduct, overcharging or poor service may be investigated.",
    "Namma Pros may suspend access for serious violations, following a fair review where appropriate.",
    "Any financial penalty must be disclosed in advance, be reasonable and transparent, and be legally permissible.",
  ] },
  { title: "10. Professional Conduct & Safety", points: [
    "Behave respectfully with customers.",
    "Do not engage in harassment, discrimination, threats or abusive behaviour.",
    "Do not consume alcohol or prohibited substances while performing services.",
    "Use appropriate safety equipment.",
    "Do not undertake work beyond your qualifications or technical capabilities.",
    "Immediately report accidents, property damage or safety incidents.",
  ] },
  { title: "11. Independent Vendor Relationship", points: [
    "You are engaged as an independent service provider, subject to applicable law and the actual nature of the relationship.",
    "This Agreement does not, by itself, create an employer-employee relationship.",
    "You are responsible for your own tools, equipment, licences and statutory compliance, unless agreed otherwise in writing.",
    "Nothing in this Agreement removes statutory rights or obligations that apply based on the actual working relationship.",
  ] },
  { title: "12. Confidentiality & Intellectual Property", points: [
    "Do not disclose confidential business information belonging to Namma Pros.",
    "Do not copy or misuse Namma Pros business materials, software, branding or confidential processes.",
    "All Namma Pros trademarks and branding remain the property of their respective owners.",
    "Confidentiality obligations continue after this Agreement ends.",
  ] },
  { title: "13. Suspension & Termination", points: [
    "Namma Pros may suspend or end the partnership for fraud, repeated substantiated complaints, customer data misuse, unauthorised payments or overcharging, misconduct or harassment, repeated failure to attend confirmed bookings, or material breach of this Agreement.",
    "Where appropriate, you will be given an opportunity to explain or resolve the issue before termination.",
    "Outstanding undisputed payments will be handled under the agreed payout terms and applicable law.",
  ] },
  { title: "14. Liability & Indemnification", points: [
    "You are responsible for your own negligent acts, misconduct and unauthorised actions.",
    "Take reasonable care to avoid damage to customer property.",
    "You may be responsible for losses arising from your proven negligence, fraud or breach of this Agreement, subject to applicable law.",
    "Each party remains responsible for its own legal obligations.",
    "Nothing in this Agreement excludes liability that cannot legally be excluded.",
  ] },
  { title: "15. Dispute Resolution & Governing Law", points: [
    "Both parties should first try to resolve disputes through mutual discussion.",
    "Unresolved disputes may go to mediation or another legally recognised procedure, by mutual agreement or as permitted by law.",
    "This Agreement is governed by the laws of India.",
    "Courts in Chennai, Tamil Nadu, have jurisdiction, subject to applicable law.",
  ] },
  { title: "16. Agreement Acceptance", points: [
    "By accepting this Agreement electronically, you confirm that you have read and understood the terms, will follow Namma Pros vendor policies, will provide genuine and professional services, understand the payment, commission and cancellation conditions, and will protect customer information and Namma Pros business interests.",
  ] },
];
