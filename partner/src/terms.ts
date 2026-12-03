import type { Lang } from "./i18n";

/**
 * Partner service agreement shown before submitting (only while the wallet is enabled, since these terms describe it).
 * Wording from the NammaPros partner design; have the Tamil checked before launch.
 */
export const TERMS: Record<Lang, string[]> = {
  en: [
    "Our recharge process is ₹6000. First recharge includes ₹1500 joining fee (non-refundable).",
    "Give estimation before service.",
    "On-time service. If customer cancels, we will verify. No refund if vendor fault.",
    "10 days leave monthly.",
    "No refund if you don't apply leave and miss calls.",
    "₹49–₹100 can be charged from customer.",
    "If same issue in warranty, provide re-service. Else amount will be deducted.",
    "If you take customer spare, and customer complains, we will file a case.",
    "If wallet is below ₹500, recharge within 2 days.",
    "Recharge amount is non-refundable.",
  ],
  ta: [
    "ரீசார்ஜ் தொகை ₹6000. முதல் ரீசார்ஜில் ₹1500 சேர்க்கை கட்டணம் அடங்கும் (திருப்பித் தரப்படாது).",
    "சேவைக்கு முன் மதிப்பீடு கொடுக்கவும்.",
    "சரியான நேரத்தில் சேவை. வாடிக்கையாளர் ரத்து செய்தால் நாங்கள் சரிபார்ப்போம். பார்ட்னர் தவறு என்றால் பணம் திருப்பித் தரப்படாது.",
    "மாதத்திற்கு 10 நாள் விடுப்பு.",
    "விடுப்பு விண்ணப்பிக்காமல் அழைப்புகளைத் தவறவிட்டால் பணம் திருப்பித் தரப்படாது.",
    "வாடிக்கையாளரிடம் ₹49–₹100 வசூலிக்கலாம்.",
    "உத்தரவாதக் காலத்தில் அதே பிரச்சினை வந்தால் மீண்டும் சேவை செய்யவும். இல்லையெனில் தொகை கழிக்கப்படும்.",
    "வாடிக்கையாளரின் உதிரிபாகத்தை எடுத்துச் சென்று புகார் வந்தால் வழக்குப் பதிவு செய்யப்படும்.",
    "வாலெட் ₹500-க்குக் கீழ் இருந்தால் 2 நாட்களுக்குள் ரீசார்ஜ் செய்யவும்.",
    "ரீசார்ஜ் தொகை திருப்பித் தரப்படாது.",
  ],
};
